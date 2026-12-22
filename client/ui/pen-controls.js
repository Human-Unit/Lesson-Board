// Contextual stroke controls and saved pens.
import { displayInk, setInk, sourceInk } from '../rendering/ink.js';
import { toolContext } from './design-model.js';
const $ = (id) => document.getElementById(id);
const bar = document.querySelector('.glass.bottom'),
  tools = $('tools'),
  width = $('width'),
  color = $('color'),
  value = $('widthVal');
if (bar && tools && width && color && value) {
  const names = {
    select: 'Select',
    pen: 'Pen',
    eraser: 'Eraser',
    text: 'Text',
    latex: 'Math',
    shapes: 'Shapes',
    line: 'Line',
    arrow: 'Arrow',
    image: 'Image',
    sticky: 'Sticky note',
    pan: 'Drag',
    laser: 'Laser pointer',
    highlighter: 'Highlighter',
    objecteraser: 'Object eraser'
  };
  const glyphs = {
    select: '↖',
    pen: '✎',
    eraser: '◇',
    text: 'T',
    latex: '√x',
    shapes: '▱',
    line: '╱',
    arrow: '→',
    image: '▧',
    sticky: '▤',
    pan: '✥',
    laser: '⊙',
    highlighter: '▰',
    objecteraser: '◇'
  };
  const make = (tag, cl) => {
    const e = document.createElement(tag);
    if (cl) e.className = cl;
    return e;
  };
  bar.classList.add('context-toolbar');
  const current = make('div', 'current-tool');
  current.setAttribute('role', 'status');
  const icon = make('span', 'current-glyph');
  current.append(icon);
  const meter = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  meter.setAttribute('viewBox', '0 0 36 36');
  meter.setAttribute('aria-hidden', 'true');
  for (const name of ['track', 'level']) {
    const ring = document.createElementNS(meter.namespaceURI, 'circle');
    for (const [k, v] of Object.entries({ cx: 18, cy: 18, r: 16, pathLength: 100, class: name }))
      ring.setAttribute(k, v);
    meter.append(ring);
  }
  current.append(meter);
  bar.prepend(current);
  const colors = make('div', 'ink-palette');
  const swatches = [...bar.querySelectorAll('.swatch')];
  for (const b of swatches) {
    b.setAttribute('aria-label', 'Ink color ' + (b.dataset.color || ''));
    colors.append(b);
  }
  const picker = make('label', 'custom-ink');
  picker.title = 'Custom ink color';
  picker.setAttribute('aria-label', 'Custom ink color');
  picker.append(color);
  colors.append(picker);
  current.after(colors);
  const controls = make('div', 'stroke-controls'),
    sample = make('div', 'stroke-sample');
  sample.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 32');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'M4 21 Q15 4 30 16 T60 12');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  sample.append(svg);
  controls.append(sample);
  const slider = make('div', 'stroke-slider');
  slider.append(width);
  controls.append(slider);
  width.setAttribute('aria-label', 'Pen thickness in pixels');
  const amount = make('button', 'stroke-amount');
  amount.type = 'button';
  amount.title = 'Choose stroke width';
  amount.setAttribute('aria-haspopup', 'true');
  amount.setAttribute('aria-expanded', 'false');
  amount.append(value);
  const chevron = make('span', 'size-chevron');
  chevron.textContent = '⌄';
  amount.append(chevron);
  controls.append(amount);
  bar.append(controls);
  const menu = make('div', 'stroke-menu');
  menu.hidden = true;
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'Stroke size presets');
  const caption = make('div', 'stroke-menu-title');
  caption.textContent = 'Stroke width';
  menu.append(caption);
  const sizes = make('div', 'stroke-presets');
  const presets = [1, 2, 3, 5, 8, 12, 16];
  for (const n of presets) {
    const b = make('button', 'stroke-preset');
    b.type = 'button';
    b.dataset.size = n;
    b.title = n + ' pixels';
    const dot = make('span', 'preset-dot');
    dot.style.width = dot.style.height = Math.max(3, n) + 'px';
    const label = make('span');
    label.textContent = n + ' px';
    b.append(dot, label);
    b.onclick = () => {
      width.value = String(n);
      width.dispatchEvent(new Event('input', { bubbles: true }));
      closeMenu();
    };
    sizes.append(b);
  }
  menu.append(sizes);
  const pens = make('div', 'saved-pens'),
    penKey = 'lesson-pen-presets';
  let presetsList = [];
  try {
    presetsList = JSON.parse(localStorage.getItem(penKey) || '[]')
      .filter((p) => /^#[0-9a-f]{6}$/i.test(p.color) && p.width >= 1 && p.width <= 16)
      .slice(0, 4);
  } catch {
    presetsList = [];
  }
  function listPens() {
    pens.replaceChildren();
    const save = make('button');
    save.textContent = '+ Save pen';
    save.title = 'Keep the last four ink and width combinations';
    save.onclick = () => {
      const p = { color: sourceInk(color), width: +width.value };
      presetsList = [p, ...presetsList.filter((v) => v.color !== p.color || v.width !== p.width)].slice(0, 4);
      try {
        localStorage.setItem(penKey, JSON.stringify(presetsList));
      } catch {}
      listPens();
    };
    pens.append(save);
    for (const p of presetsList) {
      const b = make('button');
      b.title = 'Use ' + displayInk(p.color) + ' at ' + p.width + ' px';
      b.textContent = p.width;
      b.style.borderBottom = '4px solid ' + displayInk(p.color);
      b.onclick = () => {
        setInk(color, p.color);
        width.value = p.width;
        for (const el of [color, width]) el.dispatchEvent(new Event('input', { bubbles: true }));
        closeMenu();
      };
      pens.append(b);
    }
  }
  listPens();
  menu.append(pens);
  controls.append(menu);
  function closeMenu() {
    menu.hidden = true;
    amount.setAttribute('aria-expanded', 'false');
  }
  amount.onclick = () => {
    menu.hidden = !menu.hidden;
    amount.setAttribute('aria-expanded', String(!menu.hidden));
  };
  document.addEventListener('pointerdown', (e) => {
    if (!controls.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });
  function tool() {
    const active = tools.querySelector('[data-tool].active'),
      key = active?.dataset.extraTool || active?.dataset.tool || 'pen',
      g = active?.querySelector('.glyph');
    current.title = names[key] || key;
    current.setAttribute('aria-label', 'Selected tool: ' + (names[key] || key));
    current.dataset.tool = key;
    const context = toolContext(key);
    bar.hidden = !context.visible;
    colors.hidden = !context.ink;
    controls.hidden = !context.width;
    if (!context.width) closeMenu();
    width.setAttribute('aria-label', key === 'eraser' ? 'Eraser size' : 'Stroke width in pixels');
    icon.className = 'current-glyph';
    icon.style.removeProperty('--icon-image');
    icon.textContent = glyphs[key] || '✎';
    if (!active?.dataset.extraTool && g?.classList.contains('asset-icon')) {
      icon.classList.add('asset-icon');
      icon.style.setProperty('--icon-image', g.style.getPropertyValue('--icon-image'));
    }
    bar.dataset.tool = key;
    caption.textContent = key === 'eraser' ? 'Eraser size' : 'Stroke width';
    refresh();
  }
  function refresh() {
    setInk(color, sourceInk(color));
    for (const b of swatches) {
      const ink = displayInk(b.dataset.color);
      b.style.backgroundColor = ink;
      b.setAttribute('aria-label', 'Ink color ' + ink);
    }
    const rgb = color.value
      .slice(1)
      .match(/../g)
      .map((hex) => parseInt(hex, 16) / 255);
    const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    sample.style.setProperty(
      '--sample-paper',
      0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff'
    );
    const n = Number(width.value) || 3,
      min = Number(width.min) || 1,
      max = Number(width.max) || 16;
    current.style.setProperty('--width-remaining', String(100 - (100 * n) / max));
    bar.style.setProperty('--stroke-progress', ((n - min) / (max - min)) * 100 + '%');
    bar.style.setProperty('--ink-current', color.value);
    path.setAttribute('stroke', color.value);
    path.setAttribute('stroke-width', String(bar.dataset.tool === 'eraser' ? Math.min(14, n * 2) : n));
    value.textContent = n + ' px';
    slider.dataset.size = value.textContent;
    for (const b of sizes.children) b.classList.toggle('selected', Number(b.dataset.size) === n);
    for (const b of swatches) {
      const selected = displayInk(b.dataset.color) === color.value.toLowerCase();
      b.classList.toggle('ink-selected', selected);
      b.setAttribute('aria-pressed', String(selected));
    }
    picker.classList.toggle('ink-selected', !swatches.some((b) => b.classList.contains('ink-selected')));
  }
  window.addEventListener('lesson-paper', () => {
    refresh();
    listPens();
  });
  width.addEventListener('input', refresh);
  color.addEventListener('input', refresh);
  color.addEventListener('change', refresh);
  for (const b of swatches) b.addEventListener('click', () => queueMicrotask(refresh));
  new MutationObserver(tool).observe(tools, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'data-extra-tool']
  });
  tool();
  refresh();
  const opacityKey = 'lesson-glass-opacity-v12';
  let opacity = 84;
  try {
    let v = localStorage.getItem(opacityKey);
    if (v !== null) opacity = Math.max(30, Math.min(90, Number(v) || 84));
  } catch {}
  function setOpacity(n) {
    opacity = n;
    document.documentElement.style.setProperty('--glass-opacity', String(n / 100));
    try {
      localStorage.setItem(opacityKey, String(n));
    } catch {}
  }
  setOpacity(opacity);
  const panel = $('panel');
  function extend() {
    const section = panel?.querySelector('#lesson-appearance');
    if (!section || section.querySelector('#glassOpacity')) return;
    const label = make('label');
    const text = make('span');
    text.textContent = 'Panel opacity · ' + opacity + '%';
    const range = make('input');
    range.id = 'glassOpacity';
    range.type = 'range';
    range.min = 30;
    range.max = 90;
    range.value = opacity;
    range.setAttribute('aria-label', 'Glass panel opacity');
    range.oninput = () => {
      setOpacity(+range.value);
      text.textContent = 'Panel opacity · ' + opacity + '%';
    };
    label.append(text, range);
    section.append(label);
  }
  if (panel) new MutationObserver(extend).observe(panel, { childList: true, subtree: true });
  extend();
}
