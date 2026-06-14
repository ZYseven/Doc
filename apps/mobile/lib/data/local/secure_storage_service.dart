import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class SecureStorageService {
  static const _keyGitToken = 'git_token';
  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  Future<void> saveGitToken(String token) async {
    await _storage.write(key: _keyGitToken, value: token);
  }

  Future<String?> getGitToken() async {
    return await _storage.read(key: _keyGitToken);
  }

  Future<void> clearGitToken() async {
    await _storage.delete(key: _keyGitToken);
  }

  Future<bool> hasGitToken() async {
    return await _storage.containsKey(key: _keyGitToken);
  }
}
