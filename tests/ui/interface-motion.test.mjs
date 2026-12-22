import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraMotion } from '../../client/ui/interface-motion.js';

function harness(t, reduced = false) {
  let time = 0,
    sequence = 0,
    position = { scale: 1, ox: 0, oy: 0 };
  const frames = new Map(),
    updates = [];
  t.mock.method(performance, 'now', () => time);
  const original = Object.fromEntries(
    ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame'].map((k) => [
      k,
      Object.getOwnPropertyDescriptor(globalThis, k)
    ])
  );
  t.after(() => {
    for (const [name, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  globalThis.window = { matchMedia: () => ({ matches: reduced }) };
  globalThis.document = { body: { classList: { contains: () => false } } };
  globalThis.requestAnimationFrame = (fn) => {
    frames.set(++sequence, fn);
    return sequence;
  };
  globalThis.cancelAnimationFrame = (id) => frames.delete(id);
  const motion = cameraMotion(
    () => position,
    (next, final) => {
      position = next;
      updates.push({ next, final });
    }
  );
  function tick(ms) {
    time += ms;
    const current = [...frames.values()];
    frames.clear();
    current.forEach((fn) => fn(time));
  }
  return { motion, tick, updates };
}

test('camera moves through intermediate positions and lands at the exact destination', (t) => {
  const { motion, tick, updates } = harness(t);
  const target = { scale: 2, ox: -200, oy: -100 };
  motion.travel(target, 200);
  tick(90);
  assert.ok(updates[0].next.scale > 1 && updates[0].next.scale < 2);
  assert.equal(updates[0].final, false);
  assert.deepEqual(motion.target(), target);
  tick(150);
  assert.deepEqual(updates.at(-1), { next: target, final: true });
});

test('interaction stops camera movement at the current position', (t) => {
  const { motion, tick, updates } = harness(t);
  motion.travel({ scale: 2, ox: -100, oy: -100 });
  tick(80);
  assert.equal(motion.cancel(), true);
  const current = updates[0].next;
  tick(200);
  assert.equal(updates.length, 1);
  assert.deepEqual(motion.target(), current);
});

test('reduced motion applies the final viewport immediately', (t) => {
  const { motion, tick, updates } = harness(t, true);
  const target = { scale: 1.25, ox: -50, oy: -25 };
  motion.travel(target);
  assert.deepEqual(updates, [{ next: target, final: true }]);
  tick(300);
  assert.equal(updates.length, 1);
});
