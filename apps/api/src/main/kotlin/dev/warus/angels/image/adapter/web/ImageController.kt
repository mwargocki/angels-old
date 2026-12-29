package dev.warus.angels.image.adapter.web

import dev.warus.angels.angel.application.AngelService
import dev.warus.angels.common.AppException
import dev.warus.angels.common.requireUuid
import dev.warus.angels.image.application.ImageStorage
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RestController
import java.nio.file.Files
import java.nio.file.NoSuchFileException

/**
 * Wysyła zdjęcie jako nieaktywny, niezmienny plik. Polityka `sandbox` nie pozwala SVG otwartemu
 * bezpośrednio uruchomić skryptu, a `nosniff` blokuje pomyłki co do typu.
 * Odpowiedź jest pisana wprost do `HttpServletResponse`, żeby `Cache-Control` zastąpił domyślne `no-store` API.
 */
@RestController
class ImageController(
    private val service: AngelService,
    private val storage: ImageStorage,
) {
    @GetMapping("/api/angels/{id}/images/{imageId}")
    fun image(
        @PathVariable id: String,
        @PathVariable imageId: String,
        request: HttpServletRequest,
        response: HttpServletResponse,
    ) {
        requireUuid(id)
        requireUuid(imageId)
        // Para (figurka, zdjęcie) musi się zgadzać: cudze zdjęcie to „nie znaleziono”.
        val image = service.findImage(id, imageId) ?: throw AppException.NotFound()
        val etag = "\"$imageId\""
        // Brak pliku na dysku sprawdzamy przed ustawieniem nagłówków, żeby błąd 404 nie dostał nagłówków zdjęcia.
        val path = storage.resolve(image.file)
        val size =
            try {
                Files.size(path)
            } catch (_: NoSuchFileException) {
                throw AppException.NotFound()
            }

        response.setHeader("Content-Type", image.type.mime)
        response.setHeader("Cache-Control", "public, max-age=31536000, immutable")
        response.setHeader("ETag", etag)
        response.setHeader("X-Content-Type-Options", "nosniff")
        response.setHeader("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'")
        response.setHeader("Cross-Origin-Resource-Policy", "same-origin")

        if (matches(request.getHeader("If-None-Match"), etag)) {
            response.status = HttpServletResponse.SC_NOT_MODIFIED
            return
        }
        response.status = HttpServletResponse.SC_OK
        response.setContentLengthLong(size)
        if (request.method != "HEAD") Files.copy(path, response.outputStream)
    }

    private fun matches(
        header: String?,
        etag: String,
    ): Boolean = header != null && header.split(',').map { it.trim().removePrefix("W/") }.any { it == etag || it == "*" }
}
