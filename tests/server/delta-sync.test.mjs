import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';

test(
  'reconnect skips cached media, preserves offline edits and delivers deletions',
  { timeout: 10000 },
  async (t) => {
    process.env.LESSON_LOCAL = '1';
    const { default: server } = await import('../../api/ws.js');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const host = '127.0.0.1:' + server.address().port;
    t.after(() => server.close());
    async function connect() {
      const ws = new WebSocket('ws://' + host + '/api/ws', { origin: 'http://' + host });
      t.after(() => ws.terminate());
      await once(ws, 'open');
      assert.equal(ws.extensions, 'permessage-deflate');
      return (message, end = 'snapshot-end') =>
        new Promise((resolve) => {
          const rows = [],
            ids = [];
          function handle(data) {
            const m = JSON.parse(data);
            if (m.kind === 'ops') rows.push(...m.records);
            if (m.kind === 'ack') ids.push(...m.ids);
            if (m.kind === end) {
              ws.off('message', handle);
              resolve({ rows, ids });
            }
          }
          ws.on('message', handle);
          ws.send(JSON.stringify({ ...message, from: 'test' }));
        });
    }
    const send = await connect();
    await send({ kind: 'join' });
    const rows = Array.from({ length: 725 }, (_, i) => {
      const id = 'r' + i;
      return { id, clock: 1, actor: 'test', shape: { id, type: 'rect', x: i, y: 1, w: 10, h: 10 } };
    });
    Object.assign(rows[0].shape, { type: 'image', src: 'data:image/gif;base64,' + 'A'.repeat(300000) });
    for (let i = 0; i < rows.length; i += 80)
      await send({ kind: 'ops', records: rows.slice(i, i + 80) }, 'ack');
    const have = rows.map((r) => [r.id, r.clock, r.actor]);
    const peer = await connect();
    assert.deepEqual(await peer({ kind: 'join', have }), { rows: [], ids: have });
    const deletion = { id: 'r1', clock: 2, actor: 'test', deleted: true };
    await send({ kind: 'ops', records: [deletion] }, 'ack');
    have[2][1] = 3;
    const delta = await peer({ kind: 'sync', have });
    assert.deepEqual(delta.rows, [deletion, rows[2]]);
    assert.equal(delta.ids.length, 723);
    const legacy = await connect();
    assert.equal((await legacy({ kind: 'join' })).rows.length, 725);
  }
);

test('a slow snapshot does not turn cached objects into pending uploads', async (t) => {
  const { transport } = await import('../../client/collaboration/sync.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  let socket, network;
  class FakeSocket {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    constructor() {
      socket = this;
    }
    send(data) {
      sent.push(JSON.parse(data));
    }
    close() {}
    deliver(msg) {
      this.onmessage({ data: JSON.stringify(msg) });
    }
  }
  const win = new EventTarget();
  win.addEventListener('lesson-network', (e) => (network = e.detail));
  const globals = {
    window: win,
    document: new EventTarget(),
    location: { host: 'localhost', protocol: 'http:' },
    navigator: { onLine: true },
    WebSocket: FakeSocket,
    BroadcastChannel: undefined
  };
  let net;
  t.after(() => net?.close());
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => (old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]));
  }
  const cached = { id: 'x', clock: 1, actor: 'a', deleted: true };
  const records = new Map([['x', cached]]);
  net = transport({
    records,
    actor: 'b',
    room: 'test',
    receive() {},
    presence: () => ({ kind: 'presence' }),
    onStatus() {},
    onPeers() {}
  });
  socket.onopen();
  assert.deepEqual(sent[0].have, [['x', 1, 'a']]);
  socket.deliver({ kind: 'joined', snapshotMarker: true, delta: true });
  t.mock.timers.tick(6500);
  assert.equal(network.initialSync, true);
  assert.equal(network.pending, 0);
  const edit = { ...cached, clock: 2, actor: 'b' };
  records.set('x', edit);
  net.push(edit);
  await Promise.resolve();
  socket.deliver({ kind: 'ack', ids: [['x', 1, 'a']] });
  assert.equal(
    sent.some((m) => m.kind === 'ops'),
    false
  );
  socket.deliver({ kind: 'snapshot-end' });
  assert.deepEqual(
    sent.filter((m) => m.kind === 'ops').map((m) => m.records),
    [[edit]]
  );
  socket.deliver({ kind: 'ack', ids: [['x', 2, 'b']] });
  assert.equal(network.pending, 0);
});
