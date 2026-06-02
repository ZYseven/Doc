import { EditorSelection, type StateCommand } from '@codemirror/state';
import { indentLess, insertTab } from '@codemirror/commands';
import type { KeyBinding } from '@codemirror/view';
import { liftListItem, sinkListItem } from '@milkdown/kit/prose/schema-list';

type ProseDispatch = (tr: any) => void;

type ProseStateLike = {
  doc?: {
    textBetween?: (from: number, to: number, blockSeparator?: string, leafText?: string) => string;
  };
  selection?: {
    from: number;
    to: number;
    empty?: boolean;
  };
  tr: {
    insertText: (text: string) => any;
    delete?: (from: number, to: number) => any;
  };
};

type ListCommand = (state: any, dispatch?: ProseDispatch) => boolean;

type HybridTabDeps = {
  sinkListItem: (listItemType: any) => ListCommand;
  liftListItem: (listItemType: any) => ListCommand;
};

type HybridViewLike = {
  state: ProseStateLike;
  dispatch: (tr: any) => void;
};

const defaultHybridTabDeps: HybridTabDeps = {
  sinkListItem,
  liftListItem,
};

export function getIndentDeletionLength(textBeforeCursor: string): number {
  if (!textBeforeCursor) return 0;
  if (textBeforeCursor.endsWith('\t')) return 1;

  const spaces = textBeforeCursor.match(/ +$/)?.[0].length ?? 0;
  if (spaces > 0) return Math.min(2, spaces);
  return 0;
}

export const sourceShiftTabCommand: StateCommand = ({ state, dispatch }) => {
  if (state.selection.ranges.some((range) => !range.empty)) {
    indentLess({ state, dispatch });
    return true;
  }

  let changed = false;
  const spec = state.changeByRange((range) => {
    const deletionLength = getIndentDeletionLength(
      state.sliceDoc(Math.max(0, range.from - 2), range.from),
    );

    if (deletionLength === 0) {
      return { range };
    }

    changed = true;
    const nextPos = range.from - deletionLength;
    return {
      changes: { from: nextPos, to: range.from },
      range: EditorSelection.cursor(nextPos),
    };
  });

  if (changed) {
    dispatch(state.update(spec));
  }
  return true;
};

export function createSourceEditorKeyBindings(toggleModeBinding: KeyBinding): KeyBinding[] {
  return [
    toggleModeBinding,
    { key: 'Tab', run: insertTab, preventDefault: true },
    { key: 'Shift-Tab', run: sourceShiftTabCommand, preventDefault: true },
  ];
}

export function runHybridTabCommand(
  state: ProseStateLike,
  dispatch: ProseDispatch,
  listItemType: unknown,
  shiftKey: boolean,
  deps: HybridTabDeps = defaultHybridTabDeps,
): boolean {
  if (shiftKey) {
    if (deps.liftListItem(listItemType)(state, dispatch)) {
      return true;
    }
    return runHybridShiftTabFallback(state, dispatch);
  }

  const didSink = deps.sinkListItem(listItemType)(state, dispatch);
  if (didSink) {
    return true;
  }

  dispatch(state.tr.insertText('  '));
  return true;
}

export function runHybridTabFromView(
  view: HybridViewLike,
  listItemType: unknown,
  shiftKey: boolean,
  deps: HybridTabDeps = defaultHybridTabDeps,
): boolean {
  return runHybridTabCommand(view.state, view.dispatch.bind(view), listItemType, shiftKey, deps);
}

export function runHybridShiftTabFallback(
  state: ProseStateLike,
  dispatch: ProseDispatch,
): boolean {
  const selection = state.selection;
  const textBetween = state.doc?.textBetween;

  if (!selection || selection.empty === false || !textBetween || !state.tr.delete) {
    return true;
  }

  const deletionLength = getIndentDeletionLength(
    textBetween(Math.max(0, selection.from - 2), selection.from, '\n', '\0'),
  );

  if (deletionLength > 0) {
    dispatch(state.tr.delete(selection.from - deletionLength, selection.from));
  }

  return true;
}
