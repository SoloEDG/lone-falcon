#!/bin/bash
# Build in a disposable project so that raw assets, SDK paths and hvigor
# output stay outside the source tree. Signing is a separate deployment step.
set -euo pipefail
cd "$(dirname "$0")/.."
version=0.7.1
source="${HAP_ASSETS:-${HAP_APK:-$PWD/artifacts/lone-falcon-$version.apk}}"
out="${HAP_OUTPUT:-$PWD/artifacts/lone-falcon-$version-unsigned.hap}"
cli="${HAP_CLI_HOME:-$PWD/artifacts/v069/cli}"
hvigor="${HVIGOR_JS:-$cli/node_modules/@ohos/hvigor/bin/hvigor.js}"
if [[ $# -eq 2 && "$1" == "--prepare" ]]; then
    mkdir "$2"
    python3 harmony/stage.py harmony "$source" "$2"
    exit 0
fi
[[ $# == 0 ]] || { echo "用法：$0 [--prepare 新目录]" >&2; exit 2; }
if [[ -n "${DEVECO_SDK_HOME:-}" ]]; then
    [[ -d "$DEVECO_SDK_HOME" ]] || { echo "找不到 DEVECO_SDK_HOME" >&2; exit 1; }
    DEVECO_SDK_HOME=$(cd "$DEVECO_SDK_HOME" && pwd)
    export DEVECO_SDK_HOME
    platform=HarmonyOS
else
    platform=OpenHarmony
    sdk="${OHOS_BASE_SDK_HOME:-${OHOS_SDK_HOME:-$cli/sdk}}"
    for component in ets js toolchains native previewer; do
        [[ -f "$sdk/20/$component/oh-uni-package.json" ]] || {
            echo "请设置 DEVECO_SDK_HOME，或为 OHOS_BASE_SDK_HOME 补齐 API 20 的 $component 组件" >&2
            exit 1
        }
    done
    sdk=$(cd "$sdk" && pwd)
    echo '当前使用 OpenHarmony SDK，构建 default 和 tablet 的未签名测试包。'
fi
[[ -f "$hvigor" ]] || { echo "缺少构建工具，请设置 HAP_CLI_HOME 或 HVIGOR_JS" >&2; exit 1; }
hvigor="$(cd "$(dirname "$hvigor")" && pwd)/$(basename "$hvigor")"
modules="$(cd "$(dirname "$hvigor")/../../.." && pwd)"
mkdir -p artifacts
work=$(mktemp -d "$PWD/artifacts/ark.XXXXXX")
trap 'rm -rf "$work"' EXIT
python3 harmony/stage.py harmony "$source" "$work" "$platform"
export NODE_PATH="$modules:$cli/node_modules${NODE_PATH:+:$NODE_PATH}"
if [[ "$platform" == OpenHarmony ]]; then
    printf 'sdk.dir=%s\n' "$sdk" > "$work/local.properties"
fi
(
    cd "$work"
    node "$hvigor" --mode module -p product=default -p module=entry@default \
        -p buildMode=release assembleHap --no-daemon
)
hap="$work/entry/build/default/outputs/default/entry-default-unsigned.hap"
unzip -tq "$hap"
python3 - "$hap" "$platform" "$version" <<'PY'
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as archive:
    raw = "resources/rawfile/"
    files = archive.read(raw + "game-files.txt").decode().splitlines()
    for name in files:
        archive.getinfo(raw + "game/" + name)
    for name in ("report0", "report1", "compact"):
        entry = archive.getinfo(raw + "native-audio/" + name + ".wav")
        if entry.compress_type != zipfile.ZIP_STORED or entry.file_size <= 44:
            raise SystemExit("SoundPool 需要未压缩且可按文件偏移读取的 WAV")
    archive.getinfo("ets/modules.abc")
    info = json.loads(archive.read("module.json"))
    devices = info["module"]["deviceTypes"]
    required = "phone" if sys.argv[2] == "HarmonyOS" else "default"
    if required not in devices or info["app"]["versionName"] != sys.argv[3]:
        raise SystemExit("设备或版本校验失败")
    if info["module"].get("requestPermissions") or info["module"]["abilities"][0]["orientation"] != "landscape":
        raise SystemExit("离线权限或横屏配置异常")
    print(f'{info["app"]["compileSdkType"]} · {", ".join(devices)} · {len(files)} 个本地文件')
PY
cp "$hap" "$out"
du -h "$out"
