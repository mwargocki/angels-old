package dev.warus.angels.auth.application

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset

class LoginRateLimiterTest {
    private class MutableClock(
        var now: Long = 0,
    ) : Clock() {
        override fun getZone() = ZoneOffset.UTC

        override fun withZone(zone: java.time.ZoneId?) = this

        override fun instant(): Instant = Instant.ofEpochMilli(now)
    }

    @Test
    fun `pozwala na 5 prób, blokuje szóstą i zapomina po upływie okna`() {
        val clock = MutableClock()
        val limiter = LoginRateLimiter(clock, limit = 5, windowMillis = 300_000)
        repeat(5) { assertThat(limiter.acquire("ip")).isNotNull() }
        assertThat(limiter.acquire("ip")).isNull()
        assertThat(limiter.acquire("other")).isNotNull()
        clock.now = 299_999
        assertThat(limiter.acquire("ip")).isNull()
        clock.now = 300_001
        assertThat(limiter.acquire("ip")).isNotNull()
    }

    @Test
    fun `zwraca udaną próbę`() {
        val limiter = LoginRateLimiter(limit = 1)
        val attempt = limiter.acquire("ip")!!
        assertThat(limiter.acquire("ip")).isNull()
        limiter.refund("ip", attempt)
        assertThat(limiter.acquire("ip")).isNotNull()
    }
}
