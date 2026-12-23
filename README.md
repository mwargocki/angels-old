# Angel Gallery

Strona „Galeria aniołów”: kolekcja figurek z właściwościami (wysokość, kolor, materiał) i kilkoma zdjęciami, które można obracać jak na talerzu obrotowym. Goście przeglądają i wyszukują, zalogowani właściciele dodają, edytują i kasują. Interfejs jest po angielsku. Specyfikacja: [`plan/prd.md`](plan/prd.md).

**Stack:** Node.js (≥ 22.13) bez żadnych zależności npm: `node:http`, wbudowany `node:sqlite` i `node:crypto`. Frontend to zwykły HTML/CSS i moduły ES, bez kroku budowania. Jeden proces, jeden katalog z danymi.

## Uruchomienie

```sh
npm start                       # http://127.0.0.1:3000
```

Każda figurka ma wysokość, kolor, materiał i opcjonalny rodzaj (np. Hanging, Standing, Magnet; wpisuje się go samodzielnie). Kolor, materiał i rodzaj wybiera się z list z polami wyboru: lista zawiera dokładnie to, co mają dodane figurki, wpisanie zawęża ją, a nową nazwę można dodać Enterem. Można zaznaczyć kilka wartości (zapisują się po przecinku, np. `red, gold`). W wyszukiwarce figurka musi mieć wszystkie zaznaczone wartości. Bazy z wcześniejszych wersji są uzupełniane i przekształcane automatycznie przy starcie.

Bez skonfigurowanych kont galeria jest tylko do odczytu (serwer pisze o tym przy starcie). Pierwsze uruchomienie tworzy 6 figurek startowych (po 3 zdjęcia). Nie wracają po skasowaniu.

## Konfiguracja

Wszystko przez zmienne środowiskowe:

| Zmienna | Domyślnie | Znaczenie |
|---|---|---|
| `PORT` | `3000` | port |
| `HOST` | `127.0.0.1` | adres nasłuchu (w kontenerze ustaw `0.0.0.0`) |
| `DATA_DIR` | `./data` | katalog z danymi (baza i zdjęcia) |
| `MAX_PHOTO_MB` | `5` | maksymalny rozmiar jednego zdjęcia |
| `SESSION_MINUTES` | `30` | wygaśnięcie sesji po bezczynności |
| `COOKIE_SECURE` | `false` | `true` = ciasteczko sesji zawsze z flagą `Secure` |
| `TRUST_PROXY` | `false` | `true` = adres klienta i `https` brane z nagłówków proxy (patrz niżej) |
| `USERS_FILE` | – | plik z kontami (jedna para `login:hash` na linię) |
| `ANGELS_USERS` | – | konta wprost w zmiennej (pary `login:hash` oddzielone spacją lub przecinkiem) |

### Konta użytkowników

Konta definiuje operator **poza repozytorium**. Nie ma rejestracji ani domyślnych haseł. Login rozróżnia wielkość liter i nie może zawierać spacji, przecinków ani dwukropków.

Wygenerowanie wpisu (hasło wpisujesz w ukrytym prompcie, dwa razy):

```sh
npm run -s hash-password -- alice
# alice:scrypt$32768$8$3$....$....
```

(`-s` wycisza nagłówek npm. Gdy standardowe wejście nie jest terminalem, hasło jest czytane z niego, na przykład `printf '%s' "$HASLO" | npm run -s hash-password -- alice`.)

Wynik wklej do pliku, na przykład `users.txt` (poza repozytorium, `chmod 600`), i uruchom:

```sh
USERS_FILE=/etc/angels/users.txt npm start
```

Zmiana kont wymaga restartu. Hasła są przechowywane jako `scrypt` (N=2¹⁵, r=8, p=3, sól 16 B). Zgodność wstecz: `pbkdf2-sha256$<iteracje>$<sól b64>$<klucz b64>` (format ze starej aplikacji, sekcja 15 PRD).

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
npm test            # testy zachowań (dane, bezpieczeństwo, uprawnienia, limity, trwałość)
npm run check       # składnia wszystkich plików JS oraz proste reguły formatu (tabulatory, spacje na końcu, końcowy newline)
npm run e2e         # scenariusz akceptacyjny z PRD (sekcja 13) w prawdziwym Chrome; wymaga zainstalowanego Chrome
npm run measure     # czas startu i pamięć procesu (RSS)
```

`npm run e2e` steruje Chrome przez protokół DevTools własnym, bezzależnościowym sterownikiem (`e2e/cdp.js`). Chrome jest szukany w standardowych miejscach, a inną ścieżkę podaj w `CHROME_PATH`. Zrzuty ekranu trafiają do katalogu tymczasowego (`SHOTS_DIR` zmienia miejsce).

CI (`.github/workflows/ci.yml`) uruchamia `check` i `test` na Node 22 i 24.

## Bezpieczeństwo (skrót)

- Odczyt jest publiczny. **Każde żądanie inne niż GET/HEAD** (poza logowaniem) wymaga sesji (401) i tokenu CSRF w nagłówku `X-CSRF-Token` (403). Dotyczy to także nieistniejących tras, więc przyszłe operacje są chronione domyślnie.
- Logowanie przyjmuje tylko `application/json`. Zły login i złe hasło dają tę samą odpowiedź, a hash obliczany jest też dla nieznanego użytkownika (podobny czas).
- Limit: 5 nieudanych prób na 5 minut na adres klienta, potem 429, także przy poprawnym haśle. Próba jest liczona od razu, więc równoległe zgadywanie jej nie obchodzi.
- Ciasteczko `sid`: `HttpOnly`, `SameSite=Lax`, `Secure` za HTTPS. Nowy identyfikator przy każdym logowaniu. Sesje są w pamięci procesu, więc restart ich kończy.
- Wgrywane zdjęcia: typ jest rozpoznawany po zawartości (PNG, JPEG, GIF, WebP, SVG) i musi zgadzać się z nagłówkiem. Pliki puste i ponad limit są odrzucane (413), a strumień trafia na dysk bez ładowania całości do pamięci. Nazwy plików od klienta nie są używane. Zdjęcia idą z `Content-Security-Policy: sandbox`, `nosniff` i długim cache (`immutable`). Para (figurka, zdjęcie) musi się zgadzać, inaczej 404.
- Strona ma ścisłe CSP (`script-src 'self'`, `style-src 'self'`). Dane użytkownika są wstawiane wyłącznie jako tekst. Próbka koloru pojawia się tylko dla poprawnego koloru CSS.

## Układ kodu

```
server.js            punkt wejścia
src/app.js           routing, domyślna odmowa, pliki statyczne
src/auth.js          hasła (scrypt), sesje, limit prób logowania
src/store.js         SQLite + katalog zdjęć
src/images.js        rozpoznawanie typu, odbiór uploadu strumieniem, serwowanie zdjęć
src/seed.js          6 figurek startowych (rysunki SVG generowane w kodzie)
public/              frontend (bez budowania): index.html, css/, js/
test/                testy zachowań (node --test)
e2e/                 scenariusz akceptacyjny w Chrome i pomiar zasobów
tools/               generator hasha, prosta kontrola jakości
```

## Znane ograniczenia

- **Zdjęcia nie są zmniejszane** do ok. 1600 px ani nie mają miniatur (wymaganie z sekcji 3 PRD). To świadoma decyzja na ten etap: zmniejszanie wymaga zależności z natywnym modułem (`sharp`) albo zmniejszania w przeglądarce. Karty ładują oryginały, więc duże zdjęcia obciążają łącze.
- `node:sqlite` jest w Node oznaczony jako eksperymentalny (przy starcie pojawia się ostrzeżenie). Działa stabilnie w testach, ale API może się zmienić w przyszłych wersjach Node.
- Lint i formatowanie: `npm run check` to proste, własne reguły. Prawdziwe ESLint i Prettier są zależnościami deweloperskimi i czekają na Twoją akceptację.
- Nie ma `Dockerfile`. Aplikacja uruchamia się jedną komendą (`npm start`).
