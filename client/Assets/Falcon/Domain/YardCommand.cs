using System;

namespace Falcon.Domain
{
    public sealed partial class Patrol
    {
        internal bool Embarked { get; private set; }
        (double x, double z)[] escape;
        int leg;
        double boarding;
        public bool Retreating => Alive && escape != null;

        // Farthest reachable join on the covered lane, then the north side
        // of the command vehicle. Only commit after testing every segment.
        internal void Withdraw()
        {
            var path = new (double x, double z)[] {
                (1, 0), (-3.4, 1.5), (-9, 4), (-13, 5.3), (-20.2, 6.1), (-24.15, 9.96)
            };
            for (int i = path.Length - 1; i >= 0; i--)
            {
                if (!CanWalk(path[i].x, path[i].z)) continue;
                for (int k = i + 1; k < path.Length; k++)
                    if (!Segment(path[k - 1].x, path[k - 1].z, path[k].x, path[k].z)) return;
                Stop();
                action = Action.None;
                SeesPlayer = Supporting = false;
                Reaction = settle = 0;
                escape = path;
                leg = i;
                return;
            }
        }

        internal void RunForTruck(double dt)
        {
            if (leg == escape.Length)
            {
                Yaw = Math.PI;
                Walking = false;
                boarding += dt;
                if (boarding >= .74) Embarked = true;
                return;
            }
            var target = escape[leg];
            double dx = target.x - X, dz = target.z - Z, gap = Length(dx, dz);
            double delta = Math.Atan2(dx, -dz) - Yaw;
            double turn = Math.Atan2(Math.Sin(delta), Math.Cos(delta));
            Yaw += Math.Max(-5 * dt, Math.Min(5 * dt, turn));
            if (Math.Abs(turn) > .88) { Walking = false; return; }
            speed = Math.Min(3.85, speed + 6 * dt);
            double s = Math.Min(1, speed * dt / Math.Max(.001, gap));
            X += dx * s; Z += dz * s; Walking = true;
            if (s >= 1) leg++;
        }
    }

    public sealed partial class YardMission
    {
        public const int CommandBonus = 150;
        public int Commander { get; private set; }
        int leftWing, rightWing;
        bool ordered;
        int highwayShots;
        Patrol Chief => Guards[Commander];
        public bool ChiefEscaped => Chief.Embarked;
        public bool ChiefRunning => Chief.Retreating;
        public bool ChiefDown => !Chief.Alive && !ChiefEscaped;

        void AssignDetail()
        {
            // Reuse two assault slots. Air support and pursuit still have
            // their normal reserve slots and the mobile actor cap stays 11.
            leftWing = Array.FindIndex(Guards, p => p.Role == GuardRole.Assault);
            rightWing = Array.FindLastIndex(Guards, p => p.Role == GuardRole.Assault);
            Guards[leftWing] = new Patrol(-12.4, 4.75, -13.8, -8.4, 1, random, 5, GuardRole.Assault);
            Guards[rightWing] = new Patrol(-3, 3.35, -7, -2, -1, random, 3.5, GuardRole.Assault);
        }

        void CommandDetail()
        {
            if (!Chief.Alive || Chief.Retreating) return;
            var west = Guards[leftWing];
            var east = Guards[rightWing];
            // Communicate only a contact or a hit. Hidden players aren't
            // continuously tracked by the commander's escorts.
            if (!ordered && (Chief.Hits > 0 || (Chief.SeesPlayer && Chief.Alert >= .9)))
            {
                ordered = true;
                Dispatch(west);
                Dispatch(east);
                Calls++;
                LastCaller = Commander;
            }
            if (Chief.Hits >= 2 || (Detected && !west.Alive && !east.Alive))
                Chief.Withdraw();

            void Dispatch(Patrol p)
            {
                if (!p.Alive || p.Committed || p.SeesPlayer) return;
                p.Terrain = Terrain;
                p.Investigate(X, Z, support: true);
                p.Flank(Chief.X, Chief.Z);
            }
        }

        // Restore the frozen scoring inputs only. The road owns passengers,
        // vehicle physics and the eventual hand-off to CompleteDrive.
        public bool ResumeDrive(bool detected, bool wounded, bool collected, bool chiefDown, int shots)
        {
            if (shots < 0 || Phase != YardPhase.Infiltrate || relayClaimed || TaskDone || Shots != 0)
                return false;
            relayClaimed = true;
            X = 0;
            Z = YardMap.ExitZ;
            Civilians[0].RestoreAtGate(-1.2);
            Civilians[1].RestoreAtGate(1.2);
            Detected = detected;
            Wounded = wounded;
            TaskDone = collected;
            if (chiefDown) Chief.Hit(true);
            Shots = shots;
            Phase = YardPhase.Extracting;
            return true;
        }

        // Reaching the yard exit is only a hand-off. The pending mission
        // has no payable result and is frozen until the convoy arrives.
        public bool CompleteDrive(bool safe, int shots)
        {
            if (Phase != YardPhase.Extracting || shots < 0) return false;
            highwayShots = shots;
            Phase = safe ? YardPhase.Safe : YardPhase.Failed;
            return true;
        }
    }
}
