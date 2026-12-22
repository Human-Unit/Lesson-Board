import { node } from './svg-renderer.js';
export function createCursorLayer(cursors) {
  const cursorNodes = new Map();
  return function paintCursors(remote, { scale, ox, oy }) {
    for (const [id, el] of cursorNodes)
      if (!remote.has(id)) {
        el.remove();
        cursorNodes.delete(id);
      }
    for (const p of remote.values()) {
      let g = cursorNodes.get(p.id);
      if (!g || g.dataset.name !== p.name || g.dataset.ink !== p.color) {
        g?.remove();
        g = node('g', { 'data-name': p.name, 'data-ink': p.color });
        g.append(
          node('path', {
            d: 'M0 0L0 19L5 14L10 22L14 20L9 12L17 12Z',
            fill: p.color,
            stroke: 'white',
            'stroke-width': 1.5
          }),
          node('rect', {
            x: 12,
            y: 20,
            width: Math.max(50, p.name.length * 7 + 12),
            height: 21,
            rx: 6,
            fill: p.color
          }),
          node('text', { x: 18, y: 34, fill: 'white', 'font-size': 12 }, p.name)
        );
        cursorNodes.set(p.id, g);
        cursors.append(g);
      }
      const pos = 'translate(' + (p.x * scale + ox) + ' ' + (p.y * scale + oy) + ')';
      if (g.getAttribute('transform') !== pos) g.setAttribute('transform', pos);
    }
  };
}
