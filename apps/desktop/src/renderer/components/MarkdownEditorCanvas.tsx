import { useRef, useEffect } from 'react';
import { useEditorStore } from '../stores/editor-store';
import { useDocumentStore } from '../stores/document-store';
import { SourceMarkdownEditor } from './SourceMarkdownEditor';
import { MarkdownPreview } from './MarkdownPreview';
import {
  MilkdownHybridEditor,
  restoreModeSwitchAnchor,
} from './MilkdownHybridEditor';

export function MarkdownEditorCanvas() {
  const mode = useEditorStore((s) => s.mode);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const docId = activeDocument?.id ?? '';
  const scrollRef = useRef<HTMLDivElement>(null);

  // Restore position after mode / document switch
  useEffect(() => {
    restoreModeSwitchAnchor(mode, docId, scrollRef.current);
  }, [mode, docId]);

  return (
    <div
      ref={scrollRef}
      data-scroll-container
      style={{
        flex: 1,
        overflow: 'auto',
      }}
    >
      <div style={{
        maxWidth: 840,
        margin: '0 auto',
        padding: '56px 32px 120px',
      }}>
        {mode === 'source' && <SourceMarkdownEditor />}
        {mode === 'preview' && <MarkdownPreview />}
        {mode === 'hybrid' && activeDocument && (
          <MilkdownHybridEditor
            documentId={activeDocument.id}
            content={activeDocument.content}
          />
        )}
      </div>
    </div>
  );
}
