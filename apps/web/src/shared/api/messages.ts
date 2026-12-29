import type { ApiErrorCode } from '@angels/shared';
import { isApiErrorCode } from '@angels/shared';
import { ApiError } from './client';

const KNOWN_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  unsupported_type: 'Nieobsługiwany typ obrazu. Użyj PNG, JPEG, GIF, WebP lub SVG.',
  photo_limit: 'Anioł może mieć najwyżej 12 zdjęć.',
  last_photo: 'Anioł musi mieć co najmniej jedno zdjęcie.',
  invalid_credentials: 'Błędna nazwa użytkownika lub hasło.',
  rate_limited: 'Zbyt wiele prób. Spróbuj ponownie za kilka minut.',
};

/** Komunikaty walidacji pól (kody pochodzą ze schematów w `@angels/shared`). */
const FIELD_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  invalid_height: 'Wpisz wysokość: liczbę całkowitą, co najmniej 1.',
  invalid_color: 'Uzupełnij to pole (najwyżej 50 znaków).',
  invalid_material: 'Uzupełnij to pole (najwyżej 50 znaków).',
  invalid_kind: 'Wpisz najwyżej 50 znaków.',
};

/** Tekst błędu pola formularza dla kodu ze schematu. */
export function fieldMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return isApiErrorCode(code) ? (FIELD_MESSAGES[code] ?? 'Wpisz poprawną wartość.') : code;
}

/** To, co widzi odwiedzający po nieudanym żądaniu: znany komunikat albo ogólny, bez szczegółów. */
export function messageFor(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code && KNOWN_MESSAGES[err.code]) return KNOWN_MESSAGES[err.code]!;
    if (err.status === 0) {
      return 'Coś poszło nie tak (błąd sieci). Sprawdź wartości i spróbuj ponownie.';
    }
    return `Coś poszło nie tak (HTTP ${err.status}). Sprawdź wartości i spróbuj ponownie.`;
  }
  return 'Coś poszło nie tak (błąd sieci). Sprawdź wartości i spróbuj ponownie.';
}
