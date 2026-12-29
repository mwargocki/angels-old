package dev.warus.angels.common

import jakarta.servlet.http.HttpServletResponse

/** Odpowiedź błędu `{ "error": "<kod>" }` pisana ręcznie tam, gdzie nie ma kontrolera (filtry Spring Security). */
object JsonErrors {
    fun write(
        response: HttpServletResponse,
        status: Int,
        code: String,
    ) {
        response.status = status
        response.contentType = "application/json;charset=UTF-8"
        response.writer.write("""{"error":"$code"}""")
    }
}
