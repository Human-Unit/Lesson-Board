import test from 'node:test';
import assert from 'node:assert/strict';
import { studentCanDraw, studentCanEdit, validMode } from '../../shared/lesson-policy.js';

test('only editable lesson modes allow student drawing', () => {
  for (const mode of ['together', 'practice', 'homework']) {
    assert.ok(validMode(mode));
    assert.ok(studentCanDraw(mode));
  }
  for (const mode of ['explain', 'review', 'ended']) {
    assert.ok(validMode(mode));
    assert.equal(studentCanDraw(mode), false);
  }
  for (const mode of ['unknown', 'constructor', null, ['practice']]) {
    assert.equal(validMode(mode), false);
    assert.equal(studentCanDraw(mode), false);
  }
});

test('student edits respect stored ownership, locked shapes and lesson frames', () => {
  const pen = { type: 'pen' };
  const own = { studentWork: true };
  assert.ok(studentCanEdit(undefined, pen));
  assert.ok(studentCanEdit(own, null));
  assert.equal(studentCanEdit({ studentWork: false }, null), false);
  assert.equal(studentCanEdit({}, pen), false);
  assert.equal(studentCanEdit(own, { ...pen, locked: true }), false);
  assert.equal(studentCanEdit(own, { type: 'frame' }), false);
});
