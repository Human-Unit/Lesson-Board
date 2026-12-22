// At most one transient update per tick, even when a stylus fires at 240 Hz.
// Keep the newest sample and send the trailing position after movement stops.
export function createMotion(
  emit,
  now = () => performance.now(),
  schedule = setTimeout,
  cancel = clearTimeout
) {
  let timer = null,
    last = -Infinity,
    latest = null;
  function flush() {
    timer = null;
    if (!latest) return;
    const event = latest;
    latest = null;
    last = now();
    emit(event);
  }
  function push(event) {
    latest = event;
    if (timer !== null) return;
    const wait = 24 - (now() - last);
    if (wait <= 0) flush();
    else timer = schedule(flush, Math.ceil(wait));
  }
  function clear(id) {
    if (id !== undefined && latest?.shape?.id !== id) return false;
    if (timer !== null) cancel(timer);
    latest = null;
    timer = null;
    return true;
  }
  return { push, clear };
}

// A preview is replaceable. The complete original, including stylus pressure,
// is sent on release. Sampling cost stays bounded even on very long strokes.
export function previewShape(shape) {
  const { points, ...rest } = shape;
  delete rest.pressures;
  const count = Math.min(144, points.length),
    sample = [];
  for (let i = 0; i < count; i++) {
    const [x, y] = points[Math.round((i * (points.length - 1)) / Math.max(1, count - 1))];
    const q = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
    // Collapse only collinear points in the same direction. Keep turns and reversals.
    if (sample.length >= 2) {
      const [ax, ay] = sample.at(-2),
        [bx, by] = sample.at(-1);
      const u = bx - ax,
        v = by - ay,
        dx = q[0] - bx,
        dy = q[1] - by;
      if (Math.abs(u * dy - v * dx) < 1e-8 && u * dx + v * dy >= 0) sample.pop();
    }
    sample.push(q);
  }
  return { ...rest, points: sample };
}
