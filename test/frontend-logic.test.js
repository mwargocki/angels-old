import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { countText, emptyFilter, isInverted, kindLabels, matches, parseBound, splitList, uniqueValues } from '../public/js/filter.js';
import { DRAG_THRESHOLD, indexFromDrag, wrap } from '../public/js/rotation.js';

const sample = [
  { height: 180, color: 'gold', material: 'bronze' },
  { height: 165, color: 'blue', material: 'porcelain' },
  { height: 170, color: 'green', material: 'wood' },
  { height: 175, color: 'red', material: 'glass' },
  { height: 200, color: 'silver', material: 'marble' },
  { height: 60, color: 'pink', material: 'plaster' },
];
const run = (f) => sample.filter((a) => matches(a, { ...emptyFilter(), ...f }));

describe('search', () => {
  it('matches by fragment, ignoring case', () => {
    assert.equal(run({ material: 'wood' }).length, 1);
    assert.equal(run({ color: 'BLUE' }).length, 1);
    const wooden = [{ height: 1, color: 'x', material: 'Wooden' }, { height: 1, color: 'x', material: 'WOOD' }, { height: 1, color: 'x', material: 'oak wood' }];
    assert.equal(wooden.filter((a) => matches(a, { ...emptyFilter(), material: 'wood' })).length, 3);
  });

  it('handles Polish letters in both cases', () => {
    const polish = [{ height: 1, color: 'Żółty', material: 'ŁÓDŹ' }];
    assert.equal(matches(polish[0], { ...emptyFilter(), color: 'żółty' }), true);
    assert.equal(matches(polish[0], { ...emptyFilter(), color: 'ŻÓŁ' }), true);
    assert.equal(matches(polish[0], { ...emptyFilter(), material: 'łódź' }), true);
  });

  it('uses an inclusive height range and allows one-sided ranges', () => {
    assert.equal(run({ min: 170, max: 180 }).length, 3);
    assert.equal(run({ min: 180, max: 180 }).length, 1);
    assert.equal(run({ min: 190 }).length, 1);
    assert.equal(run({ max: 60 }).length, 1);
    assert.equal(run({}).length, 6);
  });

  it('combines criteria with "and"', () => {
    assert.equal(run({ material: 'wood', color: 'green' }).length, 1);
    assert.equal(run({ material: 'wood', color: 'blue' }).length, 0);
    assert.equal(run({ material: 'o', min: 170, max: 200 }).length, 2, 'bronze and wood');
  });

  it('shows nothing and says so when "from" is higher than "to"', () => {
    const f = { ...emptyFilter(), min: 180, max: 170 };
    assert.equal(isInverted(f), true);
    assert.equal(run(f).length, 0);
    assert.match(countText(0, 6, f), /^Showing 0 of 6 — /);
    assert.equal(countText(3, 6, emptyFilter()), 'Showing 3 of 6');
  });

  it('parses bounds', () => {
    assert.equal(parseBound(''), null);
    assert.equal(parseBound('  '), null);
    assert.equal(parseBound('170'), 170);
    assert.equal(parseBound('abc'), null);
  });

  it('suggests each value of the gallery once', () => {
    const values = uniqueValues([...sample, { height: 1, color: 'GOLD', material: 'Wood' }], 'color');
    assert.deepEqual(values, ['blue', 'gold', 'green', 'pink', 'red', 'silver']);
  });
});

describe('lists of colors and materials', () => {
  it('splits on commas, trims and drops empty items', () => {
    assert.deepEqual(splitList('red, gold'), ['red', 'gold']);
    assert.deepEqual(splitList(' red ,, gold , '), ['red', 'gold']);
    assert.deepEqual(splitList('blue'), ['blue']);
    assert.deepEqual(splitList(''), []);
    assert.deepEqual(splitList(undefined), []);
  });

  it('does not split inside brackets', () => {
    assert.deepEqual(splitList('rgb(1, 2, 3), blue'), ['rgb(1, 2, 3)', 'blue']);
    assert.deepEqual(splitList('hsl(0 100% 50% / 50%),red'), ['hsl(0 100% 50% / 50%)', 'red']);
    assert.deepEqual(splitList('rgb(1, 2'), ['rgb(1, 2'], 'unbalanced brackets do not lose text');
  });

  it('searching for several colors needs all of them, in any order', () => {
    const angels = [
      { height: 1, color: 'red, gold', material: 'wood' },
      { height: 2, color: 'gold, red, blue', material: 'wood, glass' },
      { height: 3, color: 'red', material: 'glass' },
      { height: 4, color: 'dark red, gold', material: 'wood' },
    ];
    const found = (f) => angels.filter((a) => matches(a, { ...emptyFilter(), ...f })).map((a) => a.height);
    assert.deepEqual(found({ color: 'red, gold' }), [1, 2, 4]);
    assert.deepEqual(found({ color: 'gold,red' }), [1, 2, 4], 'order and spacing do not matter');
    assert.deepEqual(found({ color: 'red, gold, blue' }), [2]);
    assert.deepEqual(found({ color: 'red, green' }), []);
    assert.deepEqual(found({ color: 'RED , Gold' }), [1, 2, 4], 'case does not matter');
    assert.deepEqual(found({ color: 'red,' }), [1, 2, 3, 4], 'a trailing comma adds no condition');
    assert.deepEqual(found({ color: ',' }), [1, 2, 3, 4]);
    assert.deepEqual(found({ material: 'wood, glass' }), [2], 'the same for materials');
    assert.deepEqual(found({ color: 'red, gold', material: 'wood' }), [1, 2, 4], 'combined with other criteria using "and"');
  });

  it('search finds any color of a list, and suggestions offer each color once', () => {
    const angels = [{ height: 1, color: 'red, gold', material: 'wood' }, { height: 2, color: 'Gold', material: 'glass, wood' }];
    assert.equal(angels.filter((a) => matches(a, { ...emptyFilter(), color: 'gold' })).length, 2);
    assert.equal(angels.filter((a) => matches(a, { ...emptyFilter(), color: 'red' })).length, 1);
    assert.deepEqual(uniqueValues(angels, 'color'), ['gold', 'red']);
    assert.deepEqual(uniqueValues(angels, 'material'), ['glass', 'wood']);
  });
});

describe('kind filter', () => {
  const angels = [
    { height: 1, color: 'a', material: 'b', kinds: ['hanging'] },
    { height: 2, color: 'a', material: 'b', kinds: ['hanging', 'magnet'] },
    { height: 3, color: 'a', material: 'b', kinds: ['standing'] },
    { height: 4, color: 'a', material: 'b', kinds: [] },
  ];
  const run = (kinds, extra = {}) => angels.filter((a) => matches(a, { ...emptyFilter(), kinds, ...extra })).map((a) => a.height);

  it('shows everything when no kind is chosen', () => assert.deepEqual(run([]), [1, 2, 3, 4]));
  it('one kind matches angels that have it, among others too', () => assert.deepEqual(run(['hanging']), [1, 2]));
  it('several kinds mean "any of them"', () => assert.deepEqual(run(['magnet', 'standing']), [2, 3]));
  it('combines with the other criteria using "and"', () => assert.deepEqual(run(['hanging'], { min: 2 }), [2]));
  it('angels without kinds never match a chosen kind', () => assert.deepEqual(run(['standing', 'hanging', 'magnet']), [1, 2, 3]));
  it('has display labels in a fixed order', () => assert.deepEqual(kindLabels(['magnet', 'hanging']), ['Hanging', 'Magnet']));
});

describe('turntable', () => {
  it('turns once through all photos over the full width', () => {
    assert.equal(indexFromDrag(0, -400, 400, 4), 0, 'a full turn is back at the start');
    assert.equal(indexFromDrag(0, -300, 400, 4), 3);
  });

  it('dragging left shows the next photo, right the previous, wrapping around', () => {
    assert.equal(indexFromDrag(0, -120, 400, 4), 1, '30% of the width');
    assert.equal(indexFromDrag(0, 120, 400, 4), 3);
    assert.equal(indexFromDrag(3, -120, 400, 4), 0);
  });

  it('does nothing for one photo, and a tiny move keeps the photo', () => {
    assert.equal(indexFromDrag(0, -200, 400, 1), 0);
    assert.equal(indexFromDrag(2, -3, 400, 4), 2);
    assert.equal(DRAG_THRESHOLD, 6);
    assert.equal(wrap(-1, 4), 3);
  });
});
