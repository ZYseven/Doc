import { useMemo, useEffect, useRef } from 'react';
import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { renderMarkdown, extractOutline, renderMermaidDiagrams } from '../lib/markdown-renderer';

export function MarkdownPreview() {
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const containerRef = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    if (!activeDocument) return '';
    return renderMarkdown(activeDocument.content, {
      enableMath: true,
      enableMermaid: true,
      enableHighlight: true,
    });
  }, [activeDocument?.content, activeDocument?.id]);

  // Update outline
  useEffect(() => {
    if (activeDocument) {
      useEditorStore.getState().setOutline(extractOutline(activeDocument.content));
    }
  }, [activeDocument?.content, activeDocument?.id]);

  // Render Mermaid diagrams after DOM update
  useEffect(() => {
    if (containerRef.current) {
      // Small delay to ensure DOM is painted
      const timer = setTimeout(() => {
        renderMermaidDiagrams(containerRef.current!);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [html]);

  if (!activeDocument) return null;

  return (
    <div
      ref={containerRef}
      className="markdown-preview"
      dangerouslySetInnerHTML={{ __html: html }}
      style={{ minHeight: 'calc(100vh - 220px)' }}
    />
  );
}
