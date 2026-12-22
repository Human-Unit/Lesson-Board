// A history item owns exactly one version per object, including tombstones.
export const stamp = (r) => r && [r.actor, r.clock];
export const matches = (r, v) => !!r && !!v && r.actor === v[0] && r.clock === v[1];

export function remember(stack, changes, records) {
  for (const q of changes) q.expected = q.after = stamp(records.get(q.id));
  stack.push({ batch: changes });
  if (stack.length > 300) stack.shift();
}

// Only link consecutive local edits if the intermediate version is identical.
// A remote write between two local actions must remain an undo boundary.
export function advance(source, target, entry, writes, back) {
  const pos = source.indexOf(entry);
  if (pos < 0) return;
  source.splice(pos, 1);
  entry.batch.forEach((q, i) => {
    const restored = stamp(writes[i]);
    for (let j = pos - 1; j >= 0; j--) {
      const prior = source[j].batch.find((t) => t.id === q.id);
      if (!prior) continue;
      const link = back ? q.before : prior.before;
      const ref = back ? prior.after : q.after;
      if (link && ref && link[0] === ref[0] && link[1] === ref[1]) {
        prior.expected = restored;
      }
      break;
    }
    q.expected = restored;
  });
  target.push(entry);
}
