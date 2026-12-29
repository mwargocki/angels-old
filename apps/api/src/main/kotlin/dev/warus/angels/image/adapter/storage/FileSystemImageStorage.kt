package dev.warus.angels.image.adapter.storage

import dev.warus.angels.config.AngelsProperties
import dev.warus.angels.image.application.ImageStorage
import dev.warus.angels.image.application.ReceivedUpload
import dev.warus.angels.image.application.StoredImage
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
class FileSystemImageStorage(
    properties: AngelsProperties,
) : ImageStorage {
    private val imagesDir: Path = properties.dataPath.resolve("images")
    private val tmpDir: Path = properties.dataPath.resolve("tmp")

    init {
        Files.createDirectories(imagesDir)
        if (Files.exists(tmpDir)) {
            Files.walk(tmpDir).use { paths -> paths.sorted(Comparator.reverseOrder()).forEach { Files.deleteIfExists(it) } }
        }
        Files.createDirectories(tmpDir)
    }

    override fun newTempFile(): Path = tmpDir.resolve(UUID.randomUUID().toString())

    override fun moveIntoPlace(upload: ReceivedUpload): StoredImage {
        val id = UUID.randomUUID().toString()
        val file = "$id.${upload.type.extension}"
        restrictPermissions(upload.tmpPath)
        Files.move(upload.tmpPath, imagesDir.resolve(file), StandardCopyOption.ATOMIC_MOVE)
        return StoredImage(id, file, upload.type)
    }

    override fun delete(file: String) {
        Files.deleteIfExists(imagesDir.resolve(file))
    }

    override fun resolve(file: String): Path = imagesDir.resolve(file)

    private fun restrictPermissions(path: Path) {
        try {
            Files.setPosixFilePermissions(path, PosixFilePermissions.fromString("rw-------"))
        } catch (_: UnsupportedOperationException) {
            // System plików bez uprawnień POSIX (np. Windows): nic do zrobienia.
        }
    }
}
