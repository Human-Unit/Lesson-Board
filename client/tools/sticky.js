// Keep the user's explicit newlines. Visual wraps never change the saved text.
export function noteLines(text, width, measure) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let current = '';
    for (const word of paragraph.split(/(\s+)/u)) {
      if (!word) continue;
      if (current && measure(current + word) > width) {
        lines.push(current.trimEnd());
        current = '';
        if (!word.trim()) continue;
      }
      if (measure(word) <= width) {
        current += word;
        continue;
      }
      for (const char of word) {
        if (current && measure(current + char) > width) {
          lines.push(current);
          current = '';
        }
        current += char;
      }
    }
    lines.push(current);
  }
  return lines;
}

let ctx;
export function layoutNote(shape) {
  ctx ??= document.createElement('canvas').getContext('2d');
  const font = Math.max(12, Math.min(96, Number(shape.font) || 20));
  const w = Math.max(shape.w || 0, 180, font * 4);
  ctx.font = font + 'px system-ui';
  const lines = noteLines(shape.text || '', w - 28, (text) => ctx.measureText(text).width);
  const h = Math.max(128, Math.ceil(28 + font * 1.25 * lines.length));
  return { shape: { ...shape, w, h, font, inlineNote: true }, lines };
}

export function editNote(shape, { camera, save, element, conflict, done }) {
  const input = document.createElement('textarea');
  input.id = 'sticky-input';
  input.setAttribute('aria-label', 'Sticky note');
  input.placeholder = 'Type here…';
  input.value = shape.text || '';
  input.maxLength = Math.max(4000, input.value.length);
  input.style.backgroundColor = shape.fill || '#fff0a3';
  input.style.color = shape.color;
  const controller = new AbortController(),
    signal = controller.signal;
  const viewport = window.visualViewport;
  function position() {
    const { scale, ox, oy } = camera();
    const { w, h, font } = layoutNote({ ...shape, text: input.value }).shape;
    const vw = viewport?.width || innerWidth,
      vh = viewport?.height || innerHeight;
    const z = Math.min(Math.max(scale, 16 / font), 2, (vw - 24) / w);
    const height = Math.min(h, Math.max(64, (vh - 24) / z));
    const left = viewport?.offsetLeft || 0,
      top = viewport?.offsetTop || 0;
    Object.assign(input.style, {
      left: Math.max(left + 8, Math.min(shape.x * scale + ox, left + vw - w * z - 8)) + 'px',
      top: Math.max(top + 8, Math.min(shape.y * scale + oy, top + vh - height * z - 8)) + 'px',
      width: w + 'px',
      height: height + 'px',
      fontSize: font + 'px',
      transform: 'scale(' + z + ')'
    });
  }
  function finish(cancel = false) {
    if (signal.aborted) return;
    controller.abort();
    done();
    input.remove();
    element?.classList.remove('note-editing');
    delete document.body.dataset.editingNote;
    if (!cancel && (!element || input.value !== shape.text)) {
      if (!save(layoutNote({ ...shape, text: input.value }).shape)) conflict(input.value);
    }
  }
  input.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === 'Escape');
      }
    },
    { signal }
  );
  input.addEventListener('input', position, { signal });
  input.addEventListener('blur', () => finish(), { signal });
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target !== input) finish();
    },
    { capture: true, signal }
  );
  window.addEventListener('pagehide', () => finish(), { signal });
  window.addEventListener('resize', position, { signal });
  viewport?.addEventListener('resize', position, { signal });
  viewport?.addEventListener('scroll', position, { signal });
  element?.classList.add('note-editing');
  document.body.dataset.editingNote = 'true';
  position();
  document.body.append(input);
  input.focus({ preventScroll: true });
  input.setSelectionRange(input.value.length, input.value.length);
  return { position, finish };
}
