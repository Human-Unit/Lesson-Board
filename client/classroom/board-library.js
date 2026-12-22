import { glyphUrl } from '../ui/icons.js';
// Ownership is a browser-held capability. Shared links carry only a board ID.
const ownerKey = 'lesson-board-owner-v1',
  listKey = 'lesson-board-library-v1',
  recentKey = 'lesson-board-recent-v1';
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
const element = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const boardLink = (id) => new URL(id ? '/?board=' + encodeURIComponent(id) : '/', location.origin).href;
function owner() {
  let key = read(ownerKey, null);
  if (!/^[a-f0-9]{64}$/.test(key || '')) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(
      ''
    );
    if (!save(ownerKey, key)) throw Error('Enable browser storage to manage your boards.');
  }
  return key;
}
async function copyLocal(id, rows) {
  // Copy directly between IndexedDB room namespaces. No data URLs in localStorage.
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('lesson-board-v5', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('boards');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('boards', 'readwrite'),
        store = tx.objectStore('boards');
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || Error('Local copy failed'));
      for (const r of rows) store.put(r, ['board-' + id, r.id]);
    });
  } finally {
    db.close();
  }
}
export function installBoardLibrary({ boardId, legacyRoom, getRecords, canLeave }) {
  const recent = Array.isArray(read(recentKey, [])) ? read(recentKey, []) : [];
  if (boardId && !recent.includes(boardId)) {
    recent.unshift(boardId);
    save(recentKey, recent.slice(0, 30));
  }
  let boards = read(listKey, []);
  if (!Array.isArray(boards)) boards = [];
  const header = document.querySelector('header .brand'),
    trigger = element('button', 'brand board-library-trigger');
  trigger.type = 'button';
  trigger.id = 'myBoards';
  trigger.title = 'My boards';
  trigger.setAttribute('aria-label', 'My boards');
  trigger.setAttribute('aria-haspopup', 'dialog');
  if (header) {
    trigger.append(...header.childNodes);
    trigger.append(element('span', 'library-chevron', '⌄'));
    header.replaceWith(trigger);
  }
  const dialog = element('dialog', 'board-library');
  dialog.id = 'boardLibrary';
  dialog.setAttribute('aria-labelledby', 'library-title');
  const top = element('div', 'library-head'),
    heading = element('h2', null, 'My boards');
  heading.id = 'library-title';
  const close = button('×', () => dialog.close(), 'library-close', 'Close boards');
  top.append(heading, close);
  const info = element('p', 'library-status');
  info.setAttribute('role', 'status');
  const list = element('div', 'library-list');
  const form = element('form', 'library-create');
  const input = element('input');
  input.placeholder = 'Board name';
  input.maxLength = 60;
  input.setAttribute('aria-label', 'Board name');
  const create = element('button', 'library-primary', '+ New board');
  create.type = 'submit';
  form.append(input, create);
  const duplicate = button('Duplicate current board', () => make(true), 'library-secondary');
  const help = element(
    'p',
    'library-hint',
    'Anyone with a board link can edit. Management stays in this browser. Clearing site data removes your key.'
  );
  dialog.append(top, form, duplicate, info, list, help);
  document.body.append(dialog);
  let busy = false,
    archived = false;
  function button(text, fn, cls = '', label = text) {
    const b = element('button', cls, text);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.onclick = fn;
    return b;
  }
  function status(s) {
    info.textContent = s;
  }
  function glyph(node, name) {
    const span = element('span', 'library-glyph');
    span.style.setProperty('--library-icon', glyphUrl(name));
    span.setAttribute('aria-hidden', 'true');
    node.replaceChildren(span);
    return node;
  }
  async function api(action, args = {}) {
    const res = await fetch('/api/ws', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, owner: owner(), ...args }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20000)
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data.boards)) throw Error(data.error || 'Board directory unavailable');
    boards = data.boards;
    save(listKey, boards);
    return data;
  }
  function leave(id) {
    if (!canLeave()) {
      status('Finish editing and wait for the local save before switching boards.');
      return false;
    }
    location.assign(
      id
        ? boardLink(id)
        : new URL(legacyRoom ? '/?room=' + encodeURIComponent(legacyRoom) : '/', location.origin).href
    );
    return true;
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    dialog.setAttribute('aria-busy', 'true');
    status('Working…');
    try {
      await fn();
    } catch (e) {
      status(e.message || 'Unable to complete the request. Try again.');
    } finally {
      busy = false;
      dialog.removeAttribute('aria-busy');
      render();
    }
  }
  async function make(copy) {
    if (!canLeave()) {
      status('Finish editing and wait for the local save first.');
      return;
    }
    const rows = copy ? [...getRecords().values()].filter((r) => !r.deleted) : [];
    if (copy && new Blob([JSON.stringify(rows)]).size > 8 * 1024 * 1024 - 4096) {
      status('This board is too large to duplicate. Export a backup instead.');
      return;
    }
    await run(async () => {
      const { board } = await api('create', {
        title:
          input.value.trim() ||
          (copy
            ? 'Copy of ' + (boards.find((b) => b.id === boardId)?.title || 'current board')
            : 'Untitled board')
      });
      if (copy) {
        try {
          await copyLocal(board.id, rows);
        } catch {
          status('The new board was created, but the local copy failed. Open it from the list.');
          return;
        }
      }
      input.value = '';
      status('Board created');
      leave(board.id);
    });
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    make(false);
  };
  function row(title, id, item = null) {
    const wrap = element('article', 'library-row'),
      details = element('div', 'library-row-main');
    const open = button(
      title,
      () => {
        if (!busy) leave(id);
      },
      'library-open',
      'Open ' + title
    );
    details.append(open);
    const current = id === boardId;
    details.append(
      element(
        'span',
        'library-small',
        current
          ? 'Current board'
          : item?.archived
            ? 'Archived'
            : id
              ? 'Shared by link'
              : 'Original shared board'
      )
    );
    wrap.append(details);
    const share = button(
      '↗',
      async () => {
        try {
          await navigator.clipboard.writeText(
            id
              ? boardLink(id)
              : new URL(legacyRoom ? '/?room=' + encodeURIComponent(legacyRoom) : '/', location.origin).href
          );
          status('Link copied');
        } catch {
          status('Copy the board URL after opening it.');
        }
      },
      'library-icon',
      'Copy ' + title + ' link'
    );
    wrap.append(glyph(share, 'arrow-up-right'));
    if (item) {
      const menu = element('details', 'library-actions'),
        summary = element('summary', 'library-icon', '···');
      summary.setAttribute('aria-label', 'Actions for ' + title);
      menu.append(glyph(summary, 'ellipsis'));
      const actions = element('div', 'library-options');
      actions.append(
        button('Rename', () => {
          menu.open = false;
          const next = window.prompt('Board name', title);
          if (next?.trim())
            run(async () => {
              await api('rename', { id, title: next });
              status('Name updated');
            });
        }),
        button(item.archived ? 'Restore' : 'Archive', () => {
          menu.open = false;
          run(async () => {
            await api('archive', { id, archived: !item.archived });
            status(item.archived ? 'Board restored' : 'Board archived');
          });
        }),
        button(
          'Delete',
          () => {
            menu.open = false;
            if (current && !canLeave()) {
              status('Wait for the local save first.');
              return;
            }
            if (window.confirm('Delete “' + title + '” from shared storage? Its link will stop working.'))
              run(async () => {
                await api('delete', { id });
                save(
                  recentKey,
                  recent.filter((x) => x !== id)
                );
                const i = recent.indexOf(id);
                if (i >= 0) recent.splice(i, 1);
                status('Board deleted');
                if (current) leave(null);
              });
          },
          'library-danger'
        )
      );
      menu.append(actions);
      wrap.append(menu);
    }
    return wrap;
  }
  function render() {
    const active = boards.filter((b) => !b.archived),
      hidden = boards.filter((b) => b.archived);
    create.disabled = busy || boards.length >= 10;
    duplicate.disabled = create.disabled;
    const nodes = [row('Original classroom', null), ...active.map((b) => row(b.title, b.id, b))];
    for (const id of recent.filter((id) => !boards.some((b) => b.id === id))) {
      if (typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id))
        nodes.push(row(id === boardId ? 'Current shared board' : 'Shared board ' + id.slice(0, 8), id));
    }
    if (hidden.length) {
      nodes.push(
        button(
          (archived ? 'Hide' : 'Show') + ' archived (' + hidden.length + ')',
          () => {
            archived = !archived;
            render();
          },
          'library-secondary'
        )
      );
      if (archived) nodes.push(...hidden.map((b) => row(b.title, b.id, b)));
    }
    list.replaceChildren(...nodes);
    const current = boards.find((b) => b.id === boardId);
    if (current) trigger.title = 'My boards · ' + current.title;
  }
  function show() {
    if (dialog.open) return;
    dialog.showModal();
    render();
    status('Loading boards…');
    run(async () => {
      await api('list');
      status(boards.length + ' of 10 boards');
    });
  }
  trigger.onclick = show;
  window.addEventListener('lesson-board-library', show);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        dialog.close();
    }
  });
  render();
}
