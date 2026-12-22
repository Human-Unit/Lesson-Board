import { createOperations } from './operations.js';
import { createMinimap } from '../ui/minimap.js';
import { createCursorLayer } from '../rendering/cursors.js';
import { download, exportPNG } from '../storage/download.js';
import { shapeTypes } from '../../shared/shapes.js';
import { formula } from '../rendering/formula.js';
import { decodeImage } from '../storage/image.js';
import { installBoardLibrary } from '../classroom/board-library.js';
import { mountParticipants } from '../classroom/participants.js';
import { editNote, layoutNote } from '../tools/sticky.js';
import { openGifPicker } from '../tools/gif-picker.js';
import { objectName, selectionFor, objectsAt } from './object-selection.js';
import { createBoardMenu } from '../ui/board-menu.js';
import {
  lessonPages,
  nextPageOrder,
  moveLessonPage,
  mountLessonPages,
  pageTitle
} from '../classroom/lesson-pages.js';
import { cameraMotion, motionEnabled } from '../ui/interface-motion.js';
import { overlaps, trailBounds, viewport, contains } from './scene.js';
import { localStore } from '../storage/local-store.js';
import { readBackup, copyShapes } from '../storage/backup.js';
import { displayInk, sourceInk, setInk } from '../rendering/ink.js';
import { shadeAt, alignment, splitInk, fitBounds, placeFree } from './workspace.js';
import { stamp } from './history.js';
import { newer } from '../../shared/versions.js';
import { transport } from '../collaboration/sync.js';
import { installToolPalette } from '../tools/tool-palette.js';
import { installTouch, mobileLayout } from '../ui/touch-controls.js';
import {
  angleDegrees,
  angleLayout,
  angleFromPoint,
  angleFromDrag,
  localPoint,
  compareBoardShapes,
  fractionForm
} from '../tools/geometry-tools.js';
let angleDefault = 60,
  angleDraft = null,
  hiddenDraftNode = null;
let activeNote = null,
  palette = null,
  mobileSelection = null,
  mobileInspectorOpen = false;
import {
  plotPalette,
  normalizeMath,
  recognizeStroke,
  timerText,
  names as mathNames
} from '../tools/math-tools.js';
import { mathDialog, saveLesson, listLessons, deleteLesson } from '../classroom/lesson-tools.js';
import {
  createPreviewLayer,
  node,
  renderShape,
  gifCreditText,
  validColor
} from '../rendering/svg-renderer.js';
import { boardStatus } from '../collaboration/board-status.js';
import {
  showComposer,
  closeComposer,
  composerOpen,
  formComposer,
  saveFont,
  lastFont,
  previewSurface,
  sameVersion
} from '../ui/composer.js';
const $ = (id) => document.getElementById(id),
  svg = $('board'),
  world = $('world'),
  live = $('live'),
  over = $('selection'),
  cursors = $('cursors'),
  uuid = () => crypto.randomUUID(),
  clone = (v) => JSON.parse(JSON.stringify(v));
const ls = (k, d = '') => {
    try {
      return localStorage.getItem(k) || d;
    } catch {
      return d;
    }
  },
  put = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  };
let params = new URLSearchParams(location.search),
  room = params.get('room');
const requestedBoard = params.get('board'),
  validBoard = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s || '');
const boardId = validBoard(requestedBoard) ? requestedBoard : null;
const validRoom = (s) => /^[a-zA-Z0-9-]{20,80}$/.test(s || '');
if (boardId) room = 'board-' + boardId;
else if (requestedBoard !== null) room = 'invalid-' + uuid();
else {
  if (!validRoom(room)) {
    room = ls('lesson-last-room');
    if (!validRoom(room)) room = uuid();
    params.set('room', room);
    history.replaceState(null, '', '?' + params);
  }
  put('lesson-last-room', room);
}
const key = 'lesson-board-v5:' + room,
  actor = uuid(),
  colors = ['#7350e3', '#009b76', '#2563eb', '#e55b34', '#d33f85', '#1497ac', '#9d7720'];
let name = ls('lesson-board-guest-name', 'Guest ' + actor.slice(0, 4).toUpperCase()),
  color = colors[parseInt(actor.slice(0, 2), 16) % colors.length],
  clock = 0,
  records = new Map(),
  remote = new Map(),
  ghosts = new Map(),
  selected = null,
  drag = null,
  tool = 'pen',
  shapeTool = 'rect',
  scale = 1,
  ox = 0,
  oy = 0,
  space = false,
  grid = true,
  snap = false,
  editor = null,
  mouse = { x: 330, y: 230 },
  panelMode = null,
  net = null,
  storage = 'Opening storage',
  connection = { peers: 0, relays: 0, links: 0 },
  drawFrame = 0,
  mainDirty = true;
let sortedShapes = null,
  paintedArea = null;
const pageChanges = new Map();
let selectedSet = new Set(),
  followId = null,
  recognition = ls('lesson-auto-shapes') === '1',
  objectNodes = new Map(),
  laserTimer = null,
  laserId = null,
  localLaser = null,
  boardClipboard = [];
const tools = [
  ['select', '↖', 'Select', 'V'],
  ['pen', '✎', 'Pen', 'P'],
  ['eraser', '◇', 'Eraser', 'E'],
  ['text', 'T', 'Text', 'T'],
  ['latex', '√x', 'LaTeX', 'M'],
  ['shapes', '▱', 'Shapes', 'S'],
  ['line', '╱', 'Line', 'L'],
  ['arrow', '→', 'Arrow', 'A'],
  ['image', '▧', 'Image', 'I'],
  ['sticky', '▤', 'Sticky', 'N'],
  ['pan', '✥', 'Pan', 'H'],
  ['extras', '⋯', 'Math & teaching', '']
];
function toast(t) {
  $('toast').textContent = t;
  $('toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($('toast').style.display = 'none'), 4000);
}
let network = {},
  participantsView = null;
const session = document.documentElement.hasAttribute('data-classroom')
  ? (await import('../classroom/lesson-session.js')).lessonSession(boardId, (id) => {
      followId = id || null;
      updateFollowStatus();
    })
  : null;
window.addEventListener('lesson-network', (e) => {
  network = e.detail;
  status();
});
function status() {
  const label = boardStatus({
    network,
    connection,
    storage,
    peers: remote.size,
    invalidBoard: requestedBoard !== null && !boardId
  });
  session?.update(network, label);
  participantsView?.updateStatus(network, label);
  if ($('status').textContent !== label) $('status').textContent = label;
  $('status').title = label + ' · ' + storage;
}
function valid(s) {
  return (
    s &&
    shapeTypes.includes(s.type) &&
    typeof s.id === 'string' &&
    [s.x, s.y, s.w, s.h].every(Number.isFinite) &&
    s.w > 0 &&
    s.h > 0 &&
    Math.max(Math.abs(s.x), Math.abs(s.y), s.w, s.h) < 1e7 &&
    (!s.src || (typeof s.src === 'string' && s.src.length < 4500000)) &&
    (!s.points ||
      (Array.isArray(s.points) &&
        s.points.length <= 20000 &&
        s.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))))
  );
}
function accept(r, persist = true) {
  if (
    !r ||
    typeof r.id !== 'string' ||
    typeof r.actor !== 'string' ||
    !Number.isSafeInteger(r.clock) ||
    r.clock < 0 ||
    (!r.deleted && (!valid(r.shape) || r.shape.id !== r.id))
  )
    return false;
  clock = Math.max(clock, r.clock);
  const previous = records.get(r.id);
  if (!newer(r, previous)) return false;
  markEffect(previous, r);
  if (!pageChanges.has(r.id)) pageChanges.set(r.id, previous?.shape);
  records.set(r.id, r);
  sortedShapes = null;
  if (persist) disk.queue(r);
  ghosts.delete(r.id);
  return true;
}
const disk = localStore({
  room,
  actor,
  records,
  accept,
  onStatus: (text) => {
    storage = text;
    status();
  }
});
let frameList = [],
  frameSource = null,
  activeFrame = null,
  returnView = null;
function profile() {
  return {
    kind: 'presence',
    id: actor,
    name,
    color,
    x: mouse.x,
    y: mouse.y,
    camera: {
      x: (innerWidth / 2 - ox) / scale,
      y: (innerHeight / 2 - oy) / scale,
      zoom: scale,
      frame: activeFrame
    }
  };
}
function receive(m) {
  let changed = false;
  if (m.kind === 'ops' && Array.isArray(m.records)) for (const r of m.records) changed = accept(r) || changed;
  if (m.kind === 'op') changed = accept(m.record);
  if (changed) {
    if (panelMode === 'properties' && selected && !panel.contains(document.activeElement)) renderPanel();
    draw();
  }
  if (
    m.kind === 'presence' &&
    m.id === m.from &&
    m.id !== actor &&
    typeof m.name === 'string' &&
    validColor(m.color) &&
    Number.isFinite(m.x) &&
    Number.isFinite(m.y)
  ) {
    let fresh = remote.get(m.id)?.name !== m.name || remote.get(m.id)?.color !== m.color;
    remote.set(m.id, { ...m, name: m.name.slice(0, 40), seen: Date.now() });
    if (!drawFrame) paintCursors(remote, { scale, ox, oy });
    if (fresh) present();
    if (
      followId === m.id &&
      m.camera &&
      Number.isFinite(m.camera.x) &&
      Number.isFinite(m.camera.y) &&
      Number.isFinite(m.camera.zoom)
    ) {
      const frame = records.get(m.camera.frame)?.shape;
      if (frame?.type === 'frame' && !frame.math) {
        fit(frame, true);
        return;
      }
      activeFrame = null;
      const z = Math.max(0.15, Math.min(5, m.camera.zoom));
      const next = { scale: z, ox: innerWidth / 2 - m.camera.x * z, oy: innerHeight / 2 - m.camera.y * z };
      const target = camera.target();
      if (
        Math.abs(target.scale - z) > 0.001 ||
        Math.abs(target.ox - next.ox) > 1 ||
        Math.abs(target.oy - next.oy) > 1
      )
        camera.travel(next, 140);
    }
  }
  if (m.kind === 'preview' && valid(m.shape) && m.shape.points?.length <= 1000 && !records.has(m.shape.id)) {
    ghosts.set(m.shape.id, { shape: m.shape, seen: Date.now() });
    if (m.shape.laser) {
      const id = m.shape.id,
        at = Date.now();
      setTimeout(() => {
        if ((ghosts.get(id)?.seen || Infinity) <= at) {
          ghosts.delete(id);
          draw(false);
        }
      }, 1000);
    }
    draw(false);
  }
  if (m.kind === 'leave') {
    remote.delete(m.from);
    if (followId === m.from) {
      followId = null;
      updateFollowStatus();
    }
    present();
    draw(false);
  }
}
function present() {
  $('avatars').replaceChildren(
    ...[{ id: actor, name, color }, ...remote.values()].slice(0, 6).map((p) => {
      let a = document.createElement('span');
      a.className = 'avatar';
      a.style.background = p.color;
      a.title = p.name;
      a.textContent = p.name.slice(0, 2).toUpperCase();
      return a;
    })
  );
  status();
  participantsView?.updateRoster(remote, followId);
}
setInterval(() => {
  for (const [k, p] of remote)
    if (Date.now() - p.seen > 22000) {
      remote.delete(k);
      if (followId === k) {
        followId = null;
        updateFollowStatus();
      }
    }
  for (const [k, p] of ghosts) if (Date.now() - p.seen > 4000) ghosts.delete(k);
  present();
  draw(false);
}, 2000);
const operations = createOperations({
  records,
  actor,
  session,
  transport: () => net,
  nextClock: () => ++clock,
  accept,
  clone,
  toast,
  draw,
  resetSelection() {
    selected = null;
    selectedSet.clear();
    if (panelMode === 'properties') panelMode = null;
    renderPanel();
  }
});
const { op, batchOps } = operations;
function current() {
  let r = records.get(selected);
  return r && !r.deleted ? r.shape : null;
}
function shapes() {
  return (sortedShapes ??= [...records.values()]
    .filter((r) => !r.deleted && r.shape)
    .sort((a, b) => compareBoardShapes(a.shape, b.shape))
    .map((r) => r.shape));
}
const camera = cameraMotion(
  () => ({ scale, ox, oy }),
  (position, final) => {
    ({ scale, ox, oy } = position);
    view(final);
  }
);
const minimap = createMinimap({
  shapes,
  viewport: () => ({ ox, oy, scale }),
  center(x, y) {
    followId = null;
    activeFrame = null;
    camera.travel({ scale, ox: innerWidth / 2 - x * scale, oy: innerHeight / 2 - y * scale });
  },
  onToggle() {
    if (panelMode === 'extras') renderPanel();
  }
});
function view(final = true) {
  activeNote?.position();
  if (paintedArea && !contains(paintedArea, viewport(ox, oy, scale, innerWidth, innerHeight, 42)))
    mainDirty = true;
  const transform = 'translate(' + ox + ' ' + oy + ') scale(' + scale + ')';
  for (const layer of [world, live, over, effects]) layer.setAttribute('transform', transform);
  $('grid').setAttribute('patternTransform', transform);
  draw(false);
  if (final) {
    updateFrameBar();
    updateFollowStatus();
    minimap.schedule();
    if (!followId) net?.cursor(profile());
  }
  const zoomLabel = Math.round(scale * 100) + '%';
  if ($('reset').textContent !== zoomLabel) $('reset').textContent = zoomLabel;
}
window.addEventListener('lesson-paper', () => {
  // Invalidate cached SVG, never edit the shared records or undo history.
  for (const item of objectNodes.values()) item.shape = null;
  quickShape = null;
  previews.invalidate();
  draw();
});
const previews = createPreviewLayer(live);

function addGifSource(s) {
  const credit = gifCreditText(s);
  if (!credit) return;
  const title = typeof s.gifCredit.title === 'string' ? s.gifCredit.title.slice(0, 180) : '';
  note([title, credit].filter(Boolean).join(' · '));
  try {
    const url = new URL(s.gifCredit.source);
    if (url.origin !== 'https://commons.wikimedia.org' || !url.pathname.startsWith('/wiki/File:')) return;
    const link = document.createElement('a');
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'GIF source and license';
    panel.append(link);
  } catch {}
}

const paintCursors = createCursorLayer(cursors);
const effects = node('g', { id: 'canvas-effects', 'pointer-events': 'none', 'aria-hidden': 'true' });
world.after(effects);
const pendingEffects = new Set(),
  retiring = new Map();

function markEffect(before, after) {
  const shape = after.deleted ? before?.shape : after.shape;
  if (!net || network.initialSync || !shape || ['pen', 'eraser'].includes(shape.type) || !motionEnabled())
    return;
  if ((after.deleted || !before || before.deleted) && pendingEffects.size < 24) pendingEffects.add(after.id);
}

function removeAnimatedShape(id, el) {
  el.remove();
  if (!pendingEffects.has(id) || !records.get(id)?.deleted || retiring.size >= 24 || !motionEnabled()) return;
  el.removeAttribute('data-id');
  effects.append(el);
  retiring.set(id, el);
  const animation = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out' });
  const finish = () => {
    el.remove();
    if (retiring.get(id) === el) retiring.delete(id);
  };
  animation.onfinish = finish;
  animation.oncancel = finish;
}
function draw(dirty = true) {
  mainDirty = mainDirty || dirty;
  if (drawFrame) return;
  drawFrame = requestAnimationFrame(() => {
    drawFrame = 0;
    if (mainDirty) {
      updateWorld();
      mainDirty = false;
    }
    const draft = drag?.preview || angleDraft?.shape;
    const nextHidden = draft ? objectNodes.get(draft.id)?.el : null;
    if (hiddenDraftNode !== nextHidden) {
      if (hiddenDraftNode) hiddenDraftNode.style.visibility = '';
      if (nextHidden) nextHidden.style.visibility = 'hidden';
      hiddenDraftNode = nextHidden || null;
    }
    previews.render(draft, ghosts, localLaser);
    over.replaceChildren();
    if (drag?.rub) {
      const p = drag.rub.at(-1);
      over.append(
        node('polyline', {
          points: drag.rub.map((q) => q.x + ',' + q.y).join(' '),
          stroke: 'var(--paper)',
          'stroke-width': drag.radius * 2,
          fill: 'none',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          opacity: 0.8
        }),
        node('circle', {
          cx: p.x,
          cy: p.y,
          r: drag.radius,
          fill: 'none',
          stroke: '#738599',
          'stroke-width': 1 / scale
        })
      );
    }
    for (const { axis, guide } of drag?.guides || []) {
      const a = axis === 'x';
      over.append(
        node('line', {
          x1: a ? guide : -ox / scale,
          x2: a ? guide : (innerWidth - ox) / scale,
          y1: a ? -oy / scale : guide,
          y2: a ? (innerHeight - oy) / scale : guide,
          stroke: '#188e93',
          'stroke-width': 1 / scale,
          'stroke-dasharray': '5 4'
        })
      );
    }
    let s = draft?.id === selected ? draft : current();
    for (const id of selectedSet) {
      if (id === selected) continue;
      const r = records.get(id);
      if (r && !r.deleted) {
        const q = r.shape;
        over.append(
          node('rect', {
            x: q.x - 4,
            y: q.y - 4,
            width: q.w + 8,
            height: q.h + 8,
            stroke: '#5278bd',
            fill: 'none',
            'stroke-dasharray': '4 3',
            'stroke-width': 1.3 / scale,
            'pointer-events': 'none'
          })
        );
      }
    }
    if (s) {
      let g = node('g', {
        transform:
          'translate(' + s.x + ' ' + s.y + ') rotate(' + (s.rot || 0) + ' ' + s.w / 2 + ' ' + s.h / 2 + ')'
      });
      g.append(
        node('rect', {
          x: -4,
          y: -4,
          width: s.w + 8,
          height: s.h + 8,
          stroke: '#7955e8',
          fill: 'none',
          'stroke-dasharray': '5 3',
          'stroke-width': 1.5 / scale,
          'pointer-events': 'none'
        })
      );
      if (!s.locked) {
        g.append(
          node('circle', {
            cx: s.w,
            cy: s.h,
            r: (mobileLayout() ? 11 : 6) / scale,
            fill: 'white',
            stroke: '#7955e8',
            'stroke-width': 2 / scale,
            'data-resize': '1'
          })
        );
        if (s.type === 'angle') {
          const l = angleLayout(s.w, s.h, s.angle ?? 60);
          g.append(
            node('circle', {
              cx: l.ray[0],
              cy: l.ray[1],
              r: (mobileLayout() ? 12 : 7) / scale,
              fill: 'white',
              stroke: '#5278bd',
              'stroke-width': 2 / scale,
              'data-angle-handle': '1',
              cursor: 'grab'
            })
          );
        }
        if (s.math?.kind === 'protractor' || (s.math?.kind === 'compass' && s.math.radius)) {
          const compass = s.math.kind === 'compass',
            angle = ((compass ? s.math.sweep : s.math.angle) * Math.PI) / 180;
          const r = compass ? s.w / 2 - 1 : Math.min(s.w / 2, s.h * 0.9) * 0.94;
          const cy = compass ? s.h / 2 : s.h * 0.94;
          const handle = (cx, y, kind) =>
            g.append(
              node('circle', {
                cx,
                cy: y,
                r: (mobileLayout() ? 11 : 6) / scale,
                fill: 'white',
                stroke: '#2c7086',
                'stroke-width': 2 / scale,
                'data-measure': kind,
                cursor: 'grab'
              })
            );
          handle(s.w / 2 + r * Math.cos(angle), cy - r * Math.sin(angle), 'sweep');
          if (compass) handle(s.w / 2, cy, 'radius');
          const label = compass ? 'r ' + s.math.radius + '  ·  ' + s.math.sweep + '°' : '';
          if (label)
            g.append(
              node(
                'text',
                {
                  x: s.w / 2,
                  y: -10 / scale,
                  'text-anchor': 'middle',
                  fill: displayInk(s.color),
                  'font-size': 13 / scale
                },
                label
              )
            );
        }
        if (s.math?.kind === 'triangle' && normalizeMath(s.math))
          for (const [i, p] of normalizeMath(s.math).vertices.entries())
            g.append(
              node('circle', {
                cx: p[0] * s.w,
                cy: p[1] * s.h,
                r: (mobileLayout() ? 12 : 7) / scale,
                fill: 'white',
                stroke: '#5278bd',
                'stroke-width': 2 / scale,
                'data-vertex': i
              })
            );
      }
      if (mobileLayout()) {
        for (const handle of g.querySelectorAll(
          'circle[data-resize],circle[data-measure],circle[data-angle-handle],circle[data-vertex]'
        )) {
          const hit = handle.cloneNode(false);
          hit.setAttribute('r', 19 / scale);
          hit.setAttribute('fill', 'transparent');
          hit.setAttribute('stroke', 'none');
          g.prepend(hit);
        }
      }
      over.append(g);
    }
    quickEdits(current());
    paintCursors(remote, { scale, ox, oy });
    $('undo').disabled = !operations.canUndo;
    $('redo').disabled = !operations.canRedo;
  });
}
function choose(t, fromPalette = false) {
  if (composerOpen() && t !== 'extras') closeComposer();
  if (t === 'extras' && palette) {
    palette.open('all');
    return;
  }
  if (t === 'extras') {
    panelMode = panelMode === 'extras' ? null : 'extras';
    renderPanel();
    return;
  }
  tool = t;
  if (t !== 'select') {
    angleDraft = null;
    selected = null;
    selectedSet.clear();
    if (panelMode === 'properties') {
      panelMode = null;
      renderPanel();
    }
    draw(false);
  }
  for (const b of $('tools').querySelectorAll('[data-tool]')) {
    if (b.dataset.tool === 'extras')
      b.dataset.extraTool = ['laser', 'highlighter', 'objecteraser'].includes(t) ? t : '';
    b.classList.toggle(
      'active',
      b.dataset.tool === t ||
        (b.dataset.tool === 'extras' && ['laser', 'highlighter', 'objecteraser'].includes(t))
    );
  }
  svg.style.cursor =
    t === 'select' ? 'default' : t === 'pan' ? 'grab' : t === 'objecteraser' ? 'cell' : 'crosshair';
  if (t === 'image') $('file').click();
  if (t === 'shapes' && !fromPalette) {
    if (palette) palette.open('geometry');
    else {
      panelMode = 'shapes';
      renderPanel();
    }
  }
  palette?.setTool(t, shapeTool);
}
let toggle = document.createElement('button');
toggle.textContent = '☰';
toggle.title = 'Expand toolbar';
toggle.onclick = () => $('tools').classList.toggle('expanded');
$('tools').append(toggle);
for (const [t, g, n, k] of tools) {
  let b = document.createElement('button'),
    a = document.createElement('span'),
    l = document.createElement('span');
  b.dataset.tool = t;
  b.title = n + ' (' + k + ')';
  a.className = 'glyph';
  a.textContent = g;
  l.className = 'toolname';
  l.textContent = n;
  b.append(a, l);
  b.onclick = () => choose(t);
  $('tools').append(b);
}
function point(e) {
  let x = (e.clientX - ox) / scale,
    y = (e.clientY - oy) / scale;
  return { x: snap ? Math.round(x / 24) * 24 : x, y: snap ? Math.round(y / 24) * 24 : y };
}
function fresh(t, p) {
  return {
    id: uuid(),
    type: t,
    x: p.x,
    y: p.y,
    w: 1,
    h: 1,
    color: sourceInk($('color')),
    width: +$('width').value,
    rot: 0,
    order: Date.now()
  };
}
function size(s, p, a, shift) {
  let dx = p.x - a.x,
    dy = p.y - a.y;
  if (shift || ['circle', 'square'].includes(s.type)) {
    let d = Math.max(Math.abs(dx), Math.abs(dy));
    dx = (dx < 0 ? -1 : 1) * d;
    dy = (dy < 0 ? -1 : 1) * d;
  }
  s.x = Math.min(a.x, a.x + dx);
  s.y = Math.min(a.y, a.y + dy);
  s.w = Math.max(1, Math.abs(dx));
  s.h = Math.max(1, Math.abs(dy));
  s.fx = dx < 0;
  s.fy = dy < 0;
}
const finishInk = () => document.body.classList.remove('inking');
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'])
  window.addEventListener(type, finishInk, true);
svg.addEventListener(
  'pointerdown',
  () => {
    if (camera.cancel()) view();
  },
  true
);
installTouch(svg, {
  camera: () => ({ scale, ox, oy }),
  apply: (c) => {
    followId = null;
    activeFrame = null;
    ({ scale, ox, oy } = c);
    view();
  },
  cancel: () => {
    finishInk();
    if (drag?.erase && !drag.touch) finishErase(drag);
    if (drag?.touch) clearTouchErase(drag);
    drag = null;
    angleDraft = null;
    localLaser = null;
    draw();
  }
});
svg.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 && e.button !== 1) return;
  if (drag) return;
  let p = point(e);
  if (session?.readOnly || space || tool === 'pan' || e.button === 1) {
    followId = null;
    activeFrame = null;
    drag = { pan: true, x: e.clientX, y: e.clientY, ox, oy };
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (
    document.body.dataset.autoHide === 'true' &&
    ['pen', 'highlighter', 'eraser', 'objecteraser', 'line', 'arrow', 'shapes'].includes(tool)
  ) {
    window.dispatchEvent(new Event('lesson-drawing-start'));
  }
  if (tool === 'eraser') {
    drag = { rub: [p], radius: 2 * Number($('width').value) };
    svg.setPointerCapture(e.pointerId);
    draw(false);
    return;
  }
  if (tool === 'objecteraser') {
    drag = { erase: true, erased: [], touch: e.pointerType === 'touch', hits: new Set() };
    eraseAt(e);
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (tool === 'laser') {
    laserId = uuid();
    laserAt(p);
    drag = { laser: true };
    svg.setPointerCapture(e.pointerId);
    return;
  }
  if (tool === 'select') {
    const cur = current();
    if (e.target.dataset.measure && cur && !cur.locked) {
      drag = {
        mode: e.target.dataset.measure,
        start: p,
        original: clone(cur),
        version: records.get(cur.id),
        preview: clone(cur)
      };
    } else if (e.target.dataset.angleHandle && cur && !cur.locked && cur.type === 'angle')
      drag = {
        mode: 'angle-edit',
        start: p,
        original: clone(cur),
        version: records.get(cur.id),
        preview: clone(cur)
      };
    else if (e.target.dataset.vertex !== undefined && cur && !cur.locked && cur.math?.kind === 'triangle')
      drag = {
        mode: 'vertex',
        version: records.get(cur.id),
        vertex: +e.target.dataset.vertex,
        start: p,
        original: clone(cur),
        preview: clone(cur)
      };
    else if (e.target.dataset.resize && cur && !cur.locked)
      drag = {
        mode: 'resize',
        version: records.get(cur.id),
        start: p,
        original: clone(cur),
        preview: clone(cur)
      };
    else {
      hitStack = pickObjects(e);
      const hit = hitStack[0] || null;
      if (e.shiftKey) {
        if (hit) {
          if (selectedSet.has(hit)) selectedSet.delete(hit);
          else selectedSet.add(hit);
        }
        selected = selectedSet.has(hit) ? hit : [...selectedSet].at(-1) || null;
        drag = null;
      } else {
        if (!hit || !selectedSet.has(hit) || e.altKey) selectHit(hit, e.altKey);
        else selected = hit;
        let c = current();
        drag =
          c && !c.locked
            ? {
                mode: 'move',
                version: records.get(c.id),
                canShade: cur === c && selectedSet.size === 1 && ['fraction', 'pie'].includes(c.math?.kind),
                start: p,
                original: clone(c),
                preview: clone(c),
                members: [...selectedSet]
                  .filter((id) => id !== selected)
                  .map((id) => records.get(id)?.shape)
                  .filter((x) => x && !x.locked)
              }
            : null;
      }
    }
    panelMode = selected ? 'properties' : null;
    renderPanel();
    draw();
    if (drag) svg.setPointerCapture(e.pointerId);
    return;
  }
  if (['text', 'latex', 'sticky'].includes(tool)) {
    if (tool === 'sticky') e.preventDefault();
    if (e.pointerType === 'touch') {
      drag = { tap: true, type: tool, start: p, x: e.clientX, y: e.clientY };
      svg.setPointerCapture(e.pointerId);
    } else openEditor(tool, p);
    return;
  }
  if (tool === 'image') return;
  let t = tool === 'shapes' ? shapeTool : tool === 'highlighter' ? 'pen' : tool,
    s = fresh(t, p);
  selected = null;
  selectedSet.clear();
  if (t === 'angle') {
    const w = 240,
      h = 140;
    Object.assign(s, { x: p.x - w / 2, y: p.y - h * 0.88, w, h, angle: angleDefault });
  }
  if (t === 'frame') {
    s.label = 'Frame';
    s.pageOrder = nextPageOrder(lessonPages(shapes()));
    s.order = Math.min(0, ...shapes().map((q) => q.order || 0)) - 1;
  }
  if (tool === 'highlighter') s.highlighter = true;
  if (['pen', 'eraser'].includes(t)) {
    s.points = [
      [0, 0],
      [0.1, 0.1]
    ];
    if (e.pointerType === 'pen' && tool === 'pen') s.pressures = [e.pressure || 0.5, e.pressure || 0.5];
  }
  drag = { mode: 'draw', start: p, preview: s };
  if (s.points) {
    mouse = p;
    net?.cursor({ kind: 'preview', shape: s });
  }
  svg.setPointerCapture(e.pointerId);
  draw(false);
});
svg.addEventListener('pointermove', (e) => {
  mouse = { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
  if (!drag?.laser && !drag?.preview?.points && !drag?.pan) net?.cursor({ kind: 'presence' });
  if (!drag) return;
  if (mobileLayout() && (drag.preview?.points || drag.rub || drag.erase))
    document.body.classList.add('inking');
  if (drag.rub) {
    const start = drag.rub.at(-1),
      end = point(e),
      dx = end.x - start.x,
      dy = end.y - start.y;
    const n = Math.min(2000, Math.ceil(Math.hypot(dx, dy) / drag.radius));
    for (let i = 1; i <= n; i++) drag.rub.push({ x: start.x + (dx * i) / n, y: start.y + (dy * i) / n });
    draw(false);
    return;
  }
  if (drag.tap) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 12) drag.moved = true;
    return;
  }
  if (drag.erase) {
    eraseAt(e);
    return;
  }
  if (drag.laser) {
    laserAt(point(e));
    return;
  }
  if (drag.pan) {
    ox = drag.ox + e.clientX - drag.x;
    oy = drag.oy + e.clientY - drag.y;
    view();
    return;
  }
  let p = point(e),
    d = drag,
    s = d.preview;
  if (d.mode === 'radius') {
    const cx = d.original.x + d.original.w / 2,
      cy = d.original.y + d.original.h / 2;
    const radius = Math.max(10, Math.min(1000, Math.round(Math.hypot(p.x - cx, p.y - cy))));
    s.x = cx - radius - 1;
    s.y = cy - radius - 1;
    s.w = s.h = 2 * radius + 2;
    s.math.radius = radius;
  } else if (d.mode === 'sweep') {
    const q = localPoint(s, p),
      cx = s.w / 2;
    if (s.math.kind === 'compass') {
      let a = (Math.atan2(s.h / 2 - q.y, q.x - cx) * 180) / Math.PI;
      if (a <= 0) a += 360;
      s.math.sweep = Math.max(1, e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a));
    } else s.math.angle = Math.max(5, Math.min(175, angleFromPoint(q.x, q.y, cx, s.h * 0.94, e.shiftKey)));
  } else if (d.mode === 'angle-edit') {
    const q = localPoint(s, p),
      l = angleLayout(s.w, s.h, s.angle ?? 60);
    s.angle = angleFromPoint(q.x, q.y, l.cx, l.cy, e.shiftKey);
    updateAngleReadout(s.angle);
  } else if (d.mode === 'draw' && s.type === 'angle') {
    if (Math.hypot(p.x - d.start.x, p.y - d.start.y) > 4 / scale)
      Object.assign(s, angleFromDrag(d.start, p, e.shiftKey));
  } else if (d.mode === 'move') {
    s.x = d.original.x + p.x - d.start.x;
    s.y = d.original.y + p.y - d.start.y;
    if (!d.neighbors)
      d.neighbors = shapes().filter((q) => !selectedSet.has(q.id) && q.id !== s.id && q.type !== 'pen');
    d.guides = e.altKey || snap ? [] : alignment(s, d.neighbors, 5 / scale);
  } else if (d.mode === 'vertex') {
    const a = ((s.rot || 0) * Math.PI) / 180,
      cx = s.x + s.w / 2,
      cy = s.y + s.h / 2,
      dx = p.x - cx,
      dy = p.y - cy;
    const x = (dx * Math.cos(a) + dy * Math.sin(a) + s.w / 2) / s.w,
      y = (-dx * Math.sin(a) + dy * Math.cos(a) + s.h / 2) / s.h;
    s.math.vertices[d.vertex] = [Math.max(0.03, Math.min(0.97, x)), Math.max(0.03, Math.min(0.97, y))];
  } else if (d.mode === 'resize') {
    const a = localPoint(d.original, p),
      b = localPoint(d.original, d.start);
    s.w = Math.max(8, d.original.w + a.x - b.x);
    s.h = Math.max(8, d.original.h + a.y - b.y);
    if (e.shiftKey || ['circle', 'square'].includes(s.type)) s.h = s.w;
    if (s.math?.kind === 'compass' && s.math.radius) {
      s.w = s.h = Math.max(22, Math.min(2002, s.w));
      s.math.radius = (s.w - 2) / 2;
    }
    if (s.points)
      s.points = d.original.points.map((q) => [(q[0] * s.w) / d.original.w, (q[1] * s.h) / d.original.h]);
  } else if (s.points) {
    let last = s.points.at(-1),
      q = [p.x - d.start.x, p.y - d.start.y];
    if (s.points.length < 20000 && Math.hypot(q[0] - last[0], q[1] - last[1]) > 1.1 / scale) {
      s.points.push(q);
      if (s.pressures) s.pressures.push(e.pressure || 0.5);
    }
    net?.cursor({ kind: 'preview', shape: s });
  } else size(s, p, d.start, e.shiftKey);
  draw(false);
});
svg.addEventListener('pointerup', () => {
  if (!drag) return;
  let d = drag,
    s = d.preview,
    mode = d.mode;
  drag = null;
  if (d.rub) {
    const actions = [];
    const box = trailBounds(d.rub);
    for (const s of shapes()) {
      if (s.type !== 'pen' || !overlaps(s, box, d.radius + (s.width || 3) * (s.highlighter ? 1.5 : 0.5)))
        continue;
      const pieces = splitInk(s, d.rub, d.radius);
      if (!pieces) continue;
      actions.push({ s, del: true });
      for (const piece of pieces) actions.push({ s: { ...piece, id: uuid() } });
    }
    if (actions.length) batchOps(actions);
    draw();
    return;
  }
  if (d.tap) {
    if (!d.moved) openEditor(d.type, d.start);
    return;
  }
  if (d.laser) {
    clearTimeout(laserTimer);
    laserTimer = setTimeout(() => {
      localLaser = null;
      draw(false);
    }, 800);
    return;
  }
  if (d.erase) {
    if (d.touch) {
      const targets = [...d.hits]
        .map((id) => records.get(id))
        .filter((r) => r && !r.deleted && !r.shape.locked)
        .map((r) => ({ s: r.shape, del: true }));
      clearTouchErase(d);
      if (targets.length) batchOps(targets);
    } else finishErase(d);
    draw();
    return;
  }
  if (s) {
    if (
      mode === 'move' &&
      (!sameVersion(d.version, records.get(s.id)) || d.members.some((q) => records.get(q.id)?.shape !== q))
    ) {
      draw();
      renderPanel();
      toast('A newer edit was kept');
      return;
    }
    if (mode === 'move' && d.canShade && Math.hypot(s.x - d.original.x, s.y - d.original.y) * scale < 4) {
      const n = shadeAt(d.original, d.start);
      if (n !== null) {
        op({ ...d.original, math: { ...d.original.math, n } });
        renderPanel();
      }
      draw();
      return;
    }
    if (mode === 'move' && Math.hypot(s.x - d.original.x, s.y - d.original.y) < 0.001) {
      if (selectedSet.size > 1) {
        selectHit(s.id);
        renderPanel();
      }
      draw(false);
      return;
    }
    if (
      ['angle-edit', 'sweep', 'radius', 'vertex', 'resize'].includes(mode) &&
      !sameVersion(d.version, records.get(s.id))
    ) {
      toast('Object changed by another participant');
      draw();
      renderPanel();
      return;
    }
    if (s.points && mode === 'draw') {
      let xs = s.points.map((p) => p[0]),
        ys = s.points.map((p) => p[1]),
        a = Math.min(...xs),
        b = Math.min(...ys);
      s.x += a;
      s.y += b;
      s.w = Math.max(1, Math.max(...xs) - a);
      s.h = Math.max(1, Math.max(...ys) - b);
      s.points = s.points.map((p) => [p[0] - a, p[1] - b]);
      if (recognition && s.type === 'pen' && !s.highlighter) {
        let r = recognizeStroke(s.points);
        if (r) {
          Object.assign(s, r);
          delete s.points;
          delete s.pressures;
          if (r.type === 'circle') s.w = s.h = (s.w + s.h) / 2;
        }
      }
    }
    if (mode === 'draw' && !s.points && s.w < 3 && s.h < 3) {
      s.w = 120;
      s.h = ['circle', 'square'].includes(s.type) ? 120 : 85;
    }
    if (mode === 'move' && d.members?.length) {
      let dx = s.x - d.original.x,
        dy = s.y - d.original.y;
      batchOps([{ s }, ...d.members.map((q) => ({ s: { ...q, x: q.x + dx, y: q.y + dy } }))]);
    } else op(s);
    if (s.type === 'angle') {
      angleDefault = angleDegrees(s.angle ?? 60);
      selectObjects([s]);
    } else if (s.type === 'frame' && !s.math && mode === 'draw') {
      activeFrame = s.id;
      selectObjects([s]);
      net?.cursor(profile());
    } else if (mode !== 'draw') renderPanel();
  } else draw(false);
});
svg.addEventListener('pointercancel', () => {
  if (drag?.erase) {
    if (drag.touch) clearTouchErase(drag);
    else finishErase(drag);
  }
  drag = null;
  localLaser = null;
  draw();
});
function zoom(f, x = innerWidth / 2, y = innerHeight / 2) {
  followId = null;
  activeFrame = null;
  let n = Math.min(5, Math.max(0.15, scale * f));
  ox = x - ((x - ox) * n) / scale;
  oy = y - ((y - oy) * n) / scale;
  scale = n;
  view();
}
svg.addEventListener(
  'wheel',
  (e) => {
    camera.cancel();
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.004), e.clientX, e.clientY);
    else {
      followId = null;
      activeFrame = null;
      ox -= e.deltaX;
      oy -= e.deltaY;
      view();
    }
  },
  { passive: false }
);
let token = 0,
  previewTimer = null,
  editorLayout = () => {};
function editorInk() {
  return $('editorInk').value;
}
async function preview() {
  clearTimeout(previewTimer);
  const state = editor,
    t = $('editText').value,
    k = ++token,
    v = $('preview'),
    font = +$('font').value;
  $('fontValue').textContent = font + ' px';
  $('editorError').textContent = '';
  v.style.background = previewSurface(editorInk());
  v.replaceChildren();
  v.hidden = !t.trim();
  if (!state || !t.trim()) {
    editorLayout();
    return;
  }
  if (state.type !== 'latex') {
    v.textContent = t;
    v.style.color = editorInk();
    v.style.fontSize = Math.min(font, 32) + 'px';
    editorLayout();
    return;
  }
  v.style.removeProperty('color');
  v.style.removeProperty('font-size');
  previewTimer = setTimeout(async () => {
    try {
      if (!window.MathJax?.tex2svgPromise) v.textContent = 'Loading LaTeX renderer…';
      let r = await formula(t, font, editorInk());
      if (k !== token || editor !== state) return;
      const im = document.createElement('img');
      im.src = r.src;
      im.alt = 'Formula preview';
      im.style.maxWidth = '100%';
      v.replaceChildren(im);
    } catch (e) {
      if (k === token && editor === state) {
        v.hidden = true;
        $('editorError').textContent = e.message;
      }
    }
    editorLayout();
  }, 100);
}
const textDrafts = new Map();
const snippets = document.createElement('div');
snippets.className = 'formula-picks';
$('editText').parentNode.after(snippets);
function formulaPicks() {
  snippets.replaceChildren();
  snippets.hidden = editor?.type !== 'latex';
  if (snippets.hidden) return;
  let recent = [];
  try {
    recent = JSON.parse(ls('lesson-formulas', '[]'))
      .filter((s) => typeof s === 'string')
      .slice(0, 3);
  } catch {}
  const input = $('editText');
  for (const [label, value] of [
    ['a/b', '\\frac{}{}'],
    ['√', '\\sqrt{}'],
    ['x²', '^{2}'],
    ['π', '\\pi '],
    ['×', '\\times '],
    ['≤', '\\leq '],
    ...recent.map((s, i) => ['Recent ' + (i + 1), s])
  ]) {
    action(snippets, label, value, () => {
      const pos = input.selectionStart;
      input.setRangeText(value, pos, input.selectionEnd, 'end');
      if (value.includes('{}')) input.selectionStart = input.selectionEnd = pos + value.indexOf('{}') + 1;
      input.focus();
      preview();
    });
  }
}
function startNote(p, s) {
  activeNote?.finish();
  closeComposer();
  const version = s ? records.get(s.id) : null;
  const shape = s || {
    ...fresh('sticky', p),
    w: 208,
    h: 128,
    font: 20,
    color: '#302b22',
    fill: '#fff0a3',
    text: ''
  };
  selected = null;
  selectedSet.clear();
  panelMode = null;
  renderPanel();
  choose('select');
  draw(false);
  activeNote = editNote(shape, {
    element: s ? objectNodes.get(s.id)?.el : null,
    done: () => {
      activeNote = null;
    },
    camera: () => ({ scale, ox, oy }),
    save: (note) => {
      if (s && !sameVersion(version, records.get(s.id))) return false;
      op(note);
      return true;
    },
    conflict: (text) => {
      const copy = { ...shape, id: uuid(), x: shape.x + 24, y: shape.y + 24, text, order: Date.now() };
      op(layoutNote(copy).shape);
      toast('Note changed elsewhere. Saved your edit as a separate note.');
    }
  });
}
function styleNote(key, value) {
  const s = current();
  if (!s || s.type !== 'sticky' || s.locked) return;
  const next = { ...s, [key]: value };
  op(key === 'font' ? layoutNote(next).shape : next);
  renderPanel();
}
function openEditor(t, p, s = null, initial = '') {
  if (s?.locked) {
    toast('Unlock this object to edit it');
    return;
  }
  if (t === 'sticky') return startNote(p, s);
  if (editor && composerOpen() && !s && !initial && editor.type === t) {
    editor.p = p;
    editorLayout = showComposer($('editor'), {
      anchor: { x: p.x * scale + ox, y: p.y * scale + oy },
      focus: $('editText'),
      onClose: resetEditor
    });
    return;
  }
  closeComposer();
  const version = s ? records.get(s.id) : null;
  editor = { type: t, p, s, version, key: version ? s.id + '-' + version.clock + '-' + version.actor : t };
  formulaPicks();
  $('editTitle').textContent = (s ? 'Edit ' : '') + ({ latex: 'Formula', text: 'Text' }[t] || 'Content');
  $('editLabel').textContent = t === 'latex' ? 'LaTeX source' : 'Content';
  $('editText').placeholder = t === 'latex' ? 'e.g. \\frac{a}{b} + x^2' : 'Type here…';
  $('editText').value = initial || textDrafts.get(editor.key) || s?.text || '';
  $('font').value = s?.font || lastFont(t);
  $('editorInk').value = validColor(s?.color) ? s.color : sourceInk($('color'));
  $('insert').textContent = s ? 'Apply' : 'Insert';
  $('insert').disabled = false;
  $('editorError').textContent = '';
  editorLayout = showComposer($('editor'), {
    dock: !!s,
    anchor: { x: p.x * scale + ox, y: p.y * scale + oy },
    focus: $('editText'),
    onClose: resetEditor
  });
  preview();
}
function resetEditor() {
  if (editor && !editor.done && $('editText').value !== (editor.s?.text || ''))
    textDrafts.set(editor.key, $('editText').value);
  editor = null;
  ++token;
  clearTimeout(previewTimer);
}
$('editText').oninput = preview;
$('font').oninput = preview;
$('editorInk').oninput = preview;
$('cancel').onclick = () => {
  if (editor) {
    editor.done = true;
    textDrafts.delete(editor.key);
  }
  closeComposer();
};
$('editorClose').onclick = closeComposer;
async function commitEditor(repeat = false) {
  const state = editor;
  if (!state || $('insert').disabled) return;
  const text = $('editText').value.trim(),
    font = +$('font').value;
  if (!text) {
    $('editText').focus();
    return;
  }
  const existing = state.s && records.get(state.s.id);
  if (state.s && (!sameVersion(state.version, existing) || existing.shape.locked)) {
    $('editorError').textContent = 'This object changed or was removed. Close and select it again.';
    return;
  }
  let s = { ...(existing?.shape || fresh(state.type, state.p)), text, font, color: editorInk() };
  $('insert').disabled = true;
  try {
    if (s.type === 'latex') Object.assign(s, await formula(text, font, s.color));
    else {
      s.w = Math.max(30, ...text.split('\n').map((t) => t.length * font * 0.65));
      s.h = font * (text.split('\n').length + 0.45);
    }
    if (editor !== state) return;
    if (state.s && !sameVersion(state.version, records.get(state.s.id)))
      throw Error('Object changed while editing. Close and reopen it.');
    op(s);
    textDrafts.delete(state.key);
    state.done = !repeat || !!state.s;
    if (s.type === 'latex')
      try {
        const a = JSON.parse(ls('lesson-formulas', '[]'));
        put('lesson-formulas', JSON.stringify([text, ...a.filter((v) => v !== text)].slice(0, 3)));
      } catch {}
    saveFont(state.type, font);
    if (repeat && !state.s) {
      $('editText').value = '';
      state.p = { x: s.x, y: s.y + s.h + 16 };
      editorLayout = showComposer($('editor'), {
        anchor: { x: state.p.x * scale + ox, y: state.p.y * scale + oy },
        focus: $('editText'),
        onClose: resetEditor
      });
      preview();
    } else {
      closeComposer();
      if (state.s) selectObjects([s]);
      else {
        choose(state.type);
        panelMode = null;
        renderPanel();
        draw();
      }
    }
  } catch (e) {
    if (editor === state) $('editorError').textContent = e.message;
  } finally {
    $('insert').disabled = false;
  }
}
$('insert').onclick = () => commitEditor();
$('editor').addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Enter' && !e.shiftKey && e.target === $('editText')) {
    e.preventDefault();
    e.stopPropagation();
    commitEditor(e.ctrlKey || e.metaKey);
  }
});
svg.addEventListener('dblclick', (e) => {
  if (tool !== 'select') return;
  // Pointer capture delivers the click to the board even over an object.
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('#world [data-id]');
  const s = records.get(hit?.dataset.id)?.shape;
  if (!s || s.locked) return;
  if (s.math) createMath(s.math.kind, s);
  else if (['text', 'latex', 'sticky'].includes(s.type)) openEditor(s.type, { x: s.x, y: s.y }, s);
});
async function importImage(file, { credit, signal, position = { ...mouse }, maxSide = 1200 } = {}) {
  if (!file) return false;
  try {
    const { src, w, h, gif } = await decodeImage(file, maxSide);
    if (signal?.aborted) return false;
    const shape = { ...fresh('image', position), src, w, h };
    if (gif && credit) shape.gifCredit = credit;
    op(shape);
    selectObjects([shape]);
    return true;
  } catch (error) {
    if (!signal?.aborted) toast(error.message || 'Image could not be loaded');
    return false;
  }
}
$('file').onchange = (event) => {
  importImage(event.target.files[0]);
  event.target.value = '';
};
window.addEventListener('paste', (event) => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  const items = [...event.clipboardData.items];
  const image =
    items.find((item) => item.type === 'image/gif') || items.find((item) => item.type.startsWith('image/'));
  if (image) {
    event.preventDefault();
    importImage(image.getAsFile());
    return;
  }
  const text = event.clipboardData.getData('text/plain');
  if (text) {
    event.preventDefault();
    openEditor(
      /\\(?:frac|sqrt|int|sum|begin|left|alpha)|^\$/.test(text) ? 'latex' : 'text',
      mouse,
      null,
      text.replace(/^\$\$?|\$\$?$/g, '')
    );
  }
});

const panel = $('panel');
function button(t, fn) {
  let b = document.createElement('button');
  b.textContent = t;
  b.onclick = fn;
  panel.append(b);
  return b;
}
function heading(t) {
  let h = document.createElement('h3');
  h.textContent = t;
  panel.append(h);
}
function field(t, type, v, fn, extra = {}) {
  let l = document.createElement('label'),
    i = document.createElement('input');
  l.textContent = t;
  i.type = type;
  Object.assign(i, extra);
  if (type === 'checkbox') i.checked = !!v;
  else i.value = v;
  i.onchange = () => fn(type === 'checkbox' ? i.checked : type === 'number' ? +i.value : i.value);
  l.append(i);
  panel.append(l);
}
function note(t) {
  let p = document.createElement('p');
  p.className = 'muted';
  p.textContent = t;
  panel.append(p);
}
function change(k, v) {
  let s = current();
  if (!s || (s.locked && k !== 'locked')) return;
  let n = clone(s);
  n[k] = v;
  if (['w', 'h'].includes(k)) {
    n[k] = Math.max(1, Math.min(5000, +v || 1));
    if (['circle', 'square'].includes(n.type)) n.w = n.h = n[k];
    if (n.math?.kind === 'compass' && n.math.radius) {
      n.w = n.h = Math.max(22, Math.min(2002, n[k]));
      n.math.radius = (n.w - 2) / 2;
    }
    if (n.points) n.points = s.points.map((p) => [(p[0] * n.w) / s.w, (p[1] * n.h) / s.h]);
  }
  op(n);
  renderPanel();
}
function syncMobileInspector() {
  const prop = panelMode === 'properties' && !!current();
  if (!prop) {
    mobileSelection = null;
    mobileInspectorOpen = false;
  } else if (mobileSelection !== selected) {
    mobileSelection = selected;
    mobileInspectorOpen = false;
  }
  const el = $('mobileProperties');
  if (el) {
    el.hidden = !prop;
    el.setAttribute('aria-expanded', String(mobileInspectorOpen));
    el.textContent = mobileInspectorOpen ? 'Hide properties' : 'Properties';
  }
  panel.classList.toggle('mobile-properties-collapsed', prop && !mobileInspectorOpen);
}
function renameGuest(value) {
  name = value.trim().slice(0, 40) || 'Guest ' + actor.slice(0, 4).toUpperCase();
  put('lesson-board-guest-name', name);
  net?.cursor(profile());
  present();
  return name;
}
export const collaboration = {
  get name() {
    return name;
  },
  get color() {
    return color;
  },
  renameGuest,
  sync: () => net?.sync(),
  reconnect: () => net?.reconnect(),
  invite
};
function renderPanel() {
  participantsView = null;
  $('participants').setAttribute('aria-expanded', String(panelMode === 'people'));
  syncMobileInspector();
  if (angleDraft) {
    angleDraft = null;
    draw(false);
  }
  panel.hidden = !panelMode;
  panel.replaceChildren();
  if (!panelMode) return;
  button('× Close', () => {
    if (mobileLayout() && panelMode === 'properties') {
      mobileInspectorOpen = false;
      syncMobileInspector();
      return;
    }
    panelMode = null;
    renderPanel();
  });
  if (panelMode === 'extras') {
    extraPanel();
    return;
  }
  if (panelMode === 'history') {
    historyPanel();
    return;
  }
  if (panelMode === 'shapes') {
    heading('Geometry');
    for (const [k, l] of [
      ['rect', 'Rectangle'],
      ['square', 'Square'],
      ['ellipse', 'Ellipse'],
      ['circle', 'Circle'],
      ['triangle', 'Triangle'],
      ['right', 'Right triangle'],
      ['rhombus', 'Rhombus'],
      ['trapezoid', 'Trapezoid'],
      ['parallelogram', 'Parallelogram'],
      ['polygon', 'Polygon'],
      ['angle', 'Angle'],
      ['axes', 'Coordinate axes'],
      ['frame', 'Frame']
    ]) {
      let b = button(l, () => {
        shapeTool = k;
        panelMode = null;
        renderPanel();
      });
      b.style.width = '100%';
      b.style.textAlign = 'left';
      b.classList.toggle('active', shapeTool === k);
    }
  }
  if (panelMode === 'people') {
    participantsView = mountParticipants(panel, {
      board: collaboration,
      viewport: collaboration.viewport,
      close: panel.firstElementChild,
      toast,
      follow(id) {
        const p = remote.get(id);
        if (!p) return;
        followId = followId === id ? null : id;
        if (followId) {
          rememberView();
          panelMode = null;
          const f = records.get(p.camera?.frame)?.shape;
          if (f) fit(f, true);
        }
        updateFollowStatus();
        renderPanel();
        toast(followId ? 'Following ' + p.name : 'Stopped following');
      }
    });
    participantsView.updateRoster(remote, followId);
    participantsView.updateStatus(network, $('status').textContent);
    return;
  }
  if (panelMode === 'settings') {
    heading('Board settings');
    field('Grid', 'checkbox', grid, (v) => {
      grid = v;
      $('gridBg').style.display = v ? '' : 'none';
    });
    field('Snap to grid', 'checkbox', snap, (v) => (snap = v));
    field('Dark canvas', 'checkbox', document.body.classList.contains('dark'), (v) =>
      document.body.classList.toggle('dark', v)
    );
    button('Export PNG', () => exportPNG(svg, toast));
    button('Download editable backup', () =>
      download(
        new Blob([JSON.stringify([...records.values()])], { type: 'application/json' }),
        'lesson-board.json'
      )
    );
    button('Import backup', () => $('backup').click());
    button('Import legacy local drawings', importLegacy);
    button('New board', () => {
      if (confirm('Create a new board? Current link and data remain available.'))
        location.href = '?room=' + uuid();
    });
    button('Clear board', () => {
      if (confirm('Clear this shared board?')) batchOps(shapes().map((s) => ({ s, del: true })));
      selected = null;
      selectedSet.clear();
      draw();
    });
    note('Shared drawings are saved. Anyone with this link can edit.');
  }
  if (panelMode === 'properties') {
    let s = current();
    if (!s) {
      panelMode = null;
      renderPanel();
      return;
    }
    heading(
      selectedObjects().length > 1
        ? 'Selection'
        : s.math
          ? mathNames[s.math.kind] || 'Math object'
          : { frame: 'Lesson frame', text: 'Text', latex: 'Formula', sticky: 'Sticky note' }[s.type] ||
            objectName(s)
    );
    selectionActions();
    if (selectedObjects().length > 1) return;
    addGifSource(s);
    if (s.locked) {
      note('This object is locked. Unlock it to edit.');
      return;
    }
    if (s.math) {
      mathProperties(s);
      return;
    }
    if (s.type === 'frame') {
      note('Select the frame border or title. Its contents stay independently editable.');
      field('Name', 'text', s.label || '', (v) => change('label', v.slice(0, 100)));
      field('Border color', 'color', s.color || '#303047', (v) => change('color', v));
      field('Width', 'number', Math.round(s.w), (v) => change('w', v), { min: 1, max: 5000 });
      field('Height', 'number', Math.round(s.h), (v) => change('h', v), { min: 1, max: 5000 });
      button('Fit frame in view', () => focusShape(s));
      button('Show everyone', () => shareFrame(s));
      button('Delete frame only', remove);
      return;
    }
    if (['text', 'latex', 'sticky'].includes(s.type)) {
      button('Edit content', () => openEditor(s.type, { x: s.x, y: s.y }, s));
      if (s.type === 'sticky') {
        field('Note color', 'color', s.fill || '#fff0a3', (v) => styleNote('fill', v));
        field('Text color', 'color', s.color, (v) => styleNote('color', v));
        field('Text size', 'number', s.font || 20, (v) => styleNote('font', v), { min: 12, max: 96 });
      }
      field('Rotation °', 'number', s.rot || 0, (v) => change('rot', v || 0));
      button('Delete', remove);
      return;
    }
    field('Stroke', 'color', s.color || '#303047', (v) => change('color', v));
    field('Stroke width', 'number', s.width || 3, (v) => change('width', Math.max(1, Math.min(16, v || 3))), {
      min: 1,
      max: 16
    });
    field('Width', 'number', Math.round(s.w), (v) => change('w', v), { min: 1, max: 5000 });
    field('Height', 'number', Math.round(s.h), (v) => change('h', v), { min: 1, max: 5000 });
    field('Rotation °', 'number', s.rot || 0, (v) => change('rot', v || 0));
    if (!['image', 'latex', 'text', 'sticky', 'pen', 'eraser'].includes(s.type)) {
      field('Fill', 'checkbox', !!s.fill, (v) => change('fill', v ? '#e5dfff' : null));
      if (s.fill) field('Fill color', 'color', s.fill, (v) => change('fill', v));
      field('Dashed outline', 'checkbox', s.dashed, (v) => change('dashed', v));
      field('Vertex labels', 'checkbox', s.labels, (v) => change('labels', v));
      field('Label', 'text', s.label || '', (v) => change('label', v.slice(0, 100)));
      if (s.type === 'polygon')
        field('Sides', 'number', s.sides || 6, (v) =>
          change('sides', Math.max(3, Math.min(12, Math.round(v) || 6)))
        );
      if (s.type === 'angle') angleControls(s);
    }
    if (['text', 'latex', 'sticky'].includes(s.type))
      button('Edit content', () => openEditor(s.type, { x: s.x, y: s.y }, s));
    button('Duplicate', () => duplicateObjects([s]));
    button('Delete', remove);
  }
}
function remove() {
  const targets = selectedObjects().filter((s) => !s.locked);
  if (targets.length) batchOps(targets.map((s) => ({ s, del: true })));
  selected = null;
  selectedSet.clear();
  panelMode = null;
  renderPanel();
  draw();
}
async function invite() {
  try {
    await navigator.clipboard.writeText(location.href);
    toast('Public board link copied · Anyone with the link can edit');
    return true;
  } catch {
    prompt('Copy this link:', location.href);
    return false;
  }
}
$('backup').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const { items, skipped } = readBackup(JSON.parse(await file.text()), valid);
    if (!items.length) {
      toast('Nothing imported · No valid objects');
      return;
    }
    duplicateObjects(items, true);
    toast(
      'Imported ' +
        items.length +
        ' object' +
        (items.length === 1 ? '' : 's') +
        (skipped ? ' · ' + skipped + ' skipped' : '')
    );
  } catch {
    toast('Invalid board backup');
  } finally {
    e.target.value = '';
  }
};
function importLegacy() {
  if (boardId) {
    toast('Use an editable backup to import drawings into this board.');
    return;
  }
  try {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) {
      let k = localStorage.key(i);
      if (
        !k ||
        k === key ||
        k.startsWith('lesson-board-v5:board-') ||
        k.startsWith('lesson-board-v4:board-') ||
        k.startsWith('lesson-recovery:board-') ||
        k.startsWith('lesson-board-v4:' + room) ||
        !/lesson|board/i.test(k)
      )
        continue;
      let a;
      try {
        a = JSON.parse(localStorage.getItem(k));
      } catch {
        continue;
      }
      if (!Array.isArray(a)) continue;
      for (const r of a) {
        let s = r.shape || r;
        if (r.deleted || !s?.type) continue;
        if (valid({ ...s, id: s.id || uuid() })) {
          op({ ...s, id: uuid() });
          n++;
        }
      }
    }
    toast(n ? n + ' compatible drawings imported' : 'No compatible old drawings found');
  } catch {
    toast('Import failed');
  }
}
$('settings').onclick = () => {
  panelMode = panelMode === 'settings' ? null : 'settings';
  renderPanel();
};
$('participants').onclick = () => {
  panelMode = panelMode === 'people' ? null : 'people';
  renderPanel();
};
$('invite').onclick = invite;
$('undo').onclick = () => operations.undo();
$('redo').onclick = () => operations.redo();
function zoomButton(factor) {
  followId = null;
  activeFrame = null;
  const target = camera.target();
  const next = Math.min(5, Math.max(0.15, target.scale * factor));
  const x = innerWidth / 2,
    y = innerHeight / 2;
  camera.travel({
    scale: next,
    ox: x - ((x - target.ox) * next) / target.scale,
    oy: y - ((y - target.oy) * next) / target.scale
  });
}
$('plus').onclick = () => zoomButton(1.25);
$('minus').onclick = () => zoomButton(0.8);
$('reset').onclick = () => {
  activeFrame = null;
  followId = null;
  camera.travel({ scale: 1, ox: 0, oy: 0 });
};
$('full').hidden = !document.documentElement.requestFullscreen;
$('full').onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.().catch(() => {});
$('width').oninput = () => ($('widthVal').textContent = $('width').value + 'px');
document.querySelectorAll('[data-color]').forEach(
  (b) =>
    (b.onclick = () => {
      setInk($('color'), b.dataset.color);
      $('color').dispatchEvent(new Event('input'));
    })
);
window.addEventListener('keydown', (e) => {
  if (
    document.body.dataset.toolPalette ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ||
    document.querySelector('dialog[open]')
  )
    return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? operations.redo() : operations.undo();
    }
    return;
  }
  if (e.code === 'Space') {
    space = true;
    e.preventDefault();
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    remove();
  }
  if (e.key === 'Escape') {
    selected = null;
    selectedSet.clear();
    followId = null;
    updateFollowStatus();
    panelMode = null;
    renderPanel();
    choose('select');
    draw();
  }
  let t = tools.find((a) => a[3].toLowerCase() === e.key.toLowerCase());
  if (t) choose(t[0]);
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') space = false;
});
window.addEventListener('blur', () => (space = false));

function updateWorld() {
  const all = shapes();
  paintedArea = all.length > 180 ? viewport(ox, oy, scale, innerWidth, innerHeight, 200) : null;
  const ordered = paintedArea
    ? all.filter(
        (s) =>
          s.type === 'text' ||
          s.type === 'frame' ||
          s.id === selected ||
          overlaps(s, paintedArea, Math.max(28, (s.width || 3) * 2))
      )
    : all;
  if (frameSource !== all) {
    frameSource = all;
    frameList = lessonPages(all);
    const changedShapes = [];
    for (const [id, before] of pageChanges) {
      const after = records.get(id)?.shape;
      for (const shape of [before, after]) {
        if (shape && (shape.type !== 'frame' || shape.math)) changedShapes.push(shape);
      }
    }
    pageChanges.clear();
    pagesPanel.update(frameList, all, changedShapes);
  }
  if (!frameList.some((s) => s.id === activeFrame)) activeFrame = null;
  updateFrameBar();
  const keep = new Set(ordered.map((s) => s.id));
  for (const [id, x] of objectNodes)
    if (!keep.has(id)) {
      removeAnimatedShape(id, x.el);
      objectNodes.delete(id);
    }
  let prev = null;
  for (const s of ordered) {
    let a = objectNodes.get(s.id);
    if (!a || a.shape !== s) {
      let el = renderShape(s);
      if (a) a.el.replaceWith(el);
      retiring.get(s.id)?.remove();
      retiring.delete(s.id);
      if (pendingEffects.has(s.id) && motionEnabled())
        el.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
      a = { shape: s, el };
      objectNodes.set(s.id, a);
    }
    const expected = prev ? prev.nextSibling : world.firstChild;
    if (a.el !== expected) world.insertBefore(a.el, expected);
    prev = a.el;
  }
  pendingEffects.clear();
  minimap.schedule();
}
function selectedObjects() {
  const ids = new Set(selectedSet);
  if (selected) ids.add(selected);
  return [...ids]
    .map((id) => records.get(id))
    .filter((r) => r && !r.deleted)
    .map((r) => r.shape);
}
function selectObjects(items) {
  hitStack = [];
  selectedSet = new Set(items.map((s) => s.id));
  selected = items.at(-1)?.id || null;
  choose('select');
  panelMode = selected ? 'properties' : null;
  renderPanel();
  draw();
}
function groupSelected(ungroup = false) {
  const items = selectedObjects().filter((s) => !s.locked);
  if (!items.length || (!ungroup && items.length < 2)) {
    toast('Shift-click multiple objects first');
    return;
  }
  const group = ungroup ? null : uuid();
  batchOps(items.map((s) => ({ s: { ...s, group } })));
  renderPanel();
}
function copyObjects(cut = false) {
  let items = selectedObjects().filter((s) => !cut || !s.locked);
  if (!items.length) return;
  boardClipboard = items.map(clone);
  if (cut) remove();
  toast(cut ? 'Objects cut' : 'Objects copied');
}
function duplicateObjects(items = selectedObjects(), restore = false, at = null) {
  if (!items.length) return;
  const next = copyShapes(items, uuid, restore, nextPageOrder(lessonPages(shapes())));
  if (at) {
    const dx = at.x - next.reduce((n, s) => Math.min(n, s.x), Infinity);
    const dy = at.y - next.reduce((n, s) => Math.min(n, s.y), Infinity);
    for (const s of next) {
      s.x += dx;
      s.y += dy;
    }
  }
  batchOps(next.map((s) => ({ s })));
  selectObjects(next);
}
const boardMenu = createBoardMenu();
let hitStack = [];
function pickObjects(e) {
  const point = { x: (e.clientX - ox) / scale, y: (e.clientY - oy) / scale };
  return objectsAt(world, objectNodes, e, point, (e.pointerType === 'touch' ? 11 : 5) / scale).filter(
    (id) => records.get(id)?.shape
  );
}
function selectHit(id, only = false) {
  const items = selectionFor(shapes(), records.get(id)?.shape, only);
  selectedSet = new Set(items.map((s) => s.id));
  selected = items.at(-1)?.id || null;
}
function setLocked(items, locked) {
  batchOps(items.map((s) => ({ s: { ...s, locked } })));
  renderPanel();
}
function arrange(items, front) {
  const editable = items.filter((s) => !s.locked).sort(compareBoardShapes);
  if (!editable.length) return;
  const start = front
    ? shapes().reduce((n, s) => Math.max(n, (s.order || 0) + 1), Date.now())
    : shapes().reduce((n, s) => Math.min(n, s.order || 0), 0) - editable.length;
  batchOps(editable.map((s, i) => ({ s: { ...s, order: start + i } })));
  renderPanel();
}
function menuForSelection(x, y) {
  const all = selectedObjects(),
    s = current();
  if (!s) return;
  const editable = all.filter((q) => !q.locked),
    locked = !editable.length;
  const title = all.length > 1 ? all.length + ' objects' : objectName(s);
  const access = [
    [
      'Properties',
      () => {
        mobileInspectorOpen = true;
        panelMode = 'properties';
        renderPanel();
      }
    ]
  ];
  if (all.length > 1) access.push(['Select only ' + objectName(s), () => selectObjects([s])]);
  const stack = hitStack.includes(s.id) ? hitStack.filter((id) => records.get(id)?.shape) : [];
  if (stack.length > 1) {
    const id = stack[(stack.indexOf(s.id) + 1) % stack.length];
    access.push([
      'Select next · ' + objectName(records.get(id).shape),
      () => {
        const next = records.get(id)?.shape;
        if (next) {
          selectObjects([next]);
          hitStack = stack;
        }
      }
    ]);
  }
  const edit = [
    ['Copy', () => copyObjects()],
    ['Duplicate', () => duplicateObjects(), 'Ctrl+D']
  ];
  if (!locked) edit.push(['Cut', () => copyObjects(true)]);
  const organize = [];
  if (editable.length > 1) organize.push(['Group', () => groupSelected(), 'Ctrl+G']);
  if (editable.some((q) => q.group)) organize.push(['Ungroup', () => groupSelected(true)]);
  organize.push([locked ? 'Unlock' : 'Lock', () => setLocked(all, !locked)]);
  const order = locked
    ? []
    : [
        ['Bring to front', () => arrange(all, true)],
        ['Send to back', () => arrange(all, false)]
      ];
  // A peer can edit, lock or delete a target while its menu is open.
  const guard = (run) => () => {
    if (all.some((q) => records.get(q.id)?.shape !== q) || current() !== s) {
      toast('Selection changed. Open the menu again.');
      return;
    }
    run();
  };
  const groups = [access, edit, order, organize, locked ? [] : [['Delete', remove, 'Del']]];
  boardMenu.show(
    x,
    y,
    title,
    groups.map((group) => group.map(([name, run, key]) => [name, guard(run), key]))
  );
}
function openBoardMenu(e) {
  if (drag || composerOpen() || document.querySelector('dialog[open]')) return;
  const { clientX: x, clientY: y } = e;
  const hits = pickObjects(e),
    hit = hits[0];
  if (hit) {
    if (!selectedSet.has(hit)) selectHit(hit);
    else selected = hit;
    hitStack = hits;
    choose('select');
    panelMode = null;
    renderPanel();
    draw();
    menuForSelection(x, y);
    return;
  }
  const at = point(e);
  selectedSet.clear();
  selected = null;
  hitStack = [];
  if (panelMode === 'properties') {
    panelMode = null;
    renderPanel();
  }
  draw(false);
  const create = [
    ['Add sticky note', () => openEditor('sticky', at)],
    ['Add text', () => openEditor('text', at)]
  ];
  if (boardClipboard.length)
    create.unshift(['Paste here', () => duplicateObjects(boardClipboard, false, at)]);
  const edit = [];
  if (operations.canUndo) edit.push(['Undo', () => $('undo').click(), 'Ctrl+Z']);
  if (operations.canRedo) edit.push(['Redo', () => $('redo').click(), 'Ctrl+Y']);
  if (shapes().some((s) => !s.locked))
    edit.push(['Select all', () => selectObjects(shapes().filter((s) => !s.locked)), 'Ctrl+A']);
  boardMenu.show(x, y, 'Canvas', [
    create,
    edit,
    [
      ['Reset zoom', () => $('reset').click()],
      ['Settings', () => $('settings').click()]
    ]
  ]);
}
svg.addEventListener('lesson-board-menu', (e) => openBoardMenu(e.detail));
window.addEventListener('keydown', (e) => {
  if (inEditor(e) || composerOpen() || !(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
  e.preventDefault();
  const r = objectNodes.get(selected)?.el.getBoundingClientRect();
  if (r) menuForSelection(r.left + r.width / 2, r.top + r.height / 2);
  else openBoardMenu({ clientX: innerWidth / 2, clientY: innerHeight / 2 });
});
function selectionActions() {
  let all = selectedObjects();
  if (!all.length) return;
  if (mobileLayout()) {
    if (all.length > 1) note(all.length + ' objects selected');
  } else
    note(
      all.length > 1
        ? all.length + ' objects selected · Shift-click to extend selection'
        : 'Shift-click to select multiple objects'
    );
  const menu = document.createElement('details'),
    summary = document.createElement('summary');
  summary.textContent = 'Object actions';
  menu.append(summary);
  panel.append(menu);
  function item(t, fn) {
    let el = document.createElement('button');
    el.className = 'extra-item';
    el.textContent = t;
    el.onclick = fn;
    menu.append(el);
  }
  const lockButton = button(all.every((s) => s.locked) ? 'Unlock selection' : 'Lock selection', () => {
    setLocked(selectedObjects(), !all.every((s) => s.locked));
  });
  lockButton.className = 'extra-item';
  if (all.filter((s) => !s.locked).length > 1) item('Group selection', () => groupSelected());
  if (all.some((s) => s.group && !s.locked)) item('Ungroup', () => groupSelected(true));
  item('Copy', () => copyObjects());
  if (all.some((s) => !s.locked)) item('Cut', () => copyObjects(true));
  if (boardClipboard.length) item('Paste objects', () => duplicateObjects(boardClipboard));
  item('Duplicate selection', () => duplicateObjects());
  item('Bring to front', () => arrange(selectedObjects(), true));
  item('Send to back', () => arrange(selectedObjects(), false));
  if (all.length > 1) item('Delete selection', remove);
}
function eraseAt(e) {
  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('#world [data-id]');
  let r = hit && records.get(hit.dataset.id);
  if (!r || r.deleted || r.shape.locked || (session && !session.allows(r, r.shape))) return;
  if (drag?.erase && drag.touch) {
    drag.hits.add(r.id);
    const el = objectNodes.get(r.id)?.el;
    if (el) el.classList.add('touch-erasing');
    return;
  }
  if (drag?.erase) {
    drag.erased.push({ before: stamp(r), id: r.id, prev: clone(r.shape), next: null });
    op(r.shape, true, false);
  } else op(r.shape, true);
  if (selected === r.id) selected = null;
  selectedSet.delete(r.id);
}
function clearTouchErase(d) {
  for (const id of d.hits || []) objectNodes.get(id)?.el.classList.remove('touch-erasing');
}
function finishErase(d) {
  if (d.erased?.length) {
    operations.rememberErase(d.erased);
    draw();
  }
}
function laserAt(p) {
  if (!laserId) return;
  localLaser = {
    ...fresh('pen', p),
    id: laserId,
    w: 2,
    h: 2,
    points: [
      [0, 0],
      [0.1, 0.1]
    ],
    laser: true,
    color: '#e43c39',
    width: 7
  };
  draw(false);
  net?.cursor({ kind: 'preview', shape: localLaser });
}
function extraItem(t, fn, active = false) {
  let el = button(t, fn);
  el.classList.add('extra-item');
  el.classList.toggle('active', active);
  return el;
}
function extraHeading(t) {
  let el = document.createElement('h4');
  el.className = 'extra-group';
  el.textContent = t;
  panel.append(el);
}
function createMath(kind, old = null) {
  const version = old ? records.get(old.id) : null;
  const insert = (m) => {
    if (old && (!sameVersion(version, records.get(old.id)) || records.get(old.id).shape.locked))
      throw Error('Object changed while editing. Close and reopen it.');
    const sizes = {
      plot: [380, 300],
      triangle: [320, 260],
      fraction: [300, 100],
      pie: [230, 240],
      numberline: [400, 100],
      percent: [300, 100],
      ruler: [360, 55],
      protractor: [300, 155],
      compass: [220, 240],
      setsquare: [260, 200],
      answer: [330, 220],
      timer: [180, 100]
    };
    const [w, h] = ['fraction', 'pie'].includes(kind)
        ? fractionForm(m) === 'horizontal'
          ? [320, 105]
          : [240, 240]
        : sizes[kind] || [300, 200],
      p = { x: (innerWidth * 0.5 - ox) / scale - w / 2, y: (innerHeight * 0.5 - oy) / scale - h / 2 };
    let s = old ? { ...clone(records.get(old.id).shape), math: m } : { ...fresh('frame', p), w, h, math: m };
    if (kind === 'compass') {
      const size = 2 * m.radius + 2;
      s.x += (s.w - size) / 2;
      s.y += (s.h - size) / 2;
      s.w = s.h = size;
    }
    if (old && ['fraction', 'pie'].includes(kind) && fractionForm(old.math) !== fractionForm(m)) {
      s.x += (s.w - w) / 2;
      s.y += (s.h - h) / 2;
      s.w = w;
      s.h = h;
    }
    if (!old) {
      const target = records.get(activeFrame)?.shape;
      if (target) {
        s.x = target.x + (target.w - s.w) / 2;
        s.y = target.y + 28;
      }
      s = placeFree(
        s,
        shapes().filter((o) => o.type !== 'frame' || o.math)
      );
    }
    op(s);
    selectObjects([s]);
    if (!old) revealPlaced(s);
  };
  if (!old && ['triangle', 'ruler', 'protractor', 'setsquare'].includes(kind)) {
    closeComposer();
    insert(normalizeMath({ kind }));
    return;
  }
  mathDialog(kind, insert, old?.math, {
    draftKey: old ? 'edit-' + old.id + '-' + version.actor + '-' + version.clock : kind,
    dock: !!old,
    anchor: { x: innerWidth - 350, y: 85 },
    color: displayInk(old?.color || sourceInk($('color')))
  });
}
function mathProperties(s) {
  if (['fraction', 'pie'].includes(s.math.kind))
    note('Tap a part to shade up to it. Tap the last shaded part to remove it.');
  if (s.math.kind === 'triangle') note('Drag the three vertex handles to change the triangle.');
  if (s.math.kind === 'protractor') note('Drag the ray to measure an angle. Shift snaps to 15°.');
  if (s.math.kind === 'ruler') note('Diagram scale, not calibrated physical units.');
  if (s.math.kind === 'compass')
    note('Drag from the center to set radius or drag the end to set the sweep. Shift snaps to 15°.');
  button('Edit ' + (mathNames[s.math.kind] || 'object'), () => createMath(s.math.kind, s));
  if (s.math.kind === 'answer') note('The answer is hidden visually, not private.');
  if (s.math.kind === 'answer')
    button(s.math.revealed ? 'Hide answer' : 'Reveal answer', () => {
      op({ ...s, math: { ...s.math, revealed: !s.math.revealed } });
      renderPanel();
    });
  if (s.math.kind === 'timer')
    button('Restart timer', () => {
      op({ ...s, math: { ...s.math, end: Date.now() + s.math.duration * 1000 } });
      renderPanel();
    });
  const advanced = document.createElement('details'),
    summary = document.createElement('summary');
  summary.textContent = 'Appearance & size';
  advanced.append(summary);
  panel.append(advanced);
  field('Stroke / text', 'color', s.color || '#303047', (v) => change('color', v));
  field('Width', 'number', Math.round(s.w), (v) => change('w', v), { min: 1, max: 5000 });
  field('Height', 'number', Math.round(s.h), (v) => change('h', v), { min: 1, max: 5000 });
  field('Rotation °', 'number', s.rot || 0, (v) => change('rot', v));
  while (advanced.nextSibling) advanced.append(advanced.nextSibling);
  button('Delete', remove);
}
const quick = document.createElement('div');
quick.className = 'quick-actions';
quick.hidden = true;
quick.setAttribute('role', 'group');
quick.setAttribute('aria-label', 'Quick edits');
document.body.append(quick);
let quickShape = null;
function quickEdits(s) {
  if (!s || drag || tool !== 'select') {
    quick.hidden = true;
    quickShape = null;
    return;
  }
  const multiple = selectedSet.size > 1;
  if (s !== quickShape || quick.dataset.count !== String(selectedSet.size)) {
    quick.dataset.count = String(selectedSet.size);
    quickShape = s;
    quick.replaceChildren();
    const add = (text, title, fn) => action(quick, text, title, fn);
    if (!s.math || multiple || s.locked) {
      const label = document.createElement('span');
      label.className = 'object-name';
      label.textContent = multiple ? selectedSet.size + ' objects' : objectName(s);
      quick.append(label);
      if (s.type === 'sticky' && !multiple && !s.locked)
        add('Edit', 'Edit sticky note', () => openEditor('sticky', s, s));
      if (!s.locked && !multiple)
        add('Delete', 'Delete ' + objectName(s), () => {
          if (current() === s && selectedSet.size === 1) remove();
        }).className = 'menu-delete';
    } else {
      const m = normalizeMath(s.math);
      if (!m) {
        quick.hidden = true;
        quickShape = null;
        return;
      }
      const save = (patch) => {
        if (current() !== s || s.locked) return;
        op({ ...s, math: { ...m, ...patch } });
        renderPanel();
      };
      if (['fraction', 'pie'].includes(m.kind)) {
        add('−', 'Shade one fewer part', () => save({ n: m.n - 1 })).disabled = !m.n;
        add(m.n + ' / ' + m.den, 'Edit fraction', () => createMath(m.kind, s));
        add('+', 'Shade one more part', () => save({ n: m.n + 1 })).disabled = m.n === m.den;
        const compare = (multiple) => {
          const copy = placeFree(
            {
              ...clone(s),
              group: null,
              id: uuid(),
              order: Date.now(),
              math: { ...m, n: m.n * multiple, den: m.den * multiple }
            },
            shapes().filter((t) => t.type !== 'frame' || t.math)
          );
          op(copy);
          selectObjects([copy]);
          revealPlaced(copy);
        };
        add('Compare', 'Copy at the same scale', () => compare(1));
        if (m.den <= 12) add('×2', 'Compare equivalent fractions', () => compare(2));
      } else if (m.kind === 'answer') {
        add(m.revealed ? 'Hide answer' : 'Reveal answer', 'Toggle answer', () =>
          save({ revealed: !m.revealed })
        );
      } else if (m.kind === 'timer') {
        add('Restart', 'Restart timer', () => save({ end: Date.now() + m.duration * 1000 }));
      } else if (m.kind === 'plot') {
        m.expressions.forEach((expr, i) => {
          const hidden = m.hidden.includes(i);
          const b = add('f' + (i + 1), (hidden ? 'Show ' : 'Hide ') + expr, () =>
            save({ hidden: hidden ? m.hidden.filter((v) => v !== i) : [...m.hidden, i] })
          );
          b.setAttribute('aria-pressed', String(!hidden));
          b.style.borderBottom =
            '3px solid ' + [displayInk(s.color), ...plotPalette(document.body.classList.contains('dark'))][i];
          if (hidden) b.style.textDecoration = 'line-through';
        });
      } else if (m.kind === 'compass') {
        for (const sweep of [90, 180, 360])
          add(sweep + '°', 'Set sweep to ' + sweep + ' degrees', () => save({ sweep }));
      }
      if (!['fraction', 'pie'].includes(m.kind))
        add('Edit', 'Edit selected diagram', () => createMath(m.kind, s));
    }
    add('•••', 'More object actions', (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      menuForSelection(r.left, r.bottom + 4);
    }).setAttribute('aria-haspopup', 'menu');
  }
  quick.hidden = false;
  const rect = objectNodes.get(s.id)?.el.getBoundingClientRect();
  if (!rect || rect.bottom < 0 || rect.top > innerHeight || rect.right < 0 || rect.left > innerWidth) {
    quick.hidden = true;
    return;
  }
  const a = usableArea(),
    w = quick.offsetWidth,
    h = quick.offsetHeight;
  // Keep destructive actions out of the drawing area between nearby objects.
  if (!s.math || multiple || s.locked) {
    quick.style.left = Math.max(6, a.x + (a.w - w) / 2) + 'px';
    quick.style.top = (mobileLayout() ? a.y + a.h - h : a.y) + 'px';
    return;
  }
  const left = Math.max(a.x, Math.min(a.x + a.w - w, rect.x + (rect.width - w) / 2));
  const below = rect.bottom + 14;
  quick.style.left = Math.min(innerWidth - w - 6, left) + 'px';
  quick.style.top =
    Math.max(a.y, Math.min(a.y + a.h - h, below + h <= a.y + a.h ? below : rect.top - h - 14)) + 'px';
}
function snapshotPreview(shapes) {
  const el = node('svg', { 'aria-label': 'Snapshot preview', role: 'img', width: '100%', height: 110 });
  const items = shapes.filter(valid).slice(0, 400);
  if (!items.length) return el;
  const x = Math.min(...items.map((s) => s.x)),
    y = Math.min(...items.map((s) => s.y));
  const w = Math.max(...items.map((s) => s.x + s.w)) - x,
    h = Math.max(...items.map((s) => s.y + s.h)) - y;
  el.setAttribute('viewBox', [x - 10, y - 28, w + 20, h + 40].join(' '));
  for (const s of items) el.append(renderShape({ ...s, id: 'preview-' + uuid() }));
  return el;
}

function updateFollowStatus() {
  let el = $('followStatus');
  if (!followId) {
    if (el) el.hidden = true;
    return;
  }
  if (!el) {
    el = document.createElement('button');
    el.id = 'followStatus';
    el.title = 'Stop following';
    el.onclick = () => {
      followId = null;
      updateFollowStatus();
      toast('Stopped following');
    };
    document.body.append(el);
  }
  el.hidden = false;
  const label = 'Following ' + (remote.get(followId)?.name || 'participant') + ' · Stop';
  if (el.textContent !== label) el.textContent = label;
}
function updateAngleReadout(v) {
  const input = $('angleValue'),
    slider = $('angleSlider');
  if (input) input.value = String(v);
  if (slider) slider.value = String(v);
}
function angleControls(s) {
  const wrap = document.createElement('div');
  wrap.className = 'angle-control';
  const label = document.createElement('label');
  label.textContent = 'Angle · drag the ray or enter degrees';
  label.htmlFor = 'angleSlider';
  const slider = document.createElement('input'),
    number = document.createElement('input');
  slider.type = 'range';
  slider.id = 'angleSlider';
  number.type = 'number';
  number.id = 'angleValue';
  number.setAttribute('aria-label', 'Angle in degrees');
  for (const el of [slider, number]) {
    el.min = '0';
    el.max = '180';
    el.step = '0.1';
    el.value = String(angleDegrees(s.angle ?? 60));
  }
  function preview(value) {
    const r = records.get(s.id);
    if (!r || r.deleted || r.shape.locked || !Number.isFinite(value)) return;
    const v = angleDegrees(value);
    if (!angleDraft || angleDraft.shape.id !== s.id) angleDraft = { version: r, shape: clone(r.shape) };
    angleDraft.shape.angle = v;
    slider.value = String(v);
    if (document.activeElement !== number) number.value = String(v);
    draw(false);
  }
  function commit(value) {
    const d = angleDraft,
      r = records.get(s.id);
    angleDraft = null;
    if (!r || r.deleted || r.shape.locked || (d && !sameVersion(d.version, r))) {
      draw();
      toast('Angle changed by another participant');
      renderPanel();
      return;
    }
    if (!Number.isFinite(value)) {
      draw();
      updateAngleReadout(r.shape.angle ?? 60);
      return;
    }
    const a = angleDegrees(value);
    if (a !== (r.shape.angle ?? 60)) {
      op({ ...r.shape, angle: a });
      angleDefault = a;
    } else draw(false);
    updateAngleReadout(a);
  }
  slider.oninput = () => preview(slider.valueAsNumber);
  slider.onchange = () => commit(slider.valueAsNumber);
  number.oninput = () => {
    if (number.value !== '' && number.valueAsNumber >= 0 && number.valueAsNumber <= 180)
      preview(number.valueAsNumber);
  };
  number.onchange = () => commit(number.valueAsNumber);
  const presets = document.createElement('div');
  presets.className = 'angle-presets';
  for (const a of [30, 45, 60, 90, 120, 180]) {
    const btn = document.createElement('button');
    btn.textContent = a + '°';
    btn.onclick = () => commit(a);
    presets.append(btn);
  }
  wrap.append(label, slider, number, presets);
  panel.append(wrap);
}
const frameBar = document.createElement('div');
frameBar.id = 'frameBar';
frameBar.setAttribute('role', 'group');
frameBar.setAttribute('aria-label', 'Lesson frames');
function action(root, text, title, fn) {
  const b = document.createElement('button');
  b.textContent = text;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.onclick = fn;
  root.append(b);
  return b;
}
action(frameBar, '‹', 'Previous frame', () => jumpFrame(-1));
const frameTitle = action(frameBar, 'Frames', 'Fit current frame', () => jumpFrame(0));
action(frameBar, '›', 'Next frame', () => jumpFrame(1));
action(frameBar, 'Show all', 'Show current frame to everyone', () => shareFrame(currentFrame()));
const goBack = action(document.body, 'Return to my work', 'Return to my work', () => {
  if (!returnView) return;
  pagesPanel.close(false);
  const destination = returnView;
  returnView = null;
  followId = null;
  activeFrame = destination.activeFrame;
  updateFrameBar();
  camera.travel(destination);
});
goBack.id = 'returnToWork';
goBack.hidden = true;
document.body.append(frameBar);
const pagesPanel = mountLessonPages({
  openPage: (id) => {
    const page = records.get(id)?.shape;
    if (page) openFrame(page);
  },
  showPage: (id, before) => shareFrame(records.get(id)?.shape, before),
  addPage: () => createFrame(false, true),
  renamePage(id, label) {
    const page = records.get(id)?.shape;
    if (page && !page.locked && label !== page.label) op({ ...page, label });
  },
  movePage(id, direction) {
    const changed = moveLessonPage(lessonPages(shapes()), id, direction);
    if (changed.length) batchOps(changed.map((s) => ({ s })));
  },
  renderShape,
  onOpen() {
    if (panelMode) {
      panelMode = null;
      renderPanel();
    }
    if (activeFrame && !mobileLayout() && currentFrame()) fit(currentFrame(), !!followId);
  }
});
function currentFrame() {
  return frameList.find((s) => s.id === activeFrame) || frameList[0];
}
function updateFrameBar() {
  if (!document.getElementById('frameBar')) return;
  frameBar.hidden = !frameList.length;
  pagesPanel.setCurrent(activeFrame);
  goBack.hidden = !returnView;
  for (const el of frameBar.children) el.hidden = !frameList.length;
  const f = currentFrame();
  const title = f ? frameList.indexOf(f) + 1 + '/' + frameList.length + '  ' + pageTitle(f) : 'Frames';
  if (frameTitle.textContent !== title) frameTitle.textContent = title;
  frameTitle.title = f?.label || 'Fit current frame';
}
window.addEventListener('lesson-move-viewport', (e) => {
  const { x, y, zoom } = e.detail;
  const next = Math.min(5, Math.max(0.15, Number(zoom) || scale));
  followId = null;
  activeFrame = null;
  camera.travel({ scale: next, ox: innerWidth / 2 - x * next, oy: innerHeight / 2 - y * next });
});
function rememberView() {
  returnView ??= { ...camera.target(), activeFrame };
  updateFrameBar();
}
window.addEventListener('lesson-visit', (e) => {
  const s = records.get(e.detail)?.shape;
  if (!s || s.type !== 'frame' || s.math) return;
  rememberView();
  pagesPanel.close(false);
  openFrame(s);
  toast('Showing ' + pageTitle(s));
});
function openFrame(s) {
  panelMode = null;
  selected = null;
  selectedSet.clear();
  renderPanel();
  focusShape(s);
}
function shareFrame(s, before) {
  if (!s) return;
  const detail = { id: s.id, sent: false };
  window.dispatchEvent(new CustomEvent('lesson-show-frame', { detail }));
  if (detail.sent) {
    before?.();
    openFrame(s);
  }
}
function jumpFrame(dir) {
  if (!frameList.length) return;
  const index = frameList.indexOf(currentFrame());
  openFrame(frameList[(index + dir + frameList.length) % frameList.length]);
}
function usableArea() {
  const mobile = mobileLayout(),
    dock = $('tools').getBoundingClientRect();
  const left = mobile
    ? Math.max(
        12,
        parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--phone-inset')) || 12
      )
    : Math.max(dock.right, pagesPanel.aside.hidden ? 0 : pagesPanel.aside.getBoundingClientRect().right) + 10;
  const top = mobile
    ? Math.max(64, document.querySelector('header').getBoundingClientRect().bottom + 8)
    : frameBar.hidden
      ? 86
      : Math.max(86, frameBar.getBoundingClientRect().bottom + 10);
  const right =
    !panel.hidden && panel.getBoundingClientRect().width && !mobile
      ? panel.getBoundingClientRect().left - 10
      : innerWidth - (mobile ? left : 12);
  const bottom = mobile
    ? Math.min(
        dock.top || innerHeight - 66,
        window.visualViewport?.height || innerHeight,
        goBack.hidden ? innerHeight : goBack.getBoundingClientRect().top
      ) - 12
    : innerHeight - 85;
  return { x: left, y: top, w: Math.max(90, right - left), h: Math.max(80, bottom - top) };
}
function fit(s, following = false) {
  if (!following) followId = null;
  activeFrame = s.type === 'frame' && !s.math ? s.id : null;
  updateFrameBar();
  const next = fitBounds(s, usableArea());
  const target = camera.target();
  if (following && target.scale === next.scale && target.ox === next.ox && target.oy === next.oy) return;
  camera.travel(next);
}
function focusShape(s) {
  fit(s);
}
function revealPlaced(s) {
  requestAnimationFrame(() => {
    const a = usableArea();
    if (
      s.x * scale + ox < a.x ||
      s.y * scale + oy < a.y ||
      (s.x + s.w) * scale + ox > a.x + a.w ||
      (s.y + s.h) * scale + oy > a.y + a.h
    ) {
      const size = Math.min(fitBounds(s, a).scale, scale);
      activeFrame = null;
      followId = null;
      camera.travel({
        scale: size,
        ox: a.x + a.w / 2 - (s.x + s.w / 2) * size,
        oy: a.y + a.h / 2 - (s.y + s.h / 2) * size
      });
    }
  });
}
window.addEventListener('resize', () => {
  draw();
  if (activeFrame && currentFrame()) fit(currentFrame(), !!followId);
});
function createFrame(student = false, fromPages = false) {
  formComposer({
    title: student ? 'Student working area' : 'Lesson frame',
    dock: true,
    fields: [
      {
        key: 'label',
        label: 'Name',
        type: 'text',
        value: student ? 'Student work' : 'Exercise',
        maxLength: 100
      }
    ],
    submit: ({ label }) => {
      let p = { x: (innerWidth * 0.5 - ox) / scale - 260, y: (innerHeight * 0.5 - oy) / scale - 180 };
      let s = {
        ...fresh('frame', p),
        w: 520,
        h: 360,
        label: label.trim().slice(0, 100),
        order: Math.min(0, ...shapes().map((s) => s.order || 0)) - 1,
        pageOrder: nextPageOrder(lessonPages(shapes()))
      };
      const anchor = records.get(activeFrame)?.shape;
      if (anchor) {
        s.x = anchor.x + anchor.w + 36;
        s.y = anchor.y;
      }
      s = placeFree(s, shapes(), true);
      op(s);
      if (fromPages) requestAnimationFrame(() => openFrame(s));
      else {
        selectObjects([s]);
        requestAnimationFrame(() => focusShape(s));
      }
    }
  });
}
function extraPanel() {
  heading('Math & teaching');
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Find a tool…';
  search.setAttribute('aria-label', 'Find a math or teaching tool');
  search.className = 'tool-search';
  panel.append(search);
  search.oninput = () => {
    const q = search.value.toLowerCase().trim();
    for (const el of panel.querySelectorAll('.extra-item'))
      el.hidden = !!q && !el.textContent.toLowerCase().includes(q);
    for (const el of panel.querySelectorAll('.extra-group')) {
      let next = el.nextElementSibling,
        visible = false;
      while (next && !next.classList.contains('extra-group')) {
        if (next.classList.contains('extra-item') && !next.hidden) visible = true;
        next = next.nextElementSibling;
      }
      el.hidden = !visible;
    }
  };
  extraHeading('Drawing');
  extraItem(
    'Laser pointer',
    () => {
      choose('laser');
      panelMode = null;
      renderPanel();
    },
    tool === 'laser'
  );
  extraItem(
    'Highlighter',
    () => {
      choose('highlighter');
      panelMode = null;
      renderPanel();
    },
    tool === 'highlighter'
  );
  extraItem(
    'Object eraser',
    () => {
      choose('objecteraser');
      panelMode = null;
      renderPanel();
    },
    tool === 'objecteraser'
  );
  extraItem('Auto-recognize lines / circles ' + (recognition ? '· On' : '· Off'), () => {
    recognition = !recognition;
    put('lesson-auto-shapes', recognition ? '1' : '0');
    renderPanel();
  });
  extraHeading('Mathematics');
  for (const k of ['plot', 'triangle', 'fraction', 'pie', 'numberline', 'percent'])
    extraItem(mathNames[k], () => createMath(k));
  extraHeading('Instruments');
  for (const k of ['ruler', 'protractor', 'compass', 'setsquare'])
    extraItem(k === 'compass' ? 'Compass diagram' : mathNames[k], () => createMath(k));
  extraHeading('Lesson');
  extraItem('New lesson frame', () => createFrame());
  extraItem('Student working area', () => createFrame(true));
  extraItem('Exercise timer', () => createMath('timer'));
  extraItem('Reveal answer card', () => createMath('answer'));
  extraItem('Save lesson snapshot', () =>
    formComposer({
      title: 'Save lesson',
      dock: true,
      action: 'Save',
      help: 'Stored on this device only.',
      fields: [
        {
          key: 'name',
          label: 'Lesson name',
          type: 'text',
          value: 'Lesson ' + new Date().toLocaleDateString(),
          maxLength: 100
        }
      ],
      submit: async ({ name }) => {
        await saveLesson(name, shapes(), boardId);
        toast('Lesson saved on this device');
      }
    })
  );
  extraItem('Local lesson history', () => {
    panelMode = 'history';
    renderPanel();
  });
  extraItem((minimap.visible ? 'Hide' : 'Show') + ' minimap', minimap.toggle);
  const frames = shapes().filter((s) => s.type === 'frame' && !s.math);
  if (frames.length) {
    extraHeading('Lesson frames');
    for (const s of frames.slice(0, 60)) extraItem(s.label || 'Frame', () => focusShape(s));
  }
}
async function historyPanel() {
  heading('Lesson history');
  note('Saved on this device. Restore adds a copy to the current shared board.');
  const root = document.createElement('div');
  root.className = 'lesson-history';
  panel.append(root);
  try {
    let lessons = await listLessons(boardId);
    if (panelMode !== 'history' || !root.isConnected) return;
    if (!lessons.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No saved lessons yet.';
      root.append(empty);
      return;
    }
    for (const item of lessons.slice(0, 30)) {
      const row = document.createElement('section');
      row.className = 'history-row';
      const h = document.createElement('strong');
      h.textContent = item.name;
      const meta = document.createElement('p');
      meta.textContent = new Date(item.at).toLocaleString() + ' · ' + item.shapes.length + ' objects';
      const actions = document.createElement('div');
      actions.className = 'row';
      function action(label, fn) {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = fn;
        actions.append(b);
        return b;
      }
      function ask(message, apply) {
        const existing = row.querySelector('.history-confirm');
        if (existing) existing.remove();
        const box = document.createElement('div');
        box.className = 'history-confirm';
        const msg = document.createElement('p');
        msg.textContent = message;
        const yes = document.createElement('button'),
          no = document.createElement('button');
        yes.textContent = 'Confirm';
        no.textContent = 'Cancel';
        yes.onclick = () => {
          box.remove();
          apply();
        };
        no.onclick = () => box.remove();
        box.append(msg, yes, no);
        row.append(box);
      }
      action('Preview', () => {
        const existing = row.querySelector('svg');
        if (existing) existing.remove();
        else row.insertBefore(snapshotPreview(item.shapes), actions);
      });
      action('Restore copy', () =>
        ask('Add a copy to this shared board?', () => {
          duplicateObjects(item.shapes, true);
          toast('Snapshot restored as a copy');
        })
      );
      action('Export', () =>
        download(
          new Blob(
            [
              JSON.stringify({
                version: 1,
                kind: 'lesson-board-snapshot',
                name: item.name,
                createdAt: item.at,
                records: item.shapes.map((shape, i) => ({
                  id: shape.id,
                  actor: 'snapshot',
                  clock: i + 1,
                  shape,
                  deleted: false
                }))
              })
            ],
            { type: 'application/json' }
          ),
          'lesson-snapshot.json'
        )
      );
      action('Delete', () =>
        ask('Delete this local snapshot?', () =>
          deleteLesson(item.id)
            .then(renderPanel)
            .catch(() => toast('Could not delete snapshot'))
        )
      );
      row.append(h, meta, actions);
      root.append(row);
    }
  } catch {
    if (root.isConnected) root.textContent = 'History storage is unavailable.';
  }
}
function inEditor(e) {
  return (
    !!e.target?.closest?.('.board-menu') ||
    !!document.body.dataset.toolPalette ||
    !!document.querySelector('dialog[open]') ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) ||
    e.target?.isContentEditable
  );
}
window.addEventListener(
  'keydown',
  (e) => {
    if (inEditor(e) || !(e.ctrlKey || e.metaKey) || e.altKey) return;
    let k = (e.code || '').replace(/^Key/, '').toLowerCase();
    if (k === 'a') {
      e.preventDefault();
      e.stopImmediatePropagation();
      selectObjects(shapes().filter((s) => !s.locked));
    } else if (k === 'd') {
      e.preventDefault();
      e.stopImmediatePropagation();
      duplicateObjects();
    } else if (k === 'g') {
      e.preventDefault();
      e.stopImmediatePropagation();
      groupSelected(e.shiftKey);
    }
  },
  true
);
window.addEventListener(
  'copy',
  (e) => {
    if (inEditor(e) || !selectedObjects().length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    copyObjects();
    try {
      e.clipboardData.setData('application/x-lesson-board', JSON.stringify(boardClipboard));
      e.clipboardData.setData('text/plain', '[Lesson Board objects]');
    } catch {}
  },
  true
);
window.addEventListener(
  'cut',
  (e) => {
    if (inEditor(e) || !selectedObjects().length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    copyObjects(true);
    try {
      e.clipboardData.setData('application/x-lesson-board', JSON.stringify(boardClipboard));
      e.clipboardData.setData('text/plain', '[Lesson Board objects]');
    } catch {}
  },
  true
);
window.addEventListener(
  'paste',
  (e) => {
    if (inEditor(e)) return;
    let raw = e.clipboardData?.getData('application/x-lesson-board');
    if (!raw && e.clipboardData?.getData('text/plain') !== '[Lesson Board objects]') return;
    try {
      let arr = raw ? JSON.parse(raw) : boardClipboard;
      if (!Array.isArray(arr)) return;
      let items = arr.slice(0, 300).filter(valid);
      if (items.length) {
        e.preventDefault();
        e.stopImmediatePropagation();
        duplicateObjects(items);
      }
    } catch {}
  },
  true
);
setInterval(() => {
  for (const el of world.querySelectorAll('[data-timer-end]'))
    el.textContent = timerText(Number(el.dataset.timerEnd));
}, 1000);

function runPaletteTool(id) {
  if (id.startsWith('frame:')) {
    let s = records.get(id.slice(6));
    if (s && !s.deleted) focusShape(s.shape);
    return;
  }
  if (id === 'arrange') {
    if (current()) {
      mobileSelection = selected;
      mobileInspectorOpen = true;
      panelMode = 'properties';
      renderPanel();
    } else toast('Select an object first');
    return;
  }
  if (panelMode === 'extras' || panelMode === 'shapes') {
    panelMode = null;
    renderPanel();
  }
  if (id.startsWith('shape:')) {
    shapeTool = id.slice(6);
    choose('shapes', true);
    if (shapeTool === 'angle') toast('Drag from vertex to draw an angle · Shift snaps to 15°');
    if (shapeTool === 'frame') toast('Drag to create a frame');
    return;
  }
  if (id.startsWith('math:')) {
    createMath(id.slice(5));
    return;
  }
  switch (id) {
    case 'gifs': {
      const area = usableArea();
      const position = { x: (area.x + area.w * 0.2 - ox) / scale, y: (area.y + area.h * 0.22 - oy) / scale };
      const maxSide = Math.min(1200, (Math.min(area.w, area.h) * 0.58) / scale);
      openGifPicker({
        insert: (file, credit, signal) => importImage(file, { credit, signal, position, maxSide }),
        upload: () => $('file').click()
      });
      return;
    }
    case 'recognition':
      recognition = !recognition;
      put('lesson-auto-shapes', recognition ? '1' : '0');
      toast('Shape recognition ' + (recognition ? 'on' : 'off'));
      return;
    case 'lesson-frame':
      createFrame();
      return;
    case 'student-area':
      createFrame(true);
      return;
    case 'minimap':
      minimap.toggle();
      return;
    case 'history':
      panelMode = 'history';
      renderPanel();
      return;
    case 'snapshot':
      formComposer({
        title: 'Save lesson',
        dock: true,
        action: 'Save',
        help: 'Stored on this device only.',
        fields: [
          {
            key: 'name',
            label: 'Lesson name',
            type: 'text',
            value: 'Lesson ' + new Date().toLocaleDateString(),
            maxLength: 100
          }
        ],
        submit: async ({ name }) => {
          await saveLesson(name, shapes(), boardId);
          toast('Lesson saved on this device');
        }
      });
      return;
    default:
      choose(id, true);
      if (panelMode === 'properties' && id !== 'select') {
        panelMode = null;
        renderPanel();
      }
  }
}
const mobileProps = document.createElement('button');
mobileProps.id = 'mobileProperties';
mobileProps.hidden = true;
mobileProps.type = 'button';
mobileProps.setAttribute('aria-label', 'Toggle selected object properties');
mobileProps.onclick = () => {
  mobileInspectorOpen = !mobileInspectorOpen;
  syncMobileInspector();
};
document.body.append(mobileProps);
window.addEventListener('resize', syncMobileInspector);
palette = installToolPalette($('tools'), runPaletteTool, {
  frames: () => lessonPages(shapes()).slice(0, 60),
  isRecognition: () => recognition
});

choose('pen');
view();
draw();
present();
await disk.open();
draw();
if (requestedBoard === null || boardId)
  net = transport({
    room,
    board: boardId,
    actor,
    records,
    receive,
    presence: profile,
    onStatus: (s) => {
      connection = s;
      status();
    },
    onPeers: () => {}
  });
if (!session)
  installBoardLibrary({
    boardId,
    legacyRoom: ls('lesson-last-room'),
    getRecords: () => records,
    canLeave: () => storage === 'Saved locally' && !activeNote && !operations.busy
  });
if (requestedBoard !== null && !boardId) {
  status();
  toast('Invalid board link. Open My boards to continue.');
}
