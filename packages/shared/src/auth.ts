import { z } from 'zod';

export const loginInputSchema = z.object({
  username: z.string(),
  password: z.string(),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

/** Limity, o których serwer informuje klienta (żeby sprawdzał pliki przed wysłaniem). */
export const limitsSchema = z.object({
  maxPhotos: z.number().int().positive(),
  maxPhotoBytes: z.number().int().positive(),
});
export type Limits = z.infer<typeof limitsSchema>;

/** `GET /api/session`. Gość ma `user` i `csrfToken` równe null. */
export const sessionSchema = z.object({
  user: z.string().nullable(),
  csrfToken: z.string().nullable(),
  limits: limitsSchema,
});
export type Session = z.infer<typeof sessionSchema>;

/** `POST /api/login`. */
export const loginResponseSchema = z.object({
  user: z.string(),
  csrfToken: z.string(),
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;
