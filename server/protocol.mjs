import { shapeTypes } from '../shared/shapes.js';
const MAX_RECORD = 4_400_000;
import { newer } from '../shared/versions.js';
const validId = (x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(x);
const validColor = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
const types = new Set(shapeTypes);
function validShape(s) {
  return (
    s &&
    validId(s.id) &&
    types.has(s.type) &&
    [s.x, s.y, s.w, s.h].every(Number.isFinite) &&
    s.w > 0 &&
    s.h > 0 &&
    Math.max(Math.abs(s.x), Math.abs(s.y), s.w, s.h) < 1e7 &&
    (!s.src ||
      (typeof s.src === 'string' &&
        s.src.length < MAX_RECORD &&
        /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/.test(s.src))) &&
    (!s.points ||
      (Array.isArray(s.points) &&
        s.points.length <= 20000 &&
        s.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))) &&
    (!s.math || (typeof s.math === 'object' && JSON.stringify(s.math).length < 12000))
  );
}
function validRecord(r) {
  if (
    !r ||
    Object.hasOwn(r, 'media') ||
    !validId(r.id) ||
    !validId(r.actor) ||
    !Number.isSafeInteger(r.clock) ||
    r.clock < 0 ||
    (!r.deleted && (!validShape(r.shape) || r.shape.id !== r.id))
  )
    return false;
  return true;
}
function validNav(m) {
  return (
    (!m.target || validId(m.target)) &&
    Number.isFinite(m.x) &&
    Number.isFinite(m.y) &&
    Math.abs(m.x) < 1e7 &&
    Math.abs(m.y) < 1e7 &&
    Number.isFinite(m.zoom) &&
    m.zoom >= 0.15 &&
    m.zoom <= 5
  );
}
function asPresence(m, id) {
  if (
    !m ||
    m.id !== id ||
    !validColor(m.color) ||
    !Number.isFinite(m.x) ||
    !Number.isFinite(m.y) ||
    Math.abs(m.x) >= 1e7 ||
    Math.abs(m.y) >= 1e7 ||
    typeof m.name !== 'string'
  )
    return null;
  const p = {
    kind: 'presence',
    from: id,
    id,
    name: m.name.slice(0, 40),
    color: m.color,
    x: m.x,
    y: m.y,
    seq: m.seq
  };
  if (m.camera && validNav(m.camera))
    p.camera = {
      x: m.camera.x,
      y: m.camera.y,
      zoom: m.camera.zoom,
      frame: validId(m.camera.frame) ? m.camera.frame : null
    };
  return p;
}

export { MAX_RECORD, newer, validId, validShape, validRecord, validNav, asPresence };
