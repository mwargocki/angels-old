import { useEffect, useRef, useState } from 'react';
import { useLatest } from './useLatest';
import { reducedMotion } from './motion';

interface CountUpOptions {
  /** Dopóki `false`, liczba pokazuje od razu wartość docelową (np. karta jeszcze niewidoczna). */
  enabled?: boolean;
  /** Czas animacji w ms. */
  duration?: number;
}

/**
 * Liczba, która rośnie (albo skacze) do swojej wartości. Pierwsze uruchomienie liczy od zera,
 * każda następna zmiana wartości od miejsca, w którym liczba była.
 */
export function useCountUp(
  target: number,
  { enabled = true, duration = 900 }: CountUpOptions = {},
) {
  const [shown, setShown] = useState(target);
  const last = useRef(target);
  const started = useRef(false);
  const durationRef = useLatest(duration);

  useEffect(() => {
    if (!enabled) return;
    const from = started.current ? last.current : 0;
    started.current = true;
    if (reducedMotion() || from === target) {
      last.current = target;
      setShown(target);
      return;
    }

    const length = durationRef.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / length);
      const eased = 1 - (1 - t) ** 3;
      last.current = t < 1 ? Math.round(from + (target - from) * eased) : target;
      setShown(last.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    last.current = from;
    setShown(from);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled, durationRef]);

  return shown;
}
