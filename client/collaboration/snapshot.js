// Only acknowledged versions are considered synced. Include deletion markers.
export function snapshotVersions(records) {
  const have = [];
  for (const { id, clock, actor } of records.values()) {
    if (have.length >= 20000) break;
    if (id.length <= 100 && actor?.length <= 100) have.push([id, clock, actor]);
  }

  return have;
}

export function sendSnapshotRequest(kind, board, have, send) {
  const request = { kind, ...(board ? { board } : {}) };
  // A matching cached board needs only a 64-character digest, not two
  // manifests of thousands of IDs. Fall back to the exact versions on mismatch.
  if (have.length >= 100 && globalThis.crypto?.subtle) {
    const sorted = have.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    crypto.subtle
      .digest('SHA-256', new TextEncoder().encode(JSON.stringify(sorted)))
      .then((bytes) => {
        const digest = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
        send({ ...request, digest });
      })
      .catch(() => {
        send({ ...request, have });
      });
  } else send({ ...request, have });
}
