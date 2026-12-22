import assert from 'node:assert/strict';
import { resolveShortcut, isTextContext } from '../../client/ui/keyboard.js';
const cases = [
  [{ code: 'KeyZ', key: 'z', ctrlKey: true }, false, 'undo'],
  [{ code: 'KeyZ', key: 'я', ctrlKey: true }, false, 'undo'],
  [{ code: 'KeyZ', key: 'Z', ctrlKey: true, shiftKey: true }, false, 'redo'],
  [{ code: 'KeyY', key: 'y', ctrlKey: true }, false, 'redo'],
  [{ code: 'KeyZ', key: 'z', metaKey: true }, false, 'undo'],
  [{ code: 'KeyZ', key: 'z', ctrlKey: true }, true, null],
  [{ code: 'KeyP', key: 'з' }, false, 'tool:pen'],
  [{ code: 'KeyV', key: 'м' }, false, 'tool:pan'],
  [{ code: 'KeyQ', key: 'й' }, false, 'tool:select'],
  [{ code: 'KeyE', key: 'у' }, false, 'tool:eraser'],
  [{ code: 'KeyT', key: 'е' }, false, 'tool:text'],
  [{ code: 'KeyM', key: 'ь' }, false, 'tool:latex'],
  [{ code: 'KeyS', key: 'ы' }, false, 'tool:shapes'],
  [{ code: 'KeyL', key: 'д' }, false, 'tool:line'],
  [{ code: 'KeyA', key: 'ф' }, false, 'tool:arrow'],
  [{ code: 'KeyI', key: 'ш' }, false, 'tool:image'],
  [{ code: 'KeyN', key: 'т' }, false, 'tool:sticky'],
  [{ code: 'KeyH', key: 'р' }, false, 'tool:pan'],
  [{ code: 'KeyB', key: 'и' }, false, 'bring'],
  [{ code: 'Space', key: ' ' }, false, 'space'],
  [{ code: 'Delete', key: 'Delete' }, false, 'delete'],
  [{ code: 'Backspace', key: 'Backspace' }, false, 'delete'],
  [{ code: 'Escape', key: 'Escape' }, false, 'escape'],
  [{ code: 'KeyV', key: 'v', ctrlKey: true }, false, null],
  [{ code: 'KeyP', key: 'p', repeat: true }, false, null],
  [{ code: 'KeyE', key: 'e', altKey: true }, false, null],
  [{ code: 'KeyP', key: 'p', isComposing: true }, false, null],
  [{ code: 'KeyP', key: 'p' }, true, null]
];
for (const [event, editing, expected] of cases) assert.equal(resolveShortcut(event, editing), expected);
for (const [el, expected] of [
  [{ tagName: 'INPUT', type: 'range' }, false],
  [{ tagName: 'INPUT', type: 'color' }, false],
  [{ tagName: 'INPUT', type: 'text' }, true],
  [{ tagName: 'INPUT', type: 'number' }, true],
  [{ tagName: 'TEXTAREA' }, true],
  [{ tagName: 'SELECT' }, true],
  [{ tagName: 'BUTTON' }, false],
  [{ tagName: 'DIV', isContentEditable: true }, true]
])
  assert.equal(isTextContext(el), expected);
console.log('36 keyboard and focus assertions passed');
