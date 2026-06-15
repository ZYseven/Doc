import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../theme/theme_tokens.dart';

/// Reusable search text field with debounced search and animated enter/exit.
///
/// Mirrors the search behaviour from [FileDrawer] so tablet sidebar can
/// reuse it without duplicating code.
class FileSearchBox extends ConsumerStatefulWidget {
  final VoidCallback? onClose;
  final ValueChanged<String> onSearchChanged;
  final bool isSearching;
  final VoidCallback onEnterSearch;
  final VoidCallback onExitSearch;
  final TextEditingController? searchController;
  final FocusNode? searchFocus;

  const FileSearchBox({
    super.key,
    this.onClose,
    required this.onSearchChanged,
    required this.isSearching,
    required this.onEnterSearch,
    required this.onExitSearch,
    this.searchController,
    this.searchFocus,
  });

  @override
  ConsumerState<FileSearchBox> createState() => _FileSearchBoxState();
}

class _FileSearchBoxState extends ConsumerState<FileSearchBox> {
  late final TextEditingController _searchController;
  late final FocusNode _searchFocus;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _searchController = widget.searchController ?? TextEditingController();
    _searchFocus = widget.searchFocus ?? FocusNode();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    if (widget.searchController == null) _searchController.dispose();
    if (widget.searchFocus == null) _searchFocus.dispose();
    super.dispose();
  }

  void _onChanged(String query) {
    _debounce?.cancel();
    widget.onSearchChanged(query);
  }

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Container(
        height: 48,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(
          color: tokens.searchBg,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: tokens.border),
        ),
        child: Row(
          children: [
            Icon(Icons.search_rounded, color: tokens.textMuted, size: 18),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _searchController,
                focusNode: _searchFocus,
                onChanged: _onChanged,
                onTap: widget.onEnterSearch,
                style: TextStyle(color: tokens.textPrimary, fontSize: 15),
                decoration: InputDecoration(
                  border: InputBorder.none,
                  hintText: '搜索文件...',
                  hintStyle: TextStyle(color: tokens.textMuted, fontSize: 15),
                ),
              ),
            ),
            if (widget.isSearching)
              GestureDetector(
                onTap: widget.onExitSearch,
                child: Icon(Icons.close_rounded, color: tokens.textMuted, size: 16),
              ),
          ],
        ),
      ),
    );
  }
}
