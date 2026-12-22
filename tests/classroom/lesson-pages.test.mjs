import assert from 'node:assert/strict';
import test from 'node:test';
import {
  lessonPages,
  moveLessonPage,
  nextPageOrder,
  pageTitle
} from '../../client/classroom/lesson-pages.js';
import { copyShapes } from '../../client/storage/backup.js';

const page = (id, order, extra = {}) => ({
  id,
  type: 'frame',
  label: id,
  x: 8,
  y: 16,
  w: 520,
  h: 360,
  order,
  ...extra
});
const names = (pages) => pages.map((p) => p.label);
const apply = (pages, edits) => lessonPages(pages.map((p) => edits.find((e) => e.id === p.id) ?? p));

test('existing frames retain navigation order and new pages append', () => {
  const pages = lessonPages([
    page('second', -2),
    page('first', -1),
    { ...page('diagram', -3), math: { kind: 'plot' } },
    { id: 'pen', type: 'pen' }
  ]);
  assert.deepEqual(names(pages), ['first', 'second']);
  assert.equal(nextPageOrder(pages), 3);
  assert.equal(pageTitle({ label: '  ' }), 'Untitled page');
});

test('moving a page changes one rank without altering canvas stacking or geometry', () => {
  const pages = lessonPages([page('first', -1), page('second', -2), page('third', -3)]);
  const edits = moveLessonPage(pages, 'third', -1);
  assert.equal(edits.length, 1);
  const { pageOrder, ...rest } = edits[0];
  assert.ok(Number.isFinite(pageOrder));
  assert.deepEqual(rest, pages[2]);
  assert.deepEqual(names(apply(pages, edits)), ['first', 'third', 'second']);
  assert.deepEqual(moveLessonPage(pages, 'first', -1), []);
  assert.deepEqual(moveLessonPage([page('a', -1, { locked: true }), page('b', -2)], 'a', 1), []);
});

test('a move normalizes tied ranks when the neighboring ranks leave no gap', () => {
  const pages = lessonPages([page('z', -1), page('y', -1), page('a', -1)]);
  const edits = moveLessonPage(pages, 'a', -1);
  assert.deepEqual(names(apply(pages, edits)), ['z', 'a', 'y']);
});

test('restoring named pages preserves their custom order and appends them', () => {
  const first = page('first', -1, { pageOrder: 3 });
  const second = page('second', -2, { pageOrder: 2, locked: true });
  let id = 0;
  const restored = lessonPages(copyShapes([first, second], () => 'copy-' + ++id, true, 12));
  assert.deepEqual(names(restored), ['second', 'first']);
  assert.deepEqual(
    restored.map((p) => p.pageOrder),
    [12, 13]
  );
  assert.equal(restored[0].locked, true);
  assert.equal(restored[0].x, 8);
});
