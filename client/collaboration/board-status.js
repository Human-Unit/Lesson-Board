function connectionLabel(connection, initialSync, peers) {
  if (connection.offline) return 'Offline';
  if (!connection.links) return connection.failures ? 'Reconnecting' : 'Connecting';
  if (initialSync) return 'Syncing';
  return peers ? peers + 1 + ' online' : 'Online';
}

export function boardStatus({ network, connection, storage, peers, invalidBoard }) {
  const { pending, initialSync, cloud, rejected } = network;
  const link = connectionLabel(connection, initialSync, peers);
  let detail = storage;
  if (cloud === 'unavailable' || invalidBoard) detail = 'Board unavailable';
  else if (rejected) detail = rejected + ' unsynced · Check board size';
  else if (storage === 'Local save failed') detail = storage;
  else if (cloud === 'error') detail = 'Cloud storage unavailable · Retrying';
  else if (pending) detail = pending + ' pending';
  else if (connection.links && !initialSync && storage === 'Saved locally') {
    if (cloud === 'saving') detail = 'Saving board';
    if (cloud === 'saved') detail = 'Synced';
    if (cloud === 'memory') detail = 'Saved on this device only';
  }
  return link + ' · ' + detail;
}
