import assert from 'node:assert/strict';
import { createCameraBatch } from '../../client/ui/camera-controls.js';
let queue = new Map(),
  id = 0,
  out = [];
const request = (cb) => {
    queue.set(++id, cb);
    return id;
  },
  cancel = (id) => queue.delete(id),
  tick = () => {
    const callbacks = [...queue.values()];
    queue.clear();
    callbacks.forEach((cb) => cb());
  };
const batch = createCameraBatch(request, cancel, (data, point) => out.push({ data, point }));
for (let i = 0; i < 100; i++)
  batch.push({ deltaX: 1, deltaY: 2, ctrlKey: false }, { clientX: i, clientY: 0 });
assert.equal(queue.size, 1);
assert.equal(out.length, 0);
tick();
assert.equal(out.length, 1);
assert.deepEqual(out[0].data, { deltaX: 100, deltaY: 200, ctrlKey: false });
assert.deepEqual(out[0].point, { clientX: 99, clientY: 0 });
out = [];
batch.push({ deltaX: 0, deltaY: -5, ctrlKey: true }, { clientX: 8, clientY: 9 });
batch.push({ deltaX: 0, deltaY: -8, ctrlKey: true }, { clientX: 8, clientY: 9 });
tick();
assert.equal(out.length, 1);
assert.equal(out[0].data.deltaY, -13);
out = [];
batch.push({ deltaX: 0, deltaY: 5, ctrlKey: true }, { clientX: 8, clientY: 9 });
batch.push({ deltaX: 0, deltaY: 5, ctrlKey: true }, { clientX: 10, clientY: 9 });
batch.push({ deltaX: 2, deltaY: 0, ctrlKey: false }, { clientX: 10, clientY: 9 });
batch.flush();
assert.equal(out.length, 3);
assert.equal(queue.size, 0);
tick();
assert.equal(out.length, 3);
console.log('10 camera batching assertions passed');
