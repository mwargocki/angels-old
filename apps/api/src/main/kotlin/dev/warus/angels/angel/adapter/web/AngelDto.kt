package dev.warus.angels.angel.adapter.web

import dev.warus.angels.angel.domain.Angel

data class ImageRef(
    val id: String,
)

/** Kształt figurki w API: `{ id, height, color, material, kind, images: [{ id }] }`. */
data class AngelResponse(
    val id: String,
    val height: Long,
    val color: String,
    val material: String,
    val kind: String,
    val images: List<ImageRef>,
)

fun Angel.toResponse() =
    AngelResponse(
        id = id,
        height = fields.height,
        color = fields.color,
        material = fields.material,
        kind = fields.kind,
        images = images.map { ImageRef(it.id) },
    )
