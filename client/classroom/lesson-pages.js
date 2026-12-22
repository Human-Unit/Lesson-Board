import { glyphUrl } from '../ui/icons.js';
import { overlaps } from '../core/scene.js';
import { mobileLayout } from '../ui/touch-controls.js';

export const pageTitle = (page) => (typeof page.label === 'string' && page.label.trim()) || 'Untitled page';
const rank = (page) => (Number.isFinite(page.pageOrder) ? page.pageOrder : -(Number(page.order) || 0));

export function lessonPages(shapes) {
  return shapes
    .filter((s) => s.type === 'frame' && !s.math)
    .sort((a, b) => rank(a) - rank(b) || b.id.localeCompare(a.id));
}

export function nextPageOrder(pages) {
  return pages.length ? rank(pages.at(-1)) + 1 : 0;
}

// Keep page navigation separate from canvas stacking and object positions.
export function moveLessonPage(pages, id, direction) {
  const from = pages.findIndex((page) => page.id === id);
  const to = from + direction;
  if (from < 0 || pages[from].locked || ![-1, 1].includes(direction) || to < 0 || to >= pages.length)
    return [];
  const arranged = [...pages];
  const [page] = arranged.splice(from, 1);
  arranged.splice(to, 0, page);

  const before = arranged[to - 1];
  const after = arranged[to + 1];
  const lower = before ? rank(before) : rank(after) - 2;
  const upper = after ? rank(after) : rank(before) + 2;
  const midpoint = lower + (upper - lower) / 2;
  if (Number.isFinite(midpoint) && midpoint > lower && midpoint < upper) {
    return [{ ...page, pageOrder: midpoint }];
  }
  return arranged.flatMap((item, index) => (item.pageOrder === index ? [] : [{ ...item, pageOrder: index }]));
}

const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};

function button(label, icon, text = '') {
  const el = make('button', 'lesson-page-button');
  el.type = 'button';
  el.title = label;
  el.setAttribute('aria-label', label);
  if (icon) {
    const symbol = make('span', 'lesson-page-icon');
    symbol.style.setProperty('--page-icon', glyphUrl(icon));
    symbol.setAttribute('aria-hidden', 'true');
    el.append(symbol);
  }
  if (text) el.append(make('span', '', text));
  return el;
}

export function mountLessonPages({ openPage, showPage, addPage, renamePage, movePage, renderShape, onOpen }) {
  const toggle = button('Lesson pages', 'book-open');
  toggle.id = 'lessonPagesToggle';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'lessonPages');
  document.querySelector('header').append(toggle);

  const shade = make('div', 'lesson-pages-shade');
  shade.hidden = true;
  const aside = make('aside', 'lesson-pages');
  aside.id = 'lessonPages';
  aside.setAttribute('aria-labelledby', 'lessonPagesTitle');
  aside.hidden = true;

  const heading = make('div', 'lesson-pages-heading');
  const title = make('h2', '', 'Lesson pages');
  title.id = 'lessonPagesTitle';
  const count = make('span', 'lesson-pages-count');
  const closeButton = button('Close lesson pages', null, '×');
  heading.append(title, count, closeButton);
  const list = make('ol', 'lesson-pages-list');
  const empty = make('p', 'lesson-pages-empty', 'Add a page for an example, an exercise, or student work.');
  const addButton = button('Add page', null, '+ Add page');
  addButton.classList.add('lesson-page-add');

  aside.append(heading, list, empty, addButton);
  document.body.append(shade, aside);

  let pages = [],
    shapes = [],
    current = null,
    editing = null;
  let dirty = true,
    frame = 0,
    thumbnails = 0;
  const cards = new Map(),
    visible = new Set(),
    queued = new Set();

  function close(restoreFocus = true) {
    if (aside.hidden) return;
    aside.hidden = shade.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    delete document.body.dataset.lessonPages;
    clearRename();
    queued.clear();
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  function open() {
    window.dispatchEvent(new Event('lesson-tool-close'));
    aside.hidden = false;
    shade.hidden = !mobileLayout();
    toggle.setAttribute('aria-expanded', 'true');
    document.body.dataset.lessonPages = 'open';
    onOpen();
    render();
    for (const card of visible) queuePreview(card);
    closeButton.focus({ preventScroll: true });
  }

  toggle.onclick = () => (aside.hidden ? open() : close());
  closeButton.onclick = () => close();
  shade.onclick = () => close();
  addButton.onclick = () => {
    if (mobileLayout()) close(false);
    addPage();
  };

  window.addEventListener('lesson-pages-escape', () => {
    if (editing) clearRename(true);
    else close();
  });

  window.addEventListener('resize', () => {
    shade.hidden = aside.hidden || !mobileLayout();
  });
  window.addEventListener('lesson-paper', invalidate);

  function paintCard(card) {
    if (!card.el.isConnected || aside.hidden || !visible.has(card)) return;
    card.previewDirty = false;
    const page = card.page;
    card.preview.setAttribute('viewBox', [page.x, page.y, page.w, page.h].join(' '));
    const box = { left: page.x, top: page.y, right: page.x + page.w, bottom: page.y + page.h };
    const items = [];
    for (const shape of shapes) {
      if (shape.type === 'frame' && !shape.math) continue;
      if (!overlaps(shape, box, 8)) continue;
      items.push(renderShape({ ...shape, id: 'page-preview-' + ++thumbnails }));
      if (items.length === 36) break;
    }
    card.preview.replaceChildren(...items);
  }

  function queuePreview(card) {
    if (aside.hidden || !card.previewDirty || !visible.has(card)) return;
    queued.add(card);
    if (!frame) frame = requestAnimationFrame(renderPreview);
  }

  function renderPreview() {
    frame = 0;
    if (aside.hidden) {
      queued.clear();
      return;
    }
    const card = queued.values().next().value;
    if (card) {
      queued.delete(card);
      paintCard(card);
    }
    if (queued.size) frame = requestAnimationFrame(renderPreview);
  }

  function invalidate() {
    for (const card of cards.values()) {
      card.previewDirty = true;
      queuePreview(card);
    }
  }

  const visibility = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const card = cards.get(entry.target.dataset.pageId);
        if (!card || card.el !== entry.target) continue;
        if (entry.isIntersecting) {
          visible.add(card);
          queuePreview(card);
        } else {
          visible.delete(card);
          queued.delete(card);
        }
      }
    },
    { root: list }
  );

  function clearRename(focus = false) {
    if (!editing) return;
    const card = editing;
    editing = null;
    card.form.hidden = true;
    card.visit.hidden = false;
    if (focus) card.rename.focus();
  }

  function startRename(card) {
    clearRename();
    editing = card;
    card.input.value = card.page.label || '';
    card.form.hidden = false;
    card.visit.hidden = true;
    card.input.focus();
    card.input.select();
  }

  function makeCard(page) {
    const el = make('li', 'lesson-page');
    el.dataset.pageId = page.id;
    const visit = button('Open page');
    visit.classList.add('lesson-page-visit');
    const preview = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    preview.setAttribute('aria-hidden', 'true');
    preview.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    preview.setAttribute('overflow', 'hidden');
    preview.classList.add('lesson-page-preview');
    const label = make('span', 'lesson-page-name');
    visit.append(preview, label);

    const actions = make('div', 'lesson-page-actions');
    const share = button('Show page to everyone', 'arrow-up-right', 'Show');
    const rename = button('Rename page', 'pencil');
    const up = button('Move page up', null, '↑');
    const down = button('Move page down', null, '↓');
    actions.append(share, rename, up, down);

    const form = make('form', 'lesson-page-rename');
    const input = make('input');
    input.maxLength = 100;
    input.required = true;
    input.setAttribute('aria-label', 'Page name');
    const save = button('Save page name', 'check');
    save.type = 'submit';
    const cancel = button('Cancel rename', null, '×');
    form.hidden = true;
    form.append(input, save, cancel);
    el.append(visit, form, actions);

    const card = {
      el,
      visit,
      preview,
      label,
      share,
      rename,
      up,
      down,
      form,
      input,
      page,
      previewDirty: true
    };
    visit.onclick = () => {
      if (mobileLayout()) close(false);
      openPage(page.id);
    };
    share.onclick = () => {
      showPage(page.id, () => {
        if (mobileLayout()) close(false);
      });
    };
    rename.onclick = () => startRename(card);
    up.onclick = () => movePage(page.id, -1);
    down.onclick = () => movePage(page.id, 1);
    cancel.onclick = () => clearRename(true);
    form.onsubmit = (event) => {
      event.preventDefault();
      const label = input.value.trim();
      if (!label) {
        input.focus();
        return;
      }
      renamePage(page.id, label);
      clearRename(true);
    };
    cards.set(page.id, card);
    visibility.observe(el);
    return card;
  }

  function setCurrent(id) {
    if (current === id) return;
    if (cards.has(current)) cards.get(current).visit.removeAttribute('aria-current');
    current = id;
    if (cards.has(current)) cards.get(current).visit.setAttribute('aria-current', 'page');
  }

  function render() {
    if (!dirty || aside.hidden) return;
    dirty = false;
    count.textContent = String(pages.length);
    empty.hidden = !!pages.length;
    const keep = new Set(pages.map((page) => page.id));
    for (const [id, card] of cards) {
      if (keep.has(id)) continue;
      if (editing === card) clearRename();
      visibility.unobserve(card.el);
      visible.delete(card);
      queued.delete(card);
      card.el.remove();
      cards.delete(id);
    }
    const focused = document.activeElement;
    for (const [index, page] of pages.entries()) {
      const card = cards.get(page.id) ?? makeCard(page);
      const previous = card.page;
      if (page.x !== previous.x || page.y !== previous.y || page.w !== previous.w || page.h !== previous.h)
        card.previewDirty = true;
      card.page = page;
      queuePreview(card);
      const label = pageTitle(page);
      card.label.textContent = index + 1 + '. ' + label;
      card.visit.setAttribute('aria-label', 'Open ' + label);
      card.share.setAttribute('aria-label', 'Show ' + label + ' to everyone');
      card.rename.setAttribute('aria-label', 'Rename ' + label);
      card.up.setAttribute('aria-label', 'Move ' + label + ' up');
      card.down.setAttribute('aria-label', 'Move ' + label + ' down');
      card.rename.disabled = !!page.locked;
      card.up.disabled = !!page.locked || index === 0;
      card.down.disabled = !!page.locked || index === pages.length - 1;
      if (page.id === current) card.visit.setAttribute('aria-current', 'page');
      const expected = list.children[index] || null;
      if (card.el !== expected) list.insertBefore(card.el, expected);
    }
    if (focused?.isConnected && aside.contains(focused) && focused !== document.activeElement) {
      focused.focus({ preventScroll: true });
    }
  }

  return {
    aside,
    close,
    setCurrent,
    update(nextPages, nextShapes, changedShapes) {
      shapes = nextShapes;
      if (pages.length !== nextPages.length || nextPages.some((page, index) => page !== pages[index])) {
        pages = nextPages;
        dirty = true;
        render();
      }
      if (!changedShapes.length) return;
      for (const card of cards.values()) {
        if (!card.previewDirty) {
          const { x, y, w, h } = card.page;
          const box = { left: x, top: y, right: x + w, bottom: y + h };
          card.previewDirty = changedShapes.some((shape) => overlaps(shape, box, 8));
        }
        queuePreview(card);
      }
    }
  };
}
