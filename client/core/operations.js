import { stamp, matches, remember, advance } from './history.js';
export function createOperations({
  records,
  actor,
  session,
  transport,
  nextClock,
  accept,
  clone,
  toast,
  draw,
  resetSelection
}) {
  let undo = [],
    redo = [];
  function batchOps(items) {
    if (session && items.some(({ s }) => !session.allows(records.get(s.id), s))) {
      toast('This change needs the teacher.');
      return;
    }
    const changes = [];
    for (const { s, del = false } of items) {
      const old = records.get(s.id);
      changes.push({
        id: s.id,
        before: stamp(old),
        prev: old && !old.deleted ? clone(old.shape) : null,
        next: del ? null : clone(s)
      });
      op(s, del, false);
    }
    if (changes.length) {
      remember(undo, changes, records);
      redo = [];
      draw();
    }
  }
  function op(s, del = false, track = true) {
    const old = records.get(s.id);
    if (session && !session.allows(old, s)) {
      toast('This change needs the teacher.');
      return;
    }
    const r = { id: s.id, actor, clock: nextClock(), deleted: del, shape: del ? null : clone(s) };
    session?.stamp(r);
    if (accept(r)) {
      if (track) {
        remember(
          undo,
          [
            {
              id: s.id,
              before: stamp(old),
              prev: old && !old.deleted ? clone(old.shape) : null,
              next: r.shape
            }
          ],
          records
        );
        redo = [];
      }
      transport()?.push(r);
      draw();
    }
  }
  let applyingHistory = false;
  async function step(a, b, back) {
    if (applyingHistory || !a.length) return;
    const entry = a.at(-1),
      changes = entry.batch;
    if (!changes.every((q) => matches(records.get(q.id), q.expected))) {
      a.pop();
      draw();
      toast('Someone edited this object. Their version is still on the board.');
      return;
    }
    const writes = changes.map((q) => {
      const shape = back ? q.prev : q.next;
      return { id: q.id, actor, clock: nextClock(), deleted: !shape, shape: shape || null };
    });
    if (session) {
      if (writes.some((r) => !session.allows(records.get(r.id), r.shape))) {
        toast('This change needs the teacher.');
        return;
      }
      writes.forEach((r) => session.stamp(r));
    }
    applyingHistory = true;
    try {
      const result = await transport()?.guard(
        writes,
        changes.map((q) => q.expected)
      );
      if (result === 'conflict') {
        if (a.at(-1) === entry) a.pop();
        toast('The board changed. Newer work was kept.');
        return;
      }
      if (result !== 'ok' && result !== 'local') {
        toast(
          result === 'large'
            ? 'This selection is too large to undo together.'
            : 'Waiting for sync. Try again shortly.'
        );
        return;
      }
      for (const r of writes) if (accept(r) && result === 'local') transport().push(r);
      if (a.at(-1) === entry) advance(a, b, entry, writes, back);
      else if (a.includes(entry)) a.splice(a.indexOf(entry), 1);
      resetSelection();
    } finally {
      applyingHistory = false;
      draw();
    }
  }

  return {
    batchOps,
    op,
    undo: () => step(undo, redo, true),
    redo: () => step(redo, undo, false),
    get busy() {
      return applyingHistory;
    },
    get canUndo() {
      return undo.length > 0;
    },
    get canRedo() {
      return redo.length > 0;
    },
    rememberErase(changes) {
      remember(undo, changes, records);
      redo = [];
    }
  };
}
