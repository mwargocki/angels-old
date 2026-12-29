package dev.warus.angels.angel.application

import dev.warus.angels.angel.domain.Angel
import dev.warus.angels.angel.domain.AngelFields
import dev.warus.angels.image.application.StoredImage

/** Port: gdzie zapisane są figurki i metadane zdjęć. Implementacja: `JdbcAngelRepository`. */
interface AngelRepository {
    /** Wszystkie figurki w kolejności dodania. */
    fun findAll(): List<Angel>

    fun find(id: String): Angel?

    fun count(): Int

    fun insert(
        id: String,
        fields: AngelFields,
        firstImage: StoredImage,
    )

    /** @return `false`, gdy nie ma takiej figurki */
    fun update(
        id: String,
        fields: AngelFields,
    ): Boolean

    /** Usuwa figurkę razem z wierszami zdjęć. @return nazwy plików do skasowania albo `null`, gdy figurki nie ma */
    fun delete(id: String): List<String>?

    fun exists(id: String): Boolean

    fun imageCount(angelId: String): Int

    /** Dopisuje zdjęcie na koniec kolejności obrotu. */
    fun insertImage(
        angelId: String,
        image: StoredImage,
    )

    /** Zdjęcie tylko wtedy, gdy para (figurka, zdjęcie) się zgadza. */
    fun findImage(
        angelId: String,
        imageId: String,
    ): StoredImage?

    fun deleteImage(
        angelId: String,
        imageId: String,
    )
}
