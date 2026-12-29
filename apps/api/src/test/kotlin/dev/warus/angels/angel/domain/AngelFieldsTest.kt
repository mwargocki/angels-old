package dev.warus.angels.angel.domain

import dev.warus.angels.common.AppException
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class AngelFieldsTest {
    private fun parse(
        height: Any? = 20,
        color: Any? = "gold",
        material: Any? = "wood",
        kind: Any? = null,
    ) = AngelFields.parse(height, color, material, kind)

    private fun assertRejected(
        code: String,
        action: () -> Unit,
    ) {
        assertThatThrownBy(action).isInstanceOf(AppException.InvalidInput::class.java).hasMessage(code)
    }

    @Test
    fun `wysokość to liczba całkowita większa od zera, jako liczba lub tekst z cyframi`() {
        assertThat(parse(height = 180).height).isEqualTo(180)
        assertThat(parse(height = "  99999 ").height).isEqualTo(99999)
        assertThat(parse(height = 12.0).height).isEqualTo(12)
        for (bad in listOf("0", "-3", "tall", "", "20.5", "1e3", " ", "0x10", 0, -1, 1.5, null, true, "1".repeat(16))) {
            assertRejected("invalid_height") { parse(height = bad) }
        }
    }

    @Test
    fun `kolor i materiał to niepusty tekst do 50 znaków, liczonych jako znaki, nie bajty`() {
        assertThat(parse(color = "  gold  ", material = " wood ").let { it.color to it.material }).isEqualTo("gold" to "wood")
        assertThat(parse(color = "ż".repeat(50), material = "😇".repeat(50)).material).hasSize(100)
        for (bad in listOf("", "   ", "a".repeat(51), null, 5)) {
            assertRejected("invalid_color") { parse(color = bad) }
            assertRejected("invalid_material") { parse(material = bad) }
        }
    }

    @Test
    fun `rodzaj jest opcjonalny, do 50 znaków, a brak oznacza pusty tekst`() {
        assertThat(parse(kind = null).kind).isEmpty()
        assertThat(parse(kind = "  Hanging, Magnet ").kind).isEqualTo("Hanging, Magnet")
        assertThat(parse(kind = "ż".repeat(50)).kind).hasSize(50)
        assertRejected("invalid_kind") { parse(kind = "k".repeat(51)) }
        assertRejected("invalid_kind") { parse(kind = listOf("Hanging")) }
    }

    @Test
    fun `kilka kolorów po przecinku to nadal jeden tekst`() {
        assertThat(parse(color = "red, gold, rgb(1, 2, 3)").color).isEqualTo("red, gold, rgb(1, 2, 3)")
        assertRejected("invalid_color") { parse(color = "red, ".repeat(11)) }
    }
}
