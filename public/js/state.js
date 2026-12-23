import { emptyFilter } from './filter.js';

// The single source of truth for the page.
export const state = {
  user: null,
  csrf: null,
  limits: { maxPhotos: 12, maxPhotoBytes: 5 * 1024 * 1024 },
  angels: [],
  filter: emptyFilter(),
};

export const findAngel = (id) => state.angels.find((angel) => angel.id === id);

// Server data replaces the angel but the photo the visitor is looking at is remembered.
export function mergeAngel(fresh) {
  const old = findAngel(fresh.id);
  const merged = { ...fresh, viewIndex: Math.min(old?.viewIndex ?? 0, fresh.images.length - 1) };
  if (old) state.angels[state.angels.indexOf(old)] = merged;
  else state.angels.push(merged);
  return merged;
}

export function removeAngel(id) {
  state.angels = state.angels.filter((angel) => angel.id !== id);
}
