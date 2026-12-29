# 0001. Pakiety według funkcji, warstwy heksagonalne, jeden moduł Gradle

**Status:** układ pakietów zastąpiony przez [ADR 0006](0006-uklad-wedlug-typu-bez-zbednych-interfejsow.md); decyzja o jednym module Gradle nadal obowiązuje (2026-12-29)

## Kontekst

Backend ma ok. 10 endpointów i trzy tabele, ale ma być czytelny architektonicznie i łatwy do rozszerzenia. Logika bezpieczeństwa (domyślna odmowa, CSRF, upload strumieniem) jest istotna i musi być odizolowana od szczegółów frameworka.

## Decyzja

- Kod dzielimy **według funkcji** (`angel`, `image`, `auth`), a wewnątrz funkcji na warstwy `domain`, `application`, `adapter`.
- Zależności idą w jedną stronę: `adapter → application → domain`. Domena nie zna Springa ani JDBC. Dostęp do świata zewnętrznego (baza, dysk) jest przez **porty** (interfejsy w `application`) z implementacjami w `adapter`.
- Jeden moduł Gradle (`apps/api`).
- Zasady **nie** egzekwujemy testem architektury (ArchUnit odrzucony decyzją właściciela). Pilnuje ich konwencja pakietów, ten ADR i przegląd kodu.

## Konsekwencje

- Dodanie pola lub funkcji dotyka przewidywalnych miejsc (opis w `docs/architecture.md`).
- Repozytorium i magazyn zdjęć można podmienić (np. Postgres, S3) bez zmian w regułach.
- Granice warstw mogą się rozmyć bez automatycznej kontroli. Jeśli to się zdarzy, można dodać test architektury (np. Konsist) albo rozdzielić pakiety na moduły Gradle, co jest mechaniczne, bo pakiety już są rozdzielone.
- Serwisy aplikacji używają `@Service` i `TransactionOperations` ze Springa: to świadome ustępstwo wobec czystości warstwy.
