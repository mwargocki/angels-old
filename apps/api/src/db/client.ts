import Database from 'better-sqlite3';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema';

export type Db = BetterSQLite3Database<typeof schema>;

export interface DatabaseHandle {
  db: Db;
  close(): void;
}

/** Otwiera bazę, stosuje migracje i sprawdza, czy schemat jest w obsługiwanym formacie. */
export function openDatabase(file: string, migrationsDir: string): DatabaseHandle {
  const sqlite = new Database(file);
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: migrationsDir });

  // Starsze bazy (bez kolumny `kind` albo z kolumną `kinds`) nie są już migrowane automatycznie.
  const columns = sqlite.prepare('PRAGMA table_info(angels)').all() as { name: string }[];
  if (!columns.some((column) => column.name === 'kind')) {
    sqlite.close();
    throw new Error(
      `Baza ${file} ma starszy format (brak kolumny "kind"). ` +
        'Uruchom ją raz w poprzedniej wersji aplikacji (z historii git sprzed przepisania na TypeScript), która ją uaktualni.',
    );
  }

  return { db, close: () => sqlite.close() };
}
