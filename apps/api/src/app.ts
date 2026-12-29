import fs from 'node:fs';
import path from 'node:path';
import { MAX_PHOTOS } from '@angels/shared';
import Fastify from 'fastify';
import type { FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import type { Config } from './config/config';
import { openDatabase } from './db/client';
import { AngelService } from './modules/angels/angel.service';
import { angelRoutes } from './modules/angels/angels.routes';
import {
  DrizzleAngelRepository,
  DrizzleMetaRepository,
} from './modules/angels/drizzle-angel.repository';
import { AuthService } from './modules/auth/auth.service';
import { authRoutes } from './modules/auth/auth.routes';
import { LoginLimiter } from './modules/auth/login-limiter';
import { SessionStore } from './modules/auth/session-store';
import { loadUsers } from './modules/auth/users';
import { ImageStorage } from './modules/images/image-storage';
import { imageRoutes } from './modules/images/images.routes';
import { authPlugin } from './plugins/auth';
import { errorHandlingPlugin } from './plugins/error-handling';
import { securityHeadersPlugin } from './plugins/security-headers';
import { webPlugin } from './plugins/web';
import { seedIfFirstRun } from './seed/seed';

export interface App {
  server: FastifyInstance;
  sessions: SessionStore;
  users: ReadonlyMap<string, string>;
}

/**
 * Korzeń kompozycji: tu powstają wszystkie obiekty i są łączone ze sobą. Reszta kodu dostaje
 * zależności jawnie (konstruktor albo opcje pluginu), więc łatwo ją testować osobno.
 */
export function buildApp(config: Config): App {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const storage = new ImageStorage(config.dataDir);
  const database = openDatabase(path.join(config.dataDir, 'angels.db'), config.migrationsDir);

  const angelRepository = new DrizzleAngelRepository(database.db);
  const metaRepository = new DrizzleMetaRepository(database.db);
  const angelService = new AngelService(angelRepository, storage, MAX_PHOTOS);
  seedIfFirstRun({ service: angelService, meta: metaRepository, storage });

  const users = loadUsers(config);
  const sessions = new SessionStore(config.sessionTtlMs);
  const limiter = new LoginLimiter();
  const auth = new AuthService(users, sessions, limiter);

  const server = Fastify({
    logger: config.logLevel === 'silent' ? false : { level: config.logLevel },
    // Dotyczy ciał JSON (logowanie, edycja). Uploady zdjęć mają własny limit na trasie.
    bodyLimit: 16 * 1024,
    forceCloseConnections: true,
  });
  // Fastify domyślnie przyjmuje też `text/plain`. To typ, który formularz HTML z obcej witryny
  // może wysłać bez CORS, więc ciała inne niż JSON (poza uploadem zdjęć) odrzucamy kodem 415.
  server.removeContentTypeParser('text/plain');
  server.setValidatorCompiler(validatorCompiler);
  server.setSerializerCompiler(serializerCompiler);

  const sweeper = setInterval(() => {
    sessions.sweep();
    limiter.sweep();
  }, 60_000);
  sweeper.unref();
  server.addHook('onClose', async () => {
    clearInterval(sweeper);
    database.close();
  });

  const { cookieSecure, trustProxy, maxPhotoBytes } = config;
  server.register(securityHeadersPlugin);
  server.register(errorHandlingPlugin);
  server.register(authPlugin, { auth, cookieSecure, trustProxy });
  server.register(authRoutes, {
    auth,
    limits: { maxPhotos: MAX_PHOTOS, maxPhotoBytes },
    cookieSecure,
    trustProxy,
  });
  server.register(angelRoutes, { service: angelService, storage, maxPhotoBytes });
  server.register(imageRoutes, { service: angelService, storage, maxPhotoBytes });
  if (config.webDistDir) server.register(webPlugin, { distDir: config.webDistDir });

  return { server, sessions, users };
}
