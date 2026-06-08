import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { useModalStore } from '../stores/modal-store';
import { useSyncStore } from '../stores/sync-store';
import { desktopApi } from '../api';
import { hexToRgb } from '../App';
import { notifySuccess, notifyError, notifyWarning } from '../stores/notification-store';
import { showInputDialog } from './InputDialog';
import type { ExportFormat } from '@doc/core/types';
import { EXTENSION_MAP, FORMAT_GROUP, PANDOC_TARGET_MAP } from '@doc/core/types';

export function WindowTitleBar() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const saveActiveDocument = useDocumentStore((s) => s.saveActiveDocument);
  const closeFile = useDocumentStore((s) => s.closeFile);
  const openFile = useDocumentStore((s) => s.openFile);
  const createUntitled = useDocumentStore((s) => s.createUntitled);
  const saveActiveDocumentAs = useDocumentStore((s) => s.saveActiveDocumentAs);
  const mode = useEditorStore((s) => s.mode);
  const setMode = useEditorStore((s) => s.setMode);
  const themeMode = useEditorStore((s) => s.themeMode);
  const setThemeMode = useEditorStore((s) => s.setThemeMode);
  const sidebarHidden = useEditorStore((s) => s.sidebarHidden);
  const toggleSidebarHidden = useEditorStore((s) => s.toggleSidebarHidden);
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
      placeholder: '#7E6BE8',
      confirmLabel: '应用',
      onConfirm: (value: string) => {
        const v = value.trim();
        if (hexToRgb(v)) {
          setAccentColor(v);
        } else {
          setTimeout(() => {
            showInputDialog({
              title: '无效的颜色值',
              placeholder: v || '#7E6BE8',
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

  const handleNewFile = () => {
    createUntitled();
  };

  const handleSaveAs = async () => {
    if (!activeDocument) return;
    await saveActiveDocumentAs();
  };

  const handleExport = React.useCallback(async (format: ExportFormat) => {
    if (!activeDocument) return;
    const ext = EXTENSION_MAP[format];
    const baseName = activeDocument.fileName?.replace(/\.[^.]+$/, '') || 'Untitled';
    const defaultPath = baseName + ext;
    try {
      const filePath = await desktopApi.dialog.saveFile(defaultPath);
      if (!filePath) return;
      const markdown = activeDocument.content || '';
      if (FORMAT_GROUP[format] === 'native') {
        switch (format) {
          case 'pdf': await desktopApi.export.pdf({ markdown, outputPath: filePath, theme: 'light' }); break;
          case 'html': await desktopApi.export.html({ markdown, outputPath: filePath, theme: 'light' }); break;
          case 'html-plain': await desktopApi.export.htmlPlain({ markdown, outputPath: filePath, theme: 'light' }); break;
          case 'png': await desktopApi.export.png({ markdown, outputPath: filePath, theme: 'light' }); break;
          case 'markdown': await desktopApi.export.markdown({ markdown, outputPath: filePath, theme: 'light' }); break;
        }
        notifySuccess('导出成功: ' + filePath);
      } else {
        const target = PANDOC_TARGET_MAP[format as keyof typeof PANDOC_TARGET_MAP];
        if (!target) return;
        const pandoc = await desktopApi.export.checkPandoc();
        if (!pandoc.available) {
          notifyWarning('需要安装 Pandoc', '打开官网', () => desktopApi.shell.openExternal('https://pandoc.org/installing.html'));
          return;
        }
        await desktopApi.export.pandoc({ markdown, outputPath: filePath, pandocTarget: target, sourcePath: activeDocument.filePath || undefined, theme: 'light' });
        notifySuccess('导出成功: ' + filePath);
      }
    } catch (e: any) {
      notifyError('导出失败: ' + (e.message ?? String(e)));
    }
  }, [activeDocument]);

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
      {/* Menu */}
      <div style={{ display: 'flex', gap: 2, WebkitAppRegion: 'no-drag' as React.CSSProperties['WebkitAppRegion'] }}>
        <MenuDropdown label="文件" items={[
          { id: 'new', label: '新建文件', action: handleNewFile, shortcut: 'Ctrl+N' },
          { id: 'open', label: '打开文件', action: handleOpenFile, shortcut: 'Ctrl+O' },
          { id: 'open-folder', label: '打开文件夹', action: handleOpenFolder },
          { type: 'separator' },
          { id: 'save', label: '保存', action: handleSave, shortcut: 'Ctrl+S', disabled: !hasOpenDoc },
          { id: 'save-as', label: '另存为', action: handleSaveAs, disabled: !hasOpenDoc },
          { id: 'version-history', label: '版本历史', action: () => openModal('version-history'), disabled: !activeDocument?.isInSyncFolder },
          { id: 'close', label: '关闭', action: async () => { if (activeDocument) { const ok = await closeFile(activeDocument.id); if (!ok) openModal('unsaved-changes'); } }, disabled: !hasOpenDoc },
          { type: 'separator' },
          { id: 'export', label: '导出', disabled: !hasOpenDoc, children: [
            { id: 'export-pdf', label: 'PDF', action: () => handleExport('pdf') },
            { id: 'export-html', label: 'HTML', action: () => handleExport('html') },
            { id: 'export-html-plain', label: 'HTML (无样式)', action: () => handleExport('html-plain') },
            { id: 'export-png', label: '图像 PNG', action: () => handleExport('png') },
            { id: 'export-markdown', label: 'Markdown 副本', action: () => handleExport('markdown') },
            { type: 'separator' },
            { id: 'export-docx', label: 'Word (.docx)', action: () => handleExport('docx') },
            { id: 'export-odt', label: 'OpenOffice (.odt)', action: () => handleExport('odt') },
            { id: 'export-rtf', label: 'RTF', action: () => handleExport('rtf') },
            { id: 'export-epub', label: 'EPUB', action: () => handleExport('epub') },
            { id: 'export-latex', label: 'LaTeX', action: () => handleExport('latex') },
            { type: 'separator' },
            { id: 'export-mediawiki', label: 'MediaWiki', action: () => handleExport('mediawiki') },
            { id: 'export-rst', label: 'reStructuredText', action: () => handleExport('rst') },
            { id: 'export-textile', label: 'Textile', action: () => handleExport('textile') },
            { id: 'export-opml', label: 'OPML', action: () => handleExport('opml') },
          ]},
          { type: 'separator' },
          { id: 'exit', label: '退出', disabled: true },
        ]} />
        <MenuDropdown label="编辑" items={[
          { id: 'undo', label: '撤销', disabled: true, shortcut: 'Ctrl+Z' },
          { id: 'redo', label: '重做', disabled: true, shortcut: 'Ctrl+Y' },
          { type: 'separator' },
          { id: 'find', label: '查找', disabled: true, shortcut: 'Ctrl+F' },
          { id: 'replace', label: '替换', disabled: true, shortcut: 'Ctrl+H' },
        ]} />
        <MenuDropdown label="视图" items={[
          { id: 'toggle-sidebar', label: '显示侧边栏', action: toggleSidebarHidden, checked: !sidebarHidden },
          { type: 'separator' },
          { id: 'edit-mode', label: '编辑模式', children: [
            { id: 'mode-source', label: '源码模式', action: () => setMode('source'), checked: mode === 'source' },
            { id: 'mode-preview', label: '预览模式', action: () => setMode('preview'), checked: mode === 'preview' },
            { id: 'mode-hybrid', label: '混合模式', action: () => setMode('hybrid'), checked: mode === 'hybrid' },
          ]},
          { type: 'separator' },
          { id: 'theme-mode', label: '主题模式', children: [
            { id: 'theme-system', label: '跟随系统', action: () => setThemeMode('system'), checked: themeMode === 'system' },
            { id: 'theme-light', label: '浅色模式', action: () => setThemeMode('light'), checked: themeMode === 'light' },
            { id: 'theme-dark', label: '深色模式', action: () => setThemeMode('dark'), checked: themeMode === 'dark' },
          ]},
          { id: 'accent', label: '主题色', children: [
            ...ACCENT_PRESETS.map((p) => ({
              id: `accent-${p.name}`,
              label: p.name,
              action: () => setAccentColor(p.value),
              checked: accentColor === p.value,
            })),
            { id: 'accent-custom', label: '自定义主题色...', action: handleCustomAccent },
          ]},
        ]} />
        <MenuDropdown label="插入" items={[
          { id: 'insert-code', label: '代码块', disabled: true },
          { id: 'insert-math', label: '数学公式', disabled: true },
          { id: 'insert-mermaid', label: 'Mermaid 图', disabled: true },
          { id: 'insert-table', label: '表格', disabled: true },
          { id: 'insert-quote', label: '引用块', disabled: true },
        ]} />
        <MenuDropdown label="帮助" items={[
          { id: 'shortcuts', label: '快捷键', disabled: true },
          { id: 'about', label: '关于 Doc.', disabled: true },
        ]} />
      </div>

      <div style={{ flex: 1 }} />

    </div>
  );
}

interface MenuItem {
  type?: 'separator';
  id?: string;
  label?: string;
  action?: () => void;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  children?: MenuItem[];
}

function MenuDropdown({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = React.useState(false);
  const [activeSubId, setActiveSubId] = React.useState<string | null>(null);

  const closeAll = () => { setOpen(false); setActiveSubId(null); };

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => { setOpen(false); setActiveSubId(null); }}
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
        <div className="acrylic-panel overlayIn" style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          minWidth: 220,
          borderRadius: '12px',
          padding: '6px 0',
          zIndex: 1000,
          userSelect: 'none',
          animation: 'overlayIn var(--motion-fast) var(--motion-ease)',
        }}>
          {items.map((item, i) => renderMenuItem(item, i, closeAll, activeSubId, setActiveSubId))}
        </div>
      )}
    </div>
  );
}

function renderMenuItem(
  item: MenuItem,
  i: number,
  closeAll: () => void,
  activeSubId: string | null,
  setActiveSubId: (id: string | null) => void,
): React.ReactNode {
  if (item.type === 'separator') {
    return <div key={i} style={{ height: 1, background: 'var(--border)', margin: '4px 8px' }} />;
  }

  const hasChildren = !!(item.children && item.children.length > 0);
  const subOpen = activeSubId === item.id;

  return (
    <div
      key={item.id || i}
      style={{ position: 'relative' }}
      onMouseEnter={() => {
        if (hasChildren && !item.disabled) setActiveSubId(item.id!);
      }}
      onMouseLeave={() => {
        if (hasChildren && !item.disabled) setActiveSubId(null);
      }}
    >
      <button
        disabled={item.disabled}
        onClick={() => {
          if (item.disabled) return;
          if (hasChildren) return; // don't close — submenu handles it
          item.action?.();
          closeAll();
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
          border: 'none',
        }}
        onMouseEnter={(e) => {
          if (!item.disabled) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)';
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {item.checked && <span style={{ color: 'var(--accent-text)', fontSize: 13, width: 16, textAlign: 'center' }}>✓</span>}
          {!item.checked && <span style={{ width: 16 }} />}
          <span>{item.label}</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {item.shortcut && (
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.shortcut}</span>
          )}
          {hasChildren && (
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>›</span>
          )}
        </span>
      </button>

      {/* Submenu */}
      {hasChildren && subOpen && (
        <div className="acrylic-panel" style={{
          position: 'absolute',
          left: '100%',
          top: -6,
          minWidth: 200,
          borderRadius: '12px',
          padding: '6px 0',
          zIndex: 1001,
          userSelect: 'none',
          animation: 'overlayIn var(--motion-fast) var(--motion-ease)',
        }}>
          {item.children!.map((child, ci) => {
            if (child.type === 'separator') {
              return <div key={ci} style={{ height: 1, background: 'var(--border)', margin: '4px 8px' }} />;
            }
            return (
              <button
                key={child.id || ci}
                disabled={child.disabled}
                onClick={() => {
                  if (child.disabled) return;
                  child.action?.();
                  closeAll();
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  width: '100%',
                  padding: '7px 16px',
                  fontSize: 13,
                  color: child.disabled ? 'var(--text-muted)' : 'var(--text-primary)',
                  background: 'transparent',
                  cursor: child.disabled ? 'default' : 'pointer',
                  textAlign: 'left',
                  userSelect: 'none',
                  border: 'none',
                }}
                onMouseEnter={(e) => {
                  if (!child.disabled) (e.currentTarget as HTMLElement).style.background = 'var(--surface-hover)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'transparent';
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {child.checked && <span style={{ color: 'var(--accent-text)', fontSize: 13, width: 16, textAlign: 'center' }}>✓</span>}
                  {!child.checked && <span style={{ width: 16 }} />}
                  <span>{child.label}</span>
                </span>
                {child.shortcut && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{child.shortcut}</span>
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
