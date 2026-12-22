import { plotLines, normalizeMath, names, renderMath } from '../tools/math-tools.js';
import { formComposer, previewSurface } from '../ui/composer.js';
import { fractionForm } from '../tools/geometry-tools.js';
async function db() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('lesson-board-history-v1', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('lessons', { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function saveLesson(name, shapes, board = null) {
  const d = await db();
  try {
    await new Promise((resolve, reject) => {
      let t = d.transaction('lessons', 'readwrite');
      t.objectStore('lessons').put({
        id: crypto.randomUUID(),
        name: String(name).slice(0, 100),
        board,
        at: Date.now(),
        shapes: JSON.parse(JSON.stringify(shapes))
      });
      t.oncomplete = resolve;
      t.onerror = () => reject(t.error);
    });
  } finally {
    d.close();
  }
}
export async function listLessons(board = null) {
  const d = await db();
  try {
    return await new Promise((resolve, reject) => {
      let r = d.transaction('lessons').objectStore('lessons').getAll();
      r.onsuccess = () =>
        resolve(r.result.filter((item) => (item.board || null) === board).sort((a, b) => b.at - a.at));
      r.onerror = () => reject(r.error);
    });
  } finally {
    d.close();
  }
}
export async function deleteLesson(id) {
  const d = await db();
  try {
    await new Promise((resolve, reject) => {
      let t = d.transaction('lessons', 'readwrite');
      t.objectStore('lessons').delete(id);
      t.oncomplete = resolve;
      t.onerror = () => reject(t.error);
    });
  } finally {
    d.close();
  }
}
export function mathDialog(kind, done, old = null, options = {}) {
  const fields = [],
    advanced = [];
  const add = (key, label, value, type = 'number', extra = {}, target = fields) =>
    target.push({ key, label, value, type, ...extra });
  if (kind === 'plot') {
    add('expressions', 'Functions (one per line)', old?.expressions?.join('\n') || 'x^2', 'textarea', {
      rows: 4,
      maxLength: 3000
    });
    for (const [k, l, d] of [
      ['xmin', 'X min', -5],
      ['xmax', 'X max', 5],
      ['ymin', 'Y min', -5],
      ['ymax', 'Y max', 10]
    ])
      add(k, l, old?.[k] ?? d, 'number', {}, advanced);
  }
  if (kind === 'triangle')
    normalizeMath(old || { kind }).vertices.forEach((v, i) => {
      add('x' + i, String.fromCharCode(65 + i) + ' x', v[0], 'number', { min: 0.03, max: 0.97 });
      add('y' + i, String.fromCharCode(65 + i) + ' y', v[1], 'number', { min: 0.03, max: 0.97 });
    });
  if (['fraction', 'pie'].includes(kind)) {
    add('form', 'Diagram shape', fractionForm(old || { kind }), 'select', {
      options: [
        ['horizontal', 'Horizontal bar'],
        ['vertical', 'Vertical bar'],
        ['square', 'Square grid'],
        ['circle', 'Circle']
      ]
    });
    add('n', 'Shaded parts', old?.n ?? 3, 'number', { min: 0, max: 24, step: 1 });
    add('den', 'Total parts', old?.den ?? 4, 'number', { min: 1, max: 24, step: 1 });
  }
  if (kind === 'percent') add('percent', 'Percentage', old?.percent ?? 65, 'number', { min: 0, max: 100 });
  if (kind === 'numberline') {
    add('min', 'Minimum', old?.min ?? -5, 'number', { step: 1 });
    add('max', 'Maximum', old?.max ?? 5, 'number', { step: 1 });
    add('mark', 'Marked value', old?.mark ?? 0);
  }
  if (kind === 'ruler')
    add('units', 'Scale divisions', old?.units ?? 10, 'number', { min: 2, max: 30, step: 1 });
  if (kind === 'compass') {
    add('radius', 'Radius (board units)', old?.radius ?? 80, 'number', { min: 10, max: 1000 });
    add('sweep', 'Arc (degrees)', old?.sweep ?? 90, 'number', { min: 1, max: 360 });
  }
  if (kind === 'protractor')
    add('angle', 'Angle (degrees)', old?.angle ?? 60, 'number', { min: 5, max: 175 });
  if (kind === 'answer') {
    add('question', 'Question', old?.question || 'Exercise', 'textarea', { maxLength: 500 });
    add('answer', 'Answer', old?.answer || '', 'textarea', { maxLength: 1000 });
  }
  if (kind === 'timer') {
    add('minutes', 'Minutes', Math.floor((old?.duration ?? 300) / 60), 'number', {
      min: 0,
      max: 1440,
      step: 1
    });
    add('seconds', 'Seconds', (old?.duration ?? 300) % 60, 'number', { min: 0, max: 59, step: 1 });
  }
  function parse(v) {
    for (const f of [...fields, ...advanced])
      if (f.type === 'number' && !Number.isFinite(v[f.key]))
        throw Error('Enter ' + f.label.toLowerCase() + '.');
    const m = { kind, ...v };
    if (kind === 'plot') {
      m.expressions = plotLines(v.expressions);
      m.hidden = (old?.hidden || []).filter((i) => old.expressions[i] === m.expressions[i]);
    }
    if (kind === 'triangle') m.vertices = [0, 1, 2].map((i) => [v['x' + i], v['y' + i]]);
    if (kind === 'answer') m.revealed = old?.revealed || false;
    if (kind === 'timer') {
      m.duration = v.minutes * 60 + v.seconds;
      if (m.duration < 1 || m.duration > 86400)
        throw Error('Choose a duration between 1 second and 24 hours.');
      m.end = Date.now() + m.duration * 1000;
    }
    if (['fraction', 'pie'].includes(kind) && v.n > v.den)
      throw Error('Shaded parts cannot exceed total parts.');
    if (kind === 'numberline' && (v.max <= v.min || v.max - v.min > 40 || v.mark < v.min || v.mark > v.max))
      throw Error('Choose a range of 1–40 units with the marked value inside it.');
    const result = normalizeMath(m);
    if (!result) throw Error('Check your expressions and ranges.');
    return result;
  }
  function preview(v, root) {
    const m = parse(v);
    root.style.background = previewSurface(options.color || '#303047');
    if (kind === 'answer') {
      root.style.color = options.color || '#303047';
      root.textContent = m.revealed ? m.answer : 'Answer hidden';
      return;
    }
    const ns = 'http://www.w3.org/2000/svg',
      node = (t, a = {}, v) => {
        const e = document.createElementNS(ns, t);
        for (const [k, x] of Object.entries(a)) e.setAttribute(k, String(x));
        if (v !== undefined) e.textContent = v;
        return e;
      };
    const size = ['fraction', 'pie'].includes(kind)
      ? m.form === 'horizontal'
        ? [300, 100]
        : [230, 210]
      : {
          plot: [300, 220],
          triangle: [300, 200],
          fraction: [300, 85],
          pie: [220, 200],
          numberline: [300, 80],
          percent: [300, 85],
          ruler: [300, 55],
          protractor: [300, 145],
          compass: [200, 200],
          setsquare: [240, 180],
          timer: [180, 100]
        }[kind] || [280, 180];
    const svg = node('svg', {
      viewBox: '0 0 ' + size.join(' '),
      'aria-label': 'Live ' + names[kind] + ' preview'
    });
    const g = node('g');
    svg.append(g);
    renderMath(
      g,
      { id: 'draft-preview', w: size[0], h: size[1], color: options.color || '#303047', math: m },
      node
    );
    root.replaceChildren(svg);
  }
  return formComposer({
    draftKey: options.draftKey || (!old ? kind : ''),
    title: kind === 'compass' ? 'Construct an arc' : names[kind],
    fields,
    advanced,
    dock: options.dock ?? true,
    anchor: options.anchor,
    action: old ? 'Apply' : kind === 'timer' ? 'Start timer' : 'Insert',
    help:
      kind === 'plot'
        ? 'Up to 5 functions. Use x, powers (^), sin(x), cos(x), sqrt(x).'
        : kind === 'answer'
          ? 'Hidden visually; collaborators can still access shared data.'
          : '',
    preview,
    submit: (v) => done(parse(v))
  });
}
