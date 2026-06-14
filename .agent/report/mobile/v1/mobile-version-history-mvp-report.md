# Phase 8: 版本历史 MVP 报告

> 日期: 2026-06-14
> 分支: main

---

## 一、Native 层 (GitPlugin.kt)

### git.fileHistory

使用 JGit `git.log().addPath(relativePath).call()` 获取指定文件的 commit 历史。

```kotlin
val git = Git.open(dir)
val log = git.log().addPath(relativePath).call()
val commits = log.map { commit ->
    mapOf(
        "hash" to commit.name,
        "shortHash" to commit.name.take(7),
        "message" to commit.fullMessage?.trim(),
        "author" to commit.authorIdent?.name,
        "timestamp" to commit.commitTime * 1000L
    )
}
```

### git.readFileAtCommit

使用 JGit `TreeWalk.forPath()` 读取指定 commit 中文件的内容。

```kotlin
val revWalk = RevWalk(repo)
val commit = revWalk.parseCommit(repo.resolve(commitHash))
val treeWalk = TreeWalk.forPath(repo, relativePath, commit.tree)
val loader = repo.open(treeWalk.getObjectId(0))
val content = String(loader.bytes, Charsets.UTF_8)
```

---

### git.fileDiff (Round 2)

使用 JGit `DiffFormatter` 比较 parent commit 与当前 commit 的文件差异。

```kotlin
val diffFormatter = DiffFormatter(DisabledOutputStream.INSTANCE)
diffFormatter.setRepository(repo)
diffFormatter.setContext(0) // 仅变更行，不含上下文
val diffs = diffFormatter.scan(parentTree, newTree)
// 解析 EditList: INSERT/DELETE/REPLACE → 逐行返回 kind+line+text
```

返回: `{ "ok": true, "lines": [{ "kind": "add", "line": 3, "text": "+ new line" }, ...] }`

首次 commit（无 parent）：所有行视为新增。

---

## 二、Flutter 接口层

### GitRepositoryService 新增方法

```dart
Future<List<GitCommitInfo>> getFileHistory(String relativePath);
Future<String?> readFileAtCommit(String relativePath, String commitHash);
Future<List<GitDiffLine>> getFileDiff(String relativePath, String commitHash);
```

### 数据类

```dart
class GitCommitInfo {        // commit 元数据
  String hash, shortHash, message, author;
  DateTime timestamp;
}

class GitDiffLine {          // 单行 diff
  String kind;  // "add" | "delete"
  int line;
  String text;
}
```

### JGitRepositoryService — 真实实现

通过 MethodChannel 调用 `git.fileHistory` / `git.readFileAtCommit` / `git.fileDiff`。

### FakeGitRepositoryService — 桩实现

返回空列表 / null。

---

## 三、UI

### VersionHistoryPage

- 路由: `/version-history`（extra: `relativePath`, `fileName`）
- 顶部: 文件名 + 返回箭头
- 列表: 每个版本显示 message、shortHash、作者、时间

### Diff 详情面板 (Round 2)

点击版本 → `DraggableScrollableSheet` 显示彩色 diff：

- 顶部: commit hash + message
- 统计徽章: `+3` 绿色 / `-1` 红色
- 新增行: 绿色半透明背景 + 绿色行号
- 删除行: 红色半透明背景 + 红色行号
- 首次 commit: 全部显示为绿色新增
- 空变更: 显示"无变更"

### 菜单入口

编辑器 more 菜单（`_showMoreSheet`）新增"版本历史"项。
仅当 `editorState.relativePath != null`（文件已保存）时显示。

---

## 四、冲突通知

当前 sync 返回 conflict 时：
- `sync_state.status = conflict`
- Debug 页显示 conflict 状态
- Drawer 同步按钮的 status 显示 conflict
- 设置页同步状态 sheet 可查看

暂不做冲突合并，提示"请在桌面端解决"。

---

## 五、修改文件清单

| # | 文件 | 修改 |
|---|------|------|
| 1 | `android/.../GitPlugin.kt` | `handleFileHistory` + `handleReadFileAtCommit` + `handleFileDiff` |
| 2 | `lib/domain/repositories/git_repository_service.dart` | `GitCommitInfo` + `GitDiffLine` + 三个接口方法 |
| 3 | `lib/data/repositories/jgit_repository_service.dart` | 实现三个方法 |
| 4 | `lib/data/repositories/fake_git_repository_service.dart` | 桩实现 |
| 5 | `lib/features/editor/widgets/version_history_page.dart` | 版本历史列表 + 彩色 diff 面板 |
| 6 | `lib/router/app_router.dart` | `/version-history` 路由 |
| 7 | `lib/features/editor/widgets/editor_top_bar.dart` | "版本历史"入口 + Stack 居中修复 |

---

## 六、analyze / test / build 结果

```
flutter analyze: No issues found
flutter test:    All tests passed!
flutter build:   ✓ Built app-debug.apk (11.3s)
```

---

## 七、下一步建议

1. 版本恢复功能（从历史版本 checkout 文件内容回写）
2. 版本 diff 两两对比（选择两个 commit 比较）
3. 自动检测远端默认分支（避免 clone 失败）
4. Push race condition pull-push loop
