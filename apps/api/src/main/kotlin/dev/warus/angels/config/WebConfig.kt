package dev.warus.angels.config

import dev.warus.angels.common.AppException
import jakarta.servlet.http.HttpServletRequest
import org.springframework.boot.web.servlet.FilterRegistrationBean
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.core.io.ClassPathResource
import org.springframework.core.io.Resource
import org.springframework.http.CacheControl
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.stereotype.Controller
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.filter.ShallowEtagHeaderFilter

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

@Configuration(proxyBeanMethods = false)
class WebConfig {
    /**
     * Walidacja cache plików strony przez ETag liczony z zawartości. Odpowiedzi API (w tym zdjęcia,
     * które mają własny ETag) są pomijane. `Last-Modified` jest wyłączony w `application.yml`: w jarze
     * znaczniki czasu plików nie opisują zmiany zawartości.
     */
    @Bean
    fun pageEtagFilter(): FilterRegistrationBean<ShallowEtagHeaderFilter> {
        val filter: ShallowEtagHeaderFilter =
            object : ShallowEtagHeaderFilter() {
                override fun shouldNotFilter(request: HttpServletRequest) = request.requestURI.startsWith("/api/")
            }
        return FilterRegistrationBean(filter).apply { setName("pageEtagFilter") }
    }
}
