#!/usr/bin/env bash
# Hayklor — owner and sole developer: Kwrwzky.
# Builds a signed APK from ../www without Gradle (aapt → javac → dx → zipalign → apksigner).
# Requirements (Ubuntu/Debian): apt install aapt dalvik-exchange zipalign apksigner android-sdk-platform-23 openjdk-17-jdk-headless
# Usage:  ./build.sh   → android/build/Hayklor-2.3.0.apk
# The application id stays com.hayclor.os.preview on purpose: it is the id of the installed app, so every new
# build installs as an UPDATE and keeps the user's data. Changing it creates a different app.
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
PACKAGE="${PACKAGE:-com.hayclor.os.preview}"
APK_NAME="${APK_NAME:-Hayklor-2.3.0}"
KS="${KEYSTORE:-keystore/hayclor-preview.jks}"
export KEYSTORE_PASS="${KEYSTORE_PASS:?Set KEYSTORE_PASS to the existing preview key password before building}"
OUT=build

rm -rf "$OUT"; mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/assets"
cp -r ../www "$OUT/assets/www"

echo "› resources";  aapt package -f -m -J "$OUT/gen" -M AndroidManifest.xml -S res -I "$SDK"
echo "› java";       javac -nowarn -Xlint:none -source 8 -target 8 -encoding UTF-8 -bootclasspath "$SDK" -classpath "$SDK" -d "$OUT/classes" $(find src "$OUT/gen" -name '*.java') 2>&1 | grep -v "^warning\|^Note\|^1 warning" || true
[ -f "$OUT/classes/com/hayclor/os/MainActivity.class" ] || { echo "javac failed"; exit 1; }
echo "› dex";        dalvik-exchange --dex --min-sdk-version=23 --output="$OUT/classes.dex" "$OUT/classes"
echo "› package";    aapt package -f -M AndroidManifest.xml -S res -A "$OUT/assets" -I "$SDK" \
                       --rename-manifest-package "$PACKAGE" -F "$OUT/app.unaligned.apk"
( cd "$OUT" && aapt add -f app.unaligned.apk classes.dex > /dev/null )
echo "› align";      zipalign -f -p 4 "$OUT/app.unaligned.apk" "$OUT/app.aligned.apk"
REL_KS="keystore/hayklor-release.jks"
LINEAGE="keystore/preview-to-release.lineage"
for f in "$KS" "$REL_KS" "$LINEAGE" keystore/release-key-password.txt; do
  [ -r "$f" ] || { echo "Missing private signing input $f. See README.md." >&2; exit 1; }
done
apksigner sign --ks "$KS" --ks-pass env:KEYSTORE_PASS --ks-key-alias hayclor \
  --next-signer --ks "$REL_KS" --ks-pass file:keystore/release-key-password.txt --ks-key-alias hayklor \
  --lineage "$LINEAGE" --out "$OUT/$APK_NAME.apk" "$OUT/app.aligned.apk"
apksigner verify --verbose "$OUT/$APK_NAME.apk"
echo "✔ $OUT/$APK_NAME.apk"
