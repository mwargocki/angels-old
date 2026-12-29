package dev.warus.angels.auth.adapter.security

import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.web.filter.OncePerRequestFilter

/**
 * Nagłówki zależne od rodzaju odpowiedzi (reszta nagłówków bezpieczeństwa pochodzi ze Spring Security):
 * - API: `Cache-Control: no-store` (zdjęcia nadpisują to własnym, długim cache),
 * - strona (HTML): ścisła `Content-Security-Policy`.
 *
 * Działa wewnątrz łańcucha Security, więc obejmuje też odpowiedzi 401/403 tworzone przez filtry.
 */
class ResponseHeadersFilter : OncePerRequestFilter() {
    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        chain: FilterChain,
    ) {
        val path = request.requestURI
        when {
            path.startsWith("/api/") -> response.setHeader("Cache-Control", "no-store")
            isPage(path) -> response.setHeader("Content-Security-Policy", PAGE_CSP)
        }
        chain.doFilter(request, response)
    }

    private fun isPage(path: String) = path == "/" || path == "/angels" || path == "/angels/" || path.endsWith(".html")

    private companion object {
        val PAGE_CSP =
            listOf(
                "default-src 'self'",
                "script-src 'self'",
                "style-src 'self'",
                "img-src 'self' data:",
                "connect-src 'self'",
                "object-src 'none'",
                "base-uri 'none'",
                "form-action 'self'",
                "frame-ancestors 'none'",
            ).joinToString("; ")
    }
}
