using System;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Falcon.Platform;
using UnityEngine;
using UnityEngine.Scripting;
#if MINIGAME_SUBPLATFORM_WEIXIN
using WeChatWASM;
#endif

namespace Falcon.Runtime
{
    [DisallowMultipleComponent]
    public sealed class FalconBoot : MonoBehaviour
    {
        [DllImport("__Internal")]
        private static extern void FalconStorage(int id, string action, string key, string value);

        private static FalconBoot _owner;
        private readonly AppLifecycle _app = new AppLifecycle();
        private WechatStore _store;
        private Task<bool> _probe;
#if MINIGAME_SUBPLATFORM_WEIXIN
        private bool _subscribed;
#endif
        private int _attempt;
        private double _deadline;
        private bool _restartRequired;
        private string _details = "Editor preview / run the exported game in WeChat";
        private string _storage = "Not tested";
        private int _layoutEvents;
        private int _memoryWarnings;
        private PerfRecorder _baseline;
        private string _baselineLabel = "Empty scene / 15 min";
        private int _lastSecond;
        private GUIStyle _label;
        private GUIStyle _button;

        private void Awake()
        {
            if (_owner != null)
            {
                Destroy(gameObject);
                return;
            }
            _owner = this;
            DontDestroyOnLoad(gameObject);
            Application.targetFrameRate = 30;
            var camera = gameObject.AddComponent<Camera>();
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = new Color32(15, 25, 34, 255);
            camera.cullingMask = 0;
            camera.depth = -100;
#if MINIGAME_SUBPLATFORM_WEIXIN && !UNITY_EDITOR
            _store = new WechatStore(FalconStorage);
            Initialize();
#endif
        }

        private void OnDestroy()
        {
            if (_owner != this) return;
            _owner = null;
#if MINIGAME_SUBPLATFORM_WEIXIN
            if (_subscribed) Unsubscribe();
#endif
        }

#if MINIGAME_SUBPLATFORM_WEIXIN
        private void Initialize()
        {
            var attempt = _app.Begin();
            if (attempt == 0) return;
            _attempt = attempt;
            _deadline = Time.realtimeSinceStartupAsDouble + 15;
            _details = "Waiting for SDK";
            try { WX.InitSDK(code => Initialized(attempt, code)); }
            catch (Exception e)
            {
                if (_app.Complete(attempt, false)) _details = "Init failed / " + e.GetType().Name;
            }
        }

        private void Initialized(int attempt, int code)
        {
            if (_owner != this || !_app.Complete(attempt, code == 200)) return;
            if (code != 200)
            {
                _details = "SDK error " + code;
                return;
            }
            try
            {
                _subscribed = true;
                WX.OnHide(Hide);
                WX.OnShow(Show);
                WX.OnAudioInterruptionBegin(AudioBegin);
                WX.OnAudioInterruptionEnd(AudioEnd);
                WX.OnWindowResize(Resize);
                WX.OnDeviceOrientationChange(Rotate);
                WX.OnMemoryWarning(MemoryWarning);
                _details = "Base library " + WX.GetAppBaseInfo().SDKVersion;
            }
            catch (Exception e)
            {
                _restartRequired = true;
                _details = "Platform unavailable / " + e.GetType().Name;
            }
        }

        private void Unsubscribe()
        {
            WX.OffHide(Hide);
            WX.OffShow(Show);
            WX.OffAudioInterruptionBegin(AudioBegin);
            WX.OffAudioInterruptionEnd(AudioEnd);
            WX.OffWindowResize(Resize);
            WX.OffDeviceOrientationChange(Rotate);
            WX.OffMemoryWarning(MemoryWarning);
        }

        private void Hide(GeneralCallbackResult _)
        {
            _app.OnHidden();
            _baseline?.Suspend();
        }
        private void Show(OnShowListenerResult _) => _app.OnShown();
        private void AudioBegin(GeneralCallbackResult _) => _app.SetAudioInterrupted(true);
        private void AudioEnd(GeneralCallbackResult _) => _app.SetAudioInterrupted(false);
        private void Rotate(OnDeviceOrientationChangeListenerResult _) => _layoutEvents++;
        private void Resize(OnWindowResizeListenerResult _) => _layoutEvents++;
        private void MemoryWarning(OnMemoryWarningListenerResult _) => _memoryWarnings++;
#endif

        [Preserve]
        public void OnStorageReply(string json)
        {
            if (_store == null || _restartRequired) return;
            try { _store.Receive(JsonUtility.FromJson<StorageReply>(json)); }
            catch (ArgumentException) { _storage = "Invalid reply"; _restartRequired = true; }
        }

        private void Update()
        {
            if (_owner != this || _restartRequired) return;
            if (_baseline != null && _app.CanPlay) SampleBaseline();
            var expired = Time.realtimeSinceStartupAsDouble >= _deadline;
            if (_app.Status == BootStatus.Initializing && expired)
            {
                _app.Complete(_attempt, false);
                _details = "SDK timeout";
                // The SDK owns one callback slot. Never overlap an unresolved initialization.
                _restartRequired = true;
            }
            if (_probe == null) return;
            if (_probe.IsCompleted)
            {
                _storage = _probe.Status == TaskStatus.RanToCompletion && _probe.Result ? "PASS" : "FAIL";
                _probe = null;
            }
            else if (expired && _app.CanPlay)
            {
                _storage = "Write state unknown";
                _restartRequired = true;
            }
        }

        private void SampleBaseline()
        {
            _baseline.Tick(Time.realtimeSinceStartupAsDouble * 1000);
            var second = (int)(_baseline.ElapsedMs / 1000);
            if (second == _lastSecond) return;
            _lastSecond = second;
            _baselineLabel = $"Empty scene    /    {second} of 900 s";
            if (!_baseline.Finished) return;
            if (_baseline.HasFullCoverage)
            {
                var report = _baseline.Playable();
                _baselineLabel = $"Empty P95 {report.P95Ms:F1} ms";
                Debug.Log("T01 empty scene only\n" + _baseline.SummaryCsv());
            }
            else _baselineLabel = "Incomplete sample";
            _baseline = null;
        }

        private void OnGUI()
        {
            if (_owner != this) return;
            var scale = Mathf.Min(Screen.width / 800f, Screen.height / 420f);
            var matrix = GUI.matrix;
            GUI.matrix = Matrix4x4.TRS(new Vector3(Screen.width / 2f, Screen.height / 2f, 0),
                Quaternion.identity, new Vector3(scale, scale, 1));
            var label = _label ??= new GUIStyle(GUI.skin.label) { fontSize = 21, alignment = TextAnchor.MiddleLeft };
            var button = _button ??= new GUIStyle(GUI.skin.button) { fontSize = 20 };
            if (_baseline != null && _app.CanPlay)
            {
                GUI.Label(new Rect(-160, -20, 340, 40), _baselineLabel, label);
                GUI.matrix = matrix;
                return;
            }
            var originalColor = GUI.contentColor;
            GUI.contentColor = new Color32(119, 230, 199, 255);
            GUI.Label(new Rect(-285, -160, 570, 36), "LONE FALCON     /     T01     /     " + _app.Status, label);
            GUI.contentColor = Color.white;
            GUI.Label(new Rect(-285, -108, 570, 36), _details, label);
            GUI.Label(new Rect(-285, -68, 570, 36), $"Window {Screen.width} x {Screen.height}    Layout events {_layoutEvents}", label);
            GUI.Label(new Rect(-285, -28, 570, 36), $"Audio allowed {_app.CanPlayAudio}    Memory warnings {_memoryWarnings}", label);
            GUI.Label(new Rect(-285, 12, 570, 36), "Storage    /    " + _storage, label);
            var action = new Rect(-285, 84, 570, 58);
            if (_restartRequired) GUI.Label(action, "Stop test and reopen the game", label);
#if MINIGAME_SUBPLATFORM_WEIXIN
            else if (_app.Status == BootStatus.Failed)
            {
                if (GUI.Button(action, "Retry initialization", button)) Initialize();
            }
#endif
            else if (_app.Status == BootStatus.Ready && _app.NeedsContinue)
            {
                if (GUI.Button(action, "Continue", button)) _app.Continue();
            }
            else if (_app.CanPlay && _probe == null)
            {
                if (GUI.Button(new Rect(-285, 84, 270, 58), "Run storage test", button))
                {
                    _deadline = Time.realtimeSinceStartupAsDouble + 15;
                    _storage = "Running";
                    _probe = _store.ProbeAsync();
                }
                else if (GUI.Button(new Rect(15, 84, 270, 58), _baselineLabel, button))
                {
                    _lastSecond = -1;
                    _baseline = new PerfRecorder();
                }
            }
            GUI.contentColor = originalColor;
            GUI.matrix = matrix;
        }
    }
}
