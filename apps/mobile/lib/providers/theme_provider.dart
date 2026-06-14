import 'package:flutter_riverpod/flutter_riverpod.dart';

final currentFileContentProvider = StateProvider<String>((ref) => '');

final currentFilePathProvider = StateProvider<String?>((ref) => null);

final editorModeProvider = StateProvider<bool>((ref) => false); // false=preview, true=source

final isDirtyProvider = StateProvider<bool>((ref) => false);
