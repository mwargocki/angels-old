# 0002. SQLite, Spring JDBC i Flyway

**Status:** przyjęta (2026-12-29)

## Kontekst

PRD wymaga jednej jednostki wdrożenia bez zewnętrznego serwera bazy i jednego katalogu danych do kopii zapasowej. Właściciel zna Spring i Flyway, a Exposed odrzucił na rzecz Spring JDBC.

## Decyzja

- Baza: **SQLite** w `DATA_DIR/angels.db` (`sqlite-jdbc`, pula HikariCP).
- Dostęp: **Spring JDBC (`JdbcClient`) z ręcznie pisanym SQL**, bez ORM-a. Trzy tabele i proste zapytania nie uzasadniają JPA.
- Migracje: **Flyway, wyłącznie pliki SQL** (`V<n>__<opis>.sql`). Cały schemat tworzy `V1__create_schema.sql`; kod aplikacji niczego w schemacie nie zmienia. Bez baseline i bez migracji w Kotlinie: baza bez historii Flyway jest odrzucana przy starcie.
- Ustawienia SQLite na **każdym** połączeniu: `foreign_keys=ON` (kaskadowe usuwanie zdjęć), `busy_timeout`, transakcje `IMMEDIATE`.
- PostgreSQL odłożony („na razie SQLite”).

## Konsekwencje

- Baza utworzona poza migracjami (bez historii Flyway) **nie** otwiera się: jej dane trzeba by przenieść osobnym skryptem.
- Jeden zapis naraz: dla tej skali bez znaczenia. Sprawdzenie limitu zdjęć i zapis są jedną transakcją, więc kolejność jest bezpieczna.
- Przejście na Postgresa wymaga: przepisania `AngelRepository` (to zwykła klasa; interfejs wydzielimy dopiero przy drugiej implementacji), migracji i importu danych, oraz jawnej blokady przy „sprawdź limit i zapisz” (`SELECT … FOR UPDATE`), bo w SQLite chroni to pojedynczy zapis. `ORDER BY rowid` w `AngelRepository` jest specyficzne dla SQLite i wymagałoby kolumny porządkującej.
- Zmiana schematu to zawsze nowy plik migracji. Istniejących migracji się nie edytuje, bo Flyway porównuje ich sumy kontrolne i odmówi startu. Test `PersistenceApiTest` sprawdza, że świeża baza dostaje dokładnie V1 i że baza bez historii Flyway jest odrzucana.
