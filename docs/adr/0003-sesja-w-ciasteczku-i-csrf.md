# 0003. Sesja w ciasteczku i token CSRF zamiast JWT

**Status:** przyjęta (2026-12-29)

## Kontekst

Aplikacja to jedna strona na jednym originie z kilkoma zalogowanymi właścicielami. PRD wymaga: domyślnej odmowy dla każdej zmiany, ochrony CSRF, nowego identyfikatora sesji przy logowaniu, unieważnienia przy wylogowaniu, wygasania po 30 minutach bezczynności oraz ograniczania prób logowania.

## Decyzja

- **Sesja serwletowa** Tomcata w pamięci procesu (cookie `sid`: `HttpOnly`, `SameSite=Lax`, `Secure` wg konfiguracji), nie JWT. Wylogowanie i wygaśnięcie działają natychmiast.
- **Token CSRF** per sesja (`HttpSessionCsrfTokenRepository`, nagłówek `X-CSRF-Token`), zwracany klientowi w JSON przy logowaniu i w `/api/session`.
- **Spring Security** jako szkielet: reguła `anyRequest().authenticated()` z wyjątkiem GET/HEAD i `POST /api/login`.
- Logowanie w **własnym kontrolerze** (nie `formLogin`): wymagany `application/json`, limit prób liczony przed weryfikacją i zwracany po sukcesie, hash-wabik dla nieznanego użytkownika.
- Sprawdzanie CSRF tylko dla żądań z ważną sesją (`requireCsrfProtectionMatcher`), żeby gość dostał 401, a nie 403.
- Własne ciasteczko wystawiane przy logowaniu (`SessionCookies`), bo Tomcat nie widzi nagłówków proxy i nie ustawiłby `Secure` za proxy z HTTPS.

## Konsekwencje

- Restart aplikacji wylogowuje wszystkich, a skalowanie na wiele instancji wymagałoby wspólnego magazynu sesji (Spring Session). Poza zakresem (PRD, sekcja 12).
- Spring Security 7 i Tomcat robią większość pracy (CSRF, nagłówki, firewall URL), więc mniej własnego kodu bezpieczeństwa do utrzymania niż w poprzedniej wersji.
- Zapora Spring Security odrzuca np. zakodowany ukośnik w ścieżce kodem 400 (wcześniej 404). Efekt bezpieczeństwa ten sam.
- Czas sesji jest w pełnych minutach (ograniczenie Tomcata).
