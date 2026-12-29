import type { ApiErrorCode } from '@angels/shared';
import { apiErrorSchema } from '@angels/shared';
import type { ZodType } from 'zod';

/** Błąd odpowiedzi API: status HTTP i, jeśli serwer go podał, kod błędu. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | null,
  ) {
    super(code ?? `HTTP ${status}`);
    this.name = 'ApiError';
  }
}

let csrfToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

/** Token CSRF z sesji. Dołączamy go do każdego żądania zmieniającego dane. */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

/** Wołane, gdy zmiana została odrzucona, bo sesja już nie istnieje (401). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

interface RequestOptions<T> {
  /** Ciało JSON. */
  json?: unknown;
  /** Surowe ciało (zdjęcie) z jego typem w nagłówku. */
  body?: Blob;
  /** Schemat, według którego sprawdzamy odpowiedź. */
  schema?: ZodType<T>;
}

export async function request<T = void>(
  method: string,
  url: string,
  { json, body, schema }: RequestOptions<T> = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (csrfToken && method !== 'GET') headers['X-CSRF-Token'] = csrfToken;

  let payload: BodyInit | undefined;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(json);
  } else if (body !== undefined) {
    headers['Content-Type'] = body.type || 'application/octet-stream';
    payload = body;
  }

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: payload, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, null);
  }

  if (!res.ok) {
    let code: ApiErrorCode | null = null;
    try {
      const parsed = apiErrorSchema.safeParse(await res.json());
      if (parsed.success) code = parsed.data.error;
    } catch {
      // brak ciała JSON: zgłaszamy sam status
    }
    // Odrzucona zmiana z powodu braku sesji odsyła użytkownika do logowania.
    if (res.status === 401 && url !== '/api/login') unauthorizedHandler?.();
    throw new ApiError(res.status, code);
  }

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json();
  if (!schema) return data as T;
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError(res.status, null);
  return parsed.data;
}
