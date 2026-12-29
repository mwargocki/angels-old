import { z } from 'zod';
import { MAX_TEXT_LENGTH } from './constants';

// Reguły danych (PRD §5). Kod błędu jest komunikatem walidacji, dzięki temu API i formularze
// dostają ten sam, stabilny identyfikator (patrz errorCodeFromZod).

/** Znaki liczymy jako punkty kodowe, więc emoji to jeden znak, a nie kilka bajtów. */
const length = (text: string) => [...text].length;

/**
 * Wysokość w cm: dodatnia liczba całkowita. Z query stringu przychodzi jako tekst,
 * więc ciąg 1–15 cyfr (po przycięciu spacji) zamieniamy na liczbę.
 */
export const heightSchema = z.preprocess(
  (value) =>
    typeof value === 'string' && /^\d{1,15}$/.test(value.trim()) ? Number(value.trim()) : value,
  z
    .number({ error: 'invalid_height' })
    .int({ error: 'invalid_height' })
    .positive({ error: 'invalid_height' }),
);

/** Tekst wymagany: po przycięciu 1–50 znaków. */
const requiredText = (code: string) =>
  z
    .string({ error: code })
    .trim()
    .min(1, { error: code })
    .refine((text) => length(text) <= MAX_TEXT_LENGTH, { error: code });

export const colorSchema = requiredText('invalid_color');
export const materialSchema = requiredText('invalid_material');

/** Rodzaj jest opcjonalny: brak lub null daje pusty tekst, a niepusty ma do 50 znaków. */
export const kindSchema = z
  .string({ error: 'invalid_kind' })
  .trim()
  .refine((text) => length(text) <= MAX_TEXT_LENGTH, { error: 'invalid_kind' })
  .nullish()
  .transform((value) => value ?? '');

/** Dane figurki wysyłane przy tworzeniu i edycji. */
export const angelInputSchema = z.object({
  height: heightSchema,
  color: colorSchema,
  material: materialSchema,
  kind: kindSchema,
});

export type AngelInput = z.infer<typeof angelInputSchema>;
/** Kształt przed walidacją (np. wartości z formularza). */
export type AngelFormValues = z.input<typeof angelInputSchema>;

// ---- odpowiedzi API ----

/** Identyfikator w postaci UUID (ten sam wzorzec co dotychczas, bez sprawdzania wersji). */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const idSchema = z.string().regex(UUID_PATTERN);

export const angelImageSchema = z.object({ id: idSchema });
export type AngelImage = z.infer<typeof angelImageSchema>;

export const angelSchema = z.object({
  id: idSchema,
  height: z.number().int().positive(),
  color: z.string(),
  material: z.string(),
  kind: z.string(),
  images: z.array(angelImageSchema),
});
export type Angel = z.infer<typeof angelSchema>;

export const angelListSchema = z.array(angelSchema);
