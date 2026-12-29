package dev.warus.angels.exception

/**
 * Błędy, które aplikacja zamienia na odpowiedź `{ "error": "<kod>" }`.
 *
 * Warstwa domeny i aplikacji rzuca te wyjątki, nie znając HTTP. Na statusy tłumaczy je dopiero
 * adapter webowy (`ApiExceptionHandler`), podobnie jak `@ControllerAdvice` w typowej aplikacji Spring.
 */
sealed class AppException(
    val code: String,
) : RuntimeException(code) {
    /** 400: dane wejściowe nie spełniają reguł (np. `invalid_height`, `empty_file`). */
    class InvalidInput(
        code: String,
    ) : AppException(code)

    /** 401: brak sesji albo złe dane logowania. */
    class Unauthorized(
        code: String,
    ) : AppException(code)

    /** 404: nie ma takiego zasobu (także dla cudzego zdjęcia i złego identyfikatora). */
    class NotFound : AppException("not_found")

    /** 409: reguła biznesowa (`photo_limit`, `last_photo`). */
    class Conflict(
        code: String,
    ) : AppException(code)

    /** 413: za duże ciało żądania. */
    class TooLarge : AppException("too_large")

    /** 415: nieobsługiwany typ treści (`unsupported_type`, `unsupported_media_type`). */
    class UnsupportedMedia(
        code: String,
    ) : AppException(code)

    /** 429: za dużo prób logowania. */
    class RateLimited(
        val retryAfterSeconds: Int,
    ) : AppException("rate_limited")
}
