"""Stage only the offline game assets. No Android bytecode or credentials are copied."""
import json
import re
import shutil
import sys
import zipfile
import wave
import struct
from pathlib import Path

project = Path(sys.argv[1])
source = Path(sys.argv[2])
dest = Path(sys.argv[3])
if not source.exists():
    raise SystemExit(f"找不到游戏资源 {source}")
for name in ("AppScope", "hvigor", "entry"):
    shutil.copytree(project / name, dest / name, ignore=shutil.ignore_patterns(
        "build", "rawfile", "oh_modules", "node_modules", ".*", "*.pem", "*.p12", "*.p7b", "*.cer"))
for name in ("build-profile.json5", "hvigorfile.ts", "oh-package.json5"):
    shutil.copyfile(project / name, dest / name)

# Huawei SDK and community SDK use different supported device families and
# version syntax. Only the throwaway copy changes for OpenHarmony builds.
if len(sys.argv) == 5 and sys.argv[4] == "OpenHarmony":
    profile = dest / "build-profile.json5"
    settings = json.loads(profile.read_text())
    product = settings["app"]["products"][0]
    product.update(runtimeOS="OpenHarmony", compileSdkVersion=20, targetSdkVersion=20,
                   compatibleSdkVersion=12)
    profile.write_text(json.dumps(settings, indent=2))
    manifest = dest / "entry/src/main/module.json5"
    settings = json.loads(manifest.read_text())
    settings["module"]["deviceTypes"] = ["default", "tablet"]
    manifest.write_text(json.dumps(settings, indent=2))

raw = dest / "entry/src/main/resources/rawfile"
game = raw / "game"
game.mkdir(parents=True)
version = json.loads((dest / "AppScope/app.json5").read_text())["app"]["versionName"]
names = set()


def write(name, data):
    if not re.fullmatch(r"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-][A-Za-z0-9._-]*", name):
        raise SystemExit(f"非法资源路径 {name}")
    if not name.endswith((".html", ".js", ".json", ".css", ".wasm", ".glb", ".jpg", ".png", ".wav", ".txt")):
        return
    if name in names:
        raise SystemExit(f"资源重名 {name}")
    if name == "index.html":
        html = data.decode("utf-8")
        html, count = re.subn(r"ANDROID　[0-9.]+α", f"HARMONYOS　{version}α", html)
        if count != 1:
            raise SystemExit("简报版本标识缺失")
        data = html.replace("系统 WebView", "系统 ArkWeb").encode("utf-8")
    file = game / name
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(data)
    names.add(name)


if source.is_dir():
    for file in source.rglob("*"):
        if file.is_file() and not file.is_symlink() and not file.name.startswith("."):
            write(file.relative_to(source).as_posix(), file.read_bytes())
else:
    with zipfile.ZipFile(source) as apk:
        for entry in apk.infolist():
            if entry.filename.startswith("assets/") and not entry.is_dir():
                write(entry.filename[len("assets/"):], apk.read(entry))
required = {"index.html", "style.css", "game.js", "three.js", "sound.js", "art/rescuer.glb",
            "sfx/report0.wav", "_framework/blazor.webassembly.js", "_framework/blazor.boot.json",
            "_framework/dotnet.native.wasm", "_framework/FalconTrial.wasm"}
if not names.issuperset(required):
    raise SystemExit("缺少游戏资源 " + ", ".join(sorted(required - names)))
(raw / "game-files.txt").write_text("\n".join(sorted(names)) + "\n", encoding="utf-8")
# Keep the original Web Audio assets intact. SoundPool cannot seek to an
# onset or automate gain, so bake the same short envelopes once at build time.
direct = raw / "native-audio"
direct.mkdir()
for name in ("compact.wav", "report0.wav", "report1.wav"):
    with wave.open(str(game / "sfx" / name), "rb") as wav:
        if wav.getsampwidth() != 2 or wav.getnchannels() != 1:
            raise SystemExit(f"原生枪声需要 16 位单声道 PCM 音频 {name}")
        hz = wav.getframerate()
        if name == "compact.wav":
            wav.setpos(round(0.012 * hz))
        pcm = bytearray(wav.readframes(wav.getnframes()))
    for start, step, seconds in [(0, 2, 0.0006), (len(pcm) - 2, -2, 0.005)]:
        frames = round(hz * seconds)
        for i in range(frames):
            offset = start + step * i
            value, = struct.unpack_from("<h", pcm, offset)
            struct.pack_into("<h", pcm, offset, round(value * i / frames))
    with wave.open(str(direct / name), "wb") as wav:
        wav.setparams((1, 2, hz, 0, "NONE", "not compressed"))
        wav.writeframes(pcm)
print(f"已准备 {len(names)} 项离线资源")
