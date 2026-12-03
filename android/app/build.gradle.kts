plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.mwp.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.mwp.app"
        minSdk = 24
        targetSdk = 35
        versionCode = providers.gradleProperty("mwpVersionCode").orElse("1").get().toInt()
        versionName = "0.0.1"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            val keystorePath = System.getenv("MWP_KEYSTORE_PATH")
                ?: throw GradleException("MWP_KEYSTORE_PATH is not configured")
            storeFile = file(keystorePath)
            storePassword = System.getenv("KEYSTORE_PASSWORD")
                ?: throw GradleException("KEYSTORE_PASSWORD is not configured")
            keyAlias = System.getenv("KEY_ALIAS")
                ?: throw GradleException("KEY_ALIAS is not configured")
            keyPassword = System.getenv("KEY_PASSWORD")
                ?: throw GradleException("KEY_PASSWORD is not configured")
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        jniLibs {
            useLegacyPackaging = false
        }
    }
}

dependencies {
    implementation("com.lambdapioneer.argon2kt:argon2kt:1.6.0")
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("com.google.zxing:core:3.5.3")
}
