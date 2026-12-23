import path from 'node:path';

export const MAX_PHOTOS = 12;
// The kinds of figure, in the order they are stored and shown.
export const KINDS = ['hanging', 'standing', 'magnet'];

const positive = (value, fallback) => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const flag = (value) => /^(1|true|yes|on)$/i.test(value ?? '');

export function configFromEnv(env = process.env) {
  return {
    host: env.HOST || '127.0.0.1',
    port: Math.trunc(positive(env.PORT, 3000)),
    dataDir: path.resolve(env.DATA_DIR || 'data'),
    maxPhotoBytes: Math.trunc(positive(env.MAX_PHOTO_MB, 5) * 1024 * 1024),
    sessionTtlMs: positive(env.SESSION_MINUTES, 30) * 60_000,
    cookieSecure: flag(env.COOKIE_SECURE),
    trustProxy: flag(env.TRUST_PROXY),
    usersFile: env.USERS_FILE || null,
    usersInline: env.ANGELS_USERS || '',
  };
}
