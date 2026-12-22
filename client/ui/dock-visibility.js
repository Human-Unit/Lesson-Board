import { mobileLayout } from './touch-controls.js';

export function installDockVisibility() {
  const body = document.body,
    dock = document.querySelector('.edge-dock');
  const board = document.getElementById('board');
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.id = 'dock-handle';
  handle.setAttribute('aria-controls', 'tools');
  dock.after(handle);
  let hidden = false,
    focus = false,
    idle = false,
    start = null;
  try {
    hidden = localStorage.getItem('lesson-dock-hidden') === 'true';
  } catch {}
  function apply() {
    const tucked = focus || hidden || idle;
    body.classList.toggle('controls-idle', idle);
    if (tucked) window.dispatchEvent(new Event('lesson-tool-close'));
    body.classList.toggle('dock-hidden', tucked);
    body.classList.toggle('canvas-focus', focus);
    dock.inert = tucked;
    handle.setAttribute('aria-expanded', String(!tucked));
    handle.title = idle
      ? 'Show controls'
      : focus
        ? 'Show interface (Tab)'
        : tucked
          ? 'Show tools'
          : 'Hide tools';
    handle.setAttribute('aria-label', handle.title);
    if (tucked) document.querySelector('.rail-tooltip')?.setAttribute('hidden', '');
  }
  // Idle visibility is temporary and independent of the saved dock preference.
  let delay,
    timer,
    lastActivity = 0;
  const pointers = new Set();
  const chrome =
    'header.glass,#people,.glass.zoom,#inkControls,#frameBar,.edge-dock,#phoneFrame,#dock-handle';
  const hovered = chrome
    .split(',')
    .map((s) => s + ':hover')
    .join(',');
  function hasOpenPanel() {
    const panel = document.getElementById('panel');
    return !panel.hidden && (!mobileLayout() || !panel.classList.contains('mobile-properties-collapsed'));
  }
  function busy() {
    return (
      document.hidden ||
      pointers.size ||
      body.dataset.toolPalette ||
      body.dataset.composer ||
      body.dataset.lessonPages ||
      body.dataset.phoneSheet ||
      hasOpenPanel() ||
      document.querySelector('dialog[open],.board-menu:not([hidden]),.stroke-menu:not([hidden])') ||
      document.activeElement?.matches('input,textarea,select,[contenteditable=true],button:focus-visible') ||
      (matchMedia('(hover:hover)').matches && document.querySelector(hovered))
    );
  }
  function checkIdle() {
    timer = null;
    if (!delay || focus || idle || document.hidden) return;
    const left = delay - (performance.now() - lastActivity);
    if (left > 0) {
      timer = setTimeout(checkIdle, left);
      return;
    }
    if (busy()) {
      timer = setTimeout(checkIdle, 1000);
      return;
    }
    idle = true;
    apply();
  }
  function activity() {
    if (idle) {
      idle = false;
      apply();
    }
    lastActivity = performance.now();
    if (delay && !focus && timer === null) timer = setTimeout(checkIdle, delay);
  }
  function configure() {
    clearTimeout(timer);
    timer = null;
    const seconds = Number(body.dataset.idleSeconds);
    delay = [0, 3, 5, 10].includes(seconds) ? seconds * 1000 : 5000;
    activity();
  }
  window.addEventListener('lesson-idle-change', configure);
  window.addEventListener(
    'pointerdown',
    (e) => {
      pointers.add(e.pointerId);
      if (e.target !== handle && !idle) activity();
    },
    true
  );
  function release(e) {
    pointers.delete(e.pointerId);
    if (!idle) activity();
  }
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, release, true);
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.buttons || e.pointerType === 'touch' || e.target === handle || pointers.size) return;
      activity();
    },
    { passive: true }
  );
  window.addEventListener('blur', () => pointers.clear());
  window.addEventListener('focus', activity);
  document.addEventListener('visibilitychange', activity);
  window.addEventListener(
    'keydown',
    (e) => {
      // The first Tab after a timeout reveals the UI instead of hiding it again.
      if (idle && e.key === 'Tab' && !e.shiftKey && (e.target === body || e.target === board))
        e.preventDefault();
      activity();
    },
    true
  );
  window.addEventListener('lesson-tool-search', activity, true);
  window.addEventListener('contextmenu', activity, true);
  window.addEventListener('wheel', activity, { passive: true });
  document.addEventListener('focusin', (e) => {
    if (e.target !== handle) activity();
  });
  function setHidden(value) {
    hidden = value;
    try {
      localStorage.setItem('lesson-dock-hidden', String(value));
    } catch {}
    apply();
  }
  function reveal() {
    focus = false;
    idle = false;
    setHidden(false);
    activity();
  }
  handle.onclick = (event) => {
    if (idle) activity();
    else if (focus || hidden) reveal();
    else setHidden(true);
    if (event.detail) handle.blur();
  };
  handle.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    handle.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY };
  };
  handle.onpointercancel = () => (start = null);
  handle.onpointerup = (e) => {
    if (!start || !e.isPrimary) return;
    const delta = mobileLayout() ? start.y - e.clientY : e.clientX - start.x;
    start = null;
    if (Math.abs(delta) < 12) return;
    // A swipe can be followed by a synthetic click.
    handle.addEventListener('click', block, { capture: true, once: true });
    function block(event) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
    setTimeout(() => handle.removeEventListener('click', block, true), 350);
    if (delta > 0) reveal();
    else if (!idle) setHidden(true);
    handle.blur();
  };
  window.addEventListener('lesson-dock-auto', (e) => {
    if (!e.detail && hidden) reveal();
  });
  window.addEventListener('lesson-drawing-start', () => {
    if (!hidden && !focus) setHidden(true);
  });
  window.addEventListener(
    'lesson-tool-search',
    () => {
      if (focus || hidden) reveal();
    },
    true
  );
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape' && focus) {
      focus = false;
      apply();
      activity();
      return;
    }
    if (e.key !== 'Tab' || e.repeat || ![body, board, document.documentElement].includes(e.target)) return;
    if (
      !focus &&
      (body.dataset.toolPalette ||
        body.dataset.composer ||
        body.dataset.lessonPages ||
        body.dataset.phoneSheet ||
        hasOpenPanel() ||
        document.querySelector('dialog[open],.board-menu:not([hidden]),.stroke-menu:not([hidden])'))
    )
      return;
    e.preventDefault();
    focus = !focus;
    apply();
    activity();
  });
  // A keyboard-triggered tool may need its properties or a creation form.
  new MutationObserver(() => {
    if (focus && (body.dataset.composer || body.dataset.lessonPages || body.dataset.toolPalette)) {
      focus = false;
      apply();
    }
    activity();
  }).observe(body, {
    attributes: true,
    attributeFilter: ['data-composer', 'data-lesson-pages', 'data-tool-palette', 'data-phone-sheet']
  });
  configure();
  apply();
}
