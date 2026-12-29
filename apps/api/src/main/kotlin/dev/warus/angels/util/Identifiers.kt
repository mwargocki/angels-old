package dev.warus.angels.util

import dev.warus.angels.exception.AppException

private val UUID_FORMAT = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")

/** Identyfikator w ścieżce w innym formacie niż UUID (małe litery) to „nie znaleziono”, a nie błąd żądania. */
fun requireUuid(value: String): String = if (UUID_FORMAT.matches(value)) value else throw AppException.NotFound()
