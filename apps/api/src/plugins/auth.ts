import cookie from '@fastify/cookie';
import type { CookieSerializeOptions } from '@fastify/cookie';
import { CSRF_HEADER } from '@angels/shared';
import type { FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { AppError } from '../http/app-error';
import { isHttps } from '../http/request-utils';
import type { AuthService } from '../modules/auth/auth.service';
import type { Session } from '../modules/auth/session-store';
import { safeEqual } from '../modules/auth/session-store';

export const SESSION_COOKIE = 'sid';

declare module 'fastify' {
  interface FastifyRequest {
    /** Sesja zalogowanego użytkownika albo `null` dla gościa. */
    session: Session | null;
  }
  interface FastifyContextConfig {
    /** Trasa dostępna bez sesji (poza odczytem): tylko logowanie. */
    public?: boolean;
  }
}

export interface AuthPluginOptions {
  auth: AuthService;
  cookieSecure: boolean;
  trustProxy: boolean;
}

/** Atrybuty ciasteczka sesji. `Secure` tylko wtedy, gdy połączenie jest (lub wygląda na) HTTPS. */
export function sessionCookieOptions(
  request: FastifyRequest,
  { cookieSecure, trustProxy }: Pick<AuthPluginOptions, 'cookieSecure' | 'trustProxy'>,
): CookieSerializeOptions {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps(request.raw, { cookieSecure, trustProxy }),
  };
}

/**
 * Domyślne odrzucanie: każde żądanie inne niż odczyt wymaga ważnej sesji (401) i poprawnego
 * tokenu CSRF (403). Dzieje się to przed dopasowaniem trasy i przed odczytem ciała, więc dotyczy
 * także tras, które nie istnieją. Wyjątkiem jest tylko logowanie (`config.public`).
 */
export const authPlugin = fp<AuthPluginOptions>(
  async (app, { auth }) => {
    await app.register(cookie);
    app.decorateRequest('session', null);

    app.addHook('onRequest', async (request) => {
      request.session = auth.getSession(request.cookies[SESSION_COOKIE]);

      const isRead = request.method === 'GET' || request.method === 'HEAD';
      if (isRead || request.routeOptions.config?.public) return;

      if (!request.session) throw new AppError(401, 'unauthorized');
      const token = request.headers[CSRF_HEADER] ?? '';
      if (!safeEqual(token, request.session.csrf)) throw new AppError(403, 'csrf');
    });
  },
  { name: 'auth' },
);
