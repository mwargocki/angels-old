package dev.warus.angels.auth.adapter.web

import dev.warus.angels.angel.domain.MAX_PHOTOS
import dev.warus.angels.auth.application.LoginService
import dev.warus.angels.common.ClientIpResolver
import dev.warus.angels.config.AngelsProperties
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.MediaType
import org.springframework.security.authentication.AnonymousAuthenticationToken
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.GrantedAuthority
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.web.context.SecurityContextRepository
import org.springframework.security.web.csrf.CsrfTokenRepository
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class Limits(
    val maxPhotos: Int,
    val maxPhotoBytes: Long,
)

data class SessionResponse(
    val user: String?,
    val csrfToken: String?,
    val limits: Limits,
)

data class LoginResponse(
    val user: String,
    val csrfToken: String,
)

/**
 * Sesja, logowanie i wylogowanie. Sesja to zwykła sesja serwletowa (ciasteczko `sid`, w pamięci procesu),
 * a token CSRF jest związany z sesją i przekazywany klientowi w odpowiedzi.
 */
@RestController
@RequestMapping("/api")
class AuthController(
    private val loginService: LoginService,
    private val clientIps: ClientIpResolver,
    private val csrfRepository: CsrfTokenRepository,
    private val contextRepository: SecurityContextRepository,
    private val properties: AngelsProperties,
    private val cookies: SessionCookies,
) {
    @GetMapping("/session")
    fun session(request: HttpServletRequest): SessionResponse {
        val user = currentUser()
        // `loadToken` nie tworzy sesji, więc gość nie dostaje ciasteczka.
        val token = if (user != null) csrfRepository.loadToken(request)?.token else null
        return SessionResponse(user, token, Limits(MAX_PHOTOS, properties.maxPhotoBytes))
    }

    // `consumes`: tylko JSON, żeby formularz z obcej strony nikogo nie zalogował (wymaga `Content-Type: application/json`).
    @PostMapping("/login", consumes = [MediaType.APPLICATION_JSON_VALUE])
    fun login(
        @RequestBody body: Map<String, Any?>,
        request: HttpServletRequest,
        response: HttpServletResponse,
    ): LoginResponse {
        val username = body["username"] as? String ?: ""
        val password = body["password"] as? String ?: ""
        val user = loginService.login(username, password, clientIps.resolve(request))

        // Nowy identyfikator sesji przy każdym logowaniu; poprzednia sesja przestaje działać.
        request.getSession(false)?.invalidate()
        val session = request.getSession(true)
        val context = SecurityContextHolder.createEmptyContext()
        context.authentication = UsernamePasswordAuthenticationToken.authenticated(user, null, AUTHORITIES)
        SecurityContextHolder.setContext(context)
        contextRepository.saveContext(context, request, response)
        val token = csrfRepository.generateToken(request)
        csrfRepository.saveToken(token, request, response)
        cookies.issue(response, request, session.id)
        return LoginResponse(user, token.token)
    }

    @PostMapping("/logout")
    fun logout(
        request: HttpServletRequest,
        response: HttpServletResponse,
    ): Map<String, Boolean> {
        request.getSession(false)?.invalidate()
        SecurityContextHolder.clearContext()
        cookies.expire(response, request)
        return mapOf("ok" to true)
    }

    private fun currentUser(): String? {
        val authentication = SecurityContextHolder.getContext().authentication ?: return null
        if (!authentication.isAuthenticated || authentication is AnonymousAuthenticationToken) return null
        return authentication.name
    }

    private companion object {
        val AUTHORITIES: List<GrantedAuthority> = listOf(SimpleGrantedAuthority("ROLE_OWNER"))
    }
}
