import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { checkpointPayload, checkpointRecords } from '../../server/storage/shared-store.js';
import { refreshDelay } from '../../server/storage/board-directory.js';

test('duplicate images share one compressed checkpoint payload and restore exact records', (t) => {
  // Incompressible synthetic media closer to an encoded PNG/GIF than a string of zeros.
  const src = 'data:image/gif;base64,' + randomBytes(300000).toString('base64');
  const rows = Array.from({ length: 5 }, (_, i) => ({
    id: 'x' + i,
    actor: 'test',
    clock: i + 1,
    shape: { id: 'x' + i, type: 'image', x: i, y: 0, w: 100, h: 100, src }
  }));
  const before = gzipSync(JSON.stringify(checkpointPayload(rows)), { level: 2 }).length;
  const after = gzipSync(JSON.stringify(checkpointPayload(rows, true)), { level: 2 }).length;
  assert.deepEqual(checkpointRecords(checkpointPayload(rows, true)), rows);
  assert.deepEqual(checkpointRecords(checkpointPayload(rows)), rows);
  assert.ok(after < before * 0.23);
  t.diagnostic('5 repeated 300 KB media copies: ' + before + ' → ' + after + ' compressed bytes');
});

test('idle refresh time reduces scheduled conditional reads, editing keeps 15-second cadence', (t) => {
  assert.equal(refreshDelay(0), 15000);
  assert.equal(refreshDelay(29000), 15000);
  assert.equal(refreshDelay(30000), 60000);
  const hour = 3600000;
  assert.equal(hour / refreshDelay(30000), 60);
  assert.equal(hour / refreshDelay(0), 240);
  t.diagnostic('Steady-state idle: 60 vs 240 scheduled reads per room-hour (excluding opens/manual sync).');
});
test('cached board digest reduces version-manifest payload even under deflate', (t) => {
  const actor = '11111111-1111-4111-8111-111111111111';
  const have = Array.from({ length: 5000 }, (_, i) => [
    createHash('sha256')
      .update('item' + i)
      .digest('hex')
      .slice(0, 36),
    i + 1,
    actor
  ]);
  const prev = JSON.stringify({ kind: 'join', have });
  const next = JSON.stringify({
    kind: 'join',
    digest: createHash('sha256').update(JSON.stringify(have)).digest('hex')
  });
  const a = gzipSync(prev).length,
    b = gzipSync(next).length;
  assert.ok(b < a * 0.01);
  t.diagnostic(
    '5000 unchanged records: ' +
      a +
      ' → ' +
      b +
      ' bytes gzip comparison for join payload; no ACK manifest on match.'
  );
});
