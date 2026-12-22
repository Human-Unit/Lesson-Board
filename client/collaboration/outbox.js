import { newer } from '../../shared/versions.js';

// Preserve edit order and let an oversized first record travel on its own.
export function nextBatch({ pending, inflight, serverVersions, rtt, now }) {
  let batch = [],
    size = 0;
  for (const r of pending.values()) {
    if (!newer(r, serverVersions.get(r.id))) {
      pending.delete(r.id);
      inflight.delete(r.id);
      continue;
    }
    const f = inflight.get(r.id);
    if (f && f.clock === r.clock && f.actor === r.actor && now - f.at < Math.max(10000, (rtt || 0) * 4))
      continue;
    const n = JSON.stringify(r).length;
    if (batch.length && (size + n > 180000 || batch.length >= 80)) break;
    batch.push(r);
    size += n;
    if (n > 180000) break;
  }

  return batch;
}
