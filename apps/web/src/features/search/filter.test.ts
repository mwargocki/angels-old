import { describe, expect, it } from 'vitest';
import type { AngelFilter } from './filter';
import {
  countText,
  emptyFilter,
  isEmpty,
  isInverted,
  matches,
  parseBound,
  splitList,
  uniqueValues,
} from './filter';

interface Item {
  height: number;
  color: string;
  material: string;
  kind: string;
}
const item = (partial: Partial<Item>): Item => ({
  height: 1,
  color: 'x',
  material: 'y',
  kind: '',
  ...partial,
});
const filterOf = (f: Partial<AngelFilter>): AngelFilter => ({ ...emptyFilter(), ...f });

const sample = [
  item({ height: 180, color: 'gold', material: 'bronze' }),
  item({ height: 165, color: 'blue', material: 'porcelain' }),
  item({ height: 170, color: 'green', material: 'wood' }),
  item({ height: 175, color: 'red', material: 'glass' }),
  item({ height: 200, color: 'silver', material: 'marble' }),
  item({ height: 60, color: 'pink', material: 'plaster' }),
];
const run = (f: Partial<AngelFilter>) => sample.filter((a) => matches(a, filterOf(f)));

describe('wyszukiwanie', () => {
  it('dopasowuje fragment, bez względu na wielkość liter', () => {
    expect(run({ material: 'wood' })).toHaveLength(1);
    expect(run({ color: 'BLUE' })).toHaveLength(1);
    const wooden = [
      item({ material: 'Wooden' }),
      item({ material: 'WOOD' }),
      item({ material: 'oak wood' }),
    ];
    expect(wooden.filter((a) => matches(a, filterOf({ material: 'wood' })))).toHaveLength(3);
  });

  it('obsługuje polskie litery w obu wielkościach', () => {
    const polish = item({ color: 'Żółty', material: 'ŁÓDŹ' });
    expect(matches(polish, filterOf({ color: 'żółty' }))).toBe(true);
    expect(matches(polish, filterOf({ color: 'ŻÓŁ' }))).toBe(true);
    expect(matches(polish, filterOf({ material: 'łódź' }))).toBe(true);
  });

  it('używa przedziału wysokości włącznie i dopuszcza przedziały jednostronne', () => {
    expect(run({ min: 170, max: 180 })).toHaveLength(3);
    expect(run({ min: 180, max: 180 })).toHaveLength(1);
    expect(run({ min: 190 })).toHaveLength(1);
    expect(run({ max: 60 })).toHaveLength(1);
    expect(run({})).toHaveLength(6);
  });

  it('łączy kryteria przez "i"', () => {
    expect(run({ material: 'wood', color: 'green' })).toHaveLength(1);
    expect(run({ material: 'wood', color: 'blue' })).toHaveLength(0);
    expect(run({ material: 'o', min: 170, max: 200 })).toHaveLength(2);
  });

  it('nic nie pokazuje i mówi o tym, gdy "od" jest większe niż "do"', () => {
    const f = filterOf({ min: 180, max: 170 });
    expect(isInverted(f)).toBe(true);
    expect(run(f)).toHaveLength(0);
    expect(countText(0, 6, f)).toMatch(/^Wyświetlono 0 z 6 — /);
    expect(countText(3, 6, emptyFilter())).toBe('Wyświetlono 3 z 6');
  });

  it('parsuje granice', () => {
    expect(parseBound('')).toBeNull();
    expect(parseBound('  ')).toBeNull();
    expect(parseBound('170')).toBe(170);
    expect(parseBound('abc')).toBeNull();
  });

  it('podpowiada każdą wartość z galerii raz', () => {
    const values = uniqueValues([...sample, item({ color: 'GOLD', material: 'Wood' })], 'color');
    expect(values).toEqual(['blue', 'gold', 'green', 'pink', 'red', 'silver']);
  });
});

describe('listy kolorów i materiałów', () => {
  it('dzieli po przecinkach, przycina i pomija puste', () => {
    expect(splitList('red, gold')).toEqual(['red', 'gold']);
    expect(splitList(' red ,, gold , ')).toEqual(['red', 'gold']);
    expect(splitList('blue')).toEqual(['blue']);
    expect(splitList('')).toEqual([]);
    expect(splitList(undefined)).toEqual([]);
  });

  it('nie dzieli wewnątrz nawiasów', () => {
    expect(splitList('rgb(1, 2, 3), blue')).toEqual(['rgb(1, 2, 3)', 'blue']);
    expect(splitList('hsl(0 100% 50% / 50%),red')).toEqual(['hsl(0 100% 50% / 50%)', 'red']);
    // niezamknięty nawias nie gubi tekstu
    expect(splitList('rgb(1, 2')).toEqual(['rgb(1, 2']);
  });

  it('wyszukiwanie kilku kolorów wymaga wszystkich, w dowolnej kolejności', () => {
    const angels = [
      item({ height: 1, color: 'red, gold', material: 'wood' }),
      item({ height: 2, color: 'gold, red, blue', material: 'wood, glass' }),
      item({ height: 3, color: 'red', material: 'glass' }),
      item({ height: 4, color: 'dark red, gold', material: 'wood' }),
    ];
    const found = (f: Partial<AngelFilter>) =>
      angels.filter((a) => matches(a, filterOf(f))).map((a) => a.height);
    expect(found({ color: 'red, gold' })).toEqual([1, 2, 4]);
    expect(found({ color: 'gold,red' })).toEqual([1, 2, 4]);
    expect(found({ color: 'red, gold, blue' })).toEqual([2]);
    expect(found({ color: 'red, green' })).toEqual([]);
    expect(found({ color: 'RED , Gold' })).toEqual([1, 2, 4]);
    expect(found({ color: 'red,' })).toEqual([1, 2, 3, 4]);
    expect(found({ color: ',' })).toEqual([1, 2, 3, 4]);
    expect(found({ material: 'wood, glass' })).toEqual([2]);
    expect(found({ color: 'red, gold', material: 'wood' })).toEqual([1, 2, 4]);
  });

  it('wyszukiwanie znajduje dowolny kolor z listy, a podpowiedzi oferują każdy raz', () => {
    const angels = [
      item({ height: 1, color: 'red, gold', material: 'wood' }),
      item({ height: 2, color: 'Gold', material: 'glass, wood' }),
    ];
    expect(angels.filter((a) => matches(a, filterOf({ color: 'gold' })))).toHaveLength(2);
    expect(angels.filter((a) => matches(a, filterOf({ color: 'red' })))).toHaveLength(1);
    expect(uniqueValues(angels, 'color')).toEqual(['gold', 'red']);
    expect(uniqueValues(angels, 'material')).toEqual(['glass', 'wood']);
  });
});

describe('filtr rodzaju (tekst jak kolor i materiał)', () => {
  const angels = [
    item({ height: 1, kind: 'Hanging' }),
    item({ height: 2, kind: 'Hanging, Magnet' }),
    item({ height: 3, kind: 'Standing' }),
    item({ height: 4, kind: '' }),
    item({ height: 5, kind: 'Wall plaque, Magnet' }),
  ];
  const kinds = (kind: string, extra: Partial<AngelFilter> = {}) =>
    angels.filter((a) => matches(a, filterOf({ kind, ...extra }))).map((a) => a.height);

  it('bez wybranego rodzaju pokazuje wszystko', () => {
    expect(kinds('')).toEqual([1, 2, 3, 4, 5]);
  });

  it('jeden rodzaj pasuje do figur, które go mają, także z innymi', () => {
    expect(kinds('Magnet')).toEqual([2, 5]);
  });

  it('kilka rodzajów wymaga wszystkich, w dowolnej kolejności', () => {
    expect(kinds('Hanging, Magnet')).toEqual([2]);
    expect(kinds('magnet,hanging')).toEqual([2]);
    expect(kinds('Standing, Magnet')).toEqual([]);
  });

  it('własne nazwy działają jak wbudowane', () => {
    expect(kinds('plaque')).toEqual([5]);
  });

  it('łączy się z innymi kryteriami przez "i"', () => {
    expect(kinds('Magnet', { min: 3 })).toEqual([5]);
  });

  it('figury bez rodzaju nigdy nie pasują do wybranego rodzaju', () => {
    expect(kinds('Hanging, Standing, Magnet')).toEqual([]);
  });

  it('podpowiada tylko rodzaje, które figury mają, a filtr jest pusty tylko gdy nic nie ustawiono', () => {
    expect(uniqueValues(angels, 'kind')).toEqual(['Hanging', 'Magnet', 'Standing', 'Wall plaque']);
    expect(uniqueValues([item({ kind: '' })], 'kind')).toEqual([]);
    expect(isEmpty(emptyFilter())).toBe(true);
    expect(isEmpty(filterOf({ kind: 'Magnet' }))).toBe(false);
    expect(isEmpty(filterOf({ kind: ' , ' }))).toBe(true);
  });
});
