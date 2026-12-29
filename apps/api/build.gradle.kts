import com.github.gradle.node.pnpm.task.PnpmSetupTask
import com.github.gradle.node.pnpm.task.PnpmTask

plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.spring)
    alias(libs.plugins.spring.boot)
    alias(libs.plugins.spotless)
    alias(libs.plugins.node)
}

group = "dev.warus"
version = "2.0.0"

kotlin {
    jvmToolchain(21)
    compilerOptions {
        freeCompilerArgs.add("-Xjsr305=strict")
        allWarningsAsErrors.set(true)
    }
}

dependencies {
    implementation(platform(libs.spring.boot.bom))

    implementation(libs.spring.boot.starter.webmvc)
    implementation(libs.spring.boot.starter.security)
    implementation(libs.spring.boot.starter.jdbc)
    implementation(libs.spring.boot.starter.flyway)
    implementation(libs.jackson.module.kotlin)
    implementation(libs.kotlin.reflect)
    implementation(libs.sqlite.jdbc)
    implementation(libs.bouncycastle)

    testImplementation(libs.spring.boot.starter.test)
    testImplementation(libs.mockk)
    testRuntimeOnly(libs.junit.platform.launcher)
}

tasks.withType<Test> {
    useJUnitPlatform()
}

// --- Frontend w jarze -----------------------------------------------------------------------------------------
// Gradle buduje `apps/web` (Node i pnpm w przypiętych wersjach pobiera wtyczka) i wkłada `dist` do `static/` jara.
// Do szybkiej pracy nad samym backendem: `./gradlew ... -PskipWeb`.
val skipWeb = providers.gradleProperty("skipWeb").isPresent
val webDir = rootProject.layout.projectDirectory.dir("apps/web")

node {
    download.set(true)
    // Repozytorium Node.js jest zadeklarowane w settings.gradle.kts (tryb FAIL_ON_PROJECT_REPOS).
    distBaseUrl.set(null as String?)
    version.set("22.13.0")
    pnpmVersion.set("10.28.1")
    // Korzeń repozytorium to korzeń przestrzeni roboczej pnpm.
    nodeProjectDir.set(rootProject.layout.projectDirectory)
}

// Instalacja pnpm przez npm ignoruje `.npmrc` z korzenia repozytorium (inny katalog roboczy) i czyta globalny
// ~/.npmrc użytkownika, który może wskazywać prywatny rejestr. Wskazujemy więc publiczny rejestr flagą,
// nie zmieniając niczego globalnie.
tasks.named<PnpmSetupTask>("pnpmSetup") {
    args.add("--registry=https://registry.npmjs.org/")
}

val webInstall =
    tasks.register<PnpmTask>("webInstall") {
        pnpmCommand.set(listOf("install", "--frozen-lockfile"))
        inputs.files(
            rootProject.file("package.json"),
            rootProject.file("pnpm-lock.yaml"),
            rootProject.file("pnpm-workspace.yaml"),
            rootProject.file(".npmrc"),
            webDir.file("package.json"),
        )
        outputs.dir(rootProject.file("node_modules"))
    }

val webBuild =
    tasks.register<PnpmTask>("webBuild") {
        dependsOn(webInstall)
        pnpmCommand.set(listOf("--filter", "@angels/web", "build"))
        inputs.dir(webDir.dir("src"))
        inputs.dir(webDir.dir("public"))
        inputs.files(
            webDir.file("index.html"),
            webDir.file("package.json"),
            webDir.file("tsconfig.json"),
            webDir.file("vite.config.ts"),
            rootProject.file("tsconfig.base.json"),
        )
        outputs.dir(webDir.dir("dist"))
    }

tasks.processResources {
    if (!skipWeb) {
        dependsOn(webBuild)
        from(webDir.dir("dist")) { into("static") }
    }
}

tasks.bootJar {
    archiveFileName.set("angels.jar")
}

spotless {
    kotlin {
        target("src/**/*.kt")
        ktlint()
    }
    kotlinGradle {
        target("*.gradle.kts")
        ktlint()
    }
}

// `bootRun` startuje domyślnie w katalogu modułu (apps/api), więc `DATA_DIR=./data` założyłby tam drugi, pusty
// katalog z danymi. Uruchamiamy w korzeniu repozytorium, żeby użyć tego samego `data/` co `java -jar` z korzenia.
tasks.bootRun {
    workingDir = rootProject.projectDir
}
