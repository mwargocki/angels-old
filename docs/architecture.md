# Architektura

Ten dokument tłumaczy, jak zbudowana jest aplikacja i dlaczego. Jest pisany z myślą o programiście Javy i Kotlina, który poznaje TypeScript i Reacta, więc przy większości pojęć jest odpowiednik ze świata JVM.

## Widok z lotu ptaka

```
przeglądarka                                     serwer (jeden proces Node)
┌──────────────────────────┐   HTTP + JSON    ┌──────────────────────────────────────┐
│ apps/web (React)         │ ───────────────▶ │ apps/api (Fastify)                   │
│  komponenty ─ hooki      │ ◀─────────────── │  trasy ─ serwisy ─ repozytoria       │
│  TanStack Query (cache)  │  cookie + CSRF   │  Drizzle ─ SQLite  + pliki zdjęć     │
└──────────────┬───────────┘                  └──────────────────┬───────────────────┘
               │                                                 │
               └──────────────  packages/shared  ────────────────┘
                   schematy Zod, typy DTO, kody błędów, limity
```

W produkcji Fastify serwuje też zbudowany frontend, więc przeglądarka rozmawia z **jednym originem**. Dzięki temu ciasteczko sesji, token CSRF i CSP działają tak samo jak lokalnie (w trybie deweloperskim Vite przekazuje `/api` do Fastify).

## Monorepo

| Pakiet            | Rola                                         | Odpowiednik w Gradle                |
| ----------------- | -------------------------------------------- | ----------------------------------- |
| `packages/shared` | kontrakt API: schematy, typy, limity         | moduł `api-contract` / `common`     |
| `apps/api`        | backend                                      | moduł z aplikacją Spring/Ktor       |
| `apps/web`        | frontend                                     | moduł frontendowy                   |
| `pnpm-workspace`  | jedno repozytorium, wspólne zależności       | `settings.gradle.kts` z `include()` |
| `tsconfig.base`   | wspólne, restrykcyjne ustawienia kompilatora | konwencje w `buildSrc`              |

`@angels/shared` jest wskazywany jako `workspace:*`, czyli zawsze używana jest lokalna wersja. Pakiet jest publikowany jako źródła TypeScript (bez kroku budowania): Vite i Vitest czytają je wprost, a przy budowaniu API `tsup` wbudowuje je w jeden plik.

## Kontrakt w jednym miejscu (`packages/shared`)

Najważniejsza decyzja projektowa: **schemat opisuje dane raz, a typ i walidacja z niego wynikają**.

```ts
export const angelInputSchema = z.object({ height: heightSchema, color: colorSchema, ... });
export type AngelInput = z.infer<typeof angelInputSchema>;   // typ wyprowadzony ze schematu
```

Ten sam schemat sprawdza żądania w API (`fastify-type-provider-zod`) i pola formularzy we frontendzie (`react-hook-form` + `zodResolver`). Komunikatem walidacji jest **kod błędu** (`invalid_height`), który klient zamienia na polski tekst. Odpowiednik z JVM: Bean Validation na współdzielonym DTO, tyle że typ nie jest osobną klasą, tylko wynika ze schematu.

Zmiana kształtu danych w jednym miejscu psuje kompilację w drugim, zanim cokolwiek uruchomisz.

## Backend (`apps/api`)

Warstwy jak w Springu, ale bez frameworka wstrzykiwania zależności. Zależności łączy ręcznie jedna funkcja:

```
server.ts          punkt wejścia: konfiguracja, nasłuch, zamykanie (SIGINT/SIGTERM)
app.ts             buildApp(config): korzeń kompozycji, odpowiednik @Configuration
config/            zmienne środowiskowe sparsowane Zodem
db/                schema.ts (Drizzle), client.ts (otwarcie bazy, migracje)
plugins/           security-headers, auth (sesja + domyślna odmowa), error-handling, web (statyczne)
modules/
  angels/          angels.routes ─▶ angel.service ─▶ angel.repository (interfejs) ─▶ drizzle-angel.repository
  images/          images.routes, upload (strumień + sprawdzenie typu), image-storage, image-types
  auth/            auth.routes, auth.service, password (scrypt), session-store, login-limiter
seed/              6 figurek startowych i generator SVG
```

| Pojęcie           | W tym projekcie                                           | Znane z JVM                       |
| ----------------- | --------------------------------------------------------- | --------------------------------- |
| trasa             | `*.routes.ts`: mapuje HTTP na wywołanie serwisu           | `@RestController`                 |
| serwis            | `AngelService`: reguły (limit 12 zdjęć, ostatnie zdjęcie) | `@Service`                        |
| repozytorium      | interfejs `AngelRepository` + implementacja Drizzle       | Spring Data / DAO                 |
| korzeń kompozycji | `buildApp()` tworzy obiekty i przekazuje je jawnie        | kontekst DI                       |
| plugin Fastify    | funkcja rejestrująca hooki i trasy                        | moduł / `@Configuration` + filtry |
| hook `onRequest`  | domyślna odmowa: sesja i CSRF przed routingiem            | `OncePerRequestFilter`            |
| obsługa błędów    | `setErrorHandler` zamienia wyjątki na `{ "error": kod }`  | `@ControllerAdvice`               |
| migracje          | `drizzle-kit generate`, pliki SQL w `apps/api/drizzle`    | Flyway / Liquibase                |
| `app.inject()`    | żądanie w teście bez otwierania portu                     | `MockMvc`                         |

### Droga żądania

1. **Hook `onRequest`** (`plugins/auth.ts`): odczyt sesji z ciasteczka. Każde żądanie inne niż GET/HEAD (poza logowaniem) wymaga sesji (401) i tokenu CSRF (403). Dzieje się to **przed** dopasowaniem trasy i odczytem ciała, więc obejmuje także trasy, których nie ma.
2. **Parser ciała**: JSON dla zwykłych tras. Trasy uploadu zdjęć mają osobny, enkapsulowany kontekst, który przekazuje ciało jako surowy strumień. Domyślny parser `text/plain` jest usunięty, bo takie ciało może wysłać formularz z obcej strony bez CORS.
3. **Walidacja** ze schematu Zod (parametry, zapytanie, ciało). Zły identyfikator w ścieżce to 404, a nie 400.
4. **Handler** woła serwis. Serwis zwraca dane albo rzuca `AppError(status, kod)`.
5. **Odpowiedź** jest sprawdzana ze schematem (`serializerCompiler`), więc API nie wyśle kształtu, którego typy nie przewidują.

### Zapis zdjęcia

`receiveUpload` strumieniuje ciało do pliku tymczasowego, sprawdza po pierwszych bajtach prawdziwy typ obrazu (musi zgadzać się z deklaracją), pilnuje limitu rozmiaru w trakcie odbioru i dopiero potem plik trafia do `images/<uuid>.<ext>`. `AngelService` zapisuje wiersz w bazie, a gdy to się nie uda, usuwa plik.

### Baza

SQLite w trybie jednego procesu: wszystkie operacje `better-sqlite3` są synchroniczne, więc sekwencja „sprawdź limit, potem zapisz” w jednym wywołaniu serwisu nie może zostać przerwana przez inne żądanie. Kolejność zdjęć wyznacza kolumna `seq`, która tylko rośnie (usunięcie zdjęcia nie renumeruje pozostałych).

## Frontend (`apps/web`)

Podział według funkcji, nie według rodzaju plików:

```
app/               App (dostawcy kontekstu, trasy), AppLayout, createQueryClient
features/
  gallery/         GalleryPage (składa stronę), GalleryGrid, AngelCard, hooki animacji
  search/          SearchPanel, filter.ts (czysta logika)
  picker/          MultiSelectPicker (lista z polami wyboru)
  viewer/          Viewer (pełny ekran), useTurntable, rotation.ts
  auth/            AuthProvider, AuthBar, LoginDialog
  angel-editor/    AddAngelPanel, EditDialog, AngelFields
  effects/         StarryBackground (canvas), SiteTitle, fx.ts (iskry, lot zdjęcia)
shared/
  api/             client.ts (fetch + CSRF), endpoints.ts, queries.ts (TanStack Query), messages.ts
  ui/              Modal (natywny <dialog>), Toast, Confirm, ColorSwatch
  lib/             colors.ts, text.ts, motion.ts, useCountUp, useLatest
styles/            tokeny i prymitywy (globalne); style funkcji to *.module.css
```

Zależności idą w jedną stronę: `features` używają `shared`, a `shared` niczego z `features` nie importuje.

### React w pigułce (dla programisty Javy)

- **Komponent** to funkcja, która dla danych (`props`) i stanu zwraca opis interfejsu (JSX). Nie zmieniasz DOM-u ręcznie, tylko zmieniasz stan, a React przerysowuje różnice. Stary kod robił to ręcznie (`gallery.render/add/update/remove`).
- **Stan** to `useState`. Jego zmiana wywołuje ponowny render komponentu. Dane pochodne wylicza się podczas renderu, zamiast kopiować je do kolejnego stanu.
- **Efekt** (`useEffect`) służy do synchronizacji z czymś spoza Reacta: timery, nasłuchiwanie zdarzeń, `fetch`, DOM. To nie jest miejsce na ustawianie stanu, który da się wyliczyć. Reguły `eslint-plugin-react-hooks` pilnują tego w CI i kilka razy wymusiły lepszy projekt (np. stan wyprowadzany zamiast ustawianego w efekcie).
- **Hook niestandardowy** (`useCountUp`, `useReveal`, `useTurntable`) to funkcja `useXxx`, która łączy stan i efekty w jedną, wielokrotnie używaną całość. Najbliżej jej do małej klasy z cyklem życia.
- **Kontekst** (`AuthProvider`, `ToastProvider`) przekazuje wartość w dół drzewa bez przekazywania jej przez każdy poziom, jak wstrzykiwanie zależności zakresu żądania.
- **`key`** w listach mówi Reactowi, który element jest którym. Zmiana `key` tworzy komponent od nowa, co jest użyteczne do zerowania stanu (np. sesja podglądu).

### Dane z serwera: TanStack Query

Lista figurek i sesja to **stan serwera**. Trzyma go TanStack Query (cache, stany ładowania i błędu), a nie własny stan komponentów. Po każdej zmianie odpowiedź serwera jest wpisywana do cache (`upsertAngel`), więc lista odświeża się bez ponownego pobierania. Zwykły stan Reacta zostaje dla rzeczy lokalnych (otwarte okna, wpisany filtr).

Odpowiednik: warstwa cache nad klientem HTTP z automatycznym unieważnianiem, jak Caffeine + Spring Cache, tylko po stronie przeglądarki.

### Formularze

`react-hook-form` zarządza polami, a `zodResolver(angelInputSchema)` waliduje je tym samym schematem co API. Błędy (kody) zamieniane są na polskie komunikaty w `shared/api/messages.ts`.

### Animacje

Zostały na CSS i Web Animations API, opakowane w hooki. Każdy efekt respektuje `prefers-reduced-motion`. Efekty pracujące na DOM poza Reactem (iskry, lot zdjęcia z karty do podglądu) są w `features/effects/fx.ts` i tworzą własne, samosprzątające się elementy.

### Style

Prymitywy (przyciski, pola, panele, tokeny kolorów) są globalnymi plikami w `styles/`. Style konkretnej funkcji leżą obok komponentu w `*.module.css` (CSS Modules: nazwy klas są lokalne dla pliku). CSP zabrania `style-src 'unsafe-inline'`, więc style idą do osobnych plików, a wartości dynamiczne przez CSSOM (React ustawia je właściwością `style`, co CSP dopuszcza).

## Testy

| Poziom       | Narzędzie                 | Co sprawdza                                                                         |
| ------------ | ------------------------- | ----------------------------------------------------------------------------------- |
| jednostkowe  | Vitest                    | czyste funkcje: schematy, filtr, kolory, obrót, hasła, limiter                      |
| integracyjne | Vitest + prawdziwy serwer | API: dane, bezpieczeństwo, uprawnienia, limity, trwałość, baza z poprzedniej wersji |
| komponenty   | Testing Library           | lista wyboru, panel wyszukiwania, klient HTTP                                       |
| e2e          | Playwright                | scenariusz z PRD w prawdziwej przeglądarce, układ 360 px, ograniczony ruch          |

Testy API uruchamiają prawdziwy serwer na losowym porcie z tymczasowym katalogiem danych, więc sprawdzają też to, czego nie widać w testach jednostkowych (nagłówki, ciasteczka, strumienie, 413).

## Jak dodać pole do figurki (przykład przekrojowy)

1. `packages/shared/src/angel.ts`: dodaj pole do `angelInputSchema` i `angelSchema` oraz kod błędu w `errors.ts`.
2. `apps/api/src/db/schema.ts`: dodaj kolumnę, potem `pnpm --filter @angels/api db:generate` (powstaje migracja SQL do przejrzenia).
3. `drizzle-angel.repository.ts`: mapowanie wiersza na `Angel` i zapis.
4. `apps/web`: pole w `AngelFields.tsx`, wyświetlenie w `AngelCard.tsx` i `Viewer.tsx`, komunikat w `messages.ts`.
5. Kompilator wskaże każde miejsce, które pominięto. Dodaj test w `apps/api/test` i scenariusz w `apps/web/e2e`.

## Decyzje i ich uzasadnienie

- **Fastify zamiast NestJS**: aplikacja ma około 10 endpointów, a własny potok zabezpieczeń (domyślna odmowa, CSRF, upload strumieniem) mapuje się wprost na hooki i pluginy. NestJS dodałby ceremonię bez zysku. Warstwy repozytorium i serwisu zostały jawnie, więc struktura jest znajoma.
- **SQLite + Drizzle zamiast JSON-a lub Postgresa**: jeden plik bez infrastruktury, a transakcje i spójność kosztują tyle co nic. Dostęp przez interfejs repozytorium pozwala wymienić magazyn.
- **Własny kod sesji i limitera** zamiast pluginów: mają specyficzne zachowanie (zwrot próby po sukcesie, wymiana identyfikatora sesji), które chronią testy.
- **React Router, ale bez SSR**: aplikacja jest SPA za logowaniem, więc renderowanie po stronie serwera niczego nie daje.
- **Brak biblioteki UI i animacji**: zachowujemy własny wygląd, a animacje są krótkie i dobrze opisane w CSS.
