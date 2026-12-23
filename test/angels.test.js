import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, it } from 'node:test';
import { Client, GIF, JPEG, PNG, SVG, WEBP, loggedIn, startServer } from './helpers.js';

describe('angels', () => {
  let server;
  let client;
  before(async () => {
    server = await startServer();
    client = await loggedIn(server.base);
  });
  after(async () => {
    await server.stop();
    await server.cleanup();
  });

  const list = async () => (await client.get('/api/angels')).data;
  const imageFiles = () => fs.readdirSync(path.join(server.dataDir, 'images'));

  describe('starting data', () => {
    it('has the six starting figures with 3 photos each', async () => {
      const angels = await list();
      assert.deepEqual(
        angels.map((a) => [a.height, a.color, a.material]),
        [
          [180, 'gold', 'bronze'],
          [165, 'blue', 'porcelain'],
          [170, 'green', 'wood'],
          [175, 'red', 'glass'],
          [200, 'silver', 'marble'],
          [60, 'pink', 'plaster'],
        ],
      );
      assert.ok(angels.every((a) => a.images.length === 3));
    });
  });

  describe('data rules', () => {
    it('accepts a valid angel in every allowed image type', async () => {
      const types = [
        [PNG, 'image/png'],
        [JPEG, 'image/jpeg'],
        [GIF, 'image/gif'],
        [WEBP, 'image/webp'],
        [SVG, 'image/svg+xml'],
      ];
      for (const [file, type] of types) {
        const res = await client.createAngel({}, file, type);
        assert.equal(res.status, 201, type);
        await client.request('DELETE', `/api/angels/${res.data.id}`);
      }
    });

    it('rejects bad heights', async () => {
      for (const height of ['0', '-3', 'tall', '', '20.5', '1e3', ' ', '0x10']) {
        assert.equal((await client.createAngel({ height })).status, 400, JSON.stringify(height));
      }
      const noHeight = await client.request('POST', '/api/angels?color=a&material=b', { body: PNG, type: 'image/png' });
      assert.equal(noHeight.status, 400);
    });

    it('accepts a big height (no upper bound) and trims text', async () => {
      const res = await client.createAngel({ height: '99999', color: '  gold  ', material: ' wood ' });
      assert.equal(res.status, 201);
      assert.equal(res.data.height, 99999);
      assert.equal(res.data.color, 'gold');
      assert.equal(res.data.material, 'wood');
      await client.request('DELETE', `/api/angels/${res.data.id}`);
    });

    it('rejects empty, blank and too long colors and materials, counting characters not bytes', async () => {
      assert.equal((await client.createAngel({ color: '' })).status, 400);
      assert.equal((await client.createAngel({ color: '   ' })).status, 400);
      assert.equal((await client.createAngel({ material: '' })).status, 400);
      assert.equal((await client.createAngel({ color: 'a'.repeat(51) })).status, 400);
      assert.equal((await client.createAngel({ material: 'b'.repeat(51) })).status, 400);
      const fifty = await client.createAngel({ color: 'ż'.repeat(50), material: '😇'.repeat(50) });
      assert.equal(fifty.status, 201, '50 characters are fine even if they are many bytes');
      await client.request('DELETE', `/api/angels/${fifty.data.id}`);
    });

    it('rejects non-image files, wrong declared types, empty files and missing files', async () => {
      const before = await list();
      const text = await client.createAngel({}, Buffer.from('hello world'), 'text/plain');
      assert.equal(text.status, 415);
      assert.equal(text.data.error, 'unsupported_type');
      const disguised = await client.createAngel({}, Buffer.from('just text'), 'image/png');
      assert.equal(disguised.status, 415);
      const mismatch = await client.createAngel({}, JPEG, 'image/png');
      assert.equal(mismatch.status, 415);
      const html = await client.createAngel({}, Buffer.from('<html><script>alert(1)</script></html>'), 'image/svg+xml');
      assert.equal(html.status, 415);
      const empty = await client.createAngel({}, Buffer.alloc(0), 'image/png');
      assert.equal(empty.status, 400);
      const missing = await client.request('POST', '/api/angels?height=1&color=a&material=b');
      assert.equal(missing.status, 415);
      assert.equal((await list()).length, before.length, 'nothing saved');
    });

    it('rejects files over the limit with 413 and keeps no leftovers', async () => {
      const small = await startServer({ maxPhotoBytes: 1000 });
      try {
        const c = await loggedIn(small.base);
        const big = Buffer.concat([PNG, Buffer.alloc(2000)]);
        assert.equal((await c.createAngel({}, big)).status, 413);
        const chunked = await fetch(`${small.base}/api/angels?height=1&color=a&material=b`, {
          method: 'POST',
          headers: { cookie: c.cookie, 'x-csrf-token': c.csrf, 'content-type': 'image/png' },
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(PNG);
              controller.enqueue(new Uint8Array(2000));
              controller.close();
            },
          }),
          duplex: 'half',
        }).catch(() => ({ status: 0 }));
        assert.ok([413, 0].includes(chunked.status));
        assert.equal((await c.get('/api/angels')).data.length, 6);
        assert.equal(fs.readdirSync(path.join(small.dataDir, 'tmp')).length, 0);
      } finally {
        await small.stop();
        await small.cleanup();
      }
    });

    it('accepts a file of exactly 5 MB and rejects one byte more', async () => {
      const exact = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 - PNG.length)]);
      const ok = await client.createAngel({}, exact);
      assert.equal(ok.status, 201);
      await client.request('DELETE', `/api/angels/${ok.data.id}`);
      const tooBig = Buffer.concat([exact, Buffer.alloc(1)]);
      assert.equal((await client.createAngel({}, tooBig)).status, 413);
    });
  });

  describe('photos', () => {
    it('keeps photo order, adds at the end and never renumbers after a delete', async () => {
      const created = await client.createAngel({ height: '20', color: 'gold', material: 'wood' });
      const id = created.data.id;
      for (const [file, type] of [[JPEG, 'image/jpeg'], [GIF, 'image/gif'], [WEBP, 'image/webp']]) {
        assert.equal((await client.addPhoto(id, file, type)).status, 201);
      }
      const four = (await client.get('/api/angels')).data.find((a) => a.id === id);
      assert.equal(four.images.length, 4);
      const types = [];
      for (const image of four.images) {
        types.push((await fetch(`${server.base}/api/angels/${id}/images/${image.id}`)).headers.get('content-type'));
      }
      assert.deepEqual(types, ['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

      const removed = await client.request('DELETE', `/api/angels/${id}/images/${four.images[1].id}`);
      assert.equal(removed.status, 200);
      assert.deepEqual(
        removed.data.images.map((i) => i.id),
        [four.images[0].id, four.images[2].id, four.images[3].id],
      );
      const added = await client.addPhoto(id, SVG, 'image/svg+xml');
      assert.deepEqual(added.data.images.slice(0, 3).map((i) => i.id), removed.data.images.map((i) => i.id));
      assert.equal(added.data.images.length, 4);
      await client.request('DELETE', `/api/angels/${id}`);
    });

    it('allows at most 12 photos', async () => {
      const created = await client.createAngel();
      const id = created.data.id;
      for (let i = 1; i < 12; i += 1) assert.equal((await client.addPhoto(id)).status, 201);
      const over = await client.addPhoto(id);
      assert.equal(over.status, 409);
      assert.equal(over.data.error, 'photo_limit');
      assert.equal((await client.get('/api/angels')).data.find((a) => a.id === id).images.length, 12);
      await client.request('DELETE', `/api/angels/${id}`);
    });

    it('keeps at least one photo', async () => {
      const created = await client.createAngel();
      const res = await client.request('DELETE', `/api/angels/${created.data.id}/images/${created.data.images[0].id}`);
      assert.equal(res.status, 409);
      assert.equal(res.data.error, 'last_photo');
      await client.request('DELETE', `/api/angels/${created.data.id}`);
    });

    it('rejects a bad photo for an existing angel without changing it', async () => {
      const created = await client.createAngel();
      const bad = await client.addPhoto(created.data.id, Buffer.from('nope'), 'image/png');
      assert.equal(bad.status, 415);
      const missing = await client.addPhoto('00000000-0000-4000-8000-000000000000');
      assert.equal(missing.status, 404);
      assert.equal((await client.get('/api/angels')).data.find((a) => a.id === created.data.id).images.length, 1);
      await client.request('DELETE', `/api/angels/${created.data.id}`);
    });
  });

  describe('editing and deleting', () => {
    it('updates properties and validates them like creation', async () => {
      const { data } = await client.createAngel();
      const ok = await client.request('PUT', `/api/angels/${data.id}`, { json: { height: 33, color: 'red', material: 'glass' } });
      assert.equal(ok.status, 200);
      assert.deepEqual([ok.data.height, ok.data.color, ok.data.material], [33, 'red', 'glass']);
      for (const bad of [
        { height: 0, color: 'a', material: 'b' },
        { height: 'x', color: 'a', material: 'b' },
        { height: 1.5, color: 'a', material: 'b' },
        { height: 1, color: '', material: 'b' },
        { height: 1, color: 'a', material: 'b'.repeat(51) },
        { color: 'a', material: 'b' },
      ]) {
        assert.equal((await client.request('PUT', `/api/angels/${data.id}`, { json: bad })).status, 400, JSON.stringify(bad));
      }
      assert.equal((await client.request('PUT', `/api/angels/${data.id}`, { json: { height: 1, color: 'a', material: 'b' }, body: undefined })).status, 200);
      assert.equal((await client.request('PUT', '/api/angels/00000000-0000-4000-8000-000000000000', { json: { height: 1, color: 'a', material: 'b' } })).status, 404);
      await client.request('DELETE', `/api/angels/${data.id}`);
    });

    it('stores markup-like text verbatim (the page shows it as text)', async () => {
      const res = await client.createAngel({ color: '<b>x</b>', material: 'red;background:url(x)' });
      assert.equal(res.status, 201);
      assert.equal(res.data.color, '<b>x</b>');
      assert.equal(res.data.material, 'red;background:url(x)');
      await client.request('DELETE', `/api/angels/${res.data.id}`);
    });

    it('removes the angel and all of its files when deleted', async () => {
      const { data } = await client.createAngel();
      await client.addPhoto(data.id, JPEG, 'image/jpeg');
      const files = imageFiles();
      const res = await client.request('DELETE', `/api/angels/${data.id}`);
      assert.equal(res.status, 204);
      assert.equal(imageFiles().length, files.length - 2);
      assert.equal((await client.get(`/api/angels/${data.id}/images/${data.images[0].id}`)).status, 404);
      assert.equal((await client.request('DELETE', `/api/angels/${data.id}`)).status, 404);
    });

    it('does not use client file names for paths on disk', async () => {
      const before = imageFiles();
      const q = new URLSearchParams({ height: '1', color: 'a', material: 'b', filename: '../../evil.png' });
      const res = await client.request('POST', `/api/angels?${q}`, {
        body: PNG,
        type: 'image/png',
        headers: { 'content-disposition': 'attachment; filename="../../evil.png"' },
      });
      assert.equal(res.status, 201);
      const added = imageFiles().filter((f) => !before.includes(f));
      assert.equal(added.length, 1);
      assert.match(added[0], /^[0-9a-f-]{36}\.png$/);
      await client.request('DELETE', `/api/angels/${res.data.id}`);
    });
  });
});

describe('persistence', () => {
  it('keeps data and photo order across a restart and seeds only once', async () => {
    const first = await startServer();
    const { dataDir } = first;
    let second;
    try {
      const c = await loggedIn(first.base);
      const created = await c.createAngel({ height: '77', color: 'teal', material: 'clay' });
      await c.addPhoto(created.data.id, JPEG, 'image/jpeg');
      await c.addPhoto(created.data.id, GIF, 'image/gif');
      const [seeded] = (await c.get('/api/angels')).data;
      await c.request('DELETE', `/api/angels/${seeded.id}`);
      const snapshot = (await c.get('/api/angels')).data;
      assert.equal(snapshot.length, 6);
      await first.stop();

      second = await startServer({ dataDir });
      const again = new Client(second.base);
      const restored = (await again.get('/api/angels')).data;
      assert.deepEqual(restored, snapshot, 'same angels in the same order with the same photo order');
      assert.ok(!restored.some((a) => a.id === seeded.id), 'a deleted starting angel does not come back');
      assert.equal((await again.login()).status, 200, 'accounts survive the restart');
    } finally {
      if (second) await second.stop();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});

describe('kind (optional text, several values with commas)', () => {
  let server;
  let client;
  before(async () => {
    server = await startServer();
    client = await loggedIn(server.base);
  });
  after(async () => {
    await server.stop();
    await server.cleanup();
  });

  it('is optional: figures without it have an empty text', async () => {
    const created = await client.createAngel();
    assert.equal(created.status, 201);
    assert.equal(created.data.kind, '');
    assert.equal((await client.get('/api/angels')).data[0].kind, '');
  });

  it('accepts any text, several values and your own names, and trims it', async () => {
    const res = await client.createAngel({ kind: '  Hanging, Magnet ' });
    assert.equal(res.status, 201);
    assert.equal(res.data.kind, 'Hanging, Magnet');
    const own = await client.createAngel({ kind: 'Wall plaque' });
    assert.equal(own.data.kind, 'Wall plaque');
  });

  it('allows up to 50 characters (counted as characters) and rejects more', async () => {
    assert.equal((await client.createAngel({ kind: 'ż'.repeat(50) })).status, 201);
    assert.equal((await client.createAngel({ kind: 'k'.repeat(51) })).status, 400);
  });

  it('is changed and cleared through the edit request, and persists', async () => {
    const created = await client.createAngel({ kind: 'Standing' });
    const id = created.data.id;
    const body = { height: 20, color: 'gold', material: 'wood' };
    const changed = await client.request('PUT', `/api/angels/${id}`, { json: { ...body, kind: 'Magnet, Hanging' } });
    assert.equal(changed.data.kind, 'Magnet, Hanging');
    assert.equal((await client.get('/api/angels')).data.find((a) => a.id === id).kind, 'Magnet, Hanging');
    const cleared = await client.request('PUT', `/api/angels/${id}`, { json: { ...body, kind: '' } });
    assert.equal(cleared.data.kind, '');
    const missing = await client.request('PUT', `/api/angels/${id}`, { json: body });
    assert.equal(missing.data.kind, '', 'leaving it out clears it');
    const bad = await client.request('PUT', `/api/angels/${id}`, { json: { ...body, kind: ['Hanging'] } });
    assert.equal(bad.status, 400);
  });

  it('stores markup-like text verbatim', async () => {
    const res = await client.createAngel({ kind: '<b>x</b>' });
    assert.equal(res.data.kind, '<b>x</b>');
  });

  it('allows several colors and materials as one text (up to 50 characters in total)', async () => {
    const res = await client.createAngel({ color: 'red, gold, rgb(1, 2, 3)', material: 'wood, glass' });
    assert.equal(res.status, 201);
    assert.equal(res.data.color, 'red, gold, rgb(1, 2, 3)');
    assert.equal((await client.createAngel({ color: 'red, '.repeat(11) })).status, 400, 'over 50 characters');
  });
});

describe('databases from earlier versions are upgraded in place', () => {
  const ANGEL = '00000000-0000-4000-8000-000000000001';
  const IMAGE = '00000000-0000-4000-8000-0000000000aa';

  async function withOldDatabase(angelsSql, check) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-old-'));
    try {
      fs.mkdirSync(path.join(dir, 'images'));
      fs.writeFileSync(path.join(dir, 'images', 'a.png'), PNG);
      const old = new DatabaseSync(path.join(dir, 'angels.db'));
      old.exec(`
        ${angelsSql}
        CREATE TABLE images (id TEXT PRIMARY KEY, angel_id TEXT NOT NULL REFERENCES angels(id) ON DELETE CASCADE,
          seq INTEGER NOT NULL, file TEXT NOT NULL, type TEXT NOT NULL, UNIQUE (angel_id, seq));
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        INSERT INTO meta VALUES ('seeded', '1');
        INSERT INTO images VALUES ('${IMAGE}', '${ANGEL}', 1, 'a.png', 'image/png');
      `);
      old.close();
      const server = await startServer({ dataDir: dir });
      try {
        await check(server);
      } finally {
        await server.stop();
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it('from before the kind field: every angel gets an empty kind and keeps its data', async () => {
    await withOldDatabase(
      `CREATE TABLE angels (id TEXT PRIMARY KEY, height INTEGER NOT NULL, color TEXT NOT NULL, material TEXT NOT NULL);
       INSERT INTO angels VALUES ('${ANGEL}', 42, 'teal', 'clay');`,
      async (server) => {
        const list = (await new Client(server.base).get('/api/angels')).data;
        assert.deepEqual(list, [{ id: ANGEL, height: 42, color: 'teal', material: 'clay', kind: '', images: [{ id: IMAGE }] }]);
        const c = await loggedIn(server.base);
        const edited = await c.request('PUT', `/api/angels/${ANGEL}`, { json: { height: 42, color: 'teal', material: 'clay', kind: 'Standing' } });
        assert.equal(edited.data.kind, 'Standing');
      },
    );
  });

  it('from the version with a "kinds" column of codes: codes become readable text', async () => {
    await withOldDatabase(
      `CREATE TABLE angels (id TEXT PRIMARY KEY, height INTEGER NOT NULL, color TEXT NOT NULL, material TEXT NOT NULL, kinds TEXT NOT NULL DEFAULT '');
       INSERT INTO angels VALUES ('${ANGEL}', 42, 'teal', 'clay', 'hanging,magnet');
       INSERT INTO angels VALUES ('00000000-0000-4000-8000-000000000002', 7, 'red', 'wood', '');`,
      async (server) => {
        const list = (await new Client(server.base).get('/api/angels')).data;
        assert.equal(list[0].kind, 'Hanging, Magnet');
        assert.equal(list[1].kind, '');
        assert.equal(list[0].kinds, undefined);
      },
    );
  });

  it('keeps already converted data when started again', async () => {
    const server = await startServer();
    const { dataDir } = server;
    try {
      const c = await loggedIn(server.base);
      const made = await c.createAngel({ kind: 'hanging' });
      await server.stop();
      const again = await startServer({ dataDir });
      try {
        const kinds = (await new Client(again.base).get('/api/angels')).data.find((a) => a.id === made.data.id).kind;
        assert.equal(kinds, 'hanging', 'a lower-case name typed by a person is not rewritten');
      } finally {
        await again.stop();
      }
    } finally {
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
