package dev.warus.angels.cli

import dev.warus.angels.model.PasswordHash

/**
 * Generator wpisu konta dla pliku kont (`USERS_FILE`, domyślnie `DATA_DIR/users.txt`) lub zmiennej `USERS_INLINE`:
 *
 *     java -jar angels.jar --hash-password alice     # wypisuje alice:scrypt$...
 *     java -jar angels.jar --hash-password           # wypisuje samą wartość hasha
 *
 * W terminalu hasło wpisuje się w ukrytym prompcie (dwa razy). Gdy standardowe wejście jest potokiem,
 * hasło jest z niego czytane: `printf '%s' "$HASLO" | java -jar angels.jar --hash-password alice`.
 */
object HashPasswordCli {
    private val FORBIDDEN_IN_LOGIN = Regex("[\\s,:]")

    /** @return kod wyjścia procesu */
    fun run(args: List<String>): Int {
        val login = args.firstOrNull()
        if (login != null && FORBIDDEN_IN_LOGIN.containsMatchIn(login)) {
            System.err.println("Login nie może zawierać spacji, przecinków ani dwukropków.")
            return 1
        }
        val password = readPassword() ?: return 1
        if (password.isEmpty()) {
            System.err.println("Hasło nie może być puste.")
            return 1
        }
        val hash = PasswordHash.hash(password)
        println(if (login != null) "$login:$hash" else hash)
        return 0
    }

    private fun readPassword(): String? {
        val console =
            System.console() ?: return System.`in`
                .readBytes()
                .toString(Charsets.UTF_8)
                .removeSuffix("\n")
                .removeSuffix("\r")
        val first = console.readPassword("Hasło: ")?.concatToString() ?: return null
        val again = console.readPassword("Powtórz hasło: ")?.concatToString() ?: return null
        if (first != again) {
            System.err.println("Hasła się różnią.")
            return null
        }
        return first
    }
}
