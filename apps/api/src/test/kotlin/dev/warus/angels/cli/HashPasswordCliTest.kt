package dev.warus.angels.cli

import dev.warus.angels.auth.domain.PasswordHash
import dev.warus.angels.auth.domain.UserAccounts
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.PrintStream

class HashPasswordCliTest {
    private val originalIn = System.`in`
    private val originalOut = System.out
    private val originalErr = System.err

    @AfterEach
    fun restore() {
        System.setIn(originalIn)
        System.setOut(originalOut)
        System.setErr(originalErr)
    }

    private fun run(
        input: String,
        vararg args: String,
    ): Triple<Int, String, String> {
        val out = ByteArrayOutputStream()
        val err = ByteArrayOutputStream()
        System.setIn(ByteArrayInputStream(input.toByteArray()))
        System.setOut(PrintStream(out, true))
        System.setErr(PrintStream(err, true))
        val code = HashPasswordCli.run(args.toList())
        return Triple(code, out.toString().trim(), err.toString())
    }

    @Test
    fun `wypisuje login i hash dla hasła z wejścia, a hash się weryfikuje`() {
        val (code, out, _) = run("tr0ub4dor&3\n", "carol")
        assertThat(code).isEqualTo(0)
        val users = UserAccounts.parse(out)
        assertThat(users.keys).containsExactly("carol")
        assertThat(PasswordHash.verify("tr0ub4dor&3", users.getValue("carol"))).isTrue()
        assertThat(PasswordHash.verify("tr0ub4dor&4", users.getValue("carol"))).isFalse()
    }

    @Test
    fun `bez loginu wypisuje samą wartość hasha`() {
        val (code, out, _) = run("pw\r\n")
        assertThat(code).isEqualTo(0)
        assertThat(out).startsWith("scrypt$")
        assertThat(PasswordHash.verify("pw", out)).isTrue()
    }

    @Test
    fun `odrzuca puste hasło oraz login ze spacją, przecinkiem lub dwukropkiem`() {
        assertThat(run("\n", "carol").first).isEqualTo(1)
        for (login in listOf("a:b", "a b", "a,b")) assertThat(run("x", login).first).describedAs(login).isEqualTo(1)
    }
}
