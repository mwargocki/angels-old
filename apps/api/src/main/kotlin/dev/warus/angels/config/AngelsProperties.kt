package dev.warus.angels.config

import org.springframework.boot.context.properties.ConfigurationProperties
import java.nio.file.Path
import java.nio.file.Paths

/** Konfiguracja aplikacji (prefiks `angels`), mapowana ze zmiennych środowiskowych w `application.yml`. */
@ConfigurationProperties("angels")
data class AngelsProperties(
    val dataDir: String = "data",
    val maxPhotoMb: Double = 5.0,
    val cookieSecure: Boolean = false,
    val trustProxy: Boolean = false,
    /** Plik z kontami; pusty oznacza `DATA_DIR/users.txt` (tworzony pusty, jeśli go nie ma). */
    val usersFile: String = "",
    /** Konta podane wprost w zmiennej: pary `login:hash` oddzielone spacją lub przecinkiem. */
    val usersInline: String = "",
) {
    /** Katalog danych (`angels.db`, `images/`, `tmp/`) jako ścieżka bezwzględna. */
    val dataPath: Path get() = Paths.get(dataDir).toAbsolutePath().normalize()

    val maxPhotoBytes: Long get() = (maxPhotoMb * 1024 * 1024).toLong()
}
