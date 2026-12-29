package dev.warus.angels.config

import org.springframework.boot.context.properties.ConfigurationProperties
import java.nio.file.Path
import java.nio.file.Paths

/**
 * Konfiguracja aplikacji (prefiks `angels`). Nazwy zmiennych środowiskowych i **wartości domyślne** są w jednym miejscu:
 * `application.yml` (np. `data-dir: ${DATA_DIR:data}`). Klasa nie ma własnych wartości domyślnych, więc brak klucza
 * w pliku przerwie start czytelnym błędem, zamiast po cichu użyć innej wartości.
 */
@ConfigurationProperties("angels")
data class AngelsProperties(
    /** Katalog danych (`DATA_DIR`). */
    val dataDir: String,
    /** Maksymalny rozmiar jednego zdjęcia w MB (`MAX_PHOTO_MB`). */
    val maxPhotoMb: Double,
    /** Ciasteczko sesji zawsze z flagą `Secure` (`COOKIE_SECURE`). */
    val cookieSecure: Boolean,
    /** Adres klienta i protokół z nagłówków proxy (`TRUST_PROXY`). */
    val trustProxy: Boolean,
    /** Plik z kontami (`USERS_FILE`); pusty oznacza `DATA_DIR/users.txt` (tworzony pusty, jeśli go nie ma). */
    val usersFile: String,
    /** Konta podane wprost w zmiennej `USERS_INLINE`: pary `login:hash` oddzielone spacją lub przecinkiem. */
    val usersInline: String,
) {
    /** Katalog danych (`angels.db`, `images/`, `tmp/`) jako ścieżka bezwzględna. */
    val dataPath: Path get() = Paths.get(dataDir).toAbsolutePath().normalize()

    val maxPhotoBytes: Long get() = (maxPhotoMb * 1024 * 1024).toLong()
}
