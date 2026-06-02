import { useEffect } from 'react';
import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { MarkdownEditorCanvas } from './MarkdownEditorCanvas';
import { flushHybridEditor, saveModeSwitchAnchor } from './MilkdownHybridEditor';

export function EditorWorkspace() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const mode = useEditorStore((s) => s.mode);
  const setMode = useEditorStore((s) => s.setMode);

  // Global Ctrl+/ shortcut to toggle between source and hybrid
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === '/') {
        e.preventDefault();
        saveModeSwitchAnchor();
        setMode(mode === 'source' ? 'hybrid' : 'source');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, setMode]);

  // Global Ctrl+S — flush hybrid editor before save, then delegate to store
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        const currentMode = useEditorStore.getState().mode;
        if (currentMode === 'hybrid') {
          flushHybridEditor();
        }
        useDocumentStore.getState().saveActiveDocument();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (!activeDocument) {
    return (
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--page-bg)',
        color: 'var(--text-muted)',
        userSelect: 'none',
      }}>
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="1" style={{ marginBottom: 16, opacity: 0.3 }}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
        <div style={{ fontSize: 16, fontWeight: 500, marginBottom: 6 }}>打开一个 Markdown 文档开始写作</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
          Ctrl+O 打开文件，或从左侧文件树选择
        </div>
      </div>
    );
  }

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--page-bg)',
      overflow: 'hidden',
    }}>
      <MarkdownEditorCanvas />
    </div>
  );
}
