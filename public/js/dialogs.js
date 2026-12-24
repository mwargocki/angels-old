import { ApiError, api, imageUrl, messageFor } from './api.js';
import { mergeAngel, state } from './state.js';
import { $, h, replaceChildren } from './util.js';

export function createLoginDialog({ onSuccess }) {
  const dialog = $('#login-dialog');
  const form = $('#login-form');
  const message = $('#login-message');
  const user = $('#login-user');
  const pass = $('#login-pass');
  const submit = $('#login-submit');
  let busy = false;

  $('#login-cancel').addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!form.reportValidity()) return;
    busy = true;
    submit.disabled = true;
    message.textContent = '';
    try {
      const session = await api.login(user.value, pass.value);
      state.user = session.user;
      state.csrf = session.csrfToken;
      pass.value = '';
      dialog.close();
      onSuccess();
    } catch (err) {
      pass.value = '';
      pass.focus();
      message.textContent = messageFor(err);
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  return {
    open({ notice = '' } = {}) {
      message.textContent = notice;
      pass.value = '';
      if (!dialog.open) dialog.showModal();
      (user.value ? pass : user).focus();
    },
  };
}

export function createEditDialog({ onSaved, onPhotosChanged }) {
  const dialog = $('#edit-dialog');
  const form = $('#edit-form');
  const height = $('#edit-height');
  const color = $('#edit-color');
  const material = $('#edit-material');
  const kind = $('#edit-kind');
  const message = $('#edit-message');
  const status = $('#edit-status');
  const count = $('#edit-count');
  const thumbs = $('#edit-thumbs');
  const files = $('#edit-files');
  const save = $('#edit-save');
  let angel = null;
  let busy = false;

  const limit = () => state.limits.maxPhotos;

  function setBusy(value) {
    busy = value;
    save.disabled = value;
    renderPhotos();
  }

  function renderPhotos() {
    const total = angel.images.length;
    count.textContent = `${total} / ${limit()}`;
    replaceChildren(
      thumbs,
      angel.images.map((image, index) =>
        h(
          'li',
          { class: 'thumb' },
          h('img', { src: imageUrl(angel.id, image.id), alt: `Zdjęcie ${index + 1}` }),
          h('span', { class: 'thumb-num', 'aria-hidden': 'true' }, index + 1),
          total > 1
            ? h('button', { type: 'button', class: 'thumb-remove', 'aria-label': `Usuń zdjęcie ${index + 1}`, disabled: busy, onclick: () => removePhoto(image.id) }, '×')
            : null,
        ),
      ),
    );
    files.disabled = busy || total >= limit();
  }

  async function removePhoto(imageId) {
    if (busy) return;
    setBusy(true);
    status.textContent = '';
    try {
      angel = mergeAngel(await api.removePhoto(angel.id, imageId));
      onPhotosChanged(angel);
    } catch (err) {
      status.textContent = messageFor(err);
    } finally {
      setBusy(false);
    }
  }

  files.addEventListener('change', async () => {
    const chosen = [...files.files];
    files.value = '';
    if (!chosen.length || busy) return;
    const room = Math.max(0, limit() - angel.images.length);
    const accepted = chosen.slice(0, room);
    const skipped = chosen.length - accepted.length;
    const note = skipped ? `Pominięte zdjęcia: ${skipped}. Limit to ${limit()}.` : '';
    status.textContent = note;
    setBusy(true);
    try {
      for (const [index, file] of accepted.entries()) {
        status.textContent = `Wysyłanie ${index + 1} / ${accepted.length}…`;
        if (file.size > state.limits.maxPhotoBytes) throw new ApiError(413, null);
        angel = mergeAngel(await api.addPhoto(angel.id, file));
        onPhotosChanged(angel);
        renderPhotos();
      }
      status.textContent = note;
    } catch (err) {
      status.textContent = [messageFor(err), note].filter(Boolean).join(' ');
    } finally {
      setBusy(false);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || !form.reportValidity()) return;
    setBusy(true);
    message.textContent = '';
    try {
      const fields = { height: Number(height.value), color: color.value, material: material.value, kind: kind.value };
      const fresh = mergeAngel(await api.update(angel.id, fields));
      dialog.close();
      onSaved(fresh);
    } catch (err) {
      message.textContent = messageFor(err);
    } finally {
      setBusy(false);
    }
  });

  $('#edit-cancel').addEventListener('click', () => dialog.close());

  return {
    open(target) {
      angel = target;
      height.value = target.height;
      color.value = target.color;
      material.value = target.material;
      kind.value = target.kind;
      // the lists follow the fields
      for (const input of [color, material, kind]) input.dispatchEvent(new Event('input'));
      message.textContent = '';
      status.textContent = '';
      busy = false;
      save.disabled = false;
      renderPhotos();
      dialog.showModal();
      height.focus();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}

// Replaces window.confirm, whose buttons are worded by the browser. Cancel has the focus first.
export function createConfirmDialog() {
  const dialog = $('#confirm-dialog');
  const text = $('#confirm-text');
  const ok = $('#confirm-ok');
  const cancel = $('#confirm-cancel');
  let settle = null;

  const finish = (answer) => {
    const done = settle;
    settle = null;
    if (dialog.open) dialog.close();
    done?.(answer);
  };
  ok.addEventListener('click', () => finish(true));
  cancel.addEventListener('click', () => finish(false));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish(false);
  });

  return {
    ask(message, confirmLabel) {
      text.textContent = message;
      ok.textContent = confirmLabel;
      return new Promise((resolve) => {
        settle = resolve;
        dialog.showModal();
        cancel.focus();
      });
    },
  };
}
