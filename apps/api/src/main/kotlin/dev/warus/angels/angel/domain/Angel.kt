package dev.warus.angels.angel.domain

import dev.warus.angels.common.AppException

/** Najwyżej tyle zdjęć ma jedna figurka. */
const val MAX_PHOTOS = 12

private const val MAX_TEXT_LENGTH = 50
private const val MAX_SAFE_INTEGER = 9_007_199_254_740_991L
private val DIGITS = Regex("^\\d{1,15}$")

/** Zdjęcie figurki. Kolejność na liście to kolejność obrotu; pierwsze jest okładką. */
data class AngelImage(
    val id: String,
)

data class Angel(
    val id: String,
    val fields: AngelFields,
    val images: List<AngelImage>,
)

/**
 * Właściwości figurki, już zwalidowane (reguły z sekcji 5 PRD).
 *
 * Kolor, materiał i rodzaj to jeden tekst; kilka wartości zapisuje się po przecinku („red, gold”).
 */
data class AngelFields(
    val height: Long,
    val color: String,
    val material: String,
    val kind: String,
) {
    companion object {
        /**
         * Buduje właściwości z surowych wartości (parametry zapytania albo JSON).
         * Wysokość może być liczbą albo tekstem z cyframi; reszta musi być tekstem.
         */
        fun parse(
            height: Any?,
            color: Any?,
            material: Any?,
            kind: Any?,
        ): AngelFields =
            AngelFields(
                height = parseHeight(height),
                color = parseText(color, "invalid_color"),
                material = parseText(material, "invalid_material"),
                kind = parseKind(kind),
            )

        private fun parseHeight(value: Any?): Long {
            val number: Long? =
                when (value) {
                    is String -> value.trim().takeIf { DIGITS.matches(it) }?.toLong()
                    is Int -> value.toLong()
                    is Long -> value
                    is Double -> value.takeIf { it % 1.0 == 0.0 && kotlin.math.abs(it) <= MAX_SAFE_INTEGER }?.toLong()
                    is Float -> value.toDouble().takeIf { it % 1.0 == 0.0 }?.toLong()
                    is java.math.BigInteger -> value.takeIf { it.bitLength() < 63 }?.toLong()
                    else -> null
                }
            if (number == null || number <= 0 || number > MAX_SAFE_INTEGER) throw AppException.InvalidInput("invalid_height")
            return number
        }

        private fun parseText(
            value: Any?,
            code: String,
        ): String {
            if (value !is String) throw AppException.InvalidInput(code)
            val text = value.trim()
            if (text.isEmpty() || text.characters() > MAX_TEXT_LENGTH) throw AppException.InvalidInput(code)
            return text
        }

        // Rodzaj jest opcjonalny: brak oznacza pusty tekst.
        private fun parseKind(value: Any?): String {
            if (value == null) return ""
            if (value !is String) throw AppException.InvalidInput("invalid_kind")
            val text = value.trim()
            if (text.characters() > MAX_TEXT_LENGTH) throw AppException.InvalidInput("invalid_kind")
            return text
        }

        // Limity z PRD liczą znaki, nie jednostki UTF-16 (emoji to jeden znak).
        private fun String.characters(): Int = codePointCount(0, length)
    }
}
