package dev.warus.angels.storage

import dev.warus.angels.config.AngelsProperties
import dev.warus.angels.model.ReceivedUpload
import dev.warus.angels.model.StoredImage
import org.springframework.stereotype.Component
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.nio.file.attribute.PosixFilePermissions
import java.util.UUID

/**
 * Zdjęcia na dysku: `DATA_DIR/images/<uuid>.<rozszerzenie>`. Pliki są nazwane losowo i nigdy
 * nadpisywane; nazwy od klienta nie są używane. Katalog `tmp/` jest czyszczony przy starcie.
 */
@Component
class ImageStorage(
    properties: AngelsProperties,
) {
    private val imagesDir: Path = properties.dataPath.resolve("images")
    private val tmpDir: Path = properties.dataPath.resolve("tmp")

    init {
        Files.createDirectories(imagesDir)
        if (Files.exists(tmpDir)) {
            Files.walk(tmpDir).use { paths -> paths.sorted(Comparator.reverseOrder()).forEach { Files.deleteIfExists(it) } }
        }
        Files.createDirectories(tmpDir)
    }

    /** Nowa, jeszcze nieistniejąca ścieżka w katalogu roboczym `tmp/`. */
    fun newTempFile(): Path = tmpDir.resolve(UUID.randomUUID().toString())

    /** Przenosi plik z `tmp/` do `images/` pod nowym losowym identyfikatorem. */
    fun moveIntoPlace(upload: ReceivedUpload): StoredImage {
        val id = UUID.randomUUID().toString()
        val file = "$id.${upload.type.extension}"
        restrictPermissions(upload.tmpPath)
        Files.move(upload.tmpPath, imagesDir.resolve(file), StandardCopyOption.ATOMIC_MOVE)
        return StoredImage(id, file, upload.type)
    }

    fun delete(file: String) {
        Files.deleteIfExists(imagesDir.resolve(file))
    }

    /** Pełna ścieżka pliku zdjęcia. */
    fun resolve(file: String): Path = imagesDir.resolve(file)

    private fun restrictPermissions(path: Path) {
        try {
            Files.setPosixFilePermissions(path, PosixFilePermissions.fromString("rw-------"))
        } catch (_: UnsupportedOperationException) {
            // System plików bez uprawnień POSIX (np. Windows): nic do zrobienia.
        }
    }
}
