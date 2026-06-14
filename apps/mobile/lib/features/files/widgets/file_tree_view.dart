import 'package:flutter/material.dart';
import '../../../theme/theme_tokens.dart';
import '../../../providers/mock_data_provider.dart';

class FileTreeView extends StatelessWidget {
  final List<MockFile> files;
  final String? selectedPath;

  const FileTreeView({
    super.key,
    required this.files,
    this.selectedPath,
  });

  @override
  Widget build(BuildContext context) {
    final tokens = Theme.of(context).extension<DocThemeTokens>()!;
    return Column(
      children: files.map((file) {
        final isSelected = file.path == selectedPath;
        return Container(
          color: isSelected ? tokens.accentSoft : null,
          child: ListTile(
            leading: Icon(
              file.isFolder ? Icons.folder_rounded : Icons.description_outlined,
              color: file.isFolder ? tokens.accent : tokens.textMuted,
              size: 20,
            ),
            title: Text(
              file.name,
              style: TextStyle(
                color: tokens.textPrimary,
                fontSize: 15,
                fontWeight: file.isFolder ? FontWeight.w500 : FontWeight.w400,
              ),
            ),
          ),
        );
      }).toList(),
    );
  }
}
