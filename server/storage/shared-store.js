import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
const encode = promisify(gzip),
  decode = promisify(gunzip);

export function storageIssue(e) {
  const type = e?.constructor?.name;
  const status = String(e?.message || '').match(/Failed to fetch blob: (\d{3})/)?.[1];
  if (status === '402' || status === '403') return 'storage-blocked';
  if (status === '429') return 'rate-limited';
  if (status === '401') return 'storage-access';
  if (status && Number(status) >= 500) return 'storage-unavailable';
  if (type === 'BlobStoreSuspendedError') return 'store-suspended';
  if (type === 'BlobServiceRateLimited') return 'rate-limited';
  if (type === 'BlobAccessError' || type === 'BlobStoreNotFoundError') return 'storage-access';
  if (type === 'BlobServiceNotAvailable') return 'storage-unavailable';
  if (!process.env.BLOB_READ_WRITE_TOKEN && process.env.LESSON_LOCAL !== '1') return 'store-not-configured';
  if (e?.deleted) return 'board-deleted';
  return 'storage-error';
}

export function storageBackend(env = process.env, key = null) {
  const preview = env.VERCEL_ENV === 'preview';
  const path = key
    ? 'lesson-board/' + (preview ? 'preview/' : 'rooms/') + key + '.json.gz'
    : preview
      ? 'lesson-board/preview-v1.json.gz'
      : 'lesson-board/room-v1.json.gz';
  if (env.LESSON_LOCAL === '1') {
    const file = env.LESSON_STATE_FILE && env.LESSON_STATE_FILE + (key ? '.' + key : '');
    if (!file) return null;
    return {
      async read(etag) {
        try {
          const bytes = await readFile(file),
            version = createHash('sha256').update(bytes).digest('hex');
          return version === etag ? { unchanged: true } : { bytes, etag: version };
        } catch (e) {
          if (e.code !== 'ENOENT') throw e;
        }
      },
      async write(bytes, etag) {
        const old = await this.read();
        if (old?.etag !== etag) throw Error('Version conflict');
        if (old && env.LESSON_CLASSROOM === '1') {
          const { backup } = await import('./volume.mjs');
          await backup(file, old.bytes);
        }
        const tmp = file + '.' + randomUUID() + '.tmp';
        await writeFile(tmp, bytes);
        await rename(tmp, file);
        return createHash('sha256').update(bytes).digest('hex');
      }
    };
  }
  return {
    async read(etag) {
      const { get } = await import('@vercel/blob');
      const r = await get(path, { access: 'private', useCache: false, ifNoneMatch: etag });
      if (!r) return null;
      if (r.statusCode === 304) return { unchanged: true };
      if (!r.blob.etag) throw Error('Missing storage version');
      return { etag: r.blob.etag, bytes: Buffer.from(await new Response(r.stream).arrayBuffer()) };
    },
    async write(bytes, etag) {
      const { put } = await import('@vercel/blob');
      const r = await put(path, bytes, {
        access: 'private',
        addRandomSuffix: false,
        contentType: 'application/gzip',
        allowOverwrite: !!etag,
        ifMatch: etag
      });
      if (!r.etag) throw Error('Missing storage version');
      return r.etag;
    }
  };
}

// The public board normally checkpoints once a minute. Reject accidental rapid writes.
export function checkpointDelayMs(seconds) {
  const n = Number(seconds);
  return Number.isInteger(n) && n >= 30 && n <= 60 ? n * 1000 : 60_000;
}

// New rooms store repeated image bytes once inside the same checkpoint. No
// extra Blob requests, and older public-room snapshots keep their version.
export function checkpointPayload(records, deduplicate = false) {
  if (!deduplicate) return { version: 1, records };
  const media = [],
    indices = new Map();
  const packed = records.map((r) => {
    const src = r.shape?.src;
    if (typeof src !== 'string' || src.length < 1024) return r;
    let index = indices.get(src);
    if (index === undefined) {
      index = media.length;
      indices.set(src, index);
      media.push(src);
    }
    return { ...r, shape: { ...r.shape, src: undefined }, media: index };
  });
  return { version: 2, records: packed, media };
}
export function checkpointRecords(data) {
  if (!Array.isArray(data.records)) throw Error('Invalid snapshot');
  if (data.version === 1) return data.records;
  if (data.version !== 2 || !Array.isArray(data.media)) throw Error('Invalid snapshot');
  return data.records.map((r) => {
    if (!Object.hasOwn(r, 'media')) return r;
    const { media, ...row } = r,
      src = data.media[media];
    if (!Number.isSafeInteger(media) || typeof src !== 'string' || !row.shape)
      throw Error('Invalid snapshot media');
    return { ...row, shape: { ...row.shape, src } };
  });
}

// Writers serialize locally. A stale ETag forces a fresh read and version merge
// before retrying, including deletions. Never replace a snapshot we cannot read.
export function sharedStore({
  backend,
  snapshot,
  merge,
  notify,
  deduplicate = false,
  delay = checkpointDelayMs(process.env.LESSON_CHECKPOINT_SECONDS)
}) {
  let state = backend ? 'opening' : 'memory',
    ready = false,
    seenSnapshot = false,
    etag;
  let revision = 0,
    saved = 0,
    deadline = 0,
    active = null,
    timer = null;
  let failures = 0,
    retryAt = 0,
    lastError,
    disposed = false;
  function status(next) {
    if (next !== state) {
      state = next;
      notify(next);
    }
  }
  function schedule() {
    if (disposed || !backend || active || timer || revision === saved) return;
    const at = Math.max(deadline, retryAt);
    timer = setTimeout(
      () => {
        timer = null;
        flush().catch(() => {});
      },
      Math.max(0, at - Date.now())
    );
    timer.unref?.();
  }
  async function read() {
    const remote = await backend.read(etag);
    if (remote?.unchanged) return;
    if (!remote) {
      if (seenSnapshot) throw Error('Snapshot missing');
      return; // Opening an unused room is read-only.
    }
    const data = JSON.parse(await decode(remote.bytes, { maxOutputLength: 36 * 1024 * 1024 }));
    if (data.deleted === true) throw Object.assign(Error('Board deleted'), { deleted: true });
    merge(checkpointRecords(data));
    etag = remote.etag;
    seenSnapshot = true;
  }
  function run(refresh, write) {
    if (active) return active;
    if (Date.now() < retryAt) return Promise.reject(lastError);
    clearTimeout(timer);
    timer = null;
    active = (async () => {
      if (!ready || refresh || failures) {
        await read();
        ready = true;
      }
      if (write && revision !== saved) {
        const target = revision;
        deadline = 0; // Edits during the write start a separate batch.
        const bytes = await encode(JSON.stringify(checkpointPayload(snapshot(), deduplicate)), { level: 2 });
        etag = await backend.write(bytes, etag);
        saved = target;
        seenSnapshot = true;
      }
      // A successful refresh alone must not reset a failed write's backoff.
      if (write || revision === saved) {
        failures = 0;
        retryAt = 0;
        lastError = undefined;
      }
      status(revision === saved ? 'saved' : failures ? 'error' : 'saving');
    })()
      .catch((err) => {
        lastError = err;
        retryAt = Date.now() + Math.min(900_000, 5000 * 2 ** Math.min(failures++, 8));
        status('error');
        throw err;
      })
      .finally(() => {
        active = null;
        schedule();
      });
    return active;
  }
  async function flush() {
    if (!backend) return;
    // A final disconnect can arrive while a refresh/older snapshot is in flight.
    // Wait for that operation, then persist at least the revision we were asked for.
    const through = revision;
    while (saved < through) {
      if (active) await active;
      else await run(false, true);
    }
  }
  return {
    get dirtyPending() {
      return revision !== saved || !!active;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      timer = null;
    },
    get state() {
      return state;
    },
    open: () => (!backend || ready ? Promise.resolve() : run(true, false)),
    refresh: () => (!backend ? Promise.resolve() : run(true, false)),
    dirty() {
      if (!backend) return;
      revision++;
      if (!deadline) deadline = Date.now() + delay;
      if (!failures) status('saving');
      schedule();
    },
    flush
  };
}
