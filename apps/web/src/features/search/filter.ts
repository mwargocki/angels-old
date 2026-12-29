// Reguły wyszukiwania (FR-2). Czyste funkcje, bez DOM.
import type { Angel } from '../../shared/contract';
import { normalize, splitList } from '../../shared/lib/text';

export { normalize, splitList };

export interface AngelFilter {
  material: string;
  color: string;
  kind: string;
  /** Dolna granica wysokości (włącznie) albo `null`, gdy brak. */
  min: number | null;
  /** Górna granica wysokości (włącznie) albo `null`, gdy brak. */
  max: number | null;
}

type Searchable = Pick<Angel, 'height' | 'color' | 'material' | 'kind'>;
type TextKey = 'color' | 'material' | 'kind';

/** Pusty tekst oznacza brak ograniczenia. Wszystko, co nie jest liczbą, też. */
export function parseBound(text: unknown): number | null {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export const emptyFilter = (): AngelFilter => ({
  material: '',
  color: '',
  kind: '',
  min: null,
  max: null,
});

export const isEmpty = (f: AngelFilter): boolean =>
  !splitList(f.material).length &&
  !splitList(f.color).length &&
  !splitList(f.kind).length &&
  f.min === null &&
  f.max === null;

/** "Od" większe niż "do" nigdy niczego nie dopasuje. */
export const isInverted = (f: AngelFilter): boolean =>
  f.min !== null && f.max !== null && f.min > f.max;

function hasAllTerms(value: string, search: string): boolean {
  const haystack = normalize(value);
  return splitList(search).every((term) => haystack.includes(normalize(term)));
}

export function matches(angel: Searchable, f: AngelFilter): boolean {
  if (isInverted(f)) return false;
  // "red, gold" w polu wyszukiwania znaczy "oba": każdy wymieniony fragment musi się znaleźć,
  // w dowolnej kolejności. To samo dla materiałów i rodzajów.
  if (
    !hasAllTerms(angel.material, f.material) ||
    !hasAllTerms(angel.color, f.color) ||
    !hasAllTerms(angel.kind, f.kind)
  ) {
    return false;
  }
  if (f.min !== null && angel.height < f.min) return false;
  if (f.max !== null && angel.height > f.max) return false;
  return true;
}

export function countText(shown: number, total: number, f: AngelFilter): string {
  const base = `Wyświetlono ${shown} z ${total}`;
  return isInverted(f) ? `${base} — „od” jest większe niż „do”` : base;
}

/** Każda wartość z galerii raz (bez względu na wielkość liter), posortowana alfabetycznie. */
export function uniqueValues(angels: readonly Pick<Angel, TextKey>[], key: TextKey): string[] {
  const seen = new Map<string, string>();
  for (const angel of angels) {
    for (const value of splitList(angel[key])) {
      const id = normalize(value);
      if (id && !seen.has(id)) seen.set(id, value);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
