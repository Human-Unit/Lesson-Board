// Lesson Board v13: keyboard routing for canvas tools, history and focus.
const toolKeys = Object.freeze({
  p: 'pen',
  v: 'pan',
  q: 'select',
  e: 'eraser',
  t: 'text',
  m: 'latex',
  s: 'shapes',
  l: 'line',
  a: 'arrow',
  i: 'image',
  n: 'sticky',
  h: 'pan'
});
export function physicalKey(e) {
  if (/^Key[A-Z]$/.test(e.code || '')) return e.code.slice(3).toLowerCase();
  if (e.code === 'Space') return 'space';
  return String(e.key || '').toLowerCase();
}
export function isTextContext(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (el.isContentEditable || el.closest?.('[contenteditable="true"],[role="textbox"]')) return true;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT')
    return ![
      'range',
      'color',
      'checkbox',
      'radio',
      'button',
      'submit',
      'reset',
      'file',
      'hidden',
      'image'
    ].includes(String(el.type || 'text').toLowerCase());
  return false;
}
export function resolveShortcut(e, editing = false) {
  if (editing || e.isComposing || e.altKey || e.getModifierState?.('AltGraph')) return null;
  const k = physicalKey(e);
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
    if (k === 'y' && !e.shiftKey) return 'redo';
    return null;
  }
  if (k === 'space' || k === ' ') return 'space';
  if (k === 'delete' || k === 'backspace') return 'delete';
  if (k === 'escape' || k === 'esc') return 'escape';
  if (e.repeat || e.shiftKey) return null;
  if (k === 'b') return 'bring';
  if (toolKeys[k]) return 'tool:' + toolKeys[k];
  return null;
}
export function installShortcuts() {
  let forwarding = false,
    spaceDown = false;
  const $ = (id) => document.getElementById(id),
    board = () => $('board');
  function editing(e) {
    return (
      !!e.target?.closest?.('.board-menu') ||
      !!document.body.dataset.toolPalette ||
      !!document.querySelector('dialog[open]') ||
      isTextContext(e.target) ||
      isTextContext(document.activeElement)
    );
  }
  function suppress(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function blurControl() {
    let a = document.activeElement;
    if (a && a !== document.body && !isTextContext(a) && a !== board()) a.blur?.();
  }
  function forward(type, key, code) {
    forwarding = true;
    try {
      window.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
    } finally {
      forwarding = false;
    }
  }
  function activate(id) {
    const b = $(id);
    if (b && !b.disabled) b.click();
  }
  function keydown(e) {
    if (forwarding || e.defaultPrevented) return;
    if (e.key === 'Escape' && document.body.dataset.toolPalette) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.dispatchEvent(new Event('lesson-tool-close'));
      return;
    }
    if (
      !document.querySelector('dialog[open]') &&
      (e.ctrlKey || e.metaKey) &&
      !e.altKey &&
      physicalKey(e) === 'k'
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.dispatchEvent(new Event('lesson-tool-search'));
      return;
    }
    if (e.key === 'Escape' && document.body.dataset.composer) {
      e.preventDefault();
      e.stopImmediatePropagation();
      window.dispatchEvent(new Event('lesson-close-composer'));
      return;
    }
    if (e.key === 'Escape' && document.body.dataset.lessonPages) {
      suppress(e);
      window.dispatchEvent(new Event('lesson-pages-escape'));
      return;
    }
    const blocked = editing(e);
    const k = physicalKey(e);
    if (!blocked && (e.ctrlKey || e.metaKey) && k === 'v') {
      // Let the browser deliver native clipboard paste to the canvas rather than a slider.
      blurControl();
      return;
    }
    const action = resolveShortcut(e, blocked);
    if (!action) return;
    if (!board() || !$('tools')?.querySelector('[data-tool]')) return;
    suppress(e);
    blurControl();
    if (action === 'undo' || action === 'redo') {
      activate(action);
      return;
    }
    if (action.startsWith('tool:')) {
      $('tools')
        .querySelector('[data-tool="' + action.slice(5) + '"]')
        ?.click();
      return;
    }
    if (action === 'bring') {
      activate('bringAll');
      return;
    }
    if (action === 'space') {
      if (!spaceDown) {
        spaceDown = true;
        forward('keydown', ' ', 'Space');
      }
      return;
    }
    if (action === 'delete') {
      forward('keydown', 'Delete', 'Delete');
      return;
    }
    if (action === 'escape') {
      forward('keydown', 'Escape', 'Escape');
      return;
    }
  }
  function keyup(e) {
    if (forwarding) return;
    if (spaceDown && (physicalKey(e) === 'space' || e.key === ' ')) {
      spaceDown = false;
      suppress(e);
      forward('keyup', ' ', 'Space');
    }
  }
  function resetSpace() {
    if (spaceDown) {
      spaceDown = false;
      forward('keyup', ' ', 'Space');
    }
  }
  window.addEventListener('keydown', keydown, true);
  window.addEventListener('keyup', keyup, true);
  window.addEventListener('blur', resetSpace);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resetSpace();
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (board()?.contains(e.target)) {
        let active = document.activeElement;
        if (active && active !== document.body) active.blur?.();
      }
    },
    true
  );
  // Native form controls keep their usual keyboard navigation; a completed toolbar interaction returns focus.
  document.addEventListener(
    'change',
    (e) => {
      const a = e.target;
      if (
        a instanceof HTMLElement &&
        a.closest('.glass') &&
        !isTextContext(a) &&
        ['range', 'color', 'checkbox', 'radio'].includes(a.type)
      )
        a.blur();
    },
    true
  );
  document.addEventListener(
    'click',
    (e) => {
      const b = e.target?.closest?.('button');
      if (b?.closest('.glass') && e.detail > 0) b.blur();
    },
    false
  );
  return () => {
    window.removeEventListener('keydown', keydown, true);
    window.removeEventListener('keyup', keyup, true);
    window.removeEventListener('blur', resetSpace);
  };
}
