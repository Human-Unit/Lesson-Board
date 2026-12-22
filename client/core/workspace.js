import { localPoint } from '../tools/geometry-tools.js';

export function fitBounds(s, area) {
  const scale = Math.max(0.15, Math.min(3, area.w / (s.w + 32), area.h / (s.h + 68)));
  return {
    scale,
    ox: area.x + area.w / 2 - (s.x + s.w / 2) * scale,
    oy: area.y + area.h / 2 - (s.y + s.h / 2 - 14) * scale
  };
}

export function placeFree(rect, objects, sideways = false) {
  const intersects = (p) =>
    objects.some(
      (s) => p.x < s.x + s.w + 18 && p.x + p.w + 18 > s.x && p.y < s.y + s.h + 24 && p.y + p.h + 24 > s.y
    );
  if (!intersects(rect)) return rect;
  const x = rect.w + 36,
    y = rect.h + 48;
  for (let i = 1; i <= 16; i++) {
    for (const [a, b] of [
      [0, i],
      [i, 0],
      [0, -i],
      [-i, 0],
      [i, i],
      [-i, i]
    ]) {
      const p = { ...rect, x: rect.x + (sideways ? b : a) * x, y: rect.y + (sideways ? a : b) * y };
      if (!intersects(p)) return p;
    }
  }
  return { ...rect, x: objects.reduce((r, s) => Math.max(r, s.x + s.w + 36), rect.x) };
}

// Subtract the eraser's sampled discs from each line segment. The remaining
// intervals become editable pen strokes, with pressure interpolated at cuts.
export function splitInk(s, trail, radius) {
  if (s.locked || s.type !== 'pen' || !s.points?.length) return null;
  const r = radius + (s.width || 3) * (s.highlighter ? 1.5 : 0.5);
  const hits = trail
    .map((p) => localPoint(s, p))
    .filter((p) => p.x >= -r && p.y >= -r && p.x <= s.w + r && p.y <= s.h + r);
  if (!hits.length) return null;
  let part = [],
    parts = [],
    changed = false;
  const finish = () => {
    if (part.length >= 2) parts.push(part);
    part = [];
  };
  for (let i = 1; i < s.points.length; i++) {
    const [x, y] = s.points[i - 1],
      dx = s.points[i][0] - x,
      dy = s.points[i][1] - y;
    const len = dx * dx + dy * dy;
    if (!len) continue;
    let spans = [[0, 1]];
    for (const p of hits) {
      if (
        p.x < Math.min(x, x + dx) - r ||
        p.x > Math.max(x, x + dx) + r ||
        p.y < Math.min(y, y + dy) - r ||
        p.y > Math.max(y, y + dy) + r
      )
        continue;
      const u = p.x - x,
        v = p.y - y,
        t = (u * dx + v * dy) / len;
      const h2 = (r * r - (u * dy - v * dx) ** 2 / len) / len;
      if (h2 <= 0) continue;
      const a = t - Math.sqrt(h2),
        b = t + Math.sqrt(h2);
      if (a >= 1 || b <= 0) continue;
      changed = true;
      spans = spans.flatMap(([l, h]) =>
        a >= h || b <= l ? [[l, h]] : [...(l < a ? [[l, a]] : []), ...(h > b ? [[b, h]] : [])]
      );
      if (!spans.length) break;
    }
    const at = (t) => [
      x + t * dx,
      y + t * dy,
      (s.pressures?.[i - 1] || 0.5) * (1 - t) + (s.pressures?.[i] || 0.5) * t
    ];
    if (!spans.length) finish();
    for (const [a, b] of spans) {
      if (a > 0) finish();
      if (!part.length) part.push(at(a));
      part.push(at(b));
      if (b < 1) finish();
    }
  }
  finish();
  if (!changed) return null;
  return parts.map((points) => {
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys);
    const w = Math.max(1, Math.max(...xs) - x),
      h = Math.max(1, Math.max(...ys) - y),
      a = ((s.rot || 0) * Math.PI) / 180;
    const u = x + w / 2 - s.w / 2,
      v = y + h / 2 - s.h / 2;
    return {
      ...s,
      x: s.x + (s.w - w) / 2 + u * Math.cos(a) - v * Math.sin(a),
      y: s.y + (s.h - h) / 2 + u * Math.sin(a) + v * Math.cos(a),
      w,
      h,
      points: points.map((p) => [p[0] - x, p[1] - y]),
      pressures: s.pressures ? points.map((p) => p[2]) : undefined
    };
  });
}

export function alignment(s, others, threshold) {
  const guides = [];
  for (const [axis, dim] of [
    ['x', 'w'],
    ['y', 'h']
  ]) {
    let best = threshold,
      delta = 0,
      guide;
    for (const t of others)
      for (const k of [0, 0.5, 1]) {
        const pos = t[axis] + t[dim] * k,
          d = pos - s[axis] - s[dim] * k;
        if (Math.abs(d) < best) {
          delta = d;
          best = Math.abs(d);
          guide = pos;
        }
      }
    if (guide !== undefined) {
      s[axis] += delta;
      guides.push({ axis, guide });
    }
  }
  return guides;
}

import { fractionGrid } from '../tools/geometry-tools.js';
export function shadeAt(s, p) {
  const { x, y } = localPoint(s, p),
    { w, h } = s,
    { den, form } = s.math;
  const pad = Math.min(5, w * 0.025),
    area = h * 0.73;
  let u, v, n;
  if (form === 'circle') {
    const a = x - w / 2,
      b = y - area / 2;
    if (Math.hypot(a, b) > Math.min(w - 2 * pad, area) * 0.47) return null;
    n = ((Math.atan2(b, a) / (2 * Math.PI) + 1.25) % 1) * den;
  } else if (form === 'square') {
    const side = Math.min(w - 2 * pad, area - pad),
      { rows, cols } = fractionGrid(den);
    u = (x - w / 2) / side + 0.5;
    v = (y - area / 2) / side + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return null;
    n = Math.floor(v * rows) * cols + u * cols;
  } else if (form === 'vertical') {
    if (Math.abs(x - w / 2) > Math.min(w * 0.65, area * 0.62) / 2) return null;
    n = ((y - pad) / (area - pad)) * den;
  } else {
    if (Math.abs(y - area / 2) > Math.min(area - pad, w * 0.3) / 2) return null;
    n = ((x - pad) / (w - 2 * pad)) * den;
  }
  if (!(n >= 0 && n < den)) return null;
  const value = Math.floor(n) + 1;
  return value === s.math.n ? value - 1 : value;
}
