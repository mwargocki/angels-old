package dev.warus.angels.common

import dev.warus.angels.config.AngelsProperties
import jakarta.servlet.http.HttpServletRequest
import org.springframework.stereotype.Component

/**
 * Adres klienta używany do ograniczania prób logowania.
 *
 * Nagłówki od proxy są brane pod uwagę tylko wtedy, gdy operator zadeklarował zaufane proxy
 * (`TRUST_PROXY`). Wtedy liczy się ostatni wpis `X-Forwarded-For`, czyli ten dopisany przez
 * proxy, a nie ten, który mógł wstawić klient.
 */
@Component
class ClientIpResolver(
    private val properties: AngelsProperties,
) {
    fun resolve(request: HttpServletRequest): String {
        if (properties.trustProxy) {
            val forwarded =
                request
                    .getHeaders("X-Forwarded-For")
                    .toList()
                    .flatMap { it.split(',') }
                    .map { it.trim() }
                    .filter { it.isNotEmpty() }
            if (forwarded.isNotEmpty()) return forwarded.last()
        }
        return request.remoteAddr ?: "unknown"
    }
}
