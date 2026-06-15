# Doc. 全端打包发布报告

## 1. 本轮概述

完成桌面端 Windows installer 和 Android 签名 APK 的打包发布。

## 2. 桌面端打包

### 工具与配置

- **打包工具**：electron-builder v26.15.3
- **NSIS installer**：`oneClick: false, perMachine: false`
- **appId**：`com.doc.app`
- **productName**：`Doc.`
- **版本**：`0.1.0`
- **electron 版本**：33.4.11（固定版本，非范围）
- **包管理器**：npm

### 构建产物

| 文件 | 路径 |
|------|------|
| Installer | `release/desktop/Doc Setup 0.1.0.exe` |
| 未打包目录 | `release/desktop/win-unpacked/` |

### 配置内容

- `apps/desktop/package.json` — 添加 `build` 字段（NSIS、fileAssociations、extraResources）+ `dist:win` 脚本
- `apps/desktop/build/installer.nsh` — NSIS 右键菜单注册/卸载脚本
- `apps/desktop/build-resources/icon.ico` — 从 `apps/public/icon.png` 生成的多分辨率 ICO

## 3. Windows 右键菜单

### 实现方式

通过 NSIS installer script (`build/installer.nsh`) 注册：

- **Markdown 文件**：`.md`、`.markdown`、`.mdx` → `Open with Doc.`
- **文件夹**：`Directory\shell` → `Open as Doc Workspace`
- **文件夹背景**：`Directory\Background\shell` → `Open as Doc Workspace`

所有注册在 `HKCU`，不需管理员权限。卸载时 `customUninstall` 宏清理所有注册表项。

### 命令行参数处理

`src/main/index.ts` 新增：
- `app.requestSingleInstanceLock()` — 单实例锁
- `second-instance` 事件 — 接收第二个实例的命令行参数
- `parseOpenArg()` — 解析 `process.argv`
- `handleOpenPath()` — 判断文件/文件夹并发送 IPC 事件 (`app:open-file` / `app:open-folder`)
- 启动时延迟发送文件打开事件（确保渲染进程就绪）

## 4. 桌面端测试结果

| 测试项 | 结果 |
|--------|------|
| `npm run build` | ✅ 通过（esbuild + Vite） |
| `npm run dist:win` | ✅ 通过 |
| `typecheck` | ⚠️ 已有 TS 报错（`.ts` 后缀 import，和本轮无关） |
| 安装包生成 | ✅ `Doc Setup 0.1.0.exe` 100MB |
| 安装测试 | ⚠️ **未安装实测** |
| 右键菜单测试 | ⚠️ **未安装实测** |
| 启动测试 | ⚠️ **未安装实测** |
| 卸载测试 | ⚠️ **未安装实测** |

## 5. Android 签名

### keystore

- 位置：`apps/mobile/android/app/doc-release-key.jks`
- 类型：JKS / RSA 2048 / 有效期 10000 天
- alias：`doc`
- `.gitignore` 已覆盖 `key.properties`、`**/*.keystore`、`**/*.jks`

### key.properties

- 位置：`apps/mobile/android/key.properties`（gitignored，本地存储密码）
- 示例文件：`apps/mobile/android/key.properties.example`

### Gradle 配置

`android/app/build.gradle.kts`：
- 从 `key.properties` 读取签名配置
- `signingConfigs.create("release")` 读取 storeFile/keyAlias/keyPassword/storePassword
- release build type 使用 release signing config
- 如果 `key.properties` 不存在则回退到 debug signing

## 6. Android 构建产物

| 文件 | 路径 |
|------|------|
| Release APK | `release/android/Doc-v1.0.0-release.apk`（~57.5MB） |
| 构建输出 | `apps/mobile/build/app/outputs/flutter-apk/app-release.apk` |

## 7. Android 测试结果

| 测试项 | 结果 |
|--------|------|
| `flutter build apk --release` | ✅ 通过 |
| APK 签名 | ✅ 已签名 |
| 真机安装测试 | ⚠️ **未真机安装验证** |

## 8. 统一 Release 目录

```
release/
├── desktop/
│   └── Doc Setup 0.1.0.exe
├── android/
│   └── Doc-v1.0.0-release.apk
├── checksums.txt
└── release-notes.md
```

### Checksums

```
SHA256
1732008505DEDF94DC507F42CBDEA4B2AA2831D9EAD6E164C32A0E660D3F2D68  desktop/Doc Setup 0.1.0.exe
E38A83A9CF6191C3BDF319F9CE4F6494BCFA6E3BB91DAAE07C9521F05E296B9E  android/Doc-v1.0.0-release.apk
```

## 9. Release Notes

路径：`release/release-notes.md`

## 10. 版本说明

| 平台 | 版本 | 来源 |
|------|------|------|
| 桌面端 | 0.1.0 | `apps/desktop/package.json` |
| 移动端 | 1.0.0+1 | `apps/mobile/pubspec.yaml` |

桌面端和移动端版本号不一致，因为各自独立定义版本。

## 11. 修改文件清单

| 文件 | 变更 |
|------|------|
| `apps/desktop/package.json` | 添加 electron-builder 配置 + 脚本 + description/author + 固定 electron 版本 |
| `apps/desktop/build/installer.nsh` | **新建** — NSIS 右键菜单注册/卸载脚本 |
| `apps/desktop/build-resources/icon.ico` | **新建** — 多分辨率 ICO |
| `apps/desktop/src/main/index.ts` | 添加单实例锁、命令行参数解析、second-instance 处理、IPC 事件 |
| `apps/mobile/android/app/build.gradle.kts` | 添加 release signing config，读取 key.properties |
| `apps/mobile/android/key.properties` | **新建** — 签名密码（gitignored） |
| `apps/mobile/android/key.properties.example` | **新建** — 示例文件 |
| `apps/mobile/android/app/doc-release-key.jks` | **新建** — release keystore（gitignored） |
| `.gitignore`（项目根） | 无需修改（Android .gitignore 已覆盖） |

## 12. 未解决问题

| 问题 | 严重程度 | 说明 |
|------|----------|------|
| 桌面安装程序未实测安装 | 高 | 代码构建通过，但未在 Windows 上实际安装测试 |
| 右键菜单未实测 | 高 | NSIS 脚本写入正确注册表路径，但未验证安装后行为 |
| 命令行参数未实测 | 高 | 主进程逻辑已实现，但未用实际文件路径启动测试 |
| Renderer 未处理 open-file/open-folder IPC | 中 | 主进程发送事件，渲染进程需添加监听 |
| Android 真机未安装测试 | 高 | APK 构建/签名成功，但未在真机上安装验证 |
| Desktop typecheck 已有 TS 错误 | 低 | `.ts` 后缀 import 问题，和本轮无关 |
| Desktop renderer chunk 过大 | 低 | Mermaid 等大库导致 3.2MB bundle |

## 13. 用户安装说明

### 桌面端

1. 运行 `release/desktop/Doc Setup 0.1.0.exe`
2. 按向导安装
3. 安装完成后可从开始菜单或桌面快捷方式启动
4. 右键 `.md` 文件 → `Open with Doc.` 用 Doc 打开
5. 右键文件夹 → `Open as Doc Workspace` 作为工作区打开
6. 卸载：通过 Windows 设置 → 应用 → Doc. → 卸载

### Android

1. 将 `release/android/Doc-v1.0.0-release.apk` 传输到 Android 设备
2. 在设备上打开 APK 文件安装
3. 允许安装未知来源应用（如需要）
4. 安装后图标名称显示为 `Doc.`

或通过 ADB：
```bash
adb install -r release/android/Doc-v1.0.0-release.apk
```

## 14. 用户下一步需要手动做

1. **桌面端**：安装 `Doc Setup 0.1.0.exe` 并测试启动、右键菜单、卸载
2. **移动端**：用 `adb install` 或传文件方式安装 APK 到真机
3. 如果桌面端渲染进程需要响应命令行文件打开，需要实现 `app:open-file` / `app:open-folder` 的 IPC 监听
4. 如果后续需要更新签名密钥，需保存好 `doc-release-key.jks` 和密码

---

**报告生成时间**：2026-06-16
**打包工具**：electron-builder 26.15.3 + Flutter 3.x
**构建主机**：Windows 11 Home China
