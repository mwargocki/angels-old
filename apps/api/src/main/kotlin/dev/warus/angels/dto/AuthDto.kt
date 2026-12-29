package dev.warus.angels.dto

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
