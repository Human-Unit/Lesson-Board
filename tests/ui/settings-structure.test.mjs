import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normalizeControls,
  canPan,
  wheelAction,
  createCameraBatch
} from '../../client/ui/camera-controls.js';
const p = normalizeControls();
assert.equal(p.panButton, 'both');
assert(canPan(1, p));
assert(canPan(2, p));
assert(!canPan(0, p));
assert(canPan(2, { panButton: 'right' }));
assert(!canPan(1, { panButton: 'right' }));
assert(wheelAction({ deltaY: 25, ctrlKey: true }, p).ctrlKey);
let q = [],
  out = [];
let batch = createCameraBatch(
  (cb) => {
    q.push(cb);
    return q.length;
  },
  () => {},
  (data) => out.push(data)
);
for (let i = 0; i < 100; i++)
  batch.push({ deltaX: 1, deltaY: 2, ctrlKey: false }, { clientX: i, clientY: 0 });
assert.equal(q.length, 1);
q[0]();
assert.equal(out.length, 1);
assert.equal(out[0].deltaX, 100);
assert.equal(out[0].deltaY, 200);
const source = ['controls', 'settings-sections']
  .map((name) => readFileSync(new URL('../../client/ui/' + name + '.js', import.meta.url), 'utf8'))
  .join('\n');
for (const token of [
  "make('details','settings-shortcuts')",
  'dialog.showModal()',
  'controlsSection(prefs,save,',
  'collaborationSection(sharing,closeSettings)',
  "else if(t==='board')activeTab='advanced'"
])
  assert(source.replace(/\s/g, '').includes(token.replace(/\s/g, '')), token);
console.log('Control regression and settings structure checks passed');
