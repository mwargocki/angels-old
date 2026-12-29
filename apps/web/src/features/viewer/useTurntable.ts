import { useCallback } from 'react';
import { useLatest } from '../../shared/lib/useLatest';
import { DRAG_THRESHOLD, indexFromDrag } from './rotation';

interface TurntableOptions {
  /** Ile zdjęć ma obecna figurka. */
  getCount: () => number;
  /** Które zdjęcie jest teraz pokazane. */
  getIndex: () => number;
  /** Pokazuje zdjęcie (wołane w trakcie przeciągania). */
  setIndex: (index: number) => void;
  /** Pierwszy dotyk: dobry moment, by wczytać pozostałe zdjęcia. */
  onInteract?: () => void;
  /** Odwiedzający obrócił ręcznie: zatrzymuje automatyczny obrót. */
  onTurn?: () => void;
  /** Zaczęło się albo skończyło przeciąganie (kursor "chwytania"). */
  onDraggingChange?: (dragging: boolean) => void;
}

interface Drag {
  id: number;
  x: number;
  start: number;
  width: number;
  active: boolean;
}

/**
 * Zamienia element w obrotnicę: przeciąganie w bok przewija zdjęcia. Przeciągnięcie, które kończy
 * się kliknięciem, to kliknięcie połyka, więc nigdy nic nie otwiera. Zwraca ref do elementu.
 * Opcje są czytane przy każdym zdarzeniu, więc nie trzeba ich memoizować.
 */
export function useTurntable(options: TurntableOptions) {
  const latest = useLatest(options);

  return useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      let drag: Drag | null = null;
      let dragged = false;

      const onPointerDown = (event: PointerEvent) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        const { onInteract, getIndex } = latest.current;
        dragged = false;
        onInteract?.();
        drag = {
          id: event.pointerId,
          x: event.clientX,
          start: getIndex(),
          width: el.getBoundingClientRect().width,
          active: false,
        };
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!drag || event.pointerId !== drag.id) return;
        const dx = event.clientX - drag.x;
        if (!drag.active) {
          if (Math.abs(dx) < DRAG_THRESHOLD) return;
          drag.active = true;
          dragged = true;
          latest.current.onDraggingChange?.(true);
          try {
            el.setPointerCapture(event.pointerId);
          } catch {
            // wskaźnik już zniknął: przeciąganie po prostu się kończy
          }
        }
        const { getCount, getIndex, setIndex, onTurn } = latest.current;
        const count = getCount();
        if (count < 2) return;
        const next = indexFromDrag(drag.start, dx, drag.width, count);
        if (next !== getIndex()) {
          onTurn?.();
          setIndex(next);
        }
      };

      const finish = (event: PointerEvent) => {
        if (!drag || event.pointerId !== drag.id) return;
        drag = null;
        latest.current.onDraggingChange?.(false);
      };

      // Faza przechwytywania, zarejestrowana przed jakimkolwiek handlerem kliknięcia właściciela.
      const onClick = (event: MouseEvent) => {
        if (!dragged) return;
        dragged = false;
        event.stopImmediatePropagation();
        event.preventDefault();
      };

      el.addEventListener('pointerdown', onPointerDown);
      el.addEventListener('pointermove', onPointerMove);
      el.addEventListener('pointerup', finish);
      el.addEventListener('pointercancel', finish);
      el.addEventListener('click', onClick, true);
      return () => {
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointermove', onPointerMove);
        el.removeEventListener('pointerup', finish);
        el.removeEventListener('pointercancel', finish);
        el.removeEventListener('click', onClick, true);
      };
    },
    [latest],
  );
}
