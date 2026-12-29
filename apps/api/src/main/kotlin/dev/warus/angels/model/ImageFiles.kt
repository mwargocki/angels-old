package dev.warus.angels.model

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
