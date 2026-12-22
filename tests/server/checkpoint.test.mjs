import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { sharedStore, checkpointDelayMs } from '../../server/storage/shared-store.js';

test('checkpoint interval accepts only 30–60 whole seconds', () => {
  for (const input of [undefined, '', '0', '-1', '0.2', '61', 'Infinity', 'garbage'])
    assert.equal(checkpointDelayMs(input), 60_000);
  assert.equal(checkpointDelayMs('30'), 30_000);
  assert.equal(checkpointDelayMs('45'), 45_000);
});

function fixture(overrides = {}) {
  let rows = [],
    bytes;
  const counts = { reads: 0, writes: 0 };
  const store = sharedStore({
    backend: {
      async read() {
        counts.reads++;
        return bytes ? { unchanged: true } : null;
      },
      async write(data) {
        counts.writes++;
        bytes = data;
        return 'etag-' + counts.writes;
      },
      ...overrides
    },
    snapshot: () => rows.slice(),
    merge() {},
    notify() {}
  });
  return {
    store,
    counts,
    edit(n) {
      rows = [{ id: 'line', clock: n }];
      store.dirty();
    },
    saved: () => bytes && JSON.parse(gunzipSync(bytes)).records
  };
}

test('90 simulated minutes: one checkpoint per busy minute, none for an idle room', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  const f = fixture();
  await f.store.open();
  await f.store.refresh();
  await f.store.flush();
  assert.equal(f.counts.writes, 0);
  // Four edits per 15-second read poll, with continuous activity through every deadline.
  for (let i = 1; i <= 1440; i++) {
    f.edit(i);
    t.mock.timers.tick(3750);
    if (i % 4 === 0) {
      await f.store.refresh(); // joins a checkpoint if it is already in flight
      assert.equal(f.counts.writes, Math.floor(i / 16));
    }
  }
  assert.equal(f.counts.writes, 90);
  assert.deepEqual(f.saved(), [{ id: 'line', clock: 1440 }]);
  await f.store.flush();
  await f.store.refresh();
  assert.equal(f.counts.writes, 90);
});

test('short reconnects and poll calls cannot bypass exponential failure backoff', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 });
  let attempts = 0,
    up = false;
  const f = fixture({
    async write() {
      attempts++;
      if (!up) throw Error('storage offline');
      return 'ok';
    }
  });
  await f.store.open();
  f.edit(1);
  await assert.rejects(f.store.flush(), /offline/);
  for (const wait of [5000, 10000, 20000]) {
    const n = attempts;
    for (let i = 1; i <= 4; i++) {
      t.mock.timers.tick(wait / 5);
      f.edit(i + 1);
      await assert.rejects(f.store.flush(), /offline/);
      await assert.rejects(f.store.refresh(), /offline/);
    }
    assert.equal(attempts, n);
    t.mock.timers.tick(wait / 5);
    await assert.rejects(f.store.flush(), /offline/);
    assert.equal(attempts, n + 1);
  }
  up = true;
  t.mock.timers.tick(40_000);
  await f.store.flush();
  assert.equal(attempts, 5);
  assert.equal(f.store.state, 'saved');
});

test('last disconnect waits for in-flight snapshot and persists an intervening edit', async () => {
  let release, started;
  const gate = new Promise((r) => (release = r)),
    writing = new Promise((r) => (started = r));
  const commits = [];
  const f = fixture({
    async write(data) {
      commits.push(JSON.parse(gunzipSync(data)).records);
      if (commits.length === 1) {
        started();
        await gate;
      }
      return 'v' + commits.length;
    }
  });
  await f.store.open();
  f.edit(1);
  const first = f.store.flush();
  await writing;
  f.edit(2);
  const disconnect = f.store.flush();
  release();
  await Promise.all([first, disconnect]);
  assert.deepEqual(
    commits.map((rows) => rows[0].clock),
    [1, 2]
  );
  assert.equal(f.store.state, 'saved');
});

test('a missing or corrupted previously observed snapshot never gets overwritten', async () => {
  let mode = 'valid',
    writes = 0;
  const f = fixture({
    async read() {
      if (mode === 'missing') return null;
      return {
        etag: 'v1',
        bytes: mode === 'valid' ? gzipSync('{"version":1,"records":[]}') : Buffer.from('bad gzip')
      };
    },
    async write() {
      writes++;
    }
  });
  await f.store.open();
  mode = 'missing';
  f.edit(9);
  await assert.rejects(f.store.refresh(), /Snapshot missing/);
  await assert.rejects(f.store.flush(), /Snapshot missing/);
  assert.equal(writes, 0);
  const other = fixture({
    read: async () => ({ etag: 'v1', bytes: Buffer.from('bad gzip') }),
    write: async () => writes++
  });
  await assert.rejects(other.store.open());
  assert.equal(writes, 0);
});
