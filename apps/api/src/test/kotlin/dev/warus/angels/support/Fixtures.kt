package dev.warus.angels.support

/** Małe, ale poprawne pliki każdego dozwolonego typu. */
object Fixtures {
    private fun hex(text: String) = text.chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    val PNG: ByteArray =
        byteArrayOf(0x89.toByte(), 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) +
            hex("0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082")
    val JPEG: ByteArray =
        byteArrayOf(
            0xff.toByte(),
            0xd8.toByte(),
            0xff.toByte(),
            0xe0.toByte(),
            0,
            0x10,
            0x4a,
            0x46,
            0x49,
            0x46,
            0,
            1,
            1,
            0,
            0,
            1,
            0,
            1,
            0,
            0,
            0xff.toByte(),
            0xd9.toByte(),
        )
    val GIF: ByteArray = "GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000;".toByteArray(Charsets.ISO_8859_1)
    val WEBP: ByteArray = "RIFF".toByteArray() + byteArrayOf(4, 0, 0, 0) + "WEBPVP8 ".toByteArray()
    val SVG: ByteArray = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>""".toByteArray()
    val EVIL_SVG: ByteArray =
        """<svg xmlns="http://www.w3.org/2000/svg"><script>document.title="pwned"</script><rect width="1" height="1"/></svg>"""
            .toByteArray()
}
