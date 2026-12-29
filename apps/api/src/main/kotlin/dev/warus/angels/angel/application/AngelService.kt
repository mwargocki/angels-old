package dev.warus.angels.angel.application

import dev.warus.angels.angel.domain.Angel
import dev.warus.angels.angel.domain.AngelFields
import dev.warus.angels.angel.domain.MAX_PHOTOS
import dev.warus.angels.common.AppException
import dev.warus.angels.image.application.ImageStorage
import dev.warus.angels.image.application.ReceivedUpload
import dev.warus.angels.image.application.StoredImage
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionOperations
import java.util.UUID

/**
 * Przypadki użycia galerii. Tu żyją reguły: limit 12 zdjęć i zakaz usunięcia ostatniego.
 *
 * Plik zdjęcia i wiersz w bazie to dwa osobne zasoby, więc kolejność jest zawsze taka sama:
 * najpierw plik trafia na miejsce, potem transakcja zapisuje wiersz, a przy błędzie plik jest usuwany.
 * Przy kasowaniu najpierw zatwierdzana jest baza, dopiero potem usuwane są pliki.
 */
@Service
class AngelService(
    private val repository: AngelRepository,
    private val storage: ImageStorage,
    private val transactions: TransactionOperations,
) {
    fun list(): List<Angel> = repository.findAll()

    fun get(id: String): Angel = repository.find(id) ?: throw AppException.NotFound()

    fun create(
        fields: AngelFields,
        upload: ReceivedUpload,
    ): Angel {
        val id = UUID.randomUUID().toString()
        val stored = storage.moveIntoPlace(upload)
        removeFileOnFailure(stored) {
            transactions.executeWithoutResult { repository.insert(id, fields, stored) }
        }
        return get(id)
    }

    fun update(
        id: String,
        fields: AngelFields,
    ): Angel {
        if (!repository.update(id, fields)) throw AppException.NotFound()
        return get(id)
    }

    fun delete(id: String) {
        val files = transactions.execute { repository.delete(id) } ?: throw AppException.NotFound()
        files.forEach(storage::delete)
    }

    /** Tania wstępna kontrola przed odbiorem pliku, żeby nie czytać zdjęcia, które i tak zostanie odrzucone. */
    fun requireRoomForImage(angelId: String) {
        if (!repository.exists(angelId)) throw AppException.NotFound()
        if (repository.imageCount(angelId) >= MAX_PHOTOS) throw AppException.Conflict("photo_limit")
    }

    fun addImage(
        angelId: String,
        upload: ReceivedUpload,
    ): Angel {
        val stored = storage.moveIntoPlace(upload)
        removeFileOnFailure(stored) {
            // Kontrola w transakcji jest ostateczna: dwa równoległe żądania nie przekroczą limitu.
            transactions.executeWithoutResult {
                if (!repository.exists(angelId)) throw AppException.NotFound()
                if (repository.imageCount(angelId) >= MAX_PHOTOS) throw AppException.Conflict("photo_limit")
                repository.insertImage(angelId, stored)
            }
        }
        return get(angelId)
    }

    fun removeImage(
        angelId: String,
        imageId: String,
    ): Angel {
        val file =
            transactions.execute {
                val image = repository.findImage(angelId, imageId) ?: throw AppException.NotFound()
                if (repository.imageCount(angelId) <= 1) throw AppException.Conflict("last_photo")
                repository.deleteImage(angelId, imageId)
                image.file
            }
        storage.delete(file)
        return get(angelId)
    }

    /** Zdjęcie do wysłania; `null`, gdy para (figurka, zdjęcie) się nie zgadza. */
    fun findImage(
        angelId: String,
        imageId: String,
    ): StoredImage? = repository.findImage(angelId, imageId)

    private fun removeFileOnFailure(
        stored: StoredImage,
        action: () -> Unit,
    ) {
        try {
            action()
        } catch (e: Throwable) {
            storage.delete(stored.file)
            throw e
        }
    }
}
