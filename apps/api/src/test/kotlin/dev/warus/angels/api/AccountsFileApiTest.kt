package dev.warus.angels.api

import dev.warus.angels.auth.domain.PasswordHash
import dev.warus.angels.support.Client
import dev.warus.angels.support.TestServer
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermission

class AccountsFileApiTest {
    private val noInline = mapOf("angels.users-inline" to "")

    private fun tempDir(): Path = Files.createTempDirectory("angels-accounts-")

    @Test
    fun `start bez pliku z kontami tworzy go z szablonem i działa tylko do odczytu`() {
        val dir = tempDir()
        try {
            TestServer.start(dir, noInline).use { server ->
                val file = dir.resolve("users.txt")
                assertThat(file).exists()
                assertThat(Files.readString(file)).contains("# Konta użytkowników", "--hash-password")
                assertThat(Client(server.base).login().status).isEqualTo(401)
                assertThat(Client(server.base).get("/api/angels").status).isEqualTo(200)
                if (file.fileSystem.supportedFileAttributeViews().contains("posix")) {
                    assertThat(Files.getPosixFilePermissions(file)).containsExactlyInAnyOrder(
                        PosixFilePermission.OWNER_READ,
                        PosixFilePermission.OWNER_WRITE,
                    )
                }
            }
        } finally {
            dir.toFile().deleteRecursively()
        }
    }

    @Test
    fun `istniejący plik w katalogu danych loguje i nie jest nadpisywany po restarcie`() {
        val dir = tempDir()
        try {
            val content = "# moje konta\ncarol:${PasswordHash.hash(TestServer.PASSWORD)}\n"
            Files.writeString(dir.resolve("users.txt"), content)

            // Katalog danych jest wspólny dla obu uruchomień, więc zatrzymujemy serwery jawnie (`close` skasowałby katalog).
            val first = TestServer.start(dir, noInline)
            assertThat(Client(first.base).login("carol").status).isEqualTo(200)
            first.stop()

            val second = TestServer.start(dir, noInline)
            assertThat(Client(second.base).login("carol").status).isEqualTo(200)
            second.stop()

            assertThat(Files.readString(dir.resolve("users.txt"))).isEqualTo(content)
        } finally {
            dir.toFile().deleteRecursively()
        }
    }

    @Test
    fun `jawnie podany plik, którego nie ma, przerywa start i nie jest tworzony`() {
        val dir = tempDir()
        try {
            val missing = dir.resolve("nie-ma-mnie.txt")
            assertThatThrownBy { TestServer.start(overrides = noInline + ("angels.users-file" to missing.toString())) }
                .satisfies({ assertThat(it.stackTraceToString()).contains("nie-ma-mnie.txt") })
            assertThat(missing).doesNotExist()
        } finally {
            dir.toFile().deleteRecursively()
        }
    }

    @Test
    fun `pusty plik utworzony automatycznie nie unieważnia kont ze zmiennej USERS_INLINE`() {
        TestServer.start().use { server ->
            assertThat(Files.exists(server.dataDir.resolve("users.txt"))).isTrue()
            assertThat(Client(server.base).login("alice").status).isEqualTo(200)
        }
    }

    @Test
    fun `stara nazwa ANGELS_USERS nie jest już obsługiwana`() {
        val hash = PasswordHash.hash(TestServer.PASSWORD)
        TestServer.start(overrides = noInline + ("angels.users" to "alice:$hash")).use { server ->
            assertThat(Client(server.base).login("alice").status).isEqualTo(401)
        }
    }
}
