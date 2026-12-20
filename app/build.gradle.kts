plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.b866f.customlauncher"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.b866f.customlauncher"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    buildFeatures {
        buildConfig = false
        aidl = false
        renderScript = false
        shaders = false
        resValues = false
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

val webSourceDir = rootProject.file("web")
val webAssetsDir = layout.projectDirectory.dir("src/main/assets/web")

val syncWebAssets by tasks.registering(Copy::class) {
    group = "build"
    description = "Syncs standalone web launcher files from root web/ into app assets."
    doFirst {
        delete(webAssetsDir)
    }
    from(webSourceDir)
    into(webAssetsDir)
}

tasks.named("preBuild") {
    dependsOn(syncWebAssets)
}

dependencies {
    // Intentionally minimal: pure Android Framework Activity + WebView + Kotlin stdlib (auto-added).
}
