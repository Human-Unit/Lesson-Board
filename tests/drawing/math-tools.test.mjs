import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileExpression,
  normalizeMath,
  angleAt,
  plotPath,
  timerText,
  recognizeStroke
} from '../../client/tools/math-tools.js';
test('expressions', () => {
  for (const [e, x, y] of [
    ['x^2', 3, 9],
    ['2x+1', 4, 9],
    ['-2^2', 0, -4],
    ['2^3^2', 0, 512],
    ['2(x+1)', 4, 10],
    ['sin(pi/2)', 0, 1],
    ['sqrt(9)+abs(-2)', 0, 5],
    ['2^-2', 0, 0.25],
    ['ln(e)', 0, 1]
  ])
    assert.ok(Math.abs(compileExpression(e)(x) - y) < 1e-8);
  for (const e of ['alert(1)', 'x;1', 'x.constructor', 'sin x', '1+', '((x)'])
    assert.throws(() => compileExpression(e));
});
test('diagrams', () => {
  assert.equal(normalizeMath({ kind: 'plot', expressions: ['x'], xmin: 5, xmax: -5 }), null);
  assert.equal(normalizeMath({ kind: 'fraction', n: 99, den: 4 }).n, 4);
  assert.equal(angleAt([0, 1], [0, 0], [1, 0]), 90);
  assert.equal(timerText(61000, 0), '01:01');
  assert.ok(
    plotPath((x) => 1 / x, { xmin: -2, xmax: 2, ymin: -3, ymax: 3, w: 300, h: 200 }).split(' M').length >= 3
  );
  assert.equal(recognizeStroke(Array.from({ length: 12 }, (_, i) => [i * 6, i * 3])).type, 'line');
  assert.equal(
    recognizeStroke(
      Array.from({ length: 81 }, (_, i) => [
        50 * Math.cos((i * 2 * Math.PI) / 80),
        50 * Math.sin((i * 2 * Math.PI) / 80)
      ])
    ).type,
    'circle'
  );
});
