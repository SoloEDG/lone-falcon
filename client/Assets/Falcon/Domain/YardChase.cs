using System;

namespace Falcon.Domain
{
    public enum GuardRole { Patrol, Assault, Sniper, Heavy }

    public sealed partial class Patrol
    {
        const double ScopeTime = 1.65;
        double aimX, aimZ;
        public GuardRole Role { get; }
        public double AimProgress => Alive && SeesPlayer && Role == GuardRole.Sniper
            ? Math.Min(1, Reaction / ScopeTime) : 0;

        internal bool ReadyToFire(double dt, double x, double eye, double z)
        {
            // Snipers must reacquire after each shot. Stepping out of the
            // sight picture or ducking below a parapet breaks the lock.
            if (Role == GuardRole.Sniper)
            {
                if (Cooldown > 0 || !Terrain.Clear(X, 1.4, Z, x, eye * .88, z))
                {
                    Reaction = 0;
                    return false;
                }
                if (Reaction == 0 || Length(x - aimX, z - aimZ) > 2)
                {
                    aimX = x; aimZ = z;
                    Reaction = 0;
                }
            }
            if (Reaction >= (Role == GuardRole.Sniper ? ScopeTime : .6)) return true;
            Reaction += dt;
            return false;
        }

        internal double FireAtPlayer()
        {
            switch (Role)
            {
                case GuardRole.Assault: Cooldown = 1.05; return 14;
                case GuardRole.Sniper: Reaction = 0; Cooldown = 1.1; return 24;
                case GuardRole.Heavy: Cooldown = 2.1; return 18;
                default: Cooldown = 1.35; return 14;
            }
        }

        int pursuitLeg;
        public bool Pursuing => Alive && pursuitLeg > 0;

        internal static Patrol Pursuer(Random random, double x, double z, int side)
        {
            return new Patrol(x, z, side < 0 ? -3 : 1, side < 0 ? -1 : 3, side,
                random, 10.8, side < 0 ? GuardRole.Assault : GuardRole.Patrol)
            {
                pursuitLeg = 1, Yaw = Math.PI, Alert = .55
            };
        }

        // Follow separate lanes from the warehouse corner to the central
        // road. The rifleman stops to cover the assault guard's advance.
        // Without a fresh sighting both sweep the road, never the player's
        // hidden coordinates. The sweep ends well short of the pickup.
        internal bool AdvancePursuit(double dt, bool sees, double x, double eye, double z)
        {
            bool point = Role == GuardRole.Assault;
            if (sees && Length(x - X, z - Z) <= (point ? 8 : 16)) return false;
            if (!hasGoal)
            {
                switch (pursuitLeg)
                {
                    case 1: goalX = X; goalZ = -22; break;
                    case 2: goalX = point ? -1.8 : 2.2; goalZ = -16; break;
                    default: goalX = point ? -1.8 : 2.2; goalZ = 13; break;
                }
                if (!CanWalk(goalX, goalZ))
                {
                    pursuitLeg = 0;
                    Stop();
                    return false;
                }
                pace = point ? 6.4 : 5.5;
                hasGoal = true;
            }
            Reaction = 0;
            Alert = sees ? Math.Min(.95, Alert + dt) : Math.Max(.3, Alert - .4 * dt);
            Walk(dt);
            SeesPlayer = sees && Terrain.Visible(X, 1.52, Z, x, eye, z);
            if (!hasGoal && ++pursuitLeg > 3)
            {
                pursuitLeg = 0;
                memory = 0;
                Stop();
            }
            return true;
        }
    }

    public sealed partial class YardMission
    {
        public const double ChaseWarning = 3;
        public double ChaseTime { get; private set; } = -1;
        public double ChaseX => 9.6;
        public double ChaseZ { get; private set; } = -29;
        bool pursuitSent;

        public int Pursuers
        {
            get
            {
                if (!pursuitSent) return 0;
                int count = 0;
                for (int i = Guards.Length - 2; i < Guards.Length; i++)
                    if (Guards[i].Pursuing) count++;
                return count;
            }
        }

        void AdvanceChase(double dt)
        {
            // A jammed radio cancels air support only. Otherwise the first
            // pair must land before we append the ground team.
            if (!Detected || Phase != YardPhase.Escort ||
                (DropTime >= 0 && Guards.Length < DropGuards)) return;
            if (ChaseTime < 0)
            {
                ChaseTime = 0;
                return;
            }
            ChaseTime += dt;
            if (pursuitSent || ChaseTime + 1e-8 < ChaseWarning) return;
            // If someone reached the spawn during the warning, enter further
            // north along the same road, or wait until it is clear.
            for (double z = -29; z >= -41; z -= 2)
            {
                if (Distance(X - ChaseX, Z - z) < 6) continue;
                if (Occupied(z)) continue;
                ChaseZ = z;
                ChaseTime = Math.Max(ChaseWarning, ChaseTime);
                var team = new Patrol[Guards.Length + 2];
                Array.Copy(Guards, team, Guards.Length);
                team[Guards.Length] = Patrol.Pursuer(random, ChaseX - .9, z, -1);
                team[Guards.Length + 1] = Patrol.Pursuer(random, ChaseX + .9, z, 1);
                Guards = team;
                pursuitSent = true;
                return;
            }

            bool Occupied(double z)
            {
                foreach (var p in Guards)
                    if (p.Alive && Math.Abs(p.X - ChaseX) < 2 && Math.Abs(p.Z - z) < 1.1) return true;
                foreach (var c in Civilians)
                    if (Math.Abs(c.X - ChaseX) < 2 && Math.Abs(c.Z - z) < 1.1) return true;
                return false;
            }
        }
    }
}
