import assert from 'node:assert/strict';
import test from 'node:test';
import { fitBounds, placeFree, shadeAt, splitInk, alignment } from '../../client/core/workspace.js';
import { plotLines, normalizeMath } from '../../client/tools/math-tools.js';
import { searchTools } from '../../client/tools/tool-catalog.js';
import { matches, remember, advance, stamp } from '../../client/core/history.js';

test('new fractions stack vertically, frames side by side', () => {
  const s = { x: 0, y: 0, w: 320, h: 105 };
  const next = placeFree(s, [s]);
  assert.ok(next.y > s.h);
  assert.ok(placeFree(s, [s], true).x > s.w);
  assert.ok(placeFree(s, [s, next]).y !== next.y);
});
test('a student phone fits the entire frame and title, clear of the rail', () => {
  const s = { x: 380, y: 220, w: 520, h: 360 };
  const { scale, ox, oy } = fitBounds(s, { x: 70, y: 135, w: 308, h: 574 });
  assert.ok(ox + s.x * scale > 70 && ox + (s.x + s.w) * scale < 378);
  assert.ok(oy + (s.y - 28) * scale > 135 && oy + (s.y + s.h) * scale < 709);
});
test('a partial erasure makes two independent pieces with interpolated pressure', () => {
  const s = {
    type: 'pen',
    x: 0,
    y: 0,
    w: 100,
    h: 1,
    width: 2,
    points: [
      [0, 0],
      [100, 0]
    ],
    pressures: [0.1, 0.9]
  };
  const trail = [{ x: 50, y: 0 }];
  const parts = splitInk(s, trail, 4);
  assert.equal(parts.length, 2);
  assert.ok(Math.abs(parts[0].w - 45) < 1e-8 && Math.abs(parts[1].x - 55) < 1e-8);
  assert.ok(parts[0].pressures[1] < 0.5);
  assert.equal(splitInk({ ...s, locked: true }, trail, 4), null);
  assert.equal(splitInk({ ...s, type: 'image' }, trail, 4), null);
  assert.equal(splitInk({ ...s, rot: 90 }, [{ x: 50.5, y: 0 }], 4).length, 2);
});
test('fraction taps shade to a part and remove a tapped boundary', () => {
  const s = { x: 0, y: 0, w: 310, h: 100, math: { n: 3, den: 4, form: 'horizontal' } };
  assert.equal(shadeAt(s, { x: 100, y: 30 }), 2);
  assert.equal(shadeAt(s, { x: 160, y: 30 }), 2);
  assert.equal(shadeAt(s, { x: 290, y: 30 }), 4);
  assert.equal(shadeAt(s, { x: 20, y: 95 }), null);
});
test('guides snap only nearby axes', () => {
  const s = { x: 3, y: 60, w: 100, h: 20 };
  assert.deepEqual(alignment(s, [{ ...s, x: 0, y: 0 }], 5), [{ axis: 'x', guide: 0 }]);
  assert.equal(s.x, 0);
});
test('no silent plot truncation and visibility is shared', () => {
  assert.throws(() => plotLines('x\nx\nx\nx\nx\nx'), /5 functions/);
  assert.throws(() => plotLines('x\nfoo'), /Function 2/);
  assert.deepEqual(normalizeMath({ kind: 'plot', expressions: ['x', 'x+1'], hidden: [1] }).hidden, [1]);
  assert.equal(normalizeMath({ kind: 'plot', expressions: Array(6).fill('x') }), null);
});
test('Russian teaching aliases and arc limits', () => {
  assert.equal(searchTools('ластик')[0].id, 'eraser');
  assert.equal(searchTools('дроби')[0].id, 'math:fraction');
  const arc = normalizeMath({ kind: 'compass', radius: 100, sweep: 725 });
  assert.equal(arc.sweep, 360);
  assert.equal(arc.radius, 100);
});
test('history follows consecutive local actions but stops at another actor', () => {
  const undo = [],
    redo = [],
    records = new Map();
  function write(n, actor = 'a') {
    const before = stamp(records.get('x'));
    records.set('x', { actor, clock: n });
    if (actor === 'a') remember(undo, [{ id: 'x', before }], records);
  }
  write(1);
  write(2, 'b');
  write(3);
  write(4);
  function step(n, back) {
    const [a, b] = back ? [undo, redo] : [redo, undo],
      e = a.at(-1);
    assert.ok(matches(records.get('x'), e.batch[0].expected));
    records.set('x', { actor: 'a', clock: n });
    advance(a, b, e, [records.get('x')], back);
  }
  step(5, true);
  step(6, true);
  assert.ok(!matches(records.get('x'), undo.at(-1).batch[0].expected));
  step(7, false);
  step(8, false);
});
