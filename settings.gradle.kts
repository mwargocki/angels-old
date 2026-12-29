rootProject.name = "angels"

pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}

dependencyResolutionManagement {
    // Tylko publiczne repozytoria; projekt nie zależy od prywatnego Artifactory z ~/.gradle/gradle.properties.
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        mavenCentral()
        // Dystrybucje Node.js dla wtyczki node-gradle (która ma wyłączone własne repozytorium w apps/api).
        ivy {
            name = "Node.js"
            setUrl("https://nodejs.org/dist")
            patternLayout { artifact("v[revision]/[artifact](-v[revision]-[classifier]).[ext]") }
            metadataSources { artifact() }
            content { includeModule("org.nodejs", "node") }
        }
    }
}

include("apps:api")
