# T01 微信启动验证

[开发任务](../docs/开发任务.md) · [性能样段](benchmark.md) · [发行核查](../docs/release/checklist.md)

## 2026-12-16 本机核查

| 项目 | 结果 |
|---|---|
| 开发机 | Apple Silicon、16 GB，macOS 26.5.2。盘点时可用空间约 32 GiB，重复导出前复核 |
| 本地测试 | .NET SDK 8.0.423、Node.js 24.18.0。直接编译平台核心和 EditMode 中的纯 C# 用例，JS 在隔离测试环境调用同一份桥接代码 |
| 微信开发者工具 | 已发现 ARM64 版 2.02.2612010。用户已确认登录。无需打开 CLI 服务端口，项目权限待验证 |
| 构建环境 | Tuanjie Cowork 已安装，用户已确认登录。应用目录、Hub 安装记录和 Spotlight 未发现独立编辑器或小游戏模块。实际引擎版本、编辑器导入、生成的包锁、EditMode 场景测试和真机运行均待核验 |
| 账号与设备 | AppID 已本地配置并通过格式校验，游戏类目和成员权限未实测。按用户补充信息，快适配显示“立即申请”，未见授权成功证据。无可用的实际导出、包分析、冷启或性能数据 |

## 构建输入

- 对照[微信安装说明](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/SDKInstaller.html)选择[微信开发者工具稳定版](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。在[团结官方版本列表](https://unity.cn/tuanjie/releases)选择 1.11.3 Apple Silicon，安装编辑器时勾选 [Mini Game Build Support](https://unity.cn/tuanjie/help-center)。本机 Hub 清单中版本为 2022.3.62t20，模块 ID 为 `weixinminigame`。两项合计下载约 7.4 GB，安装约 12.9 GB，不含临时空间及项目缓存。团结 1.11 的微信构建不需要单独勾选 WebGL 模块。用有项目权限的微信账号扫码登录，核实游戏类目 AppID 与公众平台的快适配能力。只在本机提供 AppID，禁止传入 AppSecret、登录票据或上传密钥。
- 工程根为 `client/`。[manifest](../client/Packages/manifest.json) 从[微信官方 SDK](https://github.com/wechat-miniprogram/minigame-tuanjie-transform-sdk/tree/915d4bf4f60ef0cd1c29316a8d67257185d609a7)解析固定提交。首次用选定编辑器打开工程，记录实际版本，审查并保留生成的 ProjectVersion.txt、packages-lock.json 和必要项目设置。在 File → Build Settings 切换到 MiniGame，激活 WeChat 子平台。按[团结微信 SDK 说明](https://docs.unity.cn/cn/tuanjiemanual/1.11/Manual/WechatSDK.html)核对项目实际解析的 SDK 版本与提交，不重复导入资源包。
- 按[锁定的导出模板](https://github.com/wechat-miniprogram/minigame-tuanjie-transform-sdk/blob/915d4bf4f60ef0cd1c29316a8d67257185d609a7/Runtime/wechat-default/project.config.json)检查 `compileType=game`。保留普通 Wasm 和首资源分包。项目的[配置覆盖目录](../client/Assets/WX-WASM-SDK-V2/Editor/template/minigame/)只合并需要改动的 JSON 字段。调试基础库暂取 3.4.9，首次在工具中核实可选状态，设备版本由启动页单独显示。T01 按[图形 API 配置指引](https://docs.unity.cn/cn/tuanjiemanual/1.11/Manual/AutoStreamingDemo.html)先用 WebGL 1、iOS 标准模式、横屏、目标 30 FPS 建立空场景基准。这里的 WebGL 1 指运行时图形 API。最终画质和渲染设置待 T03 实测。
- 当前仅含 Boot 诊断场景和专用测试键。存储测试及空场景性能按钮限技术验证，交付玩家前移出正式启动流程。

## 可复现步骤

1. 在仓库根运行 `./tools/check.sh`，要求恢复锁定依赖、C# 规则及 JS 检查全部成功。脚本不会调用微信上传或发布。它不编译团结编辑器、引擎场景与微信 SDK。
2. 在团结编辑器的 Test Runner 执行全部 EditMode 测试，包含 `BootSceneTests.OnlyTheBootSceneIsPackagedAndItsReceiverResolves`。确认场景唯一、无 Missing Script、消息接收方法存在。编辑器内显示 Editor preview，禁止将其记为微信启动成功。
3. 令 `TUANJIE_EDITOR` 指向 Mac 团结编辑器 `.app/Contents/MacOS/` 下可执行文件的绝对路径。导出脚本优先读环境变量 `WX_APP_ID`，未设置时仅读取仓库根目录已忽略的 `.env` 中同名行，不执行文件。运行 `./tools/export-wechat.sh --check` 检查标识格式、编辑器及 Mac 模块路径，再运行 `./tools/export-wechat.sh` 两次。按[命令行启动说明](https://docs.unity.cn/cn/tuanjiemanual/1.11/Manual/BuildSettingsMiniGame.html)指定 `-minigamesubplatform weixin`。脚本分别在 `artifacts/t01.*/` 中复制全新工程，执行 `Falcon.Editor.WechatBuild.Export`。保留 export.log、inspection.txt、manifest.sha256，核对版本、依赖锁、场景、分包与文件差异。任何一步失败都停止该次验收。手工导出时先将 `WX_APP_ID` 传入编辑器和检查命令的环境，再使用菜单 Falcon → Export T01，先确保输出目录为空，再执行 `node tools/wechat.mjs`。
4. 按[转换与预览说明](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/Transform.html)导入脚本打印的 `minigame/` 目录。核实为小游戏、实际 AppID 一致、合法域名校验开启，未启用本机忽略校验。检查 UnityPlugin 1.3.14、普通分包与主包。用开发者工具的包分析填写 [packages.csv](results/packages.csv)，原始目录字节数只作排查依据。不要手修生成物。若配置冲突或权限未开通，保留报错与构建号。
5. 用扫码预览或体验版在 Android、iPhone 上验证。快适配验收不用“真机调试”。每台无缓存冷启、有缓存冷启、热返回各 3 次。按点击入口到首次可操作计时，填 [boot.csv](results/boot.csv)。每组单独取中位数，冷开参考 10 秒、复访参考 4 秒。热返回单列，失败样本保留原因和日志。不得清除非测试用户数据。

## 场景检查

| 操作 | 必须看到的结果 |
|---|---|
| 首次启动及重复回前台 | 状态 Ready、基础库版本可读，连续切换后只有一个接收者。每次回到前台需点一次 Continue |
| 初始化明确失败与回调延迟 | 失败显示原因，可手动重试。等待超过项目设定的 15 秒时关停本次测试并重进，避免两个请求争用 SDK 回调 |
| 运行 Run storage test | 只对 falcon.probe 写入随机中文文本、回读、删除、确认缺键。显示 PASS 后确认相邻测试键未变。写入结果未知时暂停，不能并发重试 |
| 用可丢弃数据验证异常 | 观察缺键、已存在空串、内容类型不符、读取错误、写入错误的区别。先在隔离 JS 测试中复现，设备未能注入的异常注明未验证 |
| 左右横屏、窗口缩放、失去焦点、系统音频占用 | 核对窗口尺寸和事件计数，Continue 前音频保持阻塞。单独音频中断只改变音频许可。设备实际音效、输入取消、安全区及胶囊避让随对应场景另测 |
| 空场景测量 | 点击 Empty scene 后运行 15 分钟。记录输出、内存告警和中断，按[基准脚本](benchmark.md)核对 |

若设备不支持某个接口或测不到指标，记录失败或缺口，不能补零、伪造回执或据此通过 T01。
