package dev.warus.angels.support

import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpHeaders
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

class Response(
    val status: Int,
    val headers: HttpHeaders,
    val text: String,
) {
    val setCookie: String? get() = headers.firstValue("set-cookie").orElse(null)

    fun header(name: String): String? = headers.firstValue(name).orElse(null)

    /** Treść JSON jako zwykłe struktury Kotlina (mapa, lista, liczba, tekst) albo `null`, gdy to nie JSON. */
    val data: Any? by lazy { runCatching { MAPPER.readValue(text, Any::class.java) }.getOrNull() }

    @Suppress("UNCHECKED_CAST")
    fun obj(): Map<String, Any?> = data as Map<String, Any?>

    @Suppress("UNCHECKED_CAST")
    fun list(): List<Map<String, Any?>> = data as List<Map<String, Any?>>

    val error: Any? get() = (data as? Map<*, *>)?.get("error")

    private companion object {
        val MAPPER: JsonMapper = JsonMapper.builder().build()
    }
}

/** Prosty klient HTTP z ciasteczkiem sesji i tokenem CSRF, odpowiednik `Client` ze starych testów. */
class Client(
    private val base: String,
) {
    var cookie = ""
    var csrf = ""

    private val http =
        HttpClient
            .newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .followRedirects(HttpClient.Redirect.NEVER)
            .connectTimeout(Duration.ofSeconds(10))
            .build()

    fun request(
        method: String,
        url: String,
        json: Any? = null,
        body: ByteArray? = null,
        type: String? = null,
        headers: Map<String, String> = emptyMap(),
        sendCsrf: Boolean = true,
        publisher: HttpRequest.BodyPublisher? = null,
    ): Response {
        val builder = HttpRequest.newBuilder(URI.create(base + url)).timeout(Duration.ofSeconds(60))
        headers.forEach { (name, value) -> builder.header(name, value) }
        if (cookie.isNotEmpty()) builder.header("cookie", cookie)
        if (sendCsrf && csrf.isNotEmpty() && method != "GET") builder.header("x-csrf-token", csrf)
        val bodyPublisher =
            when {
                publisher != null -> {
                    if (type != null) builder.header("content-type", type)
                    publisher
                }

                json != null -> {
                    builder.header("content-type", "application/json")
                    HttpRequest.BodyPublishers.ofString(JsonMapper.builder().build().writeValueAsString(json))
                }

                body != null -> {
                    builder.header("content-type", type ?: "application/octet-stream")
                    HttpRequest.BodyPublishers.ofByteArray(body)
                }

                else -> {
                    HttpRequest.BodyPublishers.noBody()
                }
            }
        val response = http.send(builder.method(method, bodyPublisher).build(), HttpResponse.BodyHandlers.ofString())
        val result = Response(response.statusCode(), response.headers(), response.body())
        result.setCookie?.let { cookie = it.substringBefore(';') }
        return result
    }

    fun get(
        url: String,
        headers: Map<String, String> = emptyMap(),
    ) = request("GET", url, headers = headers)

    fun login(
        username: String = "alice",
        password: String = TestServer.PASSWORD,
        headers: Map<String, String> = emptyMap(),
    ): Response {
        val res =
            request("POST", "/api/login", json = mapOf("username" to username, "password" to password), headers = headers, sendCsrf = false)
        if (res.status == 200) csrf = res.obj()["csrfToken"] as String
        return res
    }

    fun createAngel(
        fields: Map<String, String> = emptyMap(),
        file: ByteArray = Fixtures.PNG,
        type: String = "image/png",
    ): Response {
        val query = mapOf("height" to "20", "color" to "gold", "material" to "wood") + fields
        val encoded = query.entries.joinToString("&") { (k, v) -> "$k=${java.net.URLEncoder.encode(v, Charsets.UTF_8)}" }
        return request("POST", "/api/angels?$encoded", body = file, type = type)
    }

    fun addPhoto(
        id: String,
        file: ByteArray = Fixtures.PNG,
        type: String = "image/png",
    ) = request("POST", "/api/angels/$id/images", body = file, type = type)

    fun deleteAngel(id: String) = request("DELETE", "/api/angels/$id")

    fun angels(): List<Map<String, Any?>> = get("/api/angels").list()

    companion object {
        fun loggedIn(base: String): Client =
            Client(base).also {
                val res = it.login()
                check(res.status == 200) { "logowanie nie powiodło się: ${res.status} ${res.text}" }
            }
    }
}

/** Identyfikatory zdjęć figurki w kolejności obrotu. */
@Suppress("UNCHECKED_CAST")
fun Map<String, Any?>.imageIds(): List<String> = (this["images"] as List<Map<String, Any?>>).map { it["id"] as String }

fun Map<String, Any?>.id(): String = this["id"] as String
