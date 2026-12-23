import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';

export const PASSWORD = 'correct horse battery staple';
let passwordHash;

// Tiny but valid files of each type.
export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082', 'hex'),
]);
export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
export const GIF = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1');
export const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
export const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>');
export const EVIL_SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>document.title="pwned"</script><rect width="1" height="1"/></svg>',
);

export async function startServer(overrides = {}) {
  passwordHash ??= await hashPassword(PASSWORD);
  const dataDir = overrides.dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'angels-test-'));
  const config = {
    host: '127.0.0.1',
    port: 0,
    dataDir,
    maxPhotoBytes: 5 * 1024 * 1024,
    sessionTtlMs: 30 * 60_000,
    cookieSecure: false,
    trustProxy: false,
    usersFile: null,
    usersInline: `alice:${passwordHash} bob:${passwordHash}`,
    ...overrides,
  };
  const app = createApp(config);
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  return {
    app,
    base,
    dataDir,
    async stop() {
      await app.close();
    },
    async cleanup() {
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

// A minimal cookie-aware client.
export class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
    this.csrf = '';
  }

  async request(method, url, { json, body, type, headers = {}, csrf = true } = {}) {
    const h = { ...headers };
    if (this.cookie) h.cookie = this.cookie;
    if (csrf && this.csrf && method !== 'GET') h['x-csrf-token'] = this.csrf;
    let payload = body;
    if (json !== undefined) {
      h['content-type'] = 'application/json';
      payload = JSON.stringify(json);
    } else if (body !== undefined) {
      h['content-type'] = type || 'application/octet-stream';
    }
    const res = await fetch(this.base + url, { method, headers: h, body: payload, redirect: 'manual' });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0];
    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data, setCookie };
  }

  get(url, options) {
    return this.request('GET', url, options);
  }

  async login(username = 'alice', password = PASSWORD) {
    const res = await this.request('POST', '/api/login', { json: { username, password }, csrf: false });
    if (res.status === 200) this.csrf = res.data.csrfToken;
    return res;
  }

  createAngel(fields = {}, file = PNG, type = 'image/png') {
    const q = new URLSearchParams({ height: '20', color: 'gold', material: 'wood', ...fields });
    return this.request('POST', `/api/angels?${q}`, { body: file, type });
  }

  addPhoto(id, file = PNG, type = 'image/png') {
    return this.request('POST', `/api/angels/${id}/images`, { body: file, type });
  }
}

export async function loggedIn(base) {
  const client = new Client(base);
  const res = await client.login();
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  return client;
}
