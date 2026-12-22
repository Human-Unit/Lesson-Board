// Keep presentation and focus management independent of board operations.
export function createBoardMenu() {
  const menu = document.createElement('div');
  menu.className = 'board-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  document.body.append(menu);
  let previous;
  function close(restore = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    menu.replaceChildren();
    if (restore && previous?.isConnected) previous.focus({ preventScroll: true });
    previous = null;
  }
  function show(x, y, title, groups) {
    close();
    previous = document.activeElement;
    menu.setAttribute('aria-label', title + ' actions');
    const label = document.createElement('div');
    label.className = 'menu-title';
    label.textContent = title;
    menu.append(label);
    for (const items of groups) {
      if (!items.length) continue;
      const group = document.createElement('div');
      group.setAttribute('role', 'group');
      for (const [name, run, key] of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('role', 'menuitem');
        button.tabIndex = -1;
        button.textContent = name;
        if (name === 'Delete') button.className = 'menu-delete';
        if (key) {
          const hint = document.createElement('kbd');
          hint.setAttribute('aria-hidden', 'true');
          hint.textContent = key;
          button.append(hint);
        }
        button.onclick = () => {
          close(true);
          run();
        };
        group.append(button);
      }
      menu.append(group);
    }
    menu.hidden = false;
    menu.scrollTop = 0;
    const w = menu.offsetWidth,
      h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + w + 8 <= innerWidth ? x : x - w)) + 'px';
    const bottom = matchMedia('(pointer:coarse)').matches ? 78 : 8;
    menu.style.top = Math.max(8, Math.min(y, innerHeight - h - bottom)) + 'px';
    menu.querySelector('button')?.focus({ preventScroll: true });
  }
  menu.addEventListener('contextmenu', (e) => e.preventDefault());
  menu.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      close(true);
      return;
    }
    const shortcut =
      e.ctrlKey || e.metaKey
        ? 'Ctrl+' + e.key.toUpperCase()
        : ['Backspace', 'Delete'].includes(e.key)
          ? 'Del'
          : null;
    if (shortcut && !e.altKey && !e.shiftKey) {
      const hint = [...menu.querySelectorAll('kbd')].find((el) => el.textContent === shortcut);
      if (hint) {
        e.preventDefault();
        hint.parentElement.click();
        return;
      }
    }
    const items = [...menu.querySelectorAll('button')],
      i = items.indexOf(document.activeElement);
    const index = {
      ArrowDown: (i + 1) % items.length,
      ArrowUp: (i + items.length - 1) % items.length,
      Home: 0,
      End: items.length - 1
    }[e.key];
    if (index !== undefined) {
      e.preventDefault();
      items[index].focus();
    }
  });
  const outside = (e) => {
    if (!menu.hidden && !menu.contains(e.target)) close();
  };
  window.addEventListener('pointerdown', outside, true);
  window.addEventListener('lesson-pan-start', () => close());
  window.addEventListener('focusin', outside, true);
  window.addEventListener('wheel', outside, { passive: true, capture: true });
  window.addEventListener('blur', () => close());
  window.addEventListener('resize', () => close());
  return { show, close };
}
