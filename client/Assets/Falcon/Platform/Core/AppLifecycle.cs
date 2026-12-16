namespace Falcon.Platform
{
    public enum BootStatus { Cold, Initializing, Ready, Failed }

    public sealed class AppLifecycle
    {
        private int _attempt;
        private bool _hidden;
        private bool _audioInterrupted;

        public BootStatus Status { get; private set; }
        public bool NeedsContinue { get; private set; }
        public bool CanPlay => Status == BootStatus.Ready && !_hidden && !NeedsContinue;
        public bool CanPlayAudio => CanPlay && !_audioInterrupted;

        // Zero means there is already an owner for initialization.
        public int Begin()
        {
            if (Status == BootStatus.Initializing || Status == BootStatus.Ready) return 0;
            Status = BootStatus.Initializing;
            return ++_attempt;
        }

        public bool Complete(int attempt, bool success)
        {
            if (Status != BootStatus.Initializing || attempt != _attempt) return false;
            Status = success ? BootStatus.Ready : BootStatus.Failed;
            return true;
        }

        public void OnHidden()
        {
            _hidden = true;
            NeedsContinue = true;
        }

        public void OnShown() => _hidden = false;

        public void Continue()
        {
            if (!_hidden && Status == BootStatus.Ready) NeedsContinue = false;
        }

        public void SetAudioInterrupted(bool interrupted) => _audioInterrupted = interrupted;
    }
}
