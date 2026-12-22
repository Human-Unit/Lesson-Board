import assert from 'node:assert/strict';
import { toolContext, appearanceDefaults } from '../../client/ui/design-model.js';
for (const k of ['pen', 'line', 'arrow', 'shapes'])
  assert.deepEqual(toolContext(k), { visible: true, ink: true, width: true });
for (const k of ['text', 'latex'])
  assert.deepEqual(toolContext(k), { visible: true, ink: true, width: false });
assert.deepEqual(toolContext('eraser'), { visible: true, ink: false, width: true });
for (const k of ['select', 'pan', 'image', 'sticky', 'unknown'])
  assert.deepEqual(toolContext(k), { visible: false, ink: false, width: false });
assert.equal(appearanceDefaults().chrome, 'light');
assert.equal(appearanceDefaults({ chrome: 'dark', accent: '#7955e8' }).accent, '#7955e8');
assert.equal(appearanceDefaults({ chrome: 'dark' }).chrome, 'dark');
console.log('Precision Glass context and defaults tests passed');
