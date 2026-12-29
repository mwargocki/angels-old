package dev.warus.angels.model

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PasswordHashTest {
    // Wektor referencyjny wygenerowany niezależną implementacją (Node `crypto.scrypt`), nie naszym kodem.
    private val nodeScrypt = "scrypt\$32768\$8\$3\$+Si7Xo9GyO8ORSPjANgILg==\$w1vsiEdbDxIOmB7Qeojwif5SpZI7F932KhnpVLtKtsw="

    @Test
    fun `hashuje z losową solą w formacie scrypt i weryfikuje`() {
        val a = PasswordHash.hash("s3cret")
        val b = PasswordHash.hash("s3cret")
        assertThat(a).isNotEqualTo(b).startsWith("scrypt\$32768\$8\$3\$").doesNotContain("s3cret")
        assertThat(PasswordHash.verify("s3cret", a)).isTrue()
        assertThat(PasswordHash.verify("S3cret", a)).isFalse()
        assertThat(PasswordHash.verify("", a)).isFalse()
    }

    @Test
    fun `weryfikuje referencyjny hash scrypt z niezależnej implementacji`() {
        assertThat(PasswordHash.verify("correct horse battery staple", nodeScrypt)).isTrue()
        assertThat(PasswordHash.verify("correct horse battery stapl", nodeScrypt)).isFalse()
    }

    @Test
    fun `nieobsługiwany format hasha nigdy nie przechodzi weryfikacji`() {
        val pbkdf2 = "pbkdf2-sha256\$210000\$GV6KacUl99gEVLoEHs/nKQ==\$sJB7uZ0/qMQhho/aRpCL18j986Zd81ipND8HJpoJxok="
        assertThat(PasswordHash.verify("old-pass", pbkdf2)).isFalse()
    }

    @Test
    fun `uszkodzony wpis nigdy nie przechodzi weryfikacji`() {
        val parts = PasswordHash.hash("pw").split('\$')
        val damaged =
            listOf(
                "",
                "garbage",
                "scrypt\$",
                "scrypt\$32768\$8\$3\$\$",
                "scrypt\$32768\$8\$3\$${parts[4]}\$",
                "scrypt\$32768\$8\$3\$AAAA\$${parts[5]}",
                "scrypt\$3\$8\$3\$${parts[4]}\$${parts[5]}",
                "scrypt\$99999999999\$8\$3\$${parts[4]}\$${parts[5]}",
                "scrypt\$131072\$16\$16\$${parts[4]}\$${parts[5]}",
                "scrypt\$32768\$8\$3\$${parts[4]}",
                "scrypt\$32768\$8\$3\$!!!\$${parts[5]}",
                "pbkdf2-sha256\$0\$${parts[4]}\$${parts[5]}",
                "pbkdf2-sha256\$1000\$\$",
            )
        for (stored in damaged) assertThat(PasswordHash.verify("pw", stored)).describedAs(stored).isFalse()
    }

    @Test
    fun `zbyt długie hasło jest odrzucane`() {
        assertThat(PasswordHash.verify("x".repeat(5000), PasswordHash.hash("pw"))).isFalse()
    }
}
