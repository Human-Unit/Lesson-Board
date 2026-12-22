import test from 'node:test';
import assert from 'node:assert/strict';
import { boardStatus } from '../../client/collaboration/board-status.js';

function label(network, overrides = {}) {
  return boardStatus({ network, connection: { links: 1 }, storage: 'Saved locally', peers: 1, ...overrides });
}

test('public memory storage and pending changes never display as synced', () => {
  assert.equal(label({ cloud: 'memory' }), '2 online · Saved on this device only');
  assert.equal(label({ cloud: 'saved', pending: 2 }), '2 online · 2 pending');
  assert.equal(label({ cloud: 'saved', initialSync: true }), 'Syncing · Saved locally');
  assert.equal(label({ cloud: 'saved' }), '2 online · Synced');
});

test('errors take precedence over progress messages', () => {
  assert.equal(label({ pending: 1, cloud: 'error' }), '2 online · Cloud storage unavailable · Retrying');
  assert.equal(label({ cloud: 'saved' }, { storage: 'Local save failed' }), '2 online · Local save failed');
  assert.equal(label({ rejected: 2 }, { invalidBoard: true }), '2 online · Board unavailable');
  assert.equal(label({}, { connection: { failures: 1 } }), 'Reconnecting · Saved locally');
});
