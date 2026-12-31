# 代号孤隼 0.7.1 鸿蒙工程

`EntryAbility` 以横屏启动 ArkWeb，游戏代码和素材从本地安装包导入。宿主按清单提供 `https://falcon.invalid/index.html` 及其子资源，不请求联网权限。存档使用同源 DOM Storage。应用失焦、退到后台或按系统返回键时暂停游戏，回到前台后由玩家继续。

## 在华为手机上调试

1. 在仓库根目录准备 `artifacts/lone-falcon-0.7.1.apk`。如使用其他文件，设置 `HAP_APK`。如已有完整的发布版 `wwwroot`，也可以设置 `HAP_ASSETS`，此选项优先。
2. 运行下面的命令生成包含离线资源的工程。输出目录必须是一个新目录，防止覆盖本地签名配置。

   ```bash
   tools/build-hap.sh --prepare artifacts/falcon-deveco
   ```

3. 用 DevEco Studio 打开 `artifacts/falcon-deveco`，完成工程同步。工程配置为 HarmonyOS 6.0.0（API 20），最低 API 12，面向手机和平板。应用包名为 `game.lonefalcon.trial`。
4. 连接已打开开发者模式、允许调试的手机。在 **File → Project Structure → Project → Signing Configs** 中登录开发者账号，为该包名和设备配置调试签名。可按华为的[自动签名说明](https://developer.huawei.com/consumer/cn/doc/HarmonyOS-Guides/ide-signing-auto/)操作。签名私钥和描述文件只保存在本地。
5. 选中手机，运行 `entry`。进入货场后，检查横屏和三维画面，验证断网冷启动、投掷、开火、切后台暂停、返回后继续，以及重新打开后保留设置。

## 命令行构建

`tools/build-hap.sh` 在临时目录中准备资源并调用 Hvigor，默认输出 `artifacts/lone-falcon-0.7.1-unsigned.hap`。脚本会检查横屏声明、权限、ArkTS 字节码、资源完整性，以及原生播放的三段音效能否按文件偏移直接读取。未签名 HAP 不能直接安装到华为真机，详见[应用签名问答](https://developer.huawei.com/consumer/cn/doc/App/agc-help-releasefaq-0000001110342644/)。

- 配置 `DEVECO_SDK_HOME` 时使用官方 HarmonyOS SDK，目标为 `phone` 和 `tablet`。优先使用这个配置验证华为手机。
- 未配置时使用 OpenHarmony API 20，通过 `OHOS_BASE_SDK_HOME` 指向包含 `20/` 子目录的 SDK 根目录。需要 ets、js、native、previewer、toolchains 五个组件。此配置只在临时副本中使用该 SDK 支持的 `default` 和 `tablet`。它可验证 ArkTS 编译和资源打包，不能作为华为手机发布包或真机验证结果。参阅[华为设备类型说明](https://developer.huawei.com/consumer/en/doc/doccenter-getting-started/module-configuration-file/)。
- `HAP_CLI_HOME` 指向含 `node_modules/@ohos/hvigor` 和 `@ohos/hvigor-ohos-plugin` 的目录。默认使用 `artifacts/v069/cli`，可通过 `HVIGOR_JS` 指定 Hvigor 入口。构建还需要 Node.js、JDK、Python 3 和 unzip。
- 用 `HAP_OUTPUT` 指定其他目标文件，便于分别保留平台产物。

## 本地资源与音频

游戏请求由 [ArkWeb 本地资源拦截](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/web-page-loading/)处理。只有构建清单中的资源会以对应的 MIME 类型交给网页。宿主拒绝外部导航和子页面，关闭文件系统访问。设备上的 ArkWeb 需支持 WebAssembly 和 WebGL 2。

`FalconAudio` 只向页面开放 `ready`、`play`、`stop`。原生音效单独存放在 `rawfile/native-audio`，不会进入网页资源清单。SoundPool 初始化失败时仍可使用游戏的 Web Audio 播放路径。
