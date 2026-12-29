import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';
const query = typeof matchMedia === 'function' ? matchMedia(QUERY) : null;

/** Czy odwiedzający poprosił o ograniczenie ruchu. Dla kodu imperatywnego (poza Reactem). */
export const reducedMotion = (): boolean => query?.matches ?? false;

export function onMotionPreferenceChange(listener: () => void): () => void {
  query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
}

/** To samo co `reducedMotion`, ale komponent odświeża się po zmianie ustawienia. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(onMotionPreferenceChange, reducedMotion, () => false);
}
