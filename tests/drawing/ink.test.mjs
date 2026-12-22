import test from 'node:test';
import assert from 'node:assert/strict';
import { inkForPaper, sourceInk, setInk } from '../../client/rendering/ink.js';

test('neutral ink follows the paper color, including the default pen', () => {
  for (const color of ['#303047', '#000000', '#101010', '#333333', '#20232A']) {
    assert.equal(inkForPaper(color, true), '#ffffff');
    assert.equal(inkForPaper(color, false), color);
  }
});

test('colored ink and explicit white survive either theme', () => {
  for (const color of ['#e64b60', '#2563eb', '#119670', '#442211', '#000033', '#ffffff', '#909090']) {
    for (const dark of [true, false]) assert.equal(inkForPaper(color, dark), color);
  }
});

test('the picker can display white while new strokes and presets retain the original ink', (t) => {
  let dark = true;
  globalThis.document = { body: { classList: { contains: (key) => key === 'dark' && dark } } };
  t.after(() => delete globalThis.document);
  const picker = {};
  setInk(picker, '#303047');
  assert.equal(picker.value, '#ffffff');
  assert.equal(sourceInk(picker), '#303047');
  dark = false;
  setInk(picker, sourceInk(picker));
  assert.equal(picker.value, '#303047');
  dark = true;
  setInk(picker, '#000000');
  picker.value = '#2563eb';
  setInk(picker, sourceInk(picker));
  assert.equal(sourceInk(picker), '#2563eb');
  setInk(picker, '#ffffff');
  assert.equal(sourceInk(picker), '#ffffff');
});
