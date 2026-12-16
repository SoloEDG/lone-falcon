using Falcon.Platform;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class BootSmokeTests
    {
        [Test]
        public void StartsOnce()
        {
            var app = new AppLifecycle();
            var attempt = app.Begin();
            Assert.That(app.Begin(), Is.Zero);
            Assert.That(app.Complete(attempt, true), Is.True);
            for (var i = 0; i < 2; ++i)
            {
                app.OnHidden();
                app.OnShown();
                app.Continue();
                Assert.That(app.Begin(), Is.Zero);
                Assert.That(app.CanPlay, Is.True);
            }
        }

        [Test]
        public void RetryIgnoresStaleAndRepeatedCallbacks()
        {
            var app = new AppLifecycle();
            var failed = app.Begin();
            app.Complete(failed, false);
            Assert.That(app.Status, Is.EqualTo(BootStatus.Failed));
            var retry = app.Begin();
            Assert.That(app.Complete(failed, true), Is.False);
            Assert.That(app.CanPlay, Is.False);
            Assert.That(app.Complete(retry, true), Is.True);
            Assert.That(app.Complete(retry, false), Is.False);
            Assert.That(app.CanPlay, Is.True);
        }

        [Test]
        public void InitInBackgroundCannotResumeUntilShownAndConfirmed()
        {
            var app = new AppLifecycle();
            var first = app.Begin();
            app.OnHidden();
            app.OnHidden();
            app.Complete(first, true);
            app.Continue();
            Assert.That(app.CanPlay, Is.False);
            app.OnShown();
            app.OnShown();
            Assert.That(app.NeedsContinue, Is.True);
            Assert.That(app.CanPlay, Is.False);
            app.Continue();
            app.OnShown();
            Assert.That(app.CanPlay, Is.True);
        }

        [TestCase(true)]
        [TestCase(false)]
        public void AudioAndForegroundBlocksAreIndependent(bool audioEndsFirst)
        {
            var app = new AppLifecycle();
            app.Complete(app.Begin(), true);
            app.SetAudioInterrupted(true);
            Assert.That(app.CanPlay, Is.True);
            Assert.That(app.CanPlayAudio, Is.False);
            app.OnHidden();
            if (audioEndsFirst) app.SetAudioInterrupted(false);
            app.OnShown();
            Assert.That(app.CanPlayAudio, Is.False);
            app.Continue();
            Assert.That(app.CanPlayAudio, Is.EqualTo(audioEndsFirst));
            app.SetAudioInterrupted(false);
            Assert.That(app.CanPlayAudio, Is.True);
        }
    }
}
