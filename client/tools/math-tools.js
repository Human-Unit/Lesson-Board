// Shared vector math objects. Expressions are parsed, never evaluated as JavaScript.
import { fractionForm, fractionGrid } from './geometry-tools.js';
const clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
  number = (n, d) => (Number.isFinite(Number(n)) ? Number(n) : d);
const functions = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan
};
export function compileExpression(input) {
  let s = String(input)
      .trim()
      .toLowerCase()
      .replace(/^y\s*=\s*/, '')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3'),
    tokens = [];
  if (!s || s.length > 160) throw Error('Enter a function of x.');
  while (s.length) {
    s = s.trimStart();
    if (!s.length) break;
    let m = s.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|^[a-z]+|^[+\-*/^()]/);
    if (!m) throw Error('Unsupported symbol ' + s[0]);
    tokens.push(m[0]);
    s = s.slice(m[0].length);
    if (tokens.length > 120) throw Error('Expression too long.');
  }
  let i = 0;
  function parse(min = 0, depth = 0) {
    if (depth > 35) throw Error('Too deeply nested');
    let t = tokens[i++],
      a;
    if (t === '+' || t === '-') {
      let f = parse(3, depth + 1);
      a = t === '-' ? (x) => -f(x) : f;
    } else if (t === '(') {
      a = parse(0, depth + 1);
      if (tokens[i++] !== ')') throw Error('Missing )');
    } else if (t === 'x') a = (x) => x;
    else if (t === 'pi' || t === 'e') a = () => (t === 'pi' ? Math.PI : Math.E);
    else if (Object.hasOwn(functions, t || '')) {
      if (tokens[i++] !== '(') throw Error('Use parentheses for ' + t);
      let f = parse(0, depth + 1);
      if (tokens[i++] !== ')') throw Error('Missing )');
      a = (x) => functions[t](f(x));
    } else if (t && /^[\d.]/.test(t) && Number.isFinite(+t)) a = () => +t;
    else throw Error('Invalid expression');
    while (i < tokens.length) {
      let o = tokens[i],
        implicit = /^[a-z\d.]/.test(o) || o === '(',
        p = o === '+' || o === '-' ? 1 : o === '*' || o === '/' || implicit ? 2 : o === '^' ? 4 : 0;
      if (!p || p < min) break;
      if (implicit) o = '*';
      else i++;
      let b = parse(p + (o === '^' ? 0 : 1), depth + 1),
        l = a;
      if (o === '+') a = (x) => l(x) + b(x);
      else if (o === '-') a = (x) => l(x) - b(x);
      else if (o === '*') a = (x) => l(x) * b(x);
      else if (o === '/') a = (x) => l(x) / b(x);
      else a = (x) => Math.pow(l(x), b(x));
    }
    return a;
  }
  let f = parse();
  if (i !== tokens.length) throw Error('Unexpected token');
  return f;
}
export const names = {
  plot: 'Function plotter',
  triangle: 'Interactive triangle',
  fraction: 'Fraction bar',
  pie: 'Fraction circle',
  numberline: 'Number line',
  percent: 'Percentage bar',
  ruler: 'Ruler',
  protractor: 'Protractor',
  compass: 'Compass',
  setsquare: 'Set square',
  answer: 'Reveal answer',
  timer: 'Exercise timer'
};
export function plotLines(text) {
  const list = String(text)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!list.length) throw Error('Enter a function of x.');
  if (list.length > 5) throw Error('Up to 5 functions per plot. Move extra lines to another plot.');
  list.forEach((s, i) => {
    if (s.length > 160) throw Error('Function ' + (i + 1) + ' exceeds 160 characters.');
    try {
      compileExpression(s);
    } catch (e) {
      throw Error('Function ' + (i + 1) + ' · ' + e.message, { cause: e });
    }
  });
  return list;
}
export const plotColors = ['#2563eb', '#c24150', '#137f66', '#9260b8'];
export function normalizeMath(m) {
  if (!m || !Object.hasOwn(names, m.kind)) return null;
  let k = m.kind,
    z = { kind: k };
  if (k === 'plot') {
    if (
      !Array.isArray(m.expressions) ||
      m.expressions.length > 5 ||
      m.expressions.some((e) => typeof e !== 'string' || e.length > 160)
    )
      return null;
    z.hidden = Array.isArray(m.hidden) ? m.hidden.filter((i) => Number.isInteger(i) && i >= 0 && i < 5) : [];
    z.expressions = (Array.isArray(m.expressions) ? m.expressions : [])
      .filter((x) => typeof x === 'string')
      .slice(0, 5)
      .map((x) => x.slice(0, 160));
    if (!z.expressions.length) return null;
    try {
      z.expressions.forEach(compileExpression);
    } catch {
      return null;
    }
    for (const [a, b] of [
      ['xmin', 'xmax'],
      ['ymin', 'ymax']
    ]) {
      z[a] = clamp(number(m[a], -5), -10000, 10000);
      z[b] = clamp(number(m[b], 5), -10000, 10000);
      if (z[b] - z[a] < 0.001) return null;
    }
  }
  if (k === 'triangle') {
    z.vertices =
      Array.isArray(m.vertices) &&
      m.vertices.length === 3 &&
      m.vertices.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))
        ? m.vertices.map((p) => p.map((v) => clamp(v, 0.03, 0.97)))
        : [
            [0.2, 0.15],
            [0.12, 0.82],
            [0.85, 0.82]
          ];
  }
  if (k === 'fraction' || k === 'pie') {
    z.den = clamp(Math.round(number(m.den, 4)), 1, 24);
    z.n = clamp(Math.round(number(m.n, 3)), 0, z.den);
    z.form = fractionForm(m);
  }
  if (k === 'percent') z.percent = clamp(number(m.percent, 65), 0, 100);
  if (k === 'numberline') {
    z.min = clamp(Math.round(number(m.min, -5)), -1000, 1000);
    z.max = clamp(Math.round(number(m.max, 5)), z.min + 1, z.min + 40);
    z.mark = clamp(number(m.mark, 0), z.min, z.max);
  }
  if (k === 'ruler') z.units = clamp(Math.round(number(m.units, 10)), 2, 30);
  if (k === 'protractor' || k === 'compass') z.angle = clamp(number(m.angle, 60), 5, 175);
  if (k === 'compass') {
    z.sweep = clamp(number(m.sweep, 90), 1, 360);
    z.radius = clamp(number(m.radius, 80), 10, 1000);
  }
  if (k === 'answer') {
    z.question = String(m.question || 'Exercise').slice(0, 500);
    z.answer = String(m.answer || '').slice(0, 1000);
    z.revealed = m.revealed === true;
  }
  if (k === 'timer') {
    z.end = clamp(number(m.end, 0), 0, 9e15);
    z.duration = clamp(Math.round(number(m.duration, 300)), 1, 86400);
  }
  return z;
}
export function angleAt(a, b, c) {
  let u = [a[0] - b[0], a[1] - b[1]],
    v = [c[0] - b[0], c[1] - b[1]],
    d = Math.hypot(...u) * Math.hypot(...v);
  return d ? (Math.acos(clamp((u[0] * v[0] + u[1] * v[1]) / d, -1, 1)) * 180) / Math.PI : 0;
}
export function plotPath(fn, { xmin, xmax, ymin, ymax, w, h }) {
  let d = '',
    last = null;
  for (let i = 0; i <= 360; i++) {
    let x = xmin + ((xmax - xmin) * i) / 360,
      y = (h * (ymax - fn(x))) / (ymax - ymin);
    if (!Number.isFinite(y) || y < -2 * h || y > 3 * h) {
      last = null;
      continue;
    }
    d +=
      (last === null || Math.abs(last - y) > h * 0.75 ? ' M' : ' L') +
      ((w * i) / 360).toFixed(2) +
      ' ' +
      y.toFixed(2);
    last = y;
  }
  return d;
}
export function timerText(end, now = Date.now()) {
  let t = Math.max(0, Math.ceil((end - now) / 1000));
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
const darkPlotColors = ['#83b7ff', '#ff8c99', '#52d9b7', '#daa3ff'];
export const plotPalette = (dark) => (dark ? darkPlotColors : plotColors);
export function renderMath(g, s, node, dark = false) {
  const palette = plotPalette(dark);
  let m = normalizeMath(s.math);
  if (!m) return false;
  let w = s.w,
    h = s.h,
    c = /^#[0-9a-f]{6}$/i.test(s.color || '') ? s.color : '#303047';
  const add = (t, a, v) => g.append(node(t, a, v)),
    L = (x1, y1, x2, y2, sw = 1.4) => add('line', { x1, y1, x2, y2, stroke: c, 'stroke-width': sw }),
    T = (x, y, v, size = 14, anchor = 'middle', extra = {}) =>
      add(
        'text',
        { x, y, fill: c, 'font-size': size, 'font-family': 'system-ui', 'text-anchor': anchor, ...extra },
        String(v)
      ),
    R = (x, y, width, height, fill = 'none', extra = {}) =>
      add('rect', { x, y, width, height, fill, stroke: c, ...extra }),
    P = (d, fill = 'none', extra = {}) =>
      add('path', { d, fill, stroke: c, 'stroke-width': 1.6, 'stroke-linejoin': 'round', ...extra }),
    C = (cx, cy, r) => add('circle', { cx, cy, r, fill: c });
  switch (m.kind) {
    case 'plot': {
      let p = Math.min(32, w * 0.12, h * 0.12),
        a = w - 2 * p,
        b = h - 2 * p,
        clip = 'plot-' + s.id.replace(/[^a-zA-Z0-9_-]/g, '');
      let def = node('defs'),
        cp = node('clipPath', { id: clip });
      cp.append(node('rect', { width: a, height: b }));
      def.append(cp);
      g.append(def);
      R(p, p, a, b, 'none', { 'stroke-opacity': 0.4 });
      let sub = node('g', { transform: 'translate(' + p + ' ' + p + ')', 'clip-path': 'url(#' + clip + ')' });
      for (let i = 0; i <= 10; i++)
        sub.append(
          node('path', {
            d: 'M' + (a * i) / 10 + ' 0 V' + b + ' M0 ' + (b * i) / 10 + ' H' + a,
            stroke: c,
            'stroke-opacity': 0.12,
            fill: 'none'
          })
        );
      let x = (a * -m.xmin) / (m.xmax - m.xmin),
        y = (b * m.ymax) / (m.ymax - m.ymin);
      sub.append(
        node('path', {
          d: 'M' + x + ' 0 V' + b + ' M0 ' + y + ' H' + a,
          stroke: c,
          fill: 'none',
          'stroke-width': 1.5
        })
      );
      m.expressions.forEach(
        (e, i) =>
          !m.hidden.includes(i) &&
          sub.append(
            node('path', {
              d: plotPath(compileExpression(e), { ...m, w: a, h: b }),
              stroke: [c, ...palette][i],
              fill: 'none',
              'stroke-width': 2
            })
          )
      );
      g.append(sub);
      const cell = a / m.expressions.length;
      m.expressions.forEach((e, i) => {
        const n = Math.max(2, Math.floor(cell / 8) - 1);
        T(p + i * cell, p - 7, e.length > n ? e.slice(0, n - 1) + '…' : e, Math.min(13, w / 26), 'start', {
          fill: [c, ...palette][i],
          opacity: m.hidden.includes(i) ? 0.35 : 1
        });
      });
      T(p, h - 6, m.xmin, 11);
      T(w - p, h - 6, m.xmax, 11);
      T(w - p / 2, p + 8, m.ymax, 11);
      T(w - p / 2, h - p, m.ymin, 11);
      break;
    }
    case 'triangle': {
      let v = m.vertices.map((p) => [p[0] * w, p[1] * h]);
      P('M' + v.map((p) => p.join(' ')).join(' L') + ' Z');
      v.forEach((p, i) => {
        let q = v[(i + 1) % 3],
          r = v[(i + 2) % 3];
        C(...p, 3);
        T(p[0], p[1] - 9, String.fromCharCode(65 + i));
        T(
          (p[0] + q[0]) / 2,
          (p[1] + q[1]) / 2 - 8,
          Math.hypot(p[0] - q[0], p[1] - q[1]).toFixed(1) + ' u',
          11
        );
        T(
          p[0] + (q[0] + r[0] - 2 * p[0]) * 0.13,
          p[1] + (q[1] + r[1] - 2 * p[1]) * 0.13,
          angleAt(q, p, r).toFixed(1) + '°',
          11
        );
      });
      break;
    }
    case 'fraction':
    case 'pie':
    case 'percent': {
      let percent = m.kind === 'percent',
        d = percent ? 100 : m.den,
        n = percent ? m.percent : m.n,
        form = percent ? 'horizontal' : m.form,
        area = h * 0.73,
        pad = Math.min(5, w * 0.025);
      if (form === 'circle') {
        let r = Math.min(w - 2 * pad, area) * 0.47,
          cx = w / 2,
          cy = area / 2;
        for (let i = 0; i < d; i++) {
          let a = -Math.PI / 2 + (i * 2 * Math.PI) / d,
            b = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / d;
          if (d === 1) {
            add('circle', { cx, cy, r, fill: i < n ? c : 'none', stroke: c, 'fill-opacity': 0.3 });
            break;
          }
          P(
            'M' +
              cx +
              ' ' +
              cy +
              ' L' +
              (cx + r * Math.cos(a)) +
              ' ' +
              (cy + r * Math.sin(a)) +
              ' A' +
              r +
              ' ' +
              r +
              ' 0 0 1 ' +
              (cx + r * Math.cos(b)) +
              ' ' +
              (cy + r * Math.sin(b)) +
              ' Z',
            i < n ? c : 'none',
            { 'fill-opacity': 0.3 }
          );
        }
      } else if (form === 'square') {
        let side = Math.min(w - 2 * pad, area - pad),
          { rows, cols } = fractionGrid(d),
          x = (w - side) / 2,
          y = (area - side) / 2;
        for (let i = 0; i < d; i++)
          R(
            x + ((i % cols) * side) / cols,
            y + (Math.floor(i / cols) * side) / rows,
            side / cols,
            side / rows,
            i < n ? c : 'none',
            { 'fill-opacity': 0.3 }
          );
      } else if (form === 'vertical') {
        let bw = Math.min(w * 0.65, area * 0.62),
          x = (w - bw) / 2;
        for (let i = 0; i < d; i++)
          R(x, pad + (i * (area - pad)) / d, bw, (area - pad) / d, i < n ? c : 'none', {
            'fill-opacity': 0.3
          });
      } else {
        let bh = Math.min(area - pad, w * 0.3),
          y = (area - bh) / 2;
        R(pad, y, w - 2 * pad, bh);
        if (n > 0) R(pad, y, ((w - 2 * pad) * n) / d, bh, c, { 'fill-opacity': 0.3 });
        if (!percent)
          for (let i = 1; i < d; i++)
            L(pad + ((w - 2 * pad) * i) / d, y, pad + ((w - 2 * pad) * i) / d, y + bh);
      }
      T(w / 2, h * 0.96, percent ? n + '%' : n + ' / ' + d, Math.min(22, h * 0.2));
      break;
    }
    case 'numberline': {
      let p = 18,
        a = w - 2 * p,
        y = h * 0.5;
      L(p, y, w - p, y, 2);
      for (let i = m.min; i <= m.max; i++) {
        let x = p + (a * (i - m.min)) / (m.max - m.min);
        L(x, y - 6, x, y + 6);
        T(x, y + 22, i, Math.min(12, (a / (m.max - m.min)) * 0.65));
      }
      let x = p + (a * (m.mark - m.min)) / (m.max - m.min);
      C(x, y, 5);
      T(x, y - 12, m.mark);
      break;
    }
    case 'ruler': {
      R(0, 0, w, h, c, { 'fill-opacity': 0.06, rx: 3 });
      for (let i = 0; i <= m.units * 10; i++) {
        let x = (w * i) / (m.units * 10);
        L(x, 0, x, h * (i % 10 === 0 ? 0.5 : i % 5 === 0 ? 0.32 : 0.18), 1);
        if (i % 10 === 0) T(x, h * 0.76, i / 10, Math.min(14, (w / m.units) * 0.5));
      }
      break;
    }
    case 'protractor': {
      let r = Math.min(w / 2, h * 0.9) * 0.94,
        cx = w / 2,
        cy = h * 0.94;
      P('M' + (cx - r) + ' ' + cy + ' A' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy + ' Z', c, {
        'fill-opacity': 0.06
      });
      for (let i = 0; i <= 180; i += 5) {
        let a = (i * Math.PI) / 180,
          u = r * (i % 30 === 0 ? 0.79 : 0.9);
        L(cx + r * Math.cos(a), cy - r * Math.sin(a), cx + u * Math.cos(a), cy - u * Math.sin(a), 1);
        if (i % 30 === 0)
          T(cx + r * 0.66 * Math.cos(a), cy - r * 0.66 * Math.sin(a) + 4, i, Math.min(12, r * 0.12));
      }
      let a = (m.angle * Math.PI) / 180;
      L(cx, cy, cx + r * Math.cos(a), cy - r * Math.sin(a), 2);
      T(cx, cy - 8, m.angle + '°');
      break;
    }
    case 'compass': {
      if (s.math.radius != null) {
        const r = Math.min(w, h) / 2 - 1,
          cx = w / 2,
          cy = h / 2,
          a = (m.sweep * Math.PI) / 180;
        if (r <= 0) break;
        if (m.sweep === 360) add('circle', { cx, cy, r, stroke: c, fill: 'none', 'stroke-width': 2 });
        else
          P(
            'M' +
              (cx + r) +
              ' ' +
              cy +
              ' A' +
              r +
              ' ' +
              r +
              ' 0 ' +
              (m.sweep > 180 ? 1 : 0) +
              ' 0 ' +
              (cx + r * Math.cos(a)) +
              ' ' +
              (cy - r * Math.sin(a))
          );
        C(cx, cy, 2);
        break;
      }
      let cx = w * 0.5,
        cy = h * 0.1,
        a = (m.angle * Math.PI) / 360,
        dx = Math.min(w * 0.46, Math.sin(a) * h * 0.83),
        dy = Math.min(h * 0.84, Math.cos(a) * h * 0.83);
      L(cx, cy, cx - dx, cy + dy, 3);
      L(cx, cy, cx + dx, cy + dy, 3);
      C(cx, cy, 5);
      P(
        'M' +
          (cx - dx) +
          ' ' +
          (cy + dy) +
          ' Q' +
          cx +
          ' ' +
          (cy + dy - h * 0.28) +
          ' ' +
          (cx + dx) +
          ' ' +
          (cy + dy),
        'none',
        { 'stroke-dasharray': '4 4' }
      );
      break;
    }
    case 'setsquare': {
      P('M3 3 V' + (h - 3) + ' H' + (w - 3) + ' Z', c, { 'fill-opacity': 0.06 });
      P('M3 ' + (h - 16) + ' H16 V' + (h - 3));
      for (let i = 1; i < 10; i++) L((i * w) / 10, h - 3, (i * w) / 10, h - 12, 1);
      break;
    }
    case 'answer': {
      R(0, 0, w, h, c, { 'fill-opacity': 0.05, rx: 5 });
      T(12, 24, m.question.slice(0, 100), Math.min(16, w / 24), 'start');
      if (m.revealed)
        m.answer
          .split('\n')
          .slice(0, 8)
          .forEach((v, i) => T(12, 50 + i * 20, v.slice(0, 100), 15, 'start'));
      else {
        R(10, 34, w - 20, Math.max(1, h - 44), c, { 'fill-opacity': 0.13, rx: 4 });
        T(w / 2, h * 0.61, 'Answer hidden — select to reveal', 14);
      }
      break;
    }
    case 'timer': {
      R(0, 0, w, h, 'none', { rx: 5, 'stroke-opacity': 0.4 });
      T(w / 2, h * 0.62, timerText(m.end), Math.min(w * 0.23, h * 0.49), 'middle', {
        'data-timer-end': m.end
      });
      T(w / 2, h * 0.87, 'Exercise timer', 12);
      break;
    }
  }
  return true;
}
export function recognizeStroke(p) {
  if (!Array.isArray(p) || p.length < 8) return null;
  let a = p[0],
    b = p.at(-1),
    len = p.slice(1).reduce((v, q, i) => v + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0),
    chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len > 30 && chord / len > 0.985) return { type: 'line', fx: b[0] < a[0], fy: b[1] < a[1] };
  let xs = p.map((q) => q[0]),
    ys = p.map((q) => q[1]),
    w = Math.max(...xs) - Math.min(...xs),
    h = Math.max(...ys) - Math.min(...ys);
  if (w < 18 || h < 18 || chord > Math.max(w, h) * 0.19 || w / h < 0.85 || w / h > 1.18) return null;
  let cx = (Math.max(...xs) + Math.min(...xs)) / 2,
    cy = (Math.max(...ys) + Math.min(...ys)) / 2,
    r = (w + h) / 4,
    err = p.reduce((v, q) => v + Math.abs(Math.hypot(q[0] - cx, q[1] - cy) - r), 0) / p.length;
  return err / r < 0.11 ? { type: 'circle' } : null;
}
