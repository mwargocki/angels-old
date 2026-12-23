export class HttpError extends Error {
  constructor(status, code, headers = {}) {
    super(code || String(status));
    this.status = status;
    this.code = code || null;
    this.headers = headers;
  }
}

export function sendJson(res, status, body, headers = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

export function parseCookies(header = '') {
  const cookies = new Map();
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) cookies.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
  }
  return cookies;
}

// The address used for rate limiting. Forwarding headers are only believed when the
// operator declared a trusted proxy; then the right-most entry is the one the proxy added.
export function clientIp(req, trustProxy) {
  if (trustProxy) {
    const forwarded = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (forwarded.length) return forwarded[forwarded.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

// Reads a small body. On overflow it pauses the request instead of destroying it, so
// the socket survives long enough to deliver the 413 response.
export function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const cleanup = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      req.off('close', onClose);
    };
    const onData = (chunk) => {
      size += chunk.length;
      if (size > limit) {
        cleanup();
        req.pause();
        reject(new HttpError(413, 'too_large'));
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      cleanup();
      resolve(Buffer.concat(chunks));
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      if (!req.complete) {
        cleanup();
        reject(new HttpError(400, 'aborted'));
      }
    };
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('close', onClose);
  });
}

// After refusing an oversized upload, read and drop the rest of it so the client can
// finish sending and receive the 413 instead of a reset connection. Past `limit` bytes
// the connection is cut.
export function discardBody(req, limit = 64 * 1024 * 1024) {
  let seen = 0;
  req.on('data', (chunk) => {
    seen += chunk.length;
    if (seen > limit) req.destroy();
  });
  req.resume();
}

export function contentType(req) {
  return String(req.headers['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
}

export async function readJson(req, limit = 16 * 1024) {
  // JSON only: a cross-site HTML form cannot send this content type without CORS.
  if (contentType(req) !== 'application/json') throw new HttpError(415, 'unsupported_media_type');
  const raw = await readBody(req, limit);
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}
