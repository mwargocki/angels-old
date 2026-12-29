import fs from 'node:fs';
import { angelSchema, idSchema } from '@angels/shared';
import type { FastifyPluginAsyncZod, ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AppError } from '../../http/app-error';
import { allowRawBodies } from '../../plugins/raw-body';
import { IMAGE_CSP } from '../../plugins/security-headers';
import type { AngelService } from '../angels/angel.service';
import type { ImageStorage } from './image-storage';
import { receiveUpload } from './upload';

export interface ImageRoutesOptions {
  service: AngelService;
  storage: ImageStorage;
  maxPhotoBytes: number;
}

const angelParams = z.object({ id: idSchema });
const imageParams = z.object({ id: idSchema, imageId: idSchema });

export const imageRoutes: FastifyPluginAsyncZod<ImageRoutesOptions> = async (app, options) => {
  const { service, storage, maxPhotoBytes } = options;

  // Wgrane obrazy są serwowane jako nieaktywne, niezmienne pliki: sandbox w CSP nie pozwala
  // otwartemu bezpośrednio SVG uruchomić skryptu, a nosniff blokuje pomyłkę typu.
  app.get(
    '/api/angels/:id/images/:imageId',
    { schema: { params: imageParams } },
    async (request, reply) => {
      const image = service.findImage(request.params.id, request.params.imageId);
      if (!image) throw new AppError(404, 'not_found');

      const etag = `"${image.id}"`;
      reply.headers({
        'Cache-Control': 'public, max-age=31536000, immutable',
        ETag: etag,
        'Content-Security-Policy': IMAGE_CSP,
        'Cross-Origin-Resource-Policy': 'same-origin',
      });
      reply.type(image.type);
      if (request.headers['if-none-match'] === etag) return reply.status(304).send();

      let size: number;
      try {
        size = fs.statSync(image.filePath).size;
      } catch {
        throw new AppError(404, 'not_found');
      }
      return reply.header('Content-Length', size).send(fs.createReadStream(image.filePath));
    },
  );

  app.delete(
    '/api/angels/:id/images/:imageId',
    { schema: { params: imageParams, response: { 200: angelSchema } } },
    async (request) => service.removeImage(request.params.id, request.params.imageId),
  );

  await app.register(async (raw) => {
    allowRawBodies(raw);
    raw.withTypeProvider<ZodTypeProvider>().post(
      '/api/angels/:id/images',
      {
        bodyLimit: maxPhotoBytes,
        schema: { params: angelParams, response: { 201: angelSchema } },
      },
      async (request, reply) => {
        // Najpierw sprawdzamy, czy zdjęcie w ogóle można dodać, żeby nie przyjmować zbędnego uploadu.
        service.assertCanAddImage(request.params.id);
        const upload = await receiveUpload(request.raw, {
          maxBytes: maxPhotoBytes,
          tmpPath: storage.tmpFile(),
        });
        return reply.status(201).send(service.addImage(request.params.id, upload));
      },
    );
  });
};
