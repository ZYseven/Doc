import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../features/editor/editor_page.dart';
import '../features/settings/settings_page.dart';
import '../features/settings/appearance_page.dart';
import '../features/trash/trash_page.dart';
import '../features/debug/debug_page.dart';
import '../features/editor/widgets/version_history_page.dart';

Page<void> _materialPage(BuildContext context, GoRouterState state, Widget child) {
  return MaterialPage<void>(key: state.pageKey, child: child);
}

final routerProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(
        path: '/',
        pageBuilder: (context, state) => _materialPage(context, state, const EditorPage()),
      ),
      GoRoute(
        path: '/settings',
        pageBuilder: (context, state) => _materialPage(context, state, const SettingsPage()),
        routes: [
          GoRoute(
            path: 'appearance',
            pageBuilder: (context, state) => _materialPage(context, state, const AppearancePage()),
          ),
        ],
      ),
      GoRoute(
        path: '/trash',
        pageBuilder: (context, state) => _materialPage(context, state, const TrashPage()),
      ),
      GoRoute(
        path: '/debug',
        pageBuilder: (context, state) => _materialPage(context, state, const DebugPage()),
      ),
      GoRoute(
        path: '/version-history',
        pageBuilder: (context, state) {
          final extra = state.extra as Map<String, String>;
          return _materialPage(context, state,
            VersionHistoryPage(
              relativePath: extra['relativePath']!,
              fileName: extra['fileName']!,
            ),
          );
        },
      ),
    ],
  );
});
