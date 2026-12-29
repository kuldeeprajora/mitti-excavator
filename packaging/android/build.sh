#!/bin/bash
set -euo pipefail
export PATH="$ANDROID_HOME/build-tools/35.0.0:$PATH"
jar="$ANDROID_HOME/platforms/android-35/android.jar"
mkdir classes
aapt package -f -M AndroidManifest.xml -S res -I "$jar" -A ../windows/game --version-code "${GITHUB_RUN_NUMBER:-1}" -F base.apk
javac --release 8 -classpath "$jar" -d classes MainActivity.java
d8 --min-api 26 --lib "$jar" classes/com/kuldeeprajora/mitti/*.class
zip -q base.apk classes.dex
zipalign -f 4 base.apk aligned.apk
# Android only installs an update when it carries the same signature as the installed app,
# so every build must use the one key kept in the repository secrets.
if [ -z "${ANDROID_KEYSTORE_B64:-}" ] || [ -z "${ANDROID_KEYSTORE_PASSWORD:-}" ]; then
  echo "::error::Secrets ANDROID_KEYSTORE_B64 and ANDROID_KEYSTORE_PASSWORD are missing"
  exit 1
fi
key="$RUNNER_TEMP/mitti.p12"
trap 'rm -f "$key"' EXIT
printf '%s' "$ANDROID_KEYSTORE_B64" | base64 -d > "$key"
apksigner sign --ks "$key" --ks-type PKCS12 --ks-pass env:ANDROID_KEYSTORE_PASSWORD --out Mitti-Android.apk aligned.apk
apksigner verify --verbose --print-certs Mitti-Android.apk
