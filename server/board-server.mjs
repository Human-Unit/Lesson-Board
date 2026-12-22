import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createDirectory, validBoard } from './storage/board-directory.js';
import { storageIssue } from './storage/shared-store.js';
import { createRoom, IDLE_MS } from './room.mjs';
import { createTeacherAccess } from './teacher.mjs';

// Vercel sends only /api/ws requests. Standalone hosts additionally mount the app routes.
export function createBoardServer({ routes, config } = {}) {
  const classroom = !!config;
  async function manage(args) {
    const result = await directory.command(args);
    if (args.action === 'mode') rooms.get(args.id)?.setMode(args.mode);
    return result;
  }
  async function drain() {
    for (const ws of connections) ws.terminate();
    await Promise.all([...rooms.values()].map((room) => room.store.flush()));
  }
  const connections = new Set(),
    rooms = new Map();
  const instance = randomUUID(),
    MAX_ROOMS = 12;
  const directory = createDirectory({ onDelete: (id) => rooms.get(id)?.retire() });
  const activeClients = () => connections.size;
  async function directoryRequest(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    if (!originAllowed(req)) {
      res.statusCode = 403;
      res.end('{}');
      return;
    }
    try {
      if (!String(req.headers['content-type']).startsWith('application/json'))
        throw Object.assign(Error('JSON required'), { status: 415 });
      let size = 0,
        chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) {
          res.statusCode = 413;
          res.end('{}');
          return;
        }
        chunks.push(chunk);
      }
      const args = JSON.parse(Buffer.concat(chunks).toString());
      res.end(JSON.stringify(await directory.command(args)));
    } catch (e) {
      res.statusCode = e.status || (e instanceof SyntaxError ? 400 : 503);
      res.end(
        JSON.stringify({
          error: e.status ? e.message : 'Board directory unavailable. Try again.',
          ...(!e.status ? { reason: storageIssue(e) } : {})
        })
      );
    }
  }
  async function apiRequest(req, res) {
    if (classroom && req.method === 'POST') {
      res.writeHead(403);
      res.end();
      return;
    }
    if (req.method === 'POST') return directoryRequest(req, res);
    const legacy = rooms.get(null);
    let storage = legacy?.store.state || 'idle',
      reason;
    // Routine health requests do not fetch snapshots. An explicit diagnostic
    // checks the tiny directory on demand and exposes only a safe category.
    if (new URL(req.url, 'http://localhost').searchParams.get('check') === 'storage') {
      try {
        await directory.probe();
        storage = legacy?.store.state || 'available';
      } catch (e) {
        storage = 'error';
        reason = storageIssue(e);
        res.statusCode = 503;
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        ok: storage !== 'error',
        storage,
        transport: 'websocket',
        version: 34,
        reason,
        region: process.env.RAILWAY_REPLICA_REGION || process.env.VERCEL_REGION || 'local',
        classroom,
        clients: activeClients(),
        instance
      })
    );
  }
  const access = classroom
    ? createTeacherAccess({
        ...config,
        originAllowed,
        manage,
        onSignOut(token) {
          for (const socket of connections) if (socket.lessonToken === token) socket.terminate();
        }
      })
    : null;
  const server = createServer(routes ? routes({ apiRequest, access, manage, config }) : apiRequest);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 5_000_000,
    perMessageDeflate: {
      threshold: 1024,
      serverNoContextTakeover: true,
      clientNoContextTakeover: true,
      zlibDeflateOptions: { level: 2 },
      concurrencyLimit: 4
    }
  });
  function originAllowed(req) {
    try {
      if (classroom) return req.headers.origin === config.origin;
      const origin = new URL(req.headers.origin || '');
      const host = (req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      const dev =
        process.env.LESSON_LOCAL === '1' &&
        ['localhost', '127.0.0.1'].includes(origin.hostname) &&
        origin.protocol === 'http:';
      return (
        origin.host === host &&
        (dev ||
          (origin.protocol === 'https:' &&
            (['lesson-board-diamond-dogs2.vercel.app', 'lesson-board-rho.vercel.app'].includes(
              origin.hostname
            ) ||
              origin.hostname.startsWith('lesson-board-'))))
      );
    } catch {
      return false;
    }
  }
  server.on('upgrade', (req, socket, head) => {
    if (!originAllowed(req)) {
      socket.destroy();
      return;
    }
    const url = new URL(req.url, 'http://localhost'),
      id = url.searchParams.get('board');
    if ((classroom && !id) || (id !== null && !validBoard(id))) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.lessonToken = access?.teacherToken(req);
      wss.emit('connection', ws, id, !!ws.lessonToken);
    });
  });

  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) room.pulse(Date.now());
  }, 5000);
  heartbeat.unref();
  server.on('close', () => {
    clearInterval(heartbeat);
    for (const room of rooms.values()) room.retire();
    rooms.clear();
  });
  wss.on('connection', async (ws, id, isTeacher) => {
    ws.on('error', () => {});
    if (connections.size >= 100) {
      ws.close(1013, 'Server busy');
      return;
    }
    connections.add(ws);
    ws.once('close', () => connections.delete(ws));
    // Queue the initial join while the bounded directory lookup is in progress.
    const first = [];
    let bytes = 0;
    function hold(data) {
      bytes += data.length;
      if (bytes > 5000000 || first.length >= 2) {
        ws.close(1009, 'Join too large');
        return;
      }
      first.push(data);
    }
    ws.on('message', hold);
    try {
      const entry = id && (await directory.lookup(id));
      if (id && !entry) {
        ws.close(4404, 'Board unavailable');
        return;
      }
      if (ws.readyState !== WebSocket.OPEN) return;
      let room = rooms.get(id);
      if (!room) {
        if (rooms.size >= MAX_ROOMS) {
          for (const r of rooms.values()) if (!r.size) r.pulse(Date.now() + IDLE_MS);
          if (rooms.size >= MAX_ROOMS) {
            ws.close(1013, 'Server busy');
            return;
          }
        }
        room = createRoom(id, entry?.mode, {
          classroom,
          instance,
          sessionActive: access?.sessionActive,
          remove(store) {
            if (rooms.get(id)?.store === store) rooms.delete(id);
          }
        });
        rooms.set(id, room);
      }
      ws.off('message', hold);
      room.attach(ws, isTeacher);
      for (const data of first) ws.emit('message', data);
    } catch {
      ws.close(4413, 'Directory unavailable');
    }
  });

  return { server, drain };
}
