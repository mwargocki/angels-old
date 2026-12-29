package dev.warus.angels.image.application

import dev.warus.angels.image.domain.ImageType
import java.nio.file.Path

/** Odebrany i sprawdzony plik czekający w katalogu roboczym, jeszcze niezapisany w galerii. */
data class ReceivedUpload(
    val type: ImageType,
    val size: Long,
    val tmpPath: Path,
)

/** Zdjęcie zapisane w katalogu `images/` pod losowym identyfikatorem. */
data class StoredImage(
    val id: String,
    val file: String,
    val type: ImageType,
)

/** Port: gdzie fizycznie leżą pliki zdjęć. */
interface ImageStorage {
    /** Nowa, jeszcze nieistniejąca ścieżka w katalogu roboczym `tmp/`. */
    fun newTempFile(): Path

    /** Przenosi plik z `tmp/` do `images/` pod nowym losowym identyfikatorem. */
    fun moveIntoPlace(upload: ReceivedUpload): StoredImage

    fun delete(file: String)

    /** Pełna ścieżka pliku zdjęcia. */
    fun resolve(file: String): Path
}
