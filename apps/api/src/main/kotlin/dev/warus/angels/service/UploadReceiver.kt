package dev.warus.angels.service

import dev.warus.angels.config.AngelsProperties
import dev.warus.angels.exception.AppException
import dev.warus.angels.model.ImageType
import dev.warus.angels.model.ReceivedUpload
import dev.warus.angels.storage.ImageStorage
import org.springframework.stereotype.Service
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption

/**
 * Odbiera zdjęcie jako strumień do pliku tymczasowego, pilnując rozmiaru i typu w trakcie czytania.
 * Całe zdjęcie nigdy nie trafia do pamięci. Plik tymczasowy jest usuwany przy każdym błędzie.
 */
@Service
class UploadReceiver(
    private val storage: ImageStorage,
    private val properties: AngelsProperties,
) {
    /**
     * @param declaredContentType nagłówek `Content-Type` żądania (musi zgadzać się z zawartością)
     * @param contentLength długość z nagłówka albo -1, gdy nieznana
     */
    fun receive(
        body: InputStream,
        declaredContentType: String?,
        contentLength: Long,
    ): ReceivedUpload {
        val maxBytes = properties.maxPhotoBytes
        val declared =
            ImageType.fromMime(declaredContentType?.substringBefore(';')?.trim()?.lowercase())
                ?: throw AppException.UnsupportedMedia("unsupported_type")
        if (contentLength > maxBytes) throw AppException.TooLarge()

        val tmp = storage.newTempFile()
        try {
            val (type, total) = openForWrite(tmp).use { out -> copyChecked(body, out, declared, maxBytes) }
            return ReceivedUpload(type, total, tmp)
        } catch (e: Throwable) {
            Files.deleteIfExists(tmp)
            throw e
        }
    }

    private fun openForWrite(path: Path): OutputStream =
        Files.newOutputStream(path, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)

    private fun copyChecked(
        body: InputStream,
        out: OutputStream,
        declared: ImageType,
        maxBytes: Long,
    ): Pair<ImageType, Long> {
        val buffer = ByteArray(BUFFER_SIZE)
        val head = ByteArrayOutputStream()
        var total = 0L
        var type: ImageType? = null

        fun decide() {
            val sniffed = ImageType.sniff(head.toByteArray())
            if (sniffed != declared) throw AppException.UnsupportedMedia("unsupported_type")
            type = sniffed
            head.writeTo(out)
        }

        while (true) {
            // Przerwane połączenie klienta to błąd żądania, a nie awaria serwera.
            val read =
                try {
                    body.read(buffer)
                } catch (_: IOException) {
                    throw AppException.InvalidInput("aborted")
                }
            if (read < 0) break
            total += read
            if (total > maxBytes) throw AppException.TooLarge()
            if (type == null) {
                head.write(buffer, 0, read)
                if (head.size() >= ImageType.SNIFF_BYTES) decide()
            } else {
                out.write(buffer, 0, read)
            }
        }
        if (total == 0L) throw AppException.InvalidInput("empty_file")
        if (type == null) decide()
        return type!! to total
    }

    private companion object {
        const val BUFFER_SIZE = 64 * 1024
    }
}
