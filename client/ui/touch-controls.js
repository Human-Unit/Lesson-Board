// Pointer-event arbitration and camera math, independent of rendering.
export function pinchSample(points) {
  const [a, b] = points;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
}
export function pinchCamera(start, first, next) {
  const scale = Math.max(0.15, Math.min(5, (start.scale * next.d) / first.d));
  return {
    scale,
    ox: next.x - ((first.x - start.ox) * scale) / start.scale,
    oy: next.y - ((first.y - start.oy) * scale) / start.scale
  };
}
export function touchState() {
  let points = new Map(),
    blocked = false;
  return {
    down(id, p) {
      points.set(id, p);
      if (points.size >= 2) blocked = true;
      return blocked;
    },
    move(id, p) {
      if (points.has(id)) points.set(id, p);
      return blocked;
    },
    up(id) {
      const was = blocked;
      points.delete(id);
      if (!points.size) blocked = false;
      return was;
    },
    has: (id) => points.has(id),
    count: () => points.size,
    blocked: () => blocked,
    sample: () => pinchSample([...points.values()].slice(0, 2)),
    reset() {
      points.clear();
      blocked = false;
    }
  };
}
export function installTouch(board, { camera, apply, cancel }) {
  const state = touchState();
  let start = null,
    first = null;
  const pos = (e) => ({ x: e.clientX, y: e.clientY }),
    stop = (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
  // The pen owns its stroke. Ignore overlapping fingers until they lift,
  // including the trailing pointerup that would otherwise commit a partial line.
  let pen = null,
    frame = 0,
    pending = null;
  const ignored = new Set();
  function paint() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (pending) {
      apply(pending);
      pending = null;
    }
  }
  function begin() {
    paint();
    first = state.sample();
    start = camera();
  }
  function capture(e) {
    try {
      board.setPointerCapture(e.pointerId);
    } catch {}
  }
  board.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'pen') {
        if (pen !== null && pen !== e.pointerId) {
          ignored.add(e.pointerId);
          stop(e);
          return;
        }
        if (state.count()) {
          paint();
          cancel();
          state.reset();
          start = null;
          first = null;
        }
        pen = e.pointerId;
        return;
      }
      if (pen !== null) {
        ignored.add(e.pointerId);
        capture(e);
        stop(e);
        return;
      }
      if (e.pointerType !== 'touch') {
        if (state.count()) {
          ignored.add(e.pointerId);
          stop(e);
        }
        return;
      }
      const was = state.blocked();
      state.down(e.pointerId, pos(e));
      if (!state.blocked()) return;
      if (!was) cancel();
      if (state.count() === 2) begin();
      capture(e);
      stop(e);
    },
    true
  );
  board.addEventListener(
    'pointermove',
    (e) => {
      if (ignored.has(e.pointerId) || (pen !== null && e.pointerId !== pen)) {
        stop(e);
        return;
      }
      if (e.pointerType !== 'touch') {
        if (state.count()) stop(e);
        return;
      }
      if (!state.has(e.pointerId)) {
        stop(e);
        return;
      }
      if (state.move(e.pointerId, pos(e))) {
        if (state.count() >= 2 && first) {
          pending = pinchCamera(start, first, state.sample());
          if (!frame) frame = requestAnimationFrame(paint);
        }
        stop(e);
      }
    },
    true
  );
  function end(e) {
    if (ignored.delete(e.pointerId)) {
      stop(e);
      return;
    }
    if (e.pointerId === pen) {
      pen = null;
      return;
    }
    if (e.pointerType !== 'touch') return;
    if (!state.has(e.pointerId)) {
      stop(e);
      return;
    }
    if (state.up(e.pointerId)) {
      paint();
      if (state.count() >= 2) begin();
      else {
        first = null;
        start = null;
      }
      stop(e);
    }
  }
  board.addEventListener('pointerup', end, true);
  board.addEventListener('pointercancel', end, true);
  board.addEventListener('lostpointercapture', (e) => {
    ignored.delete(e.pointerId);
    if (e.pointerId === pen) {
      pen = null;
      cancel();
    }
    if (state.has(e.pointerId)) {
      const was = state.up(e.pointerId);
      paint();
      if (was && state.count() >= 2) begin();
      else if (was) {
        first = null;
        start = null;
      } else cancel();
    }
  });
  window.addEventListener('blur', () => {
    if (state.count() || pen !== null) cancel();
    ignored.clear();
    pen = null;
    state.reset();
    first = null;
    start = null;
    pending = null;
    paint();
  });
}
export function mobileLayout() {
  return matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 600px)').matches;
}
export function installViewport() {
  const root = document.documentElement;
  function update() {
    const v = window.visualViewport,
      h = v?.height || innerHeight,
      y = v?.offsetTop || 0;
    root.style.setProperty('--visual-height', Math.round(h) + 'px');
    root.style.setProperty('--visual-top', Math.round(y) + 'px');
    root.classList.toggle('mobile-keyboard', innerHeight - h > 120);
  }
  window.addEventListener('resize', update);
  window.visualViewport?.addEventListener('resize', update);
  window.visualViewport?.addEventListener('scroll', update);
  update();
}
