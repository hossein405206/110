plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

// Keep the resolved Android runtime dependency graph reproducible and auditable.
dependencyLocking {
    lockAllConfigurations()
}
val websiteRoot = rootProject.projectDir.parentFile
val releaseStorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val releaseVersionCode = System.getenv("ANDROID_VERSION_CODE")?.toIntOrNull() ?: 19
val releaseVersionName = System.getenv("ANDROID_VERSION_NAME") ?: "1.1.9"
val syncWebsiteAssets by tasks.registering(Copy::class) {
    from(websiteRoot) {
        include("*.html")
        include("service-worker.js", "manifest.webmanifest")
        include("css/**", "js/**", "images/**", "fonts/**")
    }
    into(layout.projectDirectory.dir("src/main/assets/site"))
}
tasks.named("preBuild").configure { dependsOn(syncWebsiteAssets) }

android {
    signingConfigs {
        create("release") {
            if (!releaseStorePath.isNullOrBlank()) {
                storeFile = file(releaseStorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD")
            }
            enableV1Signing = true
            enableV2Signing = true
            enableV3Signing = true
        }
    }
    namespace = "ir.halgheyar.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "ir.halgheyar.app"
        minSdk = 23
        targetSdk = 36
        versionCode = releaseVersionCode
        versionName = releaseVersionName
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}
// Firebase Analytics is optional for this app. Exclude it even if a transitive
// Firebase dependency requests it; Messaging does not require Analytics to deliver FCM.
configurations.configureEach {
    exclude(group = "com.google.firebase", module = "firebase-analytics")
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:34.19.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-ktx:1.11.0")
    implementation("androidx.core:core-splashscreen:1.2.0")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("com.google.android.material:material:1.13.0")
}
