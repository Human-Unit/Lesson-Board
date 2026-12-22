const $ = (id) => document.getElementById(id);
const message = (text) => ($('message').textContent = text);
async function request(action, fields = {}) {
  const r = await fetch('/api/teacher', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields })
  });
  const result = await r.json();
  if (r.status === 401) screen(false);
  if (!r.ok) throw Error(result.error);
  return result;
}
function screen(active) {
  $('home').hidden = $('logout').hidden = !active;
  $('login').hidden = active;
  if (!active) $('students').replaceChildren();
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
function action(label, fn) {
  const b = node('button', label);
  b.onclick = async () => {
    b.disabled = true;
    try {
      await fn();
    } catch (e) {
      message(e.message);
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
function list(boards) {
  screen(true);
  message(boards.length + ' of 10 student boards used');
  $('students').replaceChildren(
    ...boards.map((b) => {
      const row = node('article', ''),
        info = node('div', ''),
        url = location.origin + '/?board=' + b.id;
      info.append(
        node('b', b.title),
        node('small', [b.subject, b.mode[0].toUpperCase() + b.mode.slice(1)].filter(Boolean).join(' · '))
      );
      const open = node('a', b.mode === 'ended' ? 'Reopen lesson' : 'Continue');
      if (b.mode === 'ended')
        open.onclick = async (e) => {
          e.preventDefault();
          try {
            await request('mode', { id: b.id, mode: 'together' });
            location.assign(url);
          } catch (error) {
            message(error.message);
          }
        };
      open.href = url;
      row.append(
        info,
        open,
        action('Copy invite', async () => {
          await navigator.clipboard.writeText(url);
          message(
            location.hostname === 'localhost'
              ? 'Local link copied. It only works on this computer.'
              : 'Link copied. Anyone with it can join while the lesson is open.'
          );
        }),
        action('Rename', async () => {
          const title = prompt('Student nickname', b.title)?.trim();
          if (title) list((await request('rename', { id: b.id, title })).boards);
        }),
        action('Delete', async () => {
          if (
            confirm('Delete the board for ' + b.title + ' and retire this link? Export important work first.')
          )
            list((await request('delete', { id: b.id })).boards);
        })
      );
      return row;
    })
  );
}
async function refresh() {
  list((await request('list')).boards);
}
$('access').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await request('login', Object.fromEntries(new FormData(e.target)));
    e.target.reset();
    await refresh();
  } catch (error) {
    message(error.message);
  }
};
$('logout').onclick = async () => {
  try {
    await request('logout');
    screen(false);
    message('Signed out.');
  } catch (e) {
    message(e.message);
  }
};
$('create').onsubmit = async (e) => {
  e.preventDefault();
  const button = e.target.querySelector('button');
  button.disabled = true;
  try {
    const fields = Object.fromEntries(new FormData(e.target));
    if (!fields.title.trim()) throw Error('Enter a nickname.');
    const result = await request('create', fields);
    e.target.reset();
    list(result.boards);
  } catch (error) {
    message(error.message);
  } finally {
    button.disabled = false;
  }
};
window.addEventListener('pageshow', async () => {
  try {
    const me = await (await fetch('/api/me')).json();
    if (me.teacher) await refresh();
    else {
      screen(false);
      message('');
    }
  } catch (e) {
    message(e.message);
  }
});
