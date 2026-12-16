#if UNITY_EDITOR
using System.Linq;
using NUnit.Framework;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace Falcon.Tests
{
    public class BootSceneTests
    {
        [Test]
        public void OnlyTheBootSceneIsPackagedAndItsReceiverResolves()
        {
            const string path = "Assets/Falcon/Scenes/Boot.unity";
            Assert.That(EditorBuildSettings.scenes.Where(scene => scene.enabled)
                .Select(scene => scene.path).ToArray(), Is.EqualTo(new[] { path }));
            var scene = EditorSceneManager.OpenPreviewScene(path);
            try
            {
                var root = scene.GetRootGameObjects().Single(obj => obj.name == "FalconBoot");
                Assert.That(root.activeSelf, Is.True);
                var receiver = root.GetComponents<MonoBehaviour>().Single();
                Assert.That(receiver != null && receiver.enabled, Is.True);
                Assert.That(receiver.GetType().FullName, Is.EqualTo("Falcon.Runtime.FalconBoot"));
                Assert.That(receiver.GetType().GetMethod("OnStorageReply", new[] {typeof(string)}), Is.Not.Null);
            }
            finally
            {
                EditorSceneManager.ClosePreviewScene(scene);
            }
        }
    }
}
#endif
