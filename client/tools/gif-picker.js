import { showComposer, closeComposer } from '../ui/composer.js';
import { mobileLayout } from '../ui/touch-controls.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(text, className) {
  const node = element('button', className, text);
  node.type = 'button';
  return node;
}

function textFromMetadata(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.textContent.trim().replace(/\s+/g, ' ').slice(0, 200);
}

export function openGifPicker({ insert, upload }) {
  const previousFocus = document.activeElement;
  const panel = element('section', 'lesson-composer gif-picker');
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'GIF picker');
  const head = element('div', 'composer-head');
  const close = button('×', 'composer-close');
  close.setAttribute('aria-label', 'Close GIF picker');
  close.onclick = closeComposer;
  head.append(element('h3', '', 'GIFs'), close);
  const form = element('form', 'gif-search-form');
  const input = element('input');
  input.type = 'search';
  input.maxLength = 70;
  input.placeholder = 'Search GIFs';
  input.setAttribute('aria-label', 'Search GIFs');
  const submit = button('Search', 'primary');
  submit.type = 'submit';
  form.append(input, submit);
  const categories = element('div', 'gif-categories');
  const status = element('p', 'gif-status');
  status.setAttribute('role', 'status');
  const results = element('div', 'gif-results');
  const footer = element('div', 'gif-footer');
  const provider = element('a', '', 'Wikimedia Commons');
  provider.href = 'https://commons.wikimedia.org/';
  provider.target = '_blank';
  provider.rel = 'noopener noreferrer';
  const uploadButton = button('Upload GIF');
  uploadButton.onclick = () => {
    closeComposer();
    upload();
  };
  footer.append(provider, uploadButton);
  panel.append(head, form, categories, status, results, footer);
  document.body.append(panel);

  let active = true,
    adding = false,
    timer,
    searchRequest,
    downloadRequest;

  function queueSearch() {
    clearTimeout(timer);
    searchRequest?.abort();
    results.replaceChildren();
    const query = input.value.trim();
    if (query.length < 2) {
      status.textContent = 'Search or choose a category.';
      return;
    }
    status.textContent = 'Searching…';
    timer = setTimeout(() => search(query), 300);
  }

  async function search(query) {
    searchRequest?.abort();
    const request = new AbortController();
    searchRequest = request;
    status.textContent = 'Searching…';
    results.replaceChildren();
    try {
      const response = await fetch('/api/gifs?q=' + encodeURIComponent(query), { signal: request.signal });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (!active || request.signal.aborted) return;
      for (const entry of data.items) {
        const option = button('', 'gif-option');
        option.setAttribute('aria-label', 'Add GIF: ' + entry.title);
        option.title = entry.title;
        const image = element('img');
        image.src = entry.preview;
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.onerror = () => (image.hidden = true);
        option.append(image, element('span', '', entry.title));
        option.onclick = () => addGif(entry, option);
        results.append(option);
      }
      status.textContent = data.items.length
        ? 'Choose a GIF to add to the board.'
        : 'No GIFs found. Try a different search.';
    } catch (error) {
      if (active && !request.signal.aborted) {
        status.textContent = error.message || 'GIF search failed. Try again.';
      }
    }
  }

  async function addGif(entry, option) {
    if (adding) return;
    adding = true;
    clearTimeout(timer);
    searchRequest?.abort();
    const request = new AbortController();
    downloadRequest = request;
    status.textContent = 'Adding GIF…';
    input.disabled = submit.disabled = true;
    for (const node of [...categories.children, ...results.children]) node.disabled = true;
    try {
      const response = await fetch('/api/gifs?file=' + encodeURIComponent(entry.file), {
        signal: request.signal
      });
      if (!response.ok) throw Error('This GIF could not be downloaded. Try another one.');
      const file = await response.blob();
      const credit = {
        author: textFromMetadata(entry.artist),
        title: entry.title,
        license: entry.license,
        source: entry.source
      };
      const added = await insert(file, credit, request.signal);
      if (added && active) closeComposer();
      else if (active) status.textContent = 'This GIF could not be added. Try another one.';
    } catch (error) {
      if (active) status.textContent = error.message || 'Could not add the GIF.';
    } finally {
      adding = false;
      if (active) {
        input.disabled = submit.disabled = false;
        for (const node of [...categories.children, ...results.children]) node.disabled = false;
        option.focus({ preventScroll: true });
      }
    }
  }

  form.onsubmit = (event) => {
    event.preventDefault();
    clearTimeout(timer);
    if (!adding && input.value.trim().length >= 2) search(input.value.trim());
  };
  input.oninput = queueSearch;
  for (const [label, query] of [
    ['Cats', 'cat'],
    ['Celebrate', 'confetti'],
    ['Math', 'mathematics'],
    ['Space', 'solar system animation']
  ]) {
    const chip = button(label);
    chip.onclick = () => {
      input.value = query;
      clearTimeout(timer);
      search(query);
    };
    categories.append(chip);
  }
  status.textContent = 'Search or choose a category.';
  showComposer(panel, {
    dock: true,
    remove: true,
    focus: mobileLayout() ? close : input,
    onClose() {
      active = false;
      clearTimeout(timer);
      searchRequest?.abort();
      downloadRequest?.abort();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    }
  });
}
