import { modes, studentCanDraw, studentCanEdit } from '../../shared/lesson-policy.js';
export function lessonSession(id, follow) {
  const bar = document.createElement('aside');
  bar.id = 'sessionBar';
  const back = document.createElement('a'),
    mode = document.createElement('select'),
    label = document.createElement('span'),
    state = document.createElement('span');
  back.href = '/';
  back.textContent = 'Students';
  back.hidden = mode.hidden = true;
  mode.setAttribute('aria-label', 'Teaching mode');
  for (const [value, text] of Object.entries(modes)) mode.add(new Option(text, value));
  state.setAttribute('role', 'status');
  if (location.hostname === 'localhost') {
    const marker = document.createElement('span');
    marker.textContent = 'Local';
    marker.title = 'Only on this computer';
    bar.append(marker);
  }
  bar.append(back, mode, label, state);
  document.body.append(bar);
  let lesson = null,
    connected = false;
  mode.onchange = async () => {
    if (
      mode.value === 'ended' &&
      !confirm('End the lesson and disconnect students? Reopen from My students to use this link again.')
    ) {
      mode.value = lesson.mode;
      return;
    }
    mode.disabled = true;
    try {
      const response = await fetch('/api/teacher', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mode', id, mode: mode.value })
      });
      if (!response.ok) throw Error((await response.json()).error);
    } catch (e) {
      mode.value = lesson.mode;
      alert(e.message);
    } finally {
      mode.disabled = false;
    }
  };
  window.addEventListener('lesson-control', (e) => {
    const m = e.detail.message;
    if (m.kind !== 'lesson-mode') return;
    lesson = m;
    back.hidden = mode.hidden = !m.teacher;
    mode.value = m.mode;
    document.body.classList.toggle('student-view', !m.teacher);
    label.textContent = m.teacher
      ? ''
      : modes[m.mode] + (['explain', 'review'].includes(m.mode) ? ' · View only' : '');
    if (!m.teacher) follow(m.mode === 'explain' ? m.teacherId : null);
  });
  window.addEventListener('lesson-board-library', () => {
    if (lesson?.teacher) location.assign('/');
  });
  return {
    update(network, description) {
      connected = network.connected && !network.initialSync;
      if (network.cloud === 'unavailable') {
        label.textContent = '';
        document.body.classList.add('lesson-closed');
      } else if (connected) document.body.classList.remove('lesson-closed');
      state.textContent = network.cloud === 'unavailable' ? 'Lesson closed or unavailable' : description;
      bar.classList.toggle('warning', !connected || network.cloud === 'error' || !!network.rejected);
    },
    get readOnly() {
      return !lesson || (!lesson.teacher && (!connected || !studentCanDraw(lesson.mode)));
    },
    allows(old, s) {
      return !this.readOnly && (lesson.teacher || studentCanEdit(old, s));
    },
    stamp(r) {
      r.studentWork = !lesson?.teacher;
    }
  };
}
