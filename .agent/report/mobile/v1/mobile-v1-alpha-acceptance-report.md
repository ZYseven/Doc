# Doc. Mobile v1 Alpha 验收报告

> 日期: 2026-06-14
> 分支: main
> 设备: V2324HA (vivo / OriginOS)

---

## 一、功能验收清单

### 文件系统

| # | 功能 | 状态 |
|---|------|------|
| 1 | 新建文件 | ✅ |
| 2 | 新建文件夹 | ✅ |
| 3 | 打开文件 | ✅ |
| 4 | 保存文件 | ✅ |
| 5 | 重命名 | ✅ |
| 6 | 移动到文件夹 | ✅ |
| 7 | 删除到回收站 | ✅ |
| 8 | 恢复 | ✅ |
| 9 | 彻底删除 | ✅ |
| 10 | 搜索文件名 | ✅ |
| 11 | 搜索正文 | ✅ |

### 编辑 / 预览

| # | 功能 | 状态 |
|---|------|------|
| 1 | Preview 正常显示 | ✅ |
| 2 | Source 正常编辑 | ✅ |
| 3 | Preview/Source 切换保留位置 | ✅ Phase 7.5 |
| 4 | 滚动不卡住不回弹 | ✅ Phase 7.4 |
| 5 | 顶栏隐藏/显示 | ✅ |
| 6 | 长按文本操作 | ✅ (中文菜单) |
| 7 | 中文输入 | ✅ |

### 同步

| # | 功能 | 状态 |
|---|------|------|
| 1 | Remote URL 保存 | ✅ |
| 2 | Git Token 保存 | ✅ |
| 3 | Debug 显示 hasGitToken | ✅ |
| 4 | workspace isGitRepo | ✅ |
| 5 | 同步 clone | ✅ |
| 6 | 同步 commit/push | ✅ |
| 7 | 同步 pull | ✅ |
| 8 | 错误状态显示 | ✅ |
| 9 | 版本历史列表 | ✅ Phase 8 |
| 10 | 历史版本内容查看 | ✅ Phase 8 |

### 设置

| # | 功能 | 状态 |
|---|------|------|
| 1 | 主题保存 | ✅ |
| 2 | 字号保存 | ✅ |
| 3 | 等宽字体保存 | ✅ |
| 4 | Git remote 保存 | ✅ |
| 5 | Git token 保存 | ✅ |
| 6 | Debug 面板可打开 | ✅ |
| 7 | 重启后状态保留 | ✅ (SQLite) |
| 8 | App 名称 `Doc.` | ✅ |
| 9 | Launcher icon | ✅ |

---

## 二、版本历史 MVP

| 功能 | 状态 |
|------|------|
| 文件版本历史列表 | ✅ |
| 显示 commit 时间/message/hash | ✅ |
| 点击查看历史内容 | ✅ (DraggableScrollableSheet) |
| 只读查看 | ✅ |
| 复制历史内容 | ✅ |
| 恢复历史版本 | ❌ (后续) |
| 左右 diff | ❌ (后续) |

入口：编辑器 more 菜单 → "版本历史"（仅当文件已保存时显示）

---

## 三、已知问题

| # | 问题 | 影响 | 阻塞 v1? | 建议 |
|---|------|------|----------|------|
| 1 | Android predictive back 不显示 | 返回无系统动画 | 否 | 后续调查 ROM 兼容性 |
| 2 | BottomSheet 键盘抬升掉帧 | 输入面板不跟手 | 否 | 后续专项优化 |
| 3 | Source contentPadding 不滚走 | 编辑模式顶部固定空白 | 否 | Flutter TextField 固有行为 |
| 4 | flutter_markdown 长文性能 | 极长文档渲染慢 | 否 | 后续评估自定义渲染或迁移 |
| 5 | Preview 跨段落文本选择 | 仅块级选择 | 否 | flutter_markdown 限制 |
| 6 | 无复杂冲突解决 UI | 冲突需桌面端处理 | 否 | 已提示"桌面端解决" |
| 7 | 无版本 diff | 历史版本只读 | 否 | 后续 |
| 8 | 桌面端打包 icon | 仅 PNG，缺少 .ico/.icns | 否 | 打包时配置 |
| 9 | 远端默认分支非 main | clone 可能失败 | 是 | 需自动检测默认分支 |
| 10 | Push race condition | 并发 push 被拒绝 | 否 | 后续 pull-push loop |

---

## 四、analyze / test / build 结果

```
flutter analyze: No issues found
flutter test:    All tests passed!
flutter build:   ✓ Built app-debug.apk
```

---

## 五、v1 Alpha 结论

✅ **通过**。核心文件管理、Markdown 编辑/预览、真实 Git 同步、设置持久化均可用。

5 个已知非阻塞问题已在 §三 记录。1 个阻塞问题（远端默认分支）需后续处理。
