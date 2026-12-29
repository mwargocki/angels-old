package dev.warus.angels.api

import dev.warus.angels.support.Client
import dev.warus.angels.support.Fixtures
import dev.warus.angels.support.TestServer
import dev.warus.angels.support.id
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path
import java.sql.DriverManager

class PersistenceApiTest {
    @Test
    fun `dane i kolejność zdjęć przeżywają restart, a dane startowe nie wracają po skasowaniu`() {
        val first = TestServer.start()
        val dataDir = first.dataDir
        var second: TestServer? = null
        try {
            val c = Client.loggedIn(first.base)
            val created = c.createAngel(mapOf("height" to "77", "color" to "teal", "material" to "clay"))
            c.addPhoto(created.obj().id(), Fixtures.JPEG, "image/jpeg")
            c.addPhoto(created.obj().id(), Fixtures.GIF, "image/gif")
            val seeded = c.angels().first()
            c.deleteAngel(seeded.id())
            val snapshot = c.angels()
            assertThat(snapshot).hasSize(6)
            first.stop()

            second = TestServer.start(dataDir)
            val again = Client(second.base)
            val restored = again.angels()
            assertThat(restored).describedAs("te same figurki w tej samej kolejności, z tą samą kolejnością zdjęć").isEqualTo(snapshot)
            assertThat(restored.map { it.id() }).doesNotContain(seeded.id())
            assertThat(again.login().status).describedAs("konta przeżywają restart").isEqualTo(200)
        } finally {
            second?.stop()
            dataDir.toFile().deleteRecursively()
        }
    }

    @Test
    fun `ponowne uruchomienie nie zmienia już przekształconych danych`() {
        val server = TestServer.start()
        val dataDir = server.dataDir
        try {
            val c = Client.loggedIn(server.base)
            val made = c.createAngel(mapOf("kind" to "hanging"))
            server.stop()
            TestServer.start(dataDir).use { again ->
                val kind = Client(again.base).angels().single { it.id() == made.obj().id() }["kind"]
                assertThat(kind).describedAs("nazwa wpisana ręcznie małymi literami nie jest przepisywana").isEqualTo("hanging")
            }
        } finally {
            dataDir.toFile().deleteRecursively()
        }
    }

    // ---- schemat tylko z migracji ----

    @Test
    fun `schemat bazy powstaje wyłącznie z migracji Flyway`() {
        TestServer.start().use { server ->
            Client(server.base).angels()
            DriverManager.getConnection("jdbc:sqlite:${server.dataDir.resolve("angels.db")}").use { connection ->
                val history =
                    connection.createStatement().use { statement ->
                        statement.executeQuery("SELECT version, success FROM flyway_schema_history ORDER BY installed_rank").use { rs ->
                            buildList { while (rs.next()) add(rs.getString("version") to rs.getInt("success")) }
                        }
                    }
                assertThat(history).describedAs("jedna migracja V1, zakończona sukcesem").containsExactly("1" to 1)
                val tables =
                    connection.createStatement().use { statement ->
                        statement.executeQuery("SELECT name FROM sqlite_master WHERE type = 'table'").use { rs ->
                            buildList { while (rs.next()) add(rs.getString("name")) }
                        }
                    }
                assertThat(tables).contains("angels", "images", "meta", "flyway_schema_history")
                val columns =
                    connection.createStatement().use { statement ->
                        statement.executeQuery("PRAGMA table_info(angels)").use { rs ->
                            buildList { while (rs.next()) add(rs.getString("name")) }
                        }
                    }
                assertThat(columns).containsExactly("id", "height", "color", "material", "kind")
            }
        }
    }

    @Test
    fun `baza utworzona poza migracjami jest odrzucana przy starcie, a nie adoptowana po cichu`() {
        val dir: Path = Files.createTempDirectory("angels-foreign-")
        try {
            DriverManager.getConnection("jdbc:sqlite:${dir.resolve("angels.db")}").use { connection ->
                connection.createStatement().use { it.executeUpdate("CREATE TABLE angels (id TEXT PRIMARY KEY)") }
            }
            assertThatThrownBy { TestServer.start(dir) }.satisfies({ assertThat(it.stackTraceToString().lowercase()).contains("flyway") })
        } finally {
            dir.toFile().deleteRecursively()
        }
    }
}
