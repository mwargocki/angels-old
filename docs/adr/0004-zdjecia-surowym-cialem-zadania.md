# 0004. Zdjęcia jako surowe ciało żądania, wykrywanie typu po zawartości

**Status:** przyjęta (2026-12-29), dziedziczona z poprzedniej wersji (PRD 16.3, punkt 5)

## Kontekst

Zdjęcia mają do 5 MB, a przeglądarka wysyła kilka plików po kolei (postęp „Wysyłanie 2 / 5…”). Nie wolno ładować całych plików do pamięci, a typ pliku nie może zależeć od nazwy ani od samego nagłówka (SVG ze skryptem jest realnym zagrożeniem).

## Decyzja

- **Jedno żądanie na plik**, ciało to sam obraz, a `Content-Type` jest jego typem (bez `multipart`). Figurka powstaje z pierwszym zdjęciem, reszta jest dopisywana. Kontrakt HTTP pozostał bez zmian względem poprzedniej wersji, więc frontend nie wymagał zmian.
- Odbiór jako **strumień do pliku tymczasowego** z kontrolą rozmiaru w trakcie czytania; typ jest **rozpoznawany z pierwszych 4096 bajtów** i musi zgadzać się z deklaracją (inaczej 415). Plik trafia do `images/<uuid>.<ext>` dopiero po kontroli.
- Serwowanie z `Content-Security-Policy: sandbox`, `nosniff`, `Cross-Origin-Resource-Policy` i `immutable` cache z ETag.
- Tomcat dokańcza odczyt odrzuconego uploadu do 64 MB (`max-swallow-size`), żeby klient dostał 413.

## Konsekwencje

- Zmniejszanie zdjęć i miniatury (odroczone) wymagają osobnej decyzji: biblioteki obrazów po stronie serwera albo zmniejszania w przeglądarce.
- Brak multipart upraszcza serwer, ale zmusza klienta do wielu żądań i do ostrożnej obsługi częściowego sukcesu (figurka zostaje, gdy kolejne zdjęcie się nie powiedzie).
