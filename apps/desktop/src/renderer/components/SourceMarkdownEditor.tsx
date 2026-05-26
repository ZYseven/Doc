import { useEffect, useRef, useCallback } from 'react';
import { EditorView, keymap, placeholder, highlightSpecialChars, drawSelection } from '@codemirror/view';
import { EditorState, type Extension } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { closeBrackets } from '@codemirror/autocomplete';
import { tags } from '@lezer/highlight';
import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { extractOutline } from '../lib/markdown-renderer';

const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.8em', fontWeight: '700', color: 'var(--text-primary)' },
  { tag: tags.heading2, fontSize: '1.5em', fontWeight: '600', color: 'var(--text-primary)' },
  { tag: tags.heading3, fontSize: '1.3em', fontWeight: '600', color: 'var(--text-primary)' },
  { tag: tags.heading4, fontSize: '1.1em', fontWeight: '600', color: 'var(--text-primary)' },
  { tag: tags.emphasis, fontStyle: 'italic', color: 'var(--text-primary)' },
  { tag: tags.strong, fontWeight: '700', color: 'var(--text-primary)' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--text-muted)' },
  { tag: tags.url, color: 'var(--accent)', textDecoration: 'underline' },
  { tag: tags.labelName, color: 'var(--accent)' },
  { tag: tags.contentSeparator, color: 'var(--text-secondary)' },
  { tag: tags.monospace, fontFamily: "'JetBrains Mono', 'SF Mono', Consolas, monospace", color: 'var(--accent-hover)' },
  { tag: tags.processingInstruction, color: 'var(--text-muted)' },
  { tag: tags.quote, color: 'var(--text-secondary)', fontStyle: 'italic' },
  { tag: tags.list, color: 'var(--accent)' },
  { tag: tags.bool, color: 'var(--accent)' },
]);

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '16px',
    fontFamily: '"Iowan Old Style", "Palatino Linotype", "Noto Serif SC", Georgia, serif',
    color: 'var(--text-primary)',
    background: 'transparent',
  },
  '.cm-content': {
    padding: '0',
    lineHeight: '1.9',
    minHeight: 'calc(100vh - 220px)',
    caretColor: 'var(--accent)',
  },
  '.cm-cursor': {
    borderLeftColor: 'var(--accent)',
  },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '.cm-selectionBackground': {
    backgroundColor: 'var(--accent-soft) !important',
  },
  '.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--accent-soft) !important',
  },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--text-muted)',
    border: 'none',
    fontSize: '11px',
    paddingRight: '10px',
    display: 'none',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--accent)',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--surface-muted)',
    color: 'var(--text-muted)',
    border: '1px solid var(--border)',
    borderRadius: '4px',
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    boxShadow: 'var(--shadow-soft)',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-searchMatch': {
    backgroundColor: 'var(--warning)',
  },
  '.cm-searchMatch-selected': {
    backgroundColor: 'var(--accent)',
  },
});

export function SourceMarkdownEditor() {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const activeDocument = useDocumentStore((s) => s.activeDocument);
  const updateContent = useDocumentStore((s) => s.updateContent);

  // Update editor content when document changes externally
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !activeDocument) return;

    const currentContent = view.state.doc.toString();
    if (activeDocument.content !== currentContent) {
      view.dispatch({
        changes: {
          from: 0,
          to: currentContent.length,
          insert: activeDocument.content,
        },
      });
      useEditorStore.getState().setOutline(extractOutline(activeDocument.content));
    }
  }, [activeDocument?.id, activeDocument?.savedContentHash]);

  // Create editor
  useEffect(() => {
    if (!containerRef.current) return;

    if (viewRef.current) {
      viewRef.current.destroy();
      viewRef.current = null;
    }

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged && activeDocument) {
        const content = update.state.doc.toString();
        updateContent(activeDocument.id, content);
        useEditorStore.getState().setOutline(extractOutline(content));
      }
    });

    const saveKeymap = keymap.of([{
      key: 'Mod-s',
      run: () => {
        useDocumentStore.getState().saveActiveDocument();
        return true;
      },
      preventDefault: true,
    }]);

    const extensions: Extension[] = [
      highlightSpecialChars(),
      history(),
      drawSelection(),
      EditorState.allowMultipleSelections.of(true),
      closeBrackets(),
      markdown({ base: markdownLanguage }),
      syntaxHighlighting(markdownHighlightStyle),
      editorTheme,
      keymap.of([...defaultKeymap, ...historyKeymap]),
      saveKeymap,
      updateListener,
      placeholder('# 开始写作...'),
      EditorView.lineWrapping,
    ];

    const state = EditorState.create({
      doc: activeDocument?.content || '',
      extensions,
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });

    viewRef.current = view;

    if (activeDocument) {
      useEditorStore.getState().setOutline(extractOutline(activeDocument.content));
    }

    // Focus on mount
    setTimeout(() => view.focus(), 50);

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [activeDocument?.id]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        minHeight: 'calc(100vh - 220px)',
      }}
    />
  );
}
