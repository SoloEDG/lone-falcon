using System;

namespace Falcon.Domain
{
    // A frozen shot in game metres and seconds. The renderer only retimes it.
    public readonly struct YardFlight
    {
        public const double Speed = 220, Gravity = 9.81, Zero = 24;
        public const int Air = -1, Ground = -2, Actor = -3;
        public readonly double X, Y, Z, Vx, Vy, Vz, Duration;
        public readonly int Surface, Prop;

        public YardFlight(double x, double y, double z, double dx, double dy, double dz,
            double speed = Speed, double zero = Zero, YardTerrain terrain = null)
        {
            X = x; Y = y; Z = z;
            double scale = speed / Math.Sqrt(dx * dx + dy * dy + dz * dz);
            Vx = dx * scale;
            Vy = dy * scale + .5 * Gravity * zero / speed;
            Vz = dz * scale;
            Duration = terrain == null
                ? YardMap.Trace(X, Y, Z, Vx, Vy, Vz, Gravity, 110 / speed, out Surface, out Prop)
                : terrain.Trace(X, Y, Z, Vx, Vy, Vz, Gravity, 110 / speed, out Surface, out Prop);
        }

        YardFlight(YardFlight shot, double time)
        {
            X = shot.X; Y = shot.Y; Z = shot.Z;
            Vx = shot.Vx; Vy = shot.Vy; Vz = shot.Vz;
            Duration = time;
            Surface = Actor;
            Prop = -1;
        }

        public double Height(double t) => Y + t * (Vy - .5 * Gravity * t);
        public YardFlight HitAt(double t) => new YardFlight(this, t);
    }
}
