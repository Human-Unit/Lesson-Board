import { studentCanDraw, studentCanEdit } from '../shared/lesson-policy.js';
import { createHash } from 'node:crypto';
import { WebSocket } from 'ws';
import { sharedStore, storageBackend } from './storage/shared-store.js';
import { BOARD_BYTES, refreshDelay } from './storage/board-directory.js';
import { MAX_RECORD, newer, validId, validShape, validRecord, validNav, asPresence } from './protocol.mjs';

export const IDLE_MS = 60000;
export function createRoom(id, mode = 'together', { classroom, instance, sessionActive, remove }) {
  function setMode(next) {
    mode = next;
    for (const [ws, c] of clients) {
      if (!c.teacher && mode === 'ended') ws.close(4404, 'Lesson ended');
      else if (c.id) send(ws, { kind: 'lesson-mode', mode, teacherId: teacherId(), teacher: c.teacher });
    }
  }
  function teacherId() {
    return [...clients.values()].find((c) => c.teacher && c.id)?.id;
  }
  function permit(c, r) {
    if (!classroom) return true;
    if (!r || typeof r !== 'object') return false;
    const old = records.get(r.id)?.record;
    if (!c.teacher) {
      if (!studentCanDraw(mode)) return false;
      if (!studentCanEdit(old, r.shape)) return false;
    }
    r.studentWork = !c.teacher;
    return true;
  }
  const clients = new Map(),
    records = new Map();
  let totalBytes = 0,
    digest = null,
    lastActivity = Date.now(),
    lastRefresh = 0,
    idleSince = 0,
    retired = false;
  const MAX_STATE = id ? BOARD_BYTES : 32 * 1024 * 1024;
  function accept(r) {
    if (!validRecord(r)) return false;
    const old = records.get(r.id);
    if (!newer(r, old?.record)) return false;
    const size = Buffer.byteLength(JSON.stringify(r));
    if (
      size > MAX_RECORD ||
      totalBytes - (old?.size || 0) + size > MAX_STATE ||
      (!old && records.size >= 20000)
    )
      return false;
    totalBytes += size - (old?.size || 0);
    records.set(r.id, { record: r, size });
    digest = null;
    lastActivity = Date.now();
    return true;
  }
  function send(ws, m) {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      if (ws.bufferedAmount > 8 * 1024 * 1024) {
        ws.close(1013, 'Slow connection');
        return;
      }
      ws.send(typeof m === 'string' ? m : JSON.stringify(m));
    } catch {}
  }
  function broadcast(m, except, target = null) {
    const encoded = JSON.stringify(m);
    for (const [ws, c] of clients) if (ws !== except && (!target || c.id === target)) send(ws, encoded);
  }
  function batch(ws, list) {
    let a = [],
      n = 0;
    for (const r of list) {
      const s = Buffer.byteLength(JSON.stringify(r));
      if (a.length && n + s > 1_000_000) {
        send(ws, { kind: 'ops', from: 'server', records: a });
        a = [];
        n = 0;
      }
      a.push(r);
      n += s;
    }
    if (a.length) send(ws, { kind: 'ops', from: 'server', records: a });
  }
  // A join may span many megabytes. Keep just one snapshot frame queued so
  // pings and live edits can pass between chunks on a slow connection.
  function versionDigest() {
    if (!digest) {
      const versions = [...records.values()]
        .map(({ record: r }) => [r.id, r.clock, r.actor])
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      digest = createHash('sha256').update(JSON.stringify(versions)).digest('hex');
    }
    return digest;
  }
  function startSnapshot(ws, c, m) {
    c.syncing = true;
    const done = () => {
      c.syncing = false;
      c.awaitingHave = false;
    };
    if (typeof m.digest === 'string' && /^[0-9a-f]{64}$/.test(m.digest)) {
      if (m.digest === versionDigest()) {
        send(ws, { kind: 'snapshot-end', matched: true });
        done();
        return;
      }
      c.awaitingHave = true;
      send(ws, { kind: 'need-have' });
      return;
    }
    sendSnapshot(ws, m.have, done);
  }
  function sendSnapshot(ws, have, done) {
    const versions = new Map();
    if (Array.isArray(have) && have.length <= 20000) {
      for (const v of have)
        if (
          Array.isArray(v) &&
          v.length === 3 &&
          validId(v[0]) &&
          Number.isSafeInteger(v[1]) &&
          validId(v[2])
        )
          versions.set(v[0], v);
    }
    const ids = [],
      rows = [];
    for (const item of records.values()) {
      const r = item.record,
        v = versions.get(r.id);
      if (v && v[1] === r.clock && v[2] === r.actor) ids.push(v);
      else rows.push(item);
    }
    let offset = 0,
      index = 0;
    function next(err) {
      if (err || ws.readyState !== WebSocket.OPEN) return;
      let packet;
      if (offset < ids.length) {
        packet = { kind: 'ack', ids: ids.slice(offset, offset + 500) };
        offset += 500;
      } else if (index < rows.length) {
        const chunk = [];
        let bytes = 0;
        do {
          const item = rows[index++];
          bytes += item.size;
          chunk.push(item.record);
        } while (index < rows.length && bytes + rows[index].size <= 128000 && chunk.length < 256);
        packet = { kind: 'ops', from: 'server', records: chunk };
      } else {
        send(ws, { kind: 'snapshot-end' });
        done();
        return;
      }
      ws.send(JSON.stringify(packet), next);
    }
    next();
  }
  function roster() {
    broadcast({
      kind: 'roster',
      peers: [...clients.values()].filter((c) => c.id).map((c) => c.id),
      instance
    });
  }
  const snapshot = () => [...records.values()].map((item) => item.record);
  const store = sharedStore({
    ...(classroom ? { delay: 5000 } : {}),
    backend: storageBackend(process.env, id),
    snapshot,
    deduplicate: !!id,
    notify: (state) => broadcast({ kind: 'storage', state }),
    merge(rows) {
      if (!rows.every(validRecord)) throw Error('Unreadable board record');
      const changed = [];
      for (const r of rows) {
        if (!newer(r, records.get(r.id)?.record)) continue;
        if (!accept(r)) throw Error('Snapshot exceeds board capacity');
        changed.push(r);
      }
      if (changed.length) for (const [ws, c] of clients) if (c.id) batch(ws, changed);
    }
  });
  function pulse(now) {
    if (retired) return;
    if (!clients.size) {
      if (idleSince && now - idleSince >= IDLE_MS && !store.dirtyPending && store.state !== 'memory') {
        store.dispose();
        remove(store);
      }
      return;
    }
    // Active editing retains the old refresh interval. Quiet rooms need fewer
    // conditional reads; opening a guest or explicit sync refreshes on demand.
    const interval = refreshDelay(now - lastActivity);
    if (now - lastRefresh >= interval) {
      lastRefresh = now;
      store.refresh().catch((e) => {
        if (e.deleted) retire();
      });
    }
  }
  function retire() {
    retired = true;
    store.dispose();
    for (const ws of clients.keys()) ws.close(4404, 'Board unavailable');
    remove(store);
  }
  function joinStore() {
    if (!idleSince)
      return store.open().then(() => {
        if (!lastRefresh) lastRefresh = Date.now();
      });
    const due = Date.now() - lastRefresh >= 15000;
    idleSince = 0;
    return (due ? store.refresh() : store.open()).then(() => {
      if (due) lastRefresh = Date.now();
    });
  }
  // Validate a whole history action before changing any record.
  function historyAction(ws, c, m) {
    const reply = (status) => send(ws, { kind: 'history-result', id: m.id, status });
    if (
      !validId(m.id) ||
      !Array.isArray(m.records) ||
      !Array.isArray(m.expected) ||
      m.records.length !== m.expected.length ||
      m.records.length > 20000
    )
      return;
    const next = new Map();
    let bytes = totalBytes;
    for (const [i, r] of m.records.entries()) {
      if (!permit(c, r)) return reply('conflict');
      if (
        !r ||
        !validId(r.id) ||
        next.has(r.id) ||
        r.actor !== c.id ||
        !Number.isSafeInteger(r.clock) ||
        (!r.deleted && (!validShape(r.shape) || r.shape.id !== r.id))
      )
        return reply('retry');
      const old = records.get(r.id),
        v = m.expected[i];
      if (
        !old ||
        !Array.isArray(v) ||
        old.record.actor !== v[0] ||
        old.record.clock !== v[1] ||
        !newer(r, old.record)
      ) {
        batch(ws, m.records.map((x) => records.get(x?.id)?.record).filter(Boolean));
        return reply('conflict');
      }
      const size = Buffer.byteLength(JSON.stringify(r));
      if (size > MAX_RECORD) return reply('large');
      bytes += size - old.size;
      next.set(r.id, { record: r, size });
    }
    if (bytes > MAX_STATE) return reply('large');
    totalBytes = bytes;
    for (const [id, item] of next) records.set(id, item);
    digest = null;
    lastActivity = Date.now();
    if (next.size) store.dirty();
    broadcast({ kind: 'ops', from: c.id, records: m.records }, ws);
    reply('ok');
  }

  function sendBoard(ws, c, m) {
    startSnapshot(ws, c, m);
    for (const p of clients.values()) if (p !== c && p.presence) send(ws, p.presence);
  }

  async function joinRoom(ws, c, m, joinTimeout) {
    if (c.id || c.opening || !validId(m.from)) return;
    c.opening = true;
    // New room links must use the isolated protocol. Never silently fall back.
    if ((id && m.board !== id) || (!id && m.board)) {
      ws.close(4404, 'Wrong board');
      return;
    }
    try {
      await joinStore();
    } catch (e) {
      ws.close(e.deleted ? 4404 : 4413, 'Storage unavailable');
      return;
    }
    if (ws.readyState !== WebSocket.OPEN) return;
    c.id = m.from;
    clearTimeout(joinTimeout);
    send(ws, {
      kind: 'joined',
      instance,
      board: id,
      rooms: true,
      storage: store.state,
      region: process.env.VERCEL_REGION || 'local',
      snapshotMarker: true,
      delta: true
    });
    if (classroom) setMode(mode);
    sendBoard(ws, c, m);
    roster();
  }

  function applyOperations(ws, c, updates) {
    const changed = updates.filter((r) => permit(c, r) && accept(r));
    if (changed.length) {
      store.dirty();
      broadcast({ kind: 'ops', from: c.id, records: changed }, ws);
    }
    const rejected = updates
      .filter((r) => r && validId(r.id) && newer(r, records.get(r.id)?.record))
      .map((r) => [r.id, r.clock, r.actor]);
    const corrections = updates
      .map((r) => r && records.get(r.id)?.record)
      .filter((r, i) => r && newer(r, updates[i]));
    if (corrections.length) batch(ws, corrections);
    send(ws, {
      kind: 'ack',
      rejected,
      ids: updates
        .filter((r) => r && validId(r.id) && records.has(r.id))
        .map((r) => [r.id, records.get(r.id).record.clock, records.get(r.id).record.actor])
    });
  }

  async function refreshClient(ws, c, m) {
    c.syncing = true;
    try {
      if (Date.now() - lastRefresh >= 15000) {
        await store.refresh();
        lastRefresh = Date.now();
      }
    } catch (e) {
      if (e.deleted) {
        retire();
        return;
      }
    }
    sendBoard(ws, c, m);
  }

  function attach(ws, isTeacher) {
    if (classroom && !isTeacher && mode === 'ended') {
      ws.close(4404, 'Lesson ended');
      return;
    }
    if (retired || clients.size >= (id ? 24 : 100)) {
      ws.close(1013, 'Room full');
      return;
    }
    const c = { teacher: isTeacher, id: null, presence: null, tokens: 100, refill: Date.now(), lastNav: 0 };
    clients.set(ws, c);
    const joinTimeout = setTimeout(() => {
      if (!c.id) ws.close(1008, 'Join timeout');
    }, 20000);
    joinTimeout.unref();
    ws.once('close', () => clearTimeout(joinTimeout));
    send(ws, { kind: 'welcome', instance, rooms: true });
    ws.on('message', async (data) => {
      if (retired) return;
      if (c.teacher && !sessionActive(ws.lessonToken)) {
        ws.terminate();
        return;
      }
      let m;
      try {
        m = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (!m || typeof m !== 'object') return;
      const now = Date.now();
      c.tokens = Math.min(100, c.tokens + (now - c.refill) * 0.065);
      c.refill = now;
      if (c.tokens < 1) return;
      c.tokens--;
      if (m.kind === 'join') {
        return joinRoom(ws, c, m, joinTimeout);
      }
      if (!c.id || m.from !== c.id) return;
      if (m.kind === 'history') return historyAction(ws, c, m);
      if (m.kind === 'presence') {
        const p = asPresence(m, c.id);
        if (p) {
          c.presence = p;
          broadcast(p, ws);
        }
      } else if (
        m.kind === 'navigate' &&
        (!classroom || c.teacher) &&
        validNav(m) &&
        now - c.lastNav >= 1900
      ) {
        c.lastNav = now;
        broadcast(
          {
            kind: 'navigate',
            from: c.id,
            target: m.target || null,
            x: m.x,
            y: m.y,
            zoom: m.zoom,
            frame: validId(m.frame) ? m.frame : null,
            name: c.presence?.name || 'Guest'
          },
          ws,
          m.target || null
        );
      } else if (
        m.kind === 'preview' &&
        (!classroom || c.teacher || studentCanDraw(mode)) &&
        validShape(m.shape) &&
        m.shape.points?.length <= 1000
      ) {
        const pointer =
          Array.isArray(m.tip) && c.presence
            ? asPresence({ ...c.presence, x: m.tip[0], y: m.tip[1], seq: m.tip[2] }, c.id)
            : asPresence(m.pointer, c.id);
        if (pointer) c.presence = pointer;
        broadcast({ kind: 'preview', from: c.id, shape: m.shape, pointer }, ws);
      } else if (m.kind === 'ops' && Array.isArray(m.records) && m.records.length <= 100) {
        applyOperations(ws, c, m.records);
      } else if (m.kind === 'snapshot-have' && c.awaitingHave) {
        c.awaitingHave = false;
        sendSnapshot(ws, m.have, () => {
          c.syncing = false;
        });
      } else if (m.kind === 'sync' && !c.syncing) {
        return refreshClient(ws, c, m);
      } else if (m.kind === 'ping') {
        send(ws, { kind: 'pong', at: m.at });
      }
    });
    ws.on('close', () => {
      clients.delete(ws);
      if (classroom && c.teacher && !retired) setMode(mode);
      if (!clients.size) {
        idleSince = Date.now();
        if (!retired) store.flush().catch(() => {});
      }
      if (c.id && !Array.from(clients.values()).some((x) => x.id === c.id))
        broadcast({ kind: 'leave', from: c.id });
      roster();
    });
  }
  return {
    attach,
    store,
    pulse,
    retire,
    setMode,
    get size() {
      return clients.size;
    }
  };
}
