// v5 used one array under a string key. Composite keys can coexist with it,
// so older tabs never need to close for an IndexedDB version upgrade.
export function localStore({ room, actor, records, accept, onStatus }) {
  const key = 'lesson-board-v5:' + room,
    prefix = 'lesson-recovery:' + room + ':';
  const dirty = new Map(),
    writing = new Map(),
    journals = [];
  let db,
    ready = false,
    queued = false,
    failed = false;
  function recover() {
    const rows = new Map([...writing, ...dirty]);
    if (!rows.size) return;
    try {
      localStorage.setItem(prefix + actor, JSON.stringify([...rows.values()]));
    } catch {
      onStatus('Local save failed');
    }
  }
  function done() {
    if (dirty.size || writing.size || failed) return;
    try {
      for (const name of journals.splice(0)) localStorage.removeItem(name);
      localStorage.removeItem(prefix + actor);
    } catch {}
    onStatus('Saved locally');
  }
  function flush() {
    queued = false;
    if (!ready || !dirty.size) return;
    const batch = [...dirty.values()];
    dirty.clear();
    for (const r of batch) writing.set(r.id, r);
    function finish() {
      for (const r of batch) if (writing.get(r.id) === r) writing.delete(r.id);
      done();
    }
    function fail() {
      failed = true;
      recover();
      onStatus('Local save failed');
    }
    if (!db) {
      try {
        localStorage.setItem(key, JSON.stringify([...records.values()]));
        finish();
      } catch {
        fail();
      }
      return;
    }
    try {
      const tx = db.transaction('boards', 'readwrite'),
        store = tx.objectStore('boards');
      tx.oncomplete = finish;
      tx.onabort = fail;
      for (const r of batch) store.put(r, [room, r.id]);
      tx.commit?.();
    } catch {
      fail();
    }
  }
  function queue(r) {
    dirty.set(r.id, r);
    if (queued || !ready) return;
    queued = true;
    onStatus('Saving locally');
    queueMicrotask(flush);
  }
  async function open() {
    const request = (q) =>
      new Promise((resolve, reject) => {
        q.onsuccess = () => resolve(q.result);
        q.onerror = () => reject(q.error);
      });
    try {
      const q = indexedDB.open('lesson-board-v5', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('boards');
      db = await request(q);
      const store = db.transaction('boards').objectStore('boards');
      const [old, current] = await Promise.all([
        request(store.get(room)),
        request(store.getAll(IDBKeyRange.bound([room], [room, []])))
      ]);
      for (const r of current) accept(r, false);
      for (const r of old || []) accept(r);
    } catch {
      db = null;
    }
    try {
      for (const k of Object.keys(localStorage))
        if (k === key || k === 'lesson-board-v4:' + room || k.startsWith(prefix)) {
          try {
            for (const r of JSON.parse(localStorage.getItem(k))) accept(r);
            if (k.startsWith(prefix)) journals.push(k);
          } catch {}
        }
    } catch {}
    ready = true;
    if (dirty.size) flush();
    else done();
  }
  window.addEventListener('pagehide', () => {
    flush();
    recover();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      flush();
      recover();
    }
  });
  return { open, queue };
}
