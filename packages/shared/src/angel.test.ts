import { describe, expect, it } from 'vitest';
import { angelInputSchema, errorCodeFromZod } from './index';

const valid = { height: 20, color: 'gold', material: 'wood' };

function codeFor(input: unknown) {
  const result = angelInputSchema.safeParse(input);
  return result.success ? null : errorCodeFromZod(result.error);
}

describe('angelInputSchema: wysokość', () => {
  it('odrzuca złe wartości kodem invalid_height', () => {
    for (const height of [
      '0',
      '-3',
      'tall',
      '',
      '20.5',
      '1e3',
      ' ',
      '0x10',
      0,
      1.5,
      'x',
      undefined,
    ]) {
      expect(codeFor({ ...valid, height }), JSON.stringify(height)).toBe('invalid_height');
    }
  });

  it('przyjmuje liczbę i ciąg cyfr (query string), bez górnej granicy', () => {
    expect(angelInputSchema.parse({ ...valid, height: '99999' }).height).toBe(99999);
    expect(angelInputSchema.parse({ ...valid, height: ' 33 ' }).height).toBe(33);
    expect(angelInputSchema.parse({ ...valid, height: 33 }).height).toBe(33);
  });
});

describe('angelInputSchema: kolor i materiał', () => {
  it('przycina spacje', () => {
    const parsed = angelInputSchema.parse({ ...valid, color: '  gold  ', material: ' wood ' });
    expect([parsed.color, parsed.material]).toEqual(['gold', 'wood']);
  });

  it('odrzuca puste, same spacje i zbyt długie', () => {
    expect(codeFor({ ...valid, color: '' })).toBe('invalid_color');
    expect(codeFor({ ...valid, color: '   ' })).toBe('invalid_color');
    expect(codeFor({ ...valid, color: 'a'.repeat(51) })).toBe('invalid_color');
    expect(codeFor({ ...valid, material: 'b'.repeat(51) })).toBe('invalid_material');
    expect(codeFor({ ...valid, material: undefined })).toBe('invalid_material');
  });

  it('liczy znaki, a nie bajty (50 emoji mieści się, 51 nie)', () => {
    expect(codeFor({ ...valid, color: 'ż'.repeat(50), material: '😇'.repeat(50) })).toBeNull();
    expect(codeFor({ ...valid, material: '😇'.repeat(51) })).toBe('invalid_material');
  });

  it('pozwala na kilka wartości w jednym tekście, do 50 znaków łącznie', () => {
    expect(
      codeFor({ ...valid, color: 'red, gold, rgb(1, 2, 3)', material: 'wood, glass' }),
    ).toBeNull();
    expect(codeFor({ ...valid, color: 'red, '.repeat(11) })).toBe('invalid_color');
  });

  it('nie zmienia znaków specjalnych (ucieczka to sprawa wyświetlania)', () => {
    const parsed = angelInputSchema.parse({
      ...valid,
      color: '<b>x</b>',
      material: 'red;background:url(x)',
    });
    expect([parsed.color, parsed.material]).toEqual(['<b>x</b>', 'red;background:url(x)']);
  });
});

describe('angelInputSchema: rodzaj (opcjonalny)', () => {
  it('brak, null i pusty tekst dają pusty rodzaj', () => {
    expect(angelInputSchema.parse(valid).kind).toBe('');
    expect(angelInputSchema.parse({ ...valid, kind: null }).kind).toBe('');
    expect(angelInputSchema.parse({ ...valid, kind: '   ' }).kind).toBe('');
  });

  it('przycina i zachowuje kilka wartości', () => {
    expect(angelInputSchema.parse({ ...valid, kind: '  Hanging, Magnet ' }).kind).toBe(
      'Hanging, Magnet',
    );
  });

  it('odrzuca zbyt długi tekst i typy inne niż tekst', () => {
    expect(codeFor({ ...valid, kind: 'k'.repeat(51) })).toBe('invalid_kind');
    expect(codeFor({ ...valid, kind: ['Hanging'] })).toBe('invalid_kind');
    expect(codeFor({ ...valid, kind: 'ż'.repeat(50) })).toBeNull();
  });
});

describe('errorCodeFromZod', () => {
  it('zwraca kod pierwszego błędnego pola', () => {
    expect(codeFor({ height: 0, color: '', material: '' })).toBe('invalid_height');
  });

  it('dla nieznanego komunikatu wraca do bad_request', () => {
    const result = angelInputSchema.safeParse('nie obiekt');
    expect(result.success ? null : errorCodeFromZod(result.error)).toBe('bad_request');
  });
});
