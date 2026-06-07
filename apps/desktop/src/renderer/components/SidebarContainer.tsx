import { useEditorStore } from '../stores/editor-store';
import { SidebarTabSwitch } from './SidebarTabSwitch';
import { FileSidebar } from './FileSidebar';
import { OutlineSidebar } from './OutlineSidebar';

const sidebarCollapsedWidth = 32;

export function SidebarContainer() {
  const sidebarHidden = useEditorStore((s) => s.sidebarHidden);
  const sidebarCollapsed = useEditorStore((s) => s.sidebarCollapsed);
  const sidebarTab = useEditorStore((s) => s.sidebarTab);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);

  if (sidebarHidden) {
    return null;
  }

  return (
    <div style={{
      width: sidebarCollapsed ? sidebarCollapsedWidth : 'var(--sidebar-width)',
      minWidth: sidebarCollapsed ? sidebarCollapsedWidth : 240,
      maxWidth: sidebarCollapsed ? sidebarCollapsedWidth : 360,
      display: 'flex',
      flexDirection: 'column',
      alignItems: sidebarCollapsed ? 'center' : 'stretch',
      paddingTop: sidebarCollapsed ? 12 : 0,
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      flexShrink: 0,
      overflow: 'hidden',
      position: 'relative',
      transition: 'width var(--motion-normal) var(--motion-ease), min-width var(--motion-normal) var(--motion-ease), max-width var(--motion-normal) var(--motion-ease)',
    }}>
      <button
        onClick={toggleSidebar}
        title={sidebarCollapsed ? '展开侧边栏' : '折叠侧边栏'}
        style={{
          ...collapseButtonStyle,
          ...(sidebarCollapsed ? {} : { position: 'absolute', top: 8, right: 8, zIndex: 10 }),
        }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {sidebarCollapsed ? (
            <polyline points="9 18 15 12 9 6" />
          ) : (
            <polyline points="15 18 9 12 15 6" />
          )}
        </svg>
      </button>

      {!sidebarCollapsed && (
        <div style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'sidebarContentIn var(--motion-normal) var(--motion-ease)',
        }}>
          <SidebarTabSwitch />
          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {sidebarTab === 'files' ? <FileSidebar /> : <OutlineSidebar />}
          </div>
        </div>
      )}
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
  transition: 'opacity var(--motion-fast) var(--motion-ease), background-color var(--motion-fast) var(--motion-ease)',
  userSelect: 'none',
};
