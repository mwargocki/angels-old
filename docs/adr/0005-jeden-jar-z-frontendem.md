# 0005. Jeden jar z frontendem, obraz Dockera jako opakowanie

**Status:** przyjęta (2026-12-29)

## Kontekst

PRD wymaga jednej jednostki wdrożenia i jednego originu (cookie `SameSite=Lax`, CSRF i `connect-src 'self'` bez CORS). Właściciel chce uruchamiać aplikację w Dockerze, bez instalowania JDK ani Node. Rozważany był też frontend poza jarem (serwowany z katalogu).

## Decyzja

- Gradle buduje frontend (wtyczka node-gradle pobiera przypięte wersje Node i pnpm) i wkłada `dist` do `static/` jara. `./gradlew bootJar` daje gotową aplikację.
- `Dockerfile` ma dwa etapy (JDK buduje jar, JRE go uruchamia) i tylko opakowuje jar. Dane leżą w katalogu `./data` montowanym do `/data` (ten sam katalog co przy uruchomieniu lokalnym).
- `-PskipWeb` pomija budowę frontendu przy pracy nad samym backendem. W trybie deweloperskim frontend działa osobno (Vite, proxy `/api`).

## Konsekwencje

- Każda zmiana frontendu wymaga przebudowy jara (przy pracy nad UI używa się Vite).
- Budowa jara wymaga dostępu do `nodejs.org` i rejestru npm. Rejestr npm jest wskazany jawnie (`.npmrc` w korzeniu i flaga przy instalacji pnpm), bo globalny `~/.npmrc` może wskazywać prywatny rejestr.
- `Dockerfile` został zbudowany i uruchomiony (kontener z limitem 512 MB startuje i mieści się w nim). Workflow CI nie był uruchomiony.
- Mapy źródłowe frontendu trafiają do jara (do decyzji, czy je wyłączyć).
