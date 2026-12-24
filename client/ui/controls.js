import { navigateTabs, selectTab } from './tabs.js';
// Personal canvas controls and board settings.
import { make, settingsIcon, card, controlsSection, collaborationSection } from './settings-sections.js';
import {
  normalizeControls,
  canPan,
  wheelAction,
  rightDrag,
  panDelta,
  createCameraBatch
} from './camera-controls.js';
const key = 'lesson-controls-v14';
export function installControls(sharing) {
  const $ = (id) => document.getElementById(id),
    board = $('board'),
    panel = $('panel');
  if (!board || !panel) return;
  let prefs;
  try {
    prefs = normalizeControls(JSON.parse(localStorage.getItem(key) || '{}'));
  } catch {
    prefs = normalizeControls();
  }
  let drag = null,
    forwarding = false;
  let activeTab = 'appearance',
    network = null;
  try {
    const t = localStorage.getItem('lesson-settings-tab');
    if (['appearance', 'controls', 'advanced', 'collaboration'].includes(t)) activeTab = t;
    else if (t === 'board') activeTab = 'advanced';
  } catch {}
  function store() {
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
    } catch {}
  }
  function save(k, v) {
    prefs = normalizeControls({ ...prefs, [k]: v });
    store();
  }
  function emitWheel(data, e) {
    forwarding = true;
    try {
      board.dispatchEvent(
        new WheelEvent('wheel', {
          ...data,
          clientX: e.clientX,
          clientY: e.clientY,
          deltaMode: 0,
          bubbles: true,
          cancelable: true
        })
      );
    } finally {
      forwarding = false;
    }
  }
  const cameraBatch = createCameraBatch(requestAnimationFrame, cancelAnimationFrame, emitWheel);
  function suppress(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function onCanvas(e) {
    return e.target instanceof Node && board.contains(e.target);
  }
  function finish(release) {
    cameraBatch.flush();
    if (!drag) return;
    const d = drag;
    drag = null;
    board.style.cursor = d.cursor;
    try {
      if (board.hasPointerCapture(d.id)) board.releasePointerCapture(d.id);
    } catch {}
    if (d.button === 2 && release?.button === 2 && !d.moved && !rightDrag(d, release)) {
      board.dispatchEvent(new CustomEvent('lesson-board-menu', { detail: { clientX: d.x, clientY: d.y } }));
    }
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!onCanvas(e)) return;
      cameraBatch.flush();
      if (e.pointerType === 'touch' || ![1, 2].includes(e.button)) return;
      if (drag) {
        suppress(e);
        return;
      }
      if ((e.buttons & 1) !== 0) return;
      suppress(e);
      const pan = canPan(e.button, prefs);
      if (!pan && e.button === 1) return;
      drag = {
        id: e.pointerId,
        button: e.button,
        x: e.clientX,
        y: e.clientY,
        pan,
        cursor: board.style.cursor
      };
      if (e.button === 1) board.style.cursor = 'grabbing';
      try {
        board.setPointerCapture(e.pointerId);
      } catch {}
    },
    true
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!(e.buttons & (drag.button === 1 ? 4 : 2))) {
        finish();
        return;
      }
      if (drag.button === 2 && !drag.moved && !rightDrag(drag, e)) return;
      if (!drag.moved) window.dispatchEvent(new Event('lesson-pan-start'));
      drag.moved = true;
      if (!drag.pan) return;
      board.style.cursor = 'grabbing';
      const d = panDelta(drag, { x: e.clientX, y: e.clientY });
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (d.deltaX || d.deltaY) cameraBatch.push({ ...d, ctrlKey: false }, e);
      e.preventDefault();
    },
    true
  );
  window.addEventListener(
    'pointerup',
    (e) => {
      if (
        drag &&
        e.pointerId === drag.id &&
        (e.button === drag.button || !(e.buttons & (drag.button === 1 ? 4 : 2)))
      ) {
        suppress(e);
        finish(e);
      }
    },
    true
  );
  window.addEventListener(
    'pointercancel',
    (e) => {
      if (drag?.id === e.pointerId) finish();
    },
    true
  );
  board.addEventListener('lostpointercapture', (e) => {
    if (drag?.id === e.pointerId) finish();
  });
  window.addEventListener('blur', finish);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) finish();
  });
  board.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  board.addEventListener('auxclick', (e) => {
    if (e.button === 1 || (e.button === 2 && canPan(2, prefs))) e.preventDefault();
  });
  window.addEventListener(
    'wheel',
    (e) => {
      if (forwarding || !e.isTrusted || !onCanvas(e)) return;
      const a = wheelAction(e, prefs, innerHeight);
      suppress(e);
      cameraBatch.push(a, { clientX: e.clientX, clientY: e.clientY });
    },
    { capture: true, passive: false }
  );
  const scrollPositions = new Map();
  const sheet = matchMedia('(max-width: 620px), (pointer: coarse) and (max-height: 600px)');
  function orient(nav) {
    nav?.setAttribute('aria-orientation', sheet.matches ? 'horizontal' : 'vertical');
  }
  sheet.addEventListener('change', () => orient($('settings-tabs')));
  const tabs = [
    ['appearance', 'Appearance', 'eye', 'Canvas & theme'],
    ['controls', 'Controls', 'mouse-pointer-2', 'Input & shortcuts'],
    ['collaboration', 'Collaboration', 'users', 'People & sync'],
    ['advanced', 'Advanced', 'layers', 'Files & storage']
  ];
  const origin = document.createComment('lesson-settings-panel-home');
  panel.before(origin);
  const dialog = document.createElement('dialog');
  dialog.id = 'lesson-settings-dialog';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  document.body.append(dialog);

  function restorePanel() {
    if (panel.parentNode === dialog) origin.after(panel);
    panel.classList.remove('settings-in-dialog');
    delete panel.dataset.settingsTab;
  }
  function hideDialog() {
    if (dialog.open) dialog.close();
    restorePanel();
  }
  function closeSettings() {
    panel.querySelector('.settings-close')?.click();
  }
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeSettings();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      closeSettings();
  });
  window.addEventListener(
    'keydown',
    (event) => {
      if (!dialog.open) return;
      event.stopImmediatePropagation();
      if (event.target.matches('.settings-tab')) navigateTabs(event, $('settings-tabs'));
      if (event.key === 'Enter' && !event.isComposing && event.target.matches('.identity-row input'))
        event.target.blur();
      if (event.key === 'Escape' && !(event.target instanceof HTMLSelectElement)) {
        event.preventDefault();
        closeSettings();
      }
    },
    true
  );
  window.addEventListener(
    'keyup',
    (event) => {
      if (dialog.open) event.stopImmediatePropagation();
    },
    true
  );
  function showDialog() {
    if (dialog.open) return;
    panel.classList.add('settings-in-dialog');
    dialog.append(panel);
    try {
      dialog.showModal();
    } catch {
      restorePanel();
      return;
    }
    panel.querySelector('.settings-tab.active')?.focus({ preventScroll: true });
  }

  function updateNetwork() {
    const el = $('settings-connection');
    if (!el || panel.hidden) return;
    const storage = $('settings-storage');
    if (storage && activeTab === 'advanced') {
      const message = $('status').textContent + '\nDownload an editable backup to keep a copy.';
      if (storage.textContent !== message) storage.textContent = message;
    }
    if (activeTab !== 'collaboration') return;
    const connected = !!network?.connected;
    const write = (node, value) => {
      if (node.textContent !== value) node.textContent = value;
    };
    write(el, $('status').textContent.replace(/^\d+ online/, 'Online'));
    el.dataset.state = !connected
      ? 'offline'
      : network.rejected || network.cloud === 'error'
        ? 'warning'
        : network.initialSync || network.pending || network.cloud === 'saving'
          ? 'syncing'
          : 'online';
    write(
      $('connection-latency'),
      connected && Number.isFinite(network.rtt) ? Math.round(network.rtt) + ' ms' : '—'
    );
    write($('connection-region'), connected && network.region ? network.region.toUpperCase() : '—');
    write($('connection-people'), connected ? String(network.peers + 1) : '—');
    $('request-sync').disabled = !connected || network.initialSync;
  }
  window.addEventListener('lesson-network', (e) => {
    network = e.detail;
    updateNetwork();
  });
  function setTab(tab) {
    const content = $('settings-content');
    const changed = activeTab !== tab;
    if (changed) scrollPositions.set(activeTab, content.scrollTop);
    activeTab = tab;
    panel.dataset.settingsTab = tab;
    for (const button of panel.querySelectorAll('#settings-tabs button')) {
      const selected = button.dataset.tab === tab;
      selectTab(button, selected);
      button.classList.toggle('active', selected);
    }
    for (const section of content.children) section.hidden = section.dataset.settingsGroup !== tab;
    if (changed) {
      content.scrollTop = scrollPositions.get(tab) || 0;
      try {
        localStorage.setItem('lesson-settings-tab', tab);
      } catch {}
    }
    updateNetwork();
  }

  function tabsNav() {
    const nav = make('nav', 'settings-tabs');
    nav.id = 'settings-tabs';
    nav.setAttribute('aria-label', 'Settings categories');
    nav.setAttribute('role', 'tablist');
    orient(nav);
    for (const [id, label, icon, description] of tabs) {
      const tab = make('button', 'settings-tab');
      tab.type = 'button';
      tab.dataset.tab = id;
      tab.id = 'tab-' + id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', 'settings-' + id);
      const text = make('span', null, label);
      const hint = make('small', null, description);
      hint.setAttribute('aria-hidden', 'true');
      text.append(hint);
      tab.append(settingsIcon(icon), text);
      tab.onclick = () => setTab(id);
      nav.append(tab);
    }
    return nav;
  }
  function appearanceSection(appearance, grid) {
    const heading = appearance.querySelector('h3');
    const source = [...appearance.querySelectorAll('label')];
    const label = (text) => source.find((row) => row.firstElementChild?.textContent.trim() === text);
    const opacity = appearance.querySelector('#glassOpacity')?.closest('label');
    const intensity = label('Background accent intensity');
    const slider = intensity?.querySelector('input');
    if (slider) {
      const range = make('span', 'settings-range');
      const value = make('output', 'settings-value');
      const update = () => {
        value.value = slider.value + '%';
      };
      update();
      slider.addEventListener('input', update);
      range.append(slider, value);
      intensity.append(range);
    }
    appearance.replaceChildren(
      heading,
      card('Canvas', label('Canvas theme'), label('Canvas pattern'), grid),
      card(
        'Interface',
        label('Glass theme'),
        opacity,
        label('Hide idle controls'),
        label('Auto-hide tools when drawing')
      ),
      card('Accent', label('Accent color'), intensity)
    );
  }
  function buildSettings(heading) {
    const close = panel.firstElementChild;
    const closeBoardPanel = close.onclick;
    close.classList.add('settings-close');
    close.setAttribute('aria-label', '× Close');
    close.title = 'Close settings';
    close.textContent = '×';
    close.onclick = () => {
      closeBoardPanel();
      hideDialog();
      const settings = $('settings');
      (settings.getClientRects().length ? settings : $('phoneMore'))?.focus({ preventScroll: true });
    };
    heading.id = 'settings-title';
    const header = make('div', 'settings-header');
    header.append(settingsIcon('gear'), heading, close);

    const children = [...panel.children];
    const find = (text) => children.find((el) => el.textContent.trim() === text);
    const appearance = $('lesson-appearance');
    const performance = [...appearance.querySelectorAll('label')].find((label) =>
      label.firstElementChild?.textContent.startsWith('Performance mode')
    );
    performance.dataset.performanceSetting = 'true';
    appearanceSection(appearance, find('Grid'));

    const controls = controlsSection(prefs, save, () => {
      finish();
      prefs = normalizeControls();
      store();
      return prefs;
    });
    const rows = [...controls.querySelectorAll('label')];
    const navigation = card('Navigation', ...rows, find('Snap to grid'));
    controls.firstElementChild.replaceWith(make('h3', null, 'Controls'), navigation);
    const collaboration = collaborationSection(sharing, closeSettings);
    const advanced = make('section', 'settings-section');
    advanced.append(
      make('h3', null, 'Advanced'),
      card('Performance', performance),
      card(
        'Board files',
        ...['Export PNG', 'Download editable backup', 'Import backup', 'Import legacy local drawings'].map(
          find
        )
      )
    );
    const clear = find('Clear board');
    clear.dataset.danger = 'true';
    const storage = make('p', 'settings-note');
    storage.id = 'settings-storage';
    advanced.append(card('Board data', storage, clear));

    const content = make('div', 'settings-content');
    content.id = 'settings-content';
    const sections = [appearance, controls, collaboration, advanced];
    for (const [index, section] of sections.entries()) {
      const [id] = tabs[index];
      section.dataset.settingsGroup = id;
      const wrapper = make('section', 'settings-view');
      wrapper.dataset.settingsGroup = id;
      wrapper.id = 'settings-' + id;
      wrapper.setAttribute('role', 'tabpanel');
      wrapper.setAttribute('aria-labelledby', 'tab-' + id);
      wrapper.append(section);
      content.append(wrapper);
    }
    for (const label of content.querySelectorAll('label')) {
      label.classList.add('settings-row');
    }
    panel.replaceChildren(header, tabsNav(), content);
  }

  function organize() {
    const heading = panel.querySelector('h3');
    if (panel.hidden || !heading || heading.textContent !== 'Board settings') {
      hideDialog();
      return;
    }
    if (!$('settings-content')) {
      if (!$('lesson-appearance')) return;
      buildSettings(heading);
    }
    setTab(activeTab);
    showDialog();
  }
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      organize();
    });
  }
  new MutationObserver(schedule).observe(panel, {
    childList: true,
    attributes: true,
    attributeFilter: ['hidden']
  });
  schedule();
  return { getPreferences: () => ({ ...prefs }) };
}
