package dev.warus.angels.exception

import jakarta.servlet.http.HttpServletRequest
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.web.HttpMediaTypeNotSupportedException
import org.springframework.web.HttpRequestMethodNotSupportedException
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.servlet.HandlerMapping
import org.springframework.web.servlet.resource.NoResourceFoundException
import org.springframework.web.servlet.resource.ResourceHttpRequestHandler

/**
 * Zamienia wyjątki na odpowiedzi `{ "error": "<kod>" }` (odpowiednik `@ControllerAdvice`).
 * Komunikaty dla użytkownika są ogólne: szczegóły techniczne trafiają tylko do logu.
 */
@RestControllerAdvice
class ApiExceptionHandler {
    private val log = LoggerFactory.getLogger(ApiExceptionHandler::class.java)

    @ExceptionHandler(AppException::class)
    fun app(e: AppException): ResponseEntity<Map<String, String>> {
        val status =
            when (e) {
                is AppException.InvalidInput -> HttpStatus.BAD_REQUEST
                is AppException.Unauthorized -> HttpStatus.UNAUTHORIZED
                is AppException.NotFound -> HttpStatus.NOT_FOUND
                is AppException.Conflict -> HttpStatus.CONFLICT
                is AppException.TooLarge -> HttpStatus.CONTENT_TOO_LARGE
                is AppException.UnsupportedMedia -> HttpStatus.UNSUPPORTED_MEDIA_TYPE
                is AppException.RateLimited -> HttpStatus.TOO_MANY_REQUESTS
            }
        val response = ResponseEntity.status(status)
        if (e is AppException.RateLimited) response.header("Retry-After", e.retryAfterSeconds.toString())
        return response.body(mapOf("error" to e.code))
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException::class)
    fun mediaType(): ResponseEntity<Map<String, String>> = error(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "unsupported_media_type")

    @ExceptionHandler(HttpMessageNotReadableException::class)
    fun unreadable(e: HttpMessageNotReadableException): ResponseEntity<Map<String, String>> {
        // Ograniczenie rozmiaru JSON-a rzuca AppException z głębi czytania ciała.
        generateSequence<Throwable>(e) { it.cause }.filterIsInstance<AppException>().firstOrNull()?.let { return app(it) }
        return error(HttpStatus.BAD_REQUEST, "bad_json")
    }

    @ExceptionHandler(NoResourceFoundException::class)
    fun noResource(): ResponseEntity<Map<String, String>> = error(HttpStatus.NOT_FOUND, "not_found")

    @ExceptionHandler(HttpRequestMethodNotSupportedException::class)
    fun methodNotSupported(request: HttpServletRequest): ResponseEntity<Map<String, String>> {
        // Metoda inna niż GET/HEAD na ścieżce, której nie obsługuje żaden kontroler, trafia do obsługi
        // plików statycznych. Dla `/api/**` oznacza to „nie ma takiej trasy” (404), a nie zła metoda (405).
        val handler = request.getAttribute(HandlerMapping.BEST_MATCHING_HANDLER_ATTRIBUTE)
        if (handler is ResourceHttpRequestHandler && request.requestURI.startsWith("/api/")) return error(HttpStatus.NOT_FOUND, "not_found")
        return error(HttpStatus.METHOD_NOT_ALLOWED, "method_not_allowed")
    }

    @ExceptionHandler(Exception::class)
    fun unexpected(e: Exception): ResponseEntity<Map<String, String>> {
        log.error("Nieobsłużony błąd", e)
        return error(HttpStatus.INTERNAL_SERVER_ERROR, "internal_error")
    }

    private fun error(
        status: HttpStatus,
        code: String,
    ) = ResponseEntity.status(status).body(mapOf("error" to code))
}
