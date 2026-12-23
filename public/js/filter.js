// Search rules (FR-2). Pure functions, no DOM.

export const normalize = (text) => String(text).trim().normalize('NFC').toLowerCase();

// '' means "no limit". Anything that is not a number is treated the same way.
export function parseBound(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export const emptyFilter = () => ({ material: '', color: '', min: null, max: null });

export const isEmpty = (f) => !normalize(f.material) && !normalize(f.color) && f.min === null && f.max === null;

// "from" above "to" can never match anything.
export const isInverted = (f) => f.min !== null && f.max !== null && f.min > f.max;

export function matches(angel, f) {
  if (isInverted(f)) return false;
  const material = normalize(f.material);
  const color = normalize(f.color);
  if (material && !normalize(angel.material).includes(material)) return false;
  if (color && !normalize(angel.color).includes(color)) return false;
  if (f.min !== null && angel.height < f.min) return false;
  if (f.max !== null && angel.height > f.max) return false;
  return true;
}

export function countText(shown, total, f) {
  const base = `Showing ${shown} of ${total}`;
  return isInverted(f) ? `${base} — “from” is higher than “to”` : base;
}

export function uniqueValues(angels, key) {
  const seen = new Map();
  for (const angel of angels) {
    const value = String(angel[key]).trim();
    const id = normalize(value);
    if (id && !seen.has(id)) seen.set(id, value);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
