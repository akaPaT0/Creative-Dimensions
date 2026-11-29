plugins {
    id("com.android.application") version "9.0.1"
}

android {
    namespace = "com.creativedimensionslb.shop"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.creativedimensionslb.shop"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0-beta"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.browser:browser:1.10.0")
}
