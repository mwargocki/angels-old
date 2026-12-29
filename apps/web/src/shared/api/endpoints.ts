import type { AngelInput, LoginInput } from '@angels/shared';
import { angelListSchema, angelSchema, loginResponseSchema, sessionSchema } from '@angels/shared';
import { request } from './client';

export const imageUrl = (angelId: string, imageId: string): string =>
  `/api/angels/${angelId}/images/${imageId}`;

const fieldsQuery = ({ height, color, material, kind }: AngelInput): string =>
  new URLSearchParams({ height: String(height), color, material, kind }).toString();

/** Jedno miejsce, które zna adresy i kształty odpowiedzi API. */
export const api = {
  session: () => request('GET', '/api/session', { schema: sessionSchema }),
  login: (input: LoginInput) =>
    request('POST', '/api/login', { json: input, schema: loginResponseSchema }),
  logout: () => request('POST', '/api/logout'),

  list: () => request('GET', '/api/angels', { schema: angelListSchema }),
  create: (fields: AngelInput, file: File) =>
    request('POST', `/api/angels?${fieldsQuery(fields)}`, { body: file, schema: angelSchema }),
  update: (id: string, fields: AngelInput) =>
    request('PUT', `/api/angels/${id}`, { json: fields, schema: angelSchema }),
  remove: (id: string) => request('DELETE', `/api/angels/${id}`),
  addPhoto: (id: string, file: File) =>
    request('POST', `/api/angels/${id}/images`, { body: file, schema: angelSchema }),
  removePhoto: (id: string, imageId: string) =>
    request('DELETE', `/api/angels/${id}/images/${imageId}`, { schema: angelSchema }),
};
