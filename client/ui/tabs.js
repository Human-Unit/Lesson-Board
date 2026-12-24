export function tabDestination(key, index, count, vertical = false) {
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === (vertical ? 'ArrowDown' : 'ArrowRight')) return (index + 1) % count;
  if (key === (vertical ? 'ArrowUp' : 'ArrowLeft')) return (index + count - 1) % count;
  return index;
}
export function navigateTabs(event, nav) {
  const buttons = [...nav.children];
  const index = buttons.indexOf(event.target);
  if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const next = tabDestination(
    event.key,
    index,
    buttons.length,
    nav.getAttribute('aria-orientation') === 'vertical'
  );
  if (index === next) return;
  event.preventDefault();
  buttons[next].click();
  buttons[next].focus();
}
export function selectTab(button, selected) {
  button.setAttribute('aria-selected', String(selected));
  button.tabIndex = selected ? 0 : -1;
}
