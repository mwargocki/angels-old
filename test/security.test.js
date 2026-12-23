import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Client, EVIL_SVG, PASSWORD, PNG, loggedIn, startServer } from './helpers.js';

describe('security', () => {
  let server;
  before(async () => {
    server = await startServer();
  });
  after(async () => {
    await server.stop();
    await server.cleanup();
  });

  it('lets guests read but refuses every change with 401', async () => {
    const guest = new Client(server.base);
    assert.equal((await guest.get('/api/angels')).status, 200);
    const [first] = (await guest.get('/api/angels')).data;
    const attempts = [
      ['POST', '/api/angels?height=1&color=a&material=b', { body: PNG, type: 'image/png' }],
      ['PUT', `/api/angels/${first.id}`, { json: { height: 5, color: 'x', material: 'y' } }],
      ['DELETE', `/api/angels/${first.id}`, {}],
      ['POST', `/api/angels/${first.id}/images`, { body: PNG, type: 'image/png' }],
      ['DELETE', `/api/angels/${first.id}/images/${first.images[0].id}`, {}],
      ['POST', '/api/logout', {}],
      ['PATCH', `/api/angels/${first.id}`, { json: {} }],
      ['POST', '/api/something-new', { json: {} }],
    ];
    for (const [method, url, options] of attempts) {
      assert.equal((await guest.request(method, url, options)).status, 401, `${method} ${url}`);
    }
    assert.equal((await guest.get('/api/angels')).data.length, 6, 'nothing changed');
  });

  it('refuses changes without a valid CSRF token with 403', async () => {
    const client = await loggedIn(server.base);
    const [first] = (await client.get('/api/angels')).data;
    const noToken = await client.request('DELETE', `/api/angels/${first.id}`, { csrf: false });
    assert.equal(noToken.status, 403);
    const wrong = await client.request('DELETE', `/api/angels/${first.id}`, { csrf: false, headers: { 'x-csrf-token': 'nope' } });
    assert.equal(wrong.status, 403);
    assert.equal((await client.get('/api/angels')).data.length, 6);
  });

  it('answers a wrong password and an unknown user identically', async () => {
    const a = await new Client(server.base).login('alice', 'wrong');
    const b = await new Client(server.base).login('nobody', 'wrong');
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.deepEqual(a.data, b.data);
  });

  it('sets a hardened session cookie and rotates the session id on every login', async () => {
    const one = new Client(server.base);
    const first = await one.login();
    assert.match(first.setCookie, /HttpOnly/);
    assert.match(first.setCookie, /SameSite=Lax/);
    assert.doesNotMatch(first.setCookie, /Secure/);
    const oldCookie = one.cookie;
    const second = await one.login();
    assert.notEqual(one.cookie, oldCookie);
    // the old session is gone
    const stale = new Client(server.base);
    stale.cookie = oldCookie;
    stale.csrf = first.data.csrfToken;
    assert.equal((await stale.request('POST', '/api/logout')).status, 401);
    assert.ok(second.data.csrfToken);
  });

  it('marks the cookie Secure behind a trusted HTTPS proxy only', async () => {
    const proxied = await startServer({ trustProxy: true });
    try {
      const plain = await new Client(proxied.base).login();
      assert.doesNotMatch(plain.setCookie, /Secure/);
      const res = await new Client(proxied.base).request('POST', '/api/login', {
        json: { username: 'alice', password: PASSWORD },
        headers: { 'x-forwarded-proto': 'https' },
      });
      assert.match(res.setCookie, /Secure/);
    } finally {
      await proxied.stop();
      await proxied.cleanup();
    }
    const untrusted = await startServer();
    try {
      const res = await new Client(untrusted.base).request('POST', '/api/login', {
        json: { username: 'alice', password: PASSWORD },
        headers: { 'x-forwarded-proto': 'https' },
      });
      assert.doesNotMatch(res.setCookie, /Secure/);
    } finally {
      await untrusted.stop();
      await untrusted.cleanup();
    }
  });

  it('invalidates the session on logout (a valid token no longer helps: 401)', async () => {
    const client = await loggedIn(server.base);
    const token = client.csrf;
    const cookie = client.cookie;
    assert.equal((await client.request('POST', '/api/logout')).status, 200);
    const ghost = new Client(server.base);
    ghost.cookie = cookie;
    ghost.csrf = token;
    const [first] = (await ghost.get('/api/angels')).data;
    assert.equal((await ghost.request('DELETE', `/api/angels/${first.id}`)).status, 401);
    assert.equal((await ghost.get('/api/session')).data.user, null);
  });

  it('accepts login only as JSON', async () => {
    const res = await fetch(`${server.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `username=alice&password=${encodeURIComponent(PASSWORD)}`,
    });
    assert.equal(res.status, 415);
    assert.equal(res.headers.get('set-cookie'), null);
    const text = await fetch(`${server.base}/api/login`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ username: 'alice', password: PASSWORD }),
    });
    assert.equal(text.status, 415);
  });

  it('serves uploaded SVG with headers that stop scripts, and caches photos for a long time', async () => {
    const client = await loggedIn(server.base);
    const created = await client.createAngel({}, EVIL_SVG, 'image/svg+xml');
    assert.equal(created.status, 201);
    const { id, images } = created.data;
    const res = await fetch(`${server.base}/api/angels/${id}/images/${images[0].id}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/svg+xml');
    assert.match(res.headers.get('content-security-policy'), /sandbox/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(res.headers.get('cache-control'), /max-age=31536000.*immutable/);
    const again = await fetch(`${server.base}/api/angels/${id}/images/${images[0].id}`, {
      headers: { 'if-none-match': res.headers.get('etag') },
    });
    assert.equal(again.status, 304);
  });

  it('treats another angel’s photo, bad ids and path tricks as not found', async () => {
    const client = await loggedIn(server.base);
    const [a, b] = (await client.get('/api/angels')).data;
    assert.equal((await client.get(`/api/angels/${a.id}/images/${b.images[0].id}`)).status, 404);
    assert.equal((await client.get(`/api/angels/${a.id}/images/..%2F..%2Fangels.db`)).status, 404);
    assert.equal((await client.get('/api/angels/not-a-uuid/images/x')).status, 404);
    assert.equal((await client.request('DELETE', `/api/angels/${a.id}/images/${b.images[0].id}`)).status, 404);
    for (const url of ['/angels.db', '/images/x', '/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/data/angels.db']) {
      const res = await fetch(server.base + url);
      assert.ok([400, 404].includes(res.status), `${url} -> ${res.status}`);
    }
  });

  it('never exposes the data directory or sources', async () => {
    for (const url of ['/server.js', '/src/app.js', '/package.json', '/tmp/', '/data/angels.db']) {
      assert.equal((await fetch(server.base + url)).status, 404, url);
    }
  });

  it('sends a restrictive CSP with the page', async () => {
    const res = await fetch(`${server.base}/`);
    assert.equal(res.status, 200);
    const csp = res.headers.get('content-security-policy');
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /script-src 'self'/);
    assert.equal((await fetch(`${server.base}/angels`)).status, 200);
  });
});

describe('login rate limit', () => {
  it('blocks after 5 failures, even with the correct password', async () => {
    const server = await startServer();
    try {
      const client = new Client(server.base);
      for (let i = 0; i < 5; i += 1) assert.equal((await client.login('alice', `bad${i}`)).status, 401);
      const blocked = await client.login('alice', PASSWORD);
      assert.equal(blocked.status, 429);
      assert.ok(blocked.headers.get('retry-after'));
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('counts parallel guesses too', async () => {
    const server = await startServer();
    try {
      const results = await Promise.all(Array.from({ length: 12 }, (_, i) => new Client(server.base).login('alice', `bad${i}`)));
      const statuses = results.map((r) => r.status);
      assert.equal(statuses.filter((s) => s === 401).length, 5);
      assert.equal(statuses.filter((s) => s === 429).length, 7);
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('is not used up by requests that are not valid logins', async () => {
    const server = await startServer();
    try {
      for (let i = 0; i < 8; i += 1) {
        await fetch(`${server.base}/api/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: 'username=alice&password=x',
        });
      }
      assert.equal((await new Client(server.base).login()).status, 200);
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('only trusts forwarding headers when a proxy is configured', async () => {
    const server = await startServer();
    try {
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
      assert.equal(res.status, 429, 'spoofed header must not give a fresh budget');
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });
});

describe('sessions', () => {
  it('expire after inactivity', async () => {
    const server = await startServer({ sessionTtlMs: 150 });
    try {
      const client = await loggedIn(server.base);
      assert.equal((await client.get('/api/session')).data.user, 'alice');
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.equal((await client.get('/api/session')).data.user, null);
      const [first] = (await client.get('/api/angels')).data;
      assert.equal((await client.request('DELETE', `/api/angels/${first.id}`)).status, 401);
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('are extended by activity', async () => {
    const server = await startServer({ sessionTtlMs: 400 });
    try {
      const client = await loggedIn(server.base);
      for (let i = 0; i < 4; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        assert.equal((await client.get('/api/session')).data.user, 'alice');
      }
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('end when the server forgets them', async () => {
    const server = await startServer();
    try {
      const client = await loggedIn(server.base);
      server.app.sessions.clear();
      const [first] = (await client.get('/api/angels')).data;
      assert.equal((await client.request('DELETE', `/api/angels/${first.id}`)).status, 401);
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('give nobody access when no accounts are configured', async () => {
    const server = await startServer({ usersInline: '' });
    try {
      assert.equal((await new Client(server.base).login()).status, 401);
      assert.equal((await new Client(server.base).get('/api/angels')).status, 200);
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });

  it('never accept a damaged hash entry', async () => {
    const server = await startServer({ usersInline: 'eve:scrypt$32768$8$3$AAAA$ scrub:pbkdf2-sha256$1$$ x:garbage mal:scrypt$32768$8$3$$' });
    try {
      // Stay under the 5-attempt limit: four users plus one empty-password try.
      for (const user of ['eve', 'scrub', 'x', 'mal']) {
        assert.equal((await new Client(server.base).login(user, 'anything')).status, 401, user);
      }
      assert.equal((await new Client(server.base).login('scrub', '')).status, 401);
    } finally {
      await server.stop();
      await server.cleanup();
    }
  });
});
