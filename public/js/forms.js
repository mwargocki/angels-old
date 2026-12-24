import { ApiError, api, messageFor } from './api.js';
import { parseBound } from './filter.js';
import { mergeAngel, state } from './state.js';
import { $ } from './util.js';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'];

export function createAddForm({ onCreated }) {
  const form = $('#add-form');
  const files = $('#add-files');
  const height = $('#add-height');
  const color = $('#add-color');
  const material = $('#add-material');
  const kind = $('#add-kind');
  const message = $('#add-message');
  const submit = $('#add-submit');
  let busy = false;

  files.addEventListener('change', () => {
    message.textContent = files.files.length > state.limits.maxPhotos ? `Wybierz najwyżej ${state.limits.maxPhotos} zdjęć.` : '';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    message.textContent = '';
    const chosen = [...files.files];
    if (chosen.length > state.limits.maxPhotos) {
      message.textContent = `Wybierz najwyżej ${state.limits.maxPhotos} zdjęć.`;
      return;
    }
    if (!form.reportValidity()) return;

    busy = true;
    submit.disabled = true;
    try {
      // Check every file first, so a bad file never leaves a half-made angel behind.
      for (const file of chosen) {
        if (!IMAGE_TYPES.includes(file.type)) throw new ApiError(415, 'unsupported_type');
        if (file.size === 0 || file.size > state.limits.maxPhotoBytes) throw new ApiError(file.size ? 413 : 400, null);
      }
      const fields = { height: Number(height.value), color: color.value, material: material.value, kind: kind.value };
      if (chosen.length > 1) message.textContent = `Wysyłanie 1 / ${chosen.length}…`;
      let latest = await api.create(fields, chosen[0]);
      let failure = null;
      for (let i = 1; i < chosen.length; i += 1) {
        message.textContent = `Wysyłanie ${i + 1} / ${chosen.length}…`;
        try {
          latest = await api.addPhoto(latest.id, chosen[i]);
        } catch (err) {
          failure = { number: i + 1, err };
          break;
        }
      }
      const angel = mergeAngel(latest);
      form.reset();
      message.textContent = failure ? `Anioł został dodany, ale zdjęcie ${failure.number} nie powiodło się: ${messageFor(failure.err)}` : '';
      onCreated(angel);
    } catch (err) {
      message.textContent = messageFor(err);
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });
}

export function createFindPanel({ onChange }) {
  const material = $('#find-material');
  const color = $('#find-color');
  const kind = $('#find-kind');
  const min = $('#find-min');
  const max = $('#find-max');

  const read = () => {
    state.filter = {
      material: material.value,
      color: color.value,
      min: parseBound(min.value),
      max: parseBound(max.value),
      kind: kind.value,
    };
    onChange();
  };
  for (const input of [material, color, kind, min, max]) input.addEventListener('input', read);
  $('#find-form').addEventListener('submit', (event) => event.preventDefault());

  const clear = () => {
    for (const input of [material, color, kind, min, max]) input.value = '';
    // the lists follow the fields
    for (const input of [material, color, kind]) input.dispatchEvent(new Event('input'));
    read();
  };
  $('#find-clear').addEventListener('click', clear);
  return { clear };
}
