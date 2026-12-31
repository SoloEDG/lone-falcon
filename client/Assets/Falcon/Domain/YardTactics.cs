using System;

namespace Falcon.Domain
{
    public sealed partial class Patrol
    {
        // A cover run visits a visible corner twice, with a stop behind the
        // solid between visits. A flank can also route around one corner.
        enum Action { None, ToEdge, Hide, Wait, Peek, RoundCorner, Flank }
        Action action;
        double coverX, coverZ, edgeX, edgeZ, settle, coverDelay;
        public bool TakingCover => Alive && (action == Action.ToEdge || action == Action.Hide ||
            action == Action.Wait || action == Action.Peek);
        public bool Flanking => Alive && (action == Action.RoundCorner || action == Action.Flank);
        internal bool Committed => action != Action.None || settle > 0;

        static double Length(double x, double z) => Math.Sqrt(x * x + z * z);

        void RunTo(Action next, double x, double z)
        {
            action = next;
            pace = Flanking ? 3.4 : 3.1;
            goalX = x; goalZ = z;
            hasGoal = true;
            pause = 0;
            Reaction = 0;
        }

        // Constrain tactical detours to the fighting area. The outer service
        // lane, warehouse interior and southern pickup are never destinations.
        static bool Inside(double x, double z) =>
            x >= -11.8 && x <= 22 && z >= -22.4 && z <= 13.25;

        bool Segment(double x, double z, double tx, double tz) =>
            Terrain.Clear(x, .52, z, tx, .52, tz, Radius);

        // Only evaluate on a new firing opportunity. Probe the two ends of
        // each nearby solid's far faces for both shelter and a shot around it.
        internal void SeekCover(double eye)
        {
            if (coverDelay > 0 || Length(X - lastX, Z - lastZ) < 6) return;
            coverDelay = 3;
            var walls = Terrain.Solids;
            double best = 8.5;
            for (int i = 0; i < walls.GetLength(0); i++)
            {
                double cx = walls[i, 0], cz = walls[i, 1], w = walls[i, 2] / 2, d = walls[i, 3] / 2;
                if (walls[i, 4] < 1.55 || Math.Abs(cx - X) > w + 9 || Math.Abs(cz - Z) > d + 9) continue;
                for (int side = -1; side <= 1; side += 2)
                {
                    double sx = cx < lastX ? -1 : 1, sz = cz < lastZ ? -1 : 1;
                    double x = cx + sx * (w + .65), z = cz + sz * (d + .65);
                    Check(x, cz + side * (d - .75), x, cz + side * (d + .95));
                    Check(cx + side * (w - .75), z, cx + side * (w + .95), z);
                }
            }
            if (best >= 8.5) return;
            memory = 5;
            RunTo(Action.ToEdge, edgeX, edgeZ);

            void Check(double hx, double hz, double px, double pz)
            {
                double length = Length(px - X, pz - Z);
                if (length >= best || !Inside(hx, hz) || !Inside(px, pz) ||
                    Length(px - lastX, pz - lastZ) < 3.5 || !CanWalk(px, pz) ||
                    !Segment(px, pz, hx, hz) || Terrain.Clear(hx, 1.52, hz, lastX, eye, lastZ) ||
                    !Terrain.Clear(px, 1.4, pz, lastX, eye * .88, lastZ, .08)) return;
                best = length;
                coverX = hx; coverZ = hz;
                edgeX = px; edgeZ = pz;
            }
        }

        // On a report, prefer a diagonal route that opens a second angle
        // on the reported position. A single cargo corner can break a blocked
        // segment in two. No world scan or allocation is needed while moving.
        internal void Flank(double allyX, double allyZ)
        {
            double dx = lastX - X, dz = lastZ - Z;
            double distance = Length(dx, dz);
            if (distance < 5) return;
            dx /= distance; dz /= distance;
            double advance = Math.Min(7, distance - 3);
            double best = double.PositiveInfinity;
            bool bend = false;
            for (int i = 0; i < 4; i++)
            {
                double side = (i % 2 == 0 ? 1 : -1) * (i < 2 ? 4.6 : 3.2);
                double x = X + dx * advance + dz * side;
                double z = Z + dz * advance - dx * side;
                if (!Inside(x, z) || !Terrain.Free(x, z, Radius)) continue;
                double length = Route(x, z, out double bx, out double bz);
                if (length > 11) continue;
                // Lower cost for a different sightline from the caller.
                double span = Length(x - lastX, z - lastZ);
                double angle = Math.Abs((x - lastX) * (allyZ - lastZ) - (z - lastZ) * (allyX - lastX)) /
                    (span * Math.Max(.1, Length(allyX - lastX, allyZ - lastZ)));
                double score = length * .3 + span - 4 * angle;
                if (!Terrain.Clear(x, 1.52, z, lastX, 1.4, lastZ)) score += 6;
                if (score >= best) continue;
                best = score;
                edgeX = bx; edgeZ = bz;
                bend = bx != x || bz != z;
                coverX = x; coverZ = z;
            }
            if (double.IsPositiveInfinity(best)) return; // ordinary investigation
            RunTo(bend ? Action.RoundCorner : Action.Flank, edgeX, edgeZ);
            pause = .3;
        }

        double Route(double x, double z, out double bx, out double bz)
        {
            bx = x; bz = z;
            if (CanWalk(x, z)) return Length(x - X, z - Z);
            double best = double.PositiveInfinity;
            var walls = Terrain.Solids;
            for (int i = 0; i < walls.GetLength(0); i++)
            {
                if (walls[i, 4] == 0) continue;
                for (int corner = 0; corner < 4; corner++)
                {
                    double cx = walls[i, 0] + ((corner & 1) == 0 ? -1 : 1) * (walls[i, 2] / 2 + .65);
                    double cz = walls[i, 1] + ((corner & 2) == 0 ? -1 : 1) * (walls[i, 3] / 2 + .65);
                    if (!Inside(cx, cz)) continue;
                    double cost = Length(cx - X, cz - Z) + Length(cx - x, cz - z);
                    if (cost > 11 || cost >= best || !CanWalk(cx, cz) || !Segment(cx, cz, x, z)) continue;
                    best = cost; bx = cx; bz = cz;
                }
            }
            return best;
        }

        // Finish a committed move without firing. The report is refreshed
        // only with direct sight. On arrival the usual reaction window applies.
        internal void Manoeuvre(double dt, bool sees, double x, double eye, double z)
        {
            Walking = false;
            Reaction = 0;
            if (settle > 0)
            {
                settle = Math.Max(0, settle - dt);
                return;
            }
            if (sees)
            {
                lastX = x; lastZ = z;
                memory = 3.4;
            }
            else memory = Math.Max(0, memory - dt);
            if (pause > 0) pause = Math.Max(0, pause - dt);
            else if (hasGoal) Walk(dt);
            SeesPlayer = sees && Terrain.Visible(X, 1.52, Z, x, eye, z);
            if (!SeesPlayer) Alert = Math.Max(0, Alert - dt * .4);
            if (action == Action.Wait || action == Action.Peek || !hasGoal)
                Yaw = Math.Atan2(lastX - X, Z - lastZ);
            if (hasGoal || pause > 0) return;

            switch (action)
            {
                case Action.RoundCorner: RunTo(Action.Flank, coverX, coverZ); break;
                case Action.ToEdge: RunTo(Action.Hide, coverX, coverZ); break;
                case Action.Hide: action = Action.Wait; pause = .75; break;
                case Action.Wait: RunTo(Action.Peek, edgeX, edgeZ); break;
                default:
                    if (TakingCover) coverDelay = 4;
                    action = Action.None;
                    Supporting = false;
                    probes = 0;
                    break;
            }
        }

        internal static Patrol Land(Random random, YardTerrain terrain, int side, double x, double z, double centerZ,
            double reportX, double reportZ)
        {
            var reinforcement = new Patrol(x, z, side < 0 ? -10 : 1, side < 0 ? -1 : 10,
                side, random, centerZ, side < 0 ? GuardRole.Assault : GuardRole.Heavy);
            reinforcement.Terrain = terrain;
            reinforcement.Investigate(reportX, reportZ, support: true);
            if (side < 0) reinforcement.Flank(x + 2.9, z);
            reinforcement.settle = .65;
            reinforcement.Yaw = centerZ > 0 ? side * .15 : Math.PI - side * .15;
            return reinforcement;
        }
    }

    public sealed partial class YardMission
    {
        public const int DropGuards = 9, MaxGuards = 11;
        public double DropTime { get; private set; } = -1;
        public double DropX => 0;
        public double DropZ { get; private set; }
        double leftZ, rightZ, reportX, reportZ;

        public double LandingZ(int side) => side < 0 ? leftZ : rightZ;

        void ReportContact()
        {
            reportX = X; reportZ = Z;
            if (Detected || Jammed) return;
            DropTime = 0;
            DropZ = Z > 0 ? -10 : 10;
            leftZ = rightZ = DropZ;
        }

        void AdvanceDrop(double dt)
        {
            DropTime += dt;
            if (DropTime + 1e-8 < 6 || Guards.Length >= DropGuards) return;
            leftZ = Landing(-1.45, leftZ);
            rightZ = Landing(1.45, rightZ);
            if (DropTime + 1e-8 < 8.5) return;
            DropTime = Math.Max(8.5, DropTime);
            var team = new Patrol[DropGuards];
            Array.Copy(Guards, team, Guards.Length);
            team[7] = Patrol.Land(random, Terrain, -1, -1.45, leftZ, DropZ, reportX, reportZ);
            team[8] = Patrol.Land(random, Terrain, 1, 1.45, rightZ, DropZ, reportX, reportZ);
            Guards = team;
        }

        // Slide an occupied rope endpoint along the clear central strip.
        // Keep the previous endpoint unless it too becomes occupied.
        double Landing(double x, double current)
        {
            if (Clear(current)) return current;
            // The central service strip is clear all the way between the
            // two pads. Even if the whole squad piles onto one pad there
            // are more free slots than the ten possible occupants can fill.
            for (int i = 0; i <= 44; i++)
            {
                double a = DropZ - i * .5, b = DropZ + i * .5;
                if (a >= -22 && Clear(a)) return a;
                if (b <= 13 && Clear(b)) return b;
            }
            throw new InvalidOperationException("No clear landing slot in the central strip.");

            bool Clear(double z)
            {
                if (Close(X, Z)) return false;
                foreach (var p in Guards)
                    if (p.Alive && Close(p.X, p.Z)) return false;
                foreach (var c in Civilians)
                    if (Close(c.X, c.Z)) return false;
                return true;

                bool Close(double px, double pz) => Math.Abs(px - x) < 1 && Math.Abs(pz - z) < 1;
            }
        }
    }
}
