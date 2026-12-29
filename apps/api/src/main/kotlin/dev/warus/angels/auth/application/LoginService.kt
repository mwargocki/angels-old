package dev.warus.angels.auth.application

import dev.warus.angels.auth.domain.PasswordHash
import dev.warus.angels.auth.domain.UserAccounts
import dev.warus.angels.common.AppException
import org.springframework.stereotype.Service
import java.util.UUID

/** Logowanie: limit prób, weryfikacja hasła o stałym koszcie i brak ujawniania, czy użytkownik istnieje. */
@Service
class LoginService(
    private val accounts: UserAccounts,
    private val limiter: LoginRateLimiter,
) {
    // Hash dla nieznanych użytkowników: ich próba kosztuje tyle samo czasu co błędne hasło znanego.
    private val dummyHash: String = PasswordHash.hash(UUID.randomUUID().toString())

    /** @return login zalogowanego użytkownika */
    fun login(
        username: String,
        password: String,
        clientKey: String,
    ): String {
        val attempt = limiter.acquire(clientKey) ?: throw AppException.RateLimited(RETRY_AFTER_SECONDS)
        val stored = accounts.hashFor(username)
        val valid = PasswordHash.verify(password, stored ?: dummyHash)
        if (stored == null || !valid) throw AppException.Unauthorized("invalid_credentials")
        limiter.refund(clientKey, attempt)
        return username
    }

    private companion object {
        const val RETRY_AFTER_SECONDS = 300
    }
}
