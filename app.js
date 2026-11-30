const state = {
  characters: [],
  loading: true,
  error: null,
  selectedId: null,
  query: '',
  page: 1
};

const app = document.getElementById('app');

async function loadCharacters() {
  state.loading = true;
  state.error = null;
  render();

  const params = new URLSearchParams();
  params.set('page', String(state.page));
  if (state.query) {
    params.set('name', state.query);
  }
  const url = `https://rickandmortyapi.com/api/character?${params.toString()}`;

  try {
    const response = await fetch(url);

    if (response.status === 404) {
      state.characters = [];
      state.error = null;
    } else if (!response.ok) {
      throw new Error(`Помилка ${response.status}: ${response.statusText}`);
    } else {
      const data = await response.json();
      state.characters = data.results;
      state.error = null;
    }
  } catch (err) {
    state.characters = [];
    state.error = err && err.message ? err.message : 'Сталася помилка';
  } finally {
    state.loading = false;
    render();
  }
}

function render() {
  app.innerHTML = '';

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
    loadCharacters();
  });

  app.append(form);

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

  for (const c of state.characters) {
    const li = document.createElement('li');
    li.className = 'card';
    if (c.id === state.selectedId) {
      li.classList.add('selected');
    }
    li.dataset.id = String(c.id);

    const img = document.createElement('img');
    img.src = c.image;
    img.alt = c.name;
    img.loading = 'lazy';

    const title = document.createElement('h2');
    title.className = 'name';
    title.textContent = c.name;

    const meta = document.createElement('p');
    meta.textContent = `${c.status} — ${c.species}`;

    li.append(img, title, meta);

    li.addEventListener('click', () => {
      state.selectedId = c.id;
      render();
    });

    list.append(li);
  }

  app.append(list);
}

loadCharacters();
