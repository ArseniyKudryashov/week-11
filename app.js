function loadFavorites() {
  try {
    const raw = localStorage.getItem('favorites');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id) => typeof id === 'number' && Number.isFinite(id));
  } catch {
    return [];
  }
}

function saveFavorites(favorites) {
  try {
    localStorage.setItem('favorites', JSON.stringify(favorites));
  } catch {
    // ignore (private mode etc.)
  }
}

function loadNotes() {
  try {
    const raw = localStorage.getItem('notes');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean = {};
    for (const key of Object.keys(parsed)) {
      const id = Number(key);
      if (Number.isFinite(id) && typeof parsed[key] === 'string' && parsed[key].trim() !== '') {
        clean[String(id)] = parsed[key];
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveNotes(notes) {
  try {
    localStorage.setItem('notes', JSON.stringify(notes));
  } catch {
    // ignore (private mode etc.)
  }
}

function toggleFavorite(id) {
  const i = state.favorites.indexOf(id);
  if (i === -1) {
    state.favorites.push(id);
  } else {
    state.favorites.splice(i, 1);
  }
  saveFavorites(state.favorites);
  render();
}

const state = {
  characters: [],
  info: null,
  loading: true,
  error: null,
  selectedId: null,
  query: '',
  page: 1,
  cache: {},
  favorites: loadFavorites(),
  onlyFavorites: false,
  notes: loadNotes(),
  noteError: null,
  noteDraft: ''
};

const app = document.getElementById('app');

let abortCtrl = null;
let requestId = 0;

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        },
        { once: true }
      );
    }
  });
}

async function fetchWithRetry(url, signal, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetch(url, { signal });
    } catch (err) {
      lastErr = err;
      if (err && err.name === 'AbortError') throw err;
      if (attempt < retries) {
        await wait(400 * (attempt + 1), signal);
      }
    }
  }
  throw lastErr;
}

async function loadCharacters() {
  const myRequest = ++requestId;
  if (abortCtrl) {
    abortCtrl.abort();
  }
  abortCtrl = new AbortController();

  state.loading = true;
  state.error = null;
  render();

  const cacheKey = `${state.query}|${state.page}`;
  if (state.cache[cacheKey]) {
    if (myRequest !== requestId) return;
    state.characters = state.cache[cacheKey].results;
    state.info = state.cache[cacheKey].info;
    state.error = null;
    state.loading = false;
    render();
    return;
  }

  const params = new URLSearchParams();
  params.set('page', String(state.page));
  if (state.query) {
    params.set('name', state.query);
  }
  const url = `https://rickandmortyapi.com/api/character?${params.toString()}`;

  try {
    const response = await fetchWithRetry(url, abortCtrl.signal, 2);

    if (myRequest !== requestId) return;

    if (response.status === 404) {
      state.characters = [];
      state.info = null;
      state.error = null;
    } else if (!response.ok) {
      throw new Error(`Помилка ${response.status}: ${response.statusText}`);
    } else {
      const data = await response.json();
      if (myRequest !== requestId) return;
      state.characters = data.results;
      state.info = data.info;
      state.error = null;
      state.cache[cacheKey] = { results: data.results, info: data.info };
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    if (myRequest !== requestId) return;
    state.characters = [];
    state.info = null;
    state.error = err && err.message ? err.message : 'Сталася помилка';
  } finally {
    if (myRequest !== requestId) return;
    state.loading = false;
    render();
  }
}

function render() {
  app.replaceChildren();

  const form = document.createElement('form');
  form.id = 'search-form';

  const input = document.createElement('input');
  input.id = 'search';
  input.type = 'search';
  input.name = 'name';
  input.placeholder = 'Пошук за ім’ям…';
  input.value = state.query;

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.textContent = 'Пошук';

  form.append(input, submitBtn);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    state.query = input.value.trim();
    state.page = 1;
    state.selectedId = null;
    state.noteError = null;
    window.scrollTo({ top: 0 });
    loadCharacters();
  });

  app.append(form);

  const favLabel = document.createElement('label');
  favLabel.className = 'favorites-filter';
  const onlyFav = document.createElement('input');
  onlyFav.type = 'checkbox';
  onlyFav.id = 'only-favorites';
  onlyFav.checked = state.onlyFavorites;
  onlyFav.addEventListener('change', () => {
    state.onlyFavorites = onlyFav.checked;
    render();
  });
  favLabel.append(onlyFav, document.createTextNode(' Лише обрані'));
  app.append(favLabel);

  const noteForm = document.createElement('form');
  noteForm.id = 'note-form';

  const noteInput = document.createElement('input');
  noteInput.type = 'text';
  noteInput.name = 'note';
  noteInput.placeholder = 'Нотатка для обраної картки…';
  noteInput.setAttribute('aria-label', 'Нотатка');
  noteInput.value = state.noteDraft;

  noteInput.addEventListener('input', () => {
    state.noteDraft = noteInput.value;
  });

  const noteBtn = document.createElement('button');
  noteBtn.type = 'submit';
  noteBtn.textContent = 'Зберегти нотатку';

  noteForm.append(noteInput, noteBtn);

  noteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.noteDraft = noteInput.value;
    const text = state.noteDraft.trim();
    if (!state.selectedId) {
      state.noteError = 'Оберіть картку';
      render();
      return;
    }
    if (!text) {
      state.noteError = 'Введіть нотатку';
      render();
      return;
    }
    state.notes[String(state.selectedId)] = text;
    saveNotes(state.notes);
    state.noteError = null;
    state.noteDraft = '';
    render();
  });

  app.append(noteForm);

  if (state.noteError) {
    const p = document.createElement('p');
    p.className = 'error';
    p.textContent = state.noteError;
    app.append(p);
  }

  if (state.loading) {
    const p = document.createElement('p');
    p.className = 'loading';
    p.textContent = 'Завантаження…';
    app.append(p);
    return;
  }

  if (state.error) {
    const p = document.createElement('p');
    p.className = 'error';
    p.textContent = state.error;
    app.append(p);
    return;
  }

  if (state.characters.length === 0) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'Нічого не знайдено';
    app.append(p);
    return;
  }

  const list = document.createElement('ul');
  list.className = 'list';

  const visible = state.onlyFavorites
    ? state.characters.filter((c) => state.favorites.includes(c.id))
    : state.characters;

  if (visible.length === 0) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'Нічого не знайдено';
    app.append(p);
  } else {
    for (let index = 0; index < visible.length; index += 1) {
      const c = visible[index];
    const li = document.createElement('li');
    li.className = 'card';
    if (c.id === state.selectedId) {
      li.classList.add('selected');
    }
    li.dataset.id = String(c.id);

    const img = document.createElement('img');
    img.src = c.image;
    img.alt = c.name;
    img.width = 300;
    img.height = 300;
    img.loading = index < 4 ? 'eager' : 'lazy';
    if (index < 4) {
      img.fetchPriority = 'high';
    }
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.dataset.attempt = '0';
    img.addEventListener('error', () => {
      const attempt = Number(img.dataset.attempt || '0');
      if (attempt < 2) {
        img.dataset.attempt = String(attempt + 1);
        // cache-bust з часом, щоб обійти залиплий failed-кеш браузера
        const sep = c.image.includes('?') ? '&' : '?';
        img.src = `${c.image}${sep}r=${Date.now()}-${attempt}`;
      } else if (!img.dataset.placeholder) {
        img.dataset.placeholder = '1';
        img.src =
          'data:image/svg+xml;charset=UTF-8,' +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="100%" height="100%" fill="#eee"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="20" fill="#888">Немає зображення</text></svg>`
          );
      }
    });

    const title = document.createElement('h2');
    title.className = 'name';
    title.textContent = c.name;

    const meta = document.createElement('p');
    meta.textContent = `${c.status} — ${c.species}`;

    const isFav = state.favorites.includes(c.id);
    if (isFav) {
      li.classList.add('favorite');
    }

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'fav';
    favBtn.textContent = isFav ? '★' : '☆';
    favBtn.setAttribute('aria-pressed', String(isFav));
    favBtn.setAttribute('aria-label', isFav ? 'Прибрати з обраних' : 'Додати в обрані');
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(c.id);
    });

    li.append(img, title, meta, favBtn);

    const noteText = state.notes[String(c.id)];
    if (noteText) {
      const noteP = document.createElement('p');
      noteP.className = 'note';
      noteP.textContent = noteText;
      li.append(noteP);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'note-delete';
      delBtn.textContent = 'Прибрати нотатку';
      delBtn.setAttribute('aria-label', 'Прибрати нотатку');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        delete state.notes[String(c.id)];
        saveNotes(state.notes);
        render();
      });
      li.append(delBtn);
    }

    li.addEventListener('click', () => {
      state.selectedId = c.id;
      state.noteError = null;
      render();
    });

    list.append(li);
    }

    app.append(list);
  }

  const nav = document.createElement('div');
  nav.className = 'pagination';

  const prev = document.createElement('button');
  prev.type = 'button';
  prev.id = 'prev';
  prev.textContent = 'Назад';
  prev.disabled = state.loading || !state.info || !state.info.prev;
  prev.addEventListener('click', () => {
    if (state.loading) return;
    if (!state.info || !state.info.prev) return;
    try {
      const nextPage = new URL(state.info.prev).searchParams.get('page');
      state.page = nextPage ? Number(nextPage) : state.page - 1;
    } catch {
      state.page -= 1;
    }
    state.selectedId = null;
    state.noteError = null;
    window.scrollTo({ top: 0 });
    loadCharacters();
  });

  const next = document.createElement('button');
  next.type = 'button';
  next.id = 'next';
  next.textContent = 'Вперед';
  next.disabled = state.loading || !state.info || !state.info.next;
  next.addEventListener('click', () => {
    if (state.loading) return;
    if (!state.info || !state.info.next) return;
    try {
      const nextPage = new URL(state.info.next).searchParams.get('page');
      state.page = nextPage ? Number(nextPage) : state.page + 1;
    } catch {
      state.page += 1;
    }
    state.selectedId = null;
    state.noteError = null;
    window.scrollTo({ top: 0 });
    loadCharacters();
  });

  const pageInfo = document.createElement('span');
  pageInfo.id = 'page-info';
  const total = state.info && state.info.pages ? state.info.pages : '…';
  pageInfo.textContent = `Сторінка ${state.page} з ${total}`;

  nav.append(prev, pageInfo, next);
  app.append(nav);
}

loadCharacters();
