import { angelInputSchema, angelListSchema, angelSchema, idSchema } from '@angels/shared';
import type { FastifyPluginAsyncZod, ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { allowRawBodies } from '../../plugins/raw-body';
import type { ImageStorage } from '../images/image-storage';
import { receiveUpload } from '../images/upload';
import type { AngelService } from './angel.service';

export interface AngelRoutesOptions {
  service: AngelService;
  storage: ImageStorage;
  maxPhotoBytes: number;
}

const idParams = z.object({ id: idSchema });

export const angelRoutes: FastifyPluginAsyncZod<AngelRoutesOptions> = async (app, options) => {
  const { service, storage, maxPhotoBytes } = options;

  app.get('/api/angels', { schema: { response: { 200: angelListSchema } } }, async () =>
    service.list(),
  );

  app.put(
    '/api/angels/:id',
    { schema: { params: idParams, body: angelInputSchema, response: { 200: angelSchema } } },
    async (request) => service.update(request.params.id, request.body),
  );

  app.delete('/api/angels/:id', { schema: { params: idParams } }, async (request, reply) => {
    service.remove(request.params.id);
    return reply.status(204).header('Cache-Control', 'no-store').send();
  });

  // Tworzenie przyjmuje zdjęcie jako surowe ciało, a pola figurki jako parametry zapytania.
  await app.register(async (raw) => {
    allowRawBodies(raw);
    raw.withTypeProvider<ZodTypeProvider>().post(
      '/api/angels',
      {
        bodyLimit: maxPhotoBytes,
        schema: { querystring: angelInputSchema, response: { 201: angelSchema } },
      },
      async (request, reply) => {
        const upload = await receiveUpload(request.raw, {
          maxBytes: maxPhotoBytes,
          tmpPath: storage.tmpFile(),
        });
        return reply.status(201).send(service.create(request.query, upload));
      },
    );
  });
};
