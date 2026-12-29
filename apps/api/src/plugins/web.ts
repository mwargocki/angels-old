import fastifyStatic from '@fastify/static';
import type { FastifyPluginAsync } from 'fastify';
import { PAGE_CSP } from './security-headers';

/**
 * Serwuje zbudowany frontend (SPA). Strona jest dostępna pod `/`, `/angels` i `/angels/`,
 * a pliki z `assets/` mają w nazwie hash, więc można je cache'ować na zawsze.
 */
export const webPlugin: FastifyPluginAsync<{ distDir: string }> = async (app, { distDir }) => {
  await app.register(fastifyStatic, {
    root: distDir,
    index: false,
    // Trasy powstają dla istniejących plików, więc ścieżki spoza katalogu nie są w ogóle osiągalne.
    wildcard: false,
    cacheControl: false,
    setHeaders(reply, filePath) {
      reply.header(
        'Cache-Control',
        filePath.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
      if (filePath.endsWith('.html')) reply.header('Content-Security-Policy', PAGE_CSP);
    },
  });

  for (const url of ['/', '/angels', '/angels/']) {
    app.get(url, (_request, reply) => reply.sendFile('index.html'));
  }
};
