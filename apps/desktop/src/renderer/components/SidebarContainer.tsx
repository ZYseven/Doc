import { useEditorStore } from '../stores/editor-store';
import { SidebarTabSwitch } from './SidebarTabSwitch';
import { FileSidebar } from './FileSidebar';
import { OutlineSidebar } from './OutlineSidebar';

export function SidebarContainer() {
  const sidebarCollapsed = useEditorStore((s) => s.sidebarCollapsed);
  const sidebarTab = useEditorStore((s) => s.sidebarTab);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);

  if (sidebarCollapsed) {
    return (
      <div style={{
        width: 32,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        paddingTop: 12,
        background: 'var(--surface)',
        borderRight: '1px solid var(--border)',
        flexShrink: 0,
        position: 'relative',
      }}>
        {/* Collapse button - top right, inside the sidebar */}
        <button
          onClick={toggleSidebar}
          title="展开侧边栏"
          style={collapseButtonStyle}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div style={{
      width: 'var(--sidebar-width)',
      minWidth: 240,
      maxWidth: 360,
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      flexShrink: 0,
      overflow: 'hidden',
      position: 'relative',
    }}>
      {/* Collapse button - top right, inside the sidebar */}
      <button
        onClick={toggleSidebar}
        title="折叠侧边栏"
        style={{
          ...collapseButtonStyle,
          position: 'absolute',
          top: 8,
          right: 8,
          zIndex: 10,
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <SidebarTabSwitch />
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {sidebarTab === 'files' ? <FileSidebar /> : <OutlineSidebar />}
      </div>
    </div>
  );
}

const collapseButtonStyle: React.CSSProperties = {
  width: 20,
  height: 20,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 4,
  background: 'transparent',
  color: 'var(--text-muted)',
  border: 'none',
  cursor: 'pointer',
  fontSize: 14,
  opacity: 0.6,
  transition: 'opacity 0.15s',
};
