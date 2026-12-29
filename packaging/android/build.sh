#!/bin/bash
set -euo pipefail
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
jar="$ANDROID_HOME/platforms/android-35/android.jar"
mkdir classes
aapt package -f -M AndroidManifest.xml -I "$jar" -A ../windows/game --version-code "${GITHUB_RUN_NUMBER:-1}" -F base.apk
javac --release 8 -classpath "$jar" -d classes MainActivity.java
d8 --min-api 26 --lib "$jar" classes/com/kuldeeprajora/mitti/*.class
zip -q base.apk classes.dex
zipalign -f 4 base.apk aligned.apk
keytool -genkeypair -keystore "$RUNNER_TEMP/test.jks" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 3650 -dname "CN=Mitti Test"
apksigner sign --ks "$RUNNER_TEMP/test.jks" --ks-pass pass:android --out Mitti-Android.apk aligned.apk
apksigner verify --verbose Mitti-Android.apk
