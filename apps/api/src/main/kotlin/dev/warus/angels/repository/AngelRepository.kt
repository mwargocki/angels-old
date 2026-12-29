package dev.warus.angels.repository

import dev.warus.angels.model.Angel
import dev.warus.angels.model.AngelFields
import dev.warus.angels.model.AngelImage
import dev.warus.angels.model.ImageType
import dev.warus.angels.model.StoredImage
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Repository

/**
 * Repozytorium na Spring JDBC (`JdbcClient`) i ręcznie pisanym SQL-u.
 *
 * Kolejność figurek to `rowid` SQLite (kolejność dodania). Kolejność zdjęć wyznacza kolumna `seq`,
 * która tylko rośnie, więc usunięcie zdjęcia nie renumeruje pozostałych.
 * Transakcjami zarządza `AngelService`.
 */
@Repository
class AngelRepository(
    private val jdbc: JdbcClient,
) {
    /** Wszystkie figurki w kolejności dodania. */
    fun findAll(): List<Angel> {
        val imagesByAngel =
            jdbc
                .sql("SELECT angel_id, id FROM images ORDER BY angel_id, seq")
                .query { rs, _ -> rs.getString("angel_id") to AngelImage(rs.getString("id")) }
                .list()
                .groupBy({ it.first }, { it.second })
        return jdbc
            .sql("SELECT id, height, color, material, kind FROM angels ORDER BY rowid")
            .query { rs, _ ->
                val id = rs.getString("id")
                Angel(id, fieldsOf(rs), imagesByAngel[id].orEmpty())
            }.list()
    }

    fun find(id: String): Angel? {
        val row =
            jdbc
                .sql("SELECT id, height, color, material, kind FROM angels WHERE id = ?")
                .param(id)
                .query { rs, _ -> fieldsOf(rs) }
                .optional()
                .orElse(null) ?: return null
        val images =
            jdbc
                .sql("SELECT id FROM images WHERE angel_id = ? ORDER BY seq")
                .param(id)
                .query { rs, _ -> AngelImage(rs.getString("id")) }
                .list()
        return Angel(id, row, images)
    }

    fun count(): Int = jdbc.sql("SELECT COUNT(*) FROM angels").query(Int::class.java).single()

    fun insert(
        id: String,
        fields: AngelFields,
        firstImage: StoredImage,
    ) {
        jdbc
            .sql("INSERT INTO angels (id, height, color, material, kind) VALUES (?, ?, ?, ?, ?)")
            .params(id, fields.height, fields.color, fields.material, fields.kind)
            .update()
        insertImage(id, firstImage)
    }

    /** @return `false`, gdy nie ma takiej figurki */
    fun update(
        id: String,
        fields: AngelFields,
    ): Boolean =
        jdbc
            .sql("UPDATE angels SET height = ?, color = ?, material = ?, kind = ? WHERE id = ?")
            .params(fields.height, fields.color, fields.material, fields.kind, id)
            .update() > 0

    /** Usuwa figurkę razem z wierszami zdjęć. @return nazwy plików do skasowania albo `null`, gdy figurki nie ma */
    fun delete(id: String): List<String>? {
        val files =
            jdbc
                .sql("SELECT file FROM images WHERE angel_id = ?")
                .param(id)
                .query(String::class.java)
                .list()
                .filterNotNull()
        // Wiersze zdjęć znikają kaskadowo (ON DELETE CASCADE, wymaga foreign_keys=ON na połączeniu).
        val deleted = jdbc.sql("DELETE FROM angels WHERE id = ?").param(id).update()
        return if (deleted > 0) files else null
    }

    fun exists(id: String): Boolean =
        jdbc
            .sql("SELECT COUNT(*) FROM angels WHERE id = ?")
            .param(id)
            .query(Int::class.java)
            .single() > 0

    fun imageCount(angelId: String): Int =
        jdbc
            .sql("SELECT COUNT(*) FROM images WHERE angel_id = ?")
            .param(angelId)
            .query(Int::class.java)
            .single()

    /** Dopisuje zdjęcie na koniec kolejności obrotu. */
    fun insertImage(
        angelId: String,
        image: StoredImage,
    ) {
        jdbc
            .sql(
                """
                INSERT INTO images (id, angel_id, seq, file, type)
                VALUES (?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM images WHERE angel_id = ?), ?, ?)
                """.trimIndent(),
            ).params(image.id, angelId, angelId, image.file, image.type.mime)
            .update()
    }

    /** Zdjęcie tylko wtedy, gdy para (figurka, zdjęcie) się zgadza. */
    fun findImage(
        angelId: String,
        imageId: String,
    ): StoredImage? =
        jdbc
            .sql("SELECT id, file, type FROM images WHERE id = ? AND angel_id = ?")
            .params(imageId, angelId)
            .query { rs, _ ->
                val type =
                    ImageType.fromMime(rs.getString("type"))
                        ?: error("Nieznany typ zdjęcia w bazie: ${rs.getString("type")}")
                StoredImage(rs.getString("id"), rs.getString("file"), type)
            }.optional()
            .orElse(null)

    fun deleteImage(
        angelId: String,
        imageId: String,
    ) {
        jdbc.sql("DELETE FROM images WHERE id = ? AND angel_id = ?").params(imageId, angelId).update()
    }

    private fun fieldsOf(rs: java.sql.ResultSet) =
        AngelFields(
            height = rs.getLong("height"),
            color = rs.getString("color"),
            material = rs.getString("material"),
            kind = rs.getString("kind"),
        )
}
