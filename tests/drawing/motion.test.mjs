import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMotion, previewShape } from '../../client/collaboration/motion.js';

test('motion sends immediately and trails rapid updates with the newest position', () => {
  let now = 0,
    task = null;
  const events = [];
  const m = createMotion(
    (p) => events.push(p),
    () => now,
    (fn, delay) => {
      task = { fn, at: now + delay };
      return 1;
    },
    () => (task = null)
  );
  m.push(1);
  for (now = 1; now < 24; now++) m.push(now);
  assert.deepEqual(events, [1]);
  assert.equal(task.at, 24);
  task.fn();
  assert.deepEqual(events, [1, 23]);
  m.push({ shape: { id: 'a' } });
  assert.equal(m.clear('b'), false);
  assert.equal(m.clear('a'), true);
  assert.equal(task, null);
});
test('ink previews preserve endpoints, bends and reversals without changing the saved pen', () => {
  const points = Array.from({ length: 10000 }, (_, i) => [i, i % 2]);
  const pen = { points, pressures: points.map(() => 0.7), id: 'a' };
  const short = previewShape(pen);
  assert.ok(short.points.length <= 144);
  assert.deepEqual(short.points[0], points[0]);
  assert.deepEqual(short.points.at(-1), points.at(-1));
  assert.equal(short.pressures, undefined);
  assert.equal(pen.pressures.length, 10000);
  assert.deepEqual(
    previewShape({
      points: [
        [0, 0],
        [1, 0],
        [2, 0],
        [1, 0],
        [1, 2]
      ]
    }).points,
    [
      [0, 0],
      [2, 0],
      [1, 0],
      [1, 2]
    ]
  );
});

test('a stroke commit replaces the preview, while a later cursor can still be sent', () => {
  const sent = [];
  let now = 2,
    flush;
  const m = createMotion(
    (p) => sent.push(p.kind),
    () => now,
    (fn) => {
      flush = fn;
      return 1;
    },
    () => (flush = null)
  );
  m.push({ kind: 'preview', shape: { id: 'A' } });
  now++;
  m.push({ kind: 'preview', shape: { id: 'A' } });
  m.clear('A');
  assert.equal(flush, null);
  m.push({ kind: 'presence' });
  now += 24;
  flush();
  assert.deepEqual(sent, ['preview', 'presence']);
});
