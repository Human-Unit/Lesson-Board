import { localPoint } from '../tools/geometry-tools.js';
import { overlaps } from './scene.js';

export function objectName(s) {
  if (s.math) return 'Diagram';
  const names = {
    rect: 'Rectangle',
    right: 'Right triangle',
    pen: s.highlighter ? 'Highlighter' : 'Pen stroke',
    axes: 'Coordinate axes',
    latex: 'Formula',
    sticky: 'Sticky note'
  };
  return names[s.type] || s.type[0].toUpperCase() + s.type.slice(1);
}

export function selectionFor(shapes, hit, only = false) {
  if (!hit) return [];
  if (only || !hit.group) return [hit];
  return [...shapes.filter((s) => s.id !== hit.id && s.group === hit.group), hit];
}

// Test the actual drawing paths without adding invisible elements to the board
// or its exports. Coordinates are local to the rotated SVG object.
let context;
function pathOf(el) {
  const path = new Path2D();
  const value = (name) => el[name].baseVal.value;
  switch (el.localName) {
    case 'ellipse':
      path.ellipse(value('cx'), value('cy'), value('rx'), value('ry'), 0, 0, 2 * Math.PI);
      break;
    case 'polygon':
      for (const p of el.points) path.lineTo(p.x, p.y);
      path.closePath();
      break;
    case 'line':
      path.moveTo(value('x1'), value('y1'));
      path.lineTo(value('x2'), value('y2'));
      break;
    case 'path':
      return new Path2D(el.getAttribute('d'));
    default:
      return null;
  }
  return path;
}
function hitRegion(el, point, tolerance) {
  context ??= document.createElement('canvas').getContext('2d');
  context.lineCap = context.lineJoin = 'round';
  let inside = false;
  for (const child of el.children) {
    const path = pathOf(child);
    if (!path) continue;
    context.lineWidth = Number(child.getAttribute('stroke-width') || 1) + 2 * tolerance;
    if (context.isPointInStroke(path, point.x, point.y)) return 'edge';
    if (
      (child.localName === 'polygon' || child.localName === 'ellipse') &&
      context.isPointInPath(path, point.x, point.y)
    )
      inside = true;
  }
  return inside ? 'inside' : null;
}

export function objectsAt(world, nodes, client, point, tolerance) {
  const direct = new Set(),
    edges = [],
    interiors = [];
  for (const element of document.elementsFromPoint(client.clientX, client.clientY)) {
    const group = element.closest('#world [data-id]');
    if (group) direct.add(group.dataset.id);
  }
  const box = { left: point.x, right: point.x, top: point.y, bottom: point.y };
  for (let el = world.lastElementChild; el; el = el.previousElementSibling) {
    const id = el.dataset.id,
      s = nodes.get(id)?.shape;
    if (!s || s.math || s.type === 'frame' || direct.has(id)) continue;
    if (!overlaps(s, box, tolerance + (s.width || 3) * (s.highlighter ? 1.5 : 1))) continue;
    const region = hitRegion(el, localPoint(s, point), tolerance);
    if (region === 'edge') edges.push(id);
    if (region === 'inside') interiors.push(id);
  }
  return [...direct, ...edges, ...interiors];
}
