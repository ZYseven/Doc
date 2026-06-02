import test from 'node:test';
import assert from 'node:assert/strict';

import { indentLess, insertTab } from '@codemirror/commands';

import {
  createSourceEditorKeyBindings,
  getIndentDeletionLength,
  runHybridTabCommand,
  runHybridShiftTabFallback,
  runHybridTabFromView,
  sourceShiftTabCommand,
} from './editorTabKeyHandling.ts';
import { withPreservedParagraphWhitespace } from './hybridParagraphSchema.ts';

test('createSourceEditorKeyBindings adds cursor Tab insertion and custom Shift+Tab fallback after the mode toggle binding', () => {
  const toggleBinding = { key: 'Mod-/', run: () => true };

  const bindings = createSourceEditorKeyBindings(toggleBinding);

  assert.equal(bindings.length, 3);
  assert.equal(bindings[0], toggleBinding);
  assert.equal(bindings[1].key, 'Tab');
  assert.equal(bindings[1].run, insertTab);
  assert.equal(bindings[1].preventDefault, true);
  assert.equal(bindings[2].key, 'Shift-Tab');
  assert.equal(bindings[2].run, sourceShiftTabCommand);
  assert.equal(bindings[2].preventDefault, true);
});

test('getIndentDeletionLength prefers tabs and otherwise removes up to two trailing spaces', () => {
  assert.equal(getIndentDeletionLength(''), 0);
  assert.equal(getIndentDeletionLength('\t'), 1);
  assert.equal(getIndentDeletionLength(' '), 1);
  assert.equal(getIndentDeletionLength('  '), 2);
  assert.equal(getIndentDeletionLength('   '), 2);
});

test('withPreservedParagraphWhitespace marks paragraphs as whitespace-preserving', () => {
  const schema = withPreservedParagraphWhitespace({
    content: 'inline*',
    group: 'block',
    parseDOM: [{ tag: 'p' }],
  });

  assert.equal(schema.whitespace, 'pre');
  assert.deepEqual(schema.parseDOM, [{ tag: 'p', preserveWhitespace: 'full' }]);
});

test('runHybridTabFromView binds view.dispatch before invoking list commands', () => {
  const dispatched = [];
  const view = {
    state: {
      tr: {
        insertText: (text) => ({ type: 'insert', text }),
      },
    },
    dispatch(tr) {
      assert.equal(this, view);
      dispatched.push(tr);
    },
  };

  const result = runHybridTabFromView(view, 'list_item', false, {
    sinkListItem: () => (_state, dispatch) => {
      dispatch?.({ type: 'sink' });
      return true;
    },
    liftListItem: () => () => false,
  });

  assert.equal(result, true);
  assert.deepEqual(dispatched, [{ type: 'sink' }]);
});

test('runHybridTabCommand inserts two spaces when list indentation does not apply', () => {
  const dispatched = [];
  const state = {
    tr: {
      insertText: (text) => ({ type: 'insert', text }),
    },
  };

  const result = runHybridTabCommand(
    state,
    (tr) => dispatched.push(tr),
    'list_item',
    false,
    {
      sinkListItem: () => () => false,
      liftListItem: () => () => false,
    },
  );

  assert.equal(result, true);
  assert.deepEqual(dispatched, [{ type: 'insert', text: '  ' }]);
});

test('runHybridTabCommand delegates Shift+Tab to liftListItem', () => {
  let lifted = false;

  const result = runHybridTabCommand(
    {
      tr: {
        insertText: (text) => ({ type: 'insert', text }),
      },
    },
    () => {},
    'list_item',
    true,
    {
      sinkListItem: () => () => false,
      liftListItem: () => () => {
        lifted = true;
        return true;
      },
    },
  );

  assert.equal(result, true);
  assert.equal(lifted, true);
});

test('runHybridTabCommand falls back to deleting one indent unit when Shift+Tab is used outside lists', () => {
  const dispatched = [];
  const transaction = {
    insertText: (text) => ({ type: 'insert', text }),
    delete(from, to) {
      assert.equal(this, transaction);
      return { type: 'delete', from, to };
    },
  };
  const state = {
    doc: {
      textBetween: () => '\t',
    },
    selection: {
      from: 8,
      to: 8,
    },
    tr: transaction,
  };

  const result = runHybridTabCommand(
    state,
    (tr) => dispatched.push(tr),
    'list_item',
    true,
    {
      sinkListItem: () => () => false,
      liftListItem: () => () => false,
    },
  );

  assert.equal(result, true);
  assert.deepEqual(dispatched, [{ type: 'delete', from: 7, to: 8 }]);
});

test('runHybridShiftTabFallback is a no-op when there is no indent unit before the cursor', () => {
  const dispatched = [];
  const transaction = {
    insertText: (text) => ({ type: 'insert', text }),
    delete(from, to) {
      assert.equal(this, transaction);
      return { type: 'delete', from, to };
    },
  };
  const result = runHybridShiftTabFallback(
    {
      doc: {
        textBetween: () => 'x',
      },
      selection: {
        from: 5,
        to: 5,
      },
      tr: transaction,
    },
    (tr) => dispatched.push(tr),
  );

  assert.equal(result, true);
  assert.deepEqual(dispatched, []);
});
