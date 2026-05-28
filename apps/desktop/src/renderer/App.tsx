import { useEffect } from 'react';
import { useEditorStore } from './stores/editor-store';
import { useSyncStore } from './stores/sync-store';
import { useDocumentStore } from './stores/document-store';
import { DesktopAppShell } from './components/DesktopAppShell';
import { WindowTitleBar } from './components/WindowTitleBar';
import { SidebarContainer } from './components/SidebarContainer';
import { EditorWorkspace } from './components/EditorWorkspace';
import { DocumentBottomStatusBar } from './components/DocumentBottomStatusBar';
import { ModalHost } from './components/ModalHost';
import { ContextMenuLayer } from './components/ContextMenuLayer';
import { InputDialogHost, ConfirmDialogHost } from './components/InputDialog';
import { desktopApi } from './api';

type EffectiveTheme = 'light' | 'dark';

export function resolveEffectiveTheme(themeMode: string): EffectiveTheme {
  if (themeMode === 'dark') return 'dark';
  if (themeMode === 'light') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const themeMode = useEditorStore((s) => s.themeMode);
  const setThemeMode = useEditorStore((s) => s.setThemeMode);
  const initFromSettings = useSyncStore((s) => s.initFromSettings);

  const effectiveTheme = resolveEffectiveTheme(themeMode);

  // Initialize from settings on mount
  useEffect(() => {
    desktopApi.settings.get().then((config) => {
      if (config?.appearance?.themeMode) {
        setThemeMode(config.appearance.themeMode);
      }
    }).catch(() => { /* mock or unavailable — use defaults */ });
    // Sync store initializes itself from settings (gitConfigured, hasRemote, status)
    initFromSettings().then(() => {
      // Recompute sync membership for already-open documents
      useDocumentStore.getState().recomputeSyncMembership();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist theme changes to config whenever themeMode changes
  useEffect(() => {
    desktopApi.settings.update({ appearance: { themeMode } }).catch(() => {});
  }, [themeMode]);

  // Listen for system theme changes when mode is 'system'
  useEffect(() => {
    if (themeMode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      const next = resolveEffectiveTheme('system');
      document.documentElement.setAttribute('data-theme', next);
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [themeMode]);

  // Sync effectiveTheme to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
  }, [effectiveTheme]);

  return (
    <div data-theme={effectiveTheme} style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <DesktopAppShell>
        <WindowTitleBar />
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
          <SidebarContainer />
          <EditorWorkspace />
        </div>
        <DocumentBottomStatusBar />
      </DesktopAppShell>
      <ModalHost />
      <ContextMenuLayer />
      <InputDialogHost />
      <ConfirmDialogHost />
    </div>
  );
}
