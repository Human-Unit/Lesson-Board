// One nonmodal editing surface. Drafts never modify shared records until Apply.
import { mobileLayout } from './touch-controls.js';
export function placePopover(anchor, size, viewport, margin = 12) {
  const w = Math.min(size.width, viewport.width - 2 * margin),
    h = Math.min(size.height, viewport.height - 2 * margin);
  let x = anchor.x + 14,
    y = anchor.y + 14;
  if (x + w > viewport.width - margin) x = anchor.x - w - 14;
  if (y + h > viewport.height - margin) y = anchor.y - h - 14;
  return {
    left: Math.max(margin, Math.min(x, viewport.width - w - margin)),
    top: Math.max(margin, Math.min(y, viewport.height - h - margin))
  };
}
let active = null;
export function previewSurface(ink) {
  const rgb = /^#[0-9a-f]{6}$/i.test(ink || '')
    ? [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16) / 255)
    : [0.2, 0.2, 0.2];
  const linear = rgb.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return l > 0.179 ? '#252930' : '#f6f7f8';
}
export function sameVersion(a, b) {
  return !!a && !!b && a.actor === b.actor && a.clock === b.clock && !b.deleted;
}

export function closeComposer() {
  if (!active) return false;
  const current = active;
  active = null;
  current.element.hidden = true;
  current.element.removeAttribute('data-editor-mode');
  delete document.body.dataset.composer;
  current.onClose?.();
  if (current.remove) current.element.remove();
  return true;
}
export function showComposer(
  element,
  { dock = false, anchor = null, onClose = null, remove = false, focus = null } = {}
) {
  if (active?.element !== element) closeComposer();
  else active = null;
  active = { element, onClose, remove, layout: null };
  element.hidden = false;
  element.dataset.editorMode = dock ? 'dock' : 'popover';
  document.body.dataset.composer = dock ? 'dock' : 'popover';
  function layout() {
    if (active?.element !== element || dock || mobileLayout()) return;
    const p = placePopover(
      anchor || { x: innerWidth * 0.5, y: innerHeight * 0.35 },
      { width: element.offsetWidth, height: element.offsetHeight },
      { width: innerWidth, height: innerHeight }
    );
    element.style.left = p.left + 'px';
    element.style.top = p.top + 'px';
  }
  element.style.removeProperty('left');
  element.style.removeProperty('top');
  active.layout = layout;
  layout();
  requestAnimationFrame(layout);
  if (focus) focus.focus({ preventScroll: true });
  return layout;
}
export function composerOpen() {
  return !!active;
}
const drafts = new Map();
export function formComposer({
  title,
  draftKey = '',
  fields = [],
  anchor,
  dock = false,
  action = 'Insert',
  submit,
  preview,
  help = '',
  advanced = []
}) {
  const box = document.createElement('section');
  box.className = 'lesson-composer';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', title);
  const form = document.createElement('form');
  form.noValidate = true;
  const head = document.createElement('div');
  head.className = 'composer-head';
  const h = document.createElement('h3');
  h.textContent = title;
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'composer-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Close editor');
  close.onclick = closeComposer;
  head.append(h, close);
  form.append(head);
  if (help) {
    const p = document.createElement('p');
    p.className = 'composer-hint';
    p.textContent = help;
    form.append(p);
  }
  const inputs = {};
  function add(list, root) {
    for (const f of list) {
      const l = document.createElement('label');
      l.className = 'composer-field';
      const label = document.createElement('span');
      label.textContent = f.label;
      const input = document.createElement(
        f.type === 'textarea' ? 'textarea' : f.type === 'select' ? 'select' : 'input'
      );
      if (f.type === 'select') {
        for (const [value, text] of f.options || []) {
          const opt = document.createElement('option');
          opt.value = value;
          opt.textContent = text;
          input.append(opt);
        }
      } else if (f.type !== 'textarea') input.type = f.type || 'number';
      else input.rows = f.rows || 2;
      for (const k of ['min', 'max', 'step', 'placeholder', 'maxLength'])
        if (f[k] !== undefined) input[k] = f[k];
      if (input.type === 'number' && f.step === undefined) input.step = 'any';
      input.value = f.value ?? '';
      input.required = f.required !== false;
      l.append(label, input);
      root.append(l);
      inputs[f.key] = input;
    }
  }
  const body = document.createElement('div');
  body.className = 'composer-fields';
  add(fields, body);
  form.append(body);
  if (advanced.length) {
    const details = document.createElement('details');
    details.className = 'composer-advanced';
    const summary = document.createElement('summary');
    summary.textContent = 'Advanced settings';
    details.append(summary);
    const area = document.createElement('div');
    area.className = 'composer-fields';
    add(advanced, area);
    details.append(area);
    form.append(details);
  }
  const view = document.createElement('div');
  view.className = 'composer-preview';
  view.hidden = !preview;
  form.append(view);
  const error = document.createElement('p');
  error.className = 'composer-error';
  error.setAttribute('role', 'status');
  form.append(error);
  const actions = document.createElement('div');
  actions.className = 'composer-actions';
  const cancel = document.createElement('button'),
    apply = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = 'Cancel';
  cancel.onclick = closeComposer;
  apply.type = 'submit';
  apply.className = 'primary';
  apply.textContent = action;
  actions.append(cancel, apply);
  form.append(actions);
  box.append(form);
  document.body.append(box);
  if (draftKey) {
    if (drafts.has(draftKey)) {
      const saved = drafts.get(draftKey);
      for (const [k, i] of Object.entries(inputs)) i.value = saved[k] ?? i.value;
      const discard = document.createElement('button');
      discard.type = 'button';
      discard.textContent = 'Discard draft';
      discard.onclick = () => {
        drafts.delete(draftKey);
        form.reset();
        for (const f of [...fields, ...advanced]) inputs[f.key].value = f.value ?? '';
        discard.remove();
        form.dispatchEvent(new Event('input'));
      };
      actions.prepend(discard);
    }
    form.addEventListener('input', () =>
      drafts.set(draftKey, Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value])))
    );
    cancel.onclick = () => {
      drafts.delete(draftKey);
      closeComposer();
    };
  }
  if (inputs.expressions) {
    const input = inputs.expressions,
      label = input.previousElementSibling;
    const examples = document.createElement('div');
    examples.className = 'plot-examples';
    examples.setAttribute('role', 'group');
    examples.setAttribute('aria-label', 'Add a function');
    input.closest('label').after(examples);
    for (const expression of ['x', 'x^2', 'sin(x)', 'cos(x)', 'sqrt(x)']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = expression;
      button.title = 'Add ' + expression;
      button.onclick = () => {
        const current = input.value.trimEnd();
        input.value = (current ? current + '\n' : '') + expression;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (!mobileLayout()) {
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }
      };
      examples.append(button);
    }
    const count = () => {
      const lines = input.value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const button of examples.children)
        button.disabled =
          lines.length >= 5 ||
          lines.includes(button.textContent) ||
          input.value.trimEnd().length + button.textContent.length + 1 > input.maxLength;
      label.textContent = 'Functions · ' + lines.length + ' / 5 · one per line';
    };
    count();
    form.addEventListener('input', count);
  }
  const values = () =>
    Object.fromEntries(
      Object.entries(inputs).map(([k, i]) => [k, i.type === 'number' ? i.valueAsNumber : i.value])
    );
  let frame = 0,
    layout = () => {};
  const update = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!box.isConnected) return;
      error.textContent = '';
      try {
        if (preview) preview(values(), view);
      } catch (e) {
        view.replaceChildren();
        error.textContent = e.message || 'Check the values.';
      }
      layout();
    });
  };
  form.addEventListener('input', update);
  form.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && e.target.closest('.plot-examples')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeComposer();
    } else if (
      e.key === 'Enter' &&
      !e.shiftKey &&
      (e.ctrlKey || e.metaKey || e.target.tagName !== 'TEXTAREA')
    ) {
      e.preventDefault();
      form.requestSubmit();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  let busy = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    for (const i of Object.values(inputs))
      if (!i.checkValidity()) {
        i.closest('details')?.setAttribute('open', '');
        error.textContent = 'Check ' + i.closest('label').firstChild.textContent + '.';
        i.focus();
        return;
      }
    busy = true;
    apply.disabled = true;
    try {
      await submit(values(), () => box.isConnected && !box.hidden);
      if (draftKey) drafts.delete(draftKey);
      if (box.isConnected && !box.hidden) closeComposer();
    } catch (e) {
      error.textContent = e.message || 'Unable to apply changes.';
    } finally {
      busy = false;
      apply.disabled = false;
    }
  };
  layout = showComposer(box, {
    dock,
    anchor,
    remove: true,
    focus: Object.values(inputs)[0] || apply,
    onClose: () => cancelAnimationFrame(frame)
  });
  update();
  return box;
}
export function saveFont(type, value) {
  try {
    localStorage.setItem('lesson-font-' + type, String(value));
  } catch {}
}
export function lastFont(type) {
  try {
    return Math.max(16, Math.min(96, Number(localStorage.getItem('lesson-font-' + type)) || 32));
  } catch {
    return 32;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('lesson-close-composer', closeComposer);
  window.addEventListener('resize', () => active?.layout?.());
}
