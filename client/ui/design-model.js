// Contextual controls map; never expose options the engine cannot apply.
export function toolContext(tool) {
  if (['pen', 'line', 'arrow', 'shapes', 'highlighter'].includes(tool))
    return { visible: true, ink: true, width: true };
  if (tool === 'eraser') return { visible: true, ink: false, width: true };
  if (['text', 'latex'].includes(tool)) return { visible: true, ink: true, width: false };
  return { visible: false, ink: false, width: false };
}
export function appearanceDefaults(value) {
  const base = {
    accent: '#47596e',
    tint: 6,
    pattern: 'grid',
    chrome: 'light',
    canvas: 'light',
    performance: false,
    allowBring: true
  };
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...base, ...value } : base;
}
export function initPrecisionPreferences() {
  try {
    const k = 'lesson-appearance-v10';
    const old = localStorage.getItem(k);
    if (!old) localStorage.setItem(k, JSON.stringify(appearanceDefaults(null)));
    const opacity = 'lesson-glass-opacity-v12';
    if (localStorage.getItem(opacity) === null) localStorage.setItem(opacity, '84');
  } catch {}
}
