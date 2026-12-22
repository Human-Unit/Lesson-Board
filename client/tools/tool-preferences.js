const key = 'lesson-tool-groups-v20';
export function toolPreferences(toolsById) {
  let recent = {};
  try {
    recent = JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {}
  if (typeof recent !== 'object' || Array.isArray(recent)) recent = {};
  const preference = 'lesson-quick-tools';
  let favorites = [],
    history = [];
  try {
    const v = JSON.parse(localStorage.getItem(preference));
    if (Array.isArray(v?.favorites)) favorites = v.favorites;
    if (Array.isArray(v?.history)) history = v.history;
  } catch {}
  function saveQuick() {
    try {
      localStorage.setItem(preference, JSON.stringify({ favorites, history }));
    } catch {}
  }

  favorites = [...new Set(favorites)].filter((id) => toolsById.has(id));
  return {
    recent,
    get favorites() {
      return favorites;
    },
    get history() {
      return history;
    },
    remember(group, id) {
      recent[group] = id;
      try {
        localStorage.setItem(key, JSON.stringify(recent));
      } catch {}
    },
    visit(id) {
      history = [id, ...history.filter((item) => item !== id)].slice(0, 4);
      saveQuick();
    },
    toggle(id) {
      favorites = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
      saveQuick();
    },
    move(from, to) {
      favorites.splice(to, 0, ...favorites.splice(from, 1));
      saveQuick();
    }
  };
}
