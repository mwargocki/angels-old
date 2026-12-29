import type { AngelFilter } from './filter';
import { parseBound } from './filter';

/** Surowe teksty z pól panelu wyszukiwania. Z nich wyprowadzamy filtr (liczby od/do). */
export interface SearchInputs {
  min: string;
  max: string;
  color: string;
  material: string;
  kind: string;
}

export const emptySearchInputs = (): SearchInputs => ({
  min: '',
  max: '',
  color: '',
  material: '',
  kind: '',
});

export const toFilter = (inputs: SearchInputs): AngelFilter => ({
  material: inputs.material,
  color: inputs.color,
  kind: inputs.kind,
  min: parseBound(inputs.min),
  max: parseBound(inputs.max),
});
