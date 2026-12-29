import { describe, expect, it } from 'vitest';
import { polishColor, resolveColor } from './colors';

const hex = /^#[0-9a-f]{6}$/;
const none = () => false; // udajemy, że przeglądarka nie zna żadnego koloru CSS

describe('polskie nazwy kolorów', () => {
  it('zna podstawowe kolory', () => {
    const names = [
      'czerwony',
      'zielony',
      'niebieski',
      'żółty',
      'złoty',
      'srebrny',
      'biały',
      'czarny',
      'szary',
      'różowy',
      'fioletowy',
      'brązowy',
      'pomarańczowy',
      'granatowy',
      'turkusowy',
      'beżowy',
    ];
    for (const name of names) expect(polishColor(name), name).toMatch(hex);
  });

  it('działa w każdym rodzaju, liczbie i przypadku', () => {
    const red = polishColor('czerwony');
    const forms = [
      'czerwona',
      'czerwone',
      'czerwoni',
      'czerwonego',
      'czerwonej',
      'czerwonym',
      'czerwonych',
      'czerwoną',
    ];
    for (const form of forms) expect(polishColor(form), form).toBe(red);
    expect(polishColor('niebieskie')).toBe(polishColor('niebieski'));
    expect(polishColor('złota')).toBe(polishColor('złoty'));
    expect(polishColor('białe')).toBe(polishColor('biały'));
  });

  it('ignoruje wielkość liter i działa bez polskich liter', () => {
    expect(polishColor('ŻÓŁTY')).toBe(polishColor('żółty'));
    expect(polishColor('zolty')).toBe(polishColor('żółty'));
    expect(polishColor('zloty')).toBe(polishColor('złoty'));
    expect(polishColor('rozowy')).toBe(polishColor('różowy'));
    expect(polishColor('zolty'), 'żółty i złoty zostają różne').not.toBe(polishColor('zloty'));
  });

  it('zna nazwy będące rzeczownikami', () => {
    expect(polishColor('złoto')).toMatch(hex);
    expect(polishColor('srebro')).toBe(polishColor('srebrny'));
    expect(polishColor('zieleń')).toBe(polishColor('zielony'));
    expect(polishColor('lila')).toMatch(hex);
  });

  it('rozumie ciemne i jasne odcienie, doklejone albo jako osobne słowo', () => {
    const base = polishColor('zielony')!;
    const dark = polishColor('ciemnozielony')!;
    const light = polishColor('jasnozielony')!;
    expect(dark).toMatch(hex);
    expect(dark).not.toBe(base);
    expect(light).not.toBe(base);
    expect(polishColor('ciemny zielony')).toBe(dark);
    expect(polishColor('ciemna zielona')).toBe(dark);
    expect(polishColor('jasna zielona')).toBe(light);
    expect(polishColor('ciemno-zielony')).toBe(dark);
    const sum = (h: string) =>
      [1, 3, 5].reduce((n, i) => n + Number.parseInt(h.slice(i, i + 2), 16), 0);
    expect(sum(dark) < sum(base) && sum(base) < sum(light), 'ciemny < zwykły < jasny').toBe(true);
  });

  it('robi dwukolorową próbkę z "biało-czerwony"', () => {
    expect(polishColor('biało-czerwony')).toMatch(
      /^linear-gradient\(90deg, #fafafa 50%, #e02020 50%\)$/,
    );
    expect(polishColor('żółto-niebieska')).toMatch(/^linear-gradient/);
    expect(polishColor('biało-czerwono-zielony'), 'tylko dwa kolory').toBeNull();
    expect(polishColor('biało-xyz')).toBeNull();
  });

  it('nie wymyśla kolorów', () => {
    const texts = [
      '',
      '   ',
      'abc',
      'drewno',
      'czerwony zielony',
      'ciemny',
      '-',
      'ciemno-',
      'a b c',
    ];
    for (const text of texts) expect(polishColor(text), text).toBeNull();
    expect(polishColor(undefined)).toBeNull();
    expect(polishColor(5)).toBeNull();
  });
});

describe('resolveColor (kolory CSS i polskie nazwy razem)', () => {
  const css = (value: string) => ['red', 'gold', '#fc0', 'rgb(1, 2, 3)'].includes(value);

  it('przepuszcza poprawne kolory CSS bez zmian', () => {
    expect(resolveColor('red', css)).toBe('red');
    expect(resolveColor('  gold ', css)).toBe('gold');
    expect(resolveColor('rgb(1, 2, 3)', css)).toBe('rgb(1, 2, 3)');
  });

  it('wraca do polskich nazw', () => {
    expect(resolveColor('czerwona', css)).toMatch(hex);
    expect(resolveColor('czerwona', none)).toBe(polishColor('czerwona'));
  });

  it('nigdy nic nie zwraca dla niebezpiecznych i globalnych wartości', () => {
    const everything = () => true;
    const texts = [
      'red;background:url(x)',
      'var(--x)',
      'url(x)',
      'inherit',
      'currentColor',
      'a{b}',
      '',
    ];
    for (const text of texts) expect(resolveColor(text, everything), text).toBeNull();
    expect(resolveColor(5, everything)).toBeNull();
    expect(resolveColor('<b>x</b>', none)).toBeNull();
  });

  it('nie daje próbki dla materiałów ani innych słów', () => {
    expect(resolveColor('drewno', css)).toBeNull();
    expect(resolveColor('Hanging', css)).toBeNull();
  });
});
