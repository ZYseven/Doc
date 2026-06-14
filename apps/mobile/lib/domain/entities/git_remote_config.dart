class GitRemoteConfig {
  final String remoteUrl;
  final String username;
  final String email;
  final String defaultBranch;

  const GitRemoteConfig({
    required this.remoteUrl,
    required this.username,
    required this.email,
    this.defaultBranch = 'main',
  });
}
