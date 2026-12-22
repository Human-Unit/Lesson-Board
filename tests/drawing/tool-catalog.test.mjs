import test from 'node:test';
import assert from 'node:assert/strict';
import { groups, searchTools, groupForTool } from '../../client/tools/tool-catalog.js';
test('complete grouped catalog', () => {
  assert.equal(groups.length, 9);
  const ids = groups.flatMap((g) => g.items.map((t) => t.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const [q, id] of [
    ['plot builder', 'math:plot'],
    ['graph', 'math:plot'],
    ['compass', 'math:compass'],
    ['циркуль', 'math:compass'],
    ['fraction circle', 'math:pie'],
    ['object eraser', 'objecteraser'],
    ['timer', 'math:timer'],
    ['latex', 'latex'],
    ['number line', 'math:numberline'],
    ['ruler', 'math:ruler'],
    ['student working', 'student-area'],
    ['shape recognition', 'recognition']
  ])
    assert.ok(searchTools(q).some((t) => t.id === id));
  assert.deepEqual(searchTools('nonexistent xyz'), []);
});
test('active category mapping', () => {
  assert.equal(groupForTool('shapes', 'ellipse').id, 'shape:ellipse');
  assert.equal(groupForTool('highlighter').group, 'draw');
  assert.equal(groupForTool('objecteraser').group, 'erase');
  assert.equal(groupForTool('pan').group, 'select');
});
test('angle and formula tools share the math group and retain search aliases', () => {
  for (const [query, id] of [
    ['geometry angle', 'shape:angle'],
    ['content latex', 'latex']
  ]) {
    const result = searchTools(query).find((t) => t.id === id);
    assert.equal(result.group, 'math');
  }
  assert.deepEqual(groupForTool('shapes', 'angle'), { group: 'math', id: 'shape:angle' });
  assert.deepEqual(groupForTool('latex'), { group: 'math', id: 'latex' });
});
