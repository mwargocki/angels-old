import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from '../../shared/lib/motion';

type RevealListener = (order: number) => void;

const listeners = new WeakMap<Element, RevealListener>();
let observer: IntersectionObserver | null = null;

// Jeden obserwator dla wszystkich kart. Karty, które pojawiają się w tej samej chwili,
// dostają rosnące opóźnienie (`order`), więc odsłaniają się kaskadą, a nie naraz.
function sharedObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (items) => {
      let order = 0;
      for (const item of items) {
        if (!item.isIntersecting) continue;
        observer?.unobserve(item.target);
        listeners.get(item.target)?.(order);
        order += 1;
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
  );
  return observer;
}

const STAGGER_MS = 90;
const CLEAR_DELAY_AFTER_MS = 1500;

/**
 * Odsłanianie karty przy wjechaniu w widok. Zwraca ref do podpięcia, stan `revealed`
 * oraz opóźnienie przejścia (ms) dla kaskady. `reveal()` odsłania kartę od razu.
 */
export function useReveal() {
  const [revealed, setRevealed] = useState(false);
  const [delay, setDelay] = useState(0);
  const reduced = useReducedMotion();

  const reveal = useCallback((order = 0) => {
    setDelay(order * STAGGER_MS);
    setRevealed(true);
  }, []);

  useEffect(() => {
    if (!delay) return;
    const timer = setTimeout(() => setDelay(0), CLEAR_DELAY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [delay]);

  const ref = useCallback(
    (node: HTMLElement | null) => {
      if (!node) return;
      listeners.set(node, reveal);
      const io = sharedObserver();
      io.observe(node);
      return () => {
        io.unobserve(node);
        listeners.delete(node);
      };
    },
    [reveal],
  );

  return { ref, revealed, delay: reduced ? 0 : delay, reveal };
}
