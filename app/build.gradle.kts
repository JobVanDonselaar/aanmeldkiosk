import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Release signing: keystore.properties points to the local release key (never commit either).
// Always sign updates with the same key, otherwise Android refuses to install them over the old app.
val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "nl.aanmeldkiosk"
    compileSdk = 36

    defaultConfig {
        applicationId = "nl.aanmeldkiosk.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 60
        versionName = "1.7.0"
    }

    // One general app: no built-in address or site profile; configured by a setup QR code.
    defaultConfig.resValue("string", "app_name", "Aanmeldkiosk")

    // In-app updates (download + PackageInstaller + REQUEST_INSTALL_PACKAGES) live in src/sideload.
    // Off by default again since 1.4.1: with REQUEST_INSTALL_PACKAGES Play Protect warns and, on some
    // tablets, blocks the update (variant A, 1.5.3-1.4.0). -PinAppInstall=true builds the installer APK.
    val inAppInstall = (findProperty("inAppInstall") as String?)?.toBoolean() ?: false
    defaultConfig.buildConfigField("boolean", "IN_APP_INSTALL", "$inAppInstall")
    if (inAppInstall) sourceSets["main"].java.srcDir("src/sideload/java")

    // Play Protect test (variant A): without the device-admin receiver the app cannot become device
    // owner, in the hope that Play Protect then accepts the installer. -PdeviceAdmin=true puts it back.
    val deviceAdmin = (findProperty("deviceAdmin") as String?)?.toBoolean() ?: false
    // Build-type manifest, merged into the main manifest (a main srcFile would replace it).
    val extraManifest = when {
        inAppInstall && !deviceAdmin -> "src/sideload-noadmin/AndroidManifest.xml"
        inAppInstall -> "src/sideload/AndroidManifest.xml"
        !deviceAdmin -> "src/noadmin/AndroidManifest.xml"
        else -> null
    }
    if (extraManifest != null) {
        sourceSets["release"].manifest.srcFile(extraManifest)
        sourceSets["debug"].manifest.srcFile(extraManifest)
    }

    // Test builds only (-PtestVersion=N): versionCode 9000+N and name "<versie>-testN". Higher than
    // any real release, so a test tablet must uninstall the app before it can get real updates again.
    (findProperty("testVersion") as String?)?.toInt()?.let { n ->
        defaultConfig.versionCode = 60 + n
        defaultConfig.versionName = "1.7.0"
    }

    // Built-in translations (docs/qr/lang/talen.json) are shared with the QR generator: one source.
    sourceSets["main"].assets.srcDir("../docs/qr/lang")
    // Page script, birthday helper and themes (docs/qr/kiosk) too: the generator's live view runs the same files.
    sourceSets["main"].assets.srcDir("../docs/qr/kiosk")

    signingConfigs {
        if (keystoreProps.getProperty("storeFile") != null) {
            create("release") {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
}
