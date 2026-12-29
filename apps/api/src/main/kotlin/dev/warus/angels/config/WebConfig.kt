package dev.warus.angels.config

import dev.warus.angels.exception.AppException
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
