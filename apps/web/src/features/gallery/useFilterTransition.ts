import { useEffect, useState } from 'react';
import { reducedMotion } from '../../shared/lib/motion';

const HIDE_AFTER_MS = 320;

/**
 * Płynne chowanie i pokazywanie karty przy filtrowaniu.
 *
 * Odfiltrowana karta najpierw znika wizualnie (`filtered`), a po zakończeniu przejścia jest wyłączana
 * z układu (`hidden`). Pokazywana ponownie, najpierw wraca do układu, a dopiero dwie klatki później
 * traci stan "odfiltrowana", dzięki czemu przejście ma od czego wystartować.
 *
 * Wartości widoczne dla komponentu są wyprowadzane z `visible` i dwóch flag, które zmieniają się
 * wyłącznie z opóźnieniem (w timerach i klatkach animacji), nigdy synchronicznie w efekcie.
 */
export function useFilterTransition(visible: boolean) {
  const [hiddenFlag, setHiddenFlag] = useState(!visible);
  const [armed, setArmed] = useState(visible);

  useEffect(() => {
    if (visible) {
      let second = 0;
      const first = requestAnimationFrame(() => {
        setHiddenFlag(false);
        second = requestAnimationFrame(() => setArmed(true));
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    const timer = setTimeout(
      () => {
        setHiddenFlag(true);
        setArmed(false);
      },
      reducedMotion() ? 0 : HIDE_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [visible]);

  return { hidden: !visible && hiddenFlag, filtered: !visible || !armed };
}
