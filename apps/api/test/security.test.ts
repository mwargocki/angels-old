import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestServer } from './helpers';
import { Client, EVIL_SVG, PASSWORD, PNG, loggedIn, startServer, withServer } from './helpers';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('bezpieczeństwo', () => {
  let server: TestServer;
  let webDir: string;
  beforeAll(async () => {
    // Prawdziwy zbudowany frontend nie jest tu potrzebny, wystarczy strona, której nagłówki sprawdzamy.
    webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-web-'));
    fs.writeFileSync(path.join(webDir, 'index.html'), '<!doctype html><title>Angels</title>');
    fs.mkdirSync(path.join(webDir, 'assets'));
    fs.writeFileSync(path.join(webDir, 'assets', 'app-abc123.js'), 'console.log(1)');
    server = await startServer({ webDistDir: webDir });
  });
  afterAll(async () => {
    await server.stop();
    server.cleanup();
    fs.rmSync(webDir, { recursive: true, force: true });
  });

  it('pozwala gościom czytać, ale każdą zmianę odrzuca kodem 401', async () => {
    const guest = new Client(server.base);
    expect((await guest.get('/api/angels')).status).toBe(200);
    const [first] = await guest.listAngels();
    const attempts: [string, string, Parameters<Client['request']>[2]][] = [
      ['POST', '/api/angels?height=1&color=a&material=b', { body: PNG, type: 'image/png' }],
      ['PUT', `/api/angels/${first!.id}`, { json: { height: 5, color: 'x', material: 'y' } }],
      ['DELETE', `/api/angels/${first!.id}`, {}],
      ['POST', `/api/angels/${first!.id}/images`, { body: PNG, type: 'image/png' }],
      ['DELETE', `/api/angels/${first!.id}/images/${first!.images[0]!.id}`, {}],
      ['POST', '/api/logout', {}],
      ['PATCH', `/api/angels/${first!.id}`, { json: {} }],
      ['POST', '/api/something-new', { json: {} }],
    ];
    for (const [method, url, options] of attempts) {
      expect((await guest.request(method, url, options)).status, `${method} ${url}`).toBe(401);
    }
    expect(await guest.listAngels()).toHaveLength(6);
  });

  it('odrzuca zmiany bez ważnego tokenu CSRF kodem 403', async () => {
    const client = await loggedIn(server.base);
    const [first] = await client.listAngels();
    const noToken = await client.request('DELETE', `/api/angels/${first!.id}`, { csrf: false });
    expect(noToken.status).toBe(403);
    const wrong = await client.request('DELETE', `/api/angels/${first!.id}`, {
      csrf: false,
      headers: { 'x-csrf-token': 'nope' },
    });
    expect(wrong.status).toBe(403);
    expect(await client.listAngels()).toHaveLength(6);
  });

  it('odpowiada tak samo na złe hasło i nieznanego użytkownika', async () => {
    const a = await new Client(server.base).login('alice', 'wrong');
    const b = await new Client(server.base).login('nobody', 'wrong');
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.data).toEqual(b.data);
  });

  it('ustawia utwardzone ciasteczko sesji i wymienia id sesji przy każdym logowaniu', async () => {
    const one = new Client(server.base);
    const first = await one.login();
    expect(first.setCookie).toMatch(/HttpOnly/);
    expect(first.setCookie).toMatch(/SameSite=Lax/);
    expect(first.setCookie).not.toMatch(/Secure/);
    const oldCookie = one.cookie;
    const second = await one.login();
    expect(one.cookie).not.toBe(oldCookie);

    // stara sesja już nie działa
    const stale = new Client(server.base);
    stale.cookie = oldCookie;
    stale.csrf = first.data.csrfToken;
    expect((await stale.request('POST', '/api/logout')).status).toBe(401);
    expect(second.data.csrfToken).toBeTruthy();
  });

  it('oznacza ciasteczko jako Secure tylko za zaufanym proxy HTTPS', async () => {
    await withServer({ trustProxy: true }, async (proxied) => {
      const plain = await new Client(proxied.base).login();
      expect(plain.setCookie).not.toMatch(/Secure/);
      const res = await new Client(proxied.base).request('POST', '/api/login', {
        json: { username: 'alice', password: PASSWORD },
        headers: { 'x-forwarded-proto': 'https' },
      });
      expect(res.setCookie).toMatch(/Secure/);
    });
    await withServer({}, async (untrusted) => {
      const res = await new Client(untrusted.base).request('POST', '/api/login', {
        json: { username: 'alice', password: PASSWORD },
        headers: { 'x-forwarded-proto': 'https' },
      });
      expect(res.setCookie).not.toMatch(/Secure/);
    });
  });

  it('unieważnia sesję przy wylogowaniu (ważny token już nie pomaga: 401)', async () => {
    const client = await loggedIn(server.base);
    const { csrf, cookie } = client;
    expect((await client.request('POST', '/api/logout')).status).toBe(200);
    const ghost = new Client(server.base);
    ghost.cookie = cookie;
    ghost.csrf = csrf;
    const [first] = await ghost.listAngels();
    expect((await ghost.request('DELETE', `/api/angels/${first!.id}`)).status).toBe(401);
    expect((await ghost.get('/api/session')).data.user).toBeNull();
  });

  it('przyjmuje logowanie tylko jako JSON', async () => {
    const form = await fetch(`${server.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `username=alice&password=${encodeURIComponent(PASSWORD)}`,
    });
    expect(form.status).toBe(415);
    expect(form.headers.get('set-cookie')).toBeNull();
    const text = await fetch(`${server.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ username: 'alice', password: PASSWORD }),
    });
    expect(text.status).toBe(415);
  });

  it('serwuje wgrane SVG z nagłówkami blokującymi skrypty i cache’uje zdjęcia na długo', async () => {
    const client = await loggedIn(server.base);
    const created = await client.createAngel({}, EVIL_SVG, 'image/svg+xml');
    expect(created.status).toBe(201);
    const { id, images } = created.data;
    const url = `${server.base}/api/angels/${id}/images/${images[0].id}`;
    const res = await fetch(url);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/svg+xml');
    expect(res.headers.get('content-security-policy')).toMatch(/sandbox/);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toMatch(/max-age=31536000.*immutable/);
    const again = await fetch(url, { headers: { 'if-none-match': res.headers.get('etag')! } });
    expect(again.status).toBe(304);
  });

  it('traktuje cudze zdjęcie, złe id i sztuczki ze ścieżką jako brak zasobu', async () => {
    const client = await loggedIn(server.base);
    const [a, b] = await client.listAngels();
    expect((await client.get(`/api/angels/${a!.id}/images/${b!.images[0]!.id}`)).status).toBe(404);
    expect((await client.get(`/api/angels/${a!.id}/images/..%2F..%2Fangels.db`)).status).toBe(404);
    expect((await client.get('/api/angels/not-a-uuid/images/x')).status).toBe(404);
    const foreign = await client.request(
      'DELETE',
      `/api/angels/${a!.id}/images/${b!.images[0]!.id}`,
    );
    expect(foreign.status).toBe(404);
    const traversal = [
      '/angels.db',
      '/images/x',
      '/../package.json',
      '/%2e%2e/package.json',
      '/..%2fpackage.json',
      '/data/angels.db',
    ];
    for (const url of traversal) {
      const res = await fetch(server.base + url);
      expect([400, 404], `${url} -> ${res.status}`).toContain(res.status);
    }
  });

  it('nie ujawnia katalogu danych ani źródeł', async () => {
    for (const url of ['/server.js', '/src/app.js', '/package.json', '/tmp/', '/data/angels.db']) {
      expect((await fetch(server.base + url)).status, url).toBe(404);
    }
  });

  it('wysyła restrykcyjne CSP razem ze stroną i serwuje ją pod /, /angels i /angels/', async () => {
    const res = await fetch(`${server.base}/`);
    expect(res.status).toBe(200);
    const csp = res.headers.get('content-security-policy')!;
    expect(csp).toMatch(/default-src 'self'/);
    expect(csp).toMatch(/script-src 'self'/);
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await fetch(`${server.base}/angels`)).status).toBe(200);
    expect((await fetch(`${server.base}/angels/`)).status).toBe(200);
  });

  it('cache’uje zasoby z hashem na zawsze, a stronę zawsze sprawdza', async () => {
    const asset = await fetch(`${server.base}/assets/app-abc123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toMatch(/immutable/);
    const page = await fetch(`${server.base}/`);
    expect(page.headers.get('cache-control')).toBe('no-cache');
  });

  it('odpowiada 405 na złą metodę i 404 na nieznaną ścieżkę (po sprawdzeniu sesji)', async () => {
    const client = await loggedIn(server.base);
    const [first] = await client.listAngels();
    expect((await client.request('PATCH', `/api/angels/${first!.id}`, { json: {} })).status).toBe(
      405,
    );
    expect((await client.request('POST', '/api/something-new', { json: {} })).status).toBe(404);
    expect((await client.get('/api/nope')).status).toBe(404);
    expect((await client.request('POST', '/')).status).toBe(405);
  });

  it('zwraca JSON z błędem i nagłówkiem no-store', async () => {
    const res = await new Client(server.base).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.data).toEqual({ error: 'not_found' });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('limit prób logowania', () => {
  it('blokuje po 5 porażkach, nawet z poprawnym hasłem', async () => {
    await withServer({}, async (server) => {
      const client = new Client(server.base);
      for (let i = 0; i < 5; i += 1) {
        expect((await client.login('alice', `bad${i}`)).status).toBe(401);
      }
      const blocked = await client.login('alice', PASSWORD);
      expect(blocked.status).toBe(429);
      expect(blocked.headers.get('retry-after')).toBeTruthy();
    });
  });

  it('liczy też równoległe zgadywanie', async () => {
    await withServer({}, async (server) => {
      const results = await Promise.all(
        Array.from({ length: 12 }, (_, i) => new Client(server.base).login('alice', `bad${i}`)),
      );
      const statuses = results.map((r) => r.status);
      expect(statuses.filter((s) => s === 401)).toHaveLength(5);
      expect(statuses.filter((s) => s === 429)).toHaveLength(7);
    });
  });

  it('nie wyczerpuje go żądaniami, które nie są poprawnym logowaniem', async () => {
    await withServer({}, async (server) => {
      for (let i = 0; i < 8; i += 1) {
        await fetch(`${server.base}/api/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: 'username=alice&password=x',
        });
      }
      expect((await new Client(server.base).login()).status).toBe(200);
    });
  });

  it('wierzy nagłówkom przekierowania tylko przy skonfigurowanym proxy', async () => {
    await withServer({}, async (server) => {
      for (let i = 0; i < 5; i += 1) {
        await new Client(server.base).request('POST', '/api/login', {
          json: { username: 'alice', password: 'bad' },
          headers: { 'x-forwarded-for': `10.0.0.${i}` },
        });
      }
      const res = await new Client(server.base).request('POST', '/api/login', {
        json: { username: 'alice', password: PASSWORD },
        headers: { 'x-forwarded-for': '10.9.9.9' },
      });
      expect(res.status, 'podrobiony nagłówek nie daje nowego limitu').toBe(429);
    });
  });
});

describe('sesje', () => {
  it('wygasają po bezczynności', async () => {
    await withServer({ sessionTtlMs: 150 }, async (server) => {
      const client = await loggedIn(server.base);
      expect((await client.get('/api/session')).data.user).toBe('alice');
      await sleep(300);
      expect((await client.get('/api/session')).data.user).toBeNull();
      const [first] = await client.listAngels();
      expect((await client.request('DELETE', `/api/angels/${first!.id}`)).status).toBe(401);
    });
  });

  it('są przedłużane aktywnością', async () => {
    await withServer({ sessionTtlMs: 400 }, async (server) => {
      const client = await loggedIn(server.base);
      for (let i = 0; i < 4; i += 1) {
        await sleep(200);
        expect((await client.get('/api/session')).data.user).toBe('alice');
      }
    });
  });

  it('kończą się, gdy serwer o nich zapomni', async () => {
    await withServer({}, async (server) => {
      const client = await loggedIn(server.base);
      server.app.sessions.clear();
      const [first] = await client.listAngels();
      expect((await client.request('DELETE', `/api/angels/${first!.id}`)).status).toBe(401);
    });
  });

  it('nikomu nie dają dostępu, gdy nie skonfigurowano kont', async () => {
    await withServer({ usersInline: '' }, async (server) => {
      expect((await new Client(server.base).login()).status).toBe(401);
      expect((await new Client(server.base).get('/api/angels')).status).toBe(200);
    });
  });

  it('nigdy nie przyjmują uszkodzonego wpisu z hashem', async () => {
    const damaged =
      'eve:scrypt$32768$8$3$AAAA$ scrub:pbkdf2-sha256$1$$ x:garbage mal:scrypt$32768$8$3$$';
    await withServer({ usersInline: damaged }, async (server) => {
      // Zostajemy pod limitem 5 prób: czterech użytkowników i jedna próba z pustym hasłem.
      for (const user of ['eve', 'scrub', 'x', 'mal']) {
        expect((await new Client(server.base).login(user, 'anything')).status, user).toBe(401);
      }
      expect((await new Client(server.base).login('scrub', '')).status).toBe(401);
    });
  });
});

describe('ciało żądania', () => {
  it('odpowiada kodem bad_json na uszkodzony JSON i too_large na zbyt duży', async () => {
    await withServer({}, async (server) => {
      const c = await loggedIn(server.base);
      const [first] = await c.listAngels();
      const broken = await c.request('PUT', `/api/angels/${first!.id}`, {
        body: '{"height": 1,',
        type: 'application/json',
      });
      expect(broken.status).toBe(400);
      expect(broken.data).toEqual({ error: 'bad_json' });

      const huge = await c.request('PUT', `/api/angels/${first!.id}`, {
        json: { height: 1, color: 'a'.repeat(20_000), material: 'b' },
      });
      expect(huge.status).toBe(413);
      expect(huge.data).toEqual({ error: 'too_large' });
    });
  });
});
