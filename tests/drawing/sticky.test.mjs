import { noteLines } from '../../client/tools/sticky.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const wrap = (text) => noteLines(text, 5, (t) => Array.from(t).length);
test('blank notes and deliberate line breaks', () => {
  assert.deepEqual(wrap(''), ['']);
  assert.deepEqual(wrap('one\n\ntwo'), ['one', '', 'two']);
});
test('wrap complete words and long strings without splitting Unicode pairs', () => {
  assert.deepEqual(wrap('one two'), ['one', 'two']);
  assert.deepEqual(wrap('1234🙂6'), ['1234🙂', '6']);
});
