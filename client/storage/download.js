export function download(b, n) {
  let a = document.createElement('a'),
    u = URL.createObjectURL(b);
  a.href = u;
  a.download = n;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
export async function exportPNG(svg, toast) {
  try {
    let s = svg.cloneNode(true);
    for (const id of ['selection', 'cursors', 'live', 'canvas-effects']) s.querySelector('#' + id).remove();
    s.querySelector('#paper').setAttribute(
      'fill',
      document.body.classList.contains('dark') ? '#191a22' : '#fafafd'
    );
    s.querySelector('#gridline').setAttribute('stroke', '#e7e6ef');
    s.querySelectorAll('[stroke="var(--paper)"]').forEach((n) =>
      n.setAttribute('stroke', document.body.classList.contains('dark') ? '#191a22' : '#fafafd')
    );
    s.setAttribute('width', innerWidth);
    s.setAttribute('height', innerHeight);
    let u = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' })
      ),
      im = new Image();
    await new Promise((res, rej) => {
      im.onload = res;
      im.onerror = rej;
      im.src = u;
    });
    let c = document.createElement('canvas');
    c.width = innerWidth;
    c.height = innerHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    URL.revokeObjectURL(u);
    c.toBlob((b) => download(b, 'lesson-board.png'));
  } catch {
    toast('Export failed');
  }
}
