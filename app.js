const state = {
  characters: [],
  loading: true,
  error: null
};

const app = document.getElementById('app');

async function loadCharacters() {
  state.loading = true;
  state.error = null;
  render();

  const url = 'https://rickandmortyapi.com/api/character';

  try {
    const response = await fetch(url);

    if (!response.ok) {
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

  const list = document.createElement('ul');
  list.className = 'list';

  for (const c of state.characters) {
    const li = document.createElement('li');

    const img = document.createElement('img');
    img.src = c.image;
    img.alt = c.name;
    img.loading = 'lazy';

    const title = document.createElement('h2');
    title.textContent = c.name;

    li.append(img, title);
    list.append(li);
  }

  app.append(list);
}

loadCharacters();
