# Decyzje architektoniczne (ADR)

Każdy plik opisuje jedną decyzję: kontekst, wybór i jego konsekwencje. Nowa decyzja dostaje kolejny numer. Zmiana decyzji to nowy ADR ze statusem „Zastępuje …”, a stary dostaje „Zastąpiony przez …”.

| Nr                                                         | Decyzja                                                                                        |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [0001](0001-uklad-heksagonalny-jeden-modul.md)             | Pakiety według funkcji, warstwy heksagonalne, jeden moduł Gradle (układ zastąpiony przez 0006) |
| [0002](0002-sqlite-spring-jdbc-flyway.md)                  | SQLite, Spring JDBC i Flyway                                                                   |
| [0003](0003-sesja-w-ciasteczku-i-csrf.md)                  | Sesja w ciasteczku i token CSRF zamiast JWT                                                    |
| [0004](0004-zdjecia-surowym-cialem-zadania.md)             | Zdjęcia jako surowe ciało żądania, wykrywanie typu po zawartości                               |
| [0005](0005-jeden-jar-z-frontendem.md)                     | Jeden jar z frontendem, obraz Dockera jako opakowanie                                          |
| [0006](0006-uklad-wedlug-typu-bez-zbednych-interfejsow.md) | Układ pakietów według typu, bez interfejsów z jedną implementacją                              |
