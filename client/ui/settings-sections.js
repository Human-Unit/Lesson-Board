import { glyphUrl } from './icons.js';
const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
function note(t) {
  return make('p', 'settings-note', t);
}
function field(root, title, description, options, value, onchange) {
  const label = make('label', 'control-setting');
  const text = make('div', 'control-label', title);
  if (description) text.append(note(description));
  label.append(text);
  const select = make('select', 'control-select');
  select.setAttribute('aria-label', title);
  for (const [v, n] of options) {
    let o = make('option', null, n);
    o.value = v;
    select.append(o);
  }
  select.value = String(value);
  select.onchange = () => onchange(select.value);
  label.append(select);
  root.append(label);
  return select;
}
function button(text, fn) {
  const b = make('button', 'settings-action', text);
  b.type = 'button';
  b.onclick = fn;
  return b;
}
function title(text) {
  return make('h4', 'settings-subheading', text);
}

function settingsIcon(name) {
  const icon = make('span', 'settings-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.style.setProperty('--settings-icon', glyphUrl(name));
  return icon;
}

function card(label, ...controls) {
  const group = make('div', 'settings-card');
  const fields = make('div', 'settings-fields');
  fields.append(...controls.filter(Boolean));
  group.append(title(label), fields);
  return group;
}

function controlsSection(prefs, save, reset) {
  const section = make('section', 'settings-section');
  section.id = 'control-options';
  section.dataset.settingsGroup = 'controls';
  section.append(title('Navigation'));
  const mode = field(
    section,
    'Mouse drag',
    'Right-click for options. Drag to pan.',
    [
      ['both', 'Middle + right'],
      ['middle', 'Middle button'],
      ['right', 'Right button']
    ],
    prefs.panButton,
    (v) => save('panButton', v)
  );
  const wheel = field(
    section,
    'Mouse wheel',
    'Ctrl + wheel zooms. Shift + wheel pans horizontally.',
    [
      ['pan', 'Pan canvas'],
      ['zoom', 'Zoom at cursor']
    ],
    prefs.wheelMode,
    (v) => save('wheelMode', v)
  );
  const speed = field(
    section,
    'Wheel sensitivity',
    'Adjust scrolling and zoom speed.',
    [
      [0.5, '0.5×'],
      [0.75, '0.75×'],
      [1, '1×'],
      [1.25, '1.25×'],
      [1.5, '1.5×'],
      [2, '2×']
    ],
    prefs.wheelSpeed,
    (v) => save('wheelSpeed', +v)
  );
  const reverse = make('label', 'control-setting control-toggle');
  const tx = make('span', null, 'Reverse wheel direction');
  const check = make('input');
  check.type = 'checkbox';
  check.checked = prefs.invertWheel;
  check.onchange = () => save('invertWheel', check.checked);
  reverse.append(tx, check);
  section.append(reverse);
  section.append(
    button('Reset control preferences', () => {
      prefs = reset();
      mode.value = prefs.panButton;
      wheel.value = prefs.wheelMode;
      speed.value = String(prefs.wheelSpeed);
      check.checked = prefs.invertWheel;
    })
  );
  const shortcuts = make('details', 'settings-shortcuts');
  const summary = make('summary', null, 'Keyboard shortcuts');
  shortcuts.append(summary);
  const list = make('div', 'shortcut-list');
  for (const [n, k] of [
    ['Toggle interface on canvas', 'Tab'],
    ['Pen', 'P'],
    ['Drag canvas', 'V'],
    ['Select / move object', 'Q'],
    ['Select one group member', 'Alt + click'],
    ['Object menu', 'Shift + F10'],
    ['Temporary pan', 'Space'],
    ['Eraser', 'E'],
    ['Text', 'T'],
    ['Math / LaTeX', 'M'],
    ['Shapes', 'S'],
    ['Line', 'L'],
    ['Arrow', 'A'],
    ['Image', 'I'],
    ['Sticky note', 'N'],
    ['Bring participants', 'B'],
    ['Undo', 'Ctrl + Z'],
    ['Redo', 'Ctrl + Y'],
    ['Redo (alternative)', 'Ctrl + Shift + Z'],
    ['Delete selection', 'Delete'],
    ['Deselect', 'Esc'],
    ['Zoom', 'Ctrl + wheel']
  ]) {
    const row = make('div', 'shortcut-row');
    row.append(make('span', null, n), make('kbd', null, k));
    list.append(row);
  }
  shortcuts.append(list);
  section.append(shortcuts, note('Applies to this browser.'));
  return section;
}
function collaborationSection(sharing, closeSettings) {
  const { board, viewport } = sharing;
  const section = make('section', 'settings-section');
  section.id = 'collaboration-options';
  const connection = make('div', 'connection-summary');
  const status = make('strong', 'connection-state');
  status.id = 'settings-connection';
  const heading = make('div', 'connection-heading');
  heading.append(status);
  const stats = make('dl', 'connection-stats');
  for (const [key, label] of [
    ['people', 'People'],
    ['latency', 'Latency'],
    ['region', 'Region']
  ]) {
    const metric = make('div'),
      value = make('dd', null, '—');
    value.id = 'connection-' + key;
    metric.append(make('dt', null, label), value);
    stats.append(metric);
  }
  const feedback = make('span', 'connection-feedback');
  feedback.setAttribute('role', 'status');
  function action(label, callback, message) {
    const b = button(label, async () => {
      const result = await callback();
      if (result === false || !b.isConnected) return;
      feedback.textContent = message;
      clearTimeout(timer);
      timer = setTimeout(() => {
        feedback.textContent = '';
      }, 2500);
    });
    return b;
  }
  let timer;
  const actions = make('div', 'connection-actions');
  const sync = action('Sync now', board.sync, 'Sync requested');
  sync.id = 'request-sync';
  actions.append(sync, action('Reconnect', board.reconnect, 'Reconnecting…'));
  heading.append(feedback);
  connection.append(heading, stats, actions);

  const identity = make('label', 'identity-row'),
    avatar = make('span', 'guest-badge');
  avatar.style.setProperty('--guest', board.color);
  avatar.setAttribute('aria-hidden', 'true');
  const name = make('input');
  name.type = 'text';
  name.maxLength = 40;
  name.autocomplete = 'off';
  name.value = board.name;
  name.setAttribute('aria-label', 'Your name');
  const initials = () => {
    avatar.textContent = Array.from(name.value.trim()).slice(0, 2).join('').toUpperCase();
  };
  name.oninput = initials;
  name.onchange = () => {
    name.value = board.renameGuest(name.value);
    initials();
  };
  initials();
  identity.append(avatar, make('span', null, 'Your name'), name);
  const follow = make('label'),
    permission = make('input');
  permission.type = 'checkbox';
  permission.checked = viewport.allowed;
  permission.onchange = () => {
    viewport.allowed = permission.checked;
  };
  follow.append(make('span', null, 'Let others move my view'), permission);
  const links = make('div', 'sharing-links');
  const participants = button('Participants', () => {
    closeSettings();
    document.getElementById('participants').click();
  });
  participants.prepend(settingsIcon('users'));
  const copy = action('Copy link', board.invite, 'Link copied');
  copy.prepend(settingsIcon('arrow-up-right'));
  links.append(participants, copy);
  section.append(
    make('h3', null, 'Collaboration'),
    connection,
    card('Your profile', identity, follow),
    links,
    note(
      document.documentElement.hasAttribute('data-classroom')
        ? 'The teacher controls editing access.'
        : 'Anyone with the link can edit this board.'
    )
  );
  return section;
}

export { make, settingsIcon, card, controlsSection, collaborationSection };
