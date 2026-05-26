import { useEditorStore } from './stores/editor-store';
import { DesktopAppShell } from './components/DesktopAppShell';
import { WindowTitleBar } from './components/WindowTitleBar';
import { SidebarContainer } from './components/SidebarContainer';
import { EditorWorkspace } from './components/EditorWorkspace';
import { DocumentBottomStatusBar } from './components/DocumentBottomStatusBar';
import { ModalHost } from './components/ModalHost';

export function App() {
  const themeMode = useEditorStore((s) => s.themeMode);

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
