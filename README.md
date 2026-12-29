# Angel Gallery

Strona „Galeria aniołów”: kolekcja figurek z właściwościami (wysokość, kolor, materiał) i kilkoma zdjęciami, które można obracać jak na talerzu obrotowym. Goście przeglądają i wyszukują, zalogowani właściciele dodają, edytują i kasują. Interfejs jest po polsku. Specyfikacja: [`docs/prd.md`](docs/prd.md), architektura: [`docs/architecture.md`](docs/architecture.md).

**Stack:** backend w **Kotlinie** na **Spring Boot** (Spring MVC, Spring Security, Spring JDBC, Flyway, SQLite), frontend w **React i TypeScript** (Vite, TanStack Query). Gradle buduje całość do jednego jara: backend z wbudowanym frontendem.

## Uruchomienie

Potrzebujesz JDK 21 (Node i pnpm do budowy frontendu pobiera Gradle sam).

```sh
./gradlew bootJar                                           # buduje jar razem z frontendem
java -jar apps/api/build/libs/angels.jar                    # http://127.0.0.1:8080
```

Albo w Dockerze (nie trzeba nic instalować; obraz buduje i uruchamia całość):

```sh
docker compose up --build                                   # http://127.0.0.1:8080
```

Bez skonfigurowanych kont galeria jest tylko do odczytu (serwer pisze o tym przy starcie i podaje plik, do którego dopisać konta). Pierwsze uruchomienie tworzy 6 figurek startowych (po 3 zdjęcia). Nie wracają po skasowaniu.

### Praca nad kodem

Dwa procesy z przeładowaniem na żywo. Frontend (Vite) przekazuje `/api` do backendu, więc przeglądarka widzi jeden origin i ciasteczko sesji oraz CSRF działają tak jak na produkcji.

```sh
USERS_INLINE="alice:<hash>" ./gradlew :apps:api:bootRun -PskipWeb    # backend na :8080 (bez budowania frontendu)
pnpm install && pnpm dev                                              # frontend na http://localhost:5173
```

`-PskipWeb` pomija budowanie frontendu przez Gradle (jar będzie wtedy tylko z API).

## Konfiguracja

Wszystko przez zmienne środowiskowe:

| Zmienna           | Domyślnie            | Znaczenie                                                                                                                     |
| ----------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `PORT`            | `8080`               | port                                                                                                                          |
| `HOST`            | `127.0.0.1`          | adres nasłuchu (w kontenerze jest `0.0.0.0`)                                                                                  |
| `DATA_DIR`        | `./data`             | katalog z danymi (baza i zdjęcia)                                                                                             |
| `MAX_PHOTO_MB`    | `5`                  | maksymalny rozmiar jednego zdjęcia                                                                                            |
| `SESSION_MINUTES` | `30`                 | wygaśnięcie sesji po bezczynności (pełne minuty)                                                                              |
| `COOKIE_SECURE`   | `false`              | `true` = ciasteczko sesji zawsze z flagą `Secure`                                                                             |
| `TRUST_PROXY`     | `false`              | `true` = adres klienta i `https` brane z nagłówków proxy (patrz niżej)                                                        |
| `USERS_FILE`      | `DATA_DIR/users.txt` | plik z kontami (jedna para `login:hash` na linię). Domyślny plik jest tworzony pusty przy starcie; jawnie podany musi istnieć |
| `USERS_INLINE`    | –                    | konta wprost w zmiennej (pary `login:hash` oddzielone spacją lub przecinkiem)                                                 |

Ustawienia JVM i Spring Boota są domyślne (bez strojenia). Pomiary (czas startu, pamięć) są w sekcji 17.3 PRD.

### Konta użytkowników

Konta definiuje operator. Nie ma rejestracji, zmiany hasła na stronie ani domyślnych haseł. Login rozróżnia wielkość liter i nie może zawierać spacji, przecinków ani dwukropków.

**Gdzie są konta.** Domyślnie w pliku `users.txt` w katalogu danych (`DATA_DIR/users.txt`). Przy pierwszym starcie aplikacja **tworzy go pustego** (z krótkim opisem w komentarzach, uprawnienia `rw-------`), więc brak pliku nie przerywa startu. Dopóki nie ma kont, galeria jest tylko do odczytu, a log pokazuje ścieżkę pliku. Inne źródła:

- `USERS_FILE`: wskazuje inny plik. Musi istnieć, inaczej start się nie powiedzie (literówka w ścieżce nie może po cichu dać galerii tylko do odczytu).
- `USERS_INLINE`: konta wprost w zmiennej, wygodne do szybkich prób i testów. Hash zawiera znaki `$`, które powłoka i `docker compose` próbują interpretować, więc do trwałej konfiguracji lepszy jest plik.

Źródła się łączą, a przy tym samym loginie wygrywa wpis z pliku.

**Dodanie konta lokalnie** (hasło wpisujesz w ukrytym prompcie, dwa razy; wynik to linia `login:hash`):

```sh
java -jar apps/api/build/libs/angels.jar --hash-password alice
# alice:scrypt$32768$8$3$....$....
```

Linię wklej do `data/users.txt`. Gdy standardowe wejście nie jest terminalem, hasło jest czytane z niego, więc można to zrobić jednym poleceniem (hasło zostaje wtedy w historii powłoki): `printf '%s' "$HASLO" | java -jar apps/api/build/libs/angels.jar --hash-password alice >> data/users.txt`.

**Dodanie konta w Dockerze** (plik to `data/users.txt` na hoście, w kontenerze `/data/users.txt`; możesz też po prostu dopisać linię z `--hash-password` do `data/users.txt` lokalnym poleceniem z góry):

```sh
docker compose up -d                                         # działa od razu, plik kont powstaje pusty
printf '%s' 'TWOJE_HASLO' | docker compose exec -T angels sh -c 'java -jar /app/angels.jar --hash-password alice >> /data/users.txt'
docker compose restart angels
```

Konta są czytane **tylko przy starcie**, więc zmiana wymaga restartu (do tego czasu logowanie nowym kontem daje 401). Wersja z ukrytym promptem: `docker compose exec -it angels java -jar /app/angels.jar --hash-password alice`, po czym wypisaną linię dopisz do `/data/users.txt` (nie sprawdzono w prawdziwym terminalu).

Hasła są przechowywane jako `scrypt` (N=2¹⁵, r=8, p=3, sól 16 B).

> **Uwaga:** plik kont leży w katalogu danych, więc **skasowanie `data/` kasuje też konta** (wróci pusty szablon i galeria tylko do odczytu), a hashe trafiają do kopii zapasowych tego katalogu. Konta to konfiguracja operatora, a baza i zdjęcia to stan aplikacji. Jeśli chcesz trzymać je osobno, ustaw `USERS_FILE` na plik poza `DATA_DIR`.

## Dane i kopia zapasowa

Wszystko, co trzeba zachować, jest w `DATA_DIR` (`angels.db`, `images/` i plik kont `users.txt`). Kopia to skopiowanie katalogu, **najlepiej przy zatrzymanej aplikacji** (SQLite w trakcie zapisu może dać niespójną kopię). Nie uruchamiaj dwóch instancji na jednym katalogu danych. Katalog `tmp/` w środku jest czyszczony przy starcie.

Schemat bazy tworzą **wyłącznie migracje Flyway** (`apps/api/src/main/resources/db/migration`, pliki `V<n>__<opis>.sql`). Kod aplikacji niczego w schemacie nie zmienia, a zmiana schematu to nowy plik migracji (istniejących się nie edytuje). Aplikacja zakłada, że baza jest pusta albo utworzona przez te migracje: **baza bez historii Flyway** **jest odrzucana przy starcie**, a nie adoptowana po cichu. Jej dane trzeba by przenieść osobnym skryptem.

W Dockerze dane leżą w katalogu `./data` obok `docker-compose.yml` (zwykłe montowanie katalogu, nie wolumen Dockera), czyli w tym samym miejscu co przy uruchomieniu lokalnym. Dzięki temu widzisz je na dysku, a `data/users.txt` możesz edytować zwykłym edytorem (potem `docker compose restart angels`). Nie uruchamiaj naraz kontenera i lokalnego `java -jar` na tym samym katalogu. Na Linuksie pliki tworzone przez kontener należą do użytkownika o uid 10001, więc edycja `users.txt` z hosta wymaga `sudo` albo `chown`, a przy własnym, pustym `data/` kontener musi mieć prawo zapisu do tego katalogu.

## Za proxy z HTTPS

Aplikacja ma działać za reverse proxy, które kończy TLS. Ustaw:

- `COOKIE_SECURE=true` (albo `TRUST_PROXY=true`, wtedy `Secure` jest dodawane, gdy proxy przekaże `X-Forwarded-Proto: https`),
- `TRUST_PROXY=true` **tylko** jeśli przed aplikacją stoi proxy, które samo ustawia `X-Forwarded-For`. Bez tego limit prób logowania liczy adres gniazda, a nagłówek jest ignorowany, więc nie da się go podrobić.

Przykład dla nginx:

```nginx
server {
  listen 443 ssl;
  server_name angels.example.com;
  client_max_body_size 6m;                  # zdjęcie do 5 MB plus zapas

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;   # nadpisz, nie doklejaj
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Przy `TRUST_PROXY=true` aplikacja bierze **ostatni** wpis `X-Forwarded-For`, czyli ten dopisany przez proxy.

## Testy i jakość

```sh
./gradlew check                    # backend: Spotless/ktlint, testy jednostkowe i integracyjne (prawdziwy serwer), budowa frontendu
pnpm check                         # frontend: typecheck, ESLint, Prettier
pnpm test                          # frontend: Vitest (logika, komponenty, klient HTTP)
pnpm --filter @angels/web e2e      # scenariusz akceptacyjny z PRD (sekcja 13) w prawdziwym Chrome na zbudowanym jarze
```

`pnpm --filter @angels/web e2e` wymaga wcześniej zbudowanego jara (`./gradlew bootJar`) i zainstalowanego Chrome (w CI jest to Chromium z Playwrighta). Testy backendu uruchamiają prawdziwą aplikację na losowym porcie z tymczasowym katalogiem danych, więc sprawdzają też nagłówki, ciasteczka, strumieniowanie i limity (413).

CI (`.github/workflows/ci.yml`) uruchamia backend (`check` i `bootJar`), frontend (`check` i `test`) oraz e2e.

## Bezpieczeństwo (skrót)

- Odczyt jest publiczny. **Każde żądanie inne niż GET/HEAD** (poza logowaniem) wymaga sesji (401) i tokenu CSRF w nagłówku `X-CSRF-Token` (403). Dotyczy to także nieistniejących tras, więc przyszłe operacje są chronione domyślnie. Kolejność jest zawsze taka: 401, 403, dopiero potem 404 lub 405.
- Logowanie przyjmuje tylko `application/json`. Zły login i złe hasło dają tę samą odpowiedź, a hash obliczany jest też dla nieznanego użytkownika (podobny czas).
- Limit: 5 nieudanych prób na 5 minut na adres klienta, potem 429, także przy poprawnym haśle. Próba jest liczona od razu, więc równoległe zgadywanie jej nie obchodzi.
- Ciasteczko `sid`: `HttpOnly`, `SameSite=Lax`, `Secure` za HTTPS. Nowy identyfikator przy każdym logowaniu. Sesje są w pamięci procesu, więc restart ich kończy.
- Wgrywane zdjęcia: typ jest rozpoznawany po zawartości (PNG, JPEG, GIF, WebP, SVG) i musi zgadzać się z nagłówkiem. Pliki puste i ponad limit są odrzucane (413), a strumień trafia na dysk bez ładowania całości do pamięci. Nazwy plików od klienta nie są używane. Zdjęcia idą z `Content-Security-Policy: sandbox`, `nosniff` i długim cache (`immutable`). Para (figurka, zdjęcie) musi się zgadzać, inaczej 404.
- Strona ma ścisłe CSP (`script-src 'self'`, `style-src 'self'`). Dane użytkownika są wstawiane wyłącznie jako tekst. Próbka koloru pojawia się tylko dla poprawnego koloru CSS.

## Układ kodu

```
apps/api/                     backend (Gradle, Kotlin, Spring Boot)
  src/main/kotlin/dev/warus/angels/
    controller/  dto/         kontrolery REST i ich DTO (odpowiedzi API)
    service/                  logika: figurki, zdjęcia (odbiór uploadu), logowanie, limit prób, dane startowe
    repository/               dostęp do bazy (Spring JDBC, ręczny SQL)
    model/                    typy i reguły danych (figurka, typ zdjęcia, konta, hasła)
    storage/                  pliki zdjęć na dysku
    security/                 Spring Security, ciasteczko sesji, nagłówki odpowiedzi
    config/  exception/  util/  konfiguracja, błędy i obsługa błędów, drobne narzędzia
    cli/                      polecenie --hash-password
  src/main/resources/         application.yml, migracje Flyway, dane startowe (seed/)
  src/test/kotlin/            testy jednostkowe i integracyjne
apps/web/                     frontend (React, TypeScript, Vite)
docs/architecture.md          jak to jest zbudowane i dlaczego
docs/adr/                     zapisane decyzje architektoniczne
docs/prd.md                   specyfikacja (PRD) i status
Dockerfile, docker-compose.yml
```

## Znane ograniczenia

- **Zdjęcia nie są zmniejszane** do ok. 1600 px ani nie mają miniatur (wymaganie z sekcji 3 PRD, odroczone decyzją właściciela). Karty ładują oryginały, więc duże zdjęcia obciążają łącze.
- **Zasoby:** na domyślnych ustawieniach JVM pamięć bezczynnie to ok. 270 MB, a start trwa ok. 2 s (patrz PRD, sekcja 17.3). W kontenerze z limitem 512 MB aplikacja mieści się (ok. 320 MiB bezczynnie). Cel liczbowy dla pamięci i czasu startu nie obowiązuje (PRD, sekcja 3).
- Sesje są w pamięci procesu, więc restart wylogowuje wszystkich, a aplikacji nie da się uruchomić w kilku instancjach na jednym katalogu danych.
- Mapy źródłowe frontendu trafiają do jara.
- Workflow CI (`.github/workflows/ci.yml`) nie został jeszcze uruchomiony (patrz PRD, 17.4).
