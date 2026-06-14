import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/repositories/git_repository_service.dart';

class SyncUiState {
  final SyncInfo syncInfo;
  final bool isBusy;

  const SyncUiState({required this.syncInfo, this.isBusy = false});

  SyncUiState copyWith({SyncInfo? syncInfo, bool? isBusy}) {
    return SyncUiState(syncInfo: syncInfo ?? this.syncInfo, isBusy: isBusy ?? this.isBusy);
  }
}

class SyncController extends StateNotifier<SyncUiState> {
  final GitRepositoryService _gitService;

  SyncController(this._gitService) : super(SyncUiState(syncInfo: const SyncInfo(status: SyncStatus.notConfigured))) {
    refreshStatus();
  }

  Future<void> refreshStatus() async {
    final info = await _gitService.getStatus();
    state = state.copyWith(syncInfo: info);
  }

  Future<void> syncNow() async {
    if (state.isBusy) return;
    state = state.copyWith(isBusy: true);
    try {
      final info = await _gitService.sync();
      state = SyncUiState(syncInfo: info);
    } catch (e) {
      state = SyncUiState(syncInfo: SyncInfo(status: SyncStatus.error, errorMessage: e.toString()));
    }
  }
}

final syncControllerProvider = StateNotifierProvider<SyncController, SyncUiState>((ref) {
  return SyncController(ref.read(fakeGitServiceProvider));
});

final fakeGitServiceProvider = Provider<GitRepositoryService>((ref) {
  throw UnimplementedError('Override in main.dart');
});
