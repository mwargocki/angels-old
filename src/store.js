import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { MAX_PHOTOS } from './config.js';
import { HttpError } from './http.js';
import { EXTENSIONS } from './images.js';

// Everything lives in one directory: angels.db (SQLite) and images/ (photo files).
// Photo order is the `seq` column. It only ever grows, so deleting a photo never
// renumbers the others.
export class Store {
  constructor(dataDir) {
    this.imagesDir = path.join(dataDir, 'images');
    this.tmpDir = path.join(dataDir, 'tmp');
    fs.mkdirSync(this.imagesDir, { recursive: true });
    fs.rmSync(this.tmpDir, { recursive: true, force: true });
    fs.mkdirSync(this.tmpDir, { recursive: true });

    this.db = new DatabaseSync(path.join(dataDir, 'angels.db'));
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS angels (
        id TEXT PRIMARY KEY,
        height INTEGER NOT NULL,
        color TEXT NOT NULL,
        material TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS images (
        id TEXT PRIMARY KEY,
        angel_id TEXT NOT NULL REFERENCES angels(id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        file TEXT NOT NULL,
        type TEXT NOT NULL,
        UNIQUE (angel_id, seq)
      );
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    this.#upgrade();
  }

  // Older databases: no kind column at all, or the earlier "kinds" column that held
  // codes like "hanging,magnet". Both end up with a text column "kind" ("Hanging, Magnet").
  #upgrade() {
    const columns = this.db.prepare('PRAGMA table_info(angels)').all().map((column) => column.name);
    if (columns.includes('kind')) return;
    if (!columns.includes('kinds')) {
      this.db.exec("ALTER TABLE angels ADD COLUMN kind TEXT NOT NULL DEFAULT ''");
      return;
    }
    const labels = { hanging: 'Hanging', standing: 'Standing', magnet: 'Magnet' };
    this.#tx(() => {
      this.db.exec('ALTER TABLE angels RENAME COLUMN kinds TO kind');
      const rows = this.db.prepare('SELECT id, kind FROM angels').all();
      const update = this.db.prepare('UPDATE angels SET kind = ? WHERE id = ?');
      for (const row of rows) {
        const converted = row.kind
          .split(',')
          .filter(Boolean)
          .map((code) => labels[code] ?? code)
          .join(', ');
        update.run(converted, row.id);
      }
    });
  }

  close() {
    this.db.close();
  }

  tmpFile() {
    return path.join(this.tmpDir, randomUUID());
  }

  #tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  #moveIntoPlace(upload) {
    const id = randomUUID();
    const file = `${id}.${EXTENSIONS[upload.type]}`;
    fs.renameSync(upload.tmpPath, path.join(this.imagesDir, file));
    return { id, file };
  }

  #removeFile(file) {
    fs.rmSync(path.join(this.imagesDir, file), { force: true });
  }

  #insertImage(angelId, stored, type) {
    const next = this.db.prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM images WHERE angel_id = ?').get(angelId);
    this.db
      .prepare('INSERT INTO images (id, angel_id, seq, file, type) VALUES (?, ?, ?, ?, ?)')
      .run(stored.id, angelId, next.seq, stored.file, stored.type);
  }

  list() {
    const angels = this.db.prepare('SELECT id, height, color, material, kind FROM angels ORDER BY rowid').all();
    const images = this.db.prepare('SELECT angel_id, id FROM images ORDER BY angel_id, seq').all();
    const byAngel = new Map();
    for (const image of images) {
      if (!byAngel.has(image.angel_id)) byAngel.set(image.angel_id, []);
      byAngel.get(image.angel_id).push({ id: image.id });
    }
    return angels.map((a) => this.#shape(a, byAngel.get(a.id) || []));
  }

  get(id) {
    const a = this.db.prepare('SELECT id, height, color, material, kind FROM angels WHERE id = ?').get(id);
    if (!a) return null;
    const images = this.db.prepare('SELECT id FROM images WHERE angel_id = ? ORDER BY seq').all(id);
    return this.#shape(a, images.map((i) => ({ id: i.id })));
  }

  #shape(row, images) {
    return {
      id: row.id,
      height: row.height,
      color: row.color,
      material: row.material,
      kind: row.kind,
      images,
    };
  }

  count() {
    return this.db.prepare('SELECT COUNT(*) AS n FROM angels').get().n;
  }

  create({ height, color, material, kind = '' }, upload) {
    const id = randomUUID();
    const stored = { ...this.#moveIntoPlace(upload), type: upload.type };
    try {
      this.#tx(() => {
        this.db.prepare('INSERT INTO angels (id, height, color, material, kind) VALUES (?, ?, ?, ?, ?)').run(id, height, color, material, kind);
        this.#insertImage(id, stored, upload.type);
      });
    } catch (err) {
      this.#removeFile(stored.file);
      throw err;
    }
    return this.get(id);
  }

  update(id, { height, color, material, kind = '' }) {
    const result = this.db
      .prepare('UPDATE angels SET height = ?, color = ?, material = ?, kind = ? WHERE id = ?')
      .run(height, color, material, kind, id);
    if (!result.changes) throw new HttpError(404, 'not_found');
    return this.get(id);
  }

  remove(id) {
    const files = this.db
      .prepare('SELECT file FROM images WHERE angel_id = ?')
      .all(id)
      .map((row) => row.file);
    const result = this.db.prepare('DELETE FROM angels WHERE id = ?').run(id);
    if (!result.changes) throw new HttpError(404, 'not_found');
    for (const file of files) this.#removeFile(file);
  }

  photoCount(angelId) {
    return this.db.prepare('SELECT COUNT(*) AS n FROM images WHERE angel_id = ?').get(angelId).n;
  }

  addImage(angelId, upload) {
    const stored = { ...this.#moveIntoPlace(upload), type: upload.type };
    try {
      this.#tx(() => {
        if (!this.db.prepare('SELECT 1 FROM angels WHERE id = ?').get(angelId)) throw new HttpError(404, 'not_found');
        if (this.photoCount(angelId) >= MAX_PHOTOS) throw new HttpError(409, 'photo_limit');
        this.#insertImage(angelId, stored, upload.type);
      });
    } catch (err) {
      this.#removeFile(stored.file);
      throw err;
    }
    return this.get(angelId);
  }

  removeImage(angelId, imageId) {
    const image = this.db.prepare('SELECT file FROM images WHERE id = ? AND angel_id = ?').get(imageId, angelId);
    if (!image) throw new HttpError(404, 'not_found');
    if (this.photoCount(angelId) <= 1) throw new HttpError(409, 'last_photo');
    this.db.prepare('DELETE FROM images WHERE id = ? AND angel_id = ?').run(imageId, angelId);
    this.#removeFile(image.file);
    return this.get(angelId);
  }

  // The (angel, image) pair must match: another angel's photo is "not found".
  findImage(angelId, imageId) {
    const image = this.db.prepare('SELECT file, type FROM images WHERE id = ? AND angel_id = ?').get(imageId, angelId);
    if (!image) return null;
    return { filePath: path.join(this.imagesDir, image.file), type: image.type, id: imageId };
  }

  wasSeeded() {
    return !!this.db.prepare("SELECT 1 FROM meta WHERE key = 'seeded'").get();
  }

  markSeeded() {
    this.db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1')").run();
  }
}
