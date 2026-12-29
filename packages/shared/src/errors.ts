import type { ZodError } from 'zod';
import { z } from 'zod';

/** Kody błędów zwracane przez API w ciele odpowiedzi: `{ "error": "<kod>" }`. */
export const API_ERROR_CODES = [
  'bad_request',
  'bad_json',
  'aborted',
  'empty_file',
  'invalid_height',
  'invalid_color',
  'invalid_material',
  'invalid_kind',
  'invalid_credentials',
  'unauthorized',
  'csrf',
  'not_found',
  'method_not_allowed',
  'last_photo',
  'photo_limit',
  'too_large',
  'unsupported_media_type',
  'unsupported_type',
  'rate_limited',
  'internal_error',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z.object({ error: z.enum(API_ERROR_CODES) });
export type ApiError = z.infer<typeof apiErrorSchema>;

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value);
}

/**
 * Schematy walidacji używają kodu błędu jako komunikatu. Ta funkcja wyciąga kod
 * z pierwszego problemu, a gdy to nie jest znany kod, zwraca `fallback`.
 */
export function errorCodeFromZod(
  error: ZodError,
  fallback: ApiErrorCode = 'bad_request',
): ApiErrorCode {
  const message = error.issues[0]?.message;
  return isApiErrorCode(message) ? message : fallback;
}
