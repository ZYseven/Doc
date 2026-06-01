import { useRef, useEffect } from 'react';
import { useEditorStore } from '../stores/editor-store';
import { useDocumentStore } from '../stores/document-store';
import { SourceMarkdownEditor } from './SourceMarkdownEditor';
import { MarkdownPreview } from './MarkdownPreview';
import { MilkdownHybridEditor } from './MilkdownHybridEditor';

// Preserve scroll position across mode switches
let lastScrollTop = 0;

export function MarkdownEditorCanvas() {
  const mode = useEditorStore((s) => s.mode);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Save scroll position before mode changes
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      lastScrollTop = el.scrollTop;
    }
  }, [mode]);

  // Restore scroll position after editor mounts
  useEffect(() => {
    const el = scrollRef.current;
    if (el && lastScrollTop > 0) {
      // Defer to next paint so the new editor has laid out
      requestAnimationFrame(() => {
        el.scrollTop = lastScrollTop;
      });
    }
  });

  return (
    <div
      ref={scrollRef}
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
