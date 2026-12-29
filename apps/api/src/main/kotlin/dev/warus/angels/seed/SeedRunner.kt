package dev.warus.angels.seed

import dev.warus.angels.angel.application.AngelRepository
import dev.warus.angels.angel.application.AngelService
import dev.warus.angels.angel.domain.AngelFields
import dev.warus.angels.image.application.ImageStorage
import dev.warus.angels.image.application.ReceivedUpload
import dev.warus.angels.image.domain.ImageType
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.SmartInitializingSingleton
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.stereotype.Component
import org.springframework.stereotype.Repository
import tools.jackson.core.type.TypeReference
import tools.jackson.databind.json.JsonMapper
import java.nio.file.Files

private data class SeedFigure(
    val height: Long,
    val color: String,
    val material: String,
    val kind: String,
    val images: List<String>,
)

/** Znacznik „dane startowe już dodano”, żeby nie wracały po skasowaniu figurek (tabela `meta`). */
@Repository
class SeedState(
    private val jdbc: JdbcClient,
) {
    fun wasSeeded(): Boolean = jdbc.sql("SELECT COUNT(*) FROM meta WHERE key = 'seeded'").query(Int::class.java).single() > 0

    fun markSeeded() {
        jdbc.sql("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1')").update()
    }
}

/**
 * Przy pierwszym uruchomieniu dodaje 6 figurek startowych (po 3 zdjęcia SVG z zasobów `seed/`).
 * Uruchamia się po utworzeniu wszystkich beanów, ale przed startem serwera HTTP.
 */
@Component
class SeedRunner(
    private val state: SeedState,
    private val repository: AngelRepository,
    private val service: AngelService,
    private val storage: ImageStorage,
    private val mapper: JsonMapper,
) : SmartInitializingSingleton {
    private val log = LoggerFactory.getLogger(SeedRunner::class.java)

    override fun afterSingletonsInstantiated() {
        if (state.wasSeeded()) return
        if (repository.count() == 0) {
            val figures =
                ClassPathResource("seed/seed.json").inputStream.use {
                    mapper.readValue(it, object : TypeReference<List<SeedFigure>>() {})
                }
            for (figure in figures) {
                val uploads = figure.images.map(::svgUpload)
                val angel = service.create(AngelFields(figure.height, figure.color, figure.material, figure.kind), uploads.first())
                uploads.drop(1).forEach { service.addImage(angel.id, it) }
            }
            log.info("Dodano {} figurek startowych.", figures.size)
        }
        state.markSeeded()
    }

    private fun svgUpload(name: String): ReceivedUpload {
        val tmp = storage.newTempFile()
        val bytes = ClassPathResource("seed/$name").inputStream.use { it.readAllBytes() }
        Files.write(tmp, bytes)
        return ReceivedUpload(ImageType.SVG, bytes.size.toLong(), tmp)
    }
}
