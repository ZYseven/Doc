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
      }}>
        <button
          onClick={toggleSidebar}
          title="展开侧边栏"
          style={{
            width: 24,
            height: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 'var(--radius-sm)',
            background: 'transparent',
            color: 'var(--text-muted)',
            fontSize: 16,
          }}
        >
          &rarr;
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
    }}>
      <SidebarTabSwitch />
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {sidebarTab === 'files' ? <FileSidebar /> : <OutlineSidebar />}
      </div>
      <div style={{
        padding: '8px 16px',
        borderTop: '1px solid var(--border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <button
          onClick={toggleSidebar}
          title="折叠侧边栏"
          style={{
            width: 24,
            height: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 'var(--radius-sm)',
            background: 'transparent',
            color: 'var(--text-muted)',
          }}
        >
          &larr;
        </button>
      </div>
    </div>
  );
}
