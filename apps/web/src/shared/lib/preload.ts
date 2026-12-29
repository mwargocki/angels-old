import type { Angel } from '@angels/shared';
import { imageUrl } from '../api/endpoints';

// Trzyma zdjęcia ostatnio dotykanych figurek w pamięci podręcznej przeglądarki,
// żeby podgląd nie migał przy obracaniu.
const preloaded = new Map<string, HTMLImageElement[]>();
const MAX_PRELOADED = 8;

export function preload(angel: Pick<Angel, 'id' | 'images'>): void {
  const key = `${angel.id}:${angel.images.map((image) => image.id).join(',')}`;
  if (preloaded.has(key)) return;
  preloaded.set(
    key,
    angel.images.map((image) => {
      const copy = new Image();
      copy.decoding = 'async';
      copy.src = imageUrl(angel.id, image.id);
      return copy;
    }),
  );
  if (preloaded.size > MAX_PRELOADED) {
    const oldest = preloaded.keys().next().value;
    if (oldest !== undefined) preloaded.delete(oldest);
  }
}
