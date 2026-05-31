import { useEditorStore } from '../stores/editor-store';
import type { SidebarTab } from '@doc/core/types';

export function SidebarTabSwitch() {
  const activeTab = useEditorStore((s) => s.sidebarTab);
  const setSidebarTab = useEditorStore((s) => s.setSidebarTab);

  return (
    <div style={{ padding: '12px 16px', paddingRight: 40, userSelect: 'none' }}>
      <div style={{
        display: 'flex',
        background: 'var(--surface-muted)',
        borderRadius: 'var(--radius-pill)',
        padding: 3,
        height: 36,
      }}>
        <TabButton
          active={activeTab === 'files'}
          onClick={() => setSidebarTab('files')}
          label="文件"
        />
        <TabButton
          active={activeTab === 'outline'}
          onClick={() => setSidebarTab('outline')}
          label="大纲"
        />
      </div>
    </div>
  );
}

function TabButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1,
        height: 30,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 'var(--radius-pill)',
        fontSize: 13,
        fontWeight: active ? 600 : 400,
        color: active ? 'var(--accent)' : 'var(--text-muted)',
        background: active ? 'var(--surface)' : 'transparent',
        boxShadow: active ? '0 1px 3px rgba(0,0,0,0.06)' : 'none',
        transition: 'background-color var(--motion-fast) var(--motion-ease), color var(--motion-fast) var(--motion-ease), box-shadow var(--motion-fast) var(--motion-ease)',
      }}
    >
      {label}
    </button>
  );
}
