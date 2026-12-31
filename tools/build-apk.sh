#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.dotnet:$PATH"
sdk="${ANDROID_TRIAL_SDK:-$PWD/artifacts/android-tools}"
bt="${ANDROID_BUILD_TOOLS:-$sdk/android-14}"
jar="${ANDROID_PLATFORM_JAR:-$sdk/android-35/android.jar}"
version=0.7.2
code=22
[[ $# == 0 ]] || { echo "用法：$0" >&2; exit 2; }
for file in "$bt/aapt2" "$bt/aapt" "$bt/d8" "$bt/zipalign" "$bt/apksigner" "$jar"; do
    [[ -f "$file" ]] || { echo "缺少 $file，见 qa/android.md" >&2; exit 1; }
done
mkdir -p artifacts
root="$PWD/artifacts"
work=$(mktemp -d "$root/trial.XXXXXX")
trap 'rm -rf "$work"' EXIT
npm ci --prefix prototype --ignore-scripts --no-audit --prefer-offline
dotnet restore prototype --locked-mode
dotnet publish prototype -c Release --no-restore -o "$work/release"
mkdir "$work/classes" "$work/dex"
javac -encoding UTF-8 --release 11 -classpath "$jar" -d "$work/classes" prototype/android/Trial.java
"$bt/d8" --lib "$jar" --min-api 26 --output "$work/dex" "$work"/classes/game/lonefalcon/trial/*.class
"$bt/aapt2" link -I "$jar" --manifest prototype/android/AndroidManifest.xml --version-name "$version" --version-code "$code" -o "$work/base.apk"
mv "$work/release/wwwroot" "$work/assets"
find "$work/assets" \( -name "*.br" -o -name "*.gz" \) -delete
# Downsample only the published copy. Keep source resolution for future art work.
if command -v sips >/dev/null; then
    for asset in goegap skin; do
        edge=1024
        if [[ "$asset" == goegap ]]; then edge=2048; fi
        sips -Z "$edge" -s formatOptions 90 "$work/assets/art/$asset.jpg" --out "$work/$asset.jpg" >/dev/null
        mv "$work/$asset.jpg" "$work/assets/art/$asset.jpg"
    done
else
    echo "未找到 sips，按原始分辨率打包全景和皮肤纹理。" >&2
fi
grep -Fq "ANDROID　${version}α" "$work/assets/index.html" || { echo "简报与 APK 版本不一致" >&2; exit 1; }
(cd "$work" && zip -q -r base.apk assets && cd dex && zip -q ../base.apk classes.dex)
"$bt/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
key="$root/lone-falcon.debug.keystore"
if [[ ! -f "$key" ]]; then
    (umask 077; keytool -genkeypair -keystore "$key" -alias androiddebugkey -storepass android -keypass android -keyalg RSA -validity 3650 -dname "CN=Falcon Local Trial")
fi
apk="$root/lone-falcon-$version.apk"
"$bt/apksigner" sign --ks "$key" --ks-pass pass:android --out "$apk" "$work/aligned.apk"
"$bt/apksigner" verify --verbose "$apk"
"$bt/aapt" dump badging "$apk" | grep -E '^(package:|launchable-activity:)'
unzip -tq "$apk"
du -h "$apk"
