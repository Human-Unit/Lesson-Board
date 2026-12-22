import { glyphUrl } from '../ui/icons.js';

function make(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
function icon(name) {
  const el = make('span', 'participant-icon');
  el.style.setProperty('--symbol', glyphUrl(name));
  el.setAttribute('aria-hidden', 'true');
  return el;
}
function action(text, fn, symbol) {
  const b = make('button', 'participant-action', text);
  b.type = 'button';
  b.onclick = fn;
  if (symbol) b.prepend(icon(symbol));
  return b;
}
function avatar(name, color) {
  const badge = make('span', 'participant-avatar');
  badge.style.setProperty('--guest', color);
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = initials(name);
  return badge;
}
function initials(name) {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase() || '?';
}

export function mountParticipants(panel, { board, viewport, follow, close, toast }) {
  const root = make('section', 'participant-panel');
  root.setAttribute('aria-label', 'Participants');
  const header = make('div', 'participant-heading');
  const count = make('span', 'participant-count');
  close.className = 'participant-close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Close participants');
  header.append(icon('users'), make('h3', null, 'Participants'), count, close);

  const profile = make('div', 'participant-self');
  const badge = avatar(board.name, board.color);
  const label = make('label', null, 'Your name');
  const input = make('input');
  input.type = 'text';
  input.value = board.name;
  input.maxLength = 40;
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Your name');
  input.oninput = () => {
    badge.textContent = initials(input.value);
  };
  input.onchange = () => {
    input.value = board.renameGuest(input.value);
    badge.textContent = initials(input.value);
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) input.blur();
  };
  label.append(input);
  profile.append(badge, label, icon('pencil'));
  profile.onclick = () => input.focus();

  const guests = make('div', 'participant-list');
  const share = make('div', 'participant-share');
  const invite = action(
    'Copy link',
    async () => {
      if (!(await board.invite())) return;
      invite.lastChild.textContent = 'Copied';
      clearTimeout(reset);
      reset = setTimeout(() => {
        invite.lastChild.textContent = 'Copy link';
      }, 2000);
    },
    'arrow-up-right'
  );
  let reset;
  invite.title = 'Anyone with this link can edit the board';
  const bring = action('Bring everyone', () => viewport.bring(), 'locate-fixed');
  bring.title = 'Bring everyone to my cursor (B)';
  share.append(invite, bring);
  const hint = make('p', 'participant-hint', 'Anyone with the link can edit.');
  const permission = make('label', 'participant-permission', 'Let others move my view');
  const check = make('input');
  check.type = 'checkbox';
  check.checked = viewport.allowed;
  check.onchange = () => {
    viewport.allowed = check.checked;
  };
  permission.append(check);

  const details = make('details', 'participant-network');
  const summary = make('summary'),
    state = make('span', 'participant-state'),
    ping = make('span', 'participant-ping');
  summary.append(state, ping, icon('chevron-right'));
  const sync = action('Sync now', () => {
    board.sync();
    toast('Requested missing changes');
  });
  const reconnect = action('Reconnect', () => {
    board.reconnect();
    toast('Reconnecting…');
  });
  const tools = make('div', 'participant-share');
  tools.append(sync, reconnect);
  details.append(summary, tools);
  root.append(header, profile, guests, share, hint, permission, details);
  panel.replaceChildren(root);

  // Keep the name field, disclosure and scroll position intact across heartbeats.
  let lastRoster;
  function updateRoster(remote, following) {
    const signature = JSON.stringify([
      following,
      ...Array.from(remote.values(), (p) => [p.id, p.name, p.color])
    ]);
    if (signature === lastRoster) return;
    lastRoster = signature;
    count.textContent = String(remote.size + 1);
    guests.hidden = bring.hidden = !remote.size;
    invite.classList.toggle('featured', !remote.size);
    bring.classList.add('featured');
    const rows = [];
    for (const p of remote.values()) {
      const row = make('div', 'participant-guest');
      const name = make('span', 'participant-name', p.name);
      name.title = p.name;
      const active = following === p.id;
      const watch = action(active ? 'Stop' : 'Follow', () => follow(p.id));
      watch.setAttribute('aria-label', (active ? 'Stop following ' : 'Follow ') + p.name);
      watch.setAttribute('aria-pressed', String(active));
      const locate = action('', () => viewport.bring(p.id), 'locate-fixed');
      locate.title = 'Bring ' + p.name + ' to my cursor';
      locate.setAttribute('aria-label', locate.title);
      row.append(avatar(p.name, p.color), name, watch, locate);
      rows.push(row);
    }
    guests.replaceChildren(...rows);
  }
  function updateStatus(network, label) {
    const next = label.replace(/^\d+ online/, 'Online');
    const ms = network.connected && Number.isFinite(network.rtt) ? Math.round(network.rtt) + ' ms' : '';
    if (state.textContent !== next) state.textContent = next;
    if (ping.textContent !== ms) ping.textContent = ms;
    const healthy =
      !!network.connected && !network.rejected && network.cloud !== 'error' && !label.includes('failed');
    state.dataset.online = String(healthy);
    sync.disabled = !network.connected || !!network.initialSync;
  }
  return { updateRoster, updateStatus };
}
