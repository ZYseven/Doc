import { useEditorStore } from '../stores/editor-store';
import { SourceMarkdownEditor } from './SourceMarkdownEditor';
import { MarkdownPreview } from './MarkdownPreview';

export function MarkdownEditorCanvas() {
  const mode = useEditorStore((s) => s.mode);

  return (
    <div style={{
      flex: 1,
      overflow: 'auto',
    }}>
      <div style={{
        maxWidth: 860,
        margin: '0 auto',
        padding: '56px 72px 132px',
      }}>
        {mode === 'source' && <SourceMarkdownEditor />}
        {mode === 'preview' && <MarkdownPreview />}
      </div>
    </div>
  );
}
