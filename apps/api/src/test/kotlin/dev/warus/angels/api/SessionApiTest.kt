package dev.warus.angels.api

import dev.warus.angels.support.Client
import dev.warus.angels.support.TestServer
import dev.warus.angels.support.id
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class SessionApiTest {
    private fun Client.shortenSession(seconds: Int) = get("/__test/session-timeout?seconds=$seconds")

    @Test
    fun `sesja wygasa po bezczynności`() {
        TestServer.start().use { server ->
            val client = Client.loggedIn(server.base)
            assertThat(client.get("/api/session").obj()["user"]).isEqualTo("alice")
            client.shortenSession(1)
            Thread.sleep(2200)
            assertThat(client.get("/api/session").obj()["user"]).isNull()
            val first = client.angels().first()
            assertThat(client.deleteAngel(first.id()).status).isEqualTo(401)
        }
    }

    @Test
    fun `aktywność przedłuża sesję`() {
        TestServer.start().use { server ->
            val client = Client.loggedIn(server.base)
            client.shortenSession(2)
            repeat(4) {
                Thread.sleep(1000)
                assertThat(client.get("/api/session").obj()["user"]).isEqualTo("alice")
            }
        }
    }

    @Test
    fun `bez skonfigurowanych kont nikt się nie zaloguje, a odczyt działa`() {
        TestServer.start(overrides = mapOf("angels.users-inline" to "")).use { server ->
            assertThat(Client(server.base).login().status).isEqualTo(401)
            assertThat(Client(server.base).get("/api/angels").status).isEqualTo(200)
        }
    }

    @Test
    fun `uszkodzony wpis hasha nigdy nie wpuszcza użytkownika`() {
        val users = "eve:scrypt\$32768\$8\$3\$AAAA\$ scrub:pbkdf2-sha256\$1\$\$ x:garbage mal:scrypt\$32768\$8\$3\$\$"
        TestServer.start(overrides = mapOf("angels.users-inline" to users)).use { server ->
            // Pięć prób to limit: cztery konta i jedna próba z pustym hasłem.
            for (user in listOf("eve", "scrub", "x", "mal")) {
                assertThat(Client(server.base).login(user, "anything").status).describedAs(user).isEqualTo(401)
            }
            assertThat(Client(server.base).login("scrub", "").status).isEqualTo(401)
        }
    }

    @Test
    fun `konta z pliku mają pierwszeństwo przed zmienną`() {
        val dir =
            java.nio.file.Files
                .createTempDirectory("angels-users-")
        try {
            val file = dir.resolve("users.txt")
            java.nio.file.Files
                .writeString(file, "# accounts\ncarol:garbage\n")
            TestServer.start(overrides = mapOf("angels.users-file" to file.toString())).use { server ->
                assertThat(Client(server.base).login("alice").status).describedAs("konto ze zmiennej nadal działa").isEqualTo(200)
                assertThat(Client(server.base).login("carol", "whatever").status).isEqualTo(401)
            }
        } finally {
            dir.toFile().deleteRecursively()
        }
    }
}
