// Render freehand strokes as quadratic Bezier paths, without modifying the model.
export function smoothPath(points) {
  const p = [];
  for (const q of points) {
    if (!Array.isArray(q) || q.length !== 2 || !q.every(Number.isFinite)) continue;
    const prev = p[p.length - 1];
    if (!prev || q[0] !== prev[0] || q[1] !== prev[1]) p.push(q);
  }
  if (!p.length) return '';
  const fmt = (n) => String(Math.round(n * 1000) / 1000);
  const xy = (q) => fmt(q[0]) + ' ' + fmt(q[1]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = 'M ' + xy(p[0]);
  if (p.length === 1) return d + ' L ' + xy(p[0]);
  if (p.length === 2) return d + ' L ' + xy(p[1]);
  // Midpoint interpolation rounds the joins, stays inside the local
  // control-point hull, and preserves the original first and last points.
  for (let i = 1; i < p.length - 1; i++) d += ' Q ' + xy(p[i]) + ' ' + xy(mid(p[i], p[i + 1]));
  d += ' Q ' + xy(p[p.length - 1]) + ' ' + xy(p[p.length - 1]);
  return d;
}
export function parsePoints(value) {
  const values = String(value || '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const result = [];
  if (!value || values.length % 2 !== 0 || values.length > 40000) return result;
  for (let i = 0; i < values.length; i += 2) {
    if (!Number.isFinite(values[i]) || !Number.isFinite(values[i + 1])) return [];
    result.push([values[i], values[i + 1]]);
  }
  return result;
}
export function installStrokeSmoothing() {
  const ns = 'http://www.w3.org/2000/svg';
  const replace = (poly) => {
    if (!poly.isConnected || poly.localName !== 'polyline') return;
    const pts = parsePoints(poly.getAttribute('points'));
    if (!pts.length) return;
    const path = document.createElementNS(ns, 'path');
    for (const a of poly.attributes)
      if (a.name !== 'points') path.setAttributeNS(a.namespaceURI, a.name, a.value);
    path.setAttribute('d', smoothPath(pts));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    poly.replaceWith(path);
  };
  const scan = (n) => {
    if (n.nodeType !== 1) return;
    if (n.localName === 'polyline') replace(n);
    else for (const poly of n.querySelectorAll('polyline')) replace(poly);
  };
  for (const id of ['world', 'live']) {
    const layer = document.getElementById(id);
    if (!layer) continue;
    new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'attributes') replace(change.target);
        else for (const n of change.addedNodes) scan(n);
      }
    }).observe(layer, { subtree: true, childList: true, attributes: true, attributeFilter: ['points'] });
    scan(layer);
  }
}
