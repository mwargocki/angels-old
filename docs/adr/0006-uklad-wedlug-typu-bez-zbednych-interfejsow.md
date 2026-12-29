# 0006. Układ pakietów według typu, bez interfejsów z jedną implementacją

**Status:** przyjęta (2026-12-29); zastępuje układ pakietów z [ADR 0001](0001-uklad-heksagonalny-jeden-modul.md)

## Kontekst

ADR 0001 przyjął podział według funkcji (`angel`, `image`, `auth`) i warstwy heksagonalne (`domain`, `application`, `adapter`) z portami jako interfejsami. Przy trzech funkcjach i bez automatycznego pilnowania granic (ArchUnit odrzucony) dawało to głębokie ścieżki, a korzyść (kierunek zależności) istniała tylko jako konwencja. Interfejsy `AngelRepository` i `ImageStorage` miały po jednej implementacji i nic ich nie mockowało. Właściciel zna układ Springa z katalogami `controller`, `service`, `repository` i woli go.

## Decyzja

- Pakiety **według typu klasy**: `controller`, `dto`, `service`, `repository`, `model`, `storage`, `security`, `config`, `exception`, `util`, `cli`. Klasa startowa `Application` w pakiecie głównym.
- **Interfejs tylko wtedy, gdy są co najmniej dwie implementacje** (albo realna potrzeba mocka). `AngelRepository` (JDBC) i `ImageStorage` (dysk) są zwykłymi klasami.
- Jeden moduł Gradle (`apps/api`) bez zmian.

## Konsekwencje

- Nawigacja jak w większości projektów Springa: wszystkie kontrolery w jednym katalogu, wszystkie serwisy w drugim itd.
- Funkcja (np. „zdjęcia”) jest rozproszona po kilku katalogach. Przy znacznym rozroście aplikacji warto wrócić do podziału według funkcji albo wydzielić moduły Gradle.
- Wymiana bazy lub magazynu plików wymaga przepisania jednej klasy (albo wydzielenia interfejsu przy drugiej implementacji): jedna operacja „Extract interface” w IDE.
- Zmiana była czysto strukturalna: kontrakt HTTP, schemat bazy, hasła i testy pozostały bez zmian.
