import fs from 'node:fs';
import { HttpError, contentType } from './http.js';

export const EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

const SNIFF_BYTES = 4096;
const SVG_START =
  /^\s*(?:<\?xml[\s\S]*?\?>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE[\s\S]*?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i;

// The type is decided from the content, never from the file name.
export function sniffImageType(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1'))) return 'image/gif';
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buf.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  let text = buf.subarray(0, SNIFF_BYTES).toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (SVG_START.test(text)) return 'image/svg+xml';
  return null;
}

// Streams the request body into `tmpPath`, enforcing size and type while it arrives.
// Resolves with { type, size }. The temp file is removed on every failure.
export function receiveUpload(req, { maxBytes, tmpPath }) {
  const declared = contentType(req);
  if (!(declared in EXTENSIONS)) {
    return Promise.reject(new HttpError(415, 'unsupported_type'));
  }
  const length = req.headers['content-length'];
  if (length !== undefined && Number(length) > maxBytes) {
    return Promise.reject(new HttpError(413, 'too_large'));
  }

  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(tmpPath, { flags: 'wx', mode: 0o600 });
    let total = 0;
    let head = [];
    let headLength = 0;
    let type = null;
    let settled = false;

    const detach = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', fail);
      req.off('close', onClose);
    };
    function fail(err) {
      if (settled) return;
      settled = true;
      detach();
      req.pause();
      // The file may still be opening: remove it only once the stream is fully closed.
      out.once('close', () => fs.rm(tmpPath, { force: true }, () => reject(err)));
      out.destroy();
    }
    const decide = () => {
      const buf = Buffer.concat(head);
      head = null;
      type = sniffImageType(buf);
      if (type !== declared) {
        fail(new HttpError(415, 'unsupported_type'));
        return false;
      }
      out.write(buf);
      return true;
    };
    function onData(chunk) {
      total += chunk.length;
      if (total > maxBytes) return fail(new HttpError(413, 'too_large'));
      if (type === null && head) {
        head.push(chunk);
        headLength += chunk.length;
        if (headLength >= SNIFF_BYTES) decide();
        return undefined;
      }
      if (!out.write(chunk)) {
        req.pause();
        out.once('drain', () => req.resume());
      }
      return undefined;
    }
    function onEnd() {
      if (settled) return;
      if (total === 0) return fail(new HttpError(400, 'empty_file'));
      if (head && !decide()) return undefined;
      out.end(() => {
        if (settled) return;
        settled = true;
        detach();
        resolve({ type, size: total, tmpPath });
      });
      return undefined;
    }
    function onClose() {
      if (!req.complete) fail(new HttpError(400, 'aborted'));
    }
    out.on('error', fail);
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', fail);
    req.on('close', onClose);
  });
}

// Uploaded images are served as inert, immutable files. The sandbox policy stops an SVG
// opened directly from running script, and nosniff stops type confusion.
export function sendImage(req, res, { filePath, type, id }) {
  const etag = `"${id}"`;
  const headers = {
    'Content-Type': type,
    'Cache-Control': 'public, max-age=31536000, immutable',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    'Cross-Origin-Resource-Policy': 'same-origin',
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  let size;
  try {
    size = fs.statSync(filePath).size;
  } catch {
    throw new HttpError(404, 'not_found');
  }
  res.writeHead(200, { ...headers, 'Content-Length': size });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}
