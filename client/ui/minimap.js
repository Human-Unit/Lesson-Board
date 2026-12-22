import { node } from '../rendering/svg-renderer.js';
export function createMinimap({ shapes, viewport, center, onToggle }) {
  let mini = null,
    miniFrame = 0;
  function toggleMinimap() {
    if (!mini) {
      mini = node('svg', {
        id: 'lesson-minimap',
        viewBox: '0 0 180 110',
        'aria-label': 'Canvas minimap',
        role: 'img'
      });
      document.body.append(mini);
      mini.addEventListener('pointerdown', (e) => {
        const r = mini.getBoundingClientRect(),
          m = mini._world;
        if (!m) return;

        let x = m.x + ((e.clientX - r.left) / r.width) * m.w,
          y = m.y + ((e.clientY - r.top) / r.height) * m.h;
        center(x, y);
      });
    } else mini.hidden = !mini.hidden;
    mini.toggleAttribute('hidden', !!mini.hidden);
    let close = document.getElementById('minimapClose');
    if (!close) {
      close = document.createElement('button');
      close.id = 'minimapClose';
      close.textContent = '×';
      close.setAttribute('aria-label', 'Hide minimap');
      close.onclick = toggleMinimap;
      document.body.append(close);
    }
    close.hidden = mini.hidden;
    scheduleMini();
    onToggle();
  }
  function scheduleMini() {
    if (!mini || mini.hidden || miniFrame) return;
    miniFrame = requestAnimationFrame(() => {
      miniFrame = 0;
      if (!mini || mini.hidden) return;
      const { ox, oy, scale } = viewport();
      let v = { x: -ox / scale, y: -oy / scale, w: innerWidth / scale, h: innerHeight / scale },
        all = shapes().slice(0, 1800),
        x = Math.min(v.x, ...all.map((s) => s.x)),
        y = Math.min(v.y, ...all.map((s) => s.y)),
        right = Math.max(v.x + v.w, ...all.map((s) => s.x + s.w)),
        bottom = Math.max(v.y + v.h, ...all.map((s) => s.y + s.h)),
        w = Math.max(1, right - x),
        h = Math.max(1, bottom - y);
      const ratio = 180 / 110;
      if (w / h > ratio) {
        const nh = w / ratio;
        y -= (nh - h) / 2;
        h = nh;
      } else {
        const nw = h * ratio;
        x -= (nw - w) / 2;
        w = nw;
      }
      mini._world = { x, y, w, h };
      mini.replaceChildren(
        ...all.map((s) =>
          node('rect', {
            x: ((s.x - x) / w) * 180,
            y: ((s.y - y) / h) * 110,
            width: Math.max(1, (s.w / w) * 180),
            height: Math.max(1, (s.h / h) * 110),
            fill: s.color || '#5278bd',
            opacity: 0.35
          })
        ),
        node('rect', {
          x: ((v.x - x) / w) * 180,
          y: ((v.y - y) / h) * 110,
          width: (v.w / w) * 180,
          height: (v.h / h) * 110,
          stroke: '#5278bd',
          'stroke-width': 1.5,
          fill: 'none'
        })
      );
    });
  }

  return {
    toggle: toggleMinimap,
    schedule: scheduleMini,
    get visible() {
      return !!mini && !mini.hidden;
    }
  };
}
