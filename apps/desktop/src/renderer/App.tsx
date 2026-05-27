import { useEffect } from 'react';
import { useEditorStore } from './stores/editor-store';
import { DesktopAppShell } from './components/DesktopAppShell';
import { WindowTitleBar } from './components/WindowTitleBar';
import { SidebarContainer } from './components/SidebarContainer';
import { EditorWorkspace } from './components/EditorWorkspace';
import { DocumentBottomStatusBar } from './components/DocumentBottomStatusBar';
import { ModalHost } from './components/ModalHost';

export function App() {
  const themeMode = useEditorStore((s) => s.themeMode);

  // Sync theme to <html> so body, scrollbar, and :root-level variables follow the theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    return () => {
      document.documentElement.removeAttribute('data-theme');
    };
  }, [themeMode]);

  // Keep inner data-theme for child selectors that reference [data-theme]
  return (
    <div data-theme={themeMode} style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <DesktopAppShell>
        <WindowTitleBar />
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
          <SidebarContainer />
          <EditorWorkspace />
        </div>
        <DocumentBottomStatusBar />
      </DesktopAppShell>
      <ModalHost />
    </div>
  );
}
