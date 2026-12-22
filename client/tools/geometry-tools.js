const limit = (v, a, b) => Math.max(a, Math.min(b, v));
export const fractionForms = ['horizontal', 'vertical', 'square', 'circle'];
export function fractionForm(m) {
  return fractionForms.includes(m?.form) ? m.form : m?.kind === 'pie' ? 'circle' : 'horizontal';
}
export function fractionGrid(d) {
  d = limit(Math.round(Number(d) || 1), 1, 24);
  let rows = Math.floor(Math.sqrt(d));
  while (d % rows) rows--;
  return { rows, cols: d / rows };
}
export function angleDegrees(v) {
  return limit(Number.isFinite(Number(v)) ? Math.round(Number(v) * 10) / 10 : 60, 0, 180);
}
export function angleLayout(w, h, value) {
  let a = angleDegrees(value),
    rad = (a * Math.PI) / 180,
    r = Math.max(0.5, Math.min(w * 0.45, h * 0.78)),
    cx = w / 2,
    cy = h * 0.88;
  return { a, rad, r, cx, cy, base: [cx + r, cy], ray: [cx + r * Math.cos(rad), cy - r * Math.sin(rad)] };
}
export function angleFromPoint(x, y, cx, cy, snap = false) {
  let a = limit((Math.atan2(cy - y, x - cx) * 180) / Math.PI, 0, 180);
  return angleDegrees(snap ? Math.round(a / 15) * 15 : a);
}
export function localPoint(s, p) {
  let a = ((s.rot || 0) * Math.PI) / 180,
    dx = p.x - s.x - s.w / 2,
    dy = p.y - s.y - s.h / 2;
  return {
    x: dx * Math.cos(a) + dy * Math.sin(a) + s.w / 2,
    y: -dx * Math.sin(a) + dy * Math.cos(a) + s.h / 2
  };
}
export function angleFromDrag(o, p, snap = false) {
  let r = Math.max(24, Math.hypot(p.x - o.x, p.y - o.y)),
    w = r / 0.45,
    h = r / 0.78;
  return { x: o.x - w / 2, y: o.y - h * 0.88, w, h, angle: angleFromPoint(p.x, p.y, o.x, o.y, snap) };
}
export function compareBoardShapes(a, b) {
  const layer = (s) => (s.type === 'frame' && !s.math ? 0 : 1);
  return layer(a) - layer(b) || (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id);
}
