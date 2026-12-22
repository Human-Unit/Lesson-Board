const fixed = 'lesson-board-single-realm-2026';
const url = new URL(location.href);
if (!url.searchParams.has('board')) {
  url.search = '';
  url.hash = '';
  url.searchParams.set('room', fixed);
  history.replaceState(null, '', url);
}
const panel = document.getElementById('panel'),
  status = document.getElementById('status');
const ping = document.createElement('span');
ping.className = 'muted network-latency';
ping.style.cssText =
  'font-size:11px;white-space:nowrap;padding:0 4px;color:#b5b4c2;font-variant-numeric:tabular-nums';
ping.textContent = '— ms';
ping.title = 'WebSocket round-trip latency (not drawing latency)';
status.after(ping);
window.addEventListener('lesson-network', (e) => {
  const d = e.detail;
  ping.textContent = d.connected ? (d.rtt == null ? '… ms' : Math.round(d.rtt) + ' ms') : '';
  ping.style.color = !d.connected
    ? '#ffac99'
    : d.rtt == null
      ? '#b5b4c2'
      : d.rtt < 100
        ? '#82e1ad'
        : d.rtt < 220
          ? '#f0d285'
          : '#ffac99';
  ping.title = 'WebSocket RTT · ' + (d.region ? d.region + ' · ' : '') + d.pending + ' pending changes';
});
const clean = () => {
  for (const b of panel.querySelectorAll('button')) if (b.textContent.trim() === 'New board') b.remove();
  for (const p of panel.querySelectorAll('p')) {
    let t = p.textContent,
      n = t.replace(/(\d+) signaling methods · (\d+) peer links\./, 'WebSocket connection: $2.');
    if (n !== t) p.textContent = n;
  }
};
new MutationObserver(clean).observe(panel, { childList: true, subtree: true });
try {
  await import('../core/board.js');
  if (!url.searchParams.has('board')) history.replaceState(null, '', location.pathname);
} catch (e) {
  status.textContent = 'Board could not load';
  console.error(e);
}
