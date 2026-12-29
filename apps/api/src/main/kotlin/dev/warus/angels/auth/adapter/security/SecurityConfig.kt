package dev.warus.angels.auth.adapter.security

import dev.warus.angels.common.JsonErrors
import jakarta.servlet.http.HttpServletRequest
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.authentication.AnonymousAuthenticationToken
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.invoke
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.core.userdetails.UserDetailsService
import org.springframework.security.core.userdetails.UsernameNotFoundException
import org.springframework.security.web.AuthenticationEntryPoint
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.access.AccessDeniedHandler
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import org.springframework.security.web.context.SecurityContextRepository
import org.springframework.security.web.csrf.CsrfTokenRepository
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository
import org.springframework.security.web.header.HeaderWriterFilter
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy
import org.springframework.security.web.savedrequest.NullRequestCache
import org.springframework.security.web.util.matcher.RequestMatcher

/**
 * Zasada domyślnej odmowy: odczyt (GET/HEAD) jest publiczny, a każde inne żądanie poza logowaniem wymaga
 * ważnej sesji (401) i tokenu CSRF w nagłówku `X-CSRF-Token` (403), także dla tras, których nie ma.
 *
 * Kolejność 401 przed 403 wymaga uwagi: filtr CSRF działa w Springu przed autoryzacją, więc sprawdzamy
 * token tylko dla zalogowanych. Gość bez sesji dostaje 401 niezależnie od tokenu.
 */
@Configuration(proxyBeanMethods = false)
class SecurityConfig {
    @Bean
    fun csrfTokenRepository(): CsrfTokenRepository = HttpSessionCsrfTokenRepository().apply { setHeaderName(CSRF_HEADER) }

    /**
     * Konta nie przechodzą przez `AuthenticationManager` (logowanie robi `LoginService`), więc ten pusty serwis
     * tylko wyłącza domyślne konto z losowym hasłem, które Spring Boot tworzy, gdy nie ma `UserDetailsService`.
     */
    @Bean
    fun userDetailsService(): UserDetailsService = UserDetailsService { throw UsernameNotFoundException(it) }

    @Bean
    fun securityContextRepository(): SecurityContextRepository = HttpSessionSecurityContextRepository()

    @Bean
    fun filterChain(
        http: HttpSecurity,
        csrfRepository: CsrfTokenRepository,
        contextRepository: SecurityContextRepository,
    ): SecurityFilterChain {
        val unauthorized = AuthenticationEntryPoint { _, response, _ -> JsonErrors.write(response, 401, "unauthorized") }
        val csrfRejected = AccessDeniedHandler { _, response, _ -> JsonErrors.write(response, 403, "csrf") }
        http {
            csrf {
                csrfTokenRepository = csrfRepository
                // Token trafia do klienta w JSON-ie, więc zwykły handler (bez maskowania XOR używanego dla formularzy HTML).
                csrfTokenRequestHandler = CsrfTokenRequestAttributeHandler()
                requireCsrfProtectionMatcher = RequestMatcher(::mutatesAsLoggedInUser)
                // Logowanie nie wymaga tokenu, także gdy ktoś loguje się ponownie na istniejącej sesji.
                ignoringRequestMatchers(RequestMatcher(::isLogin))
            }
            securityContext { securityContextRepository = contextRepository }
            requestCache { requestCache = NullRequestCache() }
            authorizeHttpRequests {
                authorize(HttpMethod.GET, "/**", permitAll)
                authorize(HttpMethod.HEAD, "/**", permitAll)
                authorize(HttpMethod.POST, "/api/login", permitAll)
                authorize(anyRequest, authenticated)
            }
            exceptionHandling {
                authenticationEntryPoint = unauthorized
                accessDeniedHandler = csrfRejected
            }
            headers {
                referrerPolicy { policy = ReferrerPolicy.SAME_ORIGIN }
                // Domyślne Cache-Control ze Spring Security nadpisałoby długi cache zdjęć.
                cacheControl { disable() }
                httpStrictTransportSecurity { disable() }
            }
            formLogin { disable() }
            httpBasic { disable() }
            logout { disable() }
        }
        http.addFilterBefore(ResponseHeadersFilter(), HeaderWriterFilter::class.java)
        return http.build()
    }

    private fun isLogin(request: HttpServletRequest) = request.method == "POST" && request.requestURI == "/api/login"

    private fun mutatesAsLoggedInUser(request: HttpServletRequest): Boolean {
        if (request.method == "GET" || request.method == "HEAD") return false
        val authentication = SecurityContextHolder.getContext().authentication ?: return false
        return authentication.isAuthenticated && authentication !is AnonymousAuthenticationToken
    }

    private companion object {
        const val CSRF_HEADER = "X-CSRF-Token"
    }
}
