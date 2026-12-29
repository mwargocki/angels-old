// Arytmetyka obrotu zdjęć. Czyste funkcje, bez DOM.

/** Przeciągnięcie o mniej pikseli to zwykłe kliknięcie. */
export const DRAG_THRESHOLD = 6;

export const wrap = (index: number, count: number): number => ((index % count) + count) % count;

/**
 * Przeciągnięcie przez całą szerokość to jeden pełny obrót przez wszystkie zdjęcia.
 * W lewo pokazuje następne zdjęcie, w prawo poprzednie.
 */
export function indexFromDrag(
  startIndex: number,
  dx: number,
  width: number,
  count: number,
): number {
  if (count < 2 || !(width > 0)) return startIndex;
  return wrap(startIndex + Math.round((-dx / width) * count), count);
}
