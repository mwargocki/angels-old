import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { TestServer } from './helpers';
import { Client, GIF, JPEG, PNG, SVG, WEBP, loggedIn, startServer, withServer } from './helpers';

describe('angels', () => {
  let server: TestServer;
  let client: Client;
  beforeAll(async () => {
    server = await startServer();
    client = await loggedIn(server.base);
  });
  afterAll(async () => {
    await server.stop();
    server.cleanup();
  });

  const imageFiles = () => fs.readdirSync(path.join(server.dataDir, 'images'));

  describe('dane startowe', () => {
    it('zawierają sześć figur po 3 zdjęcia', async () => {
      const angels = await client.listAngels();
      expect(angels.map((a) => [a.height, a.color, a.material])).toEqual([
        [180, 'gold', 'bronze'],
        [165, 'blue', 'porcelain'],
        [170, 'green', 'wood'],
        [175, 'red', 'glass'],
        [200, 'silver', 'marble'],
        [60, 'pink', 'plaster'],
      ]);
      expect(angels.every((a) => a.images.length === 3)).toBe(true);
    });
  });

  describe('reguły danych', () => {
    it('przyjmuje figurkę z każdym dozwolonym typem obrazu', async () => {
      const types: [Buffer, string][] = [
        [PNG, 'image/png'],
        [JPEG, 'image/jpeg'],
        [GIF, 'image/gif'],
        [WEBP, 'image/webp'],
        [SVG, 'image/svg+xml'],
      ];
      for (const [file, type] of types) {
        const res = await client.createAngel({}, file, type);
        expect(res.status, type).toBe(201);
        await client.request('DELETE', `/api/angels/${res.data.id}`);
      }
    });

    it('odrzuca złe wysokości', async () => {
      for (const height of ['0', '-3', 'tall', '', '20.5', '1e3', ' ', '0x10']) {
        expect((await client.createAngel({ height })).status, JSON.stringify(height)).toBe(400);
      }
      const noHeight = await client.request('POST', '/api/angels?color=a&material=b', {
        body: PNG,
        type: 'image/png',
      });
      expect(noHeight.status).toBe(400);
      expect(noHeight.data).toEqual({ error: 'invalid_height' });
    });

    it('przyjmuje dużą wysokość (bez górnej granicy) i przycina tekst', async () => {
      const res = await client.createAngel({
        height: '99999',
        color: '  gold  ',
        material: ' wood ',
      });
      expect(res.status).toBe(201);
      expect(res.data.height).toBe(99999);
      expect(res.data.color).toBe('gold');
      expect(res.data.material).toBe('wood');
      await client.request('DELETE', `/api/angels/${res.data.id}`);
    });

    it('odrzuca puste, białe i zbyt długie kolory i materiały, licząc znaki, a nie bajty', async () => {
      expect((await client.createAngel({ color: '' })).status).toBe(400);
      expect((await client.createAngel({ color: '   ' })).status).toBe(400);
      expect((await client.createAngel({ material: '' })).status).toBe(400);
      expect((await client.createAngel({ color: 'a'.repeat(51) })).status).toBe(400);
      expect((await client.createAngel({ material: 'b'.repeat(51) })).status).toBe(400);
      const fifty = await client.createAngel({ color: 'ż'.repeat(50), material: '😇'.repeat(50) });
      expect(fifty.status, '50 znaków mieści się, choćby to było wiele bajtów').toBe(201);
      await client.request('DELETE', `/api/angels/${fifty.data.id}`);
    });

    it('odrzuca pliki niebędące obrazami, złe typy, puste i brakujące pliki', async () => {
      const before = await client.listAngels();
      const text = await client.createAngel({}, Buffer.from('hello world'), 'text/plain');
      expect(text.status).toBe(415);
      expect(text.data.error).toBe('unsupported_type');
      expect((await client.createAngel({}, Buffer.from('just text'), 'image/png')).status).toBe(
        415,
      );
      expect((await client.createAngel({}, JPEG, 'image/png')).status).toBe(415);
      const html = await client.createAngel(
        {},
        Buffer.from('<html><script>alert(1)</script></html>'),
        'image/svg+xml',
      );
      expect(html.status).toBe(415);
      expect((await client.createAngel({}, Buffer.alloc(0), 'image/png')).status).toBe(400);
      const missing = await client.request('POST', '/api/angels?height=1&color=a&material=b');
      expect(missing.status).toBe(415);
      expect(await client.listAngels()).toHaveLength(before.length);
    });

    it('odrzuca pliki ponad limit kodem 413 i nie zostawia śladów', async () => {
      await withServer({ maxPhotoBytes: 1000 }, async (small) => {
        const c = await loggedIn(small.base);
        const big = Buffer.concat([PNG, Buffer.alloc(2000)]);
        expect((await c.createAngel({}, big)).status).toBe(413);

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
        expect([413, 0]).toContain(chunked.status);

        expect(await c.listAngels()).toHaveLength(6);
        expect(fs.readdirSync(path.join(small.dataDir, 'tmp'))).toHaveLength(0);
      });
    });

    it('przyjmuje plik dokładnie 5 MB i odrzuca o bajt większy', async () => {
      const exact = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 - PNG.length)]);
      const ok = await client.createAngel({}, exact);
      expect(ok.status).toBe(201);
      await client.request('DELETE', `/api/angels/${ok.data.id}`);
      const tooBig = Buffer.concat([exact, Buffer.alloc(1)]);
      expect((await client.createAngel({}, tooBig)).status).toBe(413);
    });
  });

  describe('zdjęcia', () => {
    it('zachowuje kolejność, dodaje na końcu i nie renumeruje po usunięciu', async () => {
      const created = await client.createAngel({ height: '20', color: 'gold', material: 'wood' });
      const id = created.data.id as string;
      const more: [Buffer, string][] = [
        [JPEG, 'image/jpeg'],
        [GIF, 'image/gif'],
        [WEBP, 'image/webp'],
      ];
      for (const [file, type] of more) {
        expect((await client.addPhoto(id, file, type)).status).toBe(201);
      }
      const four = (await client.listAngels()).find((a) => a.id === id)!;
      expect(four.images).toHaveLength(4);
      const types: (string | null)[] = [];
      for (const image of four.images) {
        const res = await fetch(`${server.base}/api/angels/${id}/images/${image.id}`);
        types.push(res.headers.get('content-type'));
      }
      expect(types).toEqual(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

      const removed = await client.request(
        'DELETE',
        `/api/angels/${id}/images/${four.images[1]!.id}`,
      );
      expect(removed.status).toBe(200);
      const remaining = removed.data.images.map((i: { id: string }) => i.id);
      expect(remaining).toEqual([four.images[0]!.id, four.images[2]!.id, four.images[3]!.id]);

      const added = await client.addPhoto(id, SVG, 'image/svg+xml');
      expect(added.data.images.slice(0, 3).map((i: { id: string }) => i.id)).toEqual(remaining);
      expect(added.data.images).toHaveLength(4);
      await client.request('DELETE', `/api/angels/${id}`);
    });

    it('pozwala na co najwyżej 12 zdjęć', async () => {
      const created = await client.createAngel();
      const id = created.data.id as string;
      for (let i = 1; i < 12; i += 1) expect((await client.addPhoto(id)).status).toBe(201);
      const over = await client.addPhoto(id);
      expect(over.status).toBe(409);
      expect(over.data.error).toBe('photo_limit');
      expect((await client.listAngels()).find((a) => a.id === id)!.images).toHaveLength(12);
      await client.request('DELETE', `/api/angels/${id}`);
    });

    it('zostawia co najmniej jedno zdjęcie', async () => {
      const created = await client.createAngel();
      const res = await client.request(
        'DELETE',
        `/api/angels/${created.data.id}/images/${created.data.images[0].id}`,
      );
      expect(res.status).toBe(409);
      expect(res.data.error).toBe('last_photo');
      await client.request('DELETE', `/api/angels/${created.data.id}`);
    });

    it('odrzuca złe zdjęcie dla istniejącej figurki bez zmiany jej stanu', async () => {
      const created = await client.createAngel();
      const bad = await client.addPhoto(created.data.id, Buffer.from('nope'), 'image/png');
      expect(bad.status).toBe(415);
      expect((await client.addPhoto('00000000-0000-4000-8000-000000000000')).status).toBe(404);
      const current = (await client.listAngels()).find((a) => a.id === created.data.id)!;
      expect(current.images).toHaveLength(1);
      await client.request('DELETE', `/api/angels/${created.data.id}`);
    });
  });

  describe('edycja i usuwanie', () => {
    it('zmienia właściwości i waliduje je tak samo jak przy tworzeniu', async () => {
      const { data } = await client.createAngel();
      const ok = await client.request('PUT', `/api/angels/${data.id}`, {
        json: { height: 33, color: 'red', material: 'glass' },
      });
      expect(ok.status).toBe(200);
      expect([ok.data.height, ok.data.color, ok.data.material]).toEqual([33, 'red', 'glass']);

      const invalid = [
        { height: 0, color: 'a', material: 'b' },
        { height: 'x', color: 'a', material: 'b' },
        { height: 1.5, color: 'a', material: 'b' },
        { height: 1, color: '', material: 'b' },
        { height: 1, color: 'a', material: 'b'.repeat(51) },
        { color: 'a', material: 'b' },
      ];
      for (const bad of invalid) {
        const res = await client.request('PUT', `/api/angels/${data.id}`, { json: bad });
        expect(res.status, JSON.stringify(bad)).toBe(400);
      }
      const missing = await client.request(
        'PUT',
        '/api/angels/00000000-0000-4000-8000-000000000000',
        {
          json: { height: 1, color: 'a', material: 'b' },
        },
      );
      expect(missing.status).toBe(404);
      await client.request('DELETE', `/api/angels/${data.id}`);
    });

    it('zapisuje tekst podobny do znaczników dosłownie (strona pokazuje go jako tekst)', async () => {
      const res = await client.createAngel({
        color: '<b>x</b>',
        material: 'red;background:url(x)',
      });
      expect(res.status).toBe(201);
      expect(res.data.color).toBe('<b>x</b>');
      expect(res.data.material).toBe('red;background:url(x)');
      await client.request('DELETE', `/api/angels/${res.data.id}`);
    });

    it('po usunięciu kasuje figurkę i wszystkie jej pliki', async () => {
      const { data } = await client.createAngel();
      await client.addPhoto(data.id, JPEG, 'image/jpeg');
      const files = imageFiles();
      const res = await client.request('DELETE', `/api/angels/${data.id}`);
      expect(res.status).toBe(204);
      expect(imageFiles()).toHaveLength(files.length - 2);
      expect((await client.get(`/api/angels/${data.id}/images/${data.images[0].id}`)).status).toBe(
        404,
      );
      expect((await client.request('DELETE', `/api/angels/${data.id}`)).status).toBe(404);
    });

    it('nie używa nazw plików od klienta do ścieżek na dysku', async () => {
      const before = imageFiles();
      const query = new URLSearchParams({
        height: '1',
        color: 'a',
        material: 'b',
        filename: '../../evil.png',
      });
      const res = await client.request('POST', `/api/angels?${query}`, {
        body: PNG,
        type: 'image/png',
        headers: { 'content-disposition': 'attachment; filename="../../evil.png"' },
      });
      expect(res.status).toBe(201);
      const added = imageFiles().filter((f) => !before.includes(f));
      expect(added).toHaveLength(1);
      expect(added[0]).toMatch(/^[0-9a-f-]{36}\.png$/);
      await client.request('DELETE', `/api/angels/${res.data.id}`);
    });
  });
});

describe('trwałość', () => {
  it('zachowuje dane i kolejność zdjęć po restarcie, a dane startowe wstawia tylko raz', async () => {
    const first = await startServer();
    const { dataDir } = first;
    let second: TestServer | undefined;
    try {
      const c = await loggedIn(first.base);
      const created = await c.createAngel({ height: '77', color: 'teal', material: 'clay' });
      await c.addPhoto(created.data.id, JPEG, 'image/jpeg');
      await c.addPhoto(created.data.id, GIF, 'image/gif');
      const [seeded] = await c.listAngels();
      await c.request('DELETE', `/api/angels/${seeded!.id}`);
      const snapshot = await c.listAngels();
      expect(snapshot).toHaveLength(6);
      await first.stop();

      second = await startServer({ dataDir });
      const again = new Client(second.base);
      const restored = await again.listAngels();
      expect(restored).toEqual(snapshot);
      expect(
        restored.some((a) => a.id === seeded!.id),
        'usunięta figurka startowa nie wraca',
      ).toBe(false);
      expect((await again.login()).status, 'konta przetrwały restart').toBe(200);
    } finally {
      if (second) await second.stop();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});

describe('rodzaj (opcjonalny tekst, kilka wartości po przecinku)', () => {
  let server: TestServer;
  let client: Client;
  beforeAll(async () => {
    server = await startServer();
    client = await loggedIn(server.base);
  });
  afterAll(async () => {
    await server.stop();
    server.cleanup();
  });

  it('jest opcjonalny: figury bez niego mają pusty tekst', async () => {
    const created = await client.createAngel();
    expect(created.status).toBe(201);
    expect(created.data.kind).toBe('');
    expect((await client.listAngels())[0]!.kind).toBe('');
  });

  it('przyjmuje dowolny tekst, kilka wartości i własne nazwy, i go przycina', async () => {
    const res = await client.createAngel({ kind: '  Hanging, Magnet ' });
    expect(res.status).toBe(201);
    expect(res.data.kind).toBe('Hanging, Magnet');
    expect((await client.createAngel({ kind: 'Wall plaque' })).data.kind).toBe('Wall plaque');
  });

  it('pozwala na 50 znaków (liczonych jako znaki) i odrzuca więcej', async () => {
    expect((await client.createAngel({ kind: 'ż'.repeat(50) })).status).toBe(201);
    expect((await client.createAngel({ kind: 'k'.repeat(51) })).status).toBe(400);
  });

  it('jest zmieniany i czyszczony przez edycję i się utrwala', async () => {
    const created = await client.createAngel({ kind: 'Standing' });
    const id = created.data.id as string;
    const body = { height: 20, color: 'gold', material: 'wood' };
    const changed = await client.request('PUT', `/api/angels/${id}`, {
      json: { ...body, kind: 'Magnet, Hanging' },
    });
    expect(changed.data.kind).toBe('Magnet, Hanging');
    expect((await client.listAngels()).find((a) => a.id === id)!.kind).toBe('Magnet, Hanging');
    const cleared = await client.request('PUT', `/api/angels/${id}`, {
      json: { ...body, kind: '' },
    });
    expect(cleared.data.kind).toBe('');
    const omitted = await client.request('PUT', `/api/angels/${id}`, { json: body });
    expect(omitted.data.kind, 'pominięcie pola czyści rodzaj').toBe('');
    const bad = await client.request('PUT', `/api/angels/${id}`, {
      json: { ...body, kind: ['Hanging'] },
    });
    expect(bad.status).toBe(400);
  });

  it('zapisuje tekst podobny do znaczników dosłownie', async () => {
    expect((await client.createAngel({ kind: '<b>x</b>' })).data.kind).toBe('<b>x</b>');
  });

  it('pozwala na kilka kolorów i materiałów w jednym tekście (łącznie do 50 znaków)', async () => {
    const res = await client.createAngel({
      color: 'red, gold, rgb(1, 2, 3)',
      material: 'wood, glass',
    });
    expect(res.status).toBe(201);
    expect(res.data.color).toBe('red, gold, rgb(1, 2, 3)');
    expect((await client.createAngel({ color: 'red, '.repeat(11) })).status).toBe(400);
  });
});

describe('istniejące bazy danych', () => {
  const ANGEL = '00000000-0000-4000-8000-000000000001';
  const IMAGE = '00000000-0000-4000-8000-0000000000aa';
  const IMAGES_AND_META = `
    CREATE TABLE images (id TEXT PRIMARY KEY, angel_id TEXT NOT NULL REFERENCES angels(id) ON DELETE CASCADE,
      seq INTEGER NOT NULL, file TEXT NOT NULL, type TEXT NOT NULL, UNIQUE (angel_id, seq));
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO meta VALUES ('seeded', '1');
    INSERT INTO images VALUES ('${IMAGE}', '${ANGEL}', 1, 'a.png', 'image/png');`;

  function oldDataDir(angelsSql: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'angels-old-'));
    fs.mkdirSync(path.join(dir, 'images'));
    fs.writeFileSync(path.join(dir, 'images', 'a.png'), PNG);
    const old = new Database(path.join(dir, 'angels.db'));
    old.exec(angelsSql + IMAGES_AND_META);
    old.close();
    return dir;
  }

  it('baza utworzona poprzednią wersją aplikacji działa bez zmian', async () => {
    const dir = oldDataDir(
      `CREATE TABLE angels (id TEXT PRIMARY KEY, height INTEGER NOT NULL, color TEXT NOT NULL,
         material TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '');
       INSERT INTO angels VALUES ('${ANGEL}', 42, 'teal', 'clay', 'Hanging, Magnet');`,
    );
    try {
      await withServer({ dataDir: dir }, async (server) => {
        const list = await new Client(server.base).listAngels();
        expect(list).toEqual([
          {
            id: ANGEL,
            height: 42,
            color: 'teal',
            material: 'clay',
            kind: 'Hanging, Magnet',
            images: [{ id: IMAGE }],
          },
        ]);
        const c = await loggedIn(server.base);
        const photo = await fetch(`${server.base}/api/angels/${ANGEL}/images/${IMAGE}`);
        expect(photo.status).toBe(200);
        expect(photo.headers.get('content-type')).toBe('image/png');
        const edited = await c.request('PUT', `/api/angels/${ANGEL}`, {
          json: { height: 42, color: 'teal', material: 'clay', kind: 'Standing' },
        });
        expect(edited.data.kind).toBe('Standing');
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('baza w starszym formacie (bez kolumny kind) kończy start czytelnym błędem', async () => {
    const dir = oldDataDir(
      `CREATE TABLE angels (id TEXT PRIMARY KEY, height INTEGER NOT NULL, color TEXT NOT NULL, material TEXT NOT NULL);
       INSERT INTO angels VALUES ('${ANGEL}', 42, 'teal', 'clay');`,
    );
    try {
      await expect(startServer({ dataDir: dir })).rejects.toThrow(/starszy format/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
