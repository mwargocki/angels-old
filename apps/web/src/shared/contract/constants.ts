/** Maksymalna liczba zdjęć jednej figurki. */
export const MAX_PHOTOS = 12;

/** Maksymalna długość pól tekstowych (kolor, materiał, rodzaj), liczona w znakach, nie bajtach. */
export const MAX_TEXT_LENGTH = 50;

/** Typy obrazów przyjmowane przy uploadzie. Serwer dodatkowo sprawdza zawartość pliku. */
export const ALLOWED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** Nazwa nagłówka z tokenem CSRF. */
export const CSRF_HEADER = 'x-csrf-token';
