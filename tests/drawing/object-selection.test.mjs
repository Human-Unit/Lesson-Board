import test from 'node:test';
import assert from 'node:assert/strict';
import { objectName, selectionFor } from '../../client/core/object-selection.js';
import { rightDrag } from '../../client/ui/camera-controls.js';
import { copyShapes } from '../../client/storage/backup.js';

const shapes = ['line', 'rect', 'circle'].map((type, i) => ({
  type,
  id: String(i),
  x: 0,
  y: 0,
  w: 100,
  h: 100
}));
test('overlapping objects remain independent even with matching bounds', () => {
  for (const s of shapes) assert.deepEqual(selectionFor(shapes, s), [s]);
  assert.deepEqual(shapes.map(objectName), ['Line', 'Rectangle', 'Circle']);
  assert.deepEqual(selectionFor(shapes, null), []);
});
test('explicit grouping keeps the clicked object primary and allows picking just one', () => {
  const [line, rect, circle] = shapes.map((s) => ({ ...s, group: s.type === 'rect' ? null : 'pair' }));
  const group = [line, rect, circle];
  assert.deepEqual(selectionFor(group, line), [circle, line]);
  assert.deepEqual(selectionFor(group, line, true), [line]);
  assert.deepEqual(selectionFor(group, rect), [rect]);
  assert.deepEqual(selectionFor(group, circle), [line, circle]);
});
test('a duplicate does not reselect its source group', () => {
  const original = { ...shapes[0], group: 'pair' };
  let i = 0;
  const [copy] = copyShapes([original], () => String(++i));
  assert.deepEqual(selectionFor([original, copy], copy), [copy]);
});
test('right-click tolerates hand movement and right-drag starts past four screen pixels', () => {
  const start = { x: 100, y: 100 };
  assert.equal(rightDrag(start, { clientX: 100, clientY: 104 }), false);
  assert.equal(rightDrag(start, { clientX: 97, clientY: 97 }), true);
});
