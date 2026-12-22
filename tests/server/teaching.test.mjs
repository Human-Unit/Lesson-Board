import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import WebSocket from 'ws';

test(
  'incomplete Railway setup keeps the public board isolated and memory-only',
  { timeout: 8000 },
  async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'lesson-public-'));
    const child = spawn(process.execPath, ['railway.mjs'], {
      env: {
        ...process.env,
        RAILWAY_ENVIRONMENT_ID: 'test',
        PORT: '0',
        TEACHER_PASSWORD: '',
        RAILWAY_PUBLIC_DOMAIN: 'classroom.example.test',
        RAILWAY_VOLUME_MOUNT_PATH: dir,
        LESSON_STATE_FILE: join(dir, 'private.gz')
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    t.after(async () => {
      if (child.exitCode === null) {
        child.kill();
        await once(child, 'exit');
      }
      await rm(dir, { recursive: true, force: true });
    });
    const [line] = await once(child.stdout, 'data');
    const base = String(line).trim().split(' ').at(-1);
    assert.equal(await (await fetch(base + '/ready')).text(), 'public-board-only');
    assert.equal((await fetch(base + '/api/teacher')).status, 404);
    assert.equal((await (await fetch(base + '/api/ws')).json()).classroom, false);
    assert.deepEqual(await readdir(dir), []);
  }
);

for (const hosted of [false, true])
  test(
    (hosted ? 'Railway configuration' : 'Local') +
      ' · teacher sessions, modes, protected drawings, volume restart and backup',
    { timeout: 20000 },
    async (t) => {
      const dir = await mkdtemp(join(tmpdir(), 'lesson-teacher-'));
      const listener = createServer().listen(0, '127.0.0.1');
      await once(listener, 'listening');
      const port = String(listener.address().port),
        base = 'http://127.0.0.1:' + port;
      const origin = hosted ? 'https://classroom.example.test' : 'http://localhost:' + port;
      await new Promise((resolve) => listener.close(resolve));
      const password = 'test-teacher-password';
      const sockets = [];
      let child,
        cookie = '';
      t.after(async () => {
        for (const ws of sockets) ws.terminate();
        if (child?.exitCode === null) {
          child.kill();
          await once(child, 'exit');
        }
        await rm(dir, { recursive: true, force: true });
      });
      async function start() {
        const entry =
          "await import('" +
          (hosted ? './railway.mjs' : './classroom.mjs') +
          "');process.once('message',()=>{process.disconnect();process.emit('SIGTERM')})";
        child = spawn(process.execPath, ['--input-type=module', '-e', entry], {
          stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
          env: {
            ...process.env,
            PORT: port,
            LESSON_DATA: dir,
            TEACHER_PASSWORD: password,
            LESSON_DOMAIN: '',
            RAILWAY_ENVIRONMENT_ID: hosted ? 'test' : '',
            RAILWAY_PUBLIC_DOMAIN: hosted ? 'classroom.example.test' : '',
            RAILWAY_VOLUME_MOUNT_PATH: hosted ? dir : ''
          }
        });
        await once(child.stdout, 'data');
        assert.equal((await fetch(base + '/ready')).status, 200);
        const status = await (await fetch(base + '/api/ws?check=storage')).json();
        assert.equal(status.classroom, true);
        assert.equal(status.storage, 'available');
      }
      async function stop() {
        const exit = once(child, 'exit');
        child.send('stop');
        assert.equal((await exit)[0], 0);
      }
      async function api(action, data = {}, expected = 200) {
        const res = await fetch(base + '/api/teacher', {
          method: 'POST',
          headers: { origin, cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ action, ...data })
        });
        assert.equal(res.status, expected);
        if (hosted && action === 'login') assert.match(res.headers.get('set-cookie'), /; Secure/);
        if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
        return res.json();
      }
      await start();
      await api('list', {}, 401);
      await api('login', { password });
      const {
        board: { id }
      } = await api('create', { title: 'Test', subject: 'Algebra' });
      async function connect(actor, teacher = false) {
        const ws = new WebSocket(base.replace('http:', 'ws:') + '/api/ws?board=' + id, {
          origin,
          headers: { cookie: teacher ? cookie : '' }
        });
        sockets.push(ws);
        const queue = [];
        ws.on('message', (buf) => {
          queue.push(JSON.parse(buf));
          ws.emit('received');
        });
        function send(kind, fields = {}) {
          ws.send(JSON.stringify({ kind, from: actor, ...fields }));
        }
        async function wait(kind) {
          while (!queue.some((m) => m.kind === kind)) await once(ws, 'received');
          return queue.splice(
            queue.findIndex((m) => m.kind === kind),
            1
          )[0];
        }
        await once(ws, 'open');
        send('join', { board: id });
        await wait('snapshot-end');
        assert.equal((await wait('lesson-mode')).teacher, teacher);
        return { send, wait, ws };
      }
      const tutor = await connect('t', true),
        student = await connect('s');
      const row = {
        actor: 't',
        clock: 1,
        id: 'one',
        shape: { id: 'one', type: 'rect', x: 0, y: 0, w: 2, h: 3 }
      };
      tutor.send('ops', { records: [row] });
      assert.equal((await student.wait('ops')).records[0].studentWork, false);
      const remove = { actor: 's', clock: 2, id: 'one', deleted: true };
      student.send('ops', { records: [remove] });
      assert.equal((await student.wait('ack')).rejected.length, 1);
      student.send('history', { id: 'undo', records: [remove], expected: [['t', 1]] });
      assert.equal((await student.wait('history-result')).status, 'conflict');
      const answer = { ...row, actor: 's', id: 'two', shape: { ...row.shape, id: 'two' } };
      for (const mode of ['explain', 'review', 'practice']) {
        await api('mode', { id, mode });
        assert.equal((await student.wait('lesson-mode')).mode, mode);
        student.send('ops', { records: [answer] });
        assert.equal((await student.wait('ack')).rejected.length, mode === 'practice' ? 0 : 1);
      }
      assert.equal((await tutor.wait('ops')).records[0].studentWork, true);
      await stop();
      await start();
      await api('list', {}, 401);
      await api('login', { password });
      assert.equal((await api('list')).boards[0].mode, 'practice');
      const guest = await connect('guest');
      assert.equal((await guest.wait('ops')).records.length, 2);
      const again = await connect('teacher', true);
      const closing = once(again.ws, 'close');
      await api('logout');
      await closing;
      await api('login', { password });
      guest.send('ops', { records: [{ ...answer, actor: 'guest', clock: 3 }] });
      await guest.wait('ack');
      const gone = once(guest.ws, 'close');
      await api('mode', { id, mode: 'ended' });
      assert.equal((await gone)[0], 4404);
      await stop();
      const file = 'state.gz.' + id;
      const backup = (await readdir(dir)).find((name) => name.startsWith(file + '.backup-'));
      const snapshot = async (name) => JSON.parse(gunzipSync(await readFile(join(dir, name))));
      assert.equal((await snapshot(backup)).records.find((r) => r.id === 'two').clock, 1);
      assert.equal((await snapshot(file)).records.find((r) => r.id === 'two').clock, 3);
    }
  );
