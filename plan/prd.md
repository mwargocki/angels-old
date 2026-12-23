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
| **Gość** | przeglądać, wyszukiwać, otwierać podgląd pełnoekranowy, obracać zdjęcia | cokolwiek zmieniać |
| **Zalogowany** | wszystko co gość + dodawać figurki i zdjęcia, edytować właściwości, kasować figurki i zdjęcia | zarządzać kontami użytkowników (konta konfiguruje operator, sekcja 9) |

Jest jedna rola zalogowanego: każdy zalogowany może zmieniać wszystkie figurki.

## 3. Wymagania niefunkcjonalne i ograniczenia
- **Zasoby (kluczowe):** całość ma działać na **małym serwerze lub darmowym hostingu, do ok. 512 MB RAM łącznie** (aplikacja + ewentualne proxy). Cel: pamięć bezczynnie **poniżej ok. 150 MB**, start **poniżej kilku sekund** (najlepiej poniżej 1 s, bo darmowe hostingi usypiają aplikację i budzą ją przy wejściu). Zmierz to i podaj wyniki.
- **Proste wdrożenie:** jedna jednostka do uruchomienia (jeden proces lub kontener), **bez zewnętrznego serwera bazy danych** i bez usług zewnętrznych. Uruchomienie jedną komendą. Konfiguracja przez plik lub zmienne środowiskowe.
- **Trwałość:** dane przetrwają restart. Wszystkie dane w **jednym katalogu** łatwym do skopiowania jako kopia zapasowa.
- **Strona bez zewnętrznych zasobów:** żadnych CDN, fontów ani skryptów z internetu (działa w sieci zamkniętej, szybciej, prywatnie).
- **Zasoby przy zdjęciach:** zdjęcia mogą być duże. Wymagane: długie cache'owanie niezmiennych zdjęć w przeglądarce, **zmniejszanie zdjęć przed wysłaniem lub po stronie serwera** (cel: dłuższa krawędź ok. 1600 px) oraz niewczytywanie całych plików do pamięci tam, gdzie można je strumieniować. Miniatury kart są mile widziane.
  **Status:** długi cache i strumieniowanie są zrobione. **Zmniejszanie zdjęć i miniatury są odroczone decyzją właściciela** (sekcja 16.3), więc ta część wymagania jest na razie niespełniona.
- **Dostępność i urządzenia:** pełna obsługa klawiaturą, etykiety dla czytników ekranu, układ działa od telefonu (ok. 360 px) po duży ekran, szanuje ustawienie systemowe „ogranicz animacje”.
- **Język interfejsu:** angielski (teksty z sekcji 11). Dane użytkownika mogą być w dowolnym języku (polskie znaki, emoji).
- **Jakość:** automatyczne testy zachowań, lint/format, CI uruchamiające je. Definicja ukończenia w sekcji 14.4.

## 4. Wymagania funkcjonalne

### FR-1. Przeglądanie galerii
- Strona galerii jest pod adresem **`/`** i jest publiczna.
- Karty figurek w siatce (rozmiar kart dopasowuje się do szerokości okna). Każda karta: **okładka (pierwsze zdjęcie)**, **wysokość** (np. „180 cm”), **kolor** (przy kilku kolorach każdy z własną próbką), **materiał** i **rodzaj** (tylko jeśli ustawiony).
- Gdy nie ma żadnych figurek: komunikat „The gallery is empty. Add the first angel above.” (dla gościa wystarczy neutralny komunikat bez „above”).
- Dane ładują się po wejściu na stronę. Karty pojawiają się z animacją (sekcja 7).

### FR-2. Wyszukiwanie (dla wszystkich)
Panel „Find angels” z polami: **materiał**, **kolor**, **wysokość od (cm)**, **wysokość do (cm)**, przycisk „Clear”.
- Materiał i kolor: dopasowanie po **fragmencie tekstu, bez rozróżniania wielkości liter** („wood” znajdzie „Wooden”, „WOOD” i „oak wood”). **Wyszukiwanie po kilku kolorach lub materiałach:** kolory wybiera się na liście z polami wyboru (patrz niżej), materiały wpisuje po przecinku („glass, wood”), a figurka musi mieć **wszystkie** (w dowolnej kolejności, wielkość liter bez znaczenia, końcowy przecinek nic nie dodaje). Obsługa polskich znaków (małe/duże litery).
- Wysokość: **zakres włączający** (10–15 obejmuje 10 i 15). Puste pole znaczy „bez ograniczenia”. Wolno podać tylko „od” albo tylko „do”.
- **Rodzaj:** **lista rozwijana** z polami wyboru „Hanging”, „Standing”, „Magnet” (zamknięta pokazuje wybór albo „Any”). Zaznaczenie kilku oznacza „dowolny z nich”. Figurka bez rodzaju nie pasuje do żadnego zaznaczonego. „Clear” odznacza pola.
- Kryteria łączą się spójnikiem „i” (wszystkie muszą pasować).
- **Wynik zmienia się na żywo** w trakcie pisania (bez przycisku „Szukaj”).
- Pokazuj licznik „Showing X of Y”. Gdy „od” jest większe niż „do”, pokaż to w liczniku i pokaż zero wyników. Gdy nic nie pasuje: „No angel matches these filters.” z przyciskiem „Clear filters”.
- Pole materiału **podpowiada wartości, które już są w galerii** (każdy materiał z listy osobno).
- **Kolor wybiera się z listy rozwijanej z polami wyboru** (tak samo w wyszukiwarce, w formularzu dodawania i w oknie edycji): lista zawiera kolory, które już są w galerii (każdy raz, posortowane, z próbką). U góry listy jest pole „Type to filter or add”: **wpisanie zawęża listę**, a nazwa spoza listy dodaje się klawiszem Enter lub wierszem „Add „…””. Zamknięta lista pokazuje wybór albo „Any” (wyszukiwarka) lub „None” (formularze). Wartością pola nadal jest tekst „red, gold”.
- Karty niepasujące do filtra znikają płynnie, pasujące wracają. Nowo dodana figurka niepasująca do aktualnego filtra jest ukryta, a licznik to odzwierciedla.
- Wyszukiwanie działa **bez logowania** i nie wymaga przeładowania strony.

### FR-3. Podgląd pełnoekranowy
- Kliknięcie zdjęcia karty (albo Enter/spacja po wybraniu go klawiaturą) otwiera **podgląd na cały ekran**: duże zdjęcie i obok panel z danymi: wysokość (liczba „narasta” od zera), kolor (z **kolorową próbką** dla każdego koloru, który jest poprawnym kolorem CSS, np. „blue”), materiał, rodzaj (tylko jeśli ustawiony), pozycja „3 / 7”.
- Zdjęcie „wylatuje” z karty na ekran, a przy zamknięciu wraca na swoją kartę.
- **Zamykanie:** przycisk „×”, klawisz Esc, kliknięcie w tło. Zamknięcie nie może zależeć od zakończenia animacji.
- **Przechodzenie między figurkami:** strzałki po bokach, Shift+← / Shift+→ oraz PageUp/PageDown. Przechodzi się **tylko po figurkach pasujących do aktualnego filtra**, z zawijaniem (po ostatniej pierwsza). Przy jednej figurce strzałek nie ma.
- Podczas podglądu strona pod spodem się nie przewija. Po zamknięciu przewijanie wraca.
- Na telefonie panel z danymi jest pod zdjęciem w jednym rzędzie (wysokość, kolor, materiał).

### FR-4. Wiele zdjęć i obracanie w podglądzie (talerz obrotowy)
- Figurka ma **od 1 do 12 zdjęć**, uporządkowanych w **kolejności dodania**, która jest kolejnością obrotu (od frontu dookoła). Pierwsze zdjęcie to okładka. **Zdjęcia nie mają opisów**, liczy się tylko kolejność.
- **Obracanie przeciąganiem w poziomie (tylko w podglądzie):** przeciągnięcie przez szerokość zdjęcia = jeden pełny obrót przez wszystkie zdjęcia. Przeciągnięcie w lewo pokazuje następne zdjęcie, w prawo poprzednie, z zawijaniem. Ruch mniejszy niż ok. 6 px to zwykłe kliknięcie. Na ekranach dotykowych poziome przeciąganie obraca, a pionowe przewija stronę. *(Kliknięcie kończące przeciąganie nie zamyka podglądu.)*
- **Na karcie w galerii zdjęć nie da się obracać** (zmiana właściciela, 2026-12-23): karta zawsze pokazuje okładkę, a przeciąganie i klawisze ← → nic na niej nie robią. Odznaka w rogu „⟲ 4” (liczba zdjęć) jest widoczna tylko przy więcej niż jednym zdjęciu. Obracanie jest dostępne wyłącznie w podglądzie.
- **W podglądzie:** obracanie przeciąganiem, przyciskami „↺” i „↻”, **kropkami** (jedna na zdjęcie, klik = to zdjęcie, aktywna wyróżniona), przyciskiem **autoobrotu** (play/pauza, ok. 0,7 s na zdjęcie, zatrzymuje się po ręcznym obrocie i przy zamknięciu/zmianie figurki), napis „View 2 / 4”. Klawisze ← → obracają; przy figurce z jednym zdjęciem ← → przechodzą między figurkami.
- **Ciągłość:** podgląd zawsze startuje od okładki (także po przejściu do innej figurki). Karta nie zmienia zdjęcia po zamknięciu podglądu: zdjęcie wraca na kartę jako okładka.
- Wszystkie zdjęcia figurki ładują się z wyprzedzeniem przy pierwszej interakcji, żeby obrót w podglądzie nie migotał (ładowanie rusza po najechaniu na kartę, jej wybraniu klawiaturą lub otwarciu podglądu).

### FR-5. Logowanie i wylogowanie
- Gość widzi przycisk „Log in” w nagłówku i podpowiedź „Everyone can browse and search. Log in to add, edit or delete angels.”
- Okno logowania: login i hasło, „Log in”/„Cancel”. Komunikaty błędów: „Wrong username or password.” (zarówno dla złego hasła, jak i nieznanego użytkownika), „Too many attempts. Try again in a few minutes.” przy ograniczeniu prób, ogólny komunikat przy innych błędach.
- Po zalogowaniu: napis „Signed in as <login>”, przycisk „Log out”, **pojawiają się** panel dodawania oraz przyciski „Edit” i „Delete” na kartach. Dla gościa tych elementów **nie ma** (to tylko wygoda; serwer i tak odmawia, sekcja 6).
- **Wygaśnięcie sesji:** gdy żądanie zmiany zostanie odrzucone z powodu braku sesji, strona wraca do widoku gościa i otwiera okno logowania z komunikatem „Your session has ended. Please log in again.”
- Sesja wygasa po **30 minutach nieaktywności** i kończy się po wylogowaniu.

### FR-6. Dodawanie figurki (zalogowany)
- Formularz „Add an angel”: pole **zdjęć** (można wybrać **kilka plików naraz**, do 12, w kolejności obrotu; podpowiedź „Up to 12. Pick them in turntable order: front, side, back, other side… The first is the cover.”), **wysokość (cm)**, **kolor** (lista z polami wyboru i własnymi nazwami, podpowiedź „Tick colors, or type your own and press Enter.”), **materiał** (przy kilku wartościach oddzielanych przecinkami, podpowiedź „Several? Separate them with commas.”), **rodzaj** (opcjonalna lista rozwijana z polami wyboru, można zaznaczyć kilka, zamknięta pokazuje wybór albo „None”), przycisk „Add”.
- Walidacja i reguły danych: sekcja 5. Wybranie więcej niż 12 plików: komunikat „Pick at most 12 photos.”.
- Figurka powstaje z pierwszym zdjęciem, reszta jest dołączana po kolei. Jeśli któreś kolejne zdjęcie się nie powiedzie, figurka zostaje i pokazany jest komunikat „The angel was added, but photo N failed: …”.
- Po dodaniu: formularz się czyści, nowa karta **„zlatuje z nieba”** z rozbłyskiem i iskrzeniem, strona przewija się do niej.

### FR-7. Edycja właściwości (zalogowany)
- Przycisk „Edit” na karcie otwiera okno „Edit properties” z wysokością, kolorem, materiałem i rodzajem. „Save”/„Cancel”.
- Po zapisie karta pulsuje, wartość wysokości „przeskakuje” na nową, krótkie iskrzenie. Figurka, która przestała pasować do filtra, płynnie znika.

### FR-8. Zarządzanie zdjęciami figurki (zalogowany)
- W oknie edycji sekcja „Photos” z licznikiem „4 / 12”: **miniatury z numerami**, przy każdej przycisk „×” (usuń), pole „Add photos” (wiele plików naraz). Zmiany działają **od razu** (bez „Save”).
- **Nie można usunąć ostatniego zdjęcia** (przycisku „×” wtedy nie ma). Nie można przekroczyć 12 zdjęć (pole wyłączone; nadmiar wybrany z dysku jest pominięty z informacją „N photo(s) skipped: the limit is 12.”).
- Dodane zdjęcia trafiają **na koniec** kolejności. Zmiana kolejności nie jest wymagana (sekcja 12).
- Postęp: „Uploading 2 / 5…”.

### FR-9. Kasowanie figurki (zalogowany)
- Przycisk „Delete” → potwierdzenie „Delete this angel? All of its photos will be removed as well.” → karta „ulatuje” z iskrami, figurka i wszystkie jej pliki są usunięte.

### FR-10. Trwałość i dane startowe
- Wszystko, co dodane lub zmienione, przeżywa restart (sekcja 3).
- **Przy pierwszym uruchomieniu** (puste dane) pojawia się 6 figurek startowych (sekcja 10), edytowalnych i usuwalnych jak własne. Dane startowe nie pojawiają się ponownie po ich skasowaniu.

## 5. Reguły danych
| Pole | Reguła |
|---|---|
| Wysokość | liczba **całkowita**, **cm**, większa od 0 (brak górnej granicy) |
| Kolor | tekst, niepusty (nie same spacje), **do 50 znaków** (liczone jako znaki, nie bajty). Może zawierać **kilka kolorów po przecinku** („red, gold”); przecinki w nawiasach, np. `rgb(1, 2, 3)`, nie dzielą wartości |
| Materiał | tekst, niepusty, **do 50 znaków**. Może zawierać kilka materiałów po przecinku |
| Rodzaj | opcjonalny, **zero, jeden lub kilka** z: `hanging` (wisząca), `standing` (stojąca), `magnet`. Nieznana wartość = odmowa. Zapisywany bez powtórzeń, w stałej kolejności |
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
9. **Wstrzykiwanie treści:** wszystko, co wpisze użytkownik (kolor, materiał, login), wyświetlaj jako **tekst**, nigdy jako HTML. Kolor jako próbkę pokaż tylko, jeśli jest poprawnym kolorem CSS.
10. **Konta i sekrety:** żadnych domyślnych kont ani haseł w repozytorium. Konta definiuje operator **poza repozytorium** (sekcja 9). Katalog danych nie może być serwowany bezpośrednio.
11. **Limity żądań:** maksymalny rozmiar żądania zgodny z 5 MB na plik; zbyt duży plik = odmowa (HTTP 413 lub odpowiednik).
12. Komunikaty błędów pokazywane użytkownikowi są **ogólne** (bez szczegółów technicznych). Specjalnych kodów błędów aplikacja nie musi definiować; wystarczą odpowiednie statusy HTTP.

## 7. Wygląd i animacje (efekt „wow”)
Motyw **ciemny, „niebiański”**: granatowo-fioletowe tło, złote akcenty, szeryfowa czcionka systemowa, szklane panele (rozmycie tła), zaokrąglone karty. Wszystko bez zewnętrznych zasobów.
- **Tło na żywo:** migoczące gwiazdy (lekko przesuwają się za kursorem), powoli spadające białe pióra, od czasu do czasu przelatująca spadająca gwiazda, rozmyte kolorowe „zorze” dryfujące w tle, miękka złota poświata podążająca za kursorem (tylko na urządzeniach z myszą).
- **Tytuł „Angel Gallery”:** litery wjeżdżają po kolei, potem przebiega przez nie fala złotego blasku; obracające się ozdobne gwiazdki po bokach.
- **Karty:** wznoszą się z rozmyciem w miarę przewijania (po kolei); zdjęcia delikatnie „lewitują”; **po najechaniu** karta unosi się i przechyla w 3D w stronę kursora, po zdjęciu przesuwa się odblask, wokół krąży złota obwódka; wysokość „narasta” od zera.
- **Zdarzenia:** dodanie („zlatuje z nieba” + iskrzenie), edycja (pulsowanie + iskry), kasowanie („ulatuje” + iskry), filtr (płynne znikanie i powrót), podgląd (lot zdjęcia z karty i z powrotem, wjazd panelu z danymi), okna (wejście ze skalowaniem i rozmytym tłem).
- Przyciski ze złotym połyskiem przy najechaniu.
- **Ograniczenie animacji:** przy ustawieniu systemowym „reduce motion” wszystkie animacje i tło na żywo są wyłączone, a funkcje działają tak samo.

## 8. Układ strony (kolejność od góry)
1. Nagłówek: pasek logowania w prawym górnym rogu (na telefonie nad tytułem), tytuł, podtytuł „A small collection of heavenly figures. Add your own, describe them, change your mind.”, dla gościa podpowiedź o logowaniu.
2. Panel „Add an angel” (**tylko zalogowany**).
3. Panel „Find angels” (wszyscy) z licznikiem.
4. Siatka kart; komunikaty „pusta galeria” i „brak wyników”.
5. Stopka „Mock gallery · ai-sandbox” (do zmiany przez właściciela).
   Okna: „Edit properties”, podgląd pełnoekranowy, „Log in”.

## 9. Operacje i konfiguracja
- **Konta użytkowników** definiuje operator w konfiguracji **poza repozytorium** (plik lub zmienne środowiskowe): lista par login + hash hasła. Login rozróżnia wielkość liter. Zmiany kont mogą wymagać restartu. **Brak samodzielnej rejestracji** i brak ekranu zarządzania kontami (sekcja 12).
- Dołącz **proste narzędzie lub polecenie do wygenerowania hasha hasła** (hasło wpisywane w ukrytym prompcie) i opisz je w README.
- Bez skonfigurowanych kont nikt się nie zaloguje, a galeria jest tylko do odczytu.
- Konfigurowalne: katalog danych, port, limit rozmiaru zdjęcia, czas sesji.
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
Obrazy zrób jako własne proste ilustracje SVG (lub, jeśli właściciel dostarczy, użyj jego plików).

## 11. Teksty interfejsu (angielskie, do użycia dosłownie lub z drobnymi zmianami)
Tytuł „Angel Gallery”; „Add an angel”, „Photos”, „Height (cm)”, „Color”, „Material”, „Add”, „Kind”, „Hanging”, „Standing”, „Magnet”, „Several? Separate them with commas.”, „Tick colors, or type your own and press Enter.”, „Type to filter or add”, „Any”, „None”; „Find angels”, „Clear”, „Showing X of Y”, „No angel matches these filters.”, „Clear filters”; „Edit properties”, „Save”, „Cancel”, „Edit”, „Delete”; „Log in”, „Log out”, „Signed in as …”, „Username”, „Password”; „Unsupported image type. Use PNG, JPEG, GIF, WebP or SVG.”, „An angel can have at most 12 photos.”, „An angel keeps at least one photo.”, „Wrong username or password.”, „Too many attempts. Try again in a few minutes.”, „Your session has ended. Please log in again.”, „Something went wrong (HTTP NNN). Check the values and try again.”

## 12. Poza zakresem (backlog)
Rejestracja i zarządzanie użytkownikami z poziomu strony; role i uprawnienia per figurka; opisy zdjęć; **zmiana kolejności zdjęć** i podmiana zdjęcia (obecnie: usuń i dodaj ponownie, trafi na koniec); wyszukiwanie po stronie serwera dla dużych zbiorów; paginacja; odzyskiwanie hasła; wiele instancji i bazy rozproszone.
**Odroczone decyzją właściciela (nie backlog produktowy, tylko niedokończone wymagania):** zmniejszanie zdjęć do ok. 1600 px i miniatury kart (sekcja 3); ESLint i Prettier (czekają na akceptację zależności, sekcja 16.3).

## 13. Scenariusz akceptacyjny (wykonaj i zdaj raport)
Uruchom aplikację na **własnym porcie i z własnym, tymczasowym katalogiem danych** (nigdy na cudzych danych). Skonfiguruj jedno konto testowe.
1. Wejście na `/angels` jako gość: widać 6 figurek startowych z wysokością, kolorem i materiałem; **brak** panelu dodawania i przycisków Edit/Delete; widać „Log in” i podpowiedź.
2. Wyszukiwanie jako gość: materiał „wood” → 1 wynik; kolor „BLUE” → 1; wysokość od 170 do 180 → 3; od 180 do 170 → 0 z informacją; „Clear” → 6. Granice włączające (170 i 180 pasują).
3. Próba zmiany jako gość (bezpośrednie żądanie DELETE/POST/PUT) → odmowa 401 bez zmiany danych.
4. Zły login → „Wrong username or password.” Pięć błędnych prób → szósta, nawet z dobrym hasłem → komunikat o zbyt wielu próbach.
5. Poprawne logowanie → „Signed in as …”, pojawia się panel dodawania i przyciski Edit/Delete.
6. Dodaj figurkę z **4 zdjęciami naraz** (wysokość 20, „gold”, „wood”): nowa karta z odznaką „⟲ 4”, animacja „zlatuje”, przewinięcie do niej.
7. Karta w galerii **nie obraca zdjęć**: klawisz → na karcie i przeciągnięcie jej zdjęcia nie zmieniają go (cały czas okładka, odznaka „⟲ 4”).
8. Podgląd: otwiera się od okładki („View 1 / 4”); „View x / 4”, 4 kropki, ↺ ↻, kropka wybiera zdjęcie, ← → obracają i zawijają, Shift+→ przechodzi do innej figurki (pasującej do filtra), autoobrót przechodzi zdjęcia i zatrzymuje się po ręcznym obrocie; przeciągnięcie zdjęcia w podglądzie (ok. 30% szerokości) obraca je i nie zamyka podglądu, a drobny ruch (<6 px) nie obraca; zamknięcie przyciskiem, Esc i kliknięciem w tło; karta nadal pokazuje okładkę.
9. Edycja: zmiana wysokości, koloru, materiału → karta pulsuje, wartości zaktualizowane; usunięcie zdjęcia „×” (licznik maleje, kolejność pozostałych bez zmian); dodanie 2 zdjęć (trafiają na koniec); usuwanie do jednego zdjęcia → ostatnie nie ma „×”; próba przekroczenia 12 → pominięcie z komunikatem.
10. Walidacja: wysokość 0, „tall”, brak wysokości, pusty kolor, kolor 51 znaków, plik tekstowy zamiast obrazu, plik ponad 5 MB, brak pliku → odmowa i zrozumiały komunikat, bez zapisu.
11. Bezpieczeństwo: zapytanie zmieniające dane bez tokenu CSRF → 403; z tokenem po wylogowaniu → 401; wgrany SVG ze skryptem nie wykonuje skryptu po otwarciu bezpośrednio; kolor `red;background:url(x)` nie powoduje wstrzyknięcia stylu; tekst `<b>x</b>` w kolorze wyświetla się dosłownie.
12. Wylogowanie → widok gościa. Wygaśnięcie sesji (zakończ sesję po stronie serwera) i próba zmiany → okno logowania z komunikatem „Your session has ended…”.
13. Kasowanie figurki → potwierdzenie, animacja, znika razem ze wszystkimi plikami zdjęć (sprawdź katalog danych).
14. **Restart aplikacji:** dane, kolejność zdjęć i konta zostają; dane startowe nie pojawiają się ponownie.
15. Układ na szerokości ok. 360 px: brak poziomego przewijania, panel danych w podglądzie pod zdjęciem, obsługa dotykiem (w podglądzie obrót poziomym przeciągnięciem; w galerii poziome przeciągnięcie karty nic nie robi, a pionowe przewijanie strony działa).
16. Ustawienie „reduce motion”: brak animacji i tła na żywo, wszystkie funkcje działają.
17. **Zasoby:** zmierz pamięć (RSS) po starcie, po załadowaniu strony i po wgraniu 3 zdjęć po 5 MB, najlepiej w środowisku z limitem 512 MB; zmierz czas startu. Podaj wyniki vs cele z sekcji 3.
18. Powtórne ładowanie strony: zdjęcia pochodzą z cache przeglądarki (sprawdź nagłówki lub brak ponownych pobrań).
19. Kilka kolorów i rodzaje: dodaj figurkę z kolorem „red, rgb(10, 20, 30)”, materiałem „wood, glass” i rodzajami Hanging + Magnet. Karta i podgląd pokazują dwie próbki i „Hanging, Magnet”, podpowiedzi oferują „red” i „rgb(10, 20, 30)” osobno, wyszukiwanie po „rgb”, po dwóch kolorach naraz („rgb(10, 20, 30), red” → 1, „red, gold” → 0) i po rodzaju z listy rozwijanej (Standing → 0, Standing lub Magnet → 1) działa, edycja zmienia rodzaje, „Clear” odznacza pola.
20. Lista kolorów: otwórz ją w formularzu dodawania (widać kolory z galerii z próbkami, posortowane), zaznacz dwa (pole zapisuje je po przecinku w kolejności zaznaczania), wpisz „gre” (zostaje tylko „green”), wpisz nową nazwę i naciśnij Enter (dodaje się zaznaczona, bez wysłania formularza), wpisz tę samą nazwę wielkimi literami (bez duplikatu), Esc i kliknięcie poza listą zamykają ją (w oknie edycji Esc zamyka tylko listę). Pusty kolor jest odrzucany i otwiera listę. W wyszukiwarce zaznaczenie koloru od razu filtruje, „Clear” czyści wybór („Any”).

## 14. Dla wykonawcy: wybór technologii i sposób pracy

### 14.1 Zapytaj właściciela przed rozpoczęciem (jeśli odpowiedź nie wynika z kontekstu)
- Gdzie będzie hostowana aplikacja i jaki ma realnie limit RAM, czy dysk jest trwały, czy host usypia aplikację?
  **Odpowiedź (2026-12-23):** własny mały serwer/VPS. Zakładamy trwały dysk i brak usypiania. Limit RAM zostaje 512 MB z sekcji 3.
- Nazwa i lokalizacja nowego repozytorium; czy wolno założyć zdalne repo (domyślnie **nie**, bez commitów i pushy bez prośby).
  **Odpowiedź:** pracujemy w istniejącym repozytorium `angels` (katalog `dev/angels`). Bez zdalnego repo, bez commitów i pushy bez prośby.
- Czy właściciel chce przenieść istniejące dane (sekcja 15)?
  **Odpowiedź:** nie padło. Import nie jest zaimplementowany (aplikacja czyta hasła w starym formacie `pbkdf2-sha256$…`, ale nie importuje `angels.json`).
- Czy interfejs ma zostać po angielsku (domyślnie tak)?
  **Odpowiedź:** tak, po angielsku.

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

## 16. Status realizacji i decyzje (stan na 2026-12-23)

### 16.1 Co jest zrobione
Wszystkie wymagania funkcjonalne FR-1…FR-10, reguły danych (sekcja 5), wymagania bezpieczeństwa (sekcja 6), wygląd i animacje (sekcja 7), układ (sekcja 8) i konfiguracja (sekcja 9) są zaimplementowane. Opis uruchomienia, konfiguracji kont, kopii zapasowej i wdrożenia za proxy z HTTPS jest w `README.md`.

**Scenariusz akceptacyjny (sekcja 13):** punkty 1–16 oraz 18–20 wykonane automatycznie w prawdziwym Chrome (`npm run e2e`, 181 z 181 sprawdzeń, razem z punktami 19 i 20). Punkt 17 (zasoby) zmierzony częściowo, patrz 16.4.

### 16.2 Wybrany stack i konfiguracja
- Node.js ≥ 22.13, SQLite przez wbudowane `node:sqlite`, bez zależności npm. Frontend: moduły ES, bez kroku budowania.
- Dane w jednym katalogu `DATA_DIR` (`angels.db` i `images/`). Konta w pliku `USERS_FILE` lub zmiennej `ANGELS_USERS`, hasła jako `scrypt` (kompatybilne ze starym formatem `pbkdf2-sha256`).
- Konfigurowalne: `PORT`, `HOST`, `DATA_DIR`, `MAX_PHOTO_MB`, `SESSION_MINUTES`, `COOKIE_SECURE`, `TRUST_PROXY`.

### 16.3 Decyzje właściciela i odstępstwa od treści PRD
1. **Zmniejszanie zdjęć i miniatury odroczone.** Wybrano „bez zmniejszania na razie”. Karty ładują oryginały (do 5 MB). Opcje na później: zmniejszanie w przeglądarce przez canvas (bez zależności, nie obejmuje SVG) albo `sharp` po stronie serwera (zależność z modułem natywnym, a prywatny rejestr npm wymaga logowania).
2. **Lint i format:** zamiast ESLint i Prettier jest własna kontrola `npm run check` (składnia plus tabulatory, spacje końcowe, końcowy newline). Zależności deweloperskie czekają na akceptację właściciela.
3. **Adres strony:** galeria jest pod `/` (FR-1) i dodatkowo pod `/angels` (używane w scenariuszu z sekcji 13).
4. **Komunikaty błędów walidacji są ogólne**, zgodnie z sekcją 11 (`Something went wrong (HTTP NNN). Check the values and try again.`). Konkretniejszych komunikatów nie dodawano, bo wykraczają poza sekcję 11 (do decyzji właściciela).
5. **Zdjęcia dodawane po jednym żądaniu na plik** (surowe ciało żądania z typem obrazu, bez multipart). Figurka powstaje z pierwszym zdjęciem, reszta jest dołączana po kolei, co pasuje do FR-6 i do licznika „Uploading 2 / 5…”.
6. **Limit prób logowania** liczy próbę w chwili jej rozpoczęcia i zwraca ją po sukcesie, żeby równoległe zgadywanie nie omijało limitu. Żądania, które nie są poprawnym logowaniem JSON, nie zużywają limitu.
7. **Sesje są w pamięci procesu.** Restart aplikacji wylogowuje wszystkich (dane i konta zostają).
8. **Brak importu danych z sekcji 15** (`angels.json`).
9. **Brak `Dockerfile`.** Uruchomienie jedną komendą: `npm start`.
10. **Karta w galerii nie obraca zdjęć** (decyzja właściciela, 2026-12-23). Karta pokazuje okładkę, odznaka to liczba zdjęć („⟲ 4”), a obracanie jest tylko w podglądzie, który zawsze startuje od okładki. Zmienia to FR-4 (obracanie na karcie, ciągłość karta–podgląd) i punkty 6–8 oraz 15 scenariusza.
11. **Kilka kolorów i materiałów** (decyzja właściciela, 2026-12-24): to nadal jeden tekst do 50 znaków, w którym wartości oddziela się przecinkami. Frontend dzieli go (z pominięciem przecinków w nawiasach) i pokazuje próbkę przy każdym kolorze. Serwer i baza się nie zmieniły. Wyszukiwanie po fragmencie znajduje każdą z wartości.
12. **Pole „rodzaj”** (decyzja właściciela, 2026-12-24): wisząca, stojąca, magnes. Opcjonalne, wielokrotny wybór, **lista rozwijana z polami wyboru** (własna, na elemencie `<details>`, bo natywny `<select>` nie ma wielokrotnego wyboru w formie listy rozwijanej) w formularzu dodawania, edycji i wyszukiwarce; Esc zamyka samą listę, a nie okno edycji. W filtrze kilka zaznaczonych rodzajów oznacza „dowolny z nich” (PRD tego nie rozstrzyga). Istniejące figurki, w tym 6 startowych, mają pusty rodzaj. Stara baza jest uzupełniana o kolumnę automatycznie przy starcie (testowane).
13. **Wyszukiwanie po kilku kolorach lub materiałach** (decyzja właściciela, 2026-12-24): wartości po przecinku w polu wyszukiwania łączą się spójnikiem „i” (figurka musi mieć wszystkie), zgodnie z zasadą z FR-2. To mój wybór między „i” a „lub”, bo prośba mówiła tylko „po dwóch kolorach”.
14. **Kolor wybierany z listy z polami wyboru i własnymi nazwami** (decyzja właściciela, 2026-12-24): własny komponent na elemencie `<details>`, w dodawaniu, edycji i wyszukiwarce. Dotyczy tylko koloru. Materiał zostaje zwykłym polem tekstowym z podpowiedziami (do przełączenia na ten sam komponent, jeśli właściciel zechce). Wartość nadal jest jednym tekstem po przecinku, więc serwer i baza się nie zmieniły. Wpisywanie ręcznego fragmentu („gol”) w wyszukiwarce dodaje się jak własną nazwę i szuka po fragmencie.

### 16.4 Pomiary (sekcja 3, punkt 17 scenariusza)
Środowisko: Node 25.4, macOS arm64, host bez limitu pamięci (`npm run measure`).

| Pomiar | Wynik | Cel |
|---|---|---|
| Czas do pierwszej odpowiedzi | ok. 275 ms | poniżej 1 s |
| RSS bezczynnie po starcie | ok. 90 MB | poniżej ok. 150 MB |
| RSS po załadowaniu strony i 18 zdjęć | ok. 92 MB | – |
| RSS szczyt przy 3 wgraniach po 5 MB | ok. 107 MB | – |

**Nie zmierzono** w środowisku z limitem 512 MB: Docker wymaga logowania do organizacji `m10sdocker`. Liczby pochodzą z hosta, a na Linuksie RSS bywa niższy.

### 16.5 Czego nie zweryfikowano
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
- Czy rodzaj ma być wymagany (dziś opcjonalny) i czy filtr „dowolny z zaznaczonych rodzajów” jest właściwy (alternatywa: „wszystkie zaznaczone”)?
