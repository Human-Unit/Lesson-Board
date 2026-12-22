import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../client/styles/edge.css', import.meta.url), 'utf8')
  .replaceAll(/\s*\{/g, '{')
  .replaceAll(/data-theme=['"]([\w-]+)['"]/g, 'data-theme=$1');
function luminance(hex) {
  const [r, g, b] = hex
    .match(/[a-f0-9]{2}/gi)
    .map((pair) => parseInt(pair, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function tokens(selector) {
  const start = css.indexOf(selector + '{');
  assert.ok(start >= 0);
  return Object.fromEntries(
    [...css.slice(start, css.indexOf('}', start)).matchAll(/--([a-z-]+):\s*#([a-f0-9]{6})\b/gi)].map(
      ([, k, v]) => [k, v]
    )
  );
}
for (const theme of [':root', ':root[data-theme=dark]']) {
  test(theme + ' text, actions and focus remain visible on reading surfaces', () => {
    const v = tokens(theme);
    for (const bg of ['ui-surface', 'ui-hover', 'ui-selected']) {
      for (const fg of ['ui-ink', 'ui-muted', 'danger'])
        assert.ok(contrast(v[fg], v[bg]) >= 4.5, fg + ' on ' + bg);
      assert.ok(contrast(v['ui-focus'], v[bg]) >= 3);
    }
    assert.ok(contrast(v['ui-action-text'], v['ui-action']) >= 4.5);
  });
}
test('active rings stand out against the dock', () => {
  const v = tokens('.edge-dock');
  for (const name of ['ink-ring', 'math-ring', 'lesson-ring', 'ring'])
    assert.ok(contrast(v[name], v.dock) >= 3);
});
