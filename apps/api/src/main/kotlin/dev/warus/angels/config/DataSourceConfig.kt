package dev.warus.angels.config

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.sqlite.SQLiteConfig
import org.sqlite.SQLiteDataSource
import java.nio.file.Files

/**
 * Baza SQLite w `DATA_DIR/angels.db`.
 *
 * Ustawienia na każdym połączeniu: klucze obce włączone (kaskadowe usuwanie zdjęć), oczekiwanie na
 * blokadę do 5 s oraz transakcje `IMMEDIATE`, które biorą blokadę zapisu na początku. Bez tego dwie
 * równoległe transakcje kończyłyby się `SQLITE_BUSY` przy próbie awansu z odczytu na zapis.
 */
@Configuration(proxyBeanMethods = false)
class DataSourceConfig {
    @Bean(destroyMethod = "close")
    fun dataSource(properties: AngelsProperties): HikariDataSource {
        Files.createDirectories(properties.dataPath)
        val sqlite =
            SQLiteConfig().apply {
                enforceForeignKeys(true)
                busyTimeout = BUSY_TIMEOUT_MS
                transactionMode = SQLiteConfig.TransactionMode.IMMEDIATE
            }
        val source = SQLiteDataSource(sqlite).apply { url = "jdbc:sqlite:${properties.dataPath.resolve("angels.db")}" }
        return HikariDataSource(
            HikariConfig().apply {
                dataSource = source
                poolName = "angels-sqlite"
                maximumPoolSize = POOL_SIZE
            },
        )
    }

    private companion object {
        const val BUSY_TIMEOUT_MS = 5000
        const val POOL_SIZE = 4
    }
}
