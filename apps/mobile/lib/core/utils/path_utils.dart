
class PathUtils {
  PathUtils._();

  static String normalize(String path) {
    return path.replaceAll(RegExp(r'[/\\]+'), '/');
  }

  static String join(String base, String relative) {
    return '$base/${normalize(relative)}';
  }

  static String parent(String path) {
    final parts = normalize(path).split('/');
    if (parts.length <= 1) return '';
    return parts.sublist(0, parts.length - 1).join('/');
  }

  static String fileName(String path) {
    return normalize(path).split('/').last;
  }

  static String extension(String path) {
    final name = fileName(path);
    final dotIndex = name.lastIndexOf('.');
    if (dotIndex < 0) return '';
    return name.substring(dotIndex + 1);
  }
}
