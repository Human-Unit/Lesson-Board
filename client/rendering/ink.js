// Ink is stored in board coordinates and original colors. Each participant
// chooses how neutral ink is displayed against their own paper.
export function inkForPaper(color, dark) {
  if (!dark || !/^#[\da-f]{6}$/i.test(color)) return color;
  const rgb = color
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  const hi = Math.max(...rgb),
    lo = Math.min(...rgb);
  return color.toLowerCase() === '#303047' || (hi <= 64 && hi - lo <= 12) ? '#ffffff' : color;
}
export const displayInk = (color) => inkForPaper(color, document.body.classList.contains('dark'));

const adapted = new WeakMap();
export function sourceInk(input) {
  return input.value === '#ffffff' && adapted.has(input) ? adapted.get(input) : input.value;
}
export function setInk(input, color) {
  const visible = displayInk(color);
  if (visible !== color) adapted.set(input, color);
  else adapted.delete(input);
  input.value = visible;
}
