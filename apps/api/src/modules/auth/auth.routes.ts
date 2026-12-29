import { loginResponseSchema, sessionSchema } from '@angels/shared';
import type { Limits } from '@angels/shared';
import { z } from 'zod';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { clientIp } from '../../http/request-utils';
import { SESSION_COOKIE, sessionCookieOptions } from '../../plugins/auth';
import type { AuthService } from './auth.service';

export interface AuthRoutesOptions {
  auth: AuthService;
  limits: Limits;
  cookieSecure: boolean;
  trustProxy: boolean;
}

// Logowanie jest łagodne wobec złych typów: brakujące albo nietekstowe pola to puste teksty,
// czyli zwykłe nieudane logowanie (401), a nie osobny błąd.
const loginBody = z
  .object({ username: z.string().catch(''), password: z.string().catch('') })
  .catch({ username: '', password: '' });

export const authRoutes: FastifyPluginAsyncZod<AuthRoutesOptions> = async (app, options) => {
  const { auth, limits } = options;

  app.get('/api/session', { schema: { response: { 200: sessionSchema } } }, async (request) => ({
    user: request.session?.user ?? null,
    csrfToken: request.session?.csrf ?? null,
    limits,
  }));

  // Tylko JSON: formularz HTML z innej witryny nie wyśle takiego Content-Type bez CORS.
  app.post(
    '/api/login',
    { config: { public: true }, schema: { response: { 200: loginResponseSchema } } },
    async (request, reply) => {
      const { username, password } = loginBody.parse(request.body);
      const session = await auth.login({
        username,
        password,
        ip: clientIp(request.raw, options.trustProxy),
        previousSessionId: request.cookies[SESSION_COOKIE],
      });
      reply.setCookie(SESSION_COOKIE, session.id, sessionCookieOptions(request, options));
      return { user: session.user, csrfToken: session.csrf };
    },
  );

  app.post('/api/logout', async (request, reply) => {
    // Sesja jest tu zawsze ustawiona: bez niej zatrzymałby żądanie hook domyślnego odrzucania.
    if (request.session) auth.logout(request.session.id);
    reply.setCookie(SESSION_COOKIE, '', { ...sessionCookieOptions(request, options), maxAge: 0 });
    return { ok: true };
  });
};
