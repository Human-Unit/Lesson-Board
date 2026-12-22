import assert from 'node:assert/strict';
import { normalizeControls, canPan, wheelAction, panDelta } from '../../client/ui/camera-controls.js';
const p = normalizeControls();
assert.deepEqual(p, { panButton: 'both', wheelMode: 'pan', wheelSpeed: 1, invertWheel: false });
assert.deepEqual(normalizeControls(null), p);
assert.deepEqual(
  normalizeControls({ panButton: 'foo', wheelMode: 'x', wheelSpeed: 100, invertWheel: 'true' }),
  p
);
for (const mode of ['both', 'middle', 'right'])
  for (const b of [0, 1, 2])
    assert.equal(
      canPan(b, { panButton: mode }),
      b !== 0 && (mode === 'both' || (mode === 'middle' && b === 1) || (mode === 'right' && b === 2))
    );
assert.deepEqual(wheelAction({ deltaY: 20, deltaX: 5 }, p), { deltaX: 5, deltaY: 20, ctrlKey: false });
assert.deepEqual(wheelAction({ deltaY: 20, ctrlKey: true }, p), { deltaX: 0, deltaY: 20, ctrlKey: true });
assert.deepEqual(wheelAction({ deltaY: -20, metaKey: true }, p), { deltaX: 0, deltaY: -20, ctrlKey: true });
assert.deepEqual(wheelAction({ deltaY: 20 }, { ...p, wheelMode: 'zoom' }), {
  deltaX: 0,
  deltaY: 20,
  ctrlKey: true
});
assert.deepEqual(wheelAction({ deltaY: 20, shiftKey: true }, { ...p, wheelMode: 'zoom' }), {
  deltaX: 20,
  deltaY: 0,
  ctrlKey: false
});
assert.deepEqual(wheelAction({ deltaY: 20 }, { ...p, invertWheel: true }), {
  deltaX: 0,
  deltaY: -20,
  ctrlKey: false
});
assert.deepEqual(wheelAction({ deltaY: 20, deltaX: 0 }, { ...p, wheelSpeed: 2 }), {
  deltaX: 0,
  deltaY: 40,
  ctrlKey: false
});
assert.deepEqual(wheelAction({ deltaY: 2, deltaMode: 1 }, p), { deltaX: 0, deltaY: 32, ctrlKey: false });
assert.deepEqual(wheelAction({ deltaY: 2000, ctrlKey: true }, p), { deltaX: 0, deltaY: 180, ctrlKey: true });
assert.deepEqual(panDelta({ x: 30, y: 20 }, { x: 55, y: 15 }), { deltaX: -25, deltaY: 5 });
console.log('22 controls assertions passed');
