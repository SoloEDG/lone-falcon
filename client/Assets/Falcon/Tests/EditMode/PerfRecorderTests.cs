using System;
using Falcon.Platform;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class PerfRecorderTests
    {
        [Test]
        public void FramesBelongToTheirStartingSegmentEvenWhenTheyCrossBoundaries()
        {
            var run = new PerfRecorder();
            foreach (var ms in new[] {0, 29900, 30001, 60000, 75000, 90000, 90001}) run.Tick(ms);
            Assert.That(run.Frames[1].Segment, Is.EqualTo(BenchSegment.Move));
            Assert.That(run.Frames[1].Milliseconds, Is.EqualTo(101));
            Assert.That(run.Frames[2].Segment, Is.EqualTo(BenchSegment.Focus));
            Assert.That(run.Frames[3].Segment, Is.EqualTo(BenchSegment.Sand));
            Assert.That(run.Frames[4].Segment, Is.EqualTo(BenchSegment.Replay));
            Assert.That(run.Frames[5].Loop, Is.EqualTo(2));
            Assert.That(run.Frames[5].Segment, Is.EqualTo(BenchSegment.Move));
        }

        [Test]
        public void AHiddenPeriodResetsTheClockButPreservesProgress()
        {
            var run = new PerfRecorder();
            run.Tick(531);
            run.Tick(631);
            run.Suspend();
            run.Suspend();
            run.Tick(1000000);
            run.Tick(1000101);
            Assert.That(run.ElapsedMs, Is.EqualTo(201));
            var report = run.Playable();
            Assert.That(report.Frames, Is.EqualTo(2));
            Assert.That(report.Over100Ms, Is.EqualTo(1));
            Assert.That(report.P95Ms, Is.EqualTo(101));
        }

        [Test]
        public void NearestRankUsesAllPlayableFramesAndSeparatesReplay()
        {
            var run = new PerfRecorder();
            run.Tick(0);
            // 60 short frames, then one long frame in each of two segments.
            for (var i = 1; i <= 60; i++) run.Tick(i * 500);
            run.Tick(60000);
            run.Tick(75000);
            for (var i = 1; i <= 5; i++) run.Tick(75000 + i * 3000);
            Assert.That(run.Playable().P95Ms, Is.EqualTo(500));
            Assert.That(run.Playable().Frames, Is.EqualTo(62));
            Assert.That(run.BySegment(BenchSegment.Replay, 1).P95Ms, Is.EqualTo(3000));
            Assert.That(run.HasFullCoverage, Is.False);
        }

        [Test]
        public void ExactlyNineteenOfTwentyAreAtOrBelowThreshold()
        {
            var run = new PerfRecorder();
            for (var i = 0; i < 20; i++) run.Tick(i * 40);
            run.Tick(900);
            Assert.That(run.Playable().P95Ms, Is.EqualTo(40));
        }

        [Test]
        public void TenCompleteLoopsStopCollectionAndDoNotLoseTheFinalFrame()
        {
            var run = new PerfRecorder();
            for (var i = 0; i <= 900000; i += 40) run.Tick(i);
            run.Tick(900100);
            Assert.That(run.Finished, Is.True);
            Assert.That(run.HasFullCoverage, Is.True);
            Assert.That(run.Frames.Count, Is.EqualTo(22500));
            Assert.That(run.Playable().Frames, Is.EqualTo(18750));
            Assert.That(run.Playable(10).Frames, Is.EqualTo(1875));
            Assert.That(run.BySegment(BenchSegment.Replay).Frames, Is.EqualTo(3750));
        }

        [Test]
        public void TimeAloneCannotPassAnIncompleteRun()
        {
            var run = new PerfRecorder();
            run.Tick(0);
            run.Tick(900050);
            Assert.That(run.Finished, Is.True);
            Assert.That(run.HasFullCoverage, Is.False);
            Assert.That(run.Playable().P95Ms, Is.EqualTo(900050));
            Assert.Throws<InvalidOperationException>(() => run.BySegment(BenchSegment.Focus));
        }

        [Test]
        public void ReportsIncludePerLoopDataAndFailClosedWithMissingSamples()
        {
            var run = new PerfRecorder();
            run.Tick(0);
            Assert.Throws<InvalidOperationException>(() => run.SummaryCsv());
            for (var i = 40; i <= 900000; i += 40) run.Tick(i);
            var rows = run.SummaryCsv().Trim().Split('\n');
            Assert.That(rows.Length, Is.EqualTo(1 + (1 + 10) * 5));
            Assert.That(rows[1], Is.EqualTo("all,Playable,18750,40,0"));
            Assert.That(rows[5], Is.EqualTo("all,Replay,3750,40,0"));
            Assert.That(rows[55], Is.EqualTo("10,Replay,375,40,0"));
        }

        [TestCase(0)]
        [TestCase(-1)]
        [TestCase(double.NaN)]
        [TestCase(double.PositiveInfinity)]
        public void InvalidIntervalsAreNeverReportedAsFastFrames(double end)
        {
            var run = new PerfRecorder();
            run.Tick(0);
            Assert.Throws<ArgumentOutOfRangeException>(() => run.Tick(end));
            Assert.That(run.Frames.Count, Is.Zero);
        }
    }
}
