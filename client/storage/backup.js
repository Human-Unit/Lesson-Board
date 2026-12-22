import { lessonPages } from '../classroom/lesson-pages.js';

export function readBackup(data, valid) {
  const rows = data?.kind === 'lesson-board-snapshot' && data.version === 1 ? data.records : data;
  if (!Array.isArray(rows)) throw Error('Invalid backup format');
  const items = [];
  let skipped = 0;
  for (const row of rows) {
    if (row?.deleted === true) continue;
    const s = row?.shape;
    if (
      !s ||
      !valid(s) ||
      !s.id ||
      (s.src && !/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,/.test(s.src)) ||
      (s.math && JSON.stringify(s.math).length >= 12000) ||
      JSON.stringify(s).length > 4399000
    ) {
      skipped++;
      continue;
    }
    items.push(s);
  }
  return { items, skipped };
}

export function copyShapes(items, uuid, restore = false, pageStart = 0) {
  const ranks = new Map(lessonPages(items).map((page, index) => [page.id, pageStart + index]));
  const groups = new Map(),
    offset = restore ? 0 : 24,
    start = Date.now();
  return [...items]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((s, i) => {
      const copy = {
        ...structuredClone(s),
        id: uuid(),
        x: s.x + offset,
        y: s.y + offset,
        order: start + i,
        locked: restore && !!s.locked
      };
      if (ranks.has(s.id)) copy.pageOrder = ranks.get(s.id);
      if (s.group) {
        if (!groups.has(s.group)) groups.set(s.group, uuid());
        copy.group = groups.get(s.group);
      }
      return copy;
    });
}
