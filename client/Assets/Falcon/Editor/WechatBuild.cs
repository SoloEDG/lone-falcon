using System;
using System.IO;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
#if MINIGAME_SUBPLATFORM_WEIXIN
using WeChatWASM;
#endif

namespace Falcon.Editor
{
    public static class WechatBuild
    {
        [MenuItem("Falcon/Export T01")]
        public static void Export()
        {
#if !MINIGAME_SUBPLATFORM_WEIXIN
            throw new BuildFailedException("Activate the WeChat subplatform in MiniGame before exporting.");
#else
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.WeixinMiniGame)
                throw new BuildFailedException("Select WeixinMiniGame as the active target.");
            var appId = Environment.GetEnvironmentVariable("WX_APP_ID") ?? "";
            if (!Regex.IsMatch(appId, @"^wx[0-9a-f]{16}$"))
                throw new BuildFailedException("Set WX_APP_ID to the game AppID.");

            const string boot = "Assets/Falcon/Scenes/Boot.unity";
            if (!AssetDatabase.LoadAssetAtPath<SceneAsset>(boot))
                throw new BuildFailedException("Boot scene is missing.");
            const string output = "../artifacts/wechat";
            var destination = Path.GetFullPath(Path.Combine(Application.dataPath, "..", output));
            if (Directory.Exists(destination) && Directory.GetFileSystemEntries(destination).Length != 0)
                throw new BuildFailedException("T01 requires a new export directory. Archive the previous build first.");
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(boot, true) };
            var config = WXConvertCore.config;
            var project = config.ProjectConf;
            project.Appid = appId;
            project.projectName = "lone-falcon";
            project.relativeDST = output;
            project.DST = destination;
            project.assetLoadType = 1; // SDK: startup data in a normal subpackage.
            project.compressDataPackage = true;
            project.Orientation = WXScreenOritation.Landscape;
            project.needCheckUpdate = false;
            config.SDKOptions.UseFriendRelation = false;
            config.SDKOptions.UseMiniGameChat = false;
            config.SDKOptions.disableMultiTouch = false;
            config.CompileOptions.DevelopBuild = false;
            config.CompileOptions.AutoProfile = false;
            config.CompileOptions.ScriptOnly = false;
            config.CompileOptions.enablePerfAnalysis = false;
            config.CompileOptions.enableIOSPerformancePlus = false;
            config.CompileOptions.enableiOSMetal = false;
            config.CompileOptions.Webgl2 = false;
            EditorUtility.SetDirty(config);
            AssetDatabase.SaveAssets();

            var result = WXConvertCore.DoExport();
            if (result != WXConvertCore.WXExportError.SUCCEED || project.assetLoadType != 1)
                throw new BuildFailedException($"T01 requires an in-package startup bundle. Result: {result}");
#endif
        }
    }
}
