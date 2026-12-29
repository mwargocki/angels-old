package dev.warus.angels.auth.application

import org.springframework.scheduling.annotation.Scheduled
import java.time.Clock

/**
 * Najwyżej [limit] nieudanych prób w oknie [windowMillis] dla jednego klucza (adresu klienta).
 *
 * Próba jest liczona w chwili rozpoczęcia i zwracana po sukcesie, żeby seria równoległych zgadnięć
 * nie ominęła limitu, gdy pierwsze z nich są jeszcze weryfikowane.
 */
class LoginRateLimiter(
    private val clock: Clock = Clock.systemUTC(),
    private val limit: Int = 5,
    private val windowMillis: Long = 5 * 60_000L,
) {
    class Attempt internal constructor(
        internal val at: Long,
    )

    private val hits = HashMap<String, MutableList<Attempt>>()

    /** @return próba do ewentualnego zwrotu albo `null`, gdy limit został wyczerpany */
    @Synchronized
    fun acquire(key: String): Attempt? {
        val recent = recent(key)
        if (recent.size >= limit) return null
        val attempt = Attempt(clock.millis())
        recent.add(attempt)
        hits[key] = recent
        return attempt
    }

    @Synchronized
    fun refund(
        key: String,
        attempt: Attempt,
    ) {
        val recent = recent(key)
        recent.remove(attempt)
        if (recent.isEmpty()) hits.remove(key) else hits[key] = recent
    }

    @Scheduled(fixedDelay = 60_000)
    @Synchronized
    fun sweep() {
        hits.keys.toList().forEach(::recent)
    }

    // Zwraca (i zapisuje) tylko próby z bieżącego okna.
    private fun recent(key: String): MutableList<Attempt> {
        val cutoff = clock.millis() - windowMillis
        val recent = (hits[key] ?: mutableListOf()).filter { it.at > cutoff }.toMutableList()
        if (recent.isEmpty()) hits.remove(key) else hits[key] = recent
        return recent
    }
}
