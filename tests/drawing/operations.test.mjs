import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperations } from '../../client/core/operations.js';

function setup(session) {
  const records = new Map(),
    sent = [],
    notices = [];
  let clock = 0;
  const network = { push: (record) => sent.push(record), guard: async () => 'local' };
  const edits = createOperations({
    records,
    actor: 'guest',
    session,
    transport: () => network,
    nextClock: () => ++clock,
    accept(record) {
      records.set(record.id, record);
      return true;
    },
    clone: structuredClone,
    toast: (text) => notices.push(text),
    draw() {},
    resetSelection() {}
  });
  return { records, sent, notices, edits };
}

test('a batch is one undo step and a new edit clears redo', async () => {
  const { records, edits, sent } = setup();
  edits.batchOps([{ s: { id: 'a' } }, { s: { id: 'b' } }]);
  await edits.undo();
  assert.equal(edits.canUndo, false);
  assert.equal(edits.canRedo, true);
  assert.ok(records.get('a').deleted && records.get('b').deleted);
  await edits.redo();
  assert.deepEqual(records.get('b').shape, { id: 'b' });
  await edits.undo();
  edits.op({ id: 'c' });
  assert.equal(edits.canRedo, false);
  assert.equal(sent.length, 9);
});

test('an edit without permission leaves the whole batch and its history untouched', () => {
  const { records, sent, notices, edits } = setup({ allows: (_, s) => s.id !== 'locked' });
  edits.batchOps([{ s: { id: 'a' } }, { s: { id: 'locked' } }]);
  assert.equal(records.size, 0);
  assert.equal(sent.length, 0);
  assert.equal(edits.canUndo, false);
  assert.equal(notices.length, 1);
});
