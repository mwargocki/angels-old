package dev.warus.angels.config

import dev.warus.angels.auth.application.LoginRateLimiter
import dev.warus.angels.auth.domain.UserAccounts
import org.slf4j.LoggerFactory
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.scheduling.annotation.EnableScheduling
import java.io.IOException
import java.nio.file.FileAlreadyExistsException
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.attribute.PosixFilePermissions
import java.time.Clock

/** Konta (z pliku `USERS_FILE` lub `DATA_DIR/users.txt` oraz ze zmiennej `USERS_INLINE`) i limiter prób logowania. */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
class AuthConfig {
    private val log = LoggerFactory.getLogger(AuthConfig::class.java)

    @Bean
    fun clock(): Clock = Clock.systemUTC()

    /**
     * Źródła kont: plik oraz zmienna `USERS_INLINE`; przy tym samym loginie wygrywa wpis z pliku.
     *
     * - `USERS_FILE` podany jawnie: plik musi istnieć. Literówka w ścieżce nie może po cichu dać galerii tylko do
     *   odczytu (a w kontenerze taki plik bywa zamontowany tylko do odczytu, więc nie dałoby się go utworzyć).
     * - `USERS_FILE` nieustawiony: używamy `DATA_DIR/users.txt` i **tworzymy go pustego z szablonem**, jeśli go nie ma,
     *   żeby start się nie wywalał, a operator widział, gdzie wpisać konta.
     */
    @Bean
    fun userAccounts(properties: AngelsProperties): UserAccounts {
        val explicit = properties.usersFile.takeIf { it.isNotBlank() }?.let { Paths.get(it) }
        val file = explicit ?: properties.dataPath.resolve(DEFAULT_FILE_NAME)
        val content = if (explicit != null) Files.readString(file) else readOrCreateDefault(file)
        return UserAccounts.of(properties.usersInline, content, file.toString())
    }

    @Bean
    fun loginRateLimiter(clock: Clock): LoginRateLimiter = LoginRateLimiter(clock)

    // Nie wywalamy aplikacji, gdy pliku nie da się utworzyć: baza i tak wymaga zapisu w tym katalogu, więc to rzadki przypadek.
    private fun readOrCreateDefault(file: Path): String? {
        if (!Files.exists(file)) {
            try {
                createTemplate(file)
            } catch (e: IOException) {
                log.warn("Nie udało się utworzyć pliku z kontami {}: {}", file, e.message)
                return null
            }
        }
        return Files.readString(file)
    }

    private fun createTemplate(file: Path) {
        Files.createDirectories(file.parent)
        try {
            try {
                Files.createFile(file, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")))
            } catch (_: UnsupportedOperationException) {
                // System plików bez uprawnień POSIX (np. Windows): zwykły plik.
                Files.createFile(file)
            }
            Files.writeString(file, TEMPLATE)
        } catch (_: FileAlreadyExistsException) {
            // Ktoś utworzył plik w międzyczasie: zostawiamy jego zawartość.
        }
    }

    private companion object {
        const val DEFAULT_FILE_NAME = "users.txt"

        val TEMPLATE =
            """
            # Konta użytkowników: jedna para login:hash na linię (linie zaczynające się od # to komentarze).
            # Wpis wygenerujesz z korzenia repozytorium: java -jar apps/api/build/libs/angels.jar --hash-password <login>
            # W Dockerze: patrz README (sekcja „Konta użytkowników”).
            # Zmiana kont wymaga restartu aplikacji.
            """.trimIndent() + "\n"
    }
}
