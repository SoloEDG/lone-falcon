# 黄沙边境 · 离线 APK 验证

[阶段计划](../docs/APK阶段计划.md)　[开发进度](../docs/开发任务.md)　[微信验证](boot.md)

## 试玩

当前包为 `artifacts/lone-falcon-0.5.1.apk`，包名 `game.lonefalcon.trial`，versionCode 6。仅供本地安装测试，APK 与调试密钥均不入库。横屏，需要支持 WebAssembly、WebGL 2 的系统 WebView。清除应用数据会丢失本机进度。应用无网络权限，Android 壳只向固定本地域提供包内文件。

1. 选「开始行动」。左下摇杆移动，右侧空白处滑动转向。金色标记为目标，地图白箭头为朝向。点姿态键切换站蹲，按住 450 毫秒俯卧，离开低廊再起身。
2. 左侧主街靠近矮墙点「翻越」，右侧修理巷可以匍匐通过。两路都能绕行。靠近修理铺内的录音长按调查。
3. 在候车厅靠近工程师对话，走到后窗开镜。滑动视角让上方指定图案对准中央，出现高亮后点「确认」。两段累计三错可回窗边重试。
4. 回放结束后可以去车站发车，也可以回修理铺接第三人。确认发车后看合影和明细。回基地可升级终端、购买与穿戴外观、看荣誉墙，首胜后可换风沙天气。
5. 默认高清，若设备卡顿可在「设置」或「行动暂停」点「画质 · 高清」切换流畅档，选择会保存在本机。「设置」还支持静音、左右手、低动态和回放长度。中断未结算局后，重开会提示上局中断，不续关、不发奖。

## 构建

验证环境为 macOS ARM64、.NET SDK 8.0.423、Node.js 24.18.0、JDK 17、Android SDK Platform 35、Build Tools 34.0.0。需要 npm、zip 与 unzip。先装好上述工具。已有标准 SDK 时可这样指定路径。

```sh
export ANDROID_BUILD_TOOLS="$ANDROID_HOME/build-tools/34.0.0"
export ANDROID_PLATFORM_JAR="$ANDROID_HOME/platforms/android-35/android.jar"
./tools/check.sh
./tools/build-apk.sh
```

当前工作区直接运行脚本即可，默认查找 `artifacts/android-tools/android-14/` 和 `artifacts/android-tools/android-35/android.jar`。首次构建恢复 npm 与 NuGet 锁定依赖。构建在临时目录编译 C# 到 WebAssembly，输出静态资源、编译 Android Activity，执行对齐、调试签名、APK 完整性和入口检查。必须保留本机 `artifacts/lone-falcon.debug.keystore` 才能覆盖安装同签名的测试包。不得用该密钥发布。旧版 APK 只是阶段快照，当前工作树构建 V0.5.1。

## 安装与回归

在已授权的测试设备上按设备序号安装。工作区的 adb 在 `artifacts/android-tools/platform-tools/adb`。签名冲突时保留原数据，勿自动卸载。

```sh
adb devices
adb -s "$SERIAL" install -r artifacts/lone-falcon-0.5.1.apk
adb -s "$SERIAL" shell am start -W -n game.lonefalcon.trial/.Trial
```

桌面端需有 Chrome。在构建后执行下列命令。脚本读取 APK 内真实资源，以本地请求拦截还原同源加载，使用键盘移动、指针瞄准和触控操作，输出截图到 `artifacts/`。这些测试不加载 Android Activity。

```sh
node prototype/smoke.mjs artifacts/lone-falcon-0.5.1.apk
node prototype/smoke.mjs artifacts/lone-falcon-0.5.1.apk --alley
```

## 2026-12-18 实测记录

V0.5.1 α 为 14,384,031 字节，使用 v2 和 v3 调试签名。SHA-256 为 `45c18019b72f991ad2429420e1f144d27ab0a48aefbb90130ed856ab5452dc9a`。

旧版 V0.5 α 为 2,483,125 字节，调试签名 v2、v3 均通过。SHA-256 为 `cdee50b4de7f86bb34233d93d79d01ffe2808fbc83830b16a5a35cbe36c86fc3`。重新构建时因签名和文件时间可能产生不同摘要。

| 环境 | 已核对 | 证据 |
|---|---|---|
| 本地独立测试 | 38 项 C#、42 项 Node.js，零失败和跳过。含两个路线入口、8 个状态组合、10 个固定评分样例、112 组边界、三局账目及存储故障 | `artifacts/check.log` |
| Android 15 ARM64 模拟器，WebView 124.0.6367.219，1440 × 720 | 逐次安装 V0.1 至 V0.5。早期包验证俯卧、开镜和首段确认。V0.4 强退后 V0.5 识别中断。最终包覆盖安装、横屏启动、摇杆移动、退后台再返回暂停页 | `artifacts/android-{intro,play,return}.png`、`artifacts/v05resume.png` |
| V0.5.1 包内资源，桌面 Chrome | 主街翻越、两段匹配、跳过回放、取消后发车，两人无录音。修理巷俯卧、提前取录音、自然回放、接第三人、三人结局，左手、静音、低动态、流畅档。两条路线都测了升级、重载保留和风沙切换 | `artifacts/result.png`、`artifacts/alley-result.png`、`artifacts/alley-sand.png` |

## V0.5.1 同机位抽查

2026-12-18，Android 15 ARM64 临时模拟器，1440 × 720，SwiftShader 软件渲染。安装 V0.5，进入关卡后强退，再以 `adb install --no-incremental -r` 覆盖安装 V0.5.1，正确提示“上局已中断”。返回简报，开始行动。另测设置切换、暂停继续、摇杆、蹲下与开镜。保留 `artifacts/android050-ref.png` 和 `artifacts/android051-{upgrade,menu,play,move,crouch,scope,fast2}.png`。整条任务链的证据来自桌面 Chrome 离线运行包内资源。

固定出生点，等界面稳定后重置 `adb shell dumpsys gfxinfo game.lonefalcon.trial reset`，等待约 10 秒读取 `framestats`。下表为同轮连续抽查。统计对象是 Android 应用窗口，含 WebView 合成。不能据此推算实体手机游戏帧率。

| 构建与画质 | 窗口累计绘制帧 | 窗口 P95 | 本地原始数据 |
|---|---:|---:|---|
| V0.5 | 215 | 150 ms | `artifacts/emu050-hd.txt` |
| V0.5.1 高清 | 52 | 750 ms | `artifacts/emu051-hd2.txt` |
| V0.5.1 流畅 | 82 | 450 ms | `artifacts/emu051-fast2.txt` |

V0.5.1 两档均存在明显卡顿。独立冷启动命令返回的 Activity TotalTime 为 V0.5 497 ms、V0.5.1 516 ms，未计入整个场景可操作前的等待。V0.5.1 流畅档开镜时应用进程 PSS 单次约 82 MiB，不含独立 WebView 渲染进程，不能作为峰值。两台实体机的 900 秒连续采集、真实首帧和峰值仍待测，详见[采样基准](benchmark.md)。

## 边界与尚缺证据

- 规则用 `client/Assets/Falcon/Domain` 的纯 C# 源码。临时安卓端用 `prototype/` 的 Java WebView、Blazor WebAssembly、Three.js 和 JS 输入表现。商店和双槽本地测试档仅在验证端实现，坏档会停止写入，尚未实现 T10 的损坏槽回退、完整事务回执和微信用户隔离。
- 当前是约 31 米长的[写实美术样段](../docs/首关写实美术方案.md)，自动走通约十几至几十秒。缺少正式场景尺度、独立高精角色、动作捕捉、完整镜头与配音、分轨混音及触控安全区校准。未验证真实手机帧率、内存、发热、双指手感、8 组外观或外部试玩。
- 模拟器按本次测试临时创建，测试完成后回收。没有真实手机连接。微信包、开发工具包分析及 Android 和 iOS 微信实测仍按 T01.4～T03 独立推进。禁止把本页数据写成微信验收结果。
