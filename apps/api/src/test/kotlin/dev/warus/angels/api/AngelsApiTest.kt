package dev.warus.angels.api

import dev.warus.angels.support.Client
import dev.warus.angels.support.Fixtures
import dev.warus.angels.support.TestServer
import dev.warus.angels.support.id
import dev.warus.angels.support.imageIds
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.BeforeAll
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.TestInstance
import java.io.ByteArrayInputStream
import java.net.http.HttpRequest
import java.nio.file.Files

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AngelsApiTest {
    private lateinit var server: TestServer
    private lateinit var client: Client

    @BeforeAll
    fun start() {
        server = TestServer.start()
        client = Client.loggedIn(server.base)
    }

    @AfterAll
    fun stop() = server.close()

    private fun imageFiles(): List<String> =
        Files.list(server.dataDir.resolve("images")).use { files ->
            files
                .map {
                    it.fileName.toString()
                }.toList()
        }

    @Test
    fun `przy pierwszym uruchomieniu są sześć figurek startowych po 3 zdjęcia`() {
        TestServer.start().use { fresh ->
            val angels = Client(fresh.base).angels()
            assertThat(angels.map { listOf((it["height"] as Number).toLong(), it["color"], it["material"]) }).containsExactly(
                listOf(180L, "gold", "bronze"),
                listOf(165L, "blue", "porcelain"),
                listOf(170L, "green", "wood"),
                listOf(175L, "red", "glass"),
                listOf(200L, "silver", "marble"),
                listOf(60L, "pink", "plaster"),
            )
            assertThat(angels).allSatisfy { assertThat(it.imageIds()).hasSize(3) }
        }
    }

    @Test
    fun `przyjmuje figurkę w każdym dozwolonym typie obrazu`() {
        val types =
            listOf(
                Fixtures.PNG to "image/png",
                Fixtures.JPEG to "image/jpeg",
                Fixtures.GIF to "image/gif",
                Fixtures.WEBP to "image/webp",
                Fixtures.SVG to "image/svg+xml",
            )
        for ((file, type) in types) {
            val res = client.createAngel(file = file, type = type)
            assertThat(res.status).describedAs(type).isEqualTo(201)
            client.deleteAngel(res.obj().id())
        }
    }

    @Test
    fun `odrzuca złe wysokości`() {
        for (height in listOf("0", "-3", "tall", "", "20.5", "1e3", " ", "0x10")) {
            assertThat(client.createAngel(mapOf("height" to height)).status).describedAs("'$height'").isEqualTo(400)
        }
        val noHeight = client.request("POST", "/api/angels?color=a&material=b", body = Fixtures.PNG, type = "image/png")
        assertThat(noHeight.status).isEqualTo(400)
    }

    @Test
    fun `przyjmuje dużą wysokość bez górnej granicy i przycina tekst`() {
        val res = client.createAngel(mapOf("height" to "99999", "color" to "  gold  ", "material" to " wood "))
        assertThat(res.status).isEqualTo(201)
        assertThat(res.obj()["height"]).isEqualTo(99999)
        assertThat(res.obj()["color"]).isEqualTo("gold")
        assertThat(res.obj()["material"]).isEqualTo("wood")
        client.deleteAngel(res.obj().id())
    }

    @Test
    fun `odrzuca pusty, same spacje i zbyt długi kolor oraz materiał, licząc znaki a nie bajty`() {
        assertThat(client.createAngel(mapOf("color" to "")).status).isEqualTo(400)
        assertThat(client.createAngel(mapOf("color" to "   ")).status).isEqualTo(400)
        assertThat(client.createAngel(mapOf("material" to "")).status).isEqualTo(400)
        assertThat(client.createAngel(mapOf("color" to "a".repeat(51))).status).isEqualTo(400)
        assertThat(client.createAngel(mapOf("material" to "b".repeat(51))).status).isEqualTo(400)
        val fifty = client.createAngel(mapOf("color" to "ż".repeat(50), "material" to "😇".repeat(50)))
        assertThat(fifty.status).describedAs("50 znaków jest w porządku, nawet gdy to wiele bajtów").isEqualTo(201)
        client.deleteAngel(fifty.obj().id())
    }

    @Test
    fun `odrzuca pliki nie będące obrazem, zły deklarowany typ, puste pliki i brak pliku`() {
        val before = client.angels().size
        val text = client.createAngel(file = "hello world".toByteArray(), type = "text/plain")
        assertThat(text.status).isEqualTo(415)
        assertThat(text.error).isEqualTo("unsupported_type")
        assertThat(client.createAngel(file = "just text".toByteArray(), type = "image/png").status).isEqualTo(415)
        assertThat(
            client.createAngel(file = Fixtures.JPEG, type = "image/png").status,
        ).describedAs("typ niezgodny z zawartością").isEqualTo(415)
        val html = client.createAngel(file = "<html><script>alert(1)</script></html>".toByteArray(), type = "image/svg+xml")
        assertThat(html.status).isEqualTo(415)
        assertThat(client.createAngel(file = ByteArray(0), type = "image/png").status).isEqualTo(400)
        assertThat(client.request("POST", "/api/angels?height=1&color=a&material=b").status).isEqualTo(415)
        assertThat(client.angels()).describedAs("nic nie zapisano").hasSize(before)
    }

    @Test
    fun `odrzuca plik ponad limit przez 413 i nie zostawia śmieci`() {
        val limit = 1000
        TestServer.start(overrides = mapOf("angels.max-photo-mb" to (limit.toDouble() / (1024 * 1024)).toString())).use { small ->
            val c = Client.loggedIn(small.base)
            val big = Fixtures.PNG + ByteArray(2000)
            assertThat(c.createAngel(file = big).status).isEqualTo(413)

            // Ciało bez znanej długości (chunked): serwer ma przerwać odbiór, nie ładować całości.
            val chunked =
                runCatching {
                    c.request(
                        "POST",
                        "/api/angels?height=1&color=a&material=b",
                        type = "image/png",
                        publisher = HttpRequest.BodyPublishers.ofInputStream { ByteArrayInputStream(big) },
                    )
                }
            assertThat(chunked.getOrNull()?.status ?: 0).isIn(413, 0)
            assertThat(c.angels()).hasSize(6)
            assertThat(Files.list(small.dataDir.resolve("tmp")).use { it.count() }).isZero()
        }
    }

    @Test
    fun `przyjmuje plik dokładnie 5 MB i odrzuca o jeden bajt większy`() {
        val max = 5 * 1024 * 1024
        val exact = Fixtures.PNG + ByteArray(max - Fixtures.PNG.size)
        val ok = client.createAngel(file = exact)
        assertThat(ok.status).isEqualTo(201)
        client.deleteAngel(ok.obj().id())
        assertThat(client.createAngel(file = exact + ByteArray(1)).status).isEqualTo(413)
    }

    @Test
    fun `zachowuje kolejność zdjęć, dopisuje na końcu i nigdy nie renumeruje po usunięciu`() {
        val created = client.createAngel()
        val id = created.obj().id()
        for ((file, type) in listOf(Fixtures.JPEG to "image/jpeg", Fixtures.GIF to "image/gif", Fixtures.WEBP to "image/webp")) {
            assertThat(client.addPhoto(id, file, type).status).isEqualTo(201)
        }
        val four = client.angels().single { it.id() == id }
        assertThat(four.imageIds()).hasSize(4)
        val types = four.imageIds().map { client.get("/api/angels/$id/images/$it").header("content-type") }
        assertThat(types).containsExactly("image/png", "image/jpeg", "image/gif", "image/webp")

        val removed = client.request("DELETE", "/api/angels/$id/images/${four.imageIds()[1]}")
        assertThat(removed.status).isEqualTo(200)
        assertThat(removed.obj().imageIds()).containsExactly(four.imageIds()[0], four.imageIds()[2], four.imageIds()[3])
        val added = client.addPhoto(id, Fixtures.SVG, "image/svg+xml")
        assertThat(added.obj().imageIds().take(3)).isEqualTo(removed.obj().imageIds())
        assertThat(added.obj().imageIds()).hasSize(4)
        client.deleteAngel(id)
    }

    @Test
    fun `pozwala na najwyżej 12 zdjęć`() {
        val id = client.createAngel().obj().id()
        repeat(11) { assertThat(client.addPhoto(id).status).isEqualTo(201) }
        val over = client.addPhoto(id)
        assertThat(over.status).isEqualTo(409)
        assertThat(over.error).isEqualTo("photo_limit")
        assertThat(client.angels().single { it.id() == id }.imageIds()).hasSize(12)
        client.deleteAngel(id)
    }

    @Test
    fun `zostawia co najmniej jedno zdjęcie`() {
        val created = client.createAngel().obj()
        val res = client.request("DELETE", "/api/angels/${created.id()}/images/${created.imageIds()[0]}")
        assertThat(res.status).isEqualTo(409)
        assertThat(res.error).isEqualTo("last_photo")
        client.deleteAngel(created.id())
    }

    @Test
    fun `zły plik dla istniejącej figurki niczego nie zmienia, a nieistniejąca figurka to 404`() {
        val created = client.createAngel().obj()
        assertThat(client.addPhoto(created.id(), "nope".toByteArray(), "image/png").status).isEqualTo(415)
        assertThat(client.addPhoto("00000000-0000-4000-8000-000000000000").status).isEqualTo(404)
        assertThat(client.angels().single { it.id() == created.id() }.imageIds()).hasSize(1)
        client.deleteAngel(created.id())
    }

    @Test
    fun `edycja aktualizuje właściwości i waliduje je jak tworzenie`() {
        val id = client.createAngel().obj().id()
        val ok = client.request("PUT", "/api/angels/$id", json = mapOf("height" to 33, "color" to "red", "material" to "glass"))
        assertThat(ok.status).isEqualTo(200)
        assertThat(listOf(ok.obj()["height"], ok.obj()["color"], ok.obj()["material"])).containsExactly(33, "red", "glass")
        val invalid =
            listOf(
                mapOf("height" to 0, "color" to "a", "material" to "b"),
                mapOf("height" to "x", "color" to "a", "material" to "b"),
                mapOf("height" to 1.5, "color" to "a", "material" to "b"),
                mapOf("height" to 1, "color" to "", "material" to "b"),
                mapOf("height" to 1, "color" to "a", "material" to "b".repeat(51)),
                mapOf("color" to "a", "material" to "b"),
            )
        for (bad in invalid) {
            assertThat(
                client.request("PUT", "/api/angels/$id", json = bad).status,
            ).describedAs(bad.toString()).isEqualTo(400)
        }
        val missing =
            client.request(
                "PUT",
                "/api/angels/00000000-0000-4000-8000-000000000000",
                json =
                    mapOf(
                        "height" to 1,
                        "color" to "a",
                        "material" to "b",
                    ),
            )
        assertThat(missing.status).isEqualTo(404)
        client.deleteAngel(id)
    }

    @Test
    fun `tekst przypominający znaczniki jest zapisywany dosłownie`() {
        val res = client.createAngel(mapOf("color" to "<b>x</b>", "material" to "red;background:url(x)"))
        assertThat(res.status).isEqualTo(201)
        assertThat(res.obj()["color"]).isEqualTo("<b>x</b>")
        assertThat(res.obj()["material"]).isEqualTo("red;background:url(x)")
        client.deleteAngel(res.obj().id())
    }

    @Test
    fun `usunięcie figurki kasuje ją razem ze wszystkimi plikami`() {
        val created = client.createAngel().obj()
        client.addPhoto(created.id(), Fixtures.JPEG, "image/jpeg")
        val filesBefore = imageFiles().size
        assertThat(client.deleteAngel(created.id()).status).isEqualTo(204)
        assertThat(imageFiles()).hasSize(filesBefore - 2)
        assertThat(client.get("/api/angels/${created.id()}/images/${created.imageIds()[0]}").status).isEqualTo(404)
        assertThat(client.deleteAngel(created.id()).status).isEqualTo(404)
    }

    @Test
    fun `nazwy plików od klienta nie trafiają na dysk`() {
        val before = imageFiles()
        val res =
            client.request(
                "POST",
                "/api/angels?height=1&color=a&material=b&filename=..%2F..%2Fevil.png",
                body = Fixtures.PNG,
                type = "image/png",
                headers = mapOf("content-disposition" to "attachment; filename=\"../../evil.png\""),
            )
        assertThat(res.status).isEqualTo(201)
        val added = imageFiles() - before.toSet()
        assertThat(added).hasSize(1)
        assertThat(added.single()).matches("^[0-9a-f-]{36}\\.png$")
        client.deleteAngel(res.obj().id())
    }

    @Test
    fun `rodzaj jest opcjonalny, może mieć kilka wartości i zmienia się przez edycję`() {
        val plain = client.createAngel()
        assertThat(plain.obj()["kind"]).isEqualTo("")
        val several = client.createAngel(mapOf("kind" to "  Hanging, Magnet "))
        assertThat(several.obj()["kind"]).isEqualTo("Hanging, Magnet")
        assertThat(client.createAngel(mapOf("kind" to "ż".repeat(50))).status).isEqualTo(201)
        assertThat(client.createAngel(mapOf("kind" to "k".repeat(51))).status).isEqualTo(400)

        val id = client.createAngel(mapOf("kind" to "Standing")).obj().id()
        val body = mapOf("height" to 20, "color" to "gold", "material" to "wood")
        val changed = client.request("PUT", "/api/angels/$id", json = body + ("kind" to "Magnet, Hanging"))
        assertThat(changed.obj()["kind"]).isEqualTo("Magnet, Hanging")
        assertThat(client.angels().single { it.id() == id }["kind"]).isEqualTo("Magnet, Hanging")
        assertThat(client.request("PUT", "/api/angels/$id", json = body + ("kind" to "")).obj()["kind"]).isEqualTo("")
        assertThat(
            client.request("PUT", "/api/angels/$id", json = body).obj()["kind"],
        ).describedAs("pominięcie czyści rodzaj").isEqualTo("")
        assertThat(client.request("PUT", "/api/angels/$id", json = body + ("kind" to listOf("Hanging"))).status).isEqualTo(400)
        client.angels().filter { it["kind"] != "" || it["height"] == 20 }.forEach { client.deleteAngel(it.id()) }
    }
}
