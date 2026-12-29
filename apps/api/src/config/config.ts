import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export interface Config {
  host: string;
  port: number;
  /** Katalog z `angels.db`, `images/` i `tmp/`. */
  dataDir: string;
  maxPhotoBytes: number;
  sessionTtlMs: number;
  cookieSecure: boolean;
  /** Czy wierzyć nagłówkom `X-Forwarded-*` (tylko za zaufanym proxy). */
  trustProxy: boolean;
  usersFile: string | null;
  /** Konta w postaci `login:hash`, oddzielone białymi znakami lub przecinkami. */
  usersInline: string;
  /** Zbudowany frontend do serwowania. `null` oznacza tryb samego API (frontend działa na Vite). */
  webDistDir: string | null;
  /** Katalog z migracjami Drizzle. */
  migrationsDir: string;
  logLevel: string;
}

// Zasada z dotychczasowej aplikacji: wartość niepoprawna albo niedodatnia daje domyślną.
const positive = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((value) => {
      const n = Number.parseFloat(value ?? '');
      return Number.isFinite(n) && n > 0 ? n : fallback;
    });

const flag = z
  .string()
  .optional()
  .transform((value) => /^(1|true|yes|on)$/i.test(value ?? ''));

const optionalText = z
  .string()
  .optional()
  .transform((value) => (value ? value : undefined));

const envSchema = z.object({
  HOST: optionalText,
  PORT: positive(3000),
  DATA_DIR: optionalText,
  MAX_PHOTO_MB: positive(5),
  SESSION_MINUTES: positive(30),
  COOKIE_SECURE: flag,
  TRUST_PROXY: flag,
  USERS_FILE: optionalText,
  ANGELS_USERS: z.string().optional(),
  WEB_DIST_DIR: optionalText,
  MIGRATIONS_DIR: optionalText,
  LOG_LEVEL: optionalText,
});

const here = path.dirname(fileURLToPath(import.meta.url));

/** Pierwszy istniejący katalog z listy kandydatów (ścieżki względem tego pliku). */
function firstExistingDir(candidates: string[]): string | null {
  for (const candidate of candidates) {
    const dir = path.resolve(here, candidate);
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) return dir;
  }
  return null;
}

// Kod działa z `src/config` (tsx, vitest) i ze zbudowanego `dist/`, więc głębokość się różni.
const defaultMigrationsDir = () =>
  firstExistingDir(['../../drizzle', '../drizzle']) ?? path.resolve(here, '../../drizzle');
const defaultWebDistDir = () => firstExistingDir(['../../../web/dist', '../../web/dist']);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.parse(env);
  return {
    host: parsed.HOST ?? '127.0.0.1',
    port: Math.trunc(parsed.PORT),
    // Domyślnie `data/` w miejscu, z którego uruchomiono pnpm (INIT_CWD, czyli korzeń repozytorium),
    // żeby `pnpm dev` z korzenia używał tego samego katalogu co poprzednia wersja aplikacji.
    dataDir: path.resolve(parsed.DATA_DIR ?? path.join(env.INIT_CWD ?? process.cwd(), 'data')),
    maxPhotoBytes: Math.trunc(parsed.MAX_PHOTO_MB * 1024 * 1024),
    sessionTtlMs: parsed.SESSION_MINUTES * 60_000,
    cookieSecure: parsed.COOKIE_SECURE,
    trustProxy: parsed.TRUST_PROXY,
    usersFile: parsed.USERS_FILE ?? null,
    usersInline: parsed.ANGELS_USERS ?? '',
    webDistDir: parsed.WEB_DIST_DIR ? path.resolve(parsed.WEB_DIST_DIR) : defaultWebDistDir(),
    migrationsDir: parsed.MIGRATIONS_DIR
      ? path.resolve(parsed.MIGRATIONS_DIR)
      : defaultMigrationsDir(),
    logLevel: parsed.LOG_LEVEL ?? 'info',
  };
}
