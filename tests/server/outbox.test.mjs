import test from 'node:test';
import assert from 'node:assert/strict';
import { nextBatch } from '../../client/collaboration/outbox.js';
import { snapshotVersions } from '../../client/collaboration/snapshot.js';

function queue(count) {
  const pending = new Map();
  for (let id = 0; id < count; id++) pending.set(String(id), { id: String(id), actor: 'guest', clock: 1 });
  return { pending, serverVersions: new Map(), inflight: new Map(), rtt: 50, now: 15000 };
}

test('the outbox drops acknowledged edits and retries stale sends only', () => {
  const state = queue(3);
  state.serverVersions.set('0', state.pending.get('0'));
  state.inflight.set('1', { ...state.pending.get('1'), at: 14990 });
  state.inflight.set('2', { ...state.pending.get('2'), at: 100 });
  assert.deepEqual(
    nextBatch(state).map((r) => r.id),
    ['2']
  );
  assert.equal(state.pending.has('0'), false);
});

test('the outbox bounds each batch and sends a large first item separately', () => {
  const state = queue(81);
  assert.equal(nextBatch(state).length, 80);
  state.pending.get('0').payload = 'x'.repeat(180001);
  assert.equal(nextBatch(state).length, 1);
});

test('snapshot requests retain deletion versions without sending object content', () => {
  const { pending } = queue(2);
  pending.get('1').deleted = true;
  assert.deepEqual(snapshotVersions(pending), [
    ['0', 1, 'guest'],
    ['1', 1, 'guest']
  ]);
});
