# PRD: Galeria aniołów

Dokument jest samowystarczalny: opisuje **co** ma robić aplikacja z punktu widzenia użytkownika i jakie ma spełniać wymagania. **Wybór technologii należy do wykonawcy** (sekcja 14 opisuje kryteria wyboru i sposób pracy).

## 0. Jak użyć tego dokumentu (instrukcja dla Claude'a, który będzie budował projekt)
1. Przeczytaj cały dokument, a potem **zadaj właścicielowi pytania, na które dokument nie odpowiada** (lista w sekcji 14.1). Nie zgaduj.
2. **Zaproponuj stack** z krótkim uzasadnieniem i porównaniem 2–3 kandydatów względem sekcji 3 i 14.2 (zasoby, proste wdrożenie, utrzymanie). **Poczekaj na akceptację właściciela** zanim zaczniesz pisać kod.
3. Zbuduj projekt etapami (sekcja 14.3), zaczynając od testów zachowań z sekcji 4 i 6.
4. Na koniec przejdź scenariusz akceptacyjny z sekcji 13 i podaj wyniki (co przeszło, co nie, czego nie dało się sprawdzić).

## 1. Cel produktu
Strona internetowa **„Galeria aniołów”** prezentująca kolekcję **figurek aniołów**. Każda figurka ma właściwości (wysokość, kolor / kolory, materiał / materiały, rodzaj / rodzaje (wiszaca, stojaca, magnes)) i **kilka zdjęć z różnych stron** (z przodu, z boku, z tyłu…), które odwiedzający może **obracać jak na talerzu obrotowym**. Odwiedzający mogą przeglądać i wyszukiwać. **Zalogowani** właściciele dodają, edytują i kasują figurki i ich zdjęcia. Strona ma wyglądać efektownie („efekt wow”), a działać na **małym, tanim serwerze**.

## 2. Role
| Rola | Może | Nie może |
|---|---|---|
| **Gość** | przeglądać, wyszukiwać, otwierać podgląd pełnoekranowy, obracać zdjęcia w podglądzie | cokolwiek zmieniać |
| **Zalogowany** | wszystko co gość + dodawać figurki i zdjęcia, edytować właściwości, kasować figurki i zdjęcia | zarządzać kontami użytkowników (konta konfiguruje operator, sekcja 9) |

Jest jedna rola zalogowanego: każdy zalogowany może zmieniać wszystkie figurki.

## 3. Wymagania niefunkcjonalne i ograniczenia
- **Zasoby:** **cel liczbowy (pamięć bezczynnie poniżej ok. 150 MB, start poniżej 1 s) został usunięty decyzją właściciela 2026-12-29** przy przepisaniu backendu na Kotlin i Spring Boot na JVM, z domyślnymi ustawieniami Spring Boota (bez strojenia). Zmierzone wartości są raportowane w sekcji 16.4 i 18.3, bez celu do spełnienia. Pierwotny cel (do 512 MB łącznie na małym serwerze, pamięć poniżej 150 MB, start poniżej 1 s) spełniała wersja Node z sekcji 16.4.
- **Proste wdrożenie:** jedna jednostka do uruchomienia (jeden jar albo jeden kontener), **bez zewnętrznego serwera bazy danych** i bez usług zewnętrznych. Konfiguracja przez zmienne środowiskowe.
- **Trwałość:** dane przetrwają restart. Wszystkie dane w **jednym katalogu** łatwym do skopiowania jako kopia zapasowa.
- **Strona bez zewnętrznych zasobów:** żadnych CDN, fontów ani skryptów z internetu (działa w sieci zamkniętej, szybciej, prywatnie).
- **Zasoby przy zdjęciach:** zdjęcia mogą być duże. Wymagane: długie cache'owanie niezmiennych zdjęć w przeglądarce, **zmniejszanie zdjęć przed wysłaniem lub po stronie serwera** (cel: dłuższa krawędź ok. 1600 px) oraz niewczytywanie całych plików do pamięci tam, gdzie można je strumieniować. Miniatury kart są mile widziane.
  **Status:** długi cache i strumieniowanie są zrobione. **Zmniejszanie zdjęć i miniatury są odroczone decyzją właściciela** (sekcja 16.3), więc ta część wymagania jest na razie niespełniona.
- **Dostępność i urządzenia:** pełna obsługa klawiaturą, etykiety dla czytników ekranu, układ działa od telefonu (ok. 360 px) po duży ekran, szanuje ustawienie systemowe „ogranicz animacje”.
- **Język interfejsu:** polski (teksty z sekcji 11; pierwotnie angielski, zmiana właściciela 2026-12-24). Dane użytkownika mogą być w dowolnym języku (polskie znaki, emoji). Elementy, których teksty ustawia przeglądarka (przycisk wyboru plików, dymki walidacji, okno potwierdzenia), mają własne polskie odpowiedniki, żeby język nie zależał od ustawień przeglądarki.
- **Jakość:** automatyczne testy zachowań, lint/format, CI uruchamiające je. Definicja ukończenia w sekcji 14.4.

## 4. Wymagania funkcjonalne

### FR-1. Przeglądanie galerii
- Strona galerii jest pod adresem **`/`** (oraz pod `/angels`, patrz sekcja 16.3) i jest publiczna.
- Karty figurek w siatce (rozmiar kart dopasowuje się do szerokości okna). Każda karta: **okładka (pierwsze zdjęcie)**, **wysokość** (np. „180 cm”), **kolor** (przy kilku kolorach każdy z własną próbką), **materiał** i **rodzaj** (tylko jeśli ustawiony).
- Gdy nie ma żadnych figurek: komunikat „Galeria jest pusta. Dodaj pierwszego anioła powyżej.” (dla gościa wystarczy neutralny komunikat bez „above”).
- Dane ładują się po wejściu na stronę. Karty pojawiają się z animacją (sekcja 7). Gdy dane nie dadzą się wczytać, u dołu ekranu pojawia się na kilka sekund komunikat o błędzie (taki sam ogólny komunikat jak przy innych błędach).

### FR-2. Wyszukiwanie (dla wszystkich)
Panel „Znajdź anioły” z polami w kolejności: **wysokość od (cm)**, **wysokość do (cm)**, **kolor**, **materiał**, **rodzaj**, przycisk „Wyczyść”. Ta sama kolejność (wysokość, kolor, materiał, rodzaj) obowiązuje w formularzach dodawania i edycji (decyzja właściciela, 2026-12-24).
- Materiał i kolor: dopasowanie po **fragmencie tekstu, bez rozróżniania wielkości liter** („wood” znajdzie „Wooden”, „WOOD” i „oak wood”). **Wyszukiwanie po kilku wartościach (kolory, materiały, rodzaje):** figurka musi mieć **wszystkie** wybrane wartości (w dowolnej kolejności, wielkość liter bez znaczenia, pusta wartość nic nie dodaje). Obsługa polskich znaków (małe/duże litery).
- Wysokość: **zakres włączający** (10–15 obejmuje 10 i 15). Puste pole znaczy „bez ograniczenia”. Wolno podać tylko „od” albo tylko „do”.
- Kryteria łączą się spójnikiem „i” (wszystkie muszą pasować).
- **Wynik zmienia się na żywo** w trakcie pisania (bez przycisku „Szukaj”).
- Pokazuj licznik „Wyświetlono X z Y”. Gdy „od” jest większe niż „do”, pokaż to w liczniku i pokaż zero wyników. Gdy nic nie pasuje: „Żaden anioł nie pasuje do tych filtrów.” z przyciskiem „Wyczyść filtry”.
- **Kolor, materiał i rodzaj wybiera się z listy rozwijanej z polami wyboru** (taka sama w wyszukiwarce, w formularzu dodawania i w oknie edycji). Lista zawiera wartości, które już są w galerii (każda raz, posortowane, kolory z próbką). Lista rodzajów pokazuje **wyłącznie rodzaje, które mają dodane figurki** (bez stałych propozycji), a gdy nie ma żadnego, mówi „Na razie nic. Wpisz nazwę i naciśnij Enter.”. U góry listy jest pole „Filtruj lub dodaj”: **wpisanie zawęża listę**, a nazwa spoza listy dodaje się klawiszem Enter lub wierszem „Dodaj „…””. Zamknięta lista pokazuje wybór albo „Dowolny” (wyszukiwarka) lub „Brak” (formularze). Wartością pola nadal jest tekst po przecinku („red, gold”). Lista działa z klawiatury (Tab, spacja, Esc zamyka samą listę i oddaje fokus nagłówkowi).

- Karty niepasujące do filtra znikają płynnie, pasujące wracają. Nowo dodana figurka niepasująca do aktualnego filtra jest ukryta, a licznik to odzwierciedla.
- Wyszukiwanie działa **bez logowania** i nie wymaga przeładowania strony.

### FR-3. Podgląd pełnoekranowy
- Kliknięcie zdjęcia karty (albo Enter/spacja po wybraniu go klawiaturą) otwiera **podgląd na cały ekran**: duże zdjęcie i obok panel z danymi: wysokość (liczba „narasta” od zera), kolor (z **kolorową próbką** dla każdego koloru: poprawny kolor CSS, np. „blue”, albo polska nazwa w dowolnej odmianie, np. „czerwony”, „złota”), materiał, rodzaj (tylko jeśli ustawiony), pozycja „3 / 7”.
- Zdjęcie „wylatuje” z karty na ekran, a przy zamknięciu wraca na swoją kartę.
- **Zamykanie:** przycisk „×”, klawisz Esc, kliknięcie w tło. Zamknięcie nie może zależeć od zakończenia animacji.
- **Przechodzenie między figurkami:** strzałki po bokach, Shift+← / Shift+→ oraz PageUp/PageDown. Przechodzi się **tylko po figurkach pasujących do aktualnego filtra**, z zawijaniem (po ostatniej pierwsza). Przy jednej figurce strzałek nie ma.
- Podczas podglądu strona pod spodem się nie przewija. Po zamknięciu przewijanie wraca.
- Na telefonie panel z danymi jest pod zdjęciem w jednym rzędzie (wysokość, kolor, materiał, rodzaj).

### FR-4. Wiele zdjęć i obracanie w podglądzie (talerz obrotowy)
- Figurka ma **od 1 do 12 zdjęć**, uporządkowanych w **kolejności dodania**, która jest kolejnością obrotu (od frontu dookoła). Pierwsze zdjęcie to okładka. **Zdjęcia nie mają opisów**, liczy się tylko kolejność.
- **Obracanie przeciąganiem w poziomie (tylko w podglądzie):** przeciągnięcie przez szerokość zdjęcia = jeden pełny obrót przez wszystkie zdjęcia. Przeciągnięcie w lewo pokazuje następne zdjęcie, w prawo poprzednie, z zawijaniem. Ruch mniejszy niż ok. 6 px to zwykłe kliknięcie. Na ekranach dotykowych poziome przeciąganie obraca, a pionowe przewija stronę. *(Kliknięcie kończące przeciąganie nie zamyka podglądu.)*
- **Na karcie w galerii zdjęć nie da się obracać** (zmiana właściciela, 2026-12-23): karta zawsze pokazuje okładkę, a przeciąganie i klawisze ← → nic na niej nie robią. Odznaka w rogu „⟲ 4” (liczba zdjęć) jest widoczna tylko przy więcej niż jednym zdjęciu. Obracanie jest dostępne wyłącznie w podglądzie.
- **W podglądzie:** obracanie przeciąganiem, przyciskami „↺” i „↻”, **kropkami** (jedna na zdjęcie, klik = to zdjęcie, aktywna wyróżniona), przyciskiem **autoobrotu** (play/pauza, ok. 0,7 s na zdjęcie, zatrzymuje się po ręcznym obrocie i przy zamknięciu/zmianie figurki), napis „Widok 2 / 4”. Klawisze ← → obracają; przy figurce z jednym zdjęciem ← → przechodzą między figurkami, a kontrolki obrotu (↺ ↻, kropki, autoobrót, napis „Widok”) są ukryte.
- **Ciągłość:** podgląd zawsze startuje od okładki (także po przejściu do innej figurki). Karta nie zmienia zdjęcia po zamknięciu podglądu: zdjęcie wraca na kartę jako okładka.
- Wszystkie zdjęcia figurki ładują się z wyprzedzeniem przy pierwszej interakcji, żeby obrót w podglądzie nie migotał (ładowanie rusza po najechaniu na kartę, jej wybraniu klawiaturą lub otwarciu podglądu).

### FR-5. Logowanie i wylogowanie
- Gość widzi przycisk „Zaloguj się” w nagłówku. *(Podpowiedź „Każdy może przeglądać i wyszukiwać…” oraz podtytuł strony usunął właściciel, 2026-12-24.)*
- Okno logowania: nazwa użytkownika i hasło, „Zaloguj się”/„Anuluj” (Esc też zamyka okno; Enter wysyła formularz). Po nieudanej próbie pole hasła jest czyszczone i dostaje fokus, a podczas sprawdzania ponowne wysłanie jest ignorowane. Puste pola są zgłaszane polskim komunikatem walidacji. Komunikaty błędów: „Błędna nazwa użytkownika lub hasło.” (zarówno dla złego hasła, jak i nieznanego użytkownika), „Zbyt wiele prób. Spróbuj ponownie za kilka minut.” przy ograniczeniu prób, ogólny komunikat przy innych błędach.
- Po zalogowaniu: napis „Zalogowano jako <login>”, przycisk „Wyloguj się”, **pojawiają się** panel dodawania oraz przyciski „Edytuj” i „Usuń” na kartach. Dla gościa tych elementów **nie ma** (to tylko wygoda; serwer i tak odmawia, sekcja 6).
- **Wygaśnięcie sesji:** gdy żądanie zmiany zostanie odrzucone z powodu braku sesji, strona wraca do widoku gościa i otwiera okno logowania z komunikatem „Twoja sesja wygasła. Zaloguj się ponownie.”
- Sesja wygasa po **30 minutach nieaktywności** i kończy się po wylogowaniu.

### FR-6. Dodawanie figurki (zalogowany)
- Formularz „Dodaj anioła”: pole **zdjęć** (można wybrać **kilka plików naraz**, do 12, w kolejności obrotu; podpowiedź „Do 12. Wybierz je w kolejności obrotu: przód, bok, tył, drugi bok… Pierwsze jest okładką.”), **wysokość (cm)**, **kolor**, **materiał** i **rodzaj** (opcjonalny) jako listy z polami wyboru i własnymi nazwami (podpowiedzi „Zaznacz kolory albo wpisz własny i naciśnij Enter.”, „Zaznacz materiały albo wpisz własny i naciśnij Enter.”, „Opcjonalnie. Zaznacz rodzaje albo wpisz własny i naciśnij Enter.”), przycisk „Dodaj”.
- Walidacja i reguły danych: sekcja 5. Wybranie więcej niż 12 plików: komunikat „Wybierz najwyżej 12 zdjęć.”. **Przed wysłaniem sprawdzane są wszystkie pliki** (dozwolony typ, niepusty, do limitu rozmiaru), żeby zły plik nie zostawił na serwerze niepełnej figurki. Pole zdjęć to własny przycisk „Wybierz pliki” z napisem „Nie wybrano plików” / nazwą pliku / „Wybrano plików: N”; pole puste jest zgłaszane komunikatem „Wybierz plik.”. Podczas wysyłania przycisk „Dodaj” jest wyłączony, a postęp pokazuje „Wysyłanie N / M…”.
- Figurka powstaje z pierwszym zdjęciem, reszta jest dołączana po kolei. Jeśli któreś kolejne zdjęcie się nie powiedzie, figurka zostaje i pokazany jest komunikat „Anioł został dodany, ale zdjęcie N nie powiodło się: …”.
- Po dodaniu: formularz się czyści, nowa karta **„zlatuje z nieba”** z rozbłyskiem i iskrzeniem, strona przewija się do niej.

### FR-7. Edycja właściwości (zalogowany)
- Przycisk „Edytuj” na karcie otwiera okno „Edytuj właściwości” z wysokością, kolorem, materiałem i rodzajem. „Zapisz”/„Anuluj” (Esc działa jak „Anuluj”). Po udanym zapisie okno się zamyka, po błędzie zostaje otwarte z komunikatem, a w trakcie zapisu lub operacji na zdjęciach przycisk „Zapisz”, usuwanie zdjęć i pole dodawania zdjęć są zablokowane.
- Po zapisie karta pulsuje, wartość wysokości „przeskakuje” na nową, krótkie iskrzenie. Figurka, która przestała pasować do filtra, płynnie znika.

### FR-8. Zarządzanie zdjęciami figurki (zalogowany)
- W oknie edycji sekcja „Zdjęcia” z licznikiem „4 / 12”: **miniatury z numerami**, przy każdej przycisk „×” (usuń), pole „Dodaj zdjęcia” (wiele plików naraz). Zmiany działają **od razu** (bez „Zapisz”).
- **Nie można usunąć ostatniego zdjęcia** (przycisku „×” wtedy nie ma). Nie można przekroczyć 12 zdjęć (pole wyłączone; nadmiar wybrany z dysku jest pominięty z informacją „Pominięte zdjęcia: N. Limit to 12.”).
- Dodane zdjęcia trafiają **na koniec** kolejności. Zmiana kolejności nie jest wymagana (sekcja 12).
- Postęp: „Wysyłanie 2 / 5…”. Plik ponad limit rozmiaru nie jest wysyłany, a użytkownik dostaje ogólny komunikat z „HTTP 413”. Gdy jedno zdjęcie się nie powiedzie, kolejne nie są wysyłane, a dotychczas dodane zostają.

### FR-9. Kasowanie figurki (zalogowany)
- Przycisk „Usuń” → potwierdzenie w **własnym oknie** (nie `window.confirm`) „Usunąć tego anioła? Wszystkie jego zdjęcia również zostaną usunięte.” z przyciskami „Anuluj” (ma fokus na starcie) i „Usuń”; Esc anuluje → karta „ulatuje” z iskrami, figurka i wszystkie jej pliki są usunięte. Gdy kasowanie się nie powiedzie, u dołu ekranu pojawia się komunikat o błędzie, a karta zostaje.

### FR-10. Trwałość i dane startowe
- Wszystko, co dodane lub zmienione, przeżywa restart (sekcja 3).
- **Przy pierwszym uruchomieniu** (puste dane) pojawia się 6 figurek startowych (sekcja 10), edytowalnych i usuwalnych jak własne. Dane startowe nie pojawiają się ponownie po ich skasowaniu (zapamiętuje to flaga w bazie). Schemat bazy powstaje wyłącznie z migracji (sekcja 18); od 2026-12-29 starsze bazy z wersji w Node nie są przekształcane przy starcie (patrz 18.2).

## 5. Reguły danych
| Pole | Reguła |
|---|---|
| Wysokość | liczba **całkowita**, **cm**, większa od 0 (brak górnej granicy) |
| Kolor | tekst, niepusty (nie same spacje), **do 50 znaków** (liczone jako znaki, nie bajty). Może zawierać **kilka kolorów po przecinku** („red, gold”); przecinki w nawiasach, np. `rgb(1, 2, 3)`, nie dzielą wartości |
| Materiał | tekst, niepusty, **do 50 znaków**. Może zawierać kilka materiałów po przecinku |
| Rodzaj | opcjonalny tekst, **do 50 znaków** (może być pusty). Może zawierać kilka rodzajów po przecinku („Hanging, Magnet”). Przykłady z opisu produktu: „Hanging” (wisząca), „Standing” (stojąca), „Magnet”; nie są wbudowane, każdy rodzaj wpisuje się samodzielnie i potem pojawia się na listach |
| Zdjęcia | **1–12** na figurkę; typy **PNG, JPEG, GIF, WebP, SVG**; **do 5 MB** na plik; plik niepusty |
- Nie ma pola nazwy ani opisu figurki, ani opisów zdjęć. Istniejące figurki (sprzed dodania rodzaju) mają pusty rodzaj.
- Zdjęcia figurki mają stabilną kolejność. Usunięcie zdjęcia nie zmienia kolejności pozostałych.

## 6. Wymagania bezpieczeństwa (jako zachowania)
1. **Odczyt jest publiczny, każda zmiana wymaga zalogowania.** Obowiązuje **zasada domyślnej odmowy**: każda operacja zmieniająca dane (dodanie, edycja, kasowanie, wylogowanie, dodanie/usunięcie zdjęcia, a także **każda przyszła**), poza logowaniem, wymaga ważnej sesji. Niezalogowany dostaje odmowę (HTTP 401 lub odpowiednik).
2. **Ochrona przed CSRF** dla wszystkich operacji zmieniających dane (np. token per sesja przekazywany w nagłówku i sprawdzany w stałym czasie). Zły lub brak tokenu = odmowa (HTTP 403 lub odpowiednik).
3. **Hasła:** nigdy jawnie, tylko jako hash silnego, adaptacyjnego algorytmu (np. Argon2id, scrypt lub PBKDF2-HMAC-SHA256 z ≥210 000 iteracji; sól losowa ≥16 B); porównanie w stałym czasie. Uszkodzony wpis hasha nigdy nie wpuszcza użytkownika.
4. **Brak ujawniania, czy użytkownik istnieje:** zły login i złe hasło dają tę samą odpowiedź i podobny czas.
5. **Ograniczanie prób logowania:** po **5 nieudanych próbach w oknie 5 minut** z jednego adresu klienta kolejne próby (także z poprawnym hasłem) są odrzucane (HTTP 429 lub odpowiednik) do upływu okna. Za reverse proxy adres klienta ma być brany z zaufanego nagłówka tylko jeśli skonfigurowano zaufane proxy.
6. **Sesja:** ciasteczko `HttpOnly`, `SameSite=Lax` (lub ściślej), `Secure` przy HTTPS; **nowy identyfikator sesji przy każdym logowaniu**; unieważnienie przy wylogowaniu; wygasa po 30 min bezczynności.
7. **Logowanie przyjmuje wyłącznie żądania nie do podrobienia z cudzej strony** (np. tylko JSON z odpowiednim typem treści), żeby zewnętrzny formularz nikogo nie zalogował.
8. **Wgrywane pliki:** sprawdzaj typ z listy dozwolonych i rozmiar, odrzucaj pliki puste; **nazw plików od klienta nie używaj do ścieżek na dysku**; zdjęcia serwuj z nagłówkami uniemożliwiającymi wykonanie skryptów (**SVG nie może wykonać kodu**: np. `Content-Security-Policy: sandbox`, `X-Content-Type-Options: nosniff`, albo oczyszczanie/rasteryzacja); identyfikatory figurek i zdjęć nie mogą pozwalać na dostęp do cudzych ani spoza katalogu danych plików (zdjęcie innej figurki przez złą parę identyfikatorów = „nie znaleziono”).
9. **Wstrzykiwanie treści:** wszystko, co wpisze użytkownik (kolor, materiał, login), wyświetlaj jako **tekst**, nigdy jako HTML. Kolor jako próbkę pokaż tylko, jeśli jest poprawnym kolorem CSS albo znaną polską nazwą koloru (próbka pochodzi ze słownika w kodzie, nie z tekstu użytkownika).
10. **Konta i sekrety:** żadnych domyślnych kont ani haseł w repozytorium. Konta definiuje operator **poza repozytorium** (sekcja 9). Katalog danych nie może być serwowany bezpośrednio.
11. **Limity żądań:** maksymalny rozmiar żądania zgodny z 5 MB na plik; zbyt duży plik = odmowa (HTTP 413 lub odpowiednik).
12. **Nagłówki odpowiedzi:** strona z `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data:`, `connect-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`), wszystkie odpowiedzi z `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` i `X-Frame-Options: DENY`; odpowiedzi API z `Cache-Control: no-store`. Pliki strony serwowane z `no-cache` i walidacją (ETag), zdjęcia z `Cache-Control: public, max-age=31536000, immutable` i ETag (odpowiedź 304).
13. **Rozpoznawanie typu zdjęcia po zawartości:** typ (PNG, JPEG, GIF, WebP, SVG) jest odczytywany z początku pliku i **musi zgadzać się** z deklarowanym `Content-Type`; plik z innym typem niż zadeklarowany jest odrzucany (415). Plik jest zapisywany strumieniowo do katalogu roboczego i dopiero po przejściu kontroli trafia do `images/`. Po odrzuceniu zbyt dużego pliku serwer dokańcza odczyt (do 64 MB), żeby klient dostał 413, a nie zerwane połączenie.
14. Komunikaty błędów pokazywane użytkownikowi są **ogólne** (bez szczegółów technicznych). Specjalnych kodów błędów aplikacja nie musi definiować; wystarczą odpowiednie statusy HTTP.

## 7. Wygląd i animacje (efekt „wow”)
Motyw **ciemny, „niebiański”**: granatowo-fioletowe tło, złote akcenty, szeryfowa czcionka systemowa, szklane panele (rozmycie tła), zaokrąglone karty. Wszystko bez zewnętrznych zasobów.
- **Tło na żywo:** migoczące gwiazdy (lekko przesuwają się za kursorem), powoli spadające białe pióra, od czasu do czasu przelatująca spadająca gwiazda, rozmyte kolorowe „zorze” dryfujące w tle, miękka złota poświata podążająca za kursorem (tylko na urządzeniach z myszą).
- **Tytuł „Galeria aniołów”:** litery wjeżdżają po kolei, potem przebiega przez nie fala złotego blasku; obracające się ozdobne gwiazdki po bokach.
- **Karty:** wznoszą się z rozmyciem w miarę przewijania (po kolei); zdjęcia delikatnie „lewitują”; **po najechaniu** karta unosi się i przechyla w 3D w stronę kursora, po zdjęciu przesuwa się odblask, wokół krąży złota obwódka; wysokość „narasta” od zera.
- **Zdarzenia:** dodanie („zlatuje z nieba” + iskrzenie), edycja (pulsowanie + iskry), kasowanie („ulatuje” + iskry), filtr (płynne znikanie i powrót), podgląd (lot zdjęcia z karty i z powrotem, wjazd panelu z danymi), okna (wejście ze skalowaniem i rozmytym tłem).
- Przyciski ze złotym połyskiem przy najechaniu.
- **Ograniczenie animacji:** przy ustawieniu systemowym „reduce motion” wszystkie animacje i tło na żywo są wyłączone, a funkcje działają tak samo.

## 8. Układ strony (kolejność od góry)
1. Nagłówek: pasek logowania w prawym górnym rogu (na telefonie nad tytułem) i tytuł. Podtytuł i podpowiedź o logowaniu dla gościa usunął właściciel (2026-12-24).
2. Panel „Dodaj anioła” (**tylko zalogowany**).
3. Panel „Znajdź anioły” (wszyscy) z licznikiem.
4. Siatka kart; komunikaty „pusta galeria” i „brak wyników”.
5. Stopka: pusta, tekst usunął właściciel (2026-12-24).
   Okna: „Edytuj właściwości”, podgląd pełnoekranowy, „Zaloguj się”, potwierdzenie kasowania („Potwierdź”). Komunikat o błędzie (toast) pojawia się u dołu ekranu na ok. 6 sekund.

## 9. Operacje i konfiguracja
- **Konta użytkowników** definiuje operator w konfiguracji **poza repozytorium** (od 2026-12-29 domyślnie plik `DATA_DIR/users.txt`, tworzony pusty przy pierwszym starcie; albo zmienne środowiskowe): lista par login + hash hasła. Login rozróżnia wielkość liter. Zmiany kont wymagają restartu. **Brak samodzielnej rejestracji** i brak ekranu zarządzania kontami (sekcja 12).
- Dołącz **proste narzędzie lub polecenie do wygenerowania hasha hasła** (hasło wpisywane w ukrytym prompcie) i opisz je w README.
- Bez skonfigurowanych kont nikt się nie zaloguje, a galeria jest tylko do odczytu.
- **Konfiguracja** wyłącznie przez zmienne środowiskowe:

| Zmienna | Domyślnie | Znaczenie |
|---|---|---|
| `PORT` | `8080` | port (do 2026-12-29 domyślnie `3000`) |
| `HOST` | `127.0.0.1` | adres nasłuchu (w kontenerze `0.0.0.0`) |
| `DATA_DIR` | `./data` | katalog danych |
| `MAX_PHOTO_MB` | `5` | limit rozmiaru jednego zdjęcia |
| `SESSION_MINUTES` | `30` | czas sesji (bezczynność) |
| `COOKIE_SECURE` | `false` | ciasteczko sesji zawsze z `Secure` |
| `TRUST_PROXY` | `false` | adres klienta i protokół z nagłówków proxy |
| `USERS_FILE` | `DATA_DIR/users.txt` | plik z kontami (`login:hash`, jedna para na linię, `#` zaczyna komentarz). Domyślny plik jest tworzony pusty, gdy go nie ma; jawnie podany musi istnieć |
| `USERS_INLINE` | – | konta wprost (pary `login:hash` oddzielone spacją lub przecinkiem); wpisy z pliku mają pierwszeństwo. Do 2026-12-29 nazywała się `ANGELS_USERS` |

- **Układ katalogu danych:** `angels.db` (SQLite: figurki, kolejność zdjęć, flaga danych startowych), `images/` (pliki zdjęć nazwane losowym identyfikatorem, nigdy nadpisywane) i `tmp/` (pliki robocze uploadu, czyszczone przy starcie).
- **Uruchomienie** (od 2026-12-29, sekcja 18): `./gradlew :apps:api:bootJar`, potem `java -jar apps/api/build/libs/angels.jar`; albo `docker compose up --build`. Przy starcie serwer wypisuje adres, czas gotowości, katalog danych i liczbę kont, a **ostrzega, gdy nie ma żadnego konta** (galeria tylko do odczytu). Przy `SIGINT`/`SIGTERM` zamyka serwer i bazę (łagodne zamykanie). Przy starcie: tworzy katalog danych, czyści `tmp/`, migruje schemat bazy (Flyway) i dodaje dane startowe (tylko za pierwszym razem).
- **Polecenia:** `java -jar apps/api/build/libs/angels.jar --hash-password <login>` (jar powstaje po `./gradlew bootJar`) (ukryty prompt albo hasło ze standardowego wejścia; wypisuje linię `login:hash`), `./gradlew check` (testy i lint backendu razem z budową frontendu), `pnpm check` i `pnpm test` (lint i testy frontendu), `pnpm --filter @angels/web e2e` (scenariusz z sekcji 13 w Chrome).
- **Wdrożenie:** jeden jar (backend ze zbudowanym frontendem w środku) albo obraz Dockera zbudowany z `Dockerfile` (patrz sekcja 18), za proxy z HTTPS, z jednym katalogiem danych.
- **Kopia zapasowa** = skopiowanie katalogu danych (opisz w README). **Nie uruchamiaj dwóch instancji na jednym katalogu danych.**
- **HTTPS:** aplikacja ma działać za proxy z HTTPS; opisz konfigurację ciasteczka `Secure` i zaufanego proxy.

## 10. Dane startowe (6 figurek)
Rysunki w stylu wektorowym (proste ilustracje: biała postać ze skrzydłami, aureolą i szatą, na tle pastelowego gradientu o innym kolorze dla każdej), każda z innym przedmiotem w dłoniach. Wartości:
| Figurka (przedmiot) | Wysokość | Kolor | Materiał |
|---|---|---|---|
| Świeca | 180 cm | gold | bronze |
| Trąbka | 165 cm | blue | porcelain |
| Laska pasterska | 170 cm | green | wood |
| Płomień | 175 cm | red | glass |
| Miecz | 200 cm | silver | marble |
| Harfa (mały cherubin) | 60 cm | pink | plaster |
Obrazy zrób jako własne proste ilustracje SVG (lub, jeśli właściciel dostarczy, użyj jego plików). **W implementacji każda figurka startowa ma 3 zdjęcia** (przód, bok, tył), żeby od razu było co obracać w podglądzie.

## 11. Teksty interfejsu (polskie, do użycia dosłownie lub z drobnymi zmianami)
Tytuł „Galeria aniołów”; „Dodaj anioła”, „Zdjęcia”, „Wybierz pliki”, „Nie wybrano plików”, „Wysokość (cm)”, „Kolor”, „Materiał”, „Rodzaj”, „Dodaj”, „Zaznacz kolory albo wpisz własny i naciśnij Enter.”, „Zaznacz materiały albo wpisz własny i naciśnij Enter.”, „Opcjonalnie. Zaznacz rodzaje albo wpisz własny i naciśnij Enter.”, „Filtruj lub dodaj”, „Na razie nic. Wpisz nazwę i naciśnij Enter.”, „Brak” (pusta lista w formularzach), „Dowolny” (pusta lista w wyszukiwarce); „Znajdź anioły”, „Wysokość od (cm)”, „Wysokość do (cm)”, „Wyczyść”, „Wyświetlono X z Y”, „Żaden anioł nie pasuje do tych filtrów.”, „Wyczyść filtry”, „Zaznaczasz kilka wartości na liście? Wszystkie muszą pasować.”; „Edytuj właściwości”, „Zapisz”, „Anuluj”, „Edytuj”, „Usuń”, „Potwierdź”; „Zaloguj się”, „Wyloguj się”, „Zalogowano jako …”, „Nazwa użytkownika”, „Hasło”; „Nieobsługiwany typ obrazu. Użyj PNG, JPEG, GIF, WebP lub SVG.”, „Anioł może mieć najwyżej 12 zdjęć.”, „Anioł musi mieć co najmniej jedno zdjęcie.”, „Błędna nazwa użytkownika lub hasło.”, „Zbyt wiele prób. Spróbuj ponownie za kilka minut.”, „Twoja sesja wygasła. Zaloguj się ponownie.”, „Coś poszło nie tak (HTTP NNN). Sprawdź wartości i spróbuj ponownie.”, „Wartość musi wynosić co najmniej 1.”, „Uzupełnij to pole.”, „Wybierz plik.”

## 12. Poza zakresem (backlog)
Rejestracja i zarządzanie użytkownikami z poziomu strony; role i uprawnienia per figurka; opisy zdjęć; **zmiana kolejności zdjęć** i podmiana zdjęcia (obecnie: usuń i dodaj ponownie, trafi na koniec); wyszukiwanie po stronie serwera dla dużych zbiorów; paginacja; odzyskiwanie hasła; wiele instancji i bazy rozproszone.
**Odroczone decyzją właściciela (nie backlog produktowy, tylko niedokończone wymagania):** zmniejszanie zdjęć do ok. 1600 px i miniatury kart (sekcja 3); ESLint i Prettier (czekają na akceptację zależności, sekcja 16.3).

## 13. Scenariusz akceptacyjny (wykonaj i zdaj raport)
Uruchom aplikację na **własnym porcie i z własnym, tymczasowym katalogiem danych** (nigdy na cudzych danych). Skonfiguruj jedno konto testowe.
1. Wejście na `/angels` jako gość: widać 6 figurek startowych z wysokością, kolorem i materiałem; **brak** panelu dodawania i przycisków „Edytuj”/„Usuń”; widać „Zaloguj się”. Ta sama strona jest dostępna pod `/` i `/angels`.
2. Wyszukiwanie jako gość: materiał „wood” → 1 wynik; kolor „BLUE” → 1; wysokość od 170 do 180 → 3; od 180 do 170 → 0 z informacją; „Wyczyść” → 6. Granice włączające (170 i 180 pasują).
3. Próba zmiany jako gość (bezpośrednie żądanie DELETE/POST/PUT) → odmowa 401 bez zmiany danych.
4. Zły login → „Błędna nazwa użytkownika lub hasło.” Pięć błędnych prób → szósta, nawet z dobrym hasłem → komunikat o zbyt wielu próbach.
5. Poprawne logowanie → „Zalogowano jako …”, pojawia się panel dodawania i przyciski „Edytuj”/„Usuń”.
6. Dodaj figurkę z **4 zdjęciami naraz** (wysokość 20, „gold”, „wood”): nowa karta z odznaką „⟲ 4”, animacja „zlatuje”, przewinięcie do niej.
7. Karta w galerii **nie obraca zdjęć**: klawisz → na karcie i przeciągnięcie jej zdjęcia nie zmieniają go (cały czas okładka, odznaka „⟲ 4”).
8. Podgląd: otwiera się od okładki („Widok 1 / 4”); „Widok x / 4”, 4 kropki, ↺ ↻, kropka wybiera zdjęcie, ← → obracają i zawijają, Shift+→ przechodzi do innej figurki (pasującej do filtra), autoobrót przechodzi zdjęcia i zatrzymuje się po ręcznym obrocie; przeciągnięcie zdjęcia w podglądzie (ok. 30% szerokości) obraca je i nie zamyka podglądu, a drobny ruch (<6 px) nie obraca; zamknięcie przyciskiem, Esc i kliknięciem w tło; karta nadal pokazuje okładkę.
9. Edycja: zmiana wysokości, koloru, materiału → karta pulsuje, wartości zaktualizowane; usunięcie zdjęcia „×” (licznik maleje, kolejność pozostałych bez zmian); dodanie 2 zdjęć (trafiają na koniec); usuwanie do jednego zdjęcia → ostatnie nie ma „×”; próba przekroczenia 12 → pominięcie z komunikatem.
10. Walidacja: wysokość 0, „tall”, brak wysokości, pusty kolor, kolor 51 znaków, plik tekstowy zamiast obrazu, plik ponad 5 MB, brak pliku → odmowa i zrozumiały komunikat, bez zapisu.
11. Bezpieczeństwo: zapytanie zmieniające dane bez tokenu CSRF → 403; z tokenem po wylogowaniu → 401; wgrany SVG ze skryptem nie wykonuje skryptu po otwarciu bezpośrednio; kolor `red;background:url(x)` nie powoduje wstrzyknięcia stylu; tekst `<b>x</b>` w kolorze wyświetla się dosłownie.
12. Wylogowanie → widok gościa. Wygaśnięcie sesji (zakończ sesję po stronie serwera) i próba zmiany → okno logowania z komunikatem „Twoja sesja wygasła…”.
13. Kasowanie figurki → potwierdzenie, animacja, znika razem ze wszystkimi plikami zdjęć (sprawdź katalog danych).
14. **Restart aplikacji:** dane, kolejność zdjęć i konta zostają; dane startowe nie pojawiają się ponownie.
15. Układ na szerokości ok. 360 px: brak poziomego przewijania, panel danych w podglądzie pod zdjęciem, obsługa dotykiem (w podglądzie obrót poziomym przeciągnięciem; w galerii poziome przeciągnięcie karty nic nie robi, a pionowe przewijanie strony działa).
16. Ustawienie „reduce motion”: brak animacji i tła na żywo, wszystkie funkcje działają.
17. **Zasoby:** zmierz pamięć (RSS) po starcie, po załadowaniu strony i po wgraniu 3 zdjęć po 5 MB, najlepiej w środowisku z limitem 512 MB; zmierz czas startu. Podaj wyniki vs cele z sekcji 3.
18. Powtórne ładowanie strony: zdjęcia pochodzą z cache przeglądarki (sprawdź nagłówki lub brak ponownych pobrań).
19. Kilka wartości i rodzaj: dodaj figurkę z kolorem „red, rgb(10, 20, 30)”, materiałem „wood, glass” (zaznaczonymi na listach) i rodzajami Hanging + Magnet (w galerii bez rodzajów lista rodzajów jest pusta, więc „Hanging” i „Magnet” wpisuje się i zatwierdza Enterem). Karta i podgląd pokazują dwie próbki koloru, materiały i „Hanging, Magnet”. Wyszukiwanie: „rgb(10, 20, 30), red” → 1, „red, gold” → 0, „glass, wood” → 1, rodzaj Standing → 0 (nikt go nie ma), „Magnet, Standing” → 0 (trzeba mieć oba), Magnet → 1. Edycja zmienia rodzaje (odznaczenie i zaznaczenie), Esc zamyka tylko listę. „Wyczyść” przywraca „Dowolny” we wszystkich listach.
20. Listy: otwórz listę w formularzu dodawania (wartości z galerii posortowane, jedna raz, kolory z próbką), wpisz fragment (lista się zawęża), wpisz nową nazwę i naciśnij Enter (dodaje się zaznaczona, bez wysłania formularza), wpisz ją wielkimi literami (bez duplikatu), Esc zamyka listę i zostawia wybór. Z klawiatury: Tab, spacja zaznacza i fokus zostaje na polu. Pusty kolor lub materiał jest odrzucany i otwiera listę. Własny rodzaj („Wall plaque”) pojawia się na karcie, w listach innych formularzy i w wyszukiwarce, i jest jedynym rodzajem na tych listach. W wyszukiwarce zaznaczenie od razu filtruje, a „Wyczyść” czyści wybór.

## 14. Dla wykonawcy: wybór technologii i sposób pracy

### 14.1 Zapytaj właściciela przed rozpoczęciem (jeśli odpowiedź nie wynika z kontekstu)
- Gdzie będzie hostowana aplikacja i jaki ma realnie limit RAM, czy dysk jest trwały, czy host usypia aplikację?
  **Odpowiedź (2026-12-23):** własny mały serwer/VPS. Zakładamy trwały dysk i brak usypiania. Limit RAM zostaje 512 MB z sekcji 3.
- Nazwa i lokalizacja nowego repozytorium; czy wolno założyć zdalne repo (domyślnie **nie**, bez commitów i pushy bez prośby).
  **Odpowiedź:** pracujemy w istniejącym repozytorium `angels` (katalog `dev/angels`). Bez zdalnego repo, bez commitów i pushy bez prośby.
- Czy właściciel chce przenieść istniejące dane (sekcja 15)?
  **Odpowiedź:** nie padło. Import nie jest zaimplementowany (aplikacja czyta hasła w starym formacie `pbkdf2-sha256$…`, ale nie importuje `angels.json`).
- Czy interfejs ma zostać po angielsku (domyślnie tak)?
  **Odpowiedź:** pierwotnie tak, po angielsku. **Zmiana 2026-12-24: cały interfejs po polsku** (sekcja 16.3, punkt 16).

### 14.2 Kryteria wyboru stacku (od najważniejszych)
1. Mieści się w budżecie zasobów (sekcja 3) i **szybko startuje**.
2. **Proste wdrożenie:** jeden proces/kontener, bez zewnętrznej bazy.
3. **Utrzymanie przez właściciela:** właściciel swobodnie czyta **Kotlin/Java i JavaScript/TypeScript**; nie zna Go ani Pythona. Kod bezpieczeństwa musi być czytelny dla niego. Jeśli wybierzesz inny język, uzasadnij to i zaznacz ryzyko.
4. **Mało zależności**, preferuj bibliotekę standardową i sprawdzone, utrzymywane biblioteki do uwierzytelniania, sesji i uploadów zamiast pisania ich od zera. **Każdą zależność pokaż właścicielowi do akceptacji.** Gotowy backend-as-a-service dopuszczalny tylko jeśli spełnia **wszystkie** wymagania z sekcji 4–6 (zweryfikuj w dokumentacji, nie z pamięci; zwróć uwagę na dojrzałość wersji i model logowania).
5. Frontend: preferencja właściciela to **zwykły HTML/CSS/JS podzielony na moduły, bez kroku budowania**. Użyj frameworka UI tylko, jeśli uzasadnisz korzyść wobec kosztu (build, zależności, rozmiar).
   Przedstaw 2–3 kandydatów w tabeli (pamięć, start, wdrożenie, ilość kodu, ryzyka), **zaznaczając, co jest zmierzone, a co szacowane**, i poczekaj na decyzję.

**Decyzja właściciela (2026-12-23): Node.js + SQLite + zwykły HTML/CSS/JS.** Rozważane: A) Node.js, B) Kotlin + Ktor, C) Java 21 z biblioteką standardową. Wybrano A jako najlżejszy i najszybciej startujący. Zależności: **zero** (wbudowane `node:http`, `node:sqlite`, `node:crypto`), więc nie ma nic do akceptacji w tym zakresie. Szczegóły w sekcji 16.

### 14.3 Kolejność prac
1. Szkielet, konfiguracja, lint/format/test w CI, README z uruchomieniem.
2. **Testy zachowań najpierw** (reguły danych sekcja 5, bezpieczeństwo sekcja 6, uprawnienia, limity), potem implementacja.
3. Magazyn danych i dane startowe; logowanie i sesje; operacje na figurkach i zdjęciach.
4. Strona: galeria i filtr, potem podgląd i obracanie, potem logowanie i zarządzanie, na końcu animacje.
5. Zasoby: nagłówki cache, zmniejszanie zdjęć, pomiar pamięci i startu.
6. Scenariusz akceptacyjny (sekcja 13) i raport.

### 14.4 Definicja ukończenia
Lint i format bez uwag; testy automatyczne przechodzą lokalnie i w CI; scenariusz z sekcji 13 przeszedł (z raportem punktów niesprawdzonych); pomiar zasobów podany; README opisuje uruchomienie, konfigurację kont (z generowaniem hasha), kopię zapasową i wdrożenie za proxy z HTTPS.

### 14.5 Zasady pracy
- Testy i próby uruchamiaj **na własnym porcie z własnym katalogiem danych** i zatrzymuj tylko procesy, które sam uruchomiłeś. Nigdy nie zmieniaj istniejących danych właściciela bez kopii i zgody.
- Nie commituj i nie pushuj bez wyraźnej prośby. Nie wymyślaj pól, kodów błędów ani komunikatów spoza tego dokumentu bez pytania.
- Środowisko właściciela może mieć ograniczenia (np. Docker wymagający logowania do organizacji, prywatny rejestr npm): **sprawdź dostępność narzędzi, zanim założysz, że działają**.
- Gdy czegoś nie da się zweryfikować (np. płynność animacji w ruchu), napisz to wprost zamiast twierdzić, że działa.

## 15. Dodatek: import istniejących danych (opcjonalny)
Właściciel ma dane z poprzedniej aplikacji w katalogu: plik indeksu **`angels.json`** i obok pliki zdjęć. Format indeksu: tablica obiektów
`{ "id": "<uuid>", "height": <int>, "color": "<tekst>", "material": "<tekst>", "images": [ { "id": "<uuid>", "file": "<nazwa pliku w katalogu>", "type": "<typ MIME>" } ] }`,
gdzie kolejność w `images` to kolejność obrotu. Starszy format używał zamiast `images` pól `imageFile` i `imageType` (jedno zdjęcie), które należy zamienić na listę jednoelementową. Hasła użytkowników miały format `pbkdf2-sha256$<iteracje>$<sól Base64>$<klucz Base64>` (PBKDF2-HMAC-SHA256, klucz 32 B). Jeśli wybrany stack to ułatwia, zachowaj zgodność z tym formatem lub napisz jednorazowy import. **Pracuj na kopii danych.**

## 16. Status realizacji i decyzje (stan na 2026-12-28)

### 16.1 Co jest zrobione
Wszystkie wymagania funkcjonalne FR-1…FR-10, reguły danych (sekcja 5), wymagania bezpieczeństwa (sekcja 6), wygląd i animacje (sekcja 7), układ (sekcja 8) i konfiguracja (sekcja 9) są zaimplementowane. Opis uruchomienia, konfiguracji kont, kopii zapasowej i wdrożenia za proxy z HTTPS jest w `README.md`.

**Testy automatyczne:** `npm test` (88 testów: reguły danych, bezpieczeństwo, uprawnienia, limity, trwałość i migracje bazy, hasła, logika wyszukiwania, kolory), `npm run check` (składnia i proste reguły formatu), CI w `.github/workflows/ci.yml`.

**Scenariusz akceptacyjny (sekcja 13):** punkty 1–16 oraz 18–20 wykonane automatycznie w prawdziwym Chrome (`npm run e2e`, 210 z 210 sprawdzeń, razem z punktami 19 i 20). Punkt 17 (zasoby) zmierzony częściowo, patrz 16.4.

### 16.2 Wybrany stack i konfiguracja
> **Nieaktualne od 2026-12-29.** Ta sekcja opisuje wersję w Node. Aktualny stack (Kotlin, Spring Boot, React) jest w sekcji 18.

- Node.js ≥ 22.13, SQLite przez wbudowane `node:sqlite`, bez zależności npm. Frontend: moduły ES, bez kroku budowania.
- Dane w jednym katalogu `DATA_DIR` (`angels.db` i `images/`). Konta w pliku `USERS_FILE` lub zmiennej `ANGELS_USERS`, hasła jako `scrypt` (kompatybilne ze starym formatem `pbkdf2-sha256`).
- Konfigurowalne: `PORT`, `HOST`, `DATA_DIR`, `MAX_PHOTO_MB`, `SESSION_MINUTES`, `COOKIE_SECURE`, `TRUST_PROXY`.

### 16.3 Decyzje właściciela i odstępstwa od treści PRD
1. **Zmniejszanie zdjęć i miniatury odroczone.** Wybrano „bez zmniejszania na razie”. Karty ładują oryginały (do 5 MB). Opcje na później: zmniejszanie w przeglądarce przez canvas (bez zależności, nie obejmuje SVG) albo `sharp` po stronie serwera (zależność z modułem natywnym, a prywatny rejestr npm wymaga logowania).
2. **Lint i format:** zamiast ESLint i Prettier jest własna kontrola `npm run check` (składnia plus tabulatory, spacje końcowe, końcowy newline). Zależności deweloperskie czekają na akceptację właściciela.
3. **Adres strony:** galeria jest pod `/` (FR-1) i dodatkowo pod `/angels` (używane w scenariuszu z sekcji 13).
4. **Komunikaty błędów walidacji są ogólne**, zgodnie z sekcją 11 (`Coś poszło nie tak (HTTP NNN). Sprawdź wartości i spróbuj ponownie.`). Konkretniejszych komunikatów nie dodawano, bo wykraczają poza sekcję 11 (do decyzji właściciela).
5. **Zdjęcia dodawane po jednym żądaniu na plik** (surowe ciało żądania z typem obrazu, bez multipart). Figurka powstaje z pierwszym zdjęciem, reszta jest dołączana po kolei, co pasuje do FR-6 i do licznika „Wysyłanie 2 / 5…”.
6. **Limit prób logowania** liczy próbę w chwili jej rozpoczęcia i zwraca ją po sukcesie, żeby równoległe zgadywanie nie omijało limitu. Żądania, które nie są poprawnym logowaniem JSON, nie zużywają limitu.
7. **Sesje są w pamięci procesu.** Restart aplikacji wylogowuje wszystkich (dane i konta zostają).
8. **Brak importu danych z sekcji 15** (`angels.json`).
9. **Brak `Dockerfile`.** Uruchomienie jedną komendą: `npm start`.
10. **Karta w galerii nie obraca zdjęć** (decyzja właściciela, 2026-12-23). Karta pokazuje okładkę, odznaka to liczba zdjęć („⟲ 4”), a obracanie jest tylko w podglądzie, który zawsze startuje od okładki. Zmienia to FR-4 (obracanie na karcie, ciągłość karta–podgląd) i punkty 6–8 oraz 15 scenariusza.
11. **Kilka kolorów i materiałów** (decyzja właściciela, 2026-12-24): to nadal jeden tekst do 50 znaków, w którym wartości oddziela się przecinkami. Frontend dzieli go (z pominięciem przecinków w nawiasach) i pokazuje próbkę przy każdym kolorze. Serwer i baza się nie zmieniły. Wyszukiwanie po fragmencie znajduje każdą z wartości.
12. **Pole „rodzaj”** (decyzja właściciela, 2026-12-24): wisząca, stojąca, magnes. Opcjonalne, początkowo jako stały zbiór trzech wartości, potem (patrz punkt 15) zwykły tekst jak kolor. Istniejące figurki, w tym 6 startowych, mają pusty rodzaj.
13. **Wyszukiwanie po kilku kolorach lub materiałach** (decyzja właściciela, 2026-12-24): wartości po przecinku w polu wyszukiwania łączą się spójnikiem „i” (figurka musi mieć wszystkie), zgodnie z zasadą z FR-2. To mój wybór między „i” a „lub”, bo prośba mówiła tylko „po dwóch kolorach”.
14. **Kolor wybierany z listy z polami wyboru i własnymi nazwami** (decyzja właściciela, 2026-12-24): własny komponent na elemencie `<details>` (`public/js/picker.js`), w dodawaniu, edycji i wyszukiwarce. Wartość nadal jest jednym tekstem po przecinku, więc samo to nie zmieniało serwera ani bazy.
15. **Materiał i rodzaj działają jak kolor** (decyzja właściciela, 2026-12-24): te same listy z polami wyboru, polem filtra i własnymi nazwami we wszystkich trzech miejscach. Konsekwencje: (a) **rodzaj jest teraz opcjonalnym tekstem do 50 znaków** (API: pole `kind`, wcześniej tablica `kinds` ze stałymi kodami), więc rodzaje wpisuje się samodzielnie. Listy pokazują wyłącznie rodzaje, które mają dodane figurki, bez stałych propozycji (decyzja właściciela, 2026-12-24); (b) w wyszukiwarce kilka zaznaczonych rodzajów oznacza teraz „wszystkie” (wcześniej „dowolny z nich”), czyli tak samo jak dla kolorów i materiałów, co usuwa dawną niespójność; (c) stara baza jest przy starcie przekształcana: kolumna `kinds` z kodami (`hanging,magnet`) staje się tekstem `kind` („Hanging, Magnet”), a baza sprzed rodzaju dostaje pustą kolumnę (obie ścieżki testowane); (d) poprawiono błąd dostępności: zaznaczenie pola przebudowywało listę i gubiło fokus klawiatury.
16. **Cały interfejs po polsku** (decyzja właściciela, 2026-12-24; wcześniej, zgodnie z pierwotnym PRD, angielski): strona (`lang="pl"`, tytuł „Galeria aniołów”), wszystkie napisy, komunikaty błędów, etykiety dla czytników ekranu i teksty w sekcji 11. Przy okazji zastąpiono elementy, których język ustawia przeglądarka, bo inaczej strona byłaby po polsku tylko w polskiej przeglądarce: (a) przycisk wyboru plików „Wybierz pliki” z napisem „Nie wybrano plików” / nazwą pliku / „Wybrano plików: N” (prawdziwe pole `<input type="file">` zostaje, tylko niewidoczne); (b) komunikaty walidacji formularzy („Uzupełnij to pole.”, „Wybierz plik.”, „Wartość musi wynosić co najmniej 1.”, „Wpisz poprawną liczbę całkowitą.”); (c) potwierdzenie kasowania jako własne okno z przyciskami „Anuluj” (domyślnie z fokusem) i „Usuń” zamiast `window.confirm`. Liczebniki bez odmiany: „Pominięte zdjęcia: N. Limit to 12.”, „Wybrano plików: N”, bo odmiana (1 zdjęcie, 2 zdjęcia, 5 zdjęć) wymagałaby osobnych form. Tytuł zawija się między słowami, a nie w środku („Galeria / aniołów” na telefonie). Logi serwera dla operatora i testy pozostają po angielsku/polsku jak dotąd.
17. **Próbki koloru także dla polskich nazw** (decyzja właściciela, 2026-12-24): oprócz kolorów CSS (angielskie nazwy, #hex, rgb()) rozpoznawane są polskie nazwy w każdej odmianie (czerwony, czerwona, czerwonego…), bez polskich liter (zolty, rozowy), rzeczowniki (złoto, srebro, zieleń), odcienie „ciemno…/jasno…” (ciemnozielony, ciemny zielony, jasna niebieska) i złożenia dwubarwne („biało-czerwony” daje próbkę dwukolorową). Kolory pochodzą ze słownika w kodzie (`public/js/colors.js`), więc nic z tekstu użytkownika nie trafia do stylu. Nierozpoznana nazwa dalej nie dostaje próbki.
18. **Nagłówek i stopka uproszczone przez właściciela** (2026-12-24): z nagłówka usunięto podtytuł i podpowiedź o logowaniu, ze stopki tekst. Kod nie odwołuje się już do usuniętych elementów.
19. **Próby, których właściciel nie przyjął** (2026-12-24…26), niewprowadzone do kodu: (a) **zdjęcia pokazywane w całości na kartach** (`object-fit: contain` z rozmytą kopią zdjęcia w wolnych pasach, także w podglądzie i miniaturach), bo poziome zdjęcia są na kartach przycinane (`cover`): właściciel odłożył tę zmianę („na razie nie róbmy”), jest zapisana w `git stash` (`stash@{0}`, nazwa „zdjecia w calosci…”) i można ją przywrócić; (b) **nowa, jasna grafika** („powietrzny, niebiański” motyw z chmurami, promieniami światła i złotym pyłem): nie ma jej w repozytorium, więc obowiązuje ciemny motyw z sekcji 7.

### 16.4 Pomiary (sekcja 3, punkt 17 scenariusza)
> Pomiary wersji w Node (historyczne). Pomiary wersji na JVM są w sekcji 18.3.

Środowisko: Node 25.4, macOS arm64, host bez limitu pamięci (`npm run measure`).

| Pomiar | Wynik | Cel |
|---|---|---|
| Czas do pierwszej odpowiedzi | ok. 275 ms | poniżej 1 s |
| RSS bezczynnie po starcie | ok. 90 MB | poniżej ok. 150 MB |
| RSS po załadowaniu strony i 18 zdjęć | ok. 92 MB | – |
| RSS szczyt przy 3 wgraniach po 5 MB | ok. 107 MB | – |

**Nie zmierzono** w środowisku z limitem 512 MB: Docker wymaga logowania do organizacji `m10sdocker`. Liczby pochodzą z hosta, a na Linuksie RSS bywa niższy.

### 16.5 Czego nie zweryfikowano
- **Polskie brzmienie tekstów** napisałem sam i nie przeszło korekty. Warto przejrzeć sformułowania (np. „Brak”/„Dowolny” na listach, „Wyczyść”, „Rodzaj”).
- Płynność animacji w ruchu (przechył 3D kart, tło na żywo, fala w tytule). Sprawdzono tylko, że animacje startują i się sprzątają, oraz zrzut ekranu lotu zdjęcia w połowie.
- Przeglądarki inne niż Chrome i prawdziwe urządzenie dotykowe (dotyk emulowany).
- Ukryty prompt hasła w terminalu (przetestowano tryb z potoku).
- Workflow CI (`.github/workflows/ci.yml`) nie był uruchomiony, bo nie ma zdalnego repo.
- Wygaśnięcie sesji po 30 minutach: sprawdzone testem z krótkim czasem życia sesji oraz przez zakończenie sesji po stronie serwera, nie czekaniem 30 minut.

### 16.6 Otwarte pytania do właściciela
- Czy zatwierdzić ESLint i Prettier jako zależności deweloperskie?
- Czy i jak zmniejszać zdjęcia (canvas w przeglądarce czy `sharp` na serwerze)?
- Czy wprowadzić konkretniejsze komunikaty walidacji (poza sekcją 11)?
- Czy zrobić commit i w jakim podziale?
- Czy zaimportować dane z poprzedniej aplikacji (sekcja 15)?
- Czy rodzaj ma być wymagany (dziś opcjonalny)?
- Czy dodać `Dockerfile` i `docker-compose.yml` do wdrożenia na VPS (dziś jest tylko opis wdrożenia za proxy w README)?
- Czy wrócić do pomysłu zdjęć pokazywanych w całości na kartach (zmiana odłożona, patrz 16.3, punkt 19)?

## 17. Dodatek: kontrakt API (stan faktyczny)
Interfejs jest wewnętrzny (używa go tylko strona), ale opisany, bo wymagania bezpieczeństwa z sekcji 6 odnoszą się do niego. Wszystkie ścieżki zaczynają się od `/api`. Odpowiedzi to JSON, a błąd ma postać `{ "error": "<kod>" }`. Identyfikatory figurek i zdjęć to UUID (inny format = 404). Sesja to ciasteczko `sid`, a token CSRF trafia w nagłówku `X-CSRF-Token`.

| Metoda i ścieżka | Wymaga | Wejście | Odpowiedź |
|---|---|---|---|
| `GET /session` | – | – | 200 `{ user, csrfToken, limits: { maxPhotos, maxPhotoBytes } }` (`user` i `csrfToken` to `null` dla gościa) |
| `POST /login` | – (tylko `application/json`) | `{ username, password }` | 200 `{ user, csrfToken }` + ciasteczko; 401 `invalid_credentials`; 415; 429 `rate_limited` z `Retry-After: 300` |
| `POST /logout` | sesja, CSRF | – | 200, ciasteczko wygaszone |
| `GET /angels` | – | – | 200 lista figurek w kolejności dodania: `{ id, height, color, material, kind, images: [{ id }] }` (kolejność `images` = kolejność obrotu) |
| `POST /angels?height=&color=&material=&kind=` | sesja, CSRF | ciało: surowy plik obrazu, `Content-Type` = jego typ | 201 figurka (z pierwszym zdjęciem); 400 `invalid_height`/`invalid_color`/`invalid_material`/`invalid_kind`/`empty_file`; 413 `too_large`; 415 `unsupported_type` |
| `PUT /angels/:id` | sesja, CSRF | JSON `{ height, color, material, kind }` (brak `kind` = pusty) | 200 figurka; 400 jak wyżej; 404 |
| `DELETE /angels/:id` | sesja, CSRF | – | 204 (usuwa figurkę i pliki zdjęć); 404 |
| `GET /angels/:id/images/:imageId` | – | – | plik zdjęcia (nagłówki z sekcji 6, punkt 12); 304; 404 dla złej pary identyfikatorów |
| `POST /angels/:id/images` | sesja, CSRF | surowy plik obrazu | 201 figurka; 404; 409 `photo_limit`; 413; 415 |
| `DELETE /angels/:id/images/:imageId` | sesja, CSRF | – | 200 figurka; 404; 409 `last_photo` |

Pozostałe zasady: każde żądanie inne niż `GET`/`HEAD` (poza logowaniem), także na nieistniejącą ścieżkę, bez sesji kończy się **401**, a z sesją bez poprawnego tokenu **403**; dopiero potem nieznana ścieżka daje **404**, a zła metoda na istniejącej ścieżce **405**. Strona (pliki statyczne) jest serwowana z katalogu `public/`, a katalog danych nigdy.

## 18. Przepisanie na Kotlin, Spring Boot i React (2026-12-29)

Aplikacja została przepisana: backend w **Kotlinie na Spring Boot** (Gradle), frontend w **React i TypeScript** (przejęty z gałęzi `rewrite/ts-monorepo` i dostosowany). Wymagania funkcjonalne (sekcje 4 i 5), bezpieczeństwa (sekcja 6), wygląd (sekcje 7 i 8) i **kontrakt API (sekcja 17) pozostały bez zmian**. Opis architektury: `docs/architecture.md`, decyzje: `docs/adr/`.

### 18.1 Stack i decyzje właściciela
| Obszar | Wybór |
|---|---|
| Backend | Kotlin 2.4, Spring Boot 4.2 (Spring MVC, Spring Security 7, Tomcat 11), JDK 21 |
| Dane | SQLite (`sqlite-jdbc`), Spring JDBC (`JdbcClient`) z ręcznie pisanym SQL, migracje Flyway. Bez ORM-a |
| Frontend | React 19, TypeScript 6.0, Vite, TanStack Query, React Hook Form i Zod, CSS Modules |
| Build | Gradle (Kotlin DSL, katalog wersji); frontend budowany przez Gradle (wtyczka node-gradle) i wkładany do jara |
| Jakość | Spotless i ktlint (Kotlin), ESLint i Prettier (TypeScript), JUnit 5 i AssertJ, Vitest, Playwright |
| Wdrożenie | jeden jar albo obraz Dockera (`Dockerfile`, `docker-compose.yml`) |
| Pakiet bazowy | `dev.warus.angels` |

Decyzje właściciela z tej sesji: baza **SQLite** (na razie, bez Postgresa), **Spring JDBC zamiast Exposed**, **domyślne ustawienia Spring Boota** i usunięcie celu zasobowego z sekcji 3, **brak ArchUnit** (granice warstw pilnuje konwencja i przegląd), **jeden jar ze zbudowanym frontendem**, obraz Dockera zostaje, domyślny **port 8080**.

### 18.2 Zmiany względem sekcji 16.3
- **Punkt 2 (lint i format):** zastąpione prawdziwymi narzędziami: ESLint i Prettier dla frontendu, Spotless z ktlint dla backendu. Są w CI.
- **Punkt 9 (brak `Dockerfile`):** `Dockerfile` i `docker-compose.yml` istnieją i zostały zbudowane oraz uruchomione (patrz 18.4).
- **Punkt 7 (sesje w pamięci):** bez zmian. To sesje serwletowe Tomcata w pamięci procesu; restart wylogowuje.
- **Punkt 8 (brak importu `angels.json`):** bez zmian.
- **Starsze bazy (zmiana decyzją właściciela, 2026-12-29):** nie są już przekształcane przy starcie. Dotychczasowa baza i zdjęcia zostały **skasowane na życzenie właściciela**, a cały schemat tworzą wyłącznie migracje Flyway (jedna migracja `V1__create_schema.sql`). Baza bez historii Flyway jest odrzucana przy starcie. To zmienia FR-10 (przekształcanie starszych baz) i punkt 15 z 16.3. Dane z wersji w Node nie są przenoszone (sekcja 15 nadal opisuje format, import nie istnieje).
- **Format haseł:** bez zmian (`scrypt$N$r$p$…` i `pbkdf2-sha256$…`). Zgodność sprawdzona wektorami wygenerowanymi przez kod Node.
- **Domyślny port:** 8080 zamiast 3000.
- **Konta (zmiana 2026-12-29):** domyślny plik kont to `DATA_DIR/users.txt`, tworzony pusty (z szablonem w komentarzach, uprawnienia `rw-------`), gdy go nie ma, żeby start się nie wywalał. Jawnie podany `USERS_FILE` nadal musi istnieć. Zmienna `ANGELS_USERS` została przemianowana na `USERS_INLINE` (stara nazwa nie działa, bez aliasu). W Dockerze znikł secret i plik `users.txt` na hoście. Skutek uboczny: skasowanie `data/` kasuje też konta, a hashe trafiają do kopii zapasowych katalogu danych.
- **Zmniejszanie zdjęć i miniatury:** nadal odroczone (punkt 1).

### 18.3 Pomiary (bez celu, domyślne ustawienia Spring Boota)
Środowisko: JDK 21 (Corretto), macOS arm64, host bez limitu pamięci, jar uruchomiony przez `java -jar` bez żadnych flag JVM.

| Pomiar | Wynik | Wersja Node (16.4) |
|---|---|---|
| Czas do pierwszej odpowiedzi | ok. 2,0 s (Spring raportuje start w 1,6 s) | ok. 275 ms |
| RSS bezczynnie po starcie | ok. 271 MB | ok. 90 MB |
| RSS po załadowaniu strony i 18 zdjęć | ok. 272 MB | ok. 92 MB |
| RSS szczyt przy 3 wgraniach po ok. 5 MB | ok. 318 MB | ok. 107 MB |

**W kontenerze z limitem 512 MB** (`docker run --memory=512m`, obraz z `Dockerfile`, bez żadnych flag JVM; wartości z `docker stats`, czyli zużycie cgroup, a nie RSS procesu):

| Pomiar | Wynik |
|---|---|
| Czas do pierwszej odpowiedzi (razem z uruchomieniem kontenera) | ok. 2,5 s |
| Pamięć bezczynnie | ok. 318 MiB |
| Po załadowaniu strony i 18 zdjęć | ok. 320 MiB |
| Po 3 wgraniach po ok. 5 MB | ok. 331 MiB, bez OOM |

Aplikacja mieści się więc w limicie 512 MB z sekcji 3, ale z mniejszym zapasem niż wersja w Node.

### 18.4 Co zweryfikowano, a czego nie
**Zweryfikowano uruchomieniem:**
- Backend: 67 testów (jednostkowe i integracyjne na prawdziwym serwerze, losowy port, katalog tymczasowy): reguły danych, upload, zdjęcia, bezpieczeństwo, limit prób logowania (w tym równoległe), sesje (w tym wygasanie), restart, schemat tworzony wyłącznie migracjami i odrzucanie bazy bez historii Flyway. `./gradlew check` przechodzi.
- Frontend: typecheck, ESLint, Prettier i 63 testy Vitest przechodzą.
- **Scenariusz Playwright (47 testów, pliki 01…05) przechodzi w prawdziwym Chrome na nowym backendzie** (punkty 1–16 i 18–20 sekcji 13).
- Wcześniej sprawdzono otwarcie istniejącej bazy (9 figurek, 20 zdjęć) w kopii katalogu. Ta ścieżka została później usunięta (patrz 18.2), a baza skasowana na życzenie właściciela.
- **Docker:** `docker build --no-cache` przechodzi (Gradle w kontenerze sam pobiera Node i pnpm); kontener działa jako użytkownik bez uprawnień (uid 10001), SQLite działa w kontenerze, uploady i logowanie przechodzą, dane przeżywają restart kontenera, `--hash-password` działa przez `docker run -i`, a `docker compose up` startuje **bez żadnego pliku z kontami** (plik powstaje pusty w katalogu danych `/data` (w compose montowanym z `./data`; osobno sprawdzono montowanie katalogu hosta na Docker Desktop dla macOS: pliki należą do użytkownika hosta i da się je edytować z hosta)); konto dodane jednolinijkowcem `docker compose exec -T angels sh -c 'java -jar /app/angels.jar --hash-password alice >> /data/users.txt'` działa po `docker compose restart angels`. Próby wykonano na osobnych portach i tymczasowych wolumenach, które usunięto.
- Ręcznie (`curl`): kolejność odpowiedzi 401, 403, 404, 405, nagłówki API i zdjęć, ETag i 304 dla strony.

**Nie zweryfikowano:**
- **Workflow CI** (`.github/workflows/ci.yml`) nie był uruchomiony.
- Ukryty prompt hasła w terminalu (`System.console()`), także przez `docker compose run` z TTY; przetestowany tylko tryb z potoku.
- Wygasanie sesji po realnych 30 minutach: sprawdzone przez skrócenie czasu sesji do sekund (hak testowy), nie czekaniem.
- Przeglądarki inne niż Chrome, urządzenie dotykowe, płynność animacji, polskie brzmienie tekstów (jak w 16.5).
- Zachowanie za prawdziwym reverse proxy z HTTPS (sprawdzono nagłówki `X-Forwarded-*` w testach, nie nginx).

### 18.5 Uwagi o zachowaniu
- Zakodowany ukośnik w ścieżce (`%2F`) odrzuca zapora Spring Security kodem **400**, zanim żądanie trafi do routingu (wcześniej 404). Efekt bezpieczeństwa ten sam.
- Czas sesji Tomcat liczy w **pełnych minutach**; `SESSION_MINUTES` musi być liczbą całkowitą (wcześniej mogła być ułamkiem).
- Token CSRF ma teraz postać UUID; klient traktuje go jako nieprzezroczysty tekst.
- Pliki strony mają silny ETag (z zawartości), `Last-Modified` jest wyłączony (znaczniki czasu w jarze nie opisują zmiany treści).
- Dane startowe (6 figurek, 18 rysunków SVG) wyeksportowano jednorazowo z dawnego generatora do zasobów `seed/`; generatora w kodzie już nie ma.
- Mapy źródłowe frontendu (`sourcemap: true` w Vite) trafiają do jara i są publicznie dostępne. Do decyzji, czy je wyłączyć na produkcji.
