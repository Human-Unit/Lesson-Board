export const DEFAULT_CONTROLS = Object.freeze({
  panButton: 'both',
  wheelMode: 'pan',
  wheelSpeed: 1,
  invertWheel: false
});
export function normalizeControls(input = {}) {
  const v = input && typeof input === 'object' ? input : {};
  return {
    panButton: ['middle', 'right', 'both'].includes(v.panButton) ? v.panButton : DEFAULT_CONTROLS.panButton,
    wheelMode: ['pan', 'zoom'].includes(v.wheelMode) ? v.wheelMode : DEFAULT_CONTROLS.wheelMode,
    wheelSpeed: [0.5, 0.75, 1, 1.25, 1.5, 2].includes(Number(v.wheelSpeed)) ? Number(v.wheelSpeed) : 1,
    invertWheel: v.invertWheel === true
  };
}
export function canPan(button, pref) {
  return (
    (button === 1 && (pref.panButton === 'middle' || pref.panButton === 'both')) ||
    (button === 2 && (pref.panButton === 'right' || pref.panButton === 'both'))
  );
}
export function wheelAction(e, pref, viewportHeight = 800) {
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? viewportHeight : 1;
  const factor = unit * pref.wheelSpeed * (pref.invertWheel ? -1 : 1);
  const zoom = !!(e.ctrlKey || e.metaKey || (pref.wheelMode === 'zoom' && !e.shiftKey));
  let x = (Number(e.deltaX) || 0) * factor,
    y = (Number(e.deltaY) || 0) * factor;
  if (zoom) return { deltaX: 0, deltaY: Math.max(-180, Math.min(180, y)), ctrlKey: true };
  if (e.shiftKey && x === 0) {
    x = y;
    y = 0;
  }
  return { deltaX: x || 0, deltaY: y || 0, ctrlKey: false };
}
export function rightDrag(d, e) {
  return Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4;
}
export function panDelta(previous, current) {
  return { deltaX: previous.x - current.x, deltaY: previous.y - current.y };
}
// Coalesce camera events per animation frame while preserving zoom anchors and order.
export function createCameraBatch(request, cancel, apply) {
  let pending = [],
    frame = null;
  function flush() {
    if (frame !== null) {
      cancel(frame);
      frame = null;
    }
    const work = pending;
    pending = [];
    for (const item of work) apply(item.data, item.point);
  }
  function push(data, point) {
    if (!data.deltaX && !data.deltaY) return;
    const last = pending.at(-1);
    const same =
      last &&
      last.data.ctrlKey === data.ctrlKey &&
      (!data.ctrlKey || (last.point.clientX === point.clientX && last.point.clientY === point.clientY));
    if (same) {
      last.data.deltaX += data.deltaX;
      last.data.deltaY += data.deltaY;
      last.point = point;
    } else pending.push({ data: { ...data }, point: { clientX: point.clientX, clientY: point.clientY } });
    if (frame === null)
      frame = request(() => {
        frame = null;
        flush();
      });
  }
  return { push, flush };
}
