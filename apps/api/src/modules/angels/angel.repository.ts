import type { Angel, AngelInput } from '@angels/shared';

export type AngelFields = AngelInput;

export interface ImageRecord {
  id: string;
  file: string;
  type: string;
}

/**
 * Jedyna warstwa, która zna sposób przechowywania danych. Serwis zależy od tego interfejsu,
 * więc implementację (dziś Drizzle + SQLite) można wymienić bez zmian w regułach biznesowych.
 *
 * Wszystkie metody są synchroniczne (better-sqlite3), więc sekwencja "sprawdź, potem zapisz"
 * wykonana w jednym wywołaniu serwisu nie może zostać przerwana przez inne żądanie.
 */
export interface AngelRepository {
  list(): Angel[];
  get(id: string): Angel | null;
  count(): number;

  /** Zapisuje figurkę razem z pierwszym zdjęciem w jednej transakcji. */
  create(id: string, fields: AngelFields, firstImage: ImageRecord): void;
  /** Zwraca `false`, gdy figurki nie ma. */
  update(id: string, fields: AngelFields): boolean;
  /** Usuwa figurkę z jej zdjęciami. Zwraca pliki do skasowania albo `null`, gdy figurki nie ma. */
  remove(id: string): string[] | null;

  photoCount(angelId: string): number;
  /** Dopisuje zdjęcie na koniec (kolejny numer `seq`). */
  addImage(angelId: string, image: ImageRecord): void;
  /** Para (figurka, zdjęcie) musi się zgadzać: cudze zdjęcie to "nie znaleziono". */
  findImage(angelId: string, imageId: string): { file: string; type: string } | null;
  removeImage(angelId: string, imageId: string): void;
}

/** Proste pary klucz-wartość (np. znacznik, że dane startowe już wstawiono). */
export interface MetaRepository {
  get(key: string): string | null;
  set(key: string, value: string): void;
}
