# Phase 8.1: 阅读呼吸空间 + 回收站 7 天清理 + 同步状态展示 报告

> 日期: 2026-06-14
> 分支: main

---

## 一、文档首尾可滚动呼吸空间

### 实现

将 Preview `ListView.padding` 和 Source `TextField.contentPadding` 的 top/bottom 调整为：

```dart
top: 96    // 原 56
bottom: 160  // 原 24/32
```

### Preview

`ListView(padding: EdgeInsets.only(top: 96, bottom: 160))` — padding 随内容滚动。

### Source

`TextField(contentPadding: EdgeInsets.fromLTRB(20, 96, 20, 160))` — Flutter TextField 的 contentPadding 为固定 inset（不随内容滚走），这是 Flutter 固有行为。

### 差异说明

| 特性 | Preview | Source |
|------|---------|--------|
| Top inset 滚动 | ✅ 可滚走 | ❌ 固定 inset |
| Bottom inset 滚动 | ✅ 可滚走 | ❌ 固定 inset |
| 架构 | ListView.padding | TextField.contentPadding |
| 是否可修复 | N/A | 需回退到 ListView+TextField（会导致手势竞争） |

---

## 二、回收站 7 天自动清理

### 实现

**FileRepositoryImpl.cleanupExpiredTrash()**:
```dart
Future<TrashCleanupResult> cleanupExpiredTrash({Duration retention = const Duration(days: 7)})
```
- 遍历 `_trashManifest`，检查 `deletedAt < cutoff`
- 删除过期物理文件 + manifest 条目
- 返回删除了多少、失败了多少

**TrashCleanupResult**:
```dart
class TrashCleanupResult {
  int deletedCount, failedCount;
  List<String> failedPaths;
}
```

### 触发点

| 触发 | 位置 |
|------|------|
| 打开回收站页面 | `trashListProvider` → `cleanupExpiredTrash()` |
| Debug 手动 | "清理过期回收站"按钮 |

### TrashPage UI

- 每个项显示 `剩余 N 天` / `剩余 N 小时` / `即将自动删除`
- 空状态/列表顶部透出"回收站项目会在 7 天后自动彻底删除"

---

## 三、设置页真实同步状态

### 修改前

```
模式：本地模式
真实 Git：下一阶段接入
```

### 修改后

```
后端：JGit（Android 原生）
远程地址：已配置 / 未配置
Token：已安全存储 / 未配置
状态：已同步 / 有本地修改 / 冲突 / 错误 / 未配置
当前分支：main
HEAD：abcdef1
最后同步：2026-06-14 21:30
```
冲突时额外提示："移动端暂不支持冲突解决，请在桌面端解决后重新同步。"

### 设置页 subtitle

- 未配置：`未配置`
- 已配置未初始化：`已配置 · 未初始化`
- 已同步：`已同步 · main`
- 本地修改：`有本地修改`
- 冲突：`有冲突`

---

## 四、修改文件清单

| # | 文件 | 修改 |
|---|------|------|
| 1 | `markdown_preview.dart` | ListView.padding top: 56→96, bottom: 32→160 |
| 2 | `markdown_source_editor.dart` | contentPadding top: 56→96, bottom: 24→160 |
| 3 | `file_repository_impl.dart` | 新增 `cleanupExpiredTrash` + `TrashCleanupResult` |
| 4 | `editor_controller.dart` | `trashListProvider` 加载时自动清理 |
| 5 | `trash_page.dart` | 每项显示剩余天数 |
| 6 | `debug_page.dart` | "清理过期回收站"按钮 |
| 7 | `settings_page.dart` | 同步状态 sheet 显示真实 Git 信息 + subtitle 动态更新 |

---

## 五、analyze / test / build 结果

```
flutter analyze: No issues found! (3.2s)
flutter test:    All tests passed!
flutter build:   ✓ Built app-debug.apk (20.3s)
```

---

## 六、已知问题更新

| # | 问题 | 阻塞 v1? | 建议 |
|---|------|----------|------|
| 1 | Source contentPadding 不滚走 | 否 | Flutter 固有，后续评估 |
| 2 | 预测性返回放弃 | 否 | - |
| 3 | BottomSheet 掉帧放弃 | 否 | - |
| 4 | 版本恢复未实现 | 否 | 后续 |
| 5 | 版本 diff 双选未实现 | 否 | 后续 |
| 6 | 远端默认分支未自动检测 | 是 | 后续 |
| 7 | Push race condition | 否 | 后续 |

---

## 七、下一步建议

1. 远端默认分支自动检测
2. 版本恢复功能
3. Source 编辑器滚动体验改进（考虑自定义 EditableText wrapper）
