package dev.warus.angels.api

import dev.warus.angels.support.Client
import dev.warus.angels.support.TestServer
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.util.concurrent.Callable
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors

class LoginRateLimitApiTest {
    @Test
    fun `po 5 nieudanych próbach blokuje nawet poprawne hasło`() {
        TestServer.start().use { server ->
            val client = Client(server.base)
            repeat(5) { assertThat(client.login("alice", "bad$it").status).isEqualTo(401) }
            val blocked = client.login("alice", TestServer.PASSWORD)
            assertThat(blocked.status).isEqualTo(429)
            assertThat(blocked.header("retry-after")).isEqualTo("300")
            assertThat(blocked.error).isEqualTo("rate_limited")
        }
    }

    @Test
    fun `liczy też próby równoległe`() {
        TestServer.start().use { server ->
            val pool = Executors.newFixedThreadPool(12)
            try {
                val start = CountDownLatch(1)
                val results =
                    (0 until 12).map { i ->
                        pool.submit(
                            Callable {
                                start.await()
                                Client(server.base).login("alice", "bad$i").status
                            },
                        )
                    }
                start.countDown()
                val statuses = results.map { it.get() }
                assertThat(statuses.count { it == 401 }).isEqualTo(5)
                assertThat(statuses.count { it == 429 }).isEqualTo(7)
            } finally {
                pool.shutdownNow()
            }
        }
    }

    @Test
    fun `żądania, które nie są poprawnym logowaniem, nie zużywają limitu`() {
        TestServer.start().use { server ->
            val client = Client(server.base)
            repeat(8) {
                client.request(
                    "POST",
                    "/api/login",
                    body = "username=alice&password=x".toByteArray(),
                    type = "application/x-www-form-urlencoded",
                )
                client.request("POST", "/api/login", body = "{nope".toByteArray(), type = "application/json")
            }
            assertThat(Client(server.base).login().status).isEqualTo(200)
        }
    }

    @Test
    fun `udane logowanie zwraca próbę`() {
        TestServer.start().use { server ->
            repeat(10) { assertThat(Client(server.base).login().status).isEqualTo(200) }
        }
    }

    @Test
    fun `nagłówków proxy słucha tylko wtedy, gdy skonfigurowano zaufane proxy`() {
        TestServer.start().use { server ->
            repeat(5) { i ->
                Client(server.base).login("alice", "bad", headers = mapOf("x-forwarded-for" to "10.0.0.$i"))
            }
            val res = Client(server.base).login(headers = mapOf("x-forwarded-for" to "10.9.9.9"))
            assertThat(res.status).describedAs("podrobiony nagłówek nie daje świeżego limitu").isEqualTo(429)
        }
        TestServer.start(overrides = mapOf("angels.trust-proxy" to "true")).use { server ->
            repeat(
                5,
            ) {
                assertThat(
                    Client(server.base).login("alice", "bad", headers = mapOf("x-forwarded-for" to "10.0.0.1")).status,
                ).isEqualTo(401)
            }
            assertThat(Client(server.base).login(headers = mapOf("x-forwarded-for" to "10.0.0.1")).status).isEqualTo(429)
            assertThat(
                Client(server.base).login(headers = mapOf("x-forwarded-for" to "10.0.0.2")).status,
            ).describedAs("inny adres klienta").isEqualTo(200)
            val chain = Client(server.base).login(headers = mapOf("x-forwarded-for" to "1.1.1.1, 10.0.0.2"))
            assertThat(chain.status).describedAs("liczy się ostatni wpis, dopisany przez proxy").isEqualTo(200)
        }
    }
}
