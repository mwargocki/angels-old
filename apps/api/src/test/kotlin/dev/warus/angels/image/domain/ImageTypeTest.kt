package dev.warus.angels.image.domain

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class ImageTypeTest {
    private fun sniff(text: String) = ImageType.sniff(text.toByteArray(Charsets.UTF_8))

    @Test
    fun `rozpoznaje PNG, JPEG, GIF i WebP po sygnaturze`() {
        assertThat(ImageType.sniff(byteArrayOf(0x89.toByte(), 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).isEqualTo(ImageType.PNG)
        assertThat(ImageType.sniff(byteArrayOf(0xff.toByte(), 0xd8.toByte(), 0xff.toByte(), 0xe0.toByte()))).isEqualTo(ImageType.JPEG)
        assertThat(sniff("GIF89a....")).isEqualTo(ImageType.GIF)
        assertThat(sniff("GIF87a....")).isEqualTo(ImageType.GIF)
        assertThat(sniff("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ")).isEqualTo(ImageType.WEBP)
    }

    @Test
    fun `rozpoznaje SVG także z prologiem XML, komentarzem, DOCTYPE i BOM-em`() {
        assertThat(sniff("<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>")).isEqualTo(ImageType.SVG)
        assertThat(sniff("  \n<svg>")).isEqualTo(ImageType.SVG)
        assertThat(sniff("<?xml version=\"1.0\"?>\n<!-- x -->\n<!DOCTYPE svg>\n<svg viewBox=\"0 0 1 1\">")).isEqualTo(ImageType.SVG)
        assertThat(sniff("\uFEFF<svg>")).isEqualTo(ImageType.SVG)
        assertThat(sniff("<SVG>")).isEqualTo(ImageType.SVG)
    }

    @Test
    fun `odrzuca to, co nie jest dozwolonym obrazem`() {
        assertThat(sniff("<html><svg></svg></html>")).isNull()
        assertThat(sniff("<script>alert(1)</script>")).isNull()
        assertThat(sniff("<svgx>")).isNull()
        assertThat(sniff("hello")).isNull()
        assertThat(ImageType.sniff(ByteArray(0))).isNull()
    }

    @Test
    fun `mapuje typ MIME na typ i z powrotem`() {
        ImageType.entries.forEach { assertThat(ImageType.fromMime(it.mime)).isEqualTo(it) }
        assertThat(ImageType.fromMime("image/bmp")).isNull()
        assertThat(ImageType.fromMime(null)).isNull()
    }
}
