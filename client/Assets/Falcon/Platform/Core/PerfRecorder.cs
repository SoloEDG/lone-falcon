using System;
using System.Collections.Generic;
using System.Text;

namespace Falcon.Platform
{
    public enum BenchSegment { Move, Focus, Sand, Replay }

    public readonly struct FrameSample
    {
        public readonly int Loop;
        public readonly BenchSegment Segment;
        public readonly double Milliseconds;

        public FrameSample(int loop, BenchSegment segment, double milliseconds)
        {
            Loop = loop;
            Segment = segment;
            Milliseconds = milliseconds;
        }
    }

    public readonly struct FrameReport
    {
        public readonly int Frames;
        public readonly double P95Ms;
        public readonly int Over100Ms;

        internal FrameReport(List<double> values)
        {
            if (values.Count == 0) throw new InvalidOperationException("No frames recorded for this interval.");
            values.Sort();
            Frames = values.Count;
            P95Ms = values[(int)Math.Ceiling(Frames * 0.95) - 1];
            Over100Ms = 0;
            foreach (var ms in values) if (ms > 100) Over100Ms++;
        }
    }

    public sealed class PerfRecorder
    {
        public const int LoopCount = 10;
        public const int LoopMs = 90000;
        private readonly List<FrameSample> _frames = new List<FrameSample>(30000);
        private readonly bool[,] _seen = new bool[LoopCount, 4];
        private double? _previous;
        public IReadOnlyList<FrameSample> Frames => _frames;
        public double ElapsedMs { get; private set; }
        public bool Finished => ElapsedMs >= LoopMs * LoopCount;

        public bool HasFullCoverage
        {
            get
            {
                if (!Finished) return false;
                foreach (var present in _seen) if (!present) return false;
                return true;
            }
        }

        // Stop ticking while hidden. The first foreground tick only sets the new origin.
        public void Suspend() => _previous = null;

        public void Tick(double monotonicMs)
        {
            if (Finished) return;
            if (double.IsNaN(monotonicMs) || double.IsInfinity(monotonicMs) || monotonicMs < 0 ||
                (_previous.HasValue && monotonicMs <= _previous.Value))
                throw new ArgumentOutOfRangeException(nameof(monotonicMs));
            if (_previous.HasValue)
            {
                var delta = monotonicMs - _previous.Value;
                var loop = (int)(ElapsedMs / LoopMs);
                var t = ElapsedMs % LoopMs;
                var segment = t < 30000 ? BenchSegment.Move : t < 60000 ? BenchSegment.Focus :
                    t < 75000 ? BenchSegment.Sand : BenchSegment.Replay;
                _frames.Add(new FrameSample(loop + 1, segment, delta));
                _seen[loop, (int)segment] = true;
                ElapsedMs += delta;
            }
            _previous = monotonicMs;
        }

        // Collect raw intervals while measuring. Allocate and sort only when preparing a report.
        public FrameReport Playable(int? loop = null) => Report(loop, null);
        public FrameReport BySegment(BenchSegment segment, int? loop = null) => Report(loop, segment);

        private FrameReport Report(int? loop, BenchSegment? segment)
        {
            if (loop < 1 || loop > LoopCount) throw new ArgumentOutOfRangeException(nameof(loop));
            var values = new List<double>(loop.HasValue ? _frames.Count / LoopCount : _frames.Count);
            foreach (var frame in _frames)
            {
                if (loop.HasValue && frame.Loop != loop.Value) continue;
                if (segment.HasValue ? frame.Segment != segment.Value : frame.Segment == BenchSegment.Replay) continue;
                values.Add(frame.Milliseconds);
            }
            return new FrameReport(values);
        }

        public string SummaryCsv()
        {
            if (!HasFullCoverage) throw new InvalidOperationException("The benchmark lacks required samples.");
            var csv = new StringBuilder("loop,segment,frames,p95_ms,over_100_ms\n");
            void Add(string loop, string segment, FrameReport report)
            {
                csv.Append(FormattableString.Invariant($"{loop},{segment},{report.Frames},{report.P95Ms:R},{report.Over100Ms}\n"));
            }
            for (var i = 0; i <= LoopCount; ++i)
            {
                var label = i == 0 ? "all" : i.ToString();
                int? loop = i == 0 ? (int?)null : i;
                Add(label, "Playable", Playable(loop));
                foreach (BenchSegment segment in Enum.GetValues(typeof(BenchSegment)))
                    Add(label, segment.ToString(), BySegment(segment, loop));
            }
            return csv.ToString();
        }
    }
}
