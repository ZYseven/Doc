import { useEffect } from 'react';
import { useEditorStore } from './stores/editor-store';
import { useSyncStore } from './stores/sync-store';
import { useDocumentStore } from './stores/document-store';
import { useModalStore } from './stores/modal-store';
import { DesktopAppShell } from './components/DesktopAppShell';
import { WindowTitleBar } from './components/WindowTitleBar';
import { SidebarContainer } from './components/SidebarContainer';
import { EditorWorkspace } from './components/EditorWorkspace';
import { DocumentBottomStatusBar } from './components/DocumentBottomStatusBar';
import { ModalHost } from './components/ModalHost';
import { NotificationHost } from './components/NotificationHost';
import { ContextMenuLayer } from './components/ContextMenuLayer';
import { InputDialogHost, ConfirmDialogHost } from './components/InputDialog';
import { desktopApi } from './api';

type EffectiveTheme = 'light' | 'dark';

export function resolveEffectiveTheme(themeMode: string): EffectiveTheme {
  if (themeMode === 'dark') return 'dark';
  if (themeMode === 'light') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Parse hex color (#RGB or #RRGGBB) to RGB components. Returns null on invalid input. */
export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!hex || typeof hex !== 'string') return null;
  const h = hex.trim();
  const match = h.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!match) return null;
  let r: number, g: number, b: number;
  if (match[1].length === 3) {
    r = parseInt(match[1][0] + match[1][0], 16);
    g = parseInt(match[1][1] + match[1][1], 16);
    b = parseInt(match[1][2] + match[1][2], 16);
  } else {
    r = parseInt(match[1].substring(0, 2), 16);
    g = parseInt(match[1].substring(2, 4), 16);
    b = parseInt(match[1].substring(4, 6), 16);
  }
  return { r, g, b };
}

const DEFAULT_ACCENT = '#7E6BE8';

/** Apply accent color to CSS custom properties on <html>. Falls back to default on invalid input. */
export function applyAccentColor(hex: string) {
  const rgb = hexToRgb(hex) || hexToRgb(DEFAULT_ACCENT)!;
  const s = document.documentElement.style;
  s.setProperty('--accent', hexToRgb(hex) ? hex : DEFAULT_ACCENT);
  s.setProperty('--accent-r', String(rgb.r));
  s.setProperty('--accent-g', String(rgb.g));
  s.setProperty('--accent-b', String(rgb.b));
}

export function App() {
  const themeMode = useEditorStore((s) => s.themeMode);
  const setThemeMode = useEditorStore((s) => s.setThemeMode);
  const setAccentColor = useEditorStore((s) => s.setAccentColor);
  const accentColor = useEditorStore((s) => s.accentColor);
  const initFromSettings = useSyncStore((s) => s.initFromSettings);
  const openModal = useModalStore((s) => s.openModal);

  const effectiveTheme = resolveEffectiveTheme(themeMode);

  // Initialize from settings on mount
  useEffect(() => {
    desktopApi.settings.get().then((config) => {
      if (config?.appearance?.themeMode) {
        setThemeMode(config.appearance.themeMode);
      }
      if (config?.appearance?.accentColor) {
        setAccentColor(config.appearance.accentColor);
        applyAccentColor(config.appearance.accentColor);
      } else {
        applyAccentColor(DEFAULT_ACCENT);
      }
    }).catch(() => {
      applyAccentColor(DEFAULT_ACCENT);
    });
    // Sync store initializes itself from settings (gitConfigured, hasRemote, status)
    initFromSettings().then(() => {
      // Recompute sync membership for already-open documents
      useDocumentStore.getState().recomputeSyncMembership();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist theme & accent changes to config whenever they change
  useEffect(() => {
    desktopApi.settings.update({
      appearance: { themeMode, accentColor },
    } as Parameters<typeof desktopApi.settings.update>[0]).catch(() => {});
  }, [themeMode, accentColor]);

  // Apply accent CSS vars whenever accentColor changes
  useEffect(() => {
    applyAccentColor(accentColor);
  }, [accentColor]);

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

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        useDocumentStore.getState().createUntitled();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // App close guard — check for unsaved documents
  useEffect(() => {
    const unsub = desktopApi.on('app:before-close', () => {
      const store = useDocumentStore.getState();
      const dirtyDocs = store.openDocuments.filter((d) => d.isDirty);
      if (dirtyDocs.length === 0) {
        desktopApi.app.confirmClose();
        return;
      }
      // Activate the first dirty doc and show unsaved dialog
      store.setActiveDocument(dirtyDocs[0].id);
      openModal('unsaved-changes', { reason: 'app-close' });
    });
    return unsub;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Listen for sync repo readiness state from main process
  useEffect(() => {
    // Passive listener for future updates via IPC events
    const unsubscribe = desktopApi.on('sync-repo:ready-state', (payload: any) => {
      const { state, error, needsInitialization } = payload;

      if (needsInitialization) {
        useSyncStore.getState().setSyncRepoNeedsInitialization(true);
        return;
      }

      useSyncStore.getState().setSyncRepoReadyState(state, error);

      if (state === 'ready') {
        // Now that repo is ready, set isGitRepoReady and refresh status
        useSyncStore.getState().setIsGitRepoReady(true);
        useSyncStore.getState().refreshStatus();
      }
    });

    // Active query: catch up if the IPC event was already sent before listener was set up
    desktopApi.sync.getRepoReadyState().then((result) => {
      if (result?.ready) {
        useSyncStore.getState().setSyncRepoReadyState('ready');
        useSyncStore.getState().setIsGitRepoReady(true);
        useSyncStore.getState().refreshStatus();
      }
    }).catch(() => {
      // Query not available yet; the event listener will catch up
    });

    return unsubscribe;
  }, []);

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
      <NotificationHost />
      <ContextMenuLayer />
      <InputDialogHost />
      <ConfirmDialogHost />
    </div>
  );
}
