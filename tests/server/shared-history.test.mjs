import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';

test('two clients cannot partially undo a group after a concurrent edit', { timeout: 5000 }, async (t) => {
  process.env.LESSON_LOCAL = '1';
  const { default: server } = await import('../../api/ws.js');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const peers = [];
  t.after(() => {
    for (const p of peers) p.terminate();
    server.close();
  });
  async function client(actor) {
    const host = '127.0.0.1:' + server.address().port;
    const ws = new WebSocket('ws://' + host + '/api/ws', { origin: 'http://' + host });
    peers.push(ws);
    await once(ws, 'open');
    function send(msg, kind) {
      return new Promise((resolve) => {
        function handle(data) {
          const m = JSON.parse(data);
          if (m.kind === kind) {
            ws.off('message', handle);
            resolve(m);
          }
        }
        ws.on('message', handle);
        ws.send(JSON.stringify({ ...msg, from: actor }));
      });
    }
    await send({ kind: 'join' }, 'joined');
    return send;
  }
  const tutor = await client('tutor'),
    student = await client('student');
  const originals = ['a', 'b'].map((id) => ({
    id,
    actor: 'tutor',
    clock: 1,
    shape: { id, x: 0, y: 0, w: 100, h: 100, type: 'rect' }
  }));
  await tutor({ kind: 'ops', records: originals }, 'ack');
  await student({ kind: 'ops', records: [{ ...originals[1], actor: 'student', clock: 2 }] }, 'ack');
  const deletes = originals.map(({ id }) => ({ id, clock: 3, actor: 'tutor', deleted: true, shape: null }));
  const request = {
    kind: 'history',
    id: 'step',
    expected: [
      ['tutor', 1],
      ['tutor', 1]
    ],
    records: deletes
  };
  assert.equal((await tutor(request, 'history-result')).status, 'conflict');
  assert.equal(
    (await tutor({ ...request, expected: [['tutor', 1]], records: deletes.slice(0, 1) }, 'history-result'))
      .status,
    'ok'
  );
  const state = await student({ kind: 'sync' }, 'ops');
  assert.equal(state.records[0].deleted, true);
  assert.equal(state.records[1].actor, 'student');
});
