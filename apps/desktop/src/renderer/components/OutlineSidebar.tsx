import { useEditorStore } from '../stores/editor-store';

export function OutlineSidebar() {
  const outline = useEditorStore((s) => s.outline);

  if (outline.length === 0) {
    return (
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        color: 'var(--text-muted)',
        fontSize: 13,
        textAlign: 'center',
      }}>
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" style={{ marginBottom: 12, opacity: 0.4 }}>
          <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
        </svg>
        打开文档后，这里会显示大纲
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: '8px 12px' }}>
      {outline.map((node) => (
        <button
          key={node.id}
          onClick={() => {
            const editor = document.querySelector('.cm-editor');
            if (editor) {
              const view = (editor as unknown as { cmView?: { view?: { dispatch: (tx: unknown) => void; state: { doc: { lineAt: (n: number) => { from: number; to: number } } } } } }).cmView?.view;
              if (view) {
                const line = view.state.doc.lineAt(node.line > 0 ? node.line : 1);
                if (line.from !== null) {
                  // Scroll to line via DOM
                  const cmContent = editor.querySelector('.cm-content');
                  if (cmContent) {
                    const lineEl = cmContent.children[node.line - 1] as HTMLElement;
                    if (lineEl) lineEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }
                }
              }
            }
          }}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 8px',
            paddingLeft: 8 + (node.level - 1) * 16,
            background: node.active ? 'var(--accent-soft)' : 'transparent',
            color: node.active ? 'var(--accent)' : 'var(--text-secondary)',
            fontSize: 13 - (node.level - 1) * 0.5,
            fontWeight: node.level <= 2 ? 500 : 400,
            borderRadius: 'var(--radius-sm)',
            textAlign: 'left',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          <span style={{
            width: 4,
            height: 4,
            borderRadius: '50%',
            background: node.active ? 'var(--accent)' : 'var(--text-muted)',
            flexShrink: 0,
            opacity: node.active ? 1 : 0.5,
          }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {node.title}
          </span>
        </button>
      ))}
    </div>
  );
}
