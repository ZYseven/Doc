import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { useModalStore } from '../stores/modal-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi } from '../api';
import { exportToHtml } from '../lib/markdown-renderer';
import { hexToRgb } from '../App';
import { showInputDialog } from './InputDialog';

export function WindowTitleBar() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const saveActiveDocument = useDocumentStore((s) => s.saveActiveDocument);
  const closeFile = useDocumentStore((s) => s.closeFile);
  const openFile = useDocumentStore((s) => s.openFile);
  const mode = useEditorStore((s) => s.mode);
  const setMode = useEditorStore((s) => s.setMode);
  const themeMode = useEditorStore((s) => s.themeMode);
  const setThemeMode = useEditorStore((s) => s.setThemeMode);
  const sidebarCollapsed = useEditorStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const setSidebarTab = useEditorStore((s) => s.setSidebarTab);
  const accentColor = useEditorStore((s) => s.accentColor);
  const setAccentColor = useEditorStore((s) => s.setAccentColor);
  const openModal = useModalStore((s) => s.openModal);

  const ACCENT_PRESETS = [
    { name: '紫色', value: '#7E6BE8' },
    { name: '蓝色', value: '#3B82F6' },
    { name: '绿色', value: '#22C55E' },
    { name: '橙色', value: '#F97316' },
    { name: '玫红', value: '#EC4899' },
  ];

  const handleCustomAccent = () => {
    showInputDialog({
      title: '自定义主题色',
      placeholder: '#8B5CF6',
      confirmLabel: '应用',
      onConfirm: (value: string) => {
        const v = value.trim();
        if (hexToRgb(v)) {
          setAccentColor(v);
        } else {
          // Show error — simple alert for now, InputDialog doesn't support error state inline
          setTimeout(() => {
            showInputDialog({
              title: '无效的颜色值',
              placeholder: v || '#8B5CF6',
              confirmLabel: '重试',
              onConfirm: (retry: string) => {
                const r = retry.trim();
                if (hexToRgb(r)) setAccentColor(r);
              },
            });
          }, 100);
        }
      },
    });
  };

  const handleOpenFile = async () => {
    try {
      const filePath = await desktopApi.dialog.openFile();
      if (filePath) await openFile(filePath);
    } catch { /* cancelled */ }
  };

  const handleSave = async () => {
    if (activeDocument) await saveActiveDocument();
  };

  const handleNewFile = async () => {
    try {
      const filePath = await desktopApi.dialog.saveFile();
      if (filePath) {
        const file = await desktopApi.file.create(filePath, '# Untitled\n\n');
        await openFile(file.filePath);
      }
    } catch { /* cancelled */ }
  };

  const handleSaveAs = async () => {
    if (!activeDocument) return;
    try {
      const filePath = await desktopApi.dialog.saveFile(activeDocument.filePath);
      if (filePath) {
        await desktopApi.file.save(filePath, activeDocument.content);
        await openFile(filePath);
      }
    } catch { /* cancelled */ }
  };

  const handleExportHtml = async () => {
    if (!activeDocument) return;
    try {
      const filePath = await desktopApi.dialog.saveFile(
        activeDocument.filePath.replace(/\.(md|markdown)$/i, '.html'),
      );
      if (filePath) {
        const html = exportToHtml(activeDocument.content, activeDocument.fileName);
        await desktopApi.file.save(filePath, html);
      }
    } catch { /* cancelled */ }
  };

  const handleOpenFolder = async () => {
    try {
      const folderPath = await desktopApi.dialog.openFolder();
      if (folderPath) {
        useSyncStore.getState().setSyncFolderPath(folderPath);
        openModal('sync-settings');
      }
    } catch { /* cancelled */ }
  };

  const hasOpenDoc = !!activeDocument;
  const isMac = navigator.platform?.toUpperCase().indexOf('MAC') >= 0;

  return (
    <div style={{
      height: 'var(--titlebar-height)',
      display: 'flex',
      alignItems: 'center',
      background: 'var(--surface)',
      borderBottom: '1px solid var(--border)',
      padding: isMac ? '0 80px 0 80px' : '0 8px',
      userSelect: 'none',
      WebkitAppRegion: 'drag',
      flexShrink: 0,
    }}>
      {/* Brand */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        marginRight: 24,
        WebkitAppRegion: 'no-drag',
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)' }}>Doc.</span>
      </div>

      {/* Menu */}
      <div style={{ display: 'flex', gap: 2, WebkitAppRegion: 'no-drag' as React.CSSProperties['WebkitAppRegion'] }}>
        <MenuDropdown label="文件" items={[
          { label: '新建文件', action: handleNewFile, shortcut: 'Ctrl+N' },
          { label: '打开文件', action: handleOpenFile, shortcut: 'Ctrl+O' },
          { label: '打开文件夹', action: handleOpenFolder },
          { type: 'separator' },
          { label: '保存', action: handleSave, shortcut: 'Ctrl+S', disabled: !hasOpenDoc },
          { label: '另存为', action: handleSaveAs, disabled: !hasOpenDoc },
          { label: '版本历史', action: () => openModal('version-history'), disabled: !activeDocument?.isInSyncFolder },
          { label: '关闭', action: async () => { if (activeDocument) { const ok = await closeFile(activeDocument.id); if (!ok) openModal('unsaved-changes'); } }, disabled: !hasOpenDoc },
          { type: 'separator' },
          { label: '导出 HTML', action: handleExportHtml, disabled: !hasOpenDoc },
          { label: '导出 PDF', disabled: true },
          { label: '导出长图', disabled: true },
          { type: 'separator' },
          { label: '退出', disabled: true },
        ]} />
        <MenuDropdown label="编辑" items={[
          { label: '撤销', disabled: true, shortcut: 'Ctrl+Z' },
          { label: '重做', disabled: true, shortcut: 'Ctrl+Y' },
          { type: 'separator' },
          { label: '查找', disabled: true, shortcut: 'Ctrl+F' },
          { label: '替换', disabled: true, shortcut: 'Ctrl+H' },
        ]} />
        <MenuDropdown label="视图" items={[
          { label: '文件面板', action: () => { if (sidebarCollapsed) toggleSidebar(); setSidebarTab('files'); }, shortcut: sidebarCollapsed ? '' : '✓' },
          { label: '大纲面板', action: () => { if (sidebarCollapsed) toggleSidebar(); setSidebarTab('outline'); } },
          { type: 'separator' },
          { label: '源码模式', action: () => setMode('source'), shortcut: mode === 'source' ? '✓' : '' },
          { label: '预览模式', action: () => setMode('preview'), shortcut: mode === 'preview' ? '✓' : '' },
          { label: '混合模式', disabled: true },
          { type: 'separator' },
          { label: '跟随系统', action: () => setThemeMode('system'), shortcut: themeMode === 'system' ? '✓' : '' },
          { label: '浅色模式', action: () => setThemeMode('light'), shortcut: themeMode === 'light' ? '✓' : '' },
          { label: '深色模式', action: () => setThemeMode('dark'), shortcut: themeMode === 'dark' ? '✓' : '' },
          { type: 'separator' },
          ...ACCENT_PRESETS.map((p) => ({
            label: p.name,
            action: () => setAccentColor(p.value),
            shortcut: accentColor === p.value ? '✓' : '',
          })),
          { label: '自定义主题色...', action: handleCustomAccent },
        ]} />
        <MenuDropdown label="插入" items={[
          { label: '代码块', disabled: true },
          { label: '数学公式', disabled: true },
          { label: 'Mermaid 图', disabled: true },
          { label: '表格', disabled: true },
          { label: '引用块', disabled: true },
        ]} />
        <MenuDropdown label="帮助" items={[
          { label: '快捷键', disabled: true },
          { label: '关于 Doc.', disabled: true },
        ]} />
      </div>

      <div style={{ flex: 1 }} />

      {/* Dirty indicator — only shown when unsaved */}
      <div style={{ WebkitAppRegion: 'no-drag', display: 'flex', alignItems: 'center', gap: 8 }}>
        {activeDocument?.isDirty && (
          <span style={{ fontSize: 11, color: 'var(--warning)', opacity: 0.85 }}>
            未保存
          </span>
        )}
      </div>
    </div>
  );
}

interface MenuItem {
  type?: 'separator';
  label?: string;
  action?: () => void;
  shortcut?: string;
  disabled?: boolean;
}

function MenuDropdown({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = React.useState(false);

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button style={{
        padding: '4px 9px',
        fontSize: 13,
        color: open ? 'var(--text-primary)' : 'var(--text-secondary)',
        background: open ? 'var(--surface-muted)' : 'transparent',
        borderRadius: '10px',
        transition: 'background-color var(--motion-fast) var(--motion-ease), color var(--motion-fast) var(--motion-ease)',
        fontWeight: 400,
        userSelect: 'none',
      }}>
        {label}
      </button>
      {open && (
        <div className="context-menu-enter" style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          minWidth: 200,
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          boxShadow: 'var(--shadow-soft)',
          padding: '8px 0',
          zIndex: 1000,
          userSelect: 'none',
        }}>
          {items.map((item, i) => {
            if (item.type === 'separator') {
              return <div key={i} style={{ height: 1, background: 'var(--border)', margin: '4px 8px' }} />;
            }
            return (
              <button
                key={i}
                onClick={() => {
                  if (!item.disabled && item.action) item.action();
                  setOpen(false);
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  width: '100%',
                  padding: '7px 16px',
                  fontSize: 13,
                  color: item.disabled ? 'var(--text-muted)' : 'var(--text-primary)',
                  background: 'transparent',
                  cursor: item.disabled ? 'default' : 'pointer',
                  textAlign: 'left',
                  userSelect: 'none',
                }}
                onMouseEnter={(e) => {
                  if (!item.disabled) (e.target as HTMLElement).style.background = 'var(--surface-muted)';
                }}
                onMouseLeave={(e) => {
                  (e.target as HTMLElement).style.background = 'transparent';
                }}
              >
                <span>{item.label}</span>
                {item.shortcut && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 24 }}>{item.shortcut}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React from 'react';
