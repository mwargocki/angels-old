import { integer, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';

// Schemat odpowiada bazie z poprzedniej wersji aplikacji, więc istniejące `angels.db` działa bez zmian.
// Kolejność zdjęć wyznacza `seq`. Rośnie tylko do przodu, więc usunięcie zdjęcia nie renumeruje pozostałych.

export const angels = sqliteTable('angels', {
  id: text('id').primaryKey(),
  height: integer('height').notNull(),
  color: text('color').notNull(),
  material: text('material').notNull(),
  kind: text('kind').notNull().default(''),
});

export const images = sqliteTable(
  'images',
  {
    id: text('id').primaryKey(),
    angelId: text('angel_id')
      .notNull()
      .references(() => angels.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    file: text('file').notNull(),
    type: text('type').notNull(),
  },
  (table) => [unique().on(table.angelId, table.seq)],
);

export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
