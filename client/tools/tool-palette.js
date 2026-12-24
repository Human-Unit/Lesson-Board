import { navigateTabs, selectTab } from '../ui/tabs.js';
import { groups, searchTools, groupForTool } from './tool-catalog.js';
import { mobileLayout } from '../ui/touch-controls.js';
import { toolPreferences } from './tool-preferences.js';
import { glyphUrl } from '../ui/icons.js';
const make = (tag, cls, label) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (label) e.textContent = label;
  return e;
};
function glyph(name) {
  const e = make('span', 'palette-icon');
  e.setAttribute('aria-hidden', 'true');
  e.style.setProperty('--palette-icon', glyphUrl(name));
  return e;
}
export function installToolPalette(nav, run, { frames = () => [], isRecognition = () => false } = {}) {
  const toolsById = new Map(searchTools('').map((t) => [t.id, t]));
  const prefs = toolPreferences(toolsById);
  let group = null,
    anchor = null,
    rows = [],
    index = 0,
    toolState = null;
  const groupButtons = new Map(),
    legacy = [...nav.children];
  for (const el of legacy) {
    el.hidden = true;
    el.classList.add('legacy-tool');
  }
  nav.classList.remove('expanded');
  nav.classList.add('grouped-tools');
  nav.setAttribute('aria-label', 'Board tools');
  // Keep the scroll area separate from the fixed curved ends of the dock.
  const dock = make('div', 'edge-dock'),
    settings = document.getElementById('settings');
  const home = document.createComment('settings home');
  settings.before(home);
  nav.before(dock);
  dock.append(nav);
  const searchButton = make('button', 'palette-search-button');
  searchButton.type = 'button';
  searchButton.title = 'Search all tools (Ctrl+K)';
  searchButton.setAttribute('aria-label', searchButton.title);
  searchButton.setAttribute('aria-expanded', 'false');
  searchButton.append(glyph('search'));
  nav.append(searchButton);
  const pins = make('div', 'rail-pins');
  pins.setAttribute('role', 'group');
  pins.setAttribute('aria-label', 'Pinned tools');
  nav.append(pins);
  const tip = make('div', 'rail-tooltip');
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  document.body.append(tip);
  const fly = make('section', 'tool-flyout');
  fly.id = 'tool-palette';
  fly.hidden = true;
  fly.setAttribute('role', 'region');
  fly.setAttribute('aria-label', 'Tool palette');
  document.body.append(fly);
  const head = make('div', 'palette-head'),
    title = make('h3', 'palette-title'),
    close = make('button', 'palette-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close tool palette');
  head.append(title, close);
  fly.append(head);
  const searchWrap = make('label', 'palette-search'),
    input = make('input');
  input.type = 'search';
  input.placeholder = 'Search tools…';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Search all tools');
  searchWrap.append(glyph('search'), input);
  fly.append(searchWrap);
  const list = make('div', 'palette-results');
  let filter = 'all';
  const filters = make('div', 'palette-tabs');
  filters.setAttribute('role', 'tablist');
  filters.setAttribute('aria-label', 'Tool collections');
  list.id = 'palette-items';
  for (const [id, label] of [
    ['all', 'All tools'],
    ['favorites', 'Pinned'],
    ['history', 'Recent']
  ]) {
    const tab = make('button', null, label);
    tab.type = 'button';
    tab.id = 'palette-' + id;
    tab.dataset.filter = id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', list.id);
    tab.onclick = () => {
      if (filter === id) return;
      filter = id;
      render();
    };
    filters.append(tab);
  }
  filters.onkeydown = (e) => navigateTabs(e, filters);
  fly.append(filters, list);
  const directory = make('div', 'phone-directory'),
    back = make('button', 'phone-back', '‹  All tools');
  back.type = 'button';
  back.onclick = () => open('all', searchButton);
  head.prepend(back);
  const names = [
    'Move',
    'Drawing',
    'Erasers',
    'Geometry',
    'Math',
    'Instruments',
    'Content',
    'Teaching',
    'Board'
  ];
  groups.forEach((g, i) => {
    const b = make('button', 'phone-category');
    b.type = 'button';
    b.append(glyph(g.icon), make('span', '', names[i]));
    b.onclick = () => open(g.id, searchButton);
    directory.append(b);
  });
  const instrumentStrip = make('div', 'phone-instrument-strip');
  instrumentStrip.setAttribute('role', 'group');
  instrumentStrip.setAttribute('aria-label', 'Instruments and tool groups');
  const instruments = groups.find((g) => g.id === 'instruments');
  const instrumentButtons = [
    ['math:ruler', 'Ruler'],
    ['math:compass', 'Compass'],
    ['math:protractor', 'Protractor'],
    ['math:setsquare', 'Set square']
  ];
  function addStripButton(label, icon, onClick) {
    const button = make('button', 'phone-strip-button');
    button.type = 'button';
    button.append(glyph(icon), make('span', 'phone-strip-label', label));
    button.onclick = onClick;
    instrumentStrip.append(button);
    return button;
  }
  for (const [id, label] of instrumentButtons) {
    const item = instruments.items.find((tool) => tool.id === id);
    addStripButton(label, item.icon, () => activate({ ...item, group: instruments.id })).dataset.instrument =
      id;
  }
  for (const [id, label] of [
    ['geometry', 'Shapes'],
    ['math', 'Math'],
    ['content', 'Content'],
    ['teaching', 'Teaching']
  ]) {
    const category = groups.find((g) => g.id === id);
    const button = addStripButton(label, category.icon, () => open(id, button));
    button.dataset.phoneCategory = id;
    button.setAttribute('aria-controls', 'tool-palette');
    button.setAttribute('aria-expanded', 'false');
  }

  // Native scrolling handles touch and trackpads. Ignore any click delivered
  // after the strip was dragged, including a swipe that started on a tool.
  let press = null,
    hold;
  function cancelHold() {
    clearTimeout(hold);
  }
  nav.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) cancelHold();
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'scroll'])
    nav.addEventListener(event, cancelHold);
  nav.addEventListener(
    'contextmenu',
    (e) => {
      if (
        e.target.closest('.category-main,[data-instrument],[data-phone-category],[data-pin]') &&
        press?.touch
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
  nav.addEventListener('pointerdown', (event) => {
    press = {
      x: event.clientX,
      y: event.clientY,
      scroll: nav.scrollLeft,
      touch: event.pointerType === 'touch'
    };
    cancelHold();
    const b = event.target.closest('.category-main,[data-instrument],[data-phone-category]');
    if (!b || !press.touch) return;
    const id = b.closest('[data-category]')?.dataset.category || b.dataset.phoneCategory || 'instruments';
    hold = setTimeout(() => {
      press.held = true;
      if (group !== id || fly.hidden) open(id, b);
    }, 460);
  });
  nav.addEventListener(
    'click',
    (event) => {
      const start = press;
      press = null;
      if (!event.detail || !start) return;
      if (start.held) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!mobileLayout()) return;
      if (
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10 ||
        Math.abs(nav.scrollLeft - start.scroll) > 3
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
  nav.addEventListener(
    'wheel',
    (event) => {
      if (
        !mobileLayout() ||
        event.ctrlKey ||
        event.metaKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY)
      )
        return;
      const atStart = nav.scrollLeft <= 0;
      const atEnd = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 1;
      if ((event.deltaY < 0 && atStart) || (event.deltaY > 0 && atEnd)) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? nav.clientWidth : 1;
      nav.scrollLeft += event.deltaY * unit;
    },
    { passive: false }
  );

  function catalog() {
    const dynamic = frames().map((f) => ({
      id: 'frame:' + f.id,
      label: f.label || 'Untitled frame',
      icon: 'frame',
      key: '',
      aliases: 'lesson frame navigate jump'
    }));
    return groups.map((g) =>
      g.id === 'board' ? { ...g, items: [...g.items.filter((t) => t.id !== 'frames'), ...dynamic] } : g
    );
  }
  function remembered(g) {
    return (
      g.items.find((t) => t.id === prefs.recent[g.id]) || g.items.find((t) => t.id === g.defaultId) || null
    );
  }
  function syncButtons() {
    const onMobile = mobileLayout();
    for (const g of groups) {
      const { button, chevron } = groupButtons.get(g.id);
      const rememberedTool = remembered(g);
      const fixed = onMobile && ['select', 'draw', 'erase'].includes(g.id);
      const active = fixed ? toolState?.id === g.defaultId : toolState?.group === g.id;
      const tool = fixed ? g.items[0] : rememberedTool;
      button.replaceChildren(glyph(tool?.icon || g.icon));
      button.dataset.hint = tool?.label || g.label;
      button.dataset.key = tool?.key || '';
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.parentElement.dataset.family = ['draw', 'erase'].includes(g.id)
        ? 'ink'
        : ['geometry', 'math', 'instruments'].includes(g.id)
          ? 'math'
          : ['content', 'teaching', 'board'].includes(g.id)
            ? 'lesson'
            : 'move';
      const label = fixed
        ? g.items[0].label
        : g.label + (rememberedTool ? ' · ' + rememberedTool.label : ' · Open tools');
      button.setAttribute('aria-label', label);
      chevron.setAttribute('aria-expanded', String(!fly.hidden && group === g.id));
    }
    for (const button of instrumentStrip.querySelectorAll('[data-phone-category]')) {
      const expanded = !fly.hidden && group === button.dataset.phoneCategory;
      button.setAttribute('aria-expanded', String(expanded));
      button.classList.toggle('active', expanded || toolState?.group === button.dataset.phoneCategory);
    }
    for (const b of pins.children) b.classList.toggle('active', b.dataset.pin === toolState?.id);
    searchButton.setAttribute('aria-expanded', String(!fly.hidden && group === 'all'));
  }
  let dragging = null;
  function orderPin(from, to) {
    if (from === to || from < 0 || to < 0 || to >= prefs.favorites.length) return;
    prefs.move(from, to);
    renderPins();
    syncButtons();
    pins.children[to].focus({ preventScroll: true });
  }
  function renderPins() {
    pins.replaceChildren();
    for (const [i, id] of prefs.favorites.entries()) {
      const t = toolsById.get(id),
        b = make('button', 'rail-pin');
      b.type = 'button';
      b.dataset.pin = id;
      b.dataset.hint = t.label;
      b.dataset.key = t.key;
      b.setAttribute('aria-label', 'Pinned · ' + t.label);
      b.setAttribute('aria-description', 'Drag or use Alt and arrow keys to reorder');
      b.append(glyph(t.icon));
      b.onclick = () => activate(t);
      b.draggable = true;
      b.ondragstart = (e) => {
        dragging = i;
        e.dataTransfer.setData('text/plain', id);
        tip.hidden = true;
      };
      b.ondragover = (e) => {
        if (dragging !== null) {
          e.preventDefault();
          b.classList.add('drop-here');
        }
      };
      b.ondragleave = () => b.classList.remove('drop-here');
      b.ondragend = () => {
        dragging = null;
        b.classList.remove('drop-here');
      };
      b.oncontextmenu = (e) => {
        e.preventDefault();
        open(t.group, b);
      };
      b.ondrop = (e) => {
        if (dragging === null) return;
        e.preventDefault();
        e.stopPropagation();
        b.classList.remove('drop-here');
        orderPin(dragging, i);
        dragging = null;
      };
      b.onkeydown = (e) => {
        if (!e.altKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        orderPin(i, i + (['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1));
      };
      pins.append(b);
    }
  }
  renderPins();
  nav.addEventListener('dragend', () => (dragging = null));
  nav.addEventListener('pointerdown', (e) => {
    const pin = e.target.closest('[data-pin]');
    if (!pin || e.pointerType !== 'touch') return;
    hold = setTimeout(() => {
      press.held = true;
      open(toolsById.get(pin.dataset.pin).group, pin);
    }, 460);
  });

  searchButton.dataset.hint = 'Search tools';
  searchButton.dataset.key = 'Ctrl K';
  searchButton.removeAttribute('title');
  function hint(e) {
    const b = e.target.closest('button');
    if (!b || mobileLayout() || !fly.hidden || e.pointerType === 'touch' || dragging !== null) return;
    const r = b.getBoundingClientRect();
    tip.textContent = b.dataset.hint || b.getAttribute('aria-label');
    if (b.dataset.key) tip.append(make('kbd', '', b.dataset.key));
    tip.style.top = Math.max(4, Math.min(innerHeight - 40, r.top + r.height / 2 - 16)) + 'px';
    tip.style.left = nav.getBoundingClientRect().right + 9 + 'px';
    tip.hidden = false;
  }
  nav.addEventListener('pointerover', hint);
  nav.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) hint(e);
  });
  for (const event of ['pointerout', 'focusout', 'pointerdown', 'scroll'])
    nav.addEventListener(event, () => (tip.hidden = true));
  function position() {
    if (fly.hidden || mobileLayout()) return;
    const r = (anchor || searchButton).getBoundingClientRect(),
      rail = nav.getBoundingClientRect(),
      h = fly.offsetHeight;
    let left = rail.right + 8;
    const w = fly.offsetWidth;
    if (left + w > innerWidth - 10) left = Math.max(10, innerWidth - w - 10);
    let top = Math.max(10, Math.min(r.top, innerHeight - h - 10));
    fly.style.left = left + 'px';
    fly.style.top = top + 'px';
  }
  function dismiss(focus = false) {
    if (fly.hidden) return false;
    fly.hidden = true;
    delete document.body.dataset.toolPalette;
    group = null;
    syncButtons();
    if (focus && anchor?.isConnected) anchor.focus({ preventScroll: true });
    return true;
  }
  function activate(t) {
    if (!t) return;
    if (!t.id.startsWith('frame:')) {
      prefs.visit(t.id);
    }
    const g = groups.find((g) => g.id === t.group);
    if (
      g &&
      t.id !== 'recognition' &&
      t.id !== 'snapshot' &&
      !t.id.startsWith('frame:') &&
      t.id !== 'arrange' &&
      t.id !== 'history' &&
      t.id !== 'minimap'
    ) {
      prefs.remember(g.id, t.id);
    }
    dismiss();
    run(t.id);
    syncButtons();
  }
  function setIndex(n, scroll = false) {
    if (!rows.length) {
      index = 0;
      return;
    }
    index = (n + rows.length) % rows.length;
    for (let i = 0; i < rows.length; i++) {
      rows[i].el.classList.toggle('highlighted', i === index);
      rows[i].el.setAttribute('tabindex', i === index ? '0' : '-1');
    }
    if (scroll) {
      rows[index].el.scrollIntoView({ block: 'nearest' });
      if (document.activeElement !== input) rows[index].el.focus({ preventScroll: true });
    }
  }
  function render() {
    list.replaceChildren();
    list.scrollTop = 0;
    filters.hidden = group !== 'all';
    for (const tab of filters.children) selectTab(tab, tab.dataset.filter === filter);
    if (filters.hidden) {
      list.removeAttribute('role');
      list.removeAttribute('aria-labelledby');
    } else {
      list.setAttribute('role', 'tabpanel');
      list.setAttribute('aria-labelledby', 'palette-' + filter);
    }
    const home = group === 'all' && filter === 'all' && !input.value.trim();
    if (home) list.append(directory);
    back.hidden = group === 'all';
    rows = [];
    const q = input.value.trim(),
      all = catalog(),
      matches = searchTools(q, q || group === 'all' ? all : all.filter((g) => g.id === group));
    searchWrap.hidden = group !== 'all' && all.find((g) => g.id === group)?.items.length < 7;
    if (filter !== 'all') {
      const ordered = prefs[filter].map((id) => matches.find((t) => t.id === id)).filter(Boolean);
      matches.splice(0, matches.length, ...ordered);
    } else if (home && mobileLayout()) matches.length = 0;
    let previous = null;
    for (const t of matches) {
      if (filter === 'all' && (group === 'all' || q) && previous !== t.groupLabel) {
        const label = make('div', 'palette-group-label', t.groupLabel);
        list.append(label);
        previous = t.groupLabel;
      }
      const b = make('button', 'palette-result');
      b.type = 'button';
      b.append(glyph(t.icon), make('span', 'palette-result-name', t.label));
      if (t.id === 'recognition') b.append(make('span', 'palette-key', isRecognition() ? 'On' : 'Off'));
      else if (t.key) b.append(make('kbd', 'palette-key', t.key));
      else if (toolState?.id === t.id) b.append(glyph('check'));
      const i = rows.length;
      b.onclick = () => activate(t);
      b.onmouseenter = () => setIndex(i);
      b.onfocus = () => setIndex(i);
      rows.push({ el: b, t });
      const wrap = make('div', 'result-row');
      wrap.append(b);
      if (group === 'board' && !q && ['history', 'arrange'].includes(t.id))
        wrap.classList.add('action-break');
      if (!t.id.startsWith('frame:')) {
        const saved = prefs.favorites.includes(t.id);
        const pin = make('button', 'save-tool');
        pin.type = 'button';
        pin.append(glyph('pin'));
        pin.title = (saved ? 'Unpin · ' : 'Pin to toolbar · ') + t.label;
        pin.setAttribute('aria-label', pin.title);
        pin.setAttribute('aria-pressed', String(saved));
        pin.onclick = () => {
          prefs.toggle(t.id);
          const y = list.scrollTop;

          renderPins();
          syncButtons();
          render();
          const row = rows.find((r) => r.t.id === t.id);
          (row?.el.nextElementSibling || filters.querySelector('[aria-selected=true]') || close).focus({
            preventScroll: true
          });
          list.scrollTop = y;
        };
        wrap.append(pin);
      }
      list.append(wrap);
    }
    if (!rows.length && !(home && mobileLayout()))
      list.append(
        make(
          'p',
          'palette-empty',
          !q && filter === 'favorites'
            ? 'Use the pin beside a tool to keep it here.'
            : !q && filter === 'history'
              ? 'Your last four tools will appear here.'
              : 'No matching tools. Try another search.'
        )
      );
    setIndex(0);
    position();
  }
  function open(id = 'all', from = null) {
    if (!fly.hidden && group === id) {
      dismiss(true);
      return;
    }
    tip.hidden = true;
    group = id;
    filter = 'all';
    anchor = from || searchButton;
    fly.hidden = false;
    document.body.dataset.toolPalette = 'open';
    title.textContent = id === 'all' ? 'Find a tool' : groups.find((g) => g.id === id)?.label || 'Tools';
    input.value = '';
    render();
    syncButtons();
    if (!mobileLayout()) (searchWrap.hidden ? rows[0]?.el || close : input).focus({ preventScroll: true });
    requestAnimationFrame(position);
  }
  searchButton.onclick = () => open('all', searchButton);
  close.onclick = () => dismiss(true);
  input.oninput = render;
  fly.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const down = e.key === 'ArrowDown';
      setIndex(filters.contains(e.target) ? (down ? 0 : -1) : index + (down ? 1 : -1), true);
    } else if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      activate(rows[index]?.t);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dismiss(true);
    }
  });
  for (const g of groups) {
    const row = make('div', 'tool-category');
    row.dataset.category = g.id;
    const button = make('button', 'category-main'),
      chevron = make('button', 'category-more');
    button.type = chevron.type = 'button';
    chevron.title = 'More ' + g.label.toLowerCase() + ' tools';
    chevron.setAttribute('aria-label', chevron.title);
    chevron.setAttribute('aria-controls', 'tool-palette');
    chevron.removeAttribute('title');
    button.onclick = () => {
      if (mobileLayout()) {
        if (g.id === 'draw' || g.id === 'erase' || g.id === 'select') {
          const t = g.items[0];
          if (toolState?.id !== t.id) {
            activate({ ...t, group: g.id });
            return;
          }
        }
        open(g.id, button);
        return;
      }
      const t = remembered(g);
      if (t) activate({ ...t, group: g.id });
      else open(g.id, button);
    };
    button.oncontextmenu = (e) => {
      e.preventDefault();
      open(g.id, button);
    };
    chevron.onclick = () => open(g.id, chevron);
    row.append(button, chevron);
    nav.append(row);
    groupButtons.set(g.id, { button, chevron });
  }
  nav.append(instrumentStrip);
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!fly.hidden && !fly.contains(e.target) && !nav.contains(e.target)) dismiss();
    },
    true
  );
  function positionSearch(compact) {
    nav.classList.toggle('rail', !compact);
    dock.classList.toggle('edge-mounted', !compact);
    if (compact) home.after(settings);
    else dock.append(settings);

    if (compact) nav.append(searchButton);
    else nav.prepend(searchButton);
  }
  let compact = mobileLayout();
  positionSearch(compact);
  window.addEventListener('resize', () => {
    if (compact !== mobileLayout()) {
      compact = mobileLayout();
      positionSearch(compact);
      if (!fly.hidden) render();
    }
    position();
    syncButtons();
  });
  nav.addEventListener('scroll', position);
  window.addEventListener('lesson-tool-search', () => {
    if (!fly.hidden && group === 'all') {
      input.focus({ preventScroll: true });
      input.select();
    } else open('all', searchButton);
  });
  window.addEventListener('lesson-tool-close', () => dismiss(true));
  syncButtons();
  return {
    open,
    dismiss,
    setTool: (tool, shape) => {
      toolState = groupForTool(tool, shape);
      if (toolState) {
        const g = groups.find((x) => x.id === toolState.group);
        if (g?.items.some((t) => t.id === toolState.id)) {
          prefs.remember(g.id, toolState.id);
        }
      }
      syncButtons();
    }
  };
}
