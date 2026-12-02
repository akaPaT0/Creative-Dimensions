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
        versionCode = 26
        versionName = "0.7.1-beta"
    }

    buildTypes {
        release {
            // Shrink and optimise the store build (much smaller download).
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

val storefront = rootProject.projectDir.parentFile

// The app reads the website's photo-size manifest to load the same resized CDN copies.
abstract class CopyCatalogManifest : DefaultTask() {
    @get:InputFile
    abstract val manifest: RegularFileProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copy() {
        val out = outputDir.get().asFile
        out.mkdirs()
        manifest.get().asFile.copyTo(out.resolve("static-image-variants.json"), overwrite = true)
    }
}

val copyCatalogManifest by tasks.registering(CopyCatalogManifest::class) {
    manifest.set(storefront.resolve("catalog/static-image-variants.json"))
}

androidComponents.onVariants { variant ->
    variant.sources.assets?.addGeneratedSourceDirectory(copyCatalogManifest, CopyCatalogManifest::outputDir)
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation(platform("androidx.compose:compose-bom:2025.10.00"))
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material:material-icons-core")
    implementation("io.coil-kt.coil3:coil-compose:3.3.0")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("com.google.android.play:app-update:2.1.0")
    implementation("com.android.installreferrer:installreferrer:2.2")
    implementation("androidx.fragment:fragment-ktx:1.8.5")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.3.0")
}
