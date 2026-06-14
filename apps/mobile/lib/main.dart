import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'app.dart';
import 'data/db/settings_dao.dart';
import 'data/db/recent_files_dao.dart';
import 'data/db/trash_dao.dart';
import 'data/db/sync_state_dao.dart';
import 'data/db/migration_service.dart';
import 'data/local/secure_storage_service.dart';
import 'data/repositories/fake_git_repository_service.dart';
import 'data/repositories/jgit_repository_service.dart';
import 'domain/repositories/git_repository_service.dart';
import 'features/sync/sync_controller.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final settingsDao = SettingsDao();
  final recentFilesDao = RecentFilesDao();
  final trashDao = TrashDao();
  final syncStateDao = SyncStateDao();
  final secureStorage = SecureStorageService();

  final migration = MigrationService(settingsDao, recentFilesDao, trashDao);
  await migration.runAllMigrations();

  GitRepositoryService gitService;
  if (Platform.isAndroid) {
    final appDir = await getApplicationDocumentsDirectory();
    final workspacePath = '${appDir.path}/doc/workspace';
    gitService = JGitRepositoryService(syncStateDao, settingsDao, secureStorage, workspacePath);
  } else {
    gitService = FakeGitRepositoryService(syncStateDao, settingsDao);
  }

  runApp(ProviderScope(
    overrides: [
      fakeGitServiceProvider.overrideWithValue(gitService),
    ],
    child: const DocMobileApp(),
  ));
}
