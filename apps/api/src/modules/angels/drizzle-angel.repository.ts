import type { Angel } from '@angels/shared';
import { and, count as countRows, eq, sql } from 'drizzle-orm';
import type { Db } from '../../db/client';
import { angels, images, meta } from '../../db/schema';
import type { AngelFields, AngelRepository, ImageRecord, MetaRepository } from './angel.repository';

type AngelRow = typeof angels.$inferSelect;

const toAngel = (row: AngelRow, imageIds: string[]): Angel => ({
  id: row.id,
  height: row.height,
  color: row.color,
  material: row.material,
  kind: row.kind,
  images: imageIds.map((id) => ({ id })),
});

export class DrizzleAngelRepository implements AngelRepository {
  constructor(private readonly db: Db) {}

  list(): Angel[] {
    // Kolejność dodania: tabela ma niejawny `rowid`.
    const rows = this.db
      .select()
      .from(angels)
      .orderBy(sql`rowid`)
      .all();
    const photos = this.db
      .select({ angelId: images.angelId, id: images.id })
      .from(images)
      .orderBy(images.angelId, images.seq)
      .all();

    const byAngel = new Map<string, string[]>();
    for (const photo of photos) {
      const ids = byAngel.get(photo.angelId);
      if (ids) ids.push(photo.id);
      else byAngel.set(photo.angelId, [photo.id]);
    }
    return rows.map((row) => toAngel(row, byAngel.get(row.id) ?? []));
  }

  get(id: string): Angel | null {
    const row = this.db.select().from(angels).where(eq(angels.id, id)).get();
    if (!row) return null;
    const photos = this.db
      .select({ id: images.id })
      .from(images)
      .where(eq(images.angelId, id))
      .orderBy(images.seq)
      .all();
    return toAngel(
      row,
      photos.map((photo) => photo.id),
    );
  }

  count(): number {
    return this.db.select({ n: countRows() }).from(angels).get()?.n ?? 0;
  }

  create(id: string, fields: AngelFields, firstImage: ImageRecord): void {
    this.db.transaction(
      (tx) => {
        tx.insert(angels)
          .values({ id, ...fields })
          .run();
        tx.insert(images)
          .values({ ...firstImage, angelId: id, seq: 1 })
          .run();
      },
      { behavior: 'immediate' },
    );
  }

  update(id: string, fields: AngelFields): boolean {
    return this.db.update(angels).set(fields).where(eq(angels.id, id)).run().changes > 0;
  }

  remove(id: string): string[] | null {
    const files = this.db
      .select({ file: images.file })
      .from(images)
      .where(eq(images.angelId, id))
      .all()
      .map((row) => row.file);
    const result = this.db.delete(angels).where(eq(angels.id, id)).run();
    return result.changes > 0 ? files : null;
  }

  photoCount(angelId: string): number {
    return (
      this.db.select({ n: countRows() }).from(images).where(eq(images.angelId, angelId)).get()?.n ??
      0
    );
  }

  addImage(angelId: string, image: ImageRecord): void {
    this.db.transaction(
      (tx) => {
        // `seq` tylko rośnie, więc usunięcie zdjęcia nigdy nie zmienia numerów pozostałych.
        const next = tx
          .select({ seq: sql<number>`COALESCE(MAX(${images.seq}), 0) + 1` })
          .from(images)
          .where(eq(images.angelId, angelId))
          .get();
        tx.insert(images)
          .values({ ...image, angelId, seq: next?.seq ?? 1 })
          .run();
      },
      { behavior: 'immediate' },
    );
  }

  findImage(angelId: string, imageId: string): { file: string; type: string } | null {
    return (
      this.db
        .select({ file: images.file, type: images.type })
        .from(images)
        .where(and(eq(images.id, imageId), eq(images.angelId, angelId)))
        .get() ?? null
    );
  }

  removeImage(angelId: string, imageId: string): void {
    this.db
      .delete(images)
      .where(and(eq(images.id, imageId), eq(images.angelId, angelId)))
      .run();
  }
}

export class DrizzleMetaRepository implements MetaRepository {
  constructor(private readonly db: Db) {}

  get(key: string): string | null {
    return (
      this.db.select({ value: meta.value }).from(meta).where(eq(meta.key, key)).get()?.value ?? null
    );
  }

  set(key: string, value: string): void {
    this.db
      .insert(meta)
      .values({ key, value })
      .onConflictDoUpdate({ target: meta.key, set: { value } })
      .run();
  }
}
