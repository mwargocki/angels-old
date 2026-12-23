import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DUMMY_HASH, LoginLimiter, SessionStore, loadUsers, safeEqual, verifyPassword } from './auth.js';
import { KINDS, MAX_PHOTOS } from './config.js';
import { HttpError, clientIp, discardBody, parseCookies, readJson, sendJson } from './http.js';
import { receiveUpload, sendImage } from './images.js';
import { seedIfFirstRun } from './seed.js';
import { Store } from './store.js';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const COOKIE = 'sid';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const PAGE_CSP = [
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

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};

// ---- data rules (section 5) -------------------------------------------------------

function parseHeight(value) {
  let n = value;
  if (typeof value === 'string' && /^\d{1,15}$/.test(value.trim())) n = Number(value.trim());
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0) throw new HttpError(400, 'invalid_height');
  return n;
}

function parseText(value, code) {
  if (typeof value !== 'string') throw new HttpError(400, code);
  const text = value.trim();
  if (text === '' || [...text].length > 50) throw new HttpError(400, code);
  return text;
}

// Optional: none, one or several of the allowed kinds. Accepts an array (JSON) or
// a comma separated string (query). The result is deduplicated and in canonical order.
function parseKinds(value) {
  if (value === undefined || value === null || value === '') return [];
  const list = typeof value === 'string' ? value.split(',') : value;
  if (!Array.isArray(list) || !list.every((kind) => KINDS.includes(kind))) throw new HttpError(400, 'invalid_kinds');
  return KINDS.filter((kind) => list.includes(kind));
}

function parseFields(source) {
  return {
    height: parseHeight(source?.height),
    color: parseText(source?.color, 'invalid_color'),
    material: parseText(source?.material, 'invalid_material'),
    kinds: parseKinds(source?.kinds),
  };
}

// ---- app ------------------------------------------------------------------------------

export function createApp(config) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const store = new Store(config.dataDir);
  seedIfFirstRun(store);

  const users = loadUsers(config);
  const sessions = new SessionStore({ ttlMs: config.sessionTtlMs });
  const limiter = new LoginLimiter();

  const sweeper = setInterval(() => {
    sessions.sweep();
    limiter.sweep();
  }, 60_000);
  sweeper.unref();

  const isHttps = (req) => config.cookieSecure || (config.trustProxy && req.headers['x-forwarded-proto'] === 'https');

  const sessionCookie = (req, value, maxAge) =>
    [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', maxAge === undefined ? '' : `Max-Age=${maxAge}`, isHttps(req) ? 'Secure' : '']
      .filter(Boolean)
      .join('; ');

  // ---- API handlers; `ctx.session` is set for every non-public mutating route ----

  const handlers = {
    session(ctx) {
      const { session } = ctx;
      sendJson(ctx.res, 200, {
        user: session ? session.user : null,
        csrfToken: session ? session.csrf : null,
        limits: { maxPhotos: MAX_PHOTOS, maxPhotoBytes: config.maxPhotoBytes },
      });
    },

    async login(ctx) {
      const { req, res } = ctx;
      // Malformed or cross-site requests are rejected before they can use up an attempt.
      const body = await readJson(req);
      const ip = clientIp(req, config.trustProxy);
      const attempt = limiter.acquire(ip);
      if (!attempt) throw new HttpError(429, 'rate_limited', { 'Retry-After': '300' });

      const username = typeof body?.username === 'string' ? body.username : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      const known = users.has(username);
      const valid = await verifyPassword(password, known ? users.get(username) : DUMMY_HASH);
      if (!known || !valid) throw new HttpError(401, 'invalid_credentials');

      limiter.refund(ip, attempt);
      const previous = parseCookies(req.headers.cookie).get(COOKIE);
      if (previous) sessions.destroy(previous);
      const session = sessions.create(username);
      sendJson(res, 200, { user: session.user, csrfToken: session.csrf }, { 'Set-Cookie': sessionCookie(req, session.id) });
    },

    logout(ctx) {
      sessions.destroy(ctx.session.id);
      sendJson(ctx.res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(ctx.req, '', 0) });
    },

    list(ctx) {
      sendJson(ctx.res, 200, store.list());
    },

    async create(ctx) {
      const query = Object.fromEntries(ctx.url.searchParams);
      const fields = parseFields(query);
      const upload = await receiveUpload(ctx.req, { maxBytes: config.maxPhotoBytes, tmpPath: store.tmpFile() });
      sendJson(ctx.res, 201, store.create(fields, upload));
    },

    async update(ctx) {
      const fields = parseFields(await readJson(ctx.req));
      sendJson(ctx.res, 200, store.update(ctx.params.id, fields));
    },

    remove(ctx) {
      store.remove(ctx.params.id);
      ctx.res.writeHead(204, { 'Cache-Control': 'no-store' });
      ctx.res.end();
    },

    image(ctx) {
      const image = store.findImage(ctx.params.id, ctx.params.imageId);
      if (!image) throw new HttpError(404, 'not_found');
      sendImage(ctx.req, ctx.res, image);
    },

    async addImage(ctx) {
      const { id } = ctx.params;
      if (!store.get(id)) throw new HttpError(404, 'not_found');
      if (store.photoCount(id) >= MAX_PHOTOS) throw new HttpError(409, 'photo_limit');
      const upload = await receiveUpload(ctx.req, { maxBytes: config.maxPhotoBytes, tmpPath: store.tmpFile() });
      sendJson(ctx.res, 201, store.addImage(id, upload));
    },

    removeImage(ctx) {
      sendJson(ctx.res, 200, store.removeImage(ctx.params.id, ctx.params.imageId));
    },
  };

  const routes = [
    ['GET', '/api/session', handlers.session],
    ['POST', '/api/login', handlers.login, { public: true }],
    ['POST', '/api/logout', handlers.logout],
    ['GET', '/api/angels', handlers.list],
    ['POST', '/api/angels', handlers.create],
    ['PUT', '/api/angels/:id', handlers.update],
    ['DELETE', '/api/angels/:id', handlers.remove],
    ['GET', '/api/angels/:id/images/:imageId', handlers.image],
    ['POST', '/api/angels/:id/images', handlers.addImage],
    ['DELETE', '/api/angels/:id/images/:imageId', handlers.removeImage],
  ].map(([method, pattern, handler, options = {}]) => ({
    method,
    handler,
    options,
    regex: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
  }));

  function matchRoute(method, pathname) {
    let pathMatched = false;
    for (const route of routes) {
      const match = route.regex.exec(pathname);
      if (!match) continue;
      pathMatched = true;
      const verb = method === 'HEAD' ? 'GET' : method;
      if (route.method === verb) return { route, params: { ...match.groups } };
    }
    return { pathMatched };
  }

  // ---- static files ----

  function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'method_not_allowed');
    let relative = pathname;
    if (relative === '/' || relative === '/angels' || relative === '/angels/') relative = '/index.html';
    let decoded;
    try {
      decoded = decodeURIComponent(relative);
    } catch {
      throw new HttpError(400, 'bad_request');
    }
    if (decoded.includes('\0') || decoded.includes('\\')) throw new HttpError(404, 'not_found');
    const file = path.join(PUBLIC_DIR, path.normalize(decoded));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new HttpError(404, 'not_found');
    let stat;
    try {
      stat = fs.statSync(file);
    } catch {
      throw new HttpError(404, 'not_found');
    }
    if (!stat.isFile()) throw new HttpError(404, 'not_found');

    const ext = path.extname(file).toLowerCase();
    const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ETag: etag,
    };
    if (ext === '.html') headers['Content-Security-Policy'] = PAGE_CSP;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  }

  // ---- request pipeline ----

  async function handle(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');

    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      throw new HttpError(400, 'bad_request');
    }
    const pathname = url.pathname;
    const method = req.method;
    const isApi = pathname.startsWith('/api/');
    const { route, params, pathMatched } = isApi ? matchRoute(method, pathname) : {};

    const sid = parseCookies(req.headers.cookie).get(COOKIE);
    const session = sessions.get(sid);

    // Default deny: every request that is not a read needs a valid session and CSRF token,
    // whether or not a route exists for it. Only logging in is exempt.
    const isRead = method === 'GET' || method === 'HEAD';
    if (!isRead && !(route && route.options.public)) {
      if (!session) throw new HttpError(401, 'unauthorized');
      if (!safeEqual(req.headers['x-csrf-token'] || '', session.csrf)) throw new HttpError(403, 'csrf');
    }

    if (!isApi) return serveStatic(req, res, pathname);
    if (!route) throw new HttpError(pathMatched ? 405 : 404, pathMatched ? 'method_not_allowed' : 'not_found');
    if (params.id !== undefined && !UUID.test(params.id)) throw new HttpError(404, 'not_found');
    if (params.imageId !== undefined && !UUID.test(params.imageId)) throw new HttpError(404, 'not_found');
    return route.handler({ req, res, url, params, session });
  }

  function fail(req, res, err) {
    const known = err instanceof HttpError;
    if (!known) console.error(err);
    const status = known ? err.status : 500;
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const headers = known ? { ...err.headers } : {};
    if (!req.complete) {
      // The body of a rejected request is still arriving. A too-large upload is drained so the
      // client sees the 413; for any other refusal the connection is simply closed.
      if (status === 413) discardBody(req);
      else headers.Connection = 'close';
    }
    sendJson(res, status, { error: known && err.code ? err.code : 'internal_error' }, headers);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => fail(req, res, err));
  });

  return {
    server,
    store,
    sessions,
    users,
    close() {
      clearInterval(sweeper);
      return new Promise((resolve) => {
        server.close(() => {
          store.close();
          resolve();
        });
        server.closeAllConnections();
      });
    },
  };
}
