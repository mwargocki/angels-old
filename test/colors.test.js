import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { polishColor, resolveColor } from '../public/js/colors.js';

const hex = /^#[0-9a-f]{6}$/;
const none = () => false; // pretend the browser knows no CSS color

describe('Polish color names', () => {
  it('knows the basic colors', () => {
    for (const name of ['czerwony', 'zielony', 'niebieski', 'żółty', 'złoty', 'srebrny', 'biały', 'czarny', 'szary', 'różowy', 'fioletowy', 'brązowy', 'pomarańczowy', 'granatowy', 'turkusowy', 'beżowy']) {
      assert.match(polishColor(name), hex, name);
    }
  });

  it('works in every gender, number and case', () => {
    const red = polishColor('czerwony');
    for (const form of ['czerwona', 'czerwone', 'czerwoni', 'czerwonego', 'czerwonej', 'czerwonym', 'czerwonych', 'czerwoną']) {
      assert.equal(polishColor(form), red, form);
    }
    assert.equal(polishColor('niebieskie'), polishColor('niebieski'));
    assert.equal(polishColor('złota'), polishColor('złoty'));
    assert.equal(polishColor('białe'), polishColor('biały'));
  });

  it('ignores capitals and works without Polish letters', () => {
    assert.equal(polishColor('ŻÓŁTY'), polishColor('żółty'));
    assert.equal(polishColor('zolty'), polishColor('żółty'));
    assert.equal(polishColor('zloty'), polishColor('złoty'));
    assert.equal(polishColor('rozowy'), polishColor('różowy'));
    assert.notEqual(polishColor('zolty'), polishColor('zloty'), 'yellow and gold stay different');
  });

  it('knows names that are nouns', () => {
    assert.match(polishColor('złoto'), hex);
    assert.equal(polishColor('srebro'), polishColor('srebrny'));
    assert.equal(polishColor('zieleń'), polishColor('zielony'));
    assert.match(polishColor('lila'), hex);
  });

  it('understands dark and light shades, stuck on or as a separate word', () => {
    const base = polishColor('zielony');
    const dark = polishColor('ciemnozielony');
    const light = polishColor('jasnozielony');
    assert.match(dark, hex);
    assert.notEqual(dark, base);
    assert.notEqual(light, base);
    assert.equal(polishColor('ciemny zielony'), dark);
    assert.equal(polishColor('ciemna zielona'), dark);
    assert.equal(polishColor('jasna zielona'), light);
    assert.equal(polishColor('ciemno-zielony'), dark);
    const sum = (h) => [1, 3, 5].reduce((n, i) => n + Number.parseInt(h.slice(i, i + 2), 16), 0);
    assert.ok(sum(dark) < sum(base) && sum(base) < sum(light), 'dark < normal < light');
  });

  it('makes a two-tone swatch of "biało-czerwony"', () => {
    const value = polishColor('biało-czerwony');
    assert.match(value, /^linear-gradient\(90deg, #fafafa 50%, #e02020 50%\)$/);
    assert.match(polishColor('żółto-niebieska'), /^linear-gradient/);
    assert.equal(polishColor('biało-czerwono-zielony'), null, 'only two tones');
    assert.equal(polishColor('biało-xyz'), null);
  });

  it('does not invent colors', () => {
    for (const text of ['', '   ', 'abc', 'drewno', 'czerwony zielony', 'ciemny', '-', 'ciemno-', 'a b c', undefined, 5]) {
      assert.equal(polishColor(text), null, String(text));
    }
  });
});

describe('resolveColor (CSS colors and Polish names together)', () => {
  const css = (value) => ['red', 'gold', '#fc0', 'rgb(1, 2, 3)'].includes(value);

  it('passes valid CSS colors through unchanged', () => {
    assert.equal(resolveColor('red', css), 'red');
    assert.equal(resolveColor('  gold ', css), 'gold');
    assert.equal(resolveColor('rgb(1, 2, 3)', css), 'rgb(1, 2, 3)');
  });

  it('falls back to Polish names', () => {
    assert.match(resolveColor('czerwona', css), hex);
    assert.equal(resolveColor('czerwona', none), polishColor('czerwona'));
  });

  it('never returns anything for unsafe or global values', () => {
    const everything = () => true;
    for (const text of ['red;background:url(x)', 'var(--x)', 'url(x)', 'inherit', 'currentColor', 'a{b}', '', 5]) {
      assert.equal(resolveColor(text, everything), null, String(text));
    }
    assert.equal(resolveColor('<b>x</b>', none), null);
  });

  it('gives no swatch for materials or other words', () => {
    assert.equal(resolveColor('drewno', css), null);
    assert.equal(resolveColor('Hanging', css), null);
  });
});
