import { smoothPath } from './stroke-smoothing.js';
import { displayInk } from './ink.js';
import { renderMath } from '../tools/math-tools.js';
import { layoutNote } from '../tools/sticky.js';
import { angleLayout } from '../tools/geometry-tools.js';

const NS = 'http://www.w3.org/2000/svg';
export function node(t, a = {}, v) {
  let n = document.createElementNS(NS, t);
  for (const [k, x] of Object.entries(a)) n.setAttribute(k, String(x));
  if (v != null) n.textContent = v;
  return n;
}
export function validColor(c) {
  return /^#[0-9a-f]{6}$/i.test(c || '');
}

const inkPaths = new WeakMap();

function shapeTransform({ x, y, w, h, rot }) {
  return 'translate(' + x + ' ' + y + ') rotate(' + (rot || 0) + ' ' + w / 2 + ' ' + h / 2 + ')';
}

function setSvgAttributes(el, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    const text = String(value);
    if (el.getAttribute(name) !== text) el.setAttribute(name, text);
  }
}

function paintInk(group, shape, style) {
  const { points = [], pressures, type, highlighter, laser } = shape;
  const stroke = laser ? '#e43c39' : type === 'eraser' ? 'var(--paper)' : style.stroke;
  const baseWidth =
    type === 'eraser'
      ? style['stroke-width'] * 4
      : highlighter
        ? style['stroke-width'] * 3
        : style['stroke-width'];
  if (highlighter || laser) group.setAttribute('opacity', laser ? '.88' : '.28');
  if (laser) group.setAttribute('pointer-events', 'none');

  const hasPressure =
    !highlighter &&
    !laser &&
    Array.isArray(pressures) &&
    pressures.length === points.length &&
    points.length > 2;
  const previous = inkPaths.get(group);
  const offset = previous?.offset ?? group.childElementCount;
  const samePoints = previous?.points === points && previous.pressures === pressures;
  const sameStyle =
    previous?.stroke === stroke &&
    previous.baseWidth === baseWidth &&
    previous.dash === style['stroke-dasharray'];
  if (samePoints && sameStyle && previous.length === points.length) return;

  function paint(index, pathPoints, width) {
    const attributes = { ...style, d: smoothPath(pathPoints), stroke, 'stroke-width': width, fill: 'none' };
    const path = group.children[offset + index];
    if (path) setSvgAttributes(path, attributes);
    else group.append(node('path', attributes));
  }

  let count = 1;
  if (hasPressure) {
    // Points are only appended to an active stroke. Its completed segments can be reused.
    const start =
      samePoints && sameStyle && previous.hasPressure && previous.length <= points.length
        ? Math.floor((previous.length - 1) / 5)
        : 0;
    count = Math.ceil((points.length - 1) / 5);
    for (let index = start; index < count; index++) {
      const from = index * 5,
        end = Math.min(points.length, from + 6);
      const avg =
        pressures
          .slice(from, end)
          .reduce((sum, value) => sum + Math.max(0.15, Math.min(1, Number(value) || 0.5)), 0) /
        (end - from + 1);
      paint(index, points.slice(from, end), baseWidth * (0.35 + avg * 1.3));
    }
  } else {
    paint(0, points, laser ? Math.max(3, baseWidth) : baseWidth);
  }
  while (group.childElementCount > offset + count) group.lastElementChild.remove();
  inkPaths.set(group, {
    offset,
    points,
    pressures,
    stroke,
    baseWidth,
    length: points.length,
    hasPressure,
    dash: style['stroke-dasharray']
  });
}

export function gifCreditText(s) {
  const credit = s.gifCredit;
  if (s.type !== 'image' || !credit || typeof credit.license !== 'string') return '';
  const author = typeof credit.author === 'string' ? credit.author.trim().slice(0, 200) : '';
  return [author, credit.license.slice(0, 80), 'Wikimedia Commons'].filter(Boolean).join(' · ');
}

export function renderShape(s) {
  const ink = validColor(s.color) ? s.color : '#303047';
  const visible = s.type === 'sticky' || s.type === 'image' ? ink : displayInk(ink);
  if (visible !== s.color) s = { ...s, color: visible };
  const { w, h } = s,
    g = node('g', { 'data-id': s.id, transform: shapeTransform(s) }),
    st = {
      stroke: validColor(s.color) ? s.color : '#303047',
      'stroke-width': Math.max(1, Math.min(40, s.width || 3)),
      fill: validColor(s.fill) ? s.fill : 'none',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    };
  if (s.math) {
    g.append(node('rect', { width: w, height: h, fill: 'transparent' }));
    if (renderMath(g, s, node, document.body.classList.contains('dark'))) return g;
  }
  if (s.dashed) st['stroke-dasharray'] = '8 5';
  const line = (a, b, c, d) => g.append(node('line', { x1: a, y1: b, x2: c, y2: d, ...st, fill: 'none' })),
    arrow = (a, b, c, d) => {
      line(a, b, c, d);
      let t = Math.atan2(d - b, c - a);
      line(c, d, c - 12 * Math.cos(t - 0.5), d - 12 * Math.sin(t - 0.5));
      line(c, d, c - 12 * Math.cos(t + 0.5), d - 12 * Math.sin(t + 0.5));
    },
    poly = (p) => {
      g.append(node('polygon', { points: p.map((q) => q.join(',')).join(' '), ...st }));
      if (s.labels)
        p.forEach((q, i) =>
          g.append(
            node(
              'text',
              {
                x: q[0] + (q[0] < w / 2 ? -12 : 6),
                y: q[1] + (q[1] < h / 2 ? -7 : 15),
                fill: st.stroke,
                'font-size': 15
              },
              String.fromCharCode(65 + i)
            )
          )
        );
    };
  if (s.type === 'pen' || s.type === 'eraser') {
    paintInk(g, s, st);
  } else if (s.type === 'line' || s.type === 'arrow') {
    let a = s.fx ? w : 0,
      b = s.fy ? h : 0;
    (s.type === 'arrow' ? arrow : line)(a, b, w - a, h - b);
  } else if (s.type === 'ellipse' || s.type === 'circle')
    g.append(node('ellipse', { cx: w / 2, cy: h / 2, rx: w / 2, ry: h / 2, ...st }));
  else if (s.type === 'triangle')
    poly([
      [w / 2, 0],
      [w, h],
      [0, h]
    ]);
  else if (s.type === 'right') {
    poly([
      [0, 0],
      [w, h],
      [0, h]
    ]);
    g.append(node('path', { d: 'M0 ' + (h - 14) + ' H14 V' + h, ...st, fill: 'none' }));
  } else if (s.type === 'rhombus')
    poly([
      [w / 2, 0],
      [w, h / 2],
      [w / 2, h],
      [0, h / 2]
    ]);
  else if (s.type === 'trapezoid')
    poly([
      [w * 0.23, 0],
      [w * 0.77, 0],
      [w, h],
      [0, h]
    ]);
  else if (s.type === 'parallelogram')
    poly([
      [w * 0.25, 0],
      [w, 0],
      [w * 0.75, h],
      [0, h]
    ]);
  else if (s.type === 'polygon') {
    let n = Math.max(3, Math.min(12, Math.round(s.sides) || 6));
    poly(
      Array.from({ length: n }, (_, i) => [
        w / 2 + (w / 2) * Math.cos((i * 2 * Math.PI) / n - Math.PI / 2),
        h / 2 + (h / 2) * Math.sin((i * 2 * Math.PI) / n - Math.PI / 2)
      ])
    );
  } else if (s.type === 'angle') {
    const { a, rad, r, cx, cy, base, ray } = angleLayout(w, h, s.angle ?? 60),
      q = r * 0.32;
    line(cx, cy, ...base);
    line(cx, cy, ...ray);
    if (a === 90)
      g.append(
        node('path', { d: 'M' + (cx + q) + ' ' + cy + ' V' + (cy - q) + ' H' + cx, ...st, fill: 'none' })
      );
    else if (a > 0)
      g.append(
        node('path', {
          d:
            'M' +
            (cx + q) +
            ' ' +
            cy +
            ' A' +
            q +
            ' ' +
            q +
            ' 0 0 0 ' +
            (cx + q * Math.cos(rad)) +
            ' ' +
            (cy - q * Math.sin(rad)),
          ...st,
          fill: 'none'
        })
      );
    g.append(
      node(
        'text',
        {
          x: cx + r * 0.57 * Math.cos(rad / 2),
          y: cy - r * 0.57 * Math.sin(rad / 2) - 5,
          fill: st.stroke,
          'font-size': Math.min(18, Math.max(9, r * 0.17)),
          'text-anchor': 'middle'
        },
        a + '°'
      )
    );
  } else if (s.type === 'axes') {
    arrow(0, h / 2, w, h / 2);
    arrow(w / 2, h, w / 2, 0);
    let tick = Math.max(24, Math.max(w, h) / 80);
    for (let a = (w / 2) % tick; a < w; a += tick) line(a, h / 2 - 3, a, h / 2 + 3);
    for (let a = (h / 2) % tick; a < h; a += tick) line(w / 2 - 3, a, w / 2 + 3, a);
  } else if (s.type === 'image' || s.type === 'latex') {
    if (/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/.test(s.src || ''))
      g.append(
        node('image', {
          href: s.src,
          width: w,
          height: h,
          preserveAspectRatio: 'none',
          ...(s.type === 'latex' && visible !== ink ? { style: 'filter:brightness(0) invert(1)' } : {})
        })
      );
    else g.append(node('text', { x: 0, y: 32, fill: st.stroke, 'font-size': 32 }, s.text || ''));
  } else if (s.type === 'text' || s.type === 'sticky') {
    if (s.type === 'sticky')
      g.append(node('rect', { width: w, height: h, rx: 9, fill: validColor(s.fill) ? s.fill : '#fff0a3' }));
    if (s.type === 'sticky' && s.inlineNote) {
      const { lines, shape } = layoutNote(s);
      lines.forEach((line, i) =>
        g.append(
          node(
            'text',
            {
              x: 14,
              y: 14 + shape.font * (1 + i * 1.25),
              fill: st.stroke,
              'font-size': shape.font,
              'font-family': 'system-ui',
              'xml:space': 'preserve'
            },
            line
          )
        )
      );
    } else
      String(s.text || '')
        .split('\n')
        .slice(0, 100)
        .forEach((v, i) =>
          g.append(
            node(
              'text',
              {
                x: s.type === 'sticky' ? 12 : 0,
                y: (s.font || 24) * (i + 1),
                fill: st.stroke,
                'font-size': s.font || 24,
                'font-family': 'system-ui'
              },
              v
            )
          )
        );
  } else if (s.type === 'frame') {
    g.append(
      node('rect', {
        width: w,
        height: h,
        fill: 'none',
        stroke: 'transparent',
        'stroke-width': Math.max(8, st['stroke-width']),
        'pointer-events': 'stroke'
      })
    );
    g.append(
      node('rect', {
        width: w,
        height: h,
        rx: 3,
        fill: 'none',
        stroke: st.stroke,
        'stroke-width': Math.min(3, st['stroke-width']),
        'stroke-dasharray': '6 4',
        'pointer-events': 'stroke'
      })
    );
    if (s.label)
      g.append(
        node(
          'text',
          {
            x: 6,
            y: -9,
            fill: st.stroke,
            'font-size': Math.min(18, Math.max(12, w / 25)),
            'font-family': 'system-ui',
            'font-weight': '550',
            'pointer-events': 'visiblePainted'
          },
          s.label
        )
      );
    return g;
  } else if (s.type === 'rect' || s.type === 'square')
    poly([
      [0, 0],
      [w, 0],
      [w, h],
      [0, h]
    ]);
  else g.append(node('rect', { width: w, height: h, ...st, 'stroke-dasharray': '8 5' }));
  const credit = gifCreditText(s);
  if (credit) {
    const caption = credit.length > 100 ? credit.slice(0, 97) + '…' : credit;
    g.append(
      node('text', { x: 0, y: h + 14, fill: st.stroke, 'font-size': 11, 'pointer-events': 'none' }, caption)
    );
  }
  if (s.label)
    g.append(
      node(
        'text',
        { x: w / 2, y: h + 20, 'text-anchor': 'middle', fill: st.stroke, 'font-size': 16 },
        s.label
      )
    );
  return g;
}

// A preview layer owns its temporary SVG nodes, never the shared board records.
export function createPreviewLayer(live) {
  const liveNodes = new Map();
  function renderLive(draft, ghosts, localLaser) {
    const shapes = [...ghosts.values()].map((entry) => entry.shape);
    if (draft) shapes.push(draft);
    if (localLaser) shapes.push(localLaser);
    const keep = new Set(shapes.map((shape) => shape.id));
    for (const [id, entry] of liveNodes) {
      if (keep.has(id)) continue;
      entry.el.remove();
      liveNodes.delete(id);
    }
    let previous = null;
    for (const shape of shapes) {
      let entry = liveNodes.get(shape.id);
      const reusable = (shape.type === 'pen' || shape.type === 'eraser') && !shape.math && !shape.label;
      if (reusable) {
        const key = shape.type + '|' + !!shape.highlighter + '|' + !!shape.laser + '|' + !!shape.dashed;
        if (!entry || entry.key !== key) {
          entry?.el.remove();
          entry = { el: node('g', { 'data-id': shape.id }), key };
          liveNodes.set(shape.id, entry);
        }
        const transform = shapeTransform(shape);
        if (entry.el.getAttribute('transform') !== transform) entry.el.setAttribute('transform', transform);
        const style = {
          stroke: displayInk(validColor(shape.color) ? shape.color : '#303047'),
          'stroke-width': Math.max(1, Math.min(40, shape.width || 3)),
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round'
        };
        if (shape.dashed) style['stroke-dasharray'] = '8 5';
        paintInk(entry.el, shape, style);
      } else if (entry?.shape !== shape || shape === draft) {
        entry?.el.remove();
        entry = { el: renderShape(shape), shape };
        liveNodes.set(shape.id, entry);
      }
      const expected = previous ? previous.nextElementSibling : live.firstElementChild;
      if (entry.el !== expected) live.insertBefore(entry.el, expected);
      previous = entry.el;
    }
  }

  return {
    render: renderLive,
    invalidate() {
      for (const entry of liveNodes.values()) entry.shape = null;
    }
  };
}
