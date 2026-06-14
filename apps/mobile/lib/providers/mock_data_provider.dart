import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../domain/entities/sync_status.dart';
import '../domain/entities/trash_entry.dart';

class MockFile {
  final String name;
  final String path;
  final bool isFolder;
  final String? content;
  final List<MockFile> children;

  const MockFile({
    required this.name,
    required this.path,
    this.isFolder = false,
    this.content,
    this.children = const [],
  });
}

final mockFileTreeProvider = Provider<List<MockFile>>((ref) {
  return [
    const MockFile(
      name: 'notes',
      path: 'notes',
      isFolder: true,
      children: [
        MockFile(
          name: 'daily-notes.md',
          path: 'notes/daily-notes.md',
          content: '# Daily Notes\n\n## June 10\n\nToday was productive. Completed the sync module integration and started working on the mobile UI.\n\n### Tasks\n- [x] Fix sync state machine\n- [x] Add pull-to-refresh\n- [ ] Write mobile tests\n- [ ] Update documentation\n\n### Notes\n\n> The key to good software is **simplicity**. Don\'t over-engineer.\n\n```dart\nvoid main() {\n  print("Hello from Doc!");\n}\n```\n\n---\n\n*Updated at 14:30*',
        ),
        MockFile(
          name: 'meeting-notes.md',
          path: 'notes/meeting-notes.md',
          content: '# Meeting Notes\n\n**Date:** June 9, 2026\n**Attendees:** Alice, Bob, Charlie\n\n## Agenda\n\n1. Review mobile app progress\n2. Discuss sync architecture\n3. Plan next sprint\n\n## Decisions\n\n- Use Riverpod for state management\n- Manual sync for MVP (no auto-pull)\n- Dark mode first, light mode second',
        ),
        MockFile(
          name: 'learning-flutter.md',
          path: 'notes/learning-flutter.md',
          content: '# Learning Flutter\n\nFlutter is a great framework for cross-platform development.\n\n## Key Concepts\n\n- **Widget tree** is the core abstraction\n- State management via Riverpod\n- Material 3 for modern UI\n- `ThemeExtension` for custom tokens',
        ),
      ],
    ),
    const MockFile(
      name: 'projects',
      path: 'projects',
      isFolder: true,
      children: [
        MockFile(
          name: 'doc-mobile-spec.md',
          path: 'projects/doc-mobile-spec.md',
          content: '# Doc. Mobile Spec\n\n## Overview\n\nA lightweight Markdown writing and sync app for mobile.\n\n## Features\n\n- Markdown preview\n- Source editing\n- Git sync\n- File management\n- Trash system',
        ),
        MockFile(
          name: 'roadmap.md',
          path: 'projects/roadmap.md',
          content: '# Roadmap\n\n## Phase 0: Scaffold\n- [x] Create Flutter project\n- [x] Set up Riverpod\n- [x] Theme system\n\n## Phase 1: Static UI\n- [ ] Home page\n- [ ] Editor page\n- [ ] File drawer\n- [ ] Settings\n\n## Phase 2: File System\n- [ ] Workspace init\n- [ ] CRUD operations',
        ),
      ],
    ),
    const MockFile(
      name: 'README.md',
      path: 'README.md',
      content: '# Doc. Mobile\n\nLightweight Markdown writing & sync app.\n\n## Getting Started\n\n```bash\nflutter pub get\nflutter run\n```\n\n## Architecture\n\n- **Riverpod** for state management\n- **go_router** for navigation\n- **ThemeExtension** for design tokens\n- **Git** for sync\n\n---\n\n> Built with care by the Doc. team.',
    ),
    const MockFile(
      name: 'todo.md',
      path: 'todo.md',
      content: '# Todo\n\n- [ ] Implement file tree widget\n- [ ] Add markdown preview styling\n- [ ] Set up Git service interface\n- [ ] Create settings persistence\n- [ ] Design empty states',
    ),
  ];
});

final recentFilesProvider = Provider<List<MockFile>>((ref) {
  final tree = ref.watch(mockFileTreeProvider);
  final files = <MockFile>[];
  void collect(MockFile node) {
    if (!node.isFolder) {
      files.add(node);
    }
    for (final child in node.children) {
      collect(child);
    }
  }

  for (final node in tree) {
    collect(node);
  }
  return files.take(5).toList();
});

final mockSyncInfoProvider = Provider<SyncInfo>((ref) {
  return const SyncInfo(
    status: AppSyncStatus.idle,
    remoteUrl: 'github.com/user/doc-sync',
    branch: 'main',
    ahead: 0,
    behind: 0,
  );
});

final mockTrashProvider = Provider<List<TrashEntry>>((ref) {
  return [
    TrashEntry(
      id: '1',
      originalRelPath: 'notes/old-draft.md',
      trashRelPath: 'trash/2026-06-10/old-draft.md',
      fileName: 'old-draft.md',
      deletedAt: DateTime(2026, 6, 10, 14, 30),
      size: 2048,
    ),
    TrashEntry(
      id: '2',
      originalRelPath: 'projects/scratch.md',
      trashRelPath: 'trash/2026-06-09/scratch.md',
      fileName: 'scratch.md',
      deletedAt: DateTime(2026, 6, 9, 10, 15),
      size: 512,
    ),
  ];
});
