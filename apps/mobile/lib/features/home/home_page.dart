import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/constants/app_constants.dart';
import '../../core/widgets/doc_icon_button.dart';
import '../../theme/theme_tokens.dart';
import 'widgets/quick_action_row.dart';
import 'widgets/project_list_section.dart';
import 'widgets/recent_files_section.dart';

class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    return Scaffold(
      backgroundColor: tokens.pageBg,
      body: SafeArea(
        child: CustomScrollView(
          slivers: [
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
              sliver: SliverToBoxAdapter(
                child: _Header(tokens: tokens),
              ),
            ),
            const SliverPadding(
              padding: EdgeInsets.fromLTRB(24, 32, 24, 0),
              sliver: SliverToBoxAdapter(
                child: QuickActionRow(),
              ),
            ),
            const SliverPadding(
              padding: EdgeInsets.fromLTRB(24, 32, 24, 0),
              sliver: SliverToBoxAdapter(
                child: ProjectListSection(),
              ),
            ),
            const SliverPadding(
              padding: EdgeInsets.fromLTRB(24, 32, 24, 100),
              sliver: SliverToBoxAdapter(
                child: RecentFilesSection(),
              ),
            ),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: () => context.go('/editor', extra: 'new'),
        backgroundColor: tokens.accent,
        elevation: 4,
        child: const Icon(Icons.edit, color: Colors.white),
      ),
    );
  }
}

class _Header extends StatelessWidget {
  final DocThemeTokens tokens;

  const _Header({required this.tokens});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Text(
          AppConstants.appName,
          style: TextStyle(
            fontSize: 28,
            fontWeight: FontWeight.w700,
            color: tokens.textPrimary,
          ),
        ),
        const Spacer(),
        DocIconButton(
          icon: Icons.search,
          size: 44,
          onTap: () {},
        ),
        const SizedBox(width: 8),
        DocIconButton(
          icon: Icons.settings_outlined,
          size: 44,
          onTap: () => context.push('/settings'),
        ),
      ],
    );
  }
}
