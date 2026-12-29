import { describe, expect, it } from 'vitest';
import { DRAG_THRESHOLD, indexFromDrag, wrap } from './rotation';

describe('obrotnica', () => {
  it('obraca raz przez wszystkie zdjęcia na pełnej szerokości', () => {
    expect(indexFromDrag(0, -400, 400, 4), 'pełny obrót to powrót na start').toBe(0);
    expect(indexFromDrag(0, -300, 400, 4)).toBe(3);
  });

  it('przeciągnięcie w lewo pokazuje następne zdjęcie, w prawo poprzednie, z zawijaniem', () => {
    expect(indexFromDrag(0, -120, 400, 4), '30% szerokości').toBe(1);
    expect(indexFromDrag(0, 120, 400, 4)).toBe(3);
    expect(indexFromDrag(3, -120, 400, 4)).toBe(0);
  });

  it('nic nie robi dla jednego zdjęcia, a drobny ruch zostawia zdjęcie', () => {
    expect(indexFromDrag(0, -200, 400, 1)).toBe(0);
    expect(indexFromDrag(2, -3, 400, 4)).toBe(2);
    expect(DRAG_THRESHOLD).toBe(6);
    expect(wrap(-1, 4)).toBe(3);
  });

  it('przy zerowej szerokości zostawia zdjęcie', () => {
    expect(indexFromDrag(2, -100, 0, 4)).toBe(2);
  });
});
