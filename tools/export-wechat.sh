#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Read just the identifier. Never execute a project-local environment file.
if [[ -z "${WX_APP_ID:-}" && -f .env ]]; then
    WX_APP_ID="$(sed -n 's/^WX_APP_ID=//p' .env)"
fi
if [[ ! "${WX_APP_ID:-}" =~ ^wx[0-9a-f]{16}$ ]]; then
    echo "请通过 WX_APP_ID 指定一个游戏类目 AppID。" >&2
    exit 2
fi
export WX_APP_ID
if [[ "${TUANJIE_EDITOR:-}" != /*.app/Contents/MacOS/* || ! -x "$TUANJIE_EDITOR" || ! -f "$TUANJIE_EDITOR" ]]; then
    echo "请设置 TUANJIE_EDITOR 为 Mac 团结编辑器 .app/Contents/MacOS 下可执行文件的绝对路径，不能使用 Cowork 或 Hub。" >&2
    exit 2
fi
editor_root="$(cd "$(dirname "$TUANJIE_EDITOR")/../../.." && pwd -P)"
if [[ ! -d "$editor_root/PlaybackEngines/WeixinMiniGameSupport" ]]; then
    echo "选定的团结编辑器缺少 Mini Game Build Support，请在同一版本中添加该模块。" >&2
    exit 2
fi
if [[ $# == 1 && "$1" == --check ]]; then
    echo "AppID 格式、编辑器与本机模块路径检查通过。账号权限需另行核实。"
    exit 0
elif [[ $# != 0 ]]; then
    echo "用法：$0 [--check]" >&2
    exit 2
fi

./tools/check.sh
mkdir -p artifacts
build="$(mktemp -d "$PWD/artifacts/t01.XXXXXXXX")"
echo "本次记录保存至 $build"
# Each run gets its own clean project, package resolution, library and SDK settings.
mkdir "$build/client"
rsync -a --exclude='MiniGameConfig.asset*' client/{Assets,Packages,ProjectSettings} "$build/client/"
"$TUANJIE_EDITOR" -batchmode -quit -projectPath "$build/client" -buildTarget WeixinMiniGame \
    -minigamesubplatform weixin -executeMethod Falcon.Editor.WechatBuild.Export -logFile "$build/export.log"
package="$build/artifacts/wechat/minigame"
node tools/wechat.mjs "$package" | tee "$build/inspection.txt"
(cd "$package" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256) > "$build/manifest.sha256"
echo "在微信开发者工具中导入 $package"
