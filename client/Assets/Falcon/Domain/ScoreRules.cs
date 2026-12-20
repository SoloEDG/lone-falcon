using System;

namespace Falcon.Domain
{
    public readonly struct Award
    {
        public readonly int Points, Bounty;
        public readonly string Rank;

        internal Award(int points, string rank, int bounty)
        {
            Points = points;
            Rank = rank;
            Bounty = bounty;
        }
    }

    public static class ScoreRules
    {
        private static readonly string[] Grades = { "C", "B", "A", "S", "SS", "SSS" };

        public static Award Evaluate(bool success, bool third, bool recording, bool everWrong, long ms)
        {
            if (ms < 0) throw new ArgumentOutOfRangeException(nameof(ms));
            if (!success) return new Award(0, "", 0);
            int points = 50, bounty = 1000;
            if (third) { points += 15; bounty += 500; }
            if (recording) { points += 10; bounty += 300; }
            if (ms <= 360000) { points += 10; bounty += 200; }
            if (!everWrong) points += 10;
            if (ms <= 240000) points += 5;
            if (points >= 80) bounty += 500;
            return new Award(points, Grades[points / 10 - 5], bounty);
        }
    }
}
