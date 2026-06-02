import { useEffect, useRef } from 'react';

// Exported so OutlineSidebar can access the CodeMirror view for scroll-to-line
export let currentEditorView: EditorView | null = null;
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
import { createSourceEditorKeyBindings } from '../lib/editorTabKeyHandling';
import { saveModeSwitchAnchor } from './MilkdownHybridEditor';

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
  { tag: tags.monospace, fontFamily: 'var(--font-mono)', color: 'var(--accent-hover)', fontSize: '0.9em' },
  { tag: tags.processingInstruction, color: 'var(--text-muted)' },
  { tag: tags.quote, color: 'var(--text-secondary)', fontStyle: 'italic' },
  { tag: tags.list, color: 'var(--accent)' },
  { tag: tags.bool, color: 'var(--accent)' },
]);

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: '16px',
    fontFamily: 'var(--font-editor)',
    color: 'var(--text-primary)',
    background: 'transparent',
  },
  '.cm-content': {
    padding: '0',
    lineHeight: '1.85',
    minHeight: 'calc(100vh - 220px)',
    caretColor: 'var(--accent)',
    fontFamily: 'var(--font-editor)',
  },
  '.cm-line': {
    fontFamily: 'var(--font-editor)',
    fontSize: '16px',
    lineHeight: '1.85',
    fontWeight: '400',
    letterSpacing: '0',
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

    // Ctrl+/ toggle source ↔ hybrid (higher priority to override default comment behavior)
    const toggleModeBinding = {
      key: 'Mod-/',
      run: () => {
        saveModeSwitchAnchor();
        const currentMode = useEditorStore.getState().mode;
        useEditorStore.getState().setMode(currentMode === 'source' ? 'hybrid' : 'source');
        return true;
      },
      preventDefault: true,
      stopPropagation: true,
    };

    const editorKeymap = keymap.of(createSourceEditorKeyBindings(toggleModeBinding));

    const extensions: Extension[] = [
      highlightSpecialChars(),
      history(),
      drawSelection(),
      EditorState.allowMultipleSelections.of(true),
      closeBrackets(),
      markdown({ base: markdownLanguage }),
      syntaxHighlighting(markdownHighlightStyle),
      editorTheme,
      // Toggle mode keymap and Tab indentation must come BEFORE default keymap.
      editorKeymap,
      keymap.of([...defaultKeymap, ...historyKeymap]),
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
    currentEditorView = view;

    if (activeDocument) {
      useEditorStore.getState().setOutline(extractOutline(activeDocument.content));
    }

    // Focus on mount
    setTimeout(() => view.focus(), 50);

    return () => {
      view.destroy();
      viewRef.current = null;
      currentEditorView = null;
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
