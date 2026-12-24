import test from 'node:test';
import assert from 'node:assert/strict';
import { tabDestination } from '../../client/ui/tabs.js';

test('tool tabs wrap horizontally and leave vertical arrows to the results', () => {
  assert.equal(tabDestination('ArrowLeft', 0, 3), 2);
  assert.equal(tabDestination('ArrowRight', 2, 3), 0);
  assert.equal(tabDestination('ArrowDown', 1, 3), 1);
});
test('settings rail uses vertical arrows, Home and End', () => {
  assert.equal(tabDestination('ArrowDown', 3, 4, true), 0);
  assert.equal(tabDestination('ArrowUp', 0, 4, true), 3);
  assert.equal(tabDestination('ArrowRight', 1, 4, true), 1);
  assert.equal(tabDestination('Home', 2, 4, true), 0);
  assert.equal(tabDestination('End', 2, 4, true), 3);
});
