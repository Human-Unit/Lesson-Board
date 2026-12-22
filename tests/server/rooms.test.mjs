import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

test(
  'isolated room lifecycle, ownership, exact digest reconnect, durable delete and legacy compatibility',
  { timeout: 15000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'lesson-rooms-'));
    process.env.LESSON_LOCAL = '1';
    process.env.LESSON_STATE_FILE = join(dir, 'state.gz');
    const servers = [],
      sockets = [];
    t.after(async () => {
      for (const ws of sockets) ws.terminate();
      for (const s of servers) await new Promise((r) => s.close(r));
      await rm(dir, { recursive: true, force: true });
    });
    async function start(tag) {
      const { default: s } = await import('../../api/ws.js?rooms=' + tag);
      servers.push(s);
      s.listen(0, '127.0.0.1');
      await once(s, 'listening');
      return '127.0.0.1:' + s.address().port;
    }
    let host = await start('a');
    const owner = 'a'.repeat(64),
      other = 'b'.repeat(64);
    async function catalog(action, args = {}, key = owner, expected = 200) {
      const response = await fetch('http://' + host + '/api/ws', {
        method: 'POST',
        headers: { origin: 'http://' + host, 'content-type': 'application/json' },
        body: JSON.stringify({ action, owner: key, ...args })
      });
      const body = await response.json();
      assert.equal(response.status, expected, JSON.stringify(body));
      return body;
    }
    const a = (await catalog('create', { title: 'A' })).board,
      b = (await catalog('create', { title: 'B' })).board;
    assert.notEqual(a.id, b.id);
    assert.equal((await catalog('list')).boards.length, 2);
    await catalog('rename', { id: a.id, title: 'Stolen' }, other, 404);
    assert.equal((await catalog('rename', { id: a.id, title: 'Algebra' })).board.title, 'Algebra');
    await catalog('archive', { id: b.id, archived: true });
    assert.equal((await catalog('list')).boards.find((x) => x.id === b.id).archived, true);
    async function client(id, actor, have, digest) {
      const ws = new WebSocket('ws://' + host + '/api/ws' + (id ? '?board=' + id : ''), {
        origin: 'http://' + host
      });
      sockets.push(ws);
      let events = [];
      const waiters = [];
      ws.on('message', (raw) => {
        const m = JSON.parse(raw);
        events.push(m);
        for (const f of [...waiters]) f();
      });
      function wait(kind) {
        return new Promise((resolve) => {
          const f = () => {
            const i = events.findIndex((m) => m.kind === kind);
            if (i >= 0) {
              waiters.splice(waiters.indexOf(f), 1);
              resolve(events.splice(i, 1)[0]);
            }
          };
          waiters.push(f);
          f();
        });
      }
      await once(ws, 'open');
      const send = (msg) => ws.send(JSON.stringify({ from: actor, ...msg }));
      const closing = once(ws, 'close');
      send({ kind: 'join', ...(id ? { board: id } : {}), have, digest });
      return {
        ws,
        send,
        wait,
        closing,
        events,
        clear: () => events.splice(0),
        close: async () => {
          ws.close();
          await closing;
        }
      };
    }
    const p = await client(a.id, 'p'),
      q = await client(a.id, 'q'),
      r = await client(b.id, 'r'),
      legacy = await client(null, 'legacy');
    for (const c of [p, q, r, legacy]) await c.wait('snapshot-end');
    for (const c of [p, q, r, legacy]) c.clear();
    const row = { id: 'x', actor: 'p', clock: 1, shape: { id: 'x', type: 'rect', x: 2, y: 3, w: 30, h: 40 } };
    p.send({ kind: 'ops', records: [row] });
    await p.wait('ack');
    assert.deepEqual((await q.wait('ops')).records, [row]);
    await sleep(50);
    assert.equal(
      r.events.some((m) => m.kind === 'ops' || m.kind === 'preview'),
      false
    );
    assert.equal(
      legacy.events.some((m) => m.kind === 'ops'),
      false
    );
    r.send({ kind: 'sync' });
    await r.wait('snapshot-end');
    assert.equal(
      r.events.some((m) => m.kind === 'ops'),
      false
    );
    const digest = createHash('sha256')
      .update(JSON.stringify([['x', 1, 'p']]))
      .digest('hex');
    const cached = await client(a.id, 'cached', undefined, digest);
    assert.equal((await cached.wait('snapshot-end')).matched, true);
    assert.equal(
      cached.events.some((m) => m.kind === 'ops' || m.kind === 'ack'),
      false
    );
    const missing = await client(a.id, 'missing', undefined, '0'.repeat(64));
    await missing.wait('need-have');
    missing.send({ kind: 'snapshot-have', have: [] });
    assert.deepEqual((await missing.wait('ops')).records, [row]);
    await missing.wait('snapshot-end');
    for (const c of [p, q, cached, missing]) await c.close();
    for (let n = 0; n < 100; n++) {
      try {
        await readFile(process.env.LESSON_STATE_FILE + '.' + a.id);
        break;
      } catch {
        await sleep(20);
      }
    }
    host = await start('b');
    const recovered = await client(a.id, 'again');
    assert.deepEqual((await recovered.wait('ops')).records, [row]);
    await recovered.wait('snapshot-end');
    const empty = await client(b.id, 'empty');
    await empty.wait('snapshot-end');
    assert.equal(
      empty.events.some((m) => m.kind === 'ops'),
      false
    );
    await catalog('delete', { id: a.id }, other, 404);
    await catalog('delete', { id: a.id });
    assert.equal((await recovered.closing)[0], 4404);
    const retired = await client(a.id, 'denied');
    assert.equal((await retired.closing)[0], 4404);
    const data = JSON.parse(gunzipSync(await readFile(process.env.LESSON_STATE_FILE + '.' + a.id)));
    assert.equal(data.deleted, true);
    assert.equal((await catalog('list')).boards.length, 1);
    for (let n = 0; n < 9; n++) await catalog('create', { title: 'Room ' + n });
    await catalog('create', { title: 'Too many' }, owner, 409);
    t.diagnostic(
      'Digest match avoids cached record and version ACK payload. Separate records, persistence and owner limits verified.'
    );
  }
);
