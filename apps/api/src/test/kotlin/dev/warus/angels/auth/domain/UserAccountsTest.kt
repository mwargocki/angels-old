package dev.warus.angels.auth.domain

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class UserAccountsTest {
    @Test
    fun `parsuje linie, przecinki i komentarze, a login rozróżnia wielkość liter`() {
        val users = UserAccounts.parse("# comment\nAlice:h1, bob:h2\n\nalice:h3 broken-entry")
        assertThat(users.toList()).containsExactly("Alice" to "h1", "bob" to "h2", "alice" to "h3")
    }

    @Test
    fun `wpisy z pliku mają pierwszeństwo przed zmienną`() {
        val accounts = UserAccounts.of("dave:inline erin:inline", "# accounts\ndave:fromfile\n")
        assertThat(accounts.size).isEqualTo(2)
        assertThat(accounts.hashFor("dave")).isEqualTo("fromfile")
        assertThat(accounts.hashFor("erin")).isEqualTo("inline")
        assertThat(accounts.hashFor("nobody")).isNull()
    }

    @Test
    fun `bez żadnych kont lista jest pusta`() {
        assertThat(UserAccounts.of("", null).size).isEqualTo(0)
    }
}
