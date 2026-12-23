// Search rules (FR-2). Pure functions, no DOM.

export const KINDS = [
  { id: 'hanging', label: 'Hanging' },
  { id: 'standing', label: 'Standing' },
  { id: 'magnet', label: 'Magnet' },
];

export const kindLabels = (ids) => KINDS.filter((kind) => ids?.includes(kind.id)).map((kind) => kind.label);

// "red, gold" -> ["red", "gold"]. Commas inside brackets belong to one value: "rgb(1, 2, 3), blue".
export function splitList(text) {
  const items = [];
  let depth = 0;
  let current = '';
  for (const char of String(text ?? '')) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      items.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  items.push(current);
  return items.map((item) => item.trim()).filter(Boolean);
}

export const normalize = (text) => String(text).trim().normalize('NFC').toLowerCase();

// '' means "no limit". Anything that is not a number is treated the same way.
export function parseBound(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export const emptyFilter = () => ({ material: '', color: '', min: null, max: null, kinds: [] });

export const isEmpty = (f) => !normalize(f.material) && !normalize(f.color) && f.min === null && f.max === null && !f.kinds?.length;

// "from" above "to" can never match anything.
export const isInverted = (f) => f.min !== null && f.max !== null && f.min > f.max;

function hasAllTerms(value, search) {
  const haystack = normalize(value);
  return splitList(search).every((term) => haystack.includes(normalize(term)));
}

export function matches(angel, f) {
  if (isInverted(f)) return false;
  // "red, gold" in a search box means both: every listed term has to be found, in any order.
  if (!hasAllTerms(angel.material, f.material) || !hasAllTerms(angel.color, f.color)) return false;
  // Several chosen kinds mean "any of them"; the other criteria still all have to hold.
  if (f.kinds?.length && !f.kinds.some((kind) => angel.kinds?.includes(kind))) return false;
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
    for (const value of splitList(angel[key])) {
      const id = normalize(value);
      if (id && !seen.has(id)) seen.set(id, value);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
