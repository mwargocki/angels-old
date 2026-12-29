package dev.warus.angels.controller

import dev.warus.angels.dto.AngelResponse
import dev.warus.angels.dto.toResponse
import dev.warus.angels.model.AngelFields
import dev.warus.angels.service.AngelService
import dev.warus.angels.service.UploadReceiver
import dev.warus.angels.util.requireUuid
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

/**
 * Figurki i ich zdjęcia. Zdjęcie jest wysyłane jako surowe ciało żądania z typem obrazu w `Content-Type`
 * (bez multipart): jedno żądanie na plik, strumieniowo do dysku.
 */
@RestController
@RequestMapping("/api/angels")
class AngelController(
    private val service: AngelService,
    private val uploads: UploadReceiver,
) {
    @GetMapping
    fun list(): List<AngelResponse> = service.list().map { it.toResponse() }

    @PostMapping
    fun create(
        @RequestParam(required = false) height: String?,
        @RequestParam(required = false) color: String?,
        @RequestParam(required = false) material: String?,
        @RequestParam(required = false) kind: String?,
        request: HttpServletRequest,
    ): ResponseEntity<AngelResponse> {
        // Najpierw reguły danych, dopiero potem odbiór pliku: zły parametr nie kosztuje wysyłania zdjęcia.
        val fields = AngelFields.parse(height, color, material, kind)
        val upload = uploads.receive(request.inputStream, request.contentType, request.contentLengthLong)
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(fields, upload).toResponse())
    }

    @PutMapping("/{id}")
    fun update(
        @PathVariable id: String,
        @RequestBody body: Map<String, Any?>,
    ): AngelResponse {
        requireUuid(id)
        val fields = AngelFields.parse(body["height"], body["color"], body["material"], body["kind"])
        return service.update(id, fields).toResponse()
    }

    @DeleteMapping("/{id}")
    fun delete(
        @PathVariable id: String,
    ): ResponseEntity<Void> {
        service.delete(requireUuid(id))
        return ResponseEntity.noContent().build()
    }

    @PostMapping("/{id}/images")
    fun addImage(
        @PathVariable id: String,
        request: HttpServletRequest,
    ): ResponseEntity<AngelResponse> {
        requireUuid(id)
        service.requireRoomForImage(id)
        val upload = uploads.receive(request.inputStream, request.contentType, request.contentLengthLong)
        return ResponseEntity.status(HttpStatus.CREATED).body(service.addImage(id, upload).toResponse())
    }

    @DeleteMapping("/{id}/images/{imageId}")
    fun removeImage(
        @PathVariable id: String,
        @PathVariable imageId: String,
    ): AngelResponse = service.removeImage(requireUuid(id), requireUuid(imageId)).toResponse()
}
