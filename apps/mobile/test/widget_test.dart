import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:doc_mobile/app.dart';
import 'package:doc_mobile/domain/repositories/git_repository_service.dart';
import 'package:doc_mobile/features/sync/sync_controller.dart';

class _FakeGitService implements GitRepositoryService {
  @override
  Future<SyncInfo> getStatus() async =>
      const SyncInfo(status: SyncStatus.notConfigured);
  @override
  Future<SyncInfo> sync() async =>
      const SyncInfo(status: SyncStatus.notConfigured);
  @override
  Future<void> setRemoteUrl(String url) async {}
  @override
  Future<List<GitCommitInfo>> getFileHistory(String relativePath) async => [];
  @override
  Future<String?> readFileAtCommit(String relativePath, String commitHash) async => null;
  @override
  Future<List<GitDiffLine>> getFileDiff(String relativePath, String commitHash) async => [];
}

void main() {
  testWidgets('App launches', (WidgetTester tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          fakeGitServiceProvider.overrideWithValue(_FakeGitService()),
        ],
        child: const DocMobileApp(),
      ),
    );
    await tester.pump();
    expect(find.byType(MaterialApp), findsOneWidget);
  });
}
