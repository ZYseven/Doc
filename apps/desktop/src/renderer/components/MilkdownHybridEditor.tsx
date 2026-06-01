import { useEffect, useRef } from 'react';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import { Editor, rootCtx, defaultValueCtx, editorViewCtx, serializerCtx } from '@milkdown/kit/core';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { history } from '@milkdown/kit/plugin/history';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { extractOutline } from '../lib/markdown-renderer';

// ── Module-level exports for outline navigation and save coordination ──

let currentFlushFn: (() => void) | null = null;
export function flushHybridEditor() {
  currentFlushFn?.();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export let currentHybridView: any = null;

/**
 * Scroll a heading into view in the hybrid editor.
 * Matches by title text + level + occurrence index (for disambiguating duplicate headings).
 */
export function navigateHybridToHeading(title: string, level: number, occurrence: number) {
  const view = currentHybridView;
  if (!view) return;
  const { doc } = view.state;
  let found = 0;
  doc.descendants((node: any, pos: number) => {
    if (
      node.type.name === 'heading' &&
      node.attrs.level === level &&
      node.textContent.trim() === title.trim()
    ) {
      if (found === occurrence) {
        const dom = view.nodeDOM(pos);
        if (dom instanceof HTMLElement) {
          dom.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        view.focus();
        return false;
      }
      found++;
    }
    return true;
  });
}

// ── Normalize Milkdown serializer output to reduce false dirty ──

function normalizeMarkdown(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+$/gm, '')   // strip trailing whitespace per line
    .replace(/\n{3,}$/g, '\n');  // normalize trailing blank lines
}

// ── Task list click-to-toggle handler ──
// Milkdown's GFM preset does NOT include click-to-toggle (that lives in Crepe's
// listItemBlockComponent). We implement a minimal version using a DOM mousedown
// listener that dispatches a ProseMirror transaction.

function installTaskListToggle(view: any) {
  const handler = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const li = target.closest('li[data-checked]');
    if (!li) return;

    const checked = li.getAttribute('data-checked') === 'true';
    try {
      // Resolve the ProseMirror position at the start of the <li> element
      const domPos = view.posAtDOM(li, 0);
      const $pos = view.state.doc.resolve(domPos);
      // Walk up the tree to find the list_item node that has a `checked` attr
      for (let d = $pos.depth; d >= 0; d--) {
        const node = $pos.node(d);
        if (node.type.name === 'list_item' && node.attrs.checked != null) {
          e.preventDefault();
          e.stopPropagation();
          view.dispatch(
            view.state.tr.setNodeAttribute($pos.before(d), 'checked', !checked),
          );
          return;
        }
      }
    } catch { /* ignore invalid positions */ }
  };

  view.dom.addEventListener('mousedown', handler);
  // Store for cleanup
  return () => view.dom.removeEventListener('mousedown', handler);
}

// ── Props ──

interface MilkdownHybridEditorProps {
  documentId: string;
  content: string;
}

// ── Inner component (must be inside MilkdownProvider) ──

function MilkdownHybridEditorInner({ documentId, content }: MilkdownHybridEditorProps) {
  const editorRef = useRef<Editor | null>(null);
  const updateContent = useDocumentStore((s) => s.updateContent);
  const cleanupTaskListRef = useRef<(() => void) | null>(null);

  // Register flush function so EditorWorkspace can force-sync before Ctrl+S
  useEffect(() => {
    currentFlushFn = () => {
      const editor = editorRef.current;
      if (!editor) return;
      const md = editor.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const serializer = ctx.get(serializerCtx);
        return serializer(view.state.doc);
      });
      updateContent(documentId, normalizeMarkdown(md));
    };
    return () => {
      currentFlushFn = null;
    };
  }, [documentId, updateContent]);

  useEditor((root) => {
    const editor = Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, root);
        ctx.set(defaultValueCtx, content);
        ctx.get(listenerCtx).markdownUpdated((_ctx, md) => {
          updateContent(documentId, normalizeMarkdown(md));
          useEditorStore.getState().setOutline(extractOutline(md));
        });
        // Mount callback: disable spellcheck, export view, install task-list toggle
        ctx.get(listenerCtx).mounted((ctx2) => {
          const view = ctx2.get(editorViewCtx);
          view.dom.setAttribute('spellcheck', 'false');
          currentHybridView = view;
          cleanupTaskListRef.current = installTaskListToggle(view);
        });
      })
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(clipboard)
      .use(listener);
    editorRef.current = editor;
    return editor;
  });

  // Initial outline extraction
  useEffect(() => {
    if (content) {
      useEditorStore.getState().setOutline(extractOutline(content));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      currentHybridView = null;
      cleanupTaskListRef.current?.();
    };
  }, []);

  return <Milkdown />;
}

// ── Outer component (key-based remount on doc switch) ──

export function MilkdownHybridEditor({ documentId, content }: MilkdownHybridEditorProps) {
  return (
    <div className="doc-milkdown-editor" style={{ width: '100%' }}>
      <MilkdownProvider>
        <MilkdownHybridEditorInner key={documentId} documentId={documentId} content={content} />
      </MilkdownProvider>
    </div>
  );
}
