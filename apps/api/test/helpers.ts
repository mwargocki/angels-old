import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Angel } from '@angels/shared';
import { buildApp } from '../src/app';
import type { App } from '../src/app';
import type { Config } from '../src/config/config';
import { loadConfig } from '../src/config/config';
import { hashPassword } from '../src/modules/auth/password';

export const PASSWORD = 'correct horse battery staple';
let passwordHash: string | undefined;

// Malutkie, ale poprawne pliki każdego typu.
export const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from(
    '0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082',
    'hex',
  ),
]);
export const JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9,
]);
export const GIF = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1');
export const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([4, 0, 0, 0]),
  Buffer.from('WEBPVP8 '),
]);
export const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>',
);
export const EVIL_SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg"><script>document.title="pwned"</script><rect width="1" height="1"/></svg>',
);

export interface TestServer {
  app: App;
  base: string;
  dataDir: string;
  stop(): Promise<void>;
  cleanup(): void;
}

/** Uruchamia prawdziwy serwer na losowym porcie, z tymczasowym katalogiem danych. */
export async function startServer(overrides: Partial<Config> = {}): Promise<TestServer> {
  passwordHash ??= await hashPassword(PASSWORD);
  const dataDir = overrides.dataDir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'angels-test-'));
  const config: Config = {
    ...loadConfig({}),
    host: '127.0.0.1',
    port: 0,
    dataDir,
    webDistDir: null,
    logLevel: 'silent',
    usersInline: `alice:${passwordHash} bob:${passwordHash}`,
    ...overrides,
  };
  const app = buildApp(config);
  await app.server.listen({ host: '127.0.0.1', port: 0 });
  const { port } = app.server.server.address() as AddressInfo;
  return {
    app,
    base: `http://127.0.0.1:${port}`,
    dataDir,
    stop: () => app.server.close(),
    cleanup: () => fs.rmSync(dataDir, { recursive: true, force: true }),
  };
}

/** Uruchamia serwer na czas jednego testu i zawsze sprząta, także po błędzie. */
export async function withServer(
  overrides: Partial<Config>,
  run: (server: TestServer) => Promise<void>,
): Promise<void> {
  const server = await startServer(overrides);
  try {
    await run(server);
  } finally {
    await server.stop();
    server.cleanup();
  }
}

interface RequestOptions {
  json?: unknown;
  body?: Buffer | string;
  type?: string;
  headers?: Record<string, string>;
  /** Czy dołączyć token CSRF (domyślnie tak, o ile klient go ma). */
  csrf?: boolean;
}

export interface Response {
  status: number;
  headers: Headers;
  // Testy odczytują dowolne pola odpowiedzi JSON.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  setCookie: string | null;
}

/** Prosty klient z ciasteczkami i tokenem CSRF. */
export class Client {
  cookie = '';
  csrf = '';

  constructor(readonly base: string) {}

  async request(method: string, url: string, options: RequestOptions = {}): Promise<Response> {
    const { json, body, type, headers = {}, csrf = true } = options;
    const requestHeaders: Record<string, string> = { ...headers };
    if (this.cookie) requestHeaders.cookie = this.cookie;
    if (csrf && this.csrf && method !== 'GET') requestHeaders['x-csrf-token'] = this.csrf;

    let payload: Buffer | string | undefined = body;
    if (json !== undefined) {
      requestHeaders['content-type'] = 'application/json';
      payload = JSON.stringify(json);
    } else if (body !== undefined) {
      requestHeaders['content-type'] = type ?? 'application/octet-stream';
    }

    const res = await fetch(this.base + url, {
      method,
      headers: requestHeaders,
      body: payload,
      redirect: 'manual',
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) this.cookie = setCookie.split(';')[0]!;
    const text = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data, setCookie };
  }

  get(url: string, options?: RequestOptions) {
    return this.request('GET', url, options);
  }

  async login(username = 'alice', password = PASSWORD) {
    const res = await this.request('POST', '/api/login', {
      json: { username, password },
      csrf: false,
    });
    if (res.status === 200) this.csrf = res.data.csrfToken;
    return res;
  }

  createAngel(fields: Record<string, string> = {}, file: Buffer = PNG, type = 'image/png') {
    const query = new URLSearchParams({ height: '20', color: 'gold', material: 'wood', ...fields });
    return this.request('POST', `/api/angels?${query}`, { body: file, type });
  }

  addPhoto(id: string, file: Buffer = PNG, type = 'image/png') {
    return this.request('POST', `/api/angels/${id}/images`, { body: file, type });
  }

  async listAngels(): Promise<Angel[]> {
    return (await this.get('/api/angels')).data;
  }
}

export async function loggedIn(base: string): Promise<Client> {
  const client = new Client(base);
  const res = await client.login();
  if (res.status !== 200) throw new Error(`logowanie nie powiodło się: ${res.status}`);
  return client;
}
