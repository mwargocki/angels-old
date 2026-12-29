# Architektura

Ten dokument tłumaczy, jak zbudowana jest aplikacja i dlaczego. Backend jest w Kotlinie i Spring Boot, więc opisany jest zwięźle. Frontend (React i TypeScript) jest opisany obszerniej, z odpowiednikami ze świata JVM.

## Widok z lotu ptaka

```
przeglądarka                                     jeden proces JVM (angels.jar)
┌──────────────────────────┐   HTTP + JSON    ┌──────────────────────────────────────────┐
│ apps/web (React)         │ ───────────────▶ │ apps/api (Spring Boot)                   │
│  komponenty ─ hooki      │ ◀─────────────── │  Security ─ kontrolery ─ serwisy ─ repozytoria │
│  TanStack Query (cache)  │  cookie + CSRF   │  Spring JDBC ─ SQLite  + pliki zdjęć     │
└──────────────────────────┘                  └──────────────────────────────────────────┘
```

W produkcji Spring serwuje też zbudowany frontend (jest w jarze), więc przeglądarka rozmawia z **jednym originem**. Dzięki temu ciasteczko sesji, token CSRF i CSP działają tak samo jak lokalnie. W trybie deweloperskim Vite przekazuje `/api` do Springa, więc origin też jest jeden.

## Repozytorium

| Katalog    | Rola                                                                                       | Narzędzie                              |
| ---------- | ------------------------------------------------------------------------------------------ | -------------------------------------- |
| `apps/api` | backend, jedyny moduł Gradle                                                               | Gradle (Kotlin DSL), Spotless i ktlint |
| `apps/web` | frontend                                                                                   | pnpm, Vite, ESLint, Prettier           |
| korzeń     | `settings.gradle.kts`, `gradle/libs.versions.toml` (katalog wersji), `pnpm-workspace.yaml` |                                        |

Gradle jest jedynym wejściem do budowy: `./gradlew bootJar` instaluje przypięte wersje Node i pnpm (wtyczka node-gradle), buduje `apps/web` i wkłada `dist` do `static/` jara. Do pracy nad samym backendem jest flaga `-PskipWeb`.

Moduł Gradle jest jeden, bo aplikacja ma ok. 10 endpointów i trzy tabele. Podział na moduły dałby ceremonię bez zysku (patrz `docs/adr/0001`).

## Backend (`apps/api`)

Pakiet bazowy `dev.warus.angels`. Kod jest podzielony **według typu klasy**, jak w typowej aplikacji Spring:

```
controller/   kontrolery REST (figurki, zdjęcia, sesja i logowanie, strona)
dto/          kształty odpowiedzi API
service/      logika: AngelService, LoginService, UploadReceiver, LoginRateLimiter, SeedRunner
repository/   dostęp do bazy: AngelRepository, SeedStateRepository
model/        typy i reguły danych: Angel, AngelFields, ImageType, UserAccounts, PasswordHash
storage/      pliki zdjęć na dysku: ImageStorage
security/     Spring Security, ciasteczko sesji, nagłówki odpowiedzi
config/       właściwości, DataSource, filtry, log startowy
exception/    AppException i obsługa błędów
util/         ClientIpResolver, requireUuid, JsonErrors
cli/          polecenie --hash-password
```

Zależności idą z góry na dół: kontrolery wołają serwisy, serwisy repozytoria i `storage`, a wszyscy korzystają z `model`. Klasy w `model` nie zależą od Springa ani JDBC. Nie ma interfejsów z jedną implementacją (`AngelRepository` i `ImageStorage` to zwykłe klasy): interfejs wydzielimy, gdy pojawi się druga implementacja albo potrzeba mocka (patrz ADR 0006). Zasady nie pilnuje test architektury (patrz ADR 0001), tylko konwencja i przegląd kodu.

| Pojęcie       | W tym projekcie                                                      | Gdzie                    |
| ------------- | -------------------------------------------------------------------- | ------------------------ |
| reguły danych | `AngelFields.parse` (wysokość > 0, tekst ≤ 50 znaków)                | `model/Angel.kt`         |
| logika        | `AngelService` (limit 12 zdjęć, nie usuwaj ostatniego)               | `service`                |
| baza          | `AngelRepository` (`JdbcClient`, ręczny SQL)                         | `repository`             |
| pliki zdjęć   | `ImageStorage`                                                       | `storage`                |
| API           | `AngelController`, `ImageController`, `AuthController` i ich DTO     | `controller`, `dto`      |
| błędy         | `AppException` (sealed) → `ApiExceptionHandler` → `{ "error": kod }` | `exception`              |
| migracje      | Flyway: `V1__create_schema.sql`                                      | `resources/db/migration` |
| konfiguracja  | `AngelsProperties` ze zmiennych środowiskowych (`application.yml`)   | `config`                 |

### Droga żądania

1. **Łańcuch Spring Security** (`SecurityConfig`) działa przed routingiem MVC. Odczyt (GET/HEAD) i logowanie są publiczne, **wszystko inne wymaga sesji (401)** i, dla zalogowanych, **tokenu CSRF w `X-CSRF-Token` (403)**. Dotyczy to także tras, których nie ma. Filtr CSRF Springa domyślnie sprawdza token przed autoryzacją, co dałoby gościowi 403 zamiast 401, więc sprawdza token tylko żądania z ważną sesją (`requireCsrfProtectionMatcher`).
2. `ResponseHeadersFilter` (w tym łańcuchu) ustawia `Cache-Control: no-store` dla `/api/**` i CSP dla stron. Pozostałe nagłówki (`nosniff`, `X-Frame-Options`, `Referrer-Policy`) pochodzą ze Spring Security.
3. **Kontroler** parsuje wejście i woła serwis. Zły identyfikator w ścieżce to 404 (nie 400).
4. **Serwis** stosuje reguły i rzuca `AppException` (np. `Conflict("photo_limit")`).
5. **`ApiExceptionHandler`** zamienia wyjątek na status i `{ "error": kod }`. Komunikaty są ogólne, szczegóły idą tylko do logu. Metoda inna niż GET na nieistniejącej ścieżce `/api/**` daje 404, a nie 405 (inaczej obsługa plików statycznych zwracałaby 405).

### Zapis zdjęcia

Zdjęcie przychodzi jako **surowe ciało żądania** z typem obrazu w `Content-Type` (nie multipart): jedno żądanie na plik. `UploadReceiver` sprawdza deklarowany typ (415), długość z nagłówka (413), strumieniuje ciało do `DATA_DIR/tmp/<uuid>`, w trakcie pilnuje rozmiaru i po pierwszych 4096 bajtach sprawdza prawdziwy typ (`ImageType.sniff`), który musi zgadzać się z deklaracją. Dopiero wtedy `AngelService` przenosi plik do `images/<uuid>.<ext>` i zapisuje wiersz w transakcji. Gdy zapis się nie uda, plik jest usuwany. Po odrzuceniu zbyt dużego pliku Tomcat dokańcza odczyt do 64 MB (`server.tomcat.max-swallow-size`), żeby klient dostał 413, a nie zerwane połączenie.

### Logowanie i sesje

- `LoginService`: limit 5 prób na 5 minut na adres (`LoginRateLimiter`: próba liczona od razu, zwracana po sukcesie), weryfikacja hasła o stałym koszcie także dla nieznanego użytkownika (hash-wabik).
- Konta: `AuthConfig.userAccounts` łączy plik (domyślnie `DATA_DIR/users.txt`, tworzony pusty z szablonem, gdy go nie ma; jawny `USERS_FILE` musi istnieć) ze zmienną `USERS_INLINE`, a przy tym samym loginie wygrywa plik. Konta są czytane raz przy starcie (`UserAccounts`).
- Hasła: `PasswordHash` (scrypt przez BouncyCastle). Uszkodzony wpis nigdy nie przechodzi weryfikacji.
- Sesja to zwykła sesja serwletowa (cookie `sid`, w pamięci procesu). Logowanie unieważnia starą sesję i tworzy nową. Ciasteczko wystawia `SessionCookies` (Tomcat nie widzi nagłówków proxy, więc `Secure` ustawiamy sami wg `COOKIE_SECURE` i `TRUST_PROXY`).
- Adres klienta: `ClientIpResolver` (ostatni wpis `X-Forwarded-For` tylko przy `TRUST_PROXY=true`).

### Baza

SQLite w pliku `DATA_DIR/angels.db`, połączenia z puli HikariCP z ustawieniami na każdym połączeniu: klucze obce włączone, `busy_timeout` 5 s i transakcje `IMMEDIATE` (`DataSourceConfig`). Kolejność zdjęć wyznacza kolumna `seq`, która tylko rośnie, więc usunięcie zdjęcia nie renumeruje pozostałych. Transakcjami steruje `AngelService` przez `TransactionOperations`: sprawdzenie limitu i zapis są jedną transakcją, więc równoległe żądania nie przekroczą 12 zdjęć.

Schemat tworzą **wyłącznie migracje Flyway** (`V<n>__<opis>.sql`), a kod aplikacji niczego w nim nie zmienia. Świeża baza dostaje V1 przy pierwszym starcie. Flyway jest skonfigurowany domyślnie, bez baseline: baza, która nie ma historii Flyway, a nie jest pusta, jest odrzucana przy starcie (pilnuje tego test). Nowa zmiana schematu to nowy plik migracji; istniejących się nie edytuje, bo Flyway porównuje ich sumy kontrolne.

## Frontend (`apps/web`)

Podział według funkcji, nie według rodzaju plików:

```
src/
  app/             App (dostawcy kontekstu, trasy), AppLayout, createQueryClient
  features/
    gallery/       GalleryPage (składa stronę), GalleryGrid, AngelCard, hooki animacji
    search/        SearchPanel, filter.ts (czysta logika)
    picker/        MultiSelectPicker (lista z polami wyboru)
    viewer/        Viewer (pełny ekran), useTurntable, rotation.ts
    auth/          AuthProvider, AuthBar, LoginDialog
    angel-editor/  AddAngelPanel, EditDialog, AngelFields
    effects/       StarryBackground (canvas), SiteTitle, fx.ts (iskry, lot zdjęcia)
  shared/
    contract/      schematy Zod, typy DTO, kody błędów, limity (kontrakt API po stronie klienta)
    api/           client.ts (fetch + CSRF), endpoints.ts, queries.ts (TanStack Query), messages.ts
    ui/            Modal (natywny <dialog>), Toast, Confirm, ColorSwatch
    lib/           colors.ts, text.ts, motion.ts, useCountUp, useLatest
  styles/          tokeny i prymitywy (globalne); style funkcji to *.module.css
```

Zależności idą w jedną stronę: `features` używają `shared`, a `shared` niczego z `features` nie importuje.

### Kontrakt API po stronie klienta

`shared/contract` opisuje dane **raz**: schemat Zod daje i typ (`z.infer`), i walidację formularzy. Komunikatem walidacji jest **kod błędu** (`invalid_height`), który klient zamienia na polski tekst w `shared/api/messages.ts`. Te same kody zwraca backend, więc każda reguła danych istnieje w dwóch miejscach: w `AngelFields.parse` (Kotlin) i w schemacie Zod (TypeScript). Rozjazd wyłapują testy e2e, które idą przez prawdziwy backend. Odpowiednik z JVM: Bean Validation na DTO, tyle że klient i serwer to dwa języki, więc kontraktu nie da się współdzielić klasą.

### React w pigułce (dla programisty Javy)

- **Komponent** to funkcja, która dla danych (`props`) i stanu zwraca opis interfejsu (JSX). Nie zmieniasz DOM-u ręcznie, tylko zmieniasz stan, a React przerysowuje różnice.
- **Stan** to `useState`. Jego zmiana wywołuje ponowny render komponentu. Dane pochodne wylicza się podczas renderu, zamiast kopiować je do kolejnego stanu.
- **Efekt** (`useEffect`) służy do synchronizacji z czymś spoza Reacta: timery, nasłuchiwanie zdarzeń, `fetch`, DOM. To nie jest miejsce na ustawianie stanu, który da się wyliczyć. Reguły `eslint-plugin-react-hooks` pilnują tego w CI.
- **Hook niestandardowy** (`useCountUp`, `useReveal`, `useTurntable`) to funkcja `useXxx`, która łączy stan i efekty w jedną, wielokrotnie używaną całość. Najbliżej jej do małej klasy z cyklem życia.
- **Kontekst** (`AuthProvider`, `ToastProvider`) przekazuje wartość w dół drzewa bez przekazywania jej przez każdy poziom, jak wstrzykiwanie zależności zakresu żądania.
- **`key`** w listach mówi Reactowi, który element jest którym. Zmiana `key` tworzy komponent od nowa, co jest użyteczne do zerowania stanu.

### Dane z serwera: TanStack Query

Lista figurek i sesja to **stan serwera**. Trzyma go TanStack Query (cache, stany ładowania i błędu), a nie własny stan komponentów. Po każdej zmianie odpowiedź serwera jest wpisywana do cache, więc lista odświeża się bez ponownego pobierania. Zwykły stan Reacta zostaje dla rzeczy lokalnych (otwarte okna, wpisany filtr). Odpowiednik: warstwa cache nad klientem HTTP z automatycznym unieważnianiem, jak Caffeine i Spring Cache, tylko w przeglądarce.

### Formularze, animacje, style

`react-hook-form` zarządza polami, a `zodResolver` waliduje je schematem z `shared/contract`. Animacje są w CSS i Web Animations API, opakowane w hooki, i każda respektuje `prefers-reduced-motion`. Prymitywy (przyciski, pola, panele, tokeny) są globalnymi plikami w `styles/`, a style konkretnej funkcji leżą obok komponentu w `*.module.css`. CSP zabrania `style-src 'unsafe-inline'`, więc style idą do osobnych plików, a wartości dynamiczne przez właściwość `style` (CSSOM, którą CSP dopuszcza).

## Testy

| Poziom                            | Narzędzie                                                        | Co sprawdza                                                                                                |
| --------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| jednostkowe backend               | JUnit 5, AssertJ                                                 | reguły danych, wykrywanie typu, hasła (z wektorem referencyjnym z niezależnej implementacji), limiter, CLI |
| integracyjne backend              | JUnit 5 na prawdziwym serwerze (losowy port, katalog tymczasowy) | API: dane, bezpieczeństwo, uprawnienia, limity, sesje, trwałość, migracje                                  |
| jednostkowe i komponenty frontend | Vitest, Testing Library                                          | schematy, filtr, kolory, obrót, lista wyboru, klient HTTP                                                  |
| e2e                               | Playwright (Chrome) na zbudowanym jarze                          | scenariusz z PRD w prawdziwej przeglądarce, układ 360 px, ograniczony ruch                                 |

Testy integracyjne uruchamiają `Application` programowo (`TestServer`) z argumentami wiersza poleceń, które mają najwyższy priorytet konfiguracji. Do testów wygasania sesji jest hak `TestHooks` (tylko w katalogu testów), bo Tomcat liczy czas sesji w pełnych minutach.

## Jak dodać pole do figurki (przykład przekrojowy)

1. `apps/api/.../model/Angel.kt`: pole w `AngelFields` i reguła w `parse`.
2. Migracja Flyway (`V3__…sql`) z nową kolumną; `repository/AngelRepository`: zapytania i mapowanie; `dto/AngelDto.kt`: pole odpowiedzi; `controller/AngelController`: parametry.
3. `apps/web/src/shared/contract/angel.ts` (schemat Zod i typ), kod błędu w `errors.ts` i tekst w `shared/api/messages.ts`.
4. Pole w `AngelFields.tsx`, wyświetlenie w `AngelCard.tsx` i `Viewer.tsx`.
5. Kompilator wskaże miejsca, które pominięto po stronie TypeScript. Po stronie Kotlina pilnują tego testy integracyjne. Dodaj test w `apps/api/src/test` i scenariusz w `apps/web/e2e`.

## Decyzje i ich uzasadnienie

Szczegóły w `docs/adr/`. W skrócie:

- **Spring MVC i blokujące JDBC** zamiast WebFlux: ok. 10 endpointów i SQLite, więc model reaktywny nie dałby zysku.
- **SQLite i Spring JDBC** zamiast Postgresa lub JPA: jeden plik bez infrastruktury, a trzy tabele nie potrzebują ORM-a. Dostęp do danych jest w jednej klasie (`AngelRepository`), więc zmiana bazy to przepisanie jej SQL-a i migracja.
- **Sesja w ciasteczku i token CSRF** zamiast JWT: jedna aplikacja z jednym originem, a sesja daje natychmiastowe unieważnienie przy wylogowaniu.
- **Jeden jar z frontendem**: jedna jednostka wdrożenia, jeden origin, a obraz Dockera tylko go opakowuje.
- **Brak biblioteki UI i animacji**: zachowujemy własny wygląd, a animacje są krótkie i opisane w CSS.
