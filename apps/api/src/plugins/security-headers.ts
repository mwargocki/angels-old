import fp from 'fastify-plugin';

/** CSP strony: wszystko tylko z własnego origin, bez inline script i style. */
export const PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** CSP dla wgranych zdjęć: nieaktywny plik, nawet SVG otwarty bezpośrednio nie uruchomi skryptu. */
export const IMAGE_CSP = "sandbox; default-src 'none'; style-src 'unsafe-inline'";

/** Nagłówki bezpieczeństwa dla każdej odpowiedzi. */
export const securityHeadersPlugin = fp(
  async (app) => {
    app.addHook('onRequest', async (_request, reply) => {
      reply
        .header('X-Content-Type-Options', 'nosniff')
        .header('Referrer-Policy', 'same-origin')
        .header('X-Frame-Options', 'DENY');
    });
  },
  { name: 'security-headers' },
);
