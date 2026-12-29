package dev.warus.angels.support

import jakarta.servlet.http.HttpServletRequest
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

/**
 * Hak tylko dla testów (jest w katalogu testów, więc nie trafia do jara): Tomcat liczy czas sesji w pełnych
 * minutach, a testy wygasania muszą działać w sekundach.
 */
@RestController
class TestHooks {
    @GetMapping("/__test/session-timeout")
    fun shortenSession(
        @RequestParam seconds: Int,
        request: HttpServletRequest,
    ) {
        request.getSession(false)?.maxInactiveInterval = seconds
    }
}
