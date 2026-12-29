package dev.warus.angels.api

import dev.warus.angels.support.Client
import dev.warus.angels.support.Fixtures
import dev.warus.angels.support.TestServer
import dev.warus.angels.support.id
import dev.warus.angels.support.imageIds
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.Assumptions.assumeTrue
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.TestInstance
import org.springframework.core.io.ClassPathResource

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SecurityApiTest {
    private lateinit var server: TestServer

    @BeforeAll
    fun start() {
        server = TestServer.start()
    }

    @AfterAll
    fun stop() = server.close()

    private fun loggedIn() = Client.loggedIn(server.base)

    @Test
    fun `goście czytają, ale każda zmiana kończy się 401`() {
        val guest = Client(server.base)
        assertThat(guest.get("/api/angels").status).isEqualTo(200)
        val first = guest.angels().first()
        val attempts =
            listOf(
                Triple("POST", "/api/angels?height=1&color=a&material=b", mapOf("body" to Fixtures.PNG)),
                Triple("PUT", "/api/angels/${first.id()}", mapOf("json" to mapOf("height" to 5, "color" to "x", "material" to "y"))),
                Triple("DELETE", "/api/angels/${first.id()}", emptyMap()),
                Triple("POST", "/api/angels/${first.id()}/images", mapOf("body" to Fixtures.PNG)),
                Triple("DELETE", "/api/angels/${first.id()}/images/${first.imageIds()[0]}", emptyMap()),
                Triple("POST", "/api/logout", emptyMap()),
                Triple("PATCH", "/api/angels/${first.id()}", mapOf("json" to emptyMap<String, Any>())),
                Triple("POST", "/api/something-new", mapOf("json" to emptyMap<String, Any>())),
                Triple("OPTIONS", "/api/angels", emptyMap()),
                Triple("POST", "/", emptyMap()),
            )
        for ((method, url, options) in attempts) {
            val res = guest.request(method, url, json = options["json"], body = options["body"] as ByteArray?, type = "image/png")
            assertThat(res.status).describedAs("$method $url").isEqualTo(401)
        }
        assertThat(guest.angels()).describedAs("nic się nie zmieniło").hasSize(6)
    }

    @Test
    fun `zmiana bez ważnego tokenu CSRF kończy się 403, a dopiero potem 404 i 405`() {
        val client = loggedIn()
        val first = client.angels().first()
        assertThat(client.request("DELETE", "/api/angels/${first.id()}", sendCsrf = false).status).isEqualTo(403)
        val wrong = client.request("DELETE", "/api/angels/${first.id()}", sendCsrf = false, headers = mapOf("x-csrf-token" to "nope"))
        assertThat(wrong.status).isEqualTo(403)
        assertThat(client.request("POST", "/api/something-new", json = emptyMap<String, Any>(), sendCsrf = false).status).isEqualTo(403)
        assertThat(client.angels()).hasSize(6)

        assertThat(client.request("POST", "/api/something-new", json = emptyMap<String, Any>()).status).isEqualTo(404)
        assertThat(client.request("PUT", "/api/session", json = emptyMap<String, Any>()).status).isEqualTo(405)
        assertThat(client.request("POST", "/", json = emptyMap<String, Any>()).status).isEqualTo(405)
    }

    @Test
    fun `zły login i złe hasło dają tę samą odpowiedź`() {
        val a = Client(server.base).login("alice", "wrong")
        val b = Client(server.base).login("nobody", "wrong")
        assertThat(a.status).isEqualTo(401)
        assertThat(b.status).isEqualTo(401)
        assertThat(a.data).isEqualTo(b.data)
    }

    @Test
    fun `ciasteczko sesji jest utwardzone, a identyfikator sesji zmienia się przy każdym logowaniu`() {
        val one = Client(server.base)
        val first = one.login()
        assertThat(first.setCookie).contains("HttpOnly", "SameSite=Lax", "Path=/").doesNotContain("Secure")
        val oldCookie = one.cookie
        val second = one.login()
        assertThat(one.cookie).isNotEqualTo(oldCookie)

        val stale =
            Client(server.base).also {
                it.cookie = oldCookie
                it.csrf = first.obj()["csrfToken"] as String
            }
        assertThat(stale.request("POST", "/api/logout").status).describedAs("stara sesja nie żyje").isEqualTo(401)
        assertThat(second.obj()["csrfToken"]).isNotNull()
    }

    @Test
    fun `gość nie dostaje sesji ani ciasteczka`() {
        val res = Client(server.base).get("/api/session")
        assertThat(res.obj()["user"]).isNull()
        assertThat(res.obj()["csrfToken"]).isNull()
        assertThat(res.setCookie).isNull()
    }

    @Test
    fun `ciasteczko ma Secure tylko za zaufanym proxy HTTPS`() {
        TestServer.start(overrides = mapOf("angels.trust-proxy" to "true")).use { proxied ->
            assertThat(Client(proxied.base).login().setCookie).doesNotContain("Secure")
            val https = Client(proxied.base).login(headers = mapOf("x-forwarded-proto" to "https"))
            assertThat(https.setCookie).contains("Secure")
        }
        TestServer.start().use { untrusted ->
            val res = Client(untrusted.base).login(headers = mapOf("x-forwarded-proto" to "https"))
            assertThat(res.setCookie).doesNotContain("Secure")
        }
        TestServer.start(overrides = mapOf("angels.cookie-secure" to "true")).use { always ->
            assertThat(Client(always.base).login().setCookie).contains("Secure")
        }
    }

    @Test
    fun `wylogowanie unieważnia sesję, a ważny token już nie pomaga`() {
        val client = loggedIn()
        val token = client.csrf
        val cookie = client.cookie
        val logout = client.request("POST", "/api/logout")
        assertThat(logout.status).isEqualTo(200)
        assertThat(logout.setCookie).contains("sid=;").contains("Max-Age=0")

        val ghost =
            Client(server.base).also {
                it.cookie = cookie
                it.csrf = token
            }
        val first = ghost.angels().first()
        assertThat(ghost.deleteAngel(first.id()).status).isEqualTo(401)
        assertThat(ghost.get("/api/session").obj()["user"]).isNull()
    }

    @Test
    fun `logowanie przyjmuje tylko JSON`() {
        val client = Client(server.base)
        val form =
            client.request(
                "POST",
                "/api/login",
                body = "username=alice&password=${TestServer.PASSWORD.replace(" ", "+")}".toByteArray(),
                type = "application/x-www-form-urlencoded",
            )
        assertThat(form.status).isEqualTo(415)
        assertThat(form.setCookie).isNull()
        val text = client.request("POST", "/api/login", body = """{"username":"alice","password":"x"}""".toByteArray(), type = "text/plain")
        assertThat(text.status).isEqualTo(415)
        val broken = client.request("POST", "/api/login", body = "{nope".toByteArray(), type = "application/json")
        assertThat(broken.status).isEqualTo(400)
    }

    @Test
    fun `wgrany SVG jest serwowany z nagłówkami blokującymi skrypty, a zdjęcia mają długi cache`() {
        val client = loggedIn()
        val created = client.createAngel(file = Fixtures.EVIL_SVG, type = "image/svg+xml")
        assertThat(created.status).isEqualTo(201)
        val id = created.obj().id()
        val imageUrl = "/api/angels/$id/images/${created.obj().imageIds()[0]}"

        val res = Client(server.base).get(imageUrl)
        assertThat(res.status).isEqualTo(200)
        assertThat(res.header("content-type")).isEqualTo("image/svg+xml")
        assertThat(res.header("content-security-policy")).contains("sandbox")
        assertThat(res.header("x-content-type-options")).isEqualTo("nosniff")
        assertThat(res.header("cache-control")).containsPattern("max-age=31536000.*immutable").doesNotContain("no-store")
        assertThat(res.header("cross-origin-resource-policy")).isEqualTo("same-origin")

        val again = Client(server.base).get(imageUrl, headers = mapOf("if-none-match" to res.header("etag")!!))
        assertThat(again.status).isEqualTo(304)
        client.deleteAngel(id)
    }

    @Test
    fun `cudze zdjęcie, złe identyfikatory i sztuczki ze ścieżką to nie znaleziono`() {
        val client = loggedIn()
        val (a, b) = client.angels().take(2)
        assertThat(client.get("/api/angels/${a.id()}/images/${b.imageIds()[0]}").status).isEqualTo(404)
        // Zakodowany ukośnik odrzuca już zapora Spring Security (400), zanim żądanie trafi do routingu.
        assertThat(client.get("/api/angels/${a.id()}/images/..%2F..%2Fangels.db").status).isIn(400, 404)
        assertThat(client.get("/api/angels/not-a-uuid/images/x").status).isEqualTo(404)
        assertThat(
            client.get("/api/angels/${a.id().uppercase()}/images/${a.imageIds()[0]}").status,
        ).describedAs("tylko małe litery").isEqualTo(404)
        assertThat(client.request("DELETE", "/api/angels/${a.id()}/images/${b.imageIds()[0]}").status).isEqualTo(404)
        assertThat(
            client.request("PUT", "/api/angels/not-a-uuid", json = mapOf("height" to 1, "color" to "a", "material" to "b")).status,
        ).isEqualTo(404)
        for (url in listOf(
            "/angels.db",
            "/images/x",
            "/../package.json",
            "/%2e%2e/package.json",
            "/..%2fpackage.json",
            "/data/angels.db",
        )) {
            assertThat(Client(server.base).get(url).status).describedAs(url).isIn(400, 404)
        }
    }

    @Test
    fun `nigdy nie udostępnia katalogu danych ani źródeł`() {
        for (url in listOf("/server.js", "/src/app.js", "/package.json", "/tmp/", "/data/angels.db", "/angels.db")) {
            assertThat(Client(server.base).get(url).status).describedAs(url).isEqualTo(404)
        }
    }

    @Test
    fun `strona jest wysyłana ze ścisłą polityką CSP, a pliki ze zmiennym ETagiem`() {
        // Wymaga zbudowanego frontendu (zwykły `./gradlew check`); przy -PskipWeb test jest pomijany.
        assumeTrue(ClassPathResource("static/index.html").exists(), "brak frontendu w zasobach (-PskipWeb)")
        val client = Client(server.base)
        val res = client.get("/")
        assertThat(res.status).isEqualTo(200)
        val csp = res.header("content-security-policy")!!
        assertThat(csp).contains("default-src 'self'", "script-src 'self'", "style-src 'self'", "frame-ancestors 'none'")
        assertThat(res.header("cache-control")).isEqualTo("no-cache")
        assertThat(client.get("/angels").status).isEqualTo(200)
        assertThat(client.get("/angels/").status).isEqualTo(200)
        assertThat(client.get("/", headers = mapOf("if-none-match" to res.header("etag")!!)).status).isEqualTo(304)
    }

    @Test
    fun `odpowiedzi API mają no-store i nagłówki bezpieczeństwa`() {
        val res = Client(server.base).get("/api/angels")
        assertThat(res.header("cache-control")).isEqualTo("no-store")
        assertThat(res.header("x-content-type-options")).isEqualTo("nosniff")
        assertThat(res.header("x-frame-options")).isEqualTo("DENY")
        assertThat(res.header("referrer-policy")).isEqualTo("same-origin")
        val denied = Client(server.base).request("DELETE", "/api/angels/x")
        assertThat(denied.header("cache-control")).describedAs("także odpowiedzi 401").isEqualTo("no-store")
    }
}
