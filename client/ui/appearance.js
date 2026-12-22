// UI enhancement layer; the original board and WebSocket synchronization are retained.
const $ = (id) => document.getElementById(id),
  svg = $('board'),
  panel = $('panel'),
  NS = 'http://www.w3.org/2000/svg';
const prefsKey = 'lesson-appearance-v10';
let pref = {
  accent: '#7955e8',
  tint: 29,
  pattern: 'grid',
  chrome: 'dark',
  canvas: 'light',
  performance: false,
  allowBring: true
};
try {
  Object.assign(pref, JSON.parse(localStorage.getItem(prefsKey) || '{}'));
} catch {}
const save = () => {
  try {
    localStorage.setItem(prefsKey, JSON.stringify(pref));
  } catch {}
};
const validColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
if (!validColor(pref.accent)) pref.accent = '#7955e8';
pref.tint = Math.max(0, Math.min(70, Number(pref.tint) || 0));
if (!['grid', 'dots', 'plain'].includes(pref.pattern)) pref.pattern = 'grid';
const create = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
function message(t) {
  let el = $('toast');
  el.textContent = t;
  el.style.display = 'block';
  clearTimeout(message.timer);
  message.timer = setTimeout(() => (el.style.display = 'none'), 3500);
}
const defs = svg.querySelector('defs'),
  pattern = $('grid'),
  gridline = $('gridline');
const gradient = create('radialGradient', { id: 'accentWash', cx: '92%', cy: '7%', r: '100%' }),
  s0 = create('stop', { offset: '0%' }),
  s1 = create('stop', { offset: '65%' }),
  s2 = create('stop', { offset: '100%' });
gradient.append(s0, s1, s2);
defs.append(gradient);
const wash = create('rect', {
  id: 'accentBackground',
  width: '100%',
  height: '100%',
  fill: 'url(#accentWash)',
  'pointer-events': 'none'
});
$('paper').after(wash);
// Low-contrast color at the paper edges, beneath the grid and all drawing.
const edgeTints = [
  ['peach', '0%', '0%', '#ff9156'],
  ['mint', '55%', '0%', '#60dfc1']
].map(([key, cx, cy, color]) => {
  const id = 'wash-' + key;
  const gradient = create('radialGradient', { id, cx, cy, r: '56%' });
  gradient.append(
    create('stop', { offset: '0%', 'stop-color': color }),
    create('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 })
  );
  defs.append(gradient);
  const layer = create('rect', {
    width: '100%',
    height: '70%',
    fill: 'url(#' + id + ')',
    'pointer-events': 'none'
  });
  wash.after(layer);
  return layer;
});
const minor = create('path', { fill: 'none', id: 'minorGrid' }),
  dotLayer = create('g', { id: 'dotGrid' });
pattern.append(minor, dotLayer);
pattern.setAttribute('width', 120);
pattern.setAttribute('height', 120);
gridline.setAttribute('d', 'M120 0H0V120');
minor.setAttribute('d', 'M24 0V120 M48 0V120 M72 0V120 M96 0V120 M0 24H120 M0 48H120 M0 72H120 M0 96H120');
for (let y = 0; y < 120; y += 24)
  for (let x = 0; x < 120; x += 24) dotLayer.append(create('circle', { cx: x + 12, cy: y + 12, r: '1.25' }));
function camera() {
  const m = $('world').transform.baseVal.consolidate()?.matrix;
  return { scale: m?.a || 1, ox: m?.e || 0, oy: m?.f || 0 };
}
function gridScale() {
  let { scale } = camera();
  scale = Math.max(0.15, scale);
  gridline.setAttribute('stroke-width', String(0.85 / scale));
  minor.setAttribute('stroke-width', String(0.55 / scale));
  minor.setAttribute('opacity', String(Math.min(0.65, Math.max(0, (scale - 0.3) * 1.3))));
  for (const c of dotLayer.children) c.setAttribute('r', String(Math.min(1.6, 0.8 / scale)));
}
new MutationObserver(gridScale).observe(pattern, { attributes: true, attributeFilter: ['patternTransform'] });
window.addEventListener('lesson-toggle-paper', () => {
  pref.canvas = pref.canvas === 'dark' ? 'light' : 'dark';
  pref.chrome = pref.canvas;
  appearance();
});
function appearance() {
  const wasDark = document.body.classList.contains('dark'),
    dark = pref.canvas === 'dark';
  document.documentElement.dataset.theme = pref.chrome;
  document.body.classList.toggle('dark', dark);
  document.body.classList.toggle('performance', !!pref.performance);
  document.documentElement.style.setProperty('--accent-custom', pref.accent);
  document.documentElement.style.setProperty('--purple', pref.accent);
  document.documentElement.style.setProperty('--paper', dark ? '#171820' : '#fafafd');
  const color = dark ? '#8b8ca5' : '#7b7c95';
  gridline.setAttribute('stroke', color);
  gridline.setAttribute('stroke-opacity', dark ? '.27' : '.22');
  minor.setAttribute('stroke', color);
  dotLayer.setAttribute('fill', color);
  dotLayer.setAttribute('opacity', dark ? '.5' : '.38');
  gridline.style.display = pref.pattern === 'grid' ? '' : 'none';
  minor.style.display = pref.pattern === 'grid' ? '' : 'none';
  dotLayer.style.display = pref.pattern === 'dots' ? '' : 'none';
  for (const [s, a] of [
    [s0, pref.tint / 100],
    [s1, pref.tint / 350],
    [s2, 0]
  ]) {
    s.setAttribute('stop-color', pref.accent);
    s.setAttribute('stop-opacity', a);
  }
  for (const layer of edgeTints) {
    layer.setAttribute('opacity', String(pref.tint / (dark ? 410 : 170)));
    layer.style.display = pref.performance || !pref.tint ? 'none' : '';
  }
  gridScale();
  save();
  if (wasDark !== dark) window.dispatchEvent(new Event('lesson-paper'));
}
appearance();
document.body.dataset.autoHide = String(!!pref.autoHide);
document.body.dataset.idleSeconds = String(pref.idleSeconds ?? 5);
// Add a small control extension to the same native socket. Existing transport keeps ownership of reconnects, ACKs and drawing messages.
let actor = null;
let lastBring = 0;
function control(m) {
  if (m?.kind !== 'navigate' || m.from === actor || (m.target && m.target !== actor) || !pref.allowBring)
    return;
  if (!Number.isFinite(m.x) || !Number.isFinite(m.y) || Math.abs(m.x) > 1e7 || Math.abs(m.y) > 1e7) return;
  if (m.frame) {
    window.dispatchEvent(new CustomEvent('lesson-visit', { detail: m.frame }));
    return;
  }
  window.dispatchEvent(new CustomEvent('lesson-move-viewport', { detail: m }));
  message('Moved to ' + (typeof m.name === 'string' ? m.name.slice(0, 40) : 'participant') + '’s cursor');
}
// Share the parsed transport message instead of patching the browser socket.
window.addEventListener('lesson-control', (e) => {
  actor = e.detail.actor;
  control(e.detail.message);
});
let lastPoint = null;
svg.addEventListener(
  'pointermove',
  (e) => {
    const c = camera();
    lastPoint = { x: (e.clientX - c.ox) / c.scale, y: (e.clientY - c.oy) / c.scale };
  },
  { passive: true }
);
window.addEventListener('lesson-show-frame', (e) => {
  e.detail.sent = bring(null, e.detail.id);
});
function bring(target = null, frame = null) {
  if (Date.now() - lastBring < 2000) {
    message('Please wait a moment before sending another request');
    return;
  }
  const c = camera(),
    p = lastPoint || { x: (innerWidth / 2 - c.ox) / c.scale, y: (innerHeight / 2 - c.oy) / c.scale };
  const detail = { data: { target, x: p.x, y: p.y, zoom: c.scale, frame }, sent: false };
  window.dispatchEvent(new CustomEvent('lesson-navigate', { detail }));
  if (!detail.sent) {
    message(
      detail.waiting
        ? 'Wait for this page to sync, then try again'
        : 'Connect to the board before bringing participants'
    );
    return false;
  }
  lastBring = Date.now();
  message(
    frame
      ? 'Page shown to online participants'
      : target
        ? 'Bring request sent'
        : 'Bring request sent to everyone online'
  );
  return true;
}
import { glyphUrl } from './icons.js';
function icon(el, n) {
  if (el.dataset.iconAsset === n) return;
  el.dataset.iconAsset = n;
  el.style.setProperty('--icon-image', glyphUrl(n));
  el.classList.add('asset-icon');
}
function setButtonIcon(id, n, label) {
  let b = $(id);
  if (!b) return;
  b.title = label;
  b.setAttribute('aria-label', label);
  if (!b.querySelector('.asset-icon')) {
    let s = document.createElement('span');
    s.className = 'asset-icon';
    icon(s, n);
    b.replaceChildren(s);
  }
}
function decorate() {
  const mapping = {
    select: ['mouse-pointer-2', 'Select / move object (Q)'],
    pen: ['pencil', 'Pen (P)'],
    eraser: ['eraser', 'Eraser (E)'],
    text: ['type', 'Text (T)'],
    latex: ['square-function', 'LaTeX (M)'],
    shapes: ['shapes', 'Shapes (S)'],
    line: ['minus', 'Line (L)'],
    arrow: ['arrow-right', 'Arrow (A)'],
    image: ['image', 'Image (I)'],
    sticky: ['sticky-note', 'Sticky note (N)'],
    pan: ['hand', 'Drag canvas (V / H / Space)'],
    extras: ['ellipsis', 'Math & teaching']
  };
  for (const b of $('tools').querySelectorAll('[data-tool]')) {
    const v = mapping[b.dataset.tool],
      g = b.querySelector('.glyph');
    if (!v || !g) continue;
    b.title = v[1];
    b.setAttribute('aria-label', v[1]);
    icon(g, v[0]);
    let l = b.querySelector('.toolname');
    if (l && b.dataset.tool === 'pan') l.textContent = 'Drag canvas';
  }
  const toggle =
    $('tools').querySelector('button.legacy-tool:not([data-tool])') ||
    (!$('tools').classList.contains('grouped-tools')
      ? $('tools').querySelector('button:not([data-tool])')
      : null);
  if (toggle && !toggle.querySelector('.asset-icon')) {
    let g = document.createElement('span');
    icon(g, 'panel-left');
    toggle.replaceChildren(g);
    toggle.title = 'Expand or collapse tools';
  }
  for (const [id, n, l] of [
    ['undo', 'undo-2', 'Undo (Ctrl+Z)'],
    ['redo', 'redo-2', 'Redo (Ctrl+Shift+Z)'],
    ['settings', 'gear', 'Settings'],
    ['participants', 'users', 'Participants'],
    ['full', 'maximize', 'Fullscreen']
  ])
    setButtonIcon(id, n, l);
  if (!$('bringAll')) {
    let b = document.createElement('button');
    b.id = 'bringAll';
    b.title = 'Bring everyone to your cursor (B)';
    b.setAttribute('aria-label', b.title);
    let s = document.createElement('span');
    icon(s, 'locate-fixed');
    b.append(s);
    b.onclick = () => bring();
    $('people').insertBefore(b, $('participants'));
  }
  for (const e of document.querySelectorAll('.glass')) e.classList.add('glass-card', 'lesson-glass');
}
export const viewportSharing = {
  bring,
  get allowed() {
    return pref.allowBring;
  },
  set allowed(value) {
    pref.allowBring = value;
    save();
  }
};
function setting(root, label, type, value, fn, attrs = {}) {
  let l = document.createElement('label'),
    s = document.createElement('span'),
    i = document.createElement(type === 'select' ? 'select' : 'input');
  s.textContent = label;
  l.append(s);
  if (type === 'select') {
    for (const [v, t] of attrs.options) {
      let o = document.createElement('option');
      o.value = v;
      o.textContent = t;
      i.append(o);
    }
    i.value = value;
  } else {
    i.type = type;
    Object.assign(i, attrs);
    if (type === 'checkbox') i.checked = value;
    else i.value = value;
  }
  let event = type === 'range' || type === 'color' ? 'input' : 'change';
  i.addEventListener(event, () =>
    fn(type === 'checkbox' ? i.checked : type === 'range' ? +i.value : i.value)
  );
  l.append(i);
  root.append(l);
  return i;
}
function extendPanel() {
  if (panel.hidden || panel.querySelector('#lesson-appearance')) return;
  const title = panel.querySelector('h3')?.textContent || '';
  if (title.includes('Board settings')) {
    const sec = document.createElement('section');
    sec.id = 'lesson-appearance';
    const h = document.createElement('h3');
    h.textContent = 'Appearance';
    sec.append(h);
    setting(sec, 'Accent color', 'color', pref.accent, (v) => {
      pref.accent = v;
      appearance();
    });
    setting(
      sec,
      'Background accent intensity',
      'range',
      pref.tint,
      (v) => {
        pref.tint = v;
        appearance();
      },
      { min: 0, max: 70 }
    );
    setting(
      sec,
      'Canvas pattern',
      'select',
      pref.pattern,
      (v) => {
        pref.pattern = v;
        appearance();
      },
      {
        options: [
          ['grid', 'Square grid'],
          ['dots', 'Dots'],
          ['plain', 'Plain']
        ]
      }
    );
    setting(
      sec,
      'Canvas theme',
      'select',
      pref.canvas,
      (v) => {
        pref.canvas = v;
        appearance();
      },
      {
        options: [
          ['light', 'Light'],
          ['dark', 'Dark']
        ]
      }
    );
    setting(
      sec,
      'Hide idle controls',
      'select',
      String(pref.idleSeconds ?? 5),
      (v) => {
        pref.idleSeconds = Number(v);
        save();
        document.body.dataset.idleSeconds = v;
        window.dispatchEvent(new Event('lesson-idle-change'));
      },
      {
        options: [
          ['3', 'After 3 seconds'],
          ['5', 'After 5 seconds'],
          ['10', 'After 10 seconds'],
          ['0', 'Never']
        ]
      }
    );
    setting(sec, 'Auto-hide tools when drawing', 'checkbox', !!pref.autoHide, (v) => {
      pref.autoHide = v;
      save();
      document.body.dataset.autoHide = String(v);
      window.dispatchEvent(new CustomEvent('lesson-dock-auto', { detail: v }));
    });
    setting(
      sec,
      'Glass theme',
      'select',
      pref.chrome,
      (v) => {
        pref.chrome = v;
        appearance();
      },
      {
        options: [
          ['light', 'Light glass'],
          ['dark', 'Dark glass']
        ]
      }
    );
    setting(sec, 'Performance mode (less blur)', 'checkbox', pref.performance, (v) => {
      pref.performance = v;
      appearance();
    });
    const help = document.createElement('p');
    help.className = 'muted';
    help.textContent =
      'P Pen · V Drag canvas · Q Select · E Eraser · T Text · M Math · S Shapes · L Line · A Arrow · I Image · N Sticky · B Bring everyone';
    sec.append(help);
    panel.insertBefore(sec, panel.children[2] || null);
    for (const l of panel.querySelectorAll('label'))
      if (!sec.contains(l) && l.textContent.trim() === 'Dark canvas') l.style.display = 'none';
  }
}
new MutationObserver(extendPanel).observe(panel, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['hidden']
});
window.addEventListener(
  'keydown',
  (e) => {
    if (
      document.body.dataset.toolPalette ||
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.repeat ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) ||
      e.target?.isContentEditable ||
      document.querySelector('dialog[open]')
    )
      return;
    const k = e.key.toLowerCase();
    if (k === 'v' || k === 'q' || k === 'b') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (k === 'b') bring();
      else
        $('tools')
          .querySelector('[data-tool="' + (k === 'v' ? 'pan' : 'select') + '"]')
          ?.click();
    }
  },
  true
);
try {
  await import('../collaboration/connection-ui.js');
  decorate();
  extendPanel();
  gridScale();
} catch (e) {
  $('status').textContent = 'Board could not load';
  console.error(e);
}
