import { useEffect, useRef } from 'react';
import { Milkdown, MilkdownProvider, useEditor } from '@milkdown/react';
import { Editor, rootCtx, defaultValueCtx, editorViewCtx, serializerCtx, schemaCtx } from '@milkdown/kit/core';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { listener, listenerCtx } from '@milkdown/kit/plugin/listener';
import { history } from '@milkdown/kit/plugin/history';
import { clipboard } from '@milkdown/kit/plugin/clipboard';
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import { keymap } from '@milkdown/kit/prose/keymap';
import { $prose } from '@milkdown/kit/utils';
import hljs from 'highlight.js';
import { useDocumentStore } from '../stores/document-store';
import { useEditorStore } from '../stores/editor-store';
import { extractOutline } from '../lib/markdown-renderer';
import { runHybridTabCommand, runHybridTabFromView } from '../lib/editorTabKeyHandling';
import { hybridParagraphSchema } from '../lib/hybridParagraphPlugin';

// ── Module-level exports ──

let currentFlushFn: (() => void) | null = null;
export function flushHybridEditor() {
  currentFlushFn?.();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export let currentHybridView: any = null;

// ── Heading anchor for mode-switch position restoration ──

export interface HeadingAnchor {
  title: string;
  level: number;
  occurrence: number;
}

/** Find the heading closest to the top of the visible scroll area. */
export function getHybridHeadingAnchor(): HeadingAnchor | null {
  const view = currentHybridView;
  if (!view) return null;
  const scrollEl = view.dom.closest('.doc-milkdown-editor')?.parentElement?.parentElement;
  const viewportTop = scrollEl ? scrollEl.scrollTop : 0;

  let best: { title: string; level: number; pos: number; occurrence: number } | null = null;
  const seen = new Map<string, number>(); // "level|title" → count

  view.state.doc.descendants((node: any, pos: number) => {
    if (node.type.name !== 'heading') return true;
    const key = `${node.attrs.level}|${node.textContent.trim()}`;
    const occ = seen.get(key) ?? 0;
    seen.set(key, occ + 1);

    if (pos <= viewportTop + 60) {
      best = { title: node.textContent.trim(), level: node.attrs.level, pos, occurrence: occ };
    } else if (best === null) {
      best = { title: node.textContent.trim(), level: node.attrs.level, pos, occurrence: occ };
      return false;
    } else {
      return false;
    }
    return true;
  });

  // TS narrows `best` to `never` inside the descendants callback; cast needed
  const b = best as any;
  if (!b) return null;
  return { title: b.title, level: b.level, occurrence: b.occurrence };
}

/** Save current position anchor before mode switch. Works from any mode. */
export function saveModeSwitchAnchor() {
  const docEl = document.querySelector('[data-scroll-container]') as HTMLElement | null;
  const scrollTop = docEl ? docEl.scrollTop : 0;
  const docId = useDocumentStore.getState().activeDocument?.id ?? '';

  // Try hybrid API first (when switching FROM hybrid)
  let heading = getHybridHeadingAnchor();

  // Fallback: scan DOM headings in the scroll container (works for source/preview)
  if (!heading && docEl) {
    const allHeadings = docEl.querySelectorAll('h1, h2, h3, h4, h5, h6');
    const seen = new Map<string, number>();
    let bestMatch: { title: string; level: number; occurrence: number } | null = null;

    for (const h of Array.from(allHeadings)) {
      const level = parseInt(h.tagName[1], 10);
      const title = (h.textContent || '').trim();
      const key = `${level}|${title}`;
      const occ = seen.get(key) ?? 0;
      seen.set(key, occ + 1);

      const rect = h.getBoundingClientRect();
      const containerRect = docEl.getBoundingClientRect();
      if (rect.top - containerRect.top >= -60) {
        bestMatch = { title, level, occurrence: occ };
        break;
      }
      bestMatch = { title, level, occurrence: occ };
    }
    heading = bestMatch;
  }

  _savedAnchor = { heading, scrollTop, docId };
}

let _savedAnchor: { heading: HeadingAnchor | null; scrollTop: number; docId: string } | null = null;

/** Restore position after mode switch. */
export function restoreModeSwitchAnchor(mode: string, docId: string, scrollEl: HTMLElement | null) {
  if (!_savedAnchor || _savedAnchor.docId !== docId || !scrollEl) return;
  const { heading, scrollTop } = _savedAnchor;
  _savedAnchor = null;

  if (mode === 'hybrid' && heading) {
    requestAnimationFrame(() => {
      navigateHybridToHeading(heading.title, heading.level, heading.occurrence);
    });
  } else {
    // Source or preview: use scrollTop as fallback
    requestAnimationFrame(() => { scrollEl.scrollTop = scrollTop; });
  }
}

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
          dom.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
        view.focus();
        return false;
      }
      found++;
    }
    return true;
  });
}

// ── Normalize ──

function normalizeMarkdown(md: string): string {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}$/g, '\n');
}

// ── Task list click-to-toggle ──

function installTaskListToggle(view: any) {
  const handler = (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    const li = target.closest('li[data-checked]');
    if (!li) return;
    const checked = li.getAttribute('data-checked') === 'true';
    try {
      const domPos = view.posAtDOM(li, 0);
      const $pos = view.state.doc.resolve(domPos);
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
    } catch { /* ignore */ }
  };
  view.dom.addEventListener('mousedown', handler);
  return () => view.dom.removeEventListener('mousedown', handler);
}

// ── Capture-phase Tab / Shift+Tab handler ──
// ProseMirror keymaps fire at bubbling phase; browser default focus-nav can
// still win on some platforms. A capture listener on the editor root stops it
// definitively before any bubbling handler or browser default runs.

function installTabCapture(view: any, listItemType: any) {
  const handler = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    runHybridTabFromView(view, listItemType, e.shiftKey);
  };

  view.dom.addEventListener('keydown', handler, true); // capture phase
  return () => view.dom.removeEventListener('keydown', handler, true);
}

// ── Code syntax highlighting via ProseMirror decorations ──

function walkHighlightDOM(node: Node, className: string, parts: Array<{ text: string; cls: string }>) {
  if (node.nodeType === 3) {
    parts.push({ text: node.textContent || '', cls: className });
  } else if (node.nodeType === 1) {
    const el = node as HTMLElement;
    const cls = el.className || className;
    for (const child of Array.from(el.childNodes)) {
      walkHighlightDOM(child, cls, parts);
    }
  }
}

function buildCodeDecorations(doc: any): DecorationSet {
  const decorations: any[] = [];
  doc.descendants((node: any, pos: number) => {
    if (node.type.name !== 'code_block') return true;
    const lang = node.attrs.language || '';
    if (!lang) return true;
    const text = node.textContent;
    if (text.length === 0) return true;
    let result;
    try {
      result = hljs.highlight(text, { language: lang, ignoreIllegals: true });
    } catch {
      result = hljs.highlightAuto(text);
    }
    const parts: Array<{ text: string; cls: string }> = [];
    const tmp = document.createElement('div');
    tmp.innerHTML = result.value;
    for (const child of Array.from(tmp.childNodes)) {
      walkHighlightDOM(child, '', parts);
    }
    let offset = pos + 1;
    for (const part of parts) {
      if (part.text.length > 0 && part.cls) {
        decorations.push(
          Decoration.inline(offset, offset + part.text.length, { class: part.cls }),
        );
      }
      offset += part.text.length;
    }
    return true;
  });
  return DecorationSet.create(doc, decorations);
}

const codeHighlightPluginKey = new PluginKey('codeHighlight');

const codeHighlightProsePlugin = new Plugin({
  key: codeHighlightPluginKey,
  state: {
    init(_config, instance) {
      return buildCodeDecorations(instance.doc);
    },
    apply(tr, oldSet, _oldState, newState) {
      if (!tr.docChanged) return oldSet;
      return buildCodeDecorations(newState.doc);
    },
  },
  props: {
    decorations(state) {
      return this.getState(state);
    },
  },
});

const codeHighlight = $prose(() => codeHighlightProsePlugin);

// ── Tab / Shift+Tab keymap (ProseMirror-level, kept as belt) ──

const tabKeymap = $prose((ctx) => {
  const schema = ctx.get(schemaCtx);
  const listItemType = schema.nodes.list_item;
  return keymap({
    Tab: (state, dispatch) => {
      if (!dispatch) return false;
      return runHybridTabCommand(state, dispatch, listItemType, false);
    },
    'Shift-Tab': (state, dispatch) => {
      if (!dispatch) return false;
      return runHybridTabCommand(state, dispatch, listItemType, true);
    },
  });
});

// ── Props ──

interface MilkdownHybridEditorProps {
  documentId: string;
  content: string;
}

// ── Inner component ──

function MilkdownHybridEditorInner({ documentId, content }: MilkdownHybridEditorProps) {
  const editorRef = useRef<Editor | null>(null);
  const updateContent = useDocumentStore((s) => s.updateContent);
  const cleanupTaskListRef = useRef<(() => void) | null>(null);
  const cleanupTabRef = useRef<(() => void) | null>(null);

  const initialContentRef = useRef(content);
  const prevDocIdRef = useRef(documentId);
  if (prevDocIdRef.current !== documentId) {
    prevDocIdRef.current = documentId;
    initialContentRef.current = content;
  }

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
        ctx.set(defaultValueCtx, initialContentRef.current);
        ctx.get(listenerCtx).markdownUpdated((_ctx, md) => {
          updateContent(documentId, normalizeMarkdown(md));
          useEditorStore.getState().setOutline(extractOutline(md));
        });
        ctx.get(listenerCtx).mounted((ctx2) => {
          const view = ctx2.get(editorViewCtx);
          const schema = ctx2.get(schemaCtx);
          view.dom.setAttribute('spellcheck', 'false');
          currentHybridView = view;
          cleanupTaskListRef.current = installTaskListToggle(view);
          cleanupTabRef.current = installTabCapture(view, schema.nodes.list_item);
        });
      })
      .use(commonmark)
      .use(hybridParagraphSchema)
      .use(gfm)
      .use(codeHighlight)
      .use(history)
      .use(clipboard)
      .use(tabKeymap)
      .use(listener);
    editorRef.current = editor;
    return editor;
  });

  useEffect(() => {
    if (content) {
      useEditorStore.getState().setOutline(extractOutline(content));
    }
  }, []);

  useEffect(() => {
    return () => {
      currentHybridView = null;
      cleanupTaskListRef.current?.();
      cleanupTabRef.current?.();
    };
  }, []);

  return <Milkdown />;
}

export function MilkdownHybridEditor({ documentId, content }: MilkdownHybridEditorProps) {
  return (
    <div className="doc-milkdown-editor" style={{ width: '100%' }}>
      <MilkdownProvider key={documentId}>
        <MilkdownHybridEditorInner key={documentId} documentId={documentId} content={content} />
      </MilkdownProvider>
    </div>
  );
}
