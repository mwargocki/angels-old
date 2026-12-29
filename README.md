# Angel Gallery

Strona „Galeria aniołów”: kolekcja figurek z właściwościami (wysokość, kolor, materiał, rodzaj) i kilkoma zdjęciami, które można obracać jak na talerzu obrotowym. Goście przeglądają i wyszukują, zalogowani właściciele dodają, edytują i kasują. Interfejs jest po polsku. Specyfikacja: [`plan/prd.md`](plan/prd.md). Jak to jest zbudowane i dlaczego: [`docs/architecture.md`](docs/architecture.md).

**Stack:** TypeScript w całym projekcie. Backend: Fastify, Drizzle ORM, SQLite. Frontend: React 19, Vite, TanStack Query. Testy: Vitest i Playwright. Monorepo pnpm.

```
apps/api        backend (Fastify, Drizzle, SQLite)
apps/web        frontend (React, Vite)
packages/shared kontrakt API: schematy Zod, typy, kody błędów, limity
```

## Wymagania

- Node.js ≥ 22.13
- pnpm 10 (`npm install -g pnpm` albo `corepack enable`)

## Uruchomienie

```sh
pnpm install
cp .env.example .env            # i uzupełnij konta (patrz niżej)
pnpm dev                        # frontend: http://localhost:5173, API: http://127.0.0.1:3000
```

`pnpm dev` uruchamia razem API (z automatycznym przeładowaniem) i serwer deweloperski Vite, który przekazuje `/api` do API, więc ciasteczka sesji działają tak samo jak w produkcji.

Wersja produkcyjna (jeden proces, API serwuje też zbudowany frontend):

```sh
pnpm start                      # buduje całość i startuje na http://127.0.0.1:3000
```

Bez skonfigurowanych kont galeria jest tylko do odczytu (serwer pisze o tym przy starcie). Pierwsze uruchomienie tworzy 6 figurek startowych (po 3 zdjęcia). Nie wracają po skasowaniu. Istniejące dane z poprzedniej wersji aplikacji (`data/` w korzeniu repozytorium) działają bez zmian.

## Konfiguracja

Wszystko przez zmienne środowiskowe (lokalnie wygodnie przez plik `.env`, patrz [`.env.example`](.env.example)):

| Zmienna           | Domyślnie          | Znaczenie                                                                     |
| ----------------- | ------------------ | ----------------------------------------------------------------------------- |
| `PORT`            | `3000`             | port                                                                          |
| `HOST`            | `127.0.0.1`        | adres nasłuchu (w kontenerze `0.0.0.0`)                                       |
| `DATA_DIR`        | `data/` w korzeniu | katalog z danymi (baza i zdjęcia)                                             |
| `MAX_PHOTO_MB`    | `5`                | maksymalny rozmiar jednego zdjęcia                                            |
| `SESSION_MINUTES` | `30`               | wygaśnięcie sesji po bezczynności                                             |
| `COOKIE_SECURE`   | `false`            | `true` = ciasteczko sesji zawsze z flagą `Secure`                             |
| `TRUST_PROXY`     | `false`            | `true` = adres klienta i `https` brane z nagłówków proxy (patrz niżej)        |
| `USERS_FILE`      | –                  | plik z kontami (jedna para `login:hash` na linię)                             |
| `ANGELS_USERS`    | –                  | konta wprost w zmiennej (pary `login:hash` oddzielone spacją lub przecinkiem) |
| `LOG_LEVEL`       | `info`             | poziom logów Fastify (`silent`, `warn`, `info`, `debug`)                      |
| `WEB_DIST_DIR`    | `apps/web/dist`    | zbudowany frontend do serwowania (bez niego działa samo API)                  |
| `MIGRATIONS_DIR`  | `apps/api/drizzle` | migracje bazy                                                                 |

Domyślny `DATA_DIR` to `data/` w miejscu, z którego uruchomiono pnpm (INIT_CWD). W `.env` podawaj ścieżkę bezwzględną, bo względna liczy się od katalogu `apps/api`.

### Konta użytkowników

Konta definiuje operator **poza repozytorium**. Nie ma rejestracji ani domyślnych haseł. Login rozróżnia wielkość liter i nie może zawierać spacji, przecinków ani dwukropków.

Wygenerowanie wpisu (hasło wpisujesz w ukrytym prompcie, dwa razy):

```sh
pnpm hash-password alice
# alice:scrypt$32768$8$3$....$....
```

Gdy standardowe wejście nie jest terminalem, hasło jest czytane z niego, np. `printf '%s' "$HASLO" | pnpm hash-password alice`.

Wynik wklej do `.env` jako `ANGELS_USERS=...` albo do osobnego pliku (poza repozytorium, `chmod 600`) wskazanego przez `USERS_FILE`. Zmiana kont wymaga restartu. Hasła są przechowywane jako `scrypt` (N=2¹⁵, r=8, p=3, sól 16 B). Akceptowany jest też starszy format `pbkdf2-sha256$<iteracje>$<sól b64>$<klucz b64>`.

## Docker

```sh
docker compose up --build       # http://localhost:3000, dane w wolumenie "angels-data"
```

Konta ustaw w `.env` (znak `$` w wartościach zapisz jako `$$`, wymóg Compose). Obraz to jeden kontener: Fastify serwuje API i frontend, a dane leżą w `/data`.

## Kopia zapasowa

Wszystko, co trzeba zachować, jest w `DATA_DIR` (`angels.db` i `images/`). Kopia to skopiowanie katalogu, **najlepiej przy zatrzymanej aplikacji** (SQLite w trakcie zapisu może dać niespójną kopię). Nie uruchamiaj dwóch instancji na jednym katalogu danych. Katalog `tmp/` w środku jest czyszczony przy starcie.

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
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;   # nadpisz, nie doklejaj
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Przy `TRUST_PROXY=true` aplikacja bierze **ostatni** wpis `X-Forwarded-For`, czyli ten dopisany przez proxy.

## Testy i jakość

```sh
pnpm check          # typy (tsc), ESLint i Prettier w całym monorepo
pnpm test           # Vitest: schematy, API (na prawdziwym serwerze), logika i komponenty frontendu
pnpm e2e            # Playwright w prawdziwej przeglądarce (buduje całość i startuje własny serwer)
pnpm format         # Prettier --write
```

- **API** (`apps/api/test`): zachowania danych, bezpieczeństwa, uprawnień, limitów i trwałości na prawdziwym serwerze z tymczasowym katalogiem danych.
- **Frontend** (`apps/web/src/**/*.test.*`): czysta logika (wyszukiwanie, kolory, obrót), klient API i komponenty (Testing Library).
- **E2E** (`apps/web/e2e`): scenariusz akceptacyjny z PRD (sekcja 13). Lokalnie używa zainstalowanego Chrome, w CI przeglądarki Playwrighta (`pnpm --filter @angels/web exec playwright install chromium`).

CI (`.github/workflows/ci.yml`) uruchamia sprawdzenia, testy i build na Node 22 i 24, osobno e2e oraz budowanie obrazu Dockera.

## Bezpieczeństwo (skrót)

- Odczyt jest publiczny. **Każde żądanie inne niż GET/HEAD** (poza logowaniem) wymaga sesji (401) i tokenu CSRF w nagłówku `X-CSRF-Token` (403). Dotyczy to także nieistniejących tras, więc przyszłe operacje są chronione domyślnie.
- Logowanie przyjmuje tylko `application/json`. Zły login i złe hasło dają tę samą odpowiedź, a hash obliczany jest też dla nieznanego użytkownika (podobny czas).
- Limit: 5 nieudanych prób na 5 minut na adres klienta, potem 429, także przy poprawnym haśle. Próba jest liczona od razu, więc równoległe zgadywanie jej nie obchodzi.
- Ciasteczko `sid`: `HttpOnly`, `SameSite=Lax`, `Secure` za HTTPS. Nowy identyfikator przy każdym logowaniu. Sesje są w pamięci procesu, więc restart ich kończy.
- Wgrywane zdjęcia: typ jest rozpoznawany po zawartości (PNG, JPEG, GIF, WebP, SVG) i musi zgadzać się z nagłówkiem. Pliki puste i ponad limit są odrzucane (413), a strumień trafia na dysk bez ładowania całości do pamięci. Nazwy plików od klienta nie są używane. Zdjęcia idą z `Content-Security-Policy: sandbox`, `nosniff` i długim cache (`immutable`). Para (figurka, zdjęcie) musi się zgadzać, inaczej 404.
- Strona ma ścisłe CSP (`script-src 'self'`, `style-src 'self'`). Dane użytkownika są wstawiane wyłącznie jako tekst. Próbka koloru pojawia się tylko dla poprawnego koloru CSS.

## Znane ograniczenia

- **Zdjęcia nie są zmniejszane** ani nie mają miniatur. Karty ładują oryginały (do 5 MB), więc duże zdjęcia obciążają łącze.
- **Sesje są w pamięci** jednego procesu: restart wylogowuje, a skalowanie na kilka instancji wymagałoby wspólnego magazynu sesji.
- **Bazy w starszym formacie** (bez kolumny `kind`) nie są już uaktualniane automatycznie. Uruchom taką bazę raz w poprzedniej wersji aplikacji (z historii git sprzed przepisania na TypeScript).
