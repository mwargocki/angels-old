import { api, hooks, messageFor } from './api.js';
import { startBackground } from './background.js';
import { createEditDialog, createLoginDialog } from './dialogs.js';
import { countText, uniqueValues } from './filter.js';
import { createAddForm, createFindPanel } from './forms.js';
import { createGallery } from './gallery.js';
import { removeAngel, state } from './state.js';
import { createPicker } from './picker.js';
import { createViewer } from './viewer.js';
import { $, h, initDropdowns, replaceChildren } from './util.js';

const DELETE_PROMPT = 'Delete this angel? All of its photos will be removed as well.';
const SESSION_ENDED = 'Your session has ended. Please log in again.';

let gallery;
let viewer;
let loginDialog;
let editDialog;
let findPanel;
const colorPickers = [];

// ---- page state shown next to the grid ----

function updateSuggestions() {
  const colors = uniqueValues(state.angels, 'color');
  for (const picker of colorPickers) picker.setOptions(colors);
  for (const [id, key] of [['#material-options', 'material']]) {
    const list = $(id);
    const values = uniqueValues(state.angels, key);
    if (list.children.length === values.length && [...list.children].every((option, i) => option.value === values[i])) continue;
    replaceChildren(list, values.map((value) => h('option', { value })));
  }
}

function refreshView() {
  const total = state.angels.length;
  const shown = gallery.applyFilter();
  $('#find-count').textContent = countText(shown, total, state.filter);
  updateSuggestions();

  const empty = $('#empty');
  const clearButton = $('#empty-clear');
  if (total === 0) {
    $('#empty-text').textContent = state.user ? 'The gallery is empty. Add the first angel above.' : 'The gallery is empty.';
    clearButton.hidden = true;
    empty.hidden = false;
  } else if (shown === 0) {
    $('#empty-text').textContent = 'No angel matches these filters.';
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
          h('span', { class: 'who' }, 'Signed in as ', h('strong', {}, state.user)),
          h('button', { type: 'button', class: 'btn btn-small', onclick: logOut }, 'Log out'),
        ]
      : h('button', { type: 'button', class: 'btn btn-small', onclick: () => loginDialog.open() }, 'Log in'),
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
  if (!window.confirm(DELETE_PROMPT)) return;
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
  const text = letters.textContent;
  replaceChildren(
    letters,
    [...text].map((char, index) => {
      const span = h('span', { class: 'ch' }, char === ' ' ? ' ' : char);
      span.style.setProperty('--i', index);
      return span;
    }),
  );
}

async function boot() {
  buildTitle();
  colorPickers.push(
    createPicker($('#add-color'), { labelId: 'add-color-label', empty: 'None', noun: 'color' }),
    createPicker($('#find-color'), { labelId: 'find-color-label', empty: 'Any', noun: 'color' }),
    createPicker($('#edit-color'), { labelId: 'edit-color-label', empty: 'None', noun: 'color' }),
  );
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
