import { validMode } from '../../shared/lesson-policy.js';
import { createHash, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { storageBackend } from './shared-store.js';

export const validBoard = (id) =>
  typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
export const refreshDelay = (idleMs) => (idleMs < 30000 ? 15000 : 60000);
export const BOARD_BYTES = 8 * 1024 * 1024,
  BOARD_LIMIT = 100,
  OWNER_LIMIT = 10;
const RETIRE_LIMIT = 1000,
  DAILY_LIMIT = 20;
const hash = (v) => createHash('sha256').update(v).digest('hex');
const fail = (message, status = 400) => Object.assign(Error(message), { status });
const blank = () => ({ version: 1, boards: [] });
const pack = (data) => gzipSync(JSON.stringify(data), { level: 2 });
const unpack = (bytes) => JSON.parse(gunzipSync(bytes, { maxOutputLength: 1024 * 1024 }));
function memoryBackend() {
  let data, etag;
  return {
    async read(have) {
      return !data ? null : have === etag ? { unchanged: true } : { bytes: data, etag };
    },
    async write(bytes, expected) {
      if (expected !== etag) throw Error('Version conflict');
      data = bytes;
      etag = randomUUID();
      return etag;
    }
  };
}
// Only a small metadata index is read here. Board contents stay in their own blobs.
export function createDirectory({
  backend = storageBackend(process.env, 'directory-v1') || memoryBackend(),
  roomBackend = (id) => storageBackend(process.env, id),
  now = Date.now,
  onDelete = () => {}
} = {}) {
  let cache = null,
    etag,
    checked = 0,
    inflight = null,
    chain = Promise.resolve(),
    tokens = 30,
    refilled = now(),
    retryAt = 0,
    failures = 0,
    lastError;
  async function read(force = false) {
    if (!force && cache && now() - checked < 30000) return cache;
    if (inflight) return inflight;
    if (now() < retryAt) throw lastError;
    inflight = (async () => {
      const remote = await backend.read(etag);
      if (!remote) {
        if (cache && etag) throw Error('Directory missing');
        cache = blank();
      } else if (!remote.unchanged) {
        const data = unpack(remote.bytes);
        if (data.version !== 1 || !Array.isArray(data.boards)) throw Error('Invalid directory');
        cache = data;
        etag = remote.etag;
      }
      checked = now();
      failures = 0;
      retryAt = 0;
      return cache;
    })()
      .catch((e) => {
        lastError = e;
        retryAt = now() + Math.min(300000, 30000 * 2 ** Math.min(failures++, 4));
        throw e;
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  }
  async function lookup(id) {
    if (!validBoard(id)) return null;
    return (await read()).boards.find((b) => b.id === id && !b.deleted) || null;
  }
  function publicBoard({ id, title, archived, created, subject, mode }) {
    return { id, title, archived: !!archived, created, subject: subject || '', mode: mode || 'together' };
  }
  async function tombstone(id) {
    const storage = roomBackend(id);
    if (!storage) return;
    for (let attempt = 0; attempt < 4; attempt++) {
      const old = await storage.read();
      try {
        await storage.write(pack({ version: 1, deleted: true }), old?.etag);
        return;
      } catch (e) {
        if (attempt === 3) throw e;
      }
    }
  }
  async function mutate(owner, action, args) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const data = structuredClone(await read(true)),
        base = etag;
      const records = data.boards,
        active = records.filter((b) => !b.deleted),
        owned = active.filter((b) => b.owner === owner);
      const title = typeof args.title === 'string' ? args.title.trim().slice(0, 60) : '';
      let board;
      if (action === 'create') {
        if (active.length >= BOARD_LIMIT || records.length >= RETIRE_LIMIT)
          throw fail('Board capacity reached', 409);
        if (owned.length >= OWNER_LIMIT) throw fail('You can keep up to 10 boards', 409);
        if (records.filter((b) => now() - b.created < 86400000).length >= DAILY_LIMIT)
          throw fail('Daily creation limit reached. Try tomorrow.', 429);
        board = {
          id: randomUUID(),
          owner,
          title: title || 'Untitled board',
          created: now(),
          archived: false,
          subject: String(args.subject || '')
            .trim()
            .slice(0, 80),
          mode: 'together'
        };
        records.push(board);
      } else {
        board = owned.find((b) => b.id === args.id);
        if (!board) throw fail('Board unavailable or you do not own it', 404);
        if (action === 'rename') {
          if (!title) throw fail('Enter a board name');
          board.title = title;
        } else if (action === 'mode') {
          if (!validMode(args.mode)) throw fail('Unknown lesson mode');
          board.mode = args.mode;
        } else if (action === 'archive') board.archived = args.archived === true;
        else if (action === 'delete') {
          // Leave a tiny tombstone under the original key. Stale functions cannot
          // overwrite it because their ETag no longer matches.
          await tombstone(board.id);
          onDelete(board.id);
          board.deleted = true;
          board.title = '';
        } else throw fail('Unknown action');
      }
      try {
        etag = await backend.write(pack(data), base);
        cache = data;
        checked = now();
        return {
          board: publicBoard(board),
          boards: records.filter((b) => !b.deleted && b.owner === owner).map(publicBoard)
        };
      } catch (e) {
        cache = null;
        etag = undefined;
        if (attempt === 3) throw e;
      }
    }
  }
  async function command(args) {
    if (typeof args?.owner !== 'string' || !/^[0-9a-f]{64}$/.test(args.owner))
      throw fail('Browser owner key required');
    const owner = hash(args.owner),
      action = args.action;
    if (action === 'list')
      return {
        boards: (await read()).boards.filter((b) => !b.deleted && b.owner === owner).map(publicBoard)
      };
    if (!['create', 'rename', 'archive', 'delete', 'mode'].includes(action)) throw fail('Unknown action');
    tokens = Math.min(30, tokens + (now() - refilled) / 4000);
    refilled = now();
    if (tokens < 1) throw fail('Too many board changes. Try again shortly.', 429);
    tokens--;
    const work = chain.then(() => mutate(owner, action, args));
    chain = work.catch(() => {});
    return work;
  }
  return {
    lookup,
    command,
    probe: async () => {
      await read();
      return true;
    }
  };
}
