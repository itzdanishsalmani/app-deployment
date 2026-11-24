# Release signing for React Native (one keystore, forever)

> ⚠️ The default React Native template signs **release** builds with the **debug** keystore
> (`signingConfig signingConfigs.debug`). The debug key is different on every machine and can
> be regenerated, which leads to "App not installed" on update. Switch to your own key **before the
> first build you give to testers**.

## 1. Create the keystore (once)

```bash
cd android/app
keytool -genkeypair -v -storetype PKCS12 -keystore my-release-key.keystore \
  -alias my-key-alias -keyalg RSA -keysize 2048 -validity 10000
```

Back up `my-release-key.keystore` and its passwords somewhere safe, such as a password manager or an
offline copy. **If you lose it, existing users must uninstall before they can install a new build.**

## 2. `~/.gradle/gradle.properties` (outside the repo)

```properties
MYAPP_UPLOAD_STORE_FILE=my-release-key.keystore
MYAPP_UPLOAD_KEY_ALIAS=my-key-alias
MYAPP_UPLOAD_STORE_PASSWORD=*****
MYAPP_UPLOAD_KEY_PASSWORD=*****
```

## 3. `android/app/build.gradle`

```groovy
android {
    defaultConfig {
        applicationId "com.yourcompany.myapp"   // never change this
        versionCode 2                           // +1 on EVERY release
        versionName "1.0.1"                     // what users see
    }

    signingConfigs {
        debug { /* leave as generated */ }
        release {
            if (project.hasProperty('MYAPP_UPLOAD_STORE_FILE')) {
                storeFile file(MYAPP_UPLOAD_STORE_FILE)
                storePassword MYAPP_UPLOAD_STORE_PASSWORD
                keyAlias MYAPP_UPLOAD_KEY_ALIAS
                keyPassword MYAPP_UPLOAD_KEY_PASSWORD
            }
        }
    }

    buildTypes {
        release {
            signingConfig signingConfigs.release   // ← was signingConfigs.debug
            minifyEnabled enableProguardInReleaseBuilds
            proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
        }
    }
}
```

## 4. Build the APK

```bash
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

Use `assembleRelease` (APK), **not** `bundleRelease` (AAB). An AAB can't be sideloaded.

## 5. Verify the signature (optional)

```bash
$ANDROID_HOME/build-tools/<version>/apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
```

The SHA-256 certificate digest must be identical for every release.
