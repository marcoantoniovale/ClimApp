plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Firma: en GitHub Actions, con los secretos ANDROID_KEYSTORE_B64 y ANDROID_KEYSTORE_PASSWORD
// (ver ClimAppWeb/android/README.md). Sin ellos se firma con la llave de depuración (solo para probar).
val llave = System.getenv("ANDROID_KEYSTORE_PATH")?.takeIf { file(it).exists() }
val corrida = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1

android {
    namespace = "cl.climapp.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "cl.climapp.app"
        minSdk = 26
        targetSdk = 35
        versionCode = corrida
        versionName = "1.0.$corrida"
    }

    signingConfigs {
        if (llave != null) {
            create("release") {
                storeFile = file(llave)
                storeType = "pkcs12"
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = "climapp"
                keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = if (llave != null) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
    implementation("androidx.core:core-ktx:1.15.0")
}
