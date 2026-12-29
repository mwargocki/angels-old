package dev.warus.angels.image.domain

import java.nio.charset.StandardCharsets

/** Dozwolone typy zdjęć. Typ jest rozpoznawany po zawartości pliku, nigdy po nazwie. */
enum class ImageType(
    val mime: String,
    val extension: String,
) {
    PNG("image/png", "png"),
    JPEG("image/jpeg", "jpg"),
    GIF("image/gif", "gif"),
    WEBP("image/webp", "webp"),
    SVG("image/svg+xml", "svg"),
    ;

    companion object {
        /** Ile początkowych bajtów wystarcza do rozpoznania typu. */
        const val SNIFF_BYTES = 4096

        private const val BOM = "\uFEFF"
        private val PNG_SIGNATURE = byteArrayOf(0x89.toByte(), 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
        private val GIF_HEADER = Regex("^GIF8[79]a$")
        private val SVG_START =
            Regex(
                "^\\s*(?:<\\?xml.*?\\?>\\s*)?(?:<!--.*?-->\\s*)*(?:<!DOCTYPE.*?>\\s*)?(?:<!--.*?-->\\s*)*<svg[\\s>]",
                setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL),
            )

        fun fromMime(mime: String?): ImageType? = entries.firstOrNull { it.mime == mime }

        fun fromFile(extension: String): ImageType? = entries.firstOrNull { it.extension == extension }

        /** Rozpoznaje typ z początku pliku; `null`, gdy to nie jest żaden z dozwolonych typów. */
        fun sniff(head: ByteArray): ImageType? {
            if (head.size >= 8 && head.copyOfRange(0, 8).contentEquals(PNG_SIGNATURE)) return PNG
            if (head.size >= 3 && head[0] == 0xff.toByte() && head[1] == 0xd8.toByte() && head[2] == 0xff.toByte()) return JPEG
            if (head.size >= 6 && GIF_HEADER.matches(String(head, 0, 6, StandardCharsets.ISO_8859_1))) return GIF
            if (head.size >= 12 &&
                String(head, 0, 4, StandardCharsets.ISO_8859_1) == "RIFF" &&
                String(head, 8, 4, StandardCharsets.ISO_8859_1) == "WEBP"
            ) {
                return WEBP
            }
            var text = String(head, 0, minOf(head.size, SNIFF_BYTES), StandardCharsets.UTF_8)
            if (text.startsWith(BOM)) text = text.substring(1)
            return if (SVG_START.containsMatchIn(text)) SVG else null
        }
    }
}
