plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.creativedimensionslb.shop"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.creativedimensionslb.shop"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.3.0-beta"
    }

    buildFeatures {
        compose = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

val storefront = rootProject.projectDir.parentFile
val catalogManifest = storefront.resolve("catalog/static-image-variants.json")
val catalogPhotos = providers.fileContents(layout.file(provider { catalogManifest })).asText.map { json ->
    Regex(""""(?:400|800)"\s*:\s*"([a-f0-9]{64}\.webp)"""").findAll(json)
        .map { it.groupValues[1] }.toSet()
}

abstract class BundleCatalogAssets : Sync() {
    @get:Internal
    abstract val generatedAssets: DirectoryProperty
}

val bundleCatalogPhotos by tasks.registering(BundleCatalogAssets::class) {
    inputs.property("catalogPhotos", catalogPhotos)
    from(catalogManifest)
    generatedAssets.set(layout.buildDirectory.dir("generated/shop-assets"))
    into(generatedAssets)
    from(storefront.resolve("public/catalog-variants")) {
        include { it.name in catalogPhotos.get() }
        into("catalog-variants")
    }
    doFirst { check(catalogPhotos.get().isNotEmpty()) { "No catalog photo variants found" } }
}

androidComponents.onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(bundleCatalogPhotos, BundleCatalogAssets::generatedAssets)
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.10.00"))
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material:material-icons-core")
    implementation("io.coil-kt.coil3:coil-compose:3.3.0")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.3.0")
}
