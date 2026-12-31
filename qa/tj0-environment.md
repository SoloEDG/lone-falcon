# TJ0 开发环境核查与基线归档

2026-12-31 · Apple M4 · macOS 26.5.2 arm64 · 16 GiB 内存 · 仓库快照 `13110ef`

**V0.7.1 Web 试玩版能重建，团结三端工程还不能构建。** 当前最先要解决的是磁盘空间。检查开始时系统卷可用约 12.4 GiB，团结编辑器加三端模块按本机清单估计安装后就占 20.58 GiB。现有华为手机可以通过 HDC 通信。Android 实体机、iPhone 微信、签名及平台权限仍需安排。

本轮仅检查环境、运行原型回归、归档与记录。未安装系统工具、修改终端配置、升级工程、登录账号、向手机安装应用或上传构建。完整范围见[迁移计划](../docs/团结引擎与URP三端迁移计划.md)和[任务清单](../docs/团结引擎迁移任务与验收清单.md)。

## 1. 按顺序安装与配置

| 顺序 | 需执行的动作 | 安装完成的判据 |
|---|---|---|
| 1　准备空间 | 建议为本轮预留 **60 GiB 可用空间**，或安排外置 SSD 分担编辑器、工程和缓存。若全放系统盘，按检查时的余量还需腾出约 48 GiB。先保留 APK、签名和本机工具 | 分别检查安装卷、临时目录和项目所在卷。60 GiB 是本项目的工作余量建议，包含后续构建缓存，不是官方最低要求 |
| 2　团结编辑器 | 从[团结官方下载页](https://unity.cn/tuanjie/releases)安装或恢复团结 Hub。登录并核实许可证、三端本地构建资格。先选本机已记录的 **1.11.3 LTS，2022.3.62t20，Apple Silicon** | Hub 中可找到对应编辑器，能从实际可执行文件读取版本。不要把 Hub、Cowork 或其命令行辅助工具设成编辑器 |
| 3　同版三端模块 | 按下方清单勾选 Android、OpenHarmony、Mini Game 三项 Build Support 及子项。建议优先 Mini Game，先排除原微信工程导入风险 | 同一版本的 PlaybackEngines 下能找到 AndroidPlayer、OpenHarmonyPlayer、WeixinMiniGameSupport，且子工具存在并能执行 |
| 4　两套配套工具 | 安装 [DevEco Studio](https://developer.huawei.com/consumer/cn/deveco-studio/) 的 Mac ARM 版及华为手机 SDK。安装或恢复[微信开发者工具稳定版](https://developers.weixin.qq.com/miniprogram/dev/devtools/stable.html)的 Mac ARM64 版 | DevEco 能选中手机 SDK 和设备，微信工具能打开小游戏项目。分别核实签名、账号归属、快适配等授权 |
| 5　配置与预检 | 核对可执行路径和 SDK 位置，在项目专用终端设置 TUANJIE_EDITOR，复跑微信预检。保留现有 .env 与锁定 SDK | 预检退出码 0 只代表 AppID 形式、编辑器和小游戏模块路径检查通过。实际编译、导出及扫码另验 |
| 6　TJ1 才接入 URP | 先在隔离副本复现原 Boot，记录编辑器、包锁和测试结果。再按[官方 URP 安装说明](https://docs.unity.cn/cn/Packages-cn/com.unity.render-pipelines.universal%4014.1/manual/InstallURPIntoAProject.html)用 Package Manager 添加与实际团结版本兼容的 Universal RP，创建 URP Asset 与 Renderer，设置 Graphics 和 Quality | 版本与锁文件可复现，角色、材质和基础场景渲染正常。URP 属于工程依赖，不在 Hub 的平台模块里勾选 |

### 空间估算

从本机 `~/Library/Application Support/TuanjieHub/releases.json` 选取 arm64 的 2022.3.62t20，按模块 ID 汇总，包含清单中的 Android SDK 隐含子项，排除 HMI、iOS、WebGL、IDE、文档与其他平台。结果详见[16 项安装清单与下载域名](results/tj0-2026-12-31/hub-modules.csv)。

| 模块 | 下载 GiB | 安装 GiB | 选择内容 |
|---|---:|---:|---|
| Tuanjie Editor | 4.11 | 4.99 | 1.11.3 arm64 |
| Mini Game Build Support | 2.80 | 7.03 | weixinminigame |
| Android Build Support | 2.84 | 6.96 | Android SDK & NDK Tools、OpenJDK，含 Platform Tools、Build Tools、Command-line Tools、SDK Platforms、NDK |
| OpenHarmony Build Support | 1.81 | 1.60 | OpenHarmony SDK、OpenHarmony OpenJDK、Nodejs |
| **合计，按字节值计算** | **11.55** | **20.58** | 全部下载文件与安装内容同时保留约 **32.13 GiB** |

这是本机 Hub 缓存清单的估算。安装器可能复用下载或分步释放，也可能需要额外解压空间。表中未计 Hub、DevEco、华为 SDK、微信开发者工具、Library、Gradle 和构建中间文件。检查时只挂载了系统卷。不能靠删除现有约 7.3 GiB 的 artifacts 解决空间问题，该目录还包含旧版必需工具和调试签名。

在本机网络环境下，16 个安装资源地址的 HTTP HEAD 均返回 200。团结版本页、DevEco 和微信工具下载页的普通 GET 在跟随跳转后均返回 200。未下载完整安装包。访问成功不代表账号授权、安装和包解析已通过。

## 2. 环境实测与缺口

### 共用环境

| 项目 | 检查结果 | 处理 |
|---|---|---|
| 主机 | M4、16 GiB、macOS 26.5.2。Rosetta 已安装，x86_64 命令可运行 | 无需重复安装 Rosetta |
| 基础工具 | Git 2.50.1，Command Line Tools 已选择，Node.js 24.18.0，npm 11.16.0，Python 3.9.6，Chrome 159.0.8154.113，rsync、zip、unzip 可用 | 已满足本轮原型检查。Android、鸿蒙和微信扫码验证不需要单独安装完整 Xcode 或 iOS Build Support |
| .NET | `~/.dotnet/dotnet` 为 8.0.423，当前 PATH 不直接解析 dotnet。仓库脚本能正确找到它 | 原型可正常构建。不必为本轮额外安装 wasm-tools。新终端需要手动使用 dotnet 时加上本地目录 |
| 团结 | 发现 Hub 版本清单、Cowork 辅助文件及许可缓存。应用目录、用户目录、Spotlight 和可访问的工具路径未找到可启动的 Hub、Cowork 主程序、独立编辑器或 PlaybackEngines | 先在 Hub 确认真实安装位置、激活和模块状态。历史登录、缓存或本地 XML 不能证明仍有有效授权 |
| client | [manifest](../client/Packages/manifest.json) 声明 uGUI、Test Framework 和固定微信 SDK。无 URP 声明、ProjectVersion.txt、packages-lock.json 和 GraphicsSettings.asset | 尚未锁定团结编辑器和 URP 的实测组合。输入系统、中文字体和 GLB 导入工具在 TJ1 做兼容验证，不提前全量安装 |

### Android

**已具备。** `artifacts/android-tools/` 有 Build Tools 34.0.0、API 35 的 android.jar、Platform Tools 37.0.3。项目自带 ADB 可运行。Temurin JDK 17.0.20、javac 和 JAVA_HOME 可用，系统 java_home 未登记全局 JDK。本机原型脚本使用自带工具，已构建并校验签名。

**需要修正。** 当前 ANDROID_HOME 和 ANDROID_SDK_ROOT 同时指向不存在的 `~/.cache/goalgo-build/android-sdk`。声明位于检查时的 `~/.zshrc` 第 28～29 行。`~/.local/bin/adb` 也指向缺失的 `~/Library/Android/sdk/platform-tools/adb`。当前终端无法直接执行 adb、sdkmanager、ndk-build。未发现可用的完整 SDK 及 NDK。

**安装后。** 按[团结 Android 环境指南](https://docs.unity.cn/cn/tuanjiemanual/Manual/android-sdksetup.html)优先使用编辑器自带 SDK、NDK、JDK 和 Gradle，在 External Tools 确认解析到同版 AndroidPlayer。本机候选清单对应 NDK r23b、Build Tools 34、Platforms 33～35 和 JDK 17。以实际安装组合为准。项目专用终端如需 SDK 环境变量，改指存在的完整 SDK，避免与其他项目共用失效配置。无需单独安装 Android Studio 或系统 Gradle，除非后续需要导出工程调试。

**设备和签名。** 项目 ADB 枚举到 0 台设备。待安排入门、中端实体机各一台和可用时段，其中一台可兼测 Android 微信。两份旧 APK 的调试签名一致。先使用并装包测试，旧档演练再使用原匹配签名和高于旧包的版本号。正式发布签名归属待确认。

### 鸿蒙

**已具备。** 仓库本地 `artifacts/v069/cli/` 有 Hvigor 和 hvigor-ohos-plugin 6.20.0。OpenHarmony SDK 6.0.0.47，API 20，ets、js、native、previewer、toolchains 齐全。自带 HDC 3.2.0b 可执行，本次通过 HDC 读取到一台 **华为 TLR-AL00，系统 7.0.0.130，API 26**。仅查询型号和版本，无设备安装或端口转发。

**需要补齐。** 未找到 DevEco Studio 和已配置的华为手机 SDK，DEVECO_SDK_HOME 未设。未发现可用于该项目的有效手机调试签名证据。[当前工程](../harmony/build-profile.json5)的 signingConfigs 为空，目标 SDK 为 6.0.0(20)，最低 5.0.0(12)。现有 HAP 只验证 OpenHarmony default/tablet，不能证明华为手机包可安装。设备 API 26 与现有编译目标 API 20 分开记录。

按[团结鸿蒙模块清单](https://docs.unity.cn/cn/tuanjiemanual/Manual/openharmony-downloadandinstall.html)安装同版支持组件。按[DevEco 调试说明](https://docs.unity.cn/cn/tuanjiemanual/Manual/openharmony-development-deveco.html)选择 **DevEco Studio 5.1.0 Release 或以上**的兼容稳定版，安装支持项目目标的华为手机 SDK，核对 phone 目标、Hvigor、OHPM、HDC 及设备识别。由华为项目成员核对 bundleName、开发者账号、设备授权和调试签名。已有 HDC 可先用于连通性测试。旧脚本仅在需要切换到华为 SDK 时设置 DEVECO_SDK_HOME，新团结工程导出后在 DevEco 独立验收。

### 微信小游戏

**已具备。** [client 的微信 SDK](../client/Packages/manifest.json)固定提交 `915d4bf4f60ef0cd1c29316a8d67257185d609a7`，公开 Git 远端查询成功，锁定提交的 package.json 地址可达。WX_APP_ID 通过项目脚本从本地 .env 读取并通过格式检查。本记录不包含实际标识。未解析编辑器依赖，未验证授权。

**当前阻塞。** [历史启动记录](boot.md)曾记录工具已安装。本次只找到用户数据及旧的系统注册路径，原 `/Applications/wechatwebdevtools.app` 已不存在。现有 WeChat.app 为聊天客户端。TUANJIE_EDITOR 未设置。[只读预检](../tools/export-wechat.sh)退出码 2，停在编辑器路径校验，尚未走到模块校验。

**安装后。** 在团结 MiniGame 平台激活 WeChat 子平台，保留锁定 SDK，先复现原 Boot 的 WebGL 1 和 UnityPlugin 1.3.14。无需为该启动基线另装通用 Web Build Support。实景 URP 再验证 WebGL 2、iOS 运行模式和转换 SDK 兼容性，参见[团结 1.11 小游戏指南](https://docs.unity.cn/cn/tuanjiemanual/1.11/Manual/AutoStreamingDemo.html)。微信管理员须确认游戏类目、AppID 归属、开发与体验权限、快适配已开通及后续资源 HTTPS 域名。无需为手工扫码开启 CLI 服务端口。

## 3. 安装后的检查顺序

在仓库根目录执行下列只读检查。前三条可立即运行。最后两条中的占位路径需取自同一个团结安装目录。不要把占位文字写入终端启动文件。

```sh
"$HOME/.dotnet/dotnet" --version
./artifacts/android-tools/platform-tools/adb devices -l
./artifacts/v069/cli/sdk/20/toolchains/hdc list targets
export TUANJIE_EDITOR="<团结编辑器 .app/Contents/MacOS 下实际可执行文件的绝对路径>"
./tools/export-wechat.sh --check
```

若项目 ADB 或 HDC 后续与 Hub 或 DevEco 自带版本冲突，统一到当前构建目标使用的工具路径。检查输出可能含设备标识，公开记录只保留型号、系统、连接状态和数量。

- **进入 TJ1**　确认存储余量、编辑器可启动和许可有效，原 Boot 与依赖的隔离副本可导入。先跑包括 BootSceneTests 的 EditMode，再接 URP。尚缺的外部权限按平台单列，不影响无关任务。
- **进入 TJ2**　针对各平台分别构建并验证。Android 真机断网启动，鸿蒙签名手机包安装，微信两次干净导出、开发者工具包分析及 Android 和 iPhone 扫码。缺失的端保留待验状态。

## 4. TJ0 各项进度

| 编号 | 本轮结果 | 尚待完成 |
|---|---|---|
| 0.1 源码与产物 | 已归档并校验两代包。V0.7.1 在隔离副本重建成功，V0.7.0 按旧包对照 | 旧版缺少可定位的完整源码快照。若找到原工作区备份再补档 |
| 0.2 行为基线 | 已重跑 118 项 C#、98 项 Node 测试。保存固定输入、巡逻、返程及四类合成档案。Chrome 操作过程保留关键帧截图和日志 | 主路自动化有一次阵亡后超时，复测通过。随机战局的截图与固定种子规则样本分别使用。尚无覆盖所有路线的连续视频 |
| 0.3 工具与设备 | 本机清单、下载可达性和华为手机连通性已核实 | 等待编辑器、平台模块、可用容量、Android 两台及 iPhone 微信测试机的型号与时段 |
| 0.4 外部条件 | 已核对 AppID 格式、微信 SDK 远端和 25 份资源登记 | 登录授权、证书负责人、正式资产使用范围及网络服务配置待确认 |

### 0.1 源码与构建对照

本次开始时 Git 工作区干净，`13110ef6ea0489ca4f8a4f4b19f68d30a256f5f2` 已包含 V0.7.1 的 14 个 Domain 源文件和 63 个前端 JS。保留 [V0.7.0](highway-0.7.0.md) 的货场撤离即结算行为，另记 [V0.7.1](highway-0.7.1.md) 的公路返程后结算。未用当前源码替代旧版。

- [归档清单](results/tj0-2026-12-31/baseline.csv)包含源码压缩包、Git 文件清单、两个版本的 APK、签名伴随文件、未签名 HAP 和 DevEco 工程压缩包。归档副本存于本机 `artifacts/tj0-13110ef.hkUwxr/`，目录被 Git 忽略，未包含 .env、调试私钥或真实用户档案。该目录与原文件位于同一磁盘，尚无异盘备份。
- 通过 apksigner 和 aapt 核实 Android 调试 APK 均为 game.lonefalcon.trial，versionCode 分别 20 和 21，minSdk 26，targetSdk 35，两包 v2、v3 签名有效且签名者相同。APK 摘要与版本记录一致。
- 两个 DevEco 工程与各自 HAP 的 126、132 个游戏文件逐个一致。相对 APK 均只改变 index.html，HAP 含 ArkTS 字节码和三段未压缩的原生音效。两包均为 default/tablet 目标，均未签名。
- 在无 .env 的隔离副本中使用本机已有 Android 工具、离线 npm 缓存及本机 Hvigor 和 OpenHarmony SDK，原 [Android 构建](../tools/build-apk.sh)和[鸿蒙构建](../tools/build-hap.sh)均成功。Android 重建仅使用隔离目录的临时调试签名，未覆盖原包或原密钥，重建包不可用于覆盖用户旧安装。
- 重建 APK 的 138 个条目中，差异为 3 个签名相关条目、FalconTrial.wasm 和 blazor.boot.json。旧包在本次提交前生成，内部版本标识指向父提交 `6322394`。仍取 `13110ef` 的源码，仅在临时对照编译中将 SourceRevisionId 设为原值后，后两项逐字节相同。重建 HAP 的差异也仅这两项，DevEco 预备目录另少手动打包时附带的 README。不能据此宣称两个 APK 整包相同。

### 0.2 规则、输入及存档

- `bash tools/check.sh` 在归档解出的副本中通过，118 项 C# 和 98 项 Node 测试均无失败或跳过。相较 0.7.0 增加 5 项 C# 与 9 项 Node 测试，涵盖首领、车战和返程。[YardCommandTests](../client/Assets/Falcon/Tests/EditMode/YardCommandTests.cs)和[公路测试](road-combat.test.mjs)已纳入。另以 C# 9、.NET Standard 2.1、Release 单独编译 Domain 14 文件和 Platform/Core 3 文件，零警告、零错误。团结编辑器专属测试尚未运行。
- [任务表](results/tj0-2026-12-31/assignments.csv)用种子 113 展开全部 27 种任务。[巡逻记录](results/tj0-2026-12-31/patrol.csv)固定任务 0、13、26，玩家静止，步长 0.05 秒，按每 5 步记录 7 名守卫，从初始状态到 200 步，共 123 组状态。两次独立进程运行得到相同结果。
- [返程记录](results/tj0-2026-12-31/road.csv)保留首帧、每 15 帧和结束帧。种子 2，30 FPS，首领存活，车体 75、轮胎 85，跳过登车，全油门、无手动转向、无刹车、不开火。选择便道在第 865 帧回营，车体余 8，主路在第 722 帧车毁。两次结果相同。其他车况和驾驶策略另测。
- [四类合成测试档](results/tj0-2026-12-31/profile-fixtures.json)调用原 profile.js 创建，保存双槽原串与读取预期。成功样本赏金 2,400，未获奖样本使用 quit 路径，中断样本保留活动局，损坏样本要求主读取失败且可预览完好备份。仅供离线测试。
- 多指固定输入由归档的 [touch-smoke.mjs](../prototype/touch-smoke.mjs)提供。按 800 × 360 视口在左右手布局各验证移动、按下首发、滑出取消、换弹、开镜、姿态、摇杆死区和暂停。浏览器从 APK 解出本地资源，用独立上下文执行。它验证网页交互，不能代替 WebView、ArkWeb、团结原生或微信运行时。

**Chrome 冒烟实测**　[逐次结果](results/tj0-2026-12-31/smoke.csv)共 13 次，12 次成功，1 次超时。按版本和场景去重后 12 组均有成功记录。未将浏览器数据计入真机性能。

| 对照 | 结果 |
|---|---|
| 0.7.0 | 货场西侧零开火、主路交战、驾驶取补给和进货场通过 |
| 0.7.1 | 五人近览及 630 组姿态、左右手触控、车站主街与修理巷、货场西侧、主路复测、命中回放与失败重试、公路往返及车毁重试通过 |
| 0.7.1 主路初测 | 角色阵亡后出现“行动失败”，脚本仍等待已隐藏的射击键，20 秒后在 [yard-smoke.mjs](../prototype/yard-smoke.mjs) 的点击处超时。未改程序，第二次以 86 点生命带两人撤出。浏览器战局未固定巡逻序列，现有证据不能判定为引擎或环境故障。后续让该用例识别失败态并保留输入、任务号与种子 |

### 0.3～0.4 等待外部条件的事项

下表按角色分工，尚未指定实名负责人或测试时段。缺项仅影响对应环节。

| 负责角色 | 核对内容 | 等待期间可以继续 | 解除条件 |
|---|---|---|---|
| 开发环境负责人 | 可用存储、团结 Hub、许可证、三个 Build Support、包解析 | 原型测试、资产和规则核查 | Editor 实际可启动，依赖还原，无错误引用，微信预检退出码 0 |
| Android 测试与签名负责人 | 两档设备、USB 调试、测试时段、调试和发行签名分离 | 构建和签名校验 | ADB 设备状态可用，机型与系统已记录，离线安装和启动完成 |
| 华为项目成员 | 当前手机可调试，待核对开发者账号、项目、bundleName、证书与 Profile | OpenHarmony 未签名校验、HDC 连通性 | 华为手机 SDK 下签名、安装和真机启动通过，发布签名单独验证 |
| 微信管理员与测试成员 | 游戏 AppID 主体、成员、快适配、Android/iPhone 测试安排、资源域名和证书 | 锁定 SDK、原脚本和配置验证 | 双导出、包分析、两系统扫码均有证据。资源下载在 TJ3 单独验收 |
| 美术与发行负责人 | [素材台账](../docs/licenses/assets.csv)与[文件核对表](results/tj0-2026-12-31/asset-audit.csv)覆盖 15 张 JPG、1 个 GLB 与 9 个 WAV | 内部样段按登记用途使用 | portrait.jpg 和 9 个 WAV 仅记录试玩范围，正式发行前补证或替换。当前使用系统字体族，未随包提供独立字体，迁入 URP 界面前核对中文字体可分发范围和缺字 |

尚缺的外部条件不填写为已通过。微信的[启动](results/boot.csv)、[包体](results/packages.csv)及[性能记录](results/p0.csv)仍保留空表，后续由真实导出和真机数据填写。
