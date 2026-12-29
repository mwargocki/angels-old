package dev.warus.angels.auth.domain

/**
 * Konta zdefiniowane przez operatora poza repozytorium: pary `login:hash`, oddzielone białymi znakami
 * lub przecinkami. Linie zaczynające się od `#` są komentarzami. Login rozróżnia wielkość liter.
 */
class UserAccounts(
    private val hashes: Map<String, String>,
    /** Plik, z którego wczytano konta (do komunikatu dla operatora), jeśli jakiś był. */
    val source: String? = null,
) {
    val size: Int get() = hashes.size

    fun hashFor(login: String): String? = hashes[login]

    companion object {
        fun parse(text: String): Map<String, String> {
            val users = LinkedHashMap<String, String>()
            for (line in text.lines()) {
                if (line.trim().startsWith("#")) continue
                for (entry in line.split(Regex("[\\s,]+"))) {
                    val colon = entry.indexOf(':')
                    if (colon <= 0) continue
                    users[entry.substring(0, colon)] = entry.substring(colon + 1)
                }
            }
            return users
        }

        /** Wpisy z pliku mają pierwszeństwo przed kontami podanymi wprost w zmiennej. */
        fun of(
            inline: String,
            fileContent: String?,
            source: String? = null,
        ): UserAccounts {
            val users = LinkedHashMap(parse(inline))
            if (fileContent != null) users.putAll(parse(fileContent))
            return UserAccounts(users, source)
        }
    }
}
