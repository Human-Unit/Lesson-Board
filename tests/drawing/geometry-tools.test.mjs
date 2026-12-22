import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fractionGrid,
  fractionForm,
  angleLayout,
  angleFromPoint,
  angleFromDrag,
  compareBoardShapes
} from '../../client/tools/geometry-tools.js';
import { renderMath } from '../../client/tools/math-tools.js';
test('equal area forms', () => {
  for (let d = 1; d <= 24; d++) {
    let g = fractionGrid(d);
    assert.equal(g.rows * g.cols, d);
  }
  assert.equal(fractionForm({ kind: 'pie' }), 'circle');
});
test('angle vertex and degrees', () => {
  assert.equal(angleFromPoint(1, -1, 0, 0), 45);
  assert.equal(angleFromPoint(-1, 0, 0, 0), 180);
  let d = angleFromDrag({ x: 10, y: 20 }, { x: 10, y: -100 }),
    l = angleLayout(d.w, d.h, d.angle);
  assert.ok(Math.abs(d.x + l.cx - 10) < 1e-8);
  assert.ok(Math.abs(d.y + l.cy - 20) < 1e-8);
  assert.equal(d.angle, 90);
});
test('frame layering', () =>
  assert.ok(
    compareBoardShapes({ type: 'frame', order: 100, id: 'a' }, { type: 'pen', order: 1, id: 'b' }) < 0
  ));
test('fraction SVG forms', () => {
  const node = (tag, attrs = {}, value) => ({
    tag,
    attrs,
    value,
    children: [],
    append(...v) {
      this.children.push(...v);
    }
  });
  for (const form of ['horizontal', 'vertical', 'square', 'circle'])
    for (const den of [1, 7, 24]) {
      let g = node('g');
      assert.ok(
        renderMath(
          g,
          { id: 't', w: 320, h: 220, color: '#303047', math: { kind: 'fraction', n: 1, den, form } },
          node
        )
      );
      assert.ok(!JSON.stringify(g).includes('NaN'));
    }
});
