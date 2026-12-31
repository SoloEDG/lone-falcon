using System;

namespace Falcon.Domain
{
    // The briefing chooses once. Revisiting settings or opening the map
    // must not reroll an assignment or change an already collected reward.
    public enum YardTask { Radio, Armour, Decoy }

    public sealed partial class YardMission
    {
        public const int TaskBonus = 100;
        public YardTask Task { get; }
        public double TaskX { get; }
        public double TaskZ { get; }
        public double RescueZ { get; }
        public bool TaskDone { get; private set; }
        public int Plates { get; private set; }
        public bool Jammed => TaskDone && Task == YardTask.Radio && DropTime < 0;
        public int Lures { get; private set; } = 1;
        public bool AtTask => Active && !TaskDone && Distance(X - TaskX, Z - TaskZ) <= 2.45 &&
            Terrain.Clear(X, Eye, Z, TaskX, .48, TaskZ);

        // Three warehouse bays, three supply sites, three optional tasks.
        // A separate code leaves the patrol random stream independent of the briefing.
        static (double x, double z) Site(int code)
        {
            if (code < 0 || code >= 27) throw new ArgumentOutOfRangeException(nameof(code));
            switch (code / 3 % 3)
            {
                case 0: return (-19.2, 29.35);
                case 1: return (12.6, 23.5);
                default: return (-10.8, 14.55);
            }
        }

        bool PlayerCanStand(double x, double z) => Terrain.Free(x, z) &&
            (TaskDone || Math.Abs(x - TaskX) > .84 || Math.Abs(z - TaskZ) > .7);

        // Equipment is claimed once on entry from the wind farm. It does
        // not consume the optional supply cache or count towards its bounty.
        bool relayClaimed;
        public bool RelaySupply(bool armour, bool roadWound = false)
        {
            if (relayClaimed || Phase != YardPhase.Infiltrate || TaskDone) return false;
            relayClaimed = true;
            Wounded |= roadWound;
            AssignDetail();
            if (armour) Plates++;
            else Lures++;
            return true;
        }

        public bool Collect()
        {
            if (!AtTask) return false;
            TaskDone = true;
            if (Task == YardTask.Armour) Plates += 2;
            if (Task == YardTask.Decoy) Lures++;
            return true;
        }

        void ReceiveHit(double damage)
        {
            sinceDamage = 0;
            if (Plates > 0) { Plates--; return; }
            Wounded = true;
            Health = Math.Max(0, Health - damage);
        }
    }
}
