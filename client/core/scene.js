// Compute a conservative axis-aligned extent for rotated objects.
export function overlaps(s, box, padding = 0) {
  const angle = ((s.rot || 0) * Math.PI) / 180,
    c = Math.abs(Math.cos(angle)),
    d = Math.abs(Math.sin(angle));
  const x = s.x + s.w / 2,
    y = s.y + s.h / 2;
  const w = (s.w * c + s.h * d) / 2 + padding,
    h = (s.h * c + s.w * d) / 2 + padding;
  return x + w >= box.left && x - w <= box.right && y + h >= box.top && y - h <= box.bottom;
}
export function trailBounds(points) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x);
    right = Math.max(right, p.x);
    top = Math.min(top, p.y);
    bottom = Math.max(bottom, p.y);
  }
  return { left, right, top, bottom };
}
export function viewport(ox, oy, scale, width, height, margin = 0) {
  return {
    left: (-ox - margin) / scale,
    top: (-oy - margin) / scale,
    right: (width - ox + margin) / scale,
    bottom: (height - oy + margin) / scale
  };
}
export function contains(outer, inner) {
  return (
    outer &&
    outer.left <= inner.left &&
    outer.top <= inner.top &&
    outer.right >= inner.right &&
    outer.bottom >= inner.bottom
  );
}
