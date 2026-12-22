import { glyphUrl } from './icons.js';
import { mobileLayout } from './touch-controls.js';

// Keep a single set of canvas actions and preferences across viewport changes.
export function installPhoneControls() {
  const $ = (id) => document.getElementById(id),
    body = document.body;
  const nav = $('tools'),
    ink = document.querySelector('.context-toolbar');
  const frame = $('frameBar'),
    props = $('mobileProperties'),
    people = $('people');
  if (!nav || !ink || !frame || !props) return;
  function button(parent, id, label, icon, fn) {
    const b = document.createElement('button');
    b.id = id;
    b.type = 'button';
    b.className = 'phone-only';
    b.setAttribute('aria-label', label);
    b.title = label;
    b.onclick = fn;
    if (icon) {
      const span = document.createElement('span');
      span.className = 'palette-icon';
      span.style.setProperty('--palette-icon', glyphUrl(icon));
      span.setAttribute('aria-hidden', 'true');
      b.append(span);
    }
    parent.append(b);
    return b;
  }
  const menu = document.createElement('section');
  menu.id = 'phoneMenu';
  menu.className = 'phone-only';
  menu.setAttribute('aria-label', 'Board menu');
  const status = document.createElement('div');
  status.id = 'phoneStatus';
  menu.append(status);
  const shade = document.createElement('div');
  shade.id = 'phoneDismiss';
  shade.className = 'phone-only';
  body.append(shade, menu);
  const more = button(people, 'phoneMore', 'Board menu', 'ellipsis', () => toggle('menu'));
  const style = button(nav, 'phoneStyle', 'Ink and size', null, () => toggle('ink'));
  const frameButton = button(body, 'phoneFrame', 'Frame controls', null, () => toggle('frames'));
  const triggers = { menu: more, ink: style, frames: frameButton };
  props.style.setProperty('--properties-icon', glyphUrl('settings-2'));
  nav.querySelector('.palette-search-button').before(style, props);
  more.setAttribute('aria-controls', menu.id);
  frameButton.setAttribute('aria-controls', frame.id);
  ink.id = 'inkControls';
  style.setAttribute('aria-controls', ink.id);
  function close() {
    delete body.dataset.phoneSheet;
    for (const b of Object.values(triggers)) b.setAttribute('aria-expanded', 'false');
  }
  function dismiss() {
    close();
    window.dispatchEvent(new Event('lesson-tool-close'));
  }
  function collapsePanel() {
    if (props.getAttribute('aria-expanded') === 'true') props.click();
    const panel = $('panel');
    if (
      !panel.hidden &&
      !panel.classList.contains('mobile-properties-collapsed') &&
      !panel.classList.contains('settings-in-dialog')
    ) {
      panel.querySelector('button')?.click();
    }
  }
  function toggle(name) {
    const open = body.dataset.phoneSheet !== name;
    dismiss();
    if (!open) return;
    collapsePanel();
    body.dataset.phoneSheet = name;
    triggers[name].setAttribute('aria-expanded', 'true');
    updateMenu();
  }
  function option(id, label, icon, fn) {
    const b = button(menu, id, label, icon, () => {
      close();
      fn();
    });
    b.append(document.createTextNode(label));
    return b;
  }
  option('phoneBoards', 'My boards', 'layers', () => window.dispatchEvent(new Event('lesson-board-library')));
  option('phoneShare', 'Copy board link', 'arrow-up-right', () => $('invite').click());
  option('phoneBring', 'Bring everyone here', 'locate-fixed', () => $('bringAll').click());
  const theme = option('phoneTheme', 'Dark mode', 'eye', () =>
    window.dispatchEvent(new Event('lesson-toggle-paper'))
  );
  option('phoneSettings', 'Settings', 'settings-2', () => $('settings').click());
  const zoom = document.createElement('div');
  zoom.className = 'phone-zoom';
  menu.append(zoom);
  for (const [id, label] of [
    ['minus', 'Zoom out'],
    ['reset', 'Reset zoom'],
    ['plus', 'Zoom in'],
    ['full', 'Fullscreen']
  ]) {
    const b = button(zoom, 'phone-' + id, label, id === 'full' ? 'maximize' : null, () => {
      if (id === 'full') close();
      $(id).click();
      updateMenu();
    });
    if (id !== 'full') b.textContent = $(id).textContent;
    b.hidden = $(id).hidden;
  }
  function updateMenu() {
    const text = body.classList.contains('dark') ? 'Light mode' : 'Dark mode';
    theme.lastChild.textContent = text;
    theme.setAttribute('aria-label', text);
    theme.title = text;
    $('phone-reset').textContent = $('reset').textContent;
    const rtt = document.querySelector('.network-latency')?.textContent;
    status.textContent =
      $('status').textContent.replace('WebSocket connected', 'Online') +
      (rtt ? ' · ' + rtt.replace(' ms', '\u00a0ms') : '');
  }
  function updateInk() {
    style.hidden = ink.hidden;
    const tool = ink.dataset.tool,
      eraser = tool === 'eraser',
      width = $('width').value;
    style.style.setProperty('--sample', eraser ? 'var(--ui-muted)' : $('color').value);
    style.style.setProperty('--size', Math.min(22, 8 + Number(width)) + 'px');
    style.setAttribute(
      'aria-label',
      eraser ? 'Eraser size' : tool === 'pen' ? 'Pen color and size' : 'Tool style'
    );
    if (ink.hidden && body.dataset.phoneSheet === 'ink') close();
  }
  function updateFrame() {
    const title = frame.children[1];
    const label = title.hidden ? 'Return' : title.textContent.split('  ')[0];
    frameButton.hidden = frame.hidden;
    frameButton.textContent = label;
    frameButton.title = title.hidden ? 'Return to my work' : title.textContent;
    if (frame.hidden && body.dataset.phoneSheet === 'frames') close();
  }
  new MutationObserver(updateFrame).observe(frame, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden']
  });
  new MutationObserver(updateInk).observe(ink, {
    attributes: true,
    attributeFilter: ['hidden', 'data-tool', 'style']
  });
  new MutationObserver(() => {
    if (body.dataset.composer || body.dataset.toolPalette || body.dataset.lessonPages) close();
    if (mobileLayout() && body.dataset.toolPalette) collapsePanel();
  }).observe(body, {
    attributes: true,
    attributeFilter: ['data-composer', 'data-tool-palette', 'data-lesson-pages']
  });
  window.addEventListener('lesson-network', (e) => {
    people.dataset.online = String(e.detail.connected);
    if (body.dataset.phoneSheet === 'menu') updateMenu();
  });
  new MutationObserver(() => {
    if (body.dataset.phoneSheet === 'menu') updateMenu();
  }).observe($('status'), { childList: true });
  new MutationObserver(() => {
    if (body.dataset.phoneSheet === 'menu') $('phone-reset').textContent = $('reset').textContent;
  }).observe($('reset'), { childList: true });
  people.dataset.online = String(
    /\d+ ms/.test(document.querySelector('.network-latency')?.textContent || '')
  );
  shade.addEventListener('click', dismiss);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  window.addEventListener('resize', () => {
    if (!mobileLayout()) close();
  });
  for (const el of [frame, $('participants'), props]) el.addEventListener('click', close);
  nav.addEventListener('click', (e) => {
    if (!style.contains(e.target) && !props.contains(e.target)) close();
  });
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!mobileLayout()) return;
      if (
        body.dataset.phoneSheet &&
        !menu.contains(e.target) &&
        !ink.contains(e.target) &&
        !frame.contains(e.target) &&
        !Object.values(triggers).some((t) => t.contains(e.target)) &&
        e.target !== shade
      )
        close();
    },
    true
  );
  ink.addEventListener('click', (e) => {
    if (e.target.closest('.swatch,.stroke-preset,.saved-pens button:not(:first-child)')) close();
  });
  close();
  updateInk();
  updateFrame();
}
