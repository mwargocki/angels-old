-- Schemat bazy. Całą strukturę tworzą wyłącznie migracje Flyway (katalog db/migration); kod aplikacji niczego
-- w schemacie nie zmienia. Kolejna zmiana to nowy plik V<n>__<opis>.sql, a istniejących migracji się nie edytuje.
CREATE TABLE angels (
    id TEXT PRIMARY KEY,
    height INTEGER NOT NULL,
    color TEXT NOT NULL,
    material TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT ''
);

CREATE TABLE images (
    id TEXT PRIMARY KEY,
    angel_id TEXT NOT NULL REFERENCES angels (id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    file TEXT NOT NULL,
    type TEXT NOT NULL,
    UNIQUE (angel_id, seq)
);

CREATE TABLE meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
