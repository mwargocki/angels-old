import { api, hooks, messageFor } from './api.js';
import { startBackground } from './background.js';
import { createConfirmDialog, createEditDialog, createLoginDialog } from './dialogs.js';
import { countText, uniqueValues } from './filter.js';
import { createAddForm, createFindPanel } from './forms.js';
import { createGallery } from './gallery.js';
import { removeAngel, state } from './state.js';
import { createPicker } from './picker.js';
import { createViewer } from './viewer.js';
import { $, h, initDropdowns, localizeValidation, replaceChildren, showFileNames } from './util.js';

const DELETE_PROMPT = 'Usunąć tego anioła? Wszystkie jego zdjęcia również zostaną usunięte.';
const SESSION_ENDED = 'Twoja sesja wygasła. Zaloguj się ponownie.';

let gallery;
let viewer;
let loginDialog;
let confirmDialog;
let editDialog;
let findPanel;
const pickers = [];
const NOUNS = { color: 'kolor', material: 'materiał', kind: 'rodzaj' };

// ---- page state shown next to the grid ----

// The lists offer exactly what the angels in the gallery already use.
function updateSuggestions() {
  const options = {
    color: uniqueValues(state.angels, 'color'),
    material: uniqueValues(state.angels, 'material'),
    kind: uniqueValues(state.angels, 'kind'),
  };
  for (const { field, picker } of pickers) picker.setOptions(options[field]);
}

function refreshView() {
  const total = state.angels.length;
  const shown = gallery.applyFilter();
  $('#find-count').textContent = countText(shown, total, state.filter);
  updateSuggestions();

  const empty = $('#empty');
  const clearButton = $('#empty-clear');
  if (total === 0) {
    $('#empty-text').textContent = state.user ? 'Galeria jest pusta. Dodaj pierwszego anioła powyżej.' : 'Galeria jest pusta.';
    clearButton.hidden = true;
    empty.hidden = false;
  } else if (shown === 0) {
    $('#empty-text').textContent = 'Żaden anioł nie pasuje do tych filtrów.';
    clearButton.hidden = false;
    empty.hidden = false;
  } else {
    empty.hidden = true;
  }
}

let toastTimer = 0;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 6000);
}

// ---- sign-in state ----

async function logOut() {
  try {
    await api.logout();
  } catch {
    // the session is dropped locally in any case
  }
  state.user = null;
  state.csrf = null;
  renderAuth();
}

function renderAuth() {
  replaceChildren(
    $('#authbar'),
    state.user
      ? [
          h('span', { class: 'who' }, 'Zalogowano jako ', h('strong', {}, state.user)),
          h('button', { type: 'button', class: 'btn btn-small', onclick: logOut }, 'Wyloguj się'),
        ]
      : h('button', { type: 'button', class: 'btn btn-small', onclick: () => loginDialog.open() }, 'Zaloguj się'),
  );
  $('#add-panel').hidden = !state.user;
  $('#login-hint').hidden = !!state.user;
  gallery.refreshActions();
  refreshView();
}

// A change was refused because the session is gone: back to the guest view, ask to log in.
hooks.onSessionLost = () => {
  if (!state.user) return;
  state.user = null;
  state.csrf = null;
  editDialog?.close();
  renderAuth();
  loginDialog.open({ notice: SESSION_ENDED });
};

// ---- actions ----

async function deleteAngel(angel) {
  if (!(await confirmDialog.ask(DELETE_PROMPT, 'Usuń'))) return;
  try {
    await api.remove(angel.id);
    removeAngel(angel.id);
    gallery.remove(angel.id, { animate: true });
    refreshView();
  } catch (err) {
    toast(messageFor(err));
  }
}

function buildTitle() {
  const letters = $('#title-letters');
  const words = letters.textContent.split(' ');
  let index = 0;
  const nodes = [];
  words.forEach((word, i) => {
    if (i > 0) nodes.push(' ');
    nodes.push(
      h(
        'span',
        { class: 'word' },
        [...word].map((char) => {
          const span = h('span', { class: 'ch' }, char);
          span.style.setProperty('--i', index);
          index += 1;
          return span;
        }),
      ),
    );
    index += 1;
  });
  replaceChildren(letters, nodes);
}

async function boot() {
  buildTitle();
  localizeValidation();
  showFileNames($('#add-files'), $('#add-files-names'));
  confirmDialog = createConfirmDialog();
  for (const field of ['color', 'material', 'kind']) {
    for (const [prefix, empty] of [['add', 'Brak'], ['find', 'Dowolny'], ['edit', 'Brak']]) {
      const picker = createPicker($(`#${prefix}-${field}`), { labelId: `${prefix}-${field}-label`, empty, noun: NOUNS[field] });
      pickers.push({ field, picker });
    }
  }
  initDropdowns();
  startBackground();

  gallery = createGallery({
    root: $('#gallery'),
    onOpen: (angel) => viewer.open(angel),
    onEdit: (angel) => editDialog.open(angel),
    onDelete: deleteAngel,
  });
  viewer = createViewer(gallery);
  loginDialog = createLoginDialog({ onSuccess: renderAuth });
  editDialog = createEditDialog({
    onSaved: (angel) => {
      gallery.update(angel, { animate: true });
      refreshView();
    },
    onPhotosChanged: (angel) => gallery.update(angel),
  });
  createAddForm({
    onCreated: (angel) => {
      gallery.add(angel, { animate: true });
      refreshView();
    },
  });
  findPanel = createFindPanel({ onChange: refreshView });
  $('#empty-clear').addEventListener('click', () => findPanel.clear());

  try {
    const [session, angels] = await Promise.all([api.session(), api.list()]);
    state.user = session.user;
    state.csrf = session.csrfToken;
    state.limits = session.limits;
    state.angels = angels.map((angel) => ({ ...angel, viewIndex: 0 }));
  } catch (err) {
    toast(messageFor(err));
  }
  gallery.render(state.angels);
  renderAuth();
}

boot();
