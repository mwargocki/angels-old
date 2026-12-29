package dev.warus.angels.controller

import dev.warus.angels.exception.AppException
import org.springframework.core.io.ClassPathResource
import org.springframework.core.io.Resource
import org.springframework.http.CacheControl
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.stereotype.Controller
import org.springframework.web.bind.annotation.GetMapping

/**
 * Strona (SPA): galeria jest pod `/` oraz `/angels`. Pozostałe pliki frontendu obsługują zasoby statyczne.
 * `index.html` jest zwracany wprost, a nie przez `forward:`: kontener zamyka odpowiedź po przekierowaniu
 * wewnętrznym, zanim filtr ETag zdąży skopiować do niej ciało.
 */
@Controller
class PageController {
    private val index = ClassPathResource("static/index.html")

    @GetMapping("/", "/angels", "/angels/")
    fun index(): ResponseEntity<Resource> {
        // Bez zbudowanego frontendu (np. -PskipWeb) działa tylko API.
        if (!index.exists()) throw AppException.NotFound()
        return ResponseEntity
            .ok()
            .contentType(MediaType("text", "html", Charsets.UTF_8))
            .cacheControl(CacheControl.noCache())
            .body(index)
    }
}
