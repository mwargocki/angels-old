package dev.warus.angels.config

import dev.warus.angels.auth.domain.UserAccounts
import org.slf4j.LoggerFactory
import org.springframework.boot.context.event.ApplicationReadyEvent
import org.springframework.context.ApplicationListener
import org.springframework.core.env.Environment
import org.springframework.stereotype.Component

/** Po starcie wypisuje adres, czas gotowości, katalog danych i liczbę kont; ostrzega, gdy kont nie ma. */
@Component
class StartupLogger(
    private val properties: AngelsProperties,
    private val accounts: UserAccounts,
    private val environment: Environment,
) : ApplicationListener<ApplicationReadyEvent> {
    private val log = LoggerFactory.getLogger(StartupLogger::class.java)

    override fun onApplicationEvent(event: ApplicationReadyEvent) {
        val host = environment.getProperty("server.address", "127.0.0.1")
        val port = environment.getProperty("local.server.port")
        log.info("Galeria aniołów nasłuchuje na http://{}:{} (gotowa po {} ms)", host, port, event.timeTaken?.toMillis())
        log.info("Katalog danych: {}", properties.dataPath)
        if (accounts.size == 0) {
            log.warn(
                "Nie skonfigurowano żadnego konta: galeria jest tylko do odczytu. Dodaj konta do {} albo ustaw USERS_INLINE (patrz README).",
                accounts.source ?: "pliku wskazanego przez USERS_FILE",
            )
        } else {
            log.info("Skonfigurowane konta: {} (plik: {})", accounts.size, accounts.source ?: "brak")
        }
    }
}
