import test from 'node:test';
import assert from 'node:assert/strict';
import { pinchCamera, touchState } from '../../client/ui/touch-controls.js';
test('pinch keeps anchor and translates midpoint', () => {
  assert.deepEqual(
    pinchCamera({ scale: 1, ox: 0, oy: 0 }, { x: 100, y: 100, d: 100 }, { x: 130, y: 120, d: 200 }),
    { scale: 2, ox: -70, oy: -80 }
  );
  assert.equal(
    pinchCamera({ scale: 1, ox: 0, oy: 0 }, { x: 0, y: 0, d: 100 }, { x: 0, y: 0, d: 10000 }).scale,
    5
  );
});
test('no resumed drawing after pinch until all fingers lift', () => {
  let t = touchState();
  assert.equal(t.down(1, { x: 0, y: 0 }), false);
  assert.equal(t.down(2, { x: 100, y: 0 }), true);
  assert.equal(t.sample().d, 100);
  assert.equal(t.up(2), true);
  assert.equal(t.blocked(), true);
  assert.equal(t.up(1), true);
  assert.equal(t.blocked(), false);
  assert.equal(t.down(3, { x: 0, y: 0 }), false);
});
