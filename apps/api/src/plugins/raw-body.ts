import type { FastifyInstance } from 'fastify';

/**
 * Pozwala trasom w tym kontekście odbierać ciało żądania jako surowy strumień (upload zdjęcia),
 * niezależnie od `Content-Type`. Typ i zawartość sprawdza dopiero `receiveUpload`.
 * Wołaj na instancji z `app.register(...)`, żeby nie wpłynąć na pozostałe trasy.
 */
export function allowRawBodies(app: FastifyInstance): void {
  app.addContentTypeParser('*', (_request, payload, done) => done(null, payload));
}
