package dev.warus.angels

import dev.warus.angels.cli.HashPasswordCli
import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.context.properties.ConfigurationPropertiesScan
import org.springframework.boot.runApplication
import kotlin.system.exitProcess

@SpringBootApplication
@ConfigurationPropertiesScan
class Application

fun main(args: Array<String>) {
    // Tryb narzędzia: generuje hash hasła i kończy, bez uruchamiania serwera.
    if (args.firstOrNull() == "--hash-password") exitProcess(HashPasswordCli.run(args.drop(1)))
    runApplication<Application>(*args)
}
