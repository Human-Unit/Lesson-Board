import test from 'node:test';
import assert from 'node:assert/strict';
import { placePopover, previewSurface, sameVersion } from '../../client/ui/composer.js';
test('composer is clamped to screen at edges', () => {
  for (const a of [
    { x: 0, y: 0 },
    { x: 799, y: 599 },
    { x: 400, y: 300 }
  ]) {
    const p = placePopover(a, { width: 340, height: 300 }, { width: 800, height: 600 });
    assert.ok(p.left >= 12 && p.top >= 12 && p.left + 340 <= 788 && p.top + 300 <= 588);
  }
});
test('preview surface contrasts with ink', () => {
  assert.equal(previewSurface('#000000'), '#f6f7f8');
  assert.equal(previewSurface('#ffffff'), '#252930');
});
test('draft version conflict and tombstone', () => {
  const a = { actor: 'a', clock: 3 };
  assert.ok(sameVersion(a, { actor: 'a', clock: 3 }));
  assert.ok(!sameVersion(a, { actor: 'a', clock: 4 }));
  assert.ok(!sameVersion(a, { actor: 'a', clock: 3, deleted: true }));
  assert.ok(!sameVersion(a, null));
});
