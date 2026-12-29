package dev.warus.angels.auth.domain

import org.bouncycastle.crypto.generators.SCrypt
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Hasła jako hash adaptacyjnego algorytmu. Formaty (zgodne z poprzednią wersją aplikacji):
 *
 * - `scrypt$N$r$p$<sól base64>$<klucz base64>` (domyślny, N=2^15, r=8, p=3),
 * - `pbkdf2-sha256$<iteracje>$<sól base64>$<klucz base64>` (tylko weryfikacja, starszy format).
 *
 * Uszkodzony lub nieznany wpis nigdy nie przechodzi weryfikacji.
 */
object PasswordHash {
    const val MAX_PASSWORD_LENGTH = 1024

    private const val SCRYPT_N = 1 shl 15
    private const val SCRYPT_R = 8
    private const val SCRYPT_P = 3
    private const val KEY_LENGTH = 32
    private const val SALT_LENGTH = 16
    private const val MIN_KEY_BYTES = 16
    private const val MIN_SALT_BYTES = 16
    private const val SCRYPT_MAX_MEMORY = 256L * 1024 * 1024
    private const val PBKDF2_MAX_ITERATIONS = 10_000_000

    private val random = SecureRandom()

    fun hash(password: String): String {
        val salt = ByteArray(SALT_LENGTH).also(random::nextBytes)
        val key = SCrypt.generate(password.toByteArray(Charsets.UTF_8), salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, KEY_LENGTH)
        val b64 = Base64.getEncoder()
        return listOf("scrypt", SCRYPT_N, SCRYPT_R, SCRYPT_P, b64.encodeToString(salt), b64.encodeToString(key)).joinToString("$")
    }

    /** Zwraca `false` także dla uszkodzonego wpisu `stored`; nigdy nie rzuca wyjątku. */
    fun verify(
        password: String,
        stored: String,
    ): Boolean =
        try {
            if (password.length > MAX_PASSWORD_LENGTH) {
                false
            } else {
                derive(password, stored)?.let { (actual, expected) -> MessageDigest.isEqual(actual, expected) } ?: false
            }
        } catch (_: RuntimeException) {
            false
        }

    // Zwraca parę (obliczony klucz, oczekiwany klucz) albo null dla niepoprawnego wpisu.
    private fun derive(
        password: String,
        stored: String,
    ): Pair<ByteArray, ByteArray>? {
        val parts = stored.split('$')
        val bytes = password.toByteArray(Charsets.UTF_8)
        return when {
            parts[0] == "scrypt" && parts.size == 6 -> deriveScrypt(bytes, parts)
            parts[0] == "pbkdf2-sha256" && parts.size == 4 -> derivePbkdf2(password, parts)
            else -> null
        }
    }

    private fun deriveScrypt(
        password: ByteArray,
        parts: List<String>,
    ): Pair<ByteArray, ByteArray>? {
        val n = parts[1].toIntOrNull() ?: return null
        val r = parts[2].toIntOrNull() ?: return null
        val p = parts[3].toIntOrNull() ?: return null
        val salt = decode(parts[4])
        val expected = decode(parts[5])
        val powerOfTwo = n > 1 && (n and (n - 1)) == 0
        if (!powerOfTwo || n < (1 shl 14) || n > (1 shl 17)) return null
        if (r !in 1..16 || p !in 1..16) return null
        if (salt.size < MIN_SALT_BYTES || expected.size < MIN_KEY_BYTES) return null
        // Ten sam limit pamięci co w Node (maxmem): bufor V (128·r·N) plus B (128·r·p).
        if (128L * r * (n.toLong() + p) > SCRYPT_MAX_MEMORY) return null
        return SCrypt.generate(password, salt, n, r, p, expected.size) to expected
    }

    private fun derivePbkdf2(
        password: String,
        parts: List<String>,
    ): Pair<ByteArray, ByteArray>? {
        val iterations = parts[1].toIntOrNull() ?: return null
        val salt = decode(parts[2])
        val expected = decode(parts[3])
        if (iterations !in 1..PBKDF2_MAX_ITERATIONS) return null
        if (salt.size < MIN_SALT_BYTES || expected.size < MIN_KEY_BYTES) return null
        val spec = PBEKeySpec(password.toCharArray(), salt, iterations, expected.size * 8)
        val actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return actual to expected
    }

    private fun decode(value: String): ByteArray = Base64.getDecoder().decode(value)
}
