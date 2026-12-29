package dev.warus.angels.repository

import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/** Znacznik „dane startowe już dodano”, żeby nie wracały po skasowaniu figurek (tabela `meta`). */
@Repository
class SeedStateRepository(
    private val jdbc: JdbcClient,
) {
    fun wasSeeded(): Boolean = jdbc.sql("SELECT COUNT(*) FROM meta WHERE key = 'seeded'").query(Int::class.java).single() > 0

    fun markSeeded() {
        jdbc.sql("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1')").update()
    }
}
