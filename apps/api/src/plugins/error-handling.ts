import type { ApiErrorCode } from '@angels/shared';
import { isApiErrorCode } from '@angels/shared';
import type { FastifyError } from 'fastify';
import fp from 'fastify-plugin';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from '../http/app-error';
import { discardBody } from '../http/request-utils';

interface ErrorResponse {
  status: number;
  code: ApiErrorCode;
  headers?: Record<string, string>;
}

const toPathRegex = (pattern: string) => new RegExp(`^${pattern.replace(/:\w+/g, '[^/]+')}/?$`);

/** Zamienia dowolny błąd na odpowiedź `{ error: <kod> }`. Błędy nieznane to 500. */
function toResponse(error: unknown): ErrorResponse {
  if (error instanceof AppError) {
    return { status: error.status, code: error.code, headers: error.headers };
  }

  if (hasZodFastifySchemaValidationErrors(error)) {
    // Zły identyfikator w ścieżce to "nie znaleziono", a błąd danych to kod z pola, którego dotyczy.
    if (error.validationContext === 'params') return { status: 404, code: 'not_found' };
    const message = error.validation[0]?.message;
    return { status: 400, code: isApiErrorCode(message) ? message : 'bad_request' };
  }

  const fastifyError = error as Partial<FastifyError>;
  switch (fastifyError.code) {
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
      return { status: 415, code: 'unsupported_media_type' };
    case 'FST_ERR_CTP_BODY_TOO_LARGE':
      return { status: 413, code: 'too_large' };
    case 'FST_ERR_CTP_EMPTY_JSON_BODY':
    case 'FST_ERR_CTP_INVALID_JSON_BODY':
      return { status: 400, code: 'bad_json' };
  }
  if (error instanceof SyntaxError) return { status: 400, code: 'bad_json' };
  if (
    typeof fastifyError.statusCode === 'number' &&
    fastifyError.statusCode >= 400 &&
    fastifyError.statusCode < 500
  ) {
    return { status: fastifyError.statusCode, code: 'bad_request' };
  }
  return { status: 500, code: 'internal_error' };
}

/** Obsługa błędów, 404/405 oraz `Cache-Control: no-store` dla odpowiedzi JSON. */
export const errorHandlingPlugin = fp(
  async (app) => {
    // Wzorce tras API: po nich odróżniamy "nie ma takiej ścieżki" (404) od "zła metoda" (405).
    const apiPatterns: RegExp[] = [];
    app.addHook('onRoute', (route) => {
      if (route.url.startsWith('/api/')) apiPatterns.push(toPathRegex(route.url));
    });

    app.setErrorHandler((error, request, reply) => {
      const response = toResponse(error);
      if (response.status >= 500) request.log.error({ err: error }, 'request failed');

      if (!request.raw.complete) {
        // Ciało odrzuconego żądania wciąż nadchodzi. Zbyt duży upload dosysamy, żeby klient
        // zobaczył 413. Przy innych odmowach zamykamy połączenie.
        if (response.status === 413) discardBody(request.raw);
        else reply.header('Connection', 'close');
      }

      return reply
        .status(response.status)
        .headers(response.headers ?? {})
        .send({ error: response.code });
    });

    app.setNotFoundHandler((request, reply) => {
      const pathname = request.url.split('?')[0] ?? '';
      const isRead = request.method === 'GET' || request.method === 'HEAD';
      const wrongMethod = pathname.startsWith('/api/')
        ? apiPatterns.some((pattern) => pattern.test(pathname))
        : !isRead;
      return reply
        .status(wrongMethod ? 405 : 404)
        .send({ error: wrongMethod ? 'method_not_allowed' : 'not_found' });
    });

    app.addHook('onSend', async (_request, reply, payload) => {
      const type = String(reply.getHeader('content-type') ?? '');
      if (type.startsWith('application/json') && !reply.hasHeader('cache-control')) {
        reply.header('Cache-Control', 'no-store');
      }
      return payload;
    });
  },
  { name: 'error-handling' },
);
