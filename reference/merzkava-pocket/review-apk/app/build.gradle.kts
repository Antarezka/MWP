import org.gradle.api.tasks.Copy

plugins { id("com.android.application") }
val pocketVersion = providers.gradleProperty("pocketVersion").orElse("v.0.01.007-local").get()
val pocketVersionCode = providers.gradleProperty("pocketVersionCode").orElse("1005").get().toInt()
android {
    ndkVersion = "27.2.12479018"
    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }
    namespace = "com.merzkava.pocket.review"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.merzkava.pocket"
        minSdk = 23
        targetSdk = 34
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
        externalNativeBuild {
            cmake {
                cppFlags += listOf("-std=c++17", "-fexceptions", "-frtti")
            }
        }
        versionCode = pocketVersionCode
        versionName = pocketVersion
    }
    buildTypes {
        debug { }
        release {
            isMinifyEnabled = false
        }
    }
    sourceSets {
        getByName("main") { assets.setSrcDirs(listOf("../dist")) }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}


dependencies {
    implementation("androidx.work:work-runtime:2.10.1")
}

val stageRpgAudioAssets by tasks.registering(Copy::class) {
    // Stage only audio files into the Vite output directory actually packaged by Android.
    from("src/main/assets/cri-game-audio") {
        include("*.adx", "*.mp3", "*.wav")
    }
    into(layout.projectDirectory.dir("../dist/cri-game-audio"))
}

tasks.named("preBuild").configure {
    dependsOn(stageRpgAudioAssets)
}
