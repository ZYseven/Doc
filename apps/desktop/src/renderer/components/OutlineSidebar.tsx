import { useCallback } from 'react';
import { useEditorStore } from '../stores/editor-store';
import { currentEditorView } from './SourceMarkdownEditor';
import { navigateHybridToHeading } from './MilkdownHybridEditor';

export function OutlineSidebar() {
  const outline = useEditorStore((s) => s.outline);
  const activeOutlineId = useEditorStore((s) => s.activeOutlineId);
  const setActiveOutlineId = useEditorStore((s) => s.setActiveOutlineId);
  const mode = useEditorStore((s) => s.mode);

  const handleClick = useCallback((node: { id: string; level: number; title: string; line: number }) => {
    setActiveOutlineId(node.id);

    if (mode === 'source') {
      const view = currentEditorView;
      if (view) {
        const pos = view.state.doc.line(node.line > 0 ? node.line : 1).from;
        view.dispatch({
          selection: { anchor: pos, head: pos },
          scrollIntoView: true,
        });
        view.focus();
      }
    } else if (mode === 'hybrid') {
      // Compute occurrence index for disambiguation of duplicate headings
      const occurrence = outline
        .filter((n) => n.title === node.title && n.level === node.level)
        .findIndex((n) => n.id === node.id);
      navigateHybridToHeading(node.title, node.level, Math.max(0, occurrence));
    } else {
      // Preview mode: scroll to heading element by id
      const el = document.getElementById(node.id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [mode, setActiveOutlineId, outline]);

  if (outline.length === 0) {
    return (
      <div className="ui-no-select" style={{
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
    <div className="ui-no-select" style={{ flex: 1, overflow: 'auto', padding: '8px 12px' }}>
      {outline.map((node) => {
        const isActive = activeOutlineId === node.id;
        return (
          <button
            key={node.id}
            onClick={() => handleClick(node)}
            title={node.title}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 8px',
              paddingLeft: 8 + (node.level - 1) * 16,
              background: isActive ? 'var(--accent-soft)' : 'transparent',
              color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
              fontSize: 13 - (node.level - 1) * 0.5,
              fontWeight: node.level <= 2 ? 500 : 400,
              borderRadius: 'var(--radius-sm)',
              textAlign: 'left',
              border: 'none',
              cursor: 'pointer',
              transition: 'background-color var(--motion-fast) var(--motion-ease), color var(--motion-fast) var(--motion-ease)',
            }}
          >
            <span style={{
              width: 4,
              height: 4,
              borderRadius: '50%',
              background: isActive ? 'var(--accent)' : 'var(--text-muted)',
              flexShrink: 0,
              opacity: isActive ? 1 : 0.5,
              transition: 'background-color var(--motion-fast) var(--motion-ease), opacity var(--motion-fast) var(--motion-ease)',
            }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {node.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}
