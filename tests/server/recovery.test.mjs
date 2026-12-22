import test from 'node:test';
import assert from 'node:assert/strict';
import { readBackup, copyShapes } from '../../client/storage/backup.js';
import { sharedStore } from '../../server/storage/shared-store.js';
import { overlaps, viewport, contains, trailBounds } from '../../client/core/scene.js';
import { newer } from '../../shared/versions.js';

const valid = (s) => s?.type === 'rect' && !!s.id;
const shape = { id: 'box', type: 'rect', x: 24, y: -18, w: 30, h: 5, locked: true, group: 'g' };

test('backups count invalid entries, ignore deletions and preserve original grouping and locks', () => {
  const rows = [{ shape }, { shape: { ...shape, id: 'two' } }, { deleted: true }, { x: 1 }];
  const { items, skipped } = readBackup({ kind: 'lesson-board-snapshot', version: 1, records: rows }, valid);
  assert.equal(skipped, 1);
  const [a, b] = copyShapes(items, () => crypto.randomUUID(), true);
  assert.equal(a.group, b.group);
  assert.notEqual(a.group, 'g');
  assert.notEqual(a.id, 'box');
  assert.deepEqual([a.x, a.y, a.locked], [24, -18, true]);
  const [copy] = copyShapes(items, () => crypto.randomUUID());
  assert.deepEqual([copy.x, copy.y, copy.locked], [48, 6, false]);
  assert.deepEqual(readBackup([{}], valid), { items: [], skipped: 1 });
  assert.throws(() => readBackup({}, valid));
});

function memory() {
  let bytes, version;
  return {
    async read(etag) {
      return !bytes ? null : etag === version ? { unchanged: true } : { etag: version, bytes };
    },
    async write(data, etag) {
      if (version !== etag) throw Error('Stale version');
      bytes = data;
      version = crypto.randomUUID();
      return version;
    }
  };
}
function room(backend) {
  const rows = new Map();
  const merge = (batch) => {
    for (const r of batch) if (newer(r, rows.get(r.id))) rows.set(r.id, r);
  };
  const store = sharedStore({
    backend,
    merge,
    snapshot: () => [...rows.values()],
    notify: () => {},
    delay: 60000
  });
  return { rows, store, merge };
}

test('a deleted stroke stays deleted after restart and a stale client reconnects', async () => {
  const backend = memory();
  const a = room(backend);
  await a.store.open();
  const original = { id: 'one', clock: 1, actor: 'tutor', shape };
  a.merge([original]);
  a.store.dirty();
  await a.store.flush();
  const b = room(backend);
  await b.store.open();
  assert.deepEqual(b.rows.get('one'), original);
  b.merge([{ ...original, clock: 2, deleted: true, shape: null }]);
  b.store.dirty();
  await b.store.flush();
  const c = room(backend);
  await c.store.open();
  c.merge([original]);
  assert.equal(c.rows.get('one').deleted, true);
});

test('concurrent writers merge after a conditional write fails', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const backend = memory();
  const a = room(backend),
    b = room(backend);
  await a.store.open();
  await b.store.open();
  a.merge([{ id: 'x', clock: 2, actor: 't' }]);
  a.store.dirty();
  b.merge([{ id: 'y', clock: 1, actor: 's' }]);
  b.store.dirty();
  await a.store.flush();
  await assert.rejects(b.store.flush(), /Stale version/);
  assert.equal(b.store.state, 'error');
  t.mock.timers.tick(5001);
  await b.store.flush();
  assert.equal(b.store.state, 'saved');
  await a.store.refresh();
  assert.deepEqual([...a.rows.keys()].sort(), ['x', 'y']);
});

test('failed startup reads cannot replace stored work with an empty snapshot', async () => {
  let writes = 0;
  const a = room({
    read: async () => {
      throw Error('Unavailable');
    },
    write: async () => writes++
  });
  await assert.rejects(a.store.open(), /Unavailable/);
  assert.equal(writes, 0);
  assert.equal(a.store.state, 'error');
});

test('rotation, viewport padding, and eraser radius preserve edge hits', () => {
  const line = { ...shape, x: 10, y: 30, w: 80, h: 2, rot: 90 };
  const box = trailBounds([
    { x: 52, y: -2 },
    { x: 54, y: -4 }
  ]);
  assert.equal(overlaps(line, box), false);
  assert.equal(overlaps(line, box, 3), true);
  const area = viewport(0, 0, 2, 400, 600, 200);
  assert.ok(contains(area, viewport(80, 0, 2, 400, 600)));
  assert.ok(!contains(area, viewport(280, 0, 2, 400, 600)));
});
