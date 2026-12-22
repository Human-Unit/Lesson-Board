const easeOut = (t) => 1 - (1 - t) ** 3;

export function motionEnabled() {
  return (
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !document.body.classList.contains('performance')
  );
}

export function cameraMotion(read, paint) {
  let frame = 0;
  let destination = null;

  function cancel() {
    const stopped = Boolean(frame);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    destination = null;
    return stopped;
  }

  function travel(next, duration = 220) {
    cancel();
    const start = read();
    if (!motionEnabled() || (start.scale === next.scale && start.ox === next.ox && start.oy === next.oy)) {
      paint(next, true);
      return;
    }

    destination = next;
    const started = performance.now();
    function tick(now) {
      if (now - started >= duration || !motionEnabled()) {
        cancel();
        paint(next, true);
        return;
      }

      const t = easeOut(Math.max(0, (now - started) / duration));
      paint(
        {
          scale: start.scale + (next.scale - start.scale) * t,
          ox: start.ox + (next.ox - start.ox) * t,
          oy: start.oy + (next.oy - start.oy) * t
        },
        false
      );
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }

  return { travel, cancel, target: () => destination ?? read() };
}
