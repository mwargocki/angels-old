package dev.warus.angels.auth.adapter.web

import dev.warus.angels.config.AngelsProperties
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.HttpHeaders
import org.springframework.http.ResponseCookie
import org.springframework.stereotype.Component

/**
 * Ciasteczko sesji `sid`: `HttpOnly`, `SameSite=Lax`, a `Secure` gdy `COOKIE_SECURE=true` albo gdy zaufane proxy
 * (`TRUST_PROXY=true`) zgłasza HTTPS w `X-Forwarded-Proto`.
 *
 * Tomcat ustawia `Secure` na podstawie własnego żądania i nie widzi nagłówków proxy, więc przy logowaniu
 * zastępujemy jego nagłówek `Set-Cookie` własnym (to jedyne ciasteczko ustawiane w tej odpowiedzi).
 */
@Component
class SessionCookies(
    private val properties: AngelsProperties,
) {
    fun issue(
        response: HttpServletResponse,
        request: HttpServletRequest,
        sessionId: String,
    ) {
        response.setHeader(HttpHeaders.SET_COOKIE, base(sessionId, request).build().toString())
    }

    fun expire(
        response: HttpServletResponse,
        request: HttpServletRequest,
    ) {
        response.addHeader(HttpHeaders.SET_COOKIE, base("", request).maxAge(0).build().toString())
    }

    private fun base(
        value: String,
        request: HttpServletRequest,
    ) = ResponseCookie
        .from(NAME, value)
        .path("/")
        .httpOnly(true)
        .sameSite("Lax")
        .secure(isSecure(request))

    private fun isSecure(request: HttpServletRequest): Boolean =
        properties.cookieSecure || (properties.trustProxy && request.getHeader("X-Forwarded-Proto").equals("https", ignoreCase = true))

    companion object {
        const val NAME = "sid"
    }
}
