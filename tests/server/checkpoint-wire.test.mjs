import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { gunzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

// Set LESSON_MEASURE_CHECKPOINTS=1 for the paced, 17-second workload.
// Every socket and filesystem operation stays on localhost in a temporary room.
test(
  'real room: editing peers see updates before a checkpoint; disconnect and restart preserve undo',
  { timeout: 45_000 },
  async (t) => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'lesson-checkpoints-')),
      file = join(dir, 'state.gz');
    process.env.LESSON_LOCAL = '1';
    process.env.LESSON_STATE_FILE = file;
    let writes = 0;
    const rename = fs.rename.bind(fs);
    t.mock.method(fs, 'rename', async (src, dest) => {
      await rename(src, dest);
      if (dest === file) writes++;
    });
    syncBuiltinESMExports();
    const servers = [],
      sockets = [];
    t.after(async () => {
      for (const ws of sockets) ws.terminate();
      for (const s of servers) await new Promise((r) => s.close(r));
      t.mock.restoreAll();
      syncBuiltinESMExports();
      await fs.rm(dir, { recursive: true, force: true });
    });
    async function start(id) {
      const { default: server } = await import('../../api/ws.js?checkpoint=' + id);
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      servers.push(server);
      return '127.0.0.1:' + server.address().port;
    }
    const live = await start('first');
    async function client(host, actor) {
      const ws = new WebSocket('ws://' + host + '/api/ws', { origin: 'http://' + host });
      sockets.push(ws);
      await once(ws, 'open');
      function wait(kind) {
        return new Promise((resolve) => {
          function listen(data) {
            const m = JSON.parse(data);
            if (m.kind === kind) {
              ws.off('message', listen);
              resolve(m);
            }
          }
          ws.on('message', listen);
        });
      }
      function send(msg) {
        ws.send(JSON.stringify({ ...msg, from: actor }));
      }
      async function action(msg, kind) {
        const got = wait(kind);
        send(msg);
        return got;
      }
      async function close() {
        const done = once(ws, 'close');
        ws.close();
        await done;
      }
      return { ws, wait, action, close };
    }
    async function open(host, actor) {
      const c = await client(host, actor);
      await c.action({ kind: 'join' }, 'snapshot-end');
      return c;
    }
    // First visitor leaves without editing. No empty Blob should be created.
    await (await open(live, 'viewer')).close();
    const idleWrites = writes;
    const a = await open(live, 'tutor'),
      b = await open(live, 'student');
    const shape = { id: 's1', type: 'rect', w: 20, h: 20, x: 0, y: 0 };
    let row;
    const paced = process.env.LESSON_MEASURE_CHECKPOINTS === '1';
    const put = async (record) => {
      const seen = b.wait('ops'),
        ack = await a.action({ kind: 'ops', records: [record] }, 'ack');
      assert.deepEqual(ack.ids, [[record.id, record.clock, 'tutor']]);
      assert.deepEqual((await seen).records, [record]);
    };
    for (let i = 1; i <= 12; i++) {
      row = { actor: 'tutor', clock: i, id: shape.id, shape: { ...shape, x: i } };
      await put(row);
      if (paced) await sleep(1300);
    }
    const deleted = { id: 's1', actor: 'tutor', clock: 13, deleted: true };
    await put(deleted);
    if (paced) await sleep(1300);
    const restored = { ...row, clock: 14 };
    const seen = b.wait('ops');
    const result = await a.action(
      { kind: 'history', id: 'undo', expected: [['tutor', 13]], records: [restored] },
      'history-result'
    );
    assert.equal(result.status, 'ok');
    assert.deepEqual((await seen).records, [restored]);
    if (paced) await sleep(150);
    await a.action({ kind: 'ops', records: [restored] }, 'ack'); // idempotent replay
    await b.close();
    const beforeExit = writes;
    await a.close();
    // File rename and server-side close callback may complete after the socket close handshake.
    let last;
    for (let tries = 0; tries < 200; tries++) {
      try {
        last = JSON.parse(gunzipSync(await fs.readFile(file))).records[0];
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      if (last?.clock === 14 && writes) break;
      await sleep(10);
    }
    assert.deepEqual(last, restored);
    const afterEdits = writes;
    const cold = await start('restart'),
      c = await client(cold, 'student');
    const recovered = c.wait('ops');
    await c.action({ kind: 'join' }, 'snapshot-end');
    assert.deepEqual((await recovered).records, [restored]);
    await c.close();
    for (let i = 0; i < 4; i++) {
      const d = await open(cold, 'mobile');
      await d.action({ kind: 'ops', records: [restored] }, 'ack');
      await d.close();
    }
    t.diagnostic(
      'Storage writes: read-only start=' +
        idleWrites +
        ', before last exit=' +
        beforeExit +
        ', after editing=' +
        afterEdits +
        ', after restart + 4 duplicate-only reconnects=' +
        writes
    );
    assert.equal(idleWrites, 0);
    assert.equal(beforeExit, 0);
    assert.equal(afterEdits, 1);
    assert.equal(writes, afterEdits);
  }
);
