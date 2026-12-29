// Korzeń tylko deklaruje wersje wtyczek; logika budowania jest w modułach (apps/api).
plugins {
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.spring) apply false
    alias(libs.plugins.spring.boot) apply false
    alias(libs.plugins.spotless) apply false
    alias(libs.plugins.node) apply false
}
