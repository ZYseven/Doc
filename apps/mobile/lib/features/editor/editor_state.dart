class EditorState {
  final String? fileId;
  final String? relativePath;
  final String title;
  final String content;
  final bool isDirty;
  final EditorMode mode;
  final bool isLoading;
  final String? errorMessage;

  const EditorState({
    this.fileId,
    this.relativePath,
    this.title = '',
    this.content = '',
    this.isDirty = false,
    this.mode = EditorMode.preview,
    this.isLoading = false,
    this.errorMessage,
  });

  EditorState copyWith({
    String? fileId,
    String? relativePath,
    String? title,
    String? content,
    bool? isDirty,
    EditorMode? mode,
    bool? isLoading,
    String? errorMessage,
  }) {
    return EditorState(
      fileId: fileId ?? this.fileId,
      relativePath: relativePath ?? this.relativePath,
      title: title ?? this.title,
      content: content ?? this.content,
      isDirty: isDirty ?? this.isDirty,
      mode: mode ?? this.mode,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: errorMessage ?? this.errorMessage,
    );
  }
}

enum EditorMode {
  preview,
  source,
}
