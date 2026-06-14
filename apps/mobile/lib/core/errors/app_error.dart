class AppError implements Exception {
  final String message;
  final String? code;
  final dynamic originalError;

  const AppError({
    required this.message,
    this.code,
    this.originalError,
  });

  @override
  String toString() => 'AppError($code): $message';
}

class ErrorCode {
  ErrorCode._();

  static const String fileNotFound = 'FILE_NOT_FOUND';
  static const String fileWriteFailed = 'FILE_WRITE_FAILED';
  static const String syncFailed = 'SYNC_FAILED';
  static const String gitNotConfigured = 'GIT_NOT_CONFIGURED';
  static const String conflictDetected = 'CONFLICT_DETECTED';
  static const String networkError = 'NETWORK_ERROR';
}
