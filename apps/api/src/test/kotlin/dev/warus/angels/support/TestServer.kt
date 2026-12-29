package dev.warus.angels.support

import dev.warus.angels.Application
import dev.warus.angels.auth.domain.PasswordHash
import org.springframework.boot.Banner
import org.springframework.boot.builder.SpringApplicationBuilder
import org.springframework.context.ConfigurableApplicationContext
import java.nio.file.Files
import java.nio.file.Path

/**
 * Prawdziwa aplikacja na losowym porcie z własnym katalogiem danych. Odpowiednik `startServer()` ze starych
 * testów: sprawdza też to, czego nie widać w testach jednostkowych (nagłówki, ciasteczka, strumienie, 413).
 */
class TestServer private constructor(
    private val context: ConfigurableApplicationContext,
    val dataDir: Path,
) : AutoCloseable {
    val base: String = "http://127.0.0.1:${context.environment.getProperty("local.server.port")}"

    fun stop() = context.close()

    fun cleanup() {
        dataDir.toFile().deleteRecursively()
    }

    /** Zatrzymuje serwer i kasuje katalog danych. */
    override fun close() {
        stop()
        cleanup()
    }

    companion object {
        const val PASSWORD = "correct horse battery staple"

        // Hash liczy się raz na cały przebieg testów (scrypt jest celowo drogi).
        private val passwordHash: String by lazy { PasswordHash.hash(PASSWORD) }

        /** @param overrides nadpisuje właściwości Springa, np. `angels.trust-proxy` */
        fun start(
            dataDir: Path? = null,
            overrides: Map<String, String> = emptyMap(),
        ): TestServer {
            val dir = dataDir ?: Files.createTempDirectory("angels-test-")
            val properties =
                mapOf(
                    "server.port" to "0",
                    "server.address" to "127.0.0.1",
                    "angels.data-dir" to dir.toString(),
                    "angels.users-inline" to "alice:$passwordHash bob:$passwordHash",
                    "logging.level.root" to "warn",
                ) + overrides
            val context =
                SpringApplicationBuilder(Application::class.java)
                    .bannerMode(Banner.Mode.OFF)
                    .logStartupInfo(false)
                    // Argumenty wiersza poleceń mają najwyższy priorytet; zwykłe „default properties” przegrywałyby z application.yml.
                    .run(*properties.map { (name, value) -> "--$name=$value" }.toTypedArray())
            return TestServer(context, dir)
        }
    }
}
