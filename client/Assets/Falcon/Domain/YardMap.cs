using System;

namespace Falcon.Domain
{
    // Metres, north = -Z. One footprint for movement, cover, AI, map and 3D.
    public static class YardMap
    {
        public const double Width = 32, Length = 42, RescueZ = -30, ExitZ = 35;
        // x, z, width, depth, height, kind (0 wall, 1 house, 2 container,
        // 3 crate, 4 warehouse, 5 truck, 6 tower base, 7 perimeter, 8 drum).
        public static readonly double[,] Solids = {
            {-6,27,5,1,1.18,0},{7,27,5,1,1.18,0},
            {-18,23,9,10,6.3,1},{-24,12,6,3,2.6,2},{-12,10,8,4,3.6,1},
            {-6,8,3,2,1.6,3},{-16,2,6,1,1.12,0},{-25,0,5,6,4,1},
            {-20,-12,9,10,6.7,1},{-8,-12,5,1,1.18,0},
            {-21,-30,10,10,4,1},{-12,-29,4,5,2.9,6},
            {16,24,3,9,2.7,2},{23,21,7,3,2.7,2},{24,12,6,3,5.4,2},
            {11,10,10,3,2.7,2},{12,4,3,2.5,1.7,3},{24,1,3,9,2.7,2},
            {8,-10,4,3,1.6,3},{15,-14,3,9,2.7,2},{23,-10,7,3,2.7,2},
            {19,-29,10,8,5.9,1},{27,-21,3,3,2.8,6},
            {-7,-30,0.6,13,5,4},{7,-30,0.6,13,5,4},
            {-6.45,-36.5,1.7,0.6,5,4},{2.55,-36.5,9.5,0.6,5,4},
            {-5.6,-23.5,3.4,0.6,5,4},{5.6,-23.5,3.4,0.6,5,4},
            {4.9,-33,2.5,3,2,3},{5,-27,2,2,1.4,3},
            {-11,34,4,4,2.6,6},{6,36,3.2,6.5,2.6,5},{21,35,8,6,3.65,1},
            {0,43,67,1,2.7,7},{0,-43,67,1,2.7,7},{33,0,1,86,2.7,7},{-33,0,1,86,2.7,7},
            {5.55,28.65,2.1,1.8,1.7,3},{5.2,19.8,2.1,1.8,1.7,3},
            {3.95,28.65,.96,.96,1.28,8},{-3.65,15.5,.96,.96,1.28,8},
            {3.55,19.3,.96,.96,1.28,8},{5.25,-7,.96,.96,1.28,8},
            {-5,5.6,.96,.96,1.28,8},{12.8,-4.5,.96,.96,1.28,8}
        };

        // For layout queries and independent ballistic previews only.
        // No mission writes to the baseline map.
        static readonly YardTerrain Initial = new YardTerrain();

        public static bool Free(double x, double z, double radius = .35) => Initial.Free(x, z, radius);

        public static bool Clear(double x, double y, double z, double tx, double ty, double tz,
            double pad = 0, double verticalPad = 0) => Initial.Clear(x, y, z, tx, ty, tz, pad, verticalPad);

        internal static double Trace(double x, double y, double z, double vx, double vy, double vz,
            double gravity, double limit, out int surface, out int prop) =>
            Initial.Trace(x, y, z, vx, vy, vz, gravity, limit, out surface, out prop);
    }

    // One mutable set of obstacles per run. A destroyed solid retains its
    // original index for rendering but is absent from every collision query.
    public sealed class YardTerrain
    {
        internal readonly double[,] Solids = (double[,])YardMap.Solids.Clone();
        readonly int[] propAt, blocks, health;
        public int Count => health.Length;
        public int Health(int prop) => health[prop];
        internal int Block(int prop) => blocks[prop];

        public YardTerrain()
        {
            propAt = new int[Solids.GetLength(0)];
            int count = 0;
            for (int i = 0; i < propAt.Length; i++)
                propAt[i] = Solids[i, 5] == 3 || Solids[i, 5] == 8 ? count++ : -1;
            blocks = new int[count];
            health = new int[count];
            for (int i = 0; i < propAt.Length; i++)
            {
                int p = propAt[i];
                if (p < 0) continue;
                blocks[p] = i;
                health[p] = Solids[i, 5] == 3 ? 3 : 1;
            }
        }

        internal void Damage(int prop, int amount)
        {
            health[prop] = Math.Max(0, health[prop] - amount);
            if (health[prop] == 0) Solids[blocks[prop], 4] = 0;
        }

        public bool Free(double x, double z, double radius = .35)
        {
            if (Math.Abs(x) > YardMap.Width || Math.Abs(z) > YardMap.Length) return false;
            for (int i = 0; i < propAt.Length; i++)
            {
                double dx = x - Solids[i, 0], dz = z - Solids[i, 1];
                double r = Solids[i, 2] / 2 + radius;
                if (Solids[i, 4] == 0 || Math.Abs(dx) >= r || Math.Abs(dz) >= Solids[i, 3] / 2 + radius) continue;
                if (Solids[i, 5] != 8 || dx * dx + dz * dz < r * r) return false;
            }
            return true;
        }

        static bool Clip(double start, double delta, double lo, double hi, ref double near, ref double far)
        {
            if (Math.Abs(delta) < 1e-8) return start >= lo && start <= hi;
            double a = (lo - start) / delta, b = (hi - start) / delta;
            near = Math.Max(near, Math.Min(a, b));
            far = Math.Min(far, Math.Max(a, b));
            return near <= far;
        }

        static bool Circle(double x, double z, double dx, double dz, double radius,
            ref double near, ref double far)
        {
            double a = dx * dx + dz * dz, b = x * dx + z * dz, c = x * x + z * z - radius * radius;
            if (a < 1e-12) return c <= 0;
            double disc = b * b - a * c;
            if (disc < 0) return false;
            double root = Math.Sqrt(disc);
            near = Math.Max(near, (-b - root) / a);
            far = Math.Min(far, (-b + root) / a);
            return near <= far;
        }

        bool Footprint(int i, double x, double z, double dx, double dz, double pad, ref double a, ref double b)
        {
            double w = Solids[i, 2] / 2 + pad, d = Solids[i, 3] / 2 + pad;
            x -= Solids[i, 0]; z -= Solids[i, 1];
            return Clip(x, dx, -w, w, ref a, ref b) && Clip(z, dz, -d, d, ref a, ref b) &&
                (Solids[i, 5] != 8 || Circle(x, z, dx, dz, w, ref a, ref b));
        }

        // Sweep the entire path through each footprint, including shots that
        // enter above a parapet and descend onto its top before leaving.
        internal double Trace(double x, double y, double z, double vx, double vy, double vz,
            double gravity, double limit, out int surface, out int prop)
        {
            prop = -1;
            surface = YardFlight.Air;
            double Descent(double height) => gravity > 0
                ? (vy + Math.Sqrt(Math.Max(0, vy * vy + 2 * gravity * (y - height)))) / gravity
                : vy < 0 ? (height - y) / vy : double.PositiveInfinity;

            double floor = Descent(0);
            if (floor < limit)
            {
                limit = floor;
                surface = YardFlight.Ground;
            }
            for (int i = 0; i < propAt.Length; i++)
            {
                double a = 0, b = limit, h = Solids[i, 4];
                if (h == 0 || !Footprint(i, x, z, vx, vz, 0, ref a, ref b)) continue;
                if (y + a * (vy - .5 * gravity * a) > h) a = Descent(h);
                if (a > b) continue;
                limit = a;
                surface = (int)Solids[i, 5];
                prop = propAt[i];
            }
            return limit;
        }

        public bool Clear(double x, double y, double z, double tx, double ty, double tz,
            double pad = 0, double verticalPad = 0, int ignore = -1)
        {
            for (int i = 0; i < propAt.Length; i++)
            {
                if (Solids[i, 4] == 0 || i == ignore) continue;
                double a = 0, b = 1;
                if (Footprint(i, x, z, tx - x, tz - z, pad, ref a, ref b) &&
                    Clip(y, ty - y, 0, Solids[i, 4] + verticalPad, ref a, ref b)) return false;
            }
            return true;
        }

        internal double SmokeX, SmokeZ, SmokeRadius;

        internal bool ThroughSmoke(double x, double z, double tx, double tz)
        {
            if (SmokeRadius <= 0) return false;
            double a = 0, b = 1;
            return Circle(x - SmokeX, z - SmokeZ, tx - x, tz - z, SmokeRadius, ref a, ref b);
        }

        public bool Visible(double x, double y, double z, double tx, double ty, double tz) =>
            !ThroughSmoke(x, z, tx, tz) && Clear(x, y, z, tx, ty, tz);
    }
}
