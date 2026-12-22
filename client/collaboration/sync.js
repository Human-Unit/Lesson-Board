import { snapshotVersions, sendSnapshotRequest } from './snapshot.js';
import { createMotion, previewShape } from './motion.js';
import { newer } from '../../shared/versions.js';
import { nextBatch } from './outbox.js';
export function transport({ room, board = null, actor, records, receive, presence, onStatus, onPeers }) {
  let ws = null,
    joined = false,
    stopped = false,
    retry = null,
    attempt = 0,
    failures = 0,
    peerSet = new Set(),
    pending = new Map(),
    inflight = new Map(),
    serverVersions = new Map(),
    seq = 0,
    lastSeq = new Map(),
    region = null,
    flushTimer = null,
    bc = null,
    lastMessage = Date.now(),
    rtt = null,
    joinTimer = null,
    lastSentPosition = null,
    initialSync = false;
  const endpoint =
    (location.protocol === 'https:' ? 'wss:' : 'ws:') +
    '//' +
    location.host +
    '/api/ws' +
    (board ? '?board=' + encodeURIComponent(board) : '');
  const transactions = new Map(),
    rejected = new Set();
  let cloud = 'opening',
    snapshotHave = null,
    roomProtocol = false,
    lastHeartbeat = 0,
    lastPing = 0,
    blocked = false,
    paused = false,
    hiddenSince = 0,
    storageRetry = false;
  async function guard(writes, expected) {
    if (!joined && writes.every((r) => pending.has(r.id) && !inflight.has(r.id) && !serverVersions.has(r.id)))
      return 'local';
    const id = crypto.randomUUID(),
      msg = { kind: 'history', id, records: writes, expected };
    if (new Blob([JSON.stringify({ ...msg, from: actor })]).size > 4900000) return 'large';
    // Acknowledge earlier local edits before checking their versions on the server.
    for (let i = 0; i < 80 && (initialSync || writes.some((r) => pending.has(r.id))); i++) {
      flush();
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    if (!joined || initialSync || writes.some((r) => pending.has(r.id))) return 'retry';
    if (
      writes.some((r, i) => {
        const v = records.get(r.id);
        return v?.actor !== expected[i][0] || v.clock !== expected[i][1];
      })
    )
      return 'conflict';
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        transactions.delete(id);
        syncAgain();
        resolve('retry');
      }, 5000);
      transactions.set(id, (status) => {
        clearTimeout(timeout);
        transactions.delete(id);
        if (status === 'ok') for (const r of writes) acknowledge(r.id, r.clock, r.actor);
        resolve(status);
      });
      if (!send(msg)) transactions.get(id)('retry');
    });
  }
  function requestSnapshot(kind) {
    snapshotHave = snapshotVersions(records);
    const socket = ws;
    sendSnapshotRequest(kind, board, snapshotHave, (message) => {
      if (ws === socket) send(message);
    });
  }
  let markers = false,
    delta = false;
  function syncAgain() {
    if (!joined || initialSync) return;
    if (!delta) return reconnect();
    initialSync = true;
    serverVersions.clear();
    requestSnapshot('sync');
    waitForSnapshot();
    metrics();
  }
  function waitForSnapshot() {
    clearTimeout(joinTimer);
    // A slow download is not evidence that the server has an empty board.
    joinTimer = setTimeout(markers ? reconnect : reconcile, markers ? 45000 : 180);
  }
  function metrics() {
    window.dispatchEvent(
      new CustomEvent('lesson-network', {
        detail: {
          connected: joined && navigator.onLine,
          rtt,
          peers: peerSet.size,
          pending: pending.size,
          region,
          cloud,
          initialSync,
          rejected: rejected.size
        }
      })
    );
  }
  function status() {
    onStatus({
      peers: peerSet.size,
      links: joined ? 1 : 0,
      relays: joined ? 1 : 0,
      offline: !navigator.onLine,
      rtcError: false,
      failures
    });
    onPeers(peerSet);
    metrics();
  }
  function send(m) {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify({ ...m, from: actor }));
      return true;
    } catch {
      return false;
    }
  }
  function local(m) {
    try {
      bc?.postMessage({ ...m, from: actor });
    } catch {}
  }
  function profile() {
    return { ...presence(), seq: ++seq };
  }
  function control(m) {
    window.dispatchEvent(new CustomEvent('lesson-control', { detail: { message: m, actor } }));
  }
  function pos(m) {
    if (m.id !== m.from || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return;
    if (Number.isSafeInteger(m.seq)) {
      if ((lastSeq.get(m.from) || 0) >= m.seq) return;
      lastSeq.set(m.from, m.seq);
    }
    control(m);
    receive(m);
  }
  function acknowledge(id, clock, owner) {
    if (rejected.has(id) && !newer(records.get(id), { clock, actor: owner })) rejected.delete(id);
    let v = { clock, actor: owner };
    const old = serverVersions.get(id);
    if (newer(v, old)) serverVersions.set(id, v);
    const r = pending.get(id);
    if (r && !newer(r, v)) {
      pending.delete(id);
      inflight.delete(id);
    }
  }
  function reconcile() {
    if (!joined) return;
    for (const r of records.values()) {
      if (newer(r, serverVersions.get(r.id))) pending.set(r.id, r);
    }
    initialSync = false;
    flush();
    metrics();
  }
  function handle(m, localOnly = false) {
    if (!m || typeof m !== 'object' || m.from === actor) return;
    switch (m.kind) {
      case 'history-result':
        if (!localOnly) transactions.get(m.id)?.(m.status);
        break;
      case 'welcome':
        break; // onopen already sent join
      case 'lesson-mode':
      case 'navigate':
        if (!localOnly) control(m);
        break;
      case 'snapshot-end':
        if (!localOnly && initialSync) {
          clearTimeout(joinTimer);
          if (m.matched) for (const [id, clock, owner] of snapshotHave || []) acknowledge(id, clock, owner);
          snapshotHave = null;
          reconcile();
        }
        break;
      case 'need-have':
        if (!localOnly && initialSync) send({ kind: 'snapshot-have', have: snapshotHave || [] });
        break;
      case 'storage':
        cloud = m.state;
        metrics();
        break;
      case 'joined':
        if (joined) break;
        if (board && (!m.rooms || m.board !== board)) {
          blocked = true;
          cloud = 'unavailable';
          ws?.close();
          metrics();
          break;
        }
        roomProtocol = !!m.rooms;
        storageRetry = false;
        joined = true;
        cloud = m.storage || 'memory';
        lastSentPosition = null;
        region = m.region || null;
        attempt = 0;
        failures = 0;
        lastMessage = Date.now();
        serverVersions.clear();
        inflight.clear();
        initialSync = true;
        status();
        send(profile());
        lastHeartbeat = Date.now();
        send({ kind: 'ping', at: performance.now() });
        lastPing = Date.now();
        markers = !!m.snapshotMarker;
        delta = !!m.delta;
        waitForSnapshot();
        break;
      case 'roster':
        control(m);
        peerSet = new Set((m.peers || []).filter((x) => x !== actor));
        status();
        break;
      case 'presence':
        pos(m);
        break;
      case 'leave':
        control(m);
        lastSeq.delete(m.from);
        receive(m);
        break;
      case 'pong':
        if (Number.isFinite(m.at)) {
          const v = performance.now() - m.at;
          if (v >= 0 && v < 60000) {
            rtt = rtt === null ? v : rtt * 0.7 + v * 0.3;
            metrics();
          }
        }
        break;
      case 'ack':
        for (const [id, clock, owner] of m.rejected || []) {
          const r = pending.get(id);
          if (r && r.clock === clock && r.actor === owner) {
            rejected.add(id);
            pending.delete(id);
            inflight.delete(id);
          }
        }
        for (const [id, clock, owner] of m.ids || []) acknowledge(id, clock, owner);
        metrics();
        if (!initialSync && pending.size) scheduleFlush(15);
        break;
      case 'local-hello':
        if (localOnly) {
          let a = [...records.values()];
          for (let i = 0; i < a.length; i += 12) local({ kind: 'ops', records: a.slice(i, i + 12) });
          local(profile());
        }
        break;
      case 'ops':
        if (!localOnly && Array.isArray(m.records))
          for (const r of m.records)
            if (r && typeof r.id === 'string' && Number.isSafeInteger(r.clock))
              acknowledge(r.id, r.clock, r.actor);
        receive(m);
        break;
      case 'preview':
        if (m.pointer && m.pointer.from === m.from) pos(m.pointer);
        receive(m);
        break;
      case 'op':
        receive(m);
        break;
    }
  }
  function schedule() {
    if (stopped || blocked || paused || retry || !navigator.onLine) return;
    const delay = storageRetry
      ? Math.min(300000, 120000 * 2 ** Math.min(attempt++, 2)) + Math.random() * 1000
      : Math.min(10000, 400 * 2 ** Math.min(attempt++, 5)) + Math.random() * 200;
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, delay);
  }
  function connect() {
    if (
      stopped ||
      blocked ||
      paused ||
      !navigator.onLine ||
      (ws && [WebSocket.OPEN, WebSocket.CONNECTING].includes(ws.readyState))
    )
      return;
    joined = false;
    status();
    const s = new WebSocket(endpoint);
    ws = s;
    const timeout = setTimeout(() => {
      if (ws === s && !joined) s.close();
    }, 20000);
    s.onopen = () => {
      if (ws !== s) return;
      lastMessage = Date.now();
      requestSnapshot('join');
    };
    s.onmessage = (e) => {
      if (s !== ws) return;
      lastMessage = Date.now();
      try {
        const msg = JSON.parse(e.data);
        if (initialSync && markers && ['ops', 'ack'].includes(msg.kind)) waitForSnapshot();
        if (board && !joined && !['welcome', 'joined'].includes(msg.kind)) return;
        handle(msg);
        if (joined) clearTimeout(timeout);
      } catch (err) {
        console.debug('Socket message', err);
      }
    };
    s.onerror = () => {
      failures++;
      status();
    };
    s.onclose = (e) => {
      clearTimeout(timeout);
      if (s !== ws) return;
      for (const finish of transactions.values()) finish('retry');
      clearTimeout(joinTimer);
      ws = null;
      if (e?.code === 4404) {
        blocked = true;
        cloud = 'unavailable';
      } else if (e?.code === 4413) {
        storageRetry = true;
        cloud = 'error';
      }
      joined = false;
      initialSync = false;
      inflight.clear();
      peerSet.clear();
      control({ kind: 'roster', peers: [] });
      motion.clear();
      rtt = null;
      failures++;
      status();
      schedule();
    };
  }
  function scheduleFlush(ms = 15) {
    if (!flushTimer) flushTimer = setTimeout(flush, ms);
  }
  function flush() {
    clearTimeout(flushTimer);
    flushTimer = null;
    if (initialSync || !joined || ws?.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 192000) {
      scheduleFlush(70);
      return;
    }
    const now = Date.now();
    const batch = nextBatch({ pending, inflight, serverVersions, rtt, now });
    if (batch.length && send({ kind: 'ops', records: batch })) {
      for (const r of batch) inflight.set(r.id, { clock: r.clock, actor: r.actor, at: now });
      if (pending.size > batch.length) scheduleFlush(22);
    }
    metrics();
  }
  let commitQueued = false;
  function push(r) {
    rejected.delete(r.id);
    if (motion.clear(r.id)) motion.push({ kind: 'presence' });
    pending.set(r.id, r);
    local({ kind: 'ops', records: [r] });
    // Batch changes made by one synchronous action, without a fixed send delay.
    if (!commitQueued) {
      commitQueued = true;
      queueMicrotask(() => {
        commitQueued = false;
        if (stopped) return;
        if (joined && !initialSync) flush();
        else metrics();
      });
    }
  }
  const motion = createMotion((m) => {
    const p = profile();
    p.x = Math.round(p.x * 10) / 10;
    p.y = Math.round(p.y * 10) / 10;
    const prev = lastSentPosition;
    if (
      m.kind === 'presence' &&
      prev &&
      p.name === prev.name &&
      p.x === prev.x &&
      p.y === prev.y &&
      p.camera.x === prev.camera.x &&
      p.camera.y === prev.camera.y &&
      p.camera.zoom === prev.camera.zoom &&
      p.camera.frame === prev.camera.frame
    )
      return;
    const msg =
      m.kind === 'preview'
        ? { kind: 'preview', shape: previewShape(m.shape), pointer: { ...p, from: actor } }
        : p;
    local(msg);
    if (joined && (!roomProtocol || peerSet.size) && ws.bufferedAmount < 16000) {
      // The server has the sender profile from join. Include only movement
      // alongside ink and keep full presence events for camera changes.
      const wire =
        msg.kind === 'preview' &&
        prev &&
        prev.name === p.name &&
        prev.color === p.color &&
        p.camera.x === prev.camera.x &&
        p.camera.y === prev.camera.y &&
        p.camera.zoom === prev.camera.zoom &&
        p.camera.frame === prev.camera.frame
          ? { kind: 'preview', shape: msg.shape, tip: [p.x, p.y, p.seq] }
          : msg;
      if (send(wire)) lastSentPosition = p;
    }
  });
  function cursor(m) {
    motion.push(m);
  }
  function navigate(e) {
    const frame = e.detail.data.frame;
    if (frame && joined && (initialSync || !serverVersions.has(frame))) {
      e.detail.waiting = true;
      flush();
      return;
    }
    if (joined && send({ kind: 'navigate', ...e.detail.data })) e.detail.sent = true;
  }
  window.addEventListener('lesson-navigate', navigate);
  function reconnect() {
    blocked = false;
    storageRetry = false;
    paused = false;
    for (const finish of transactions.values()) finish('retry');
    clearTimeout(retry);
    clearTimeout(joinTimer);
    retry = null;
    let old = ws;
    ws = null;
    joined = false;
    initialSync = false;
    inflight.clear();
    peerSet.clear();
    control({ kind: 'roster', peers: [] });
    motion.clear();
    rtt = null;
    if (old)
      try {
        old.close();
      } catch {}
    attempt = 0;
    connect();
    status();
  }
  try {
    bc = new BroadcastChannel('lesson-board-single-v7:' + room);
    bc.onmessage = (e) => handle(e.data, true);
    local({ kind: 'local-hello' });
    local(profile());
  } catch {}
  connect();
  status();
  const timers = [
    setInterval(() => {
      const now = Date.now();
      if (document.hidden) {
        if (!hiddenSince) hiddenSince = now;
        if (now - hiddenSince >= 60000 && !pending.size) {
          if (!paused) {
            paused = true;
            clearTimeout(retry);
            retry = null;
            ws?.close();
          }
          return;
        }
      } else if (hiddenSince) {
        hiddenSince = 0;
        paused = false;
      }
      if (now - lastHeartbeat >= (roomProtocol ? 5000 : 2000)) {
        const p = profile();
        local(p);
        if (joined && ws.bufferedAmount < 96000) send(p);
        lastHeartbeat = now;
      }
      if (joined) {
        const interval = roomProtocol ? (peerSet.size ? 10000 : 20000) : 2000;
        if (now - lastPing >= interval) {
          send({ kind: 'ping', at: performance.now() });
          lastPing = now;
        }
        if (now - lastMessage > (roomProtocol ? 40000 : 14000)) reconnect();
      } else if (!retry) connect();
    }, 1000),
    setInterval(() => {
      if (joined && pending.size) flush();
    }, 1200)
  ];
  window.addEventListener('online', reconnect);
  window.addEventListener('offline', reconnect);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      hiddenSince = 0;
      const wasPaused = paused;
      paused = false;
      if (wasPaused) {
        clearTimeout(retry);
        retry = null;
      }
      if (!joined && !retry) connect();
      else if (joined) {
        send(profile());
        send({ kind: 'ping', at: performance.now() });
        scheduleFlush();
      }
    }
  });
  window.addEventListener('pagehide', () => {
    flush();
    local({ kind: 'leave' });
    if (ws) ws.close();
  });
  return {
    guard,
    push,
    cursor,
    reconnect,
    sync: () => {
      syncAgain();
      send(profile());
    },
    close: () => {
      stopped = true;
      clearTimeout(retry);
      clearTimeout(joinTimer);
      clearTimeout(flushTimer);
      motion.clear();
      timers.forEach(clearInterval);
      window.removeEventListener('lesson-navigate', navigate);
      bc?.close();
      ws?.close();
    }
  };
}
