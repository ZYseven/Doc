import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'db/settings_dao.dart';
import 'db/recent_files_dao.dart';
import 'local/secure_storage_service.dart';
import 'repositories/settings_repository.dart';

final secureStorageProvider = Provider<SecureStorageService>((ref) {
  return SecureStorageService();
});

final settingsDaoProvider = Provider<SettingsDao>((ref) {
  return SettingsDao();
});

final recentFilesDaoProvider = Provider<RecentFilesDao>((ref) {
  return RecentFilesDao();
});

final settingsRepositoryProvider = Provider<SettingsRepository>((ref) {
  return SettingsRepository(
    ref.read(settingsDaoProvider),
    ref.read(recentFilesDaoProvider),
    ref.read(secureStorageProvider),
  );
});
