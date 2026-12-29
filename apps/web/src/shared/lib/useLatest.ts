import { useLayoutEffect, useRef } from 'react';

/**
 * Ref z najnowszą wartością. Przydaje się w obsłudze zdarzeń i timerów założonych raz, które
 * mają widzieć aktualne propsy, bez przepinania nasłuchu przy każdym renderze.
 * Zapis następuje po renderze (nie w jego trakcie), więc render pozostaje czysty.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
