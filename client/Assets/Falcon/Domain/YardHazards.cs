using System;

namespace Falcon.Domain
{
    public sealed partial class YardMission
    {
        public YardTerrain Terrain { get; } = new YardTerrain();
        public const double BlastRadius = 6;
        public const double SmokeFlight = .52, SmokeSpread = 1.2, SmokeHold = 8, SmokeFade = 2;
        public const double SmokeDuration = SmokeFlight + SmokeSpread + SmokeHold + SmokeFade;
        public bool SmokeAvailable => Active && SmokeTime < 0;
        public double SmokeTime { get; private set; } = -1;
        public double SmokeX => Terrain.SmokeX;
        public double SmokeZ => Terrain.SmokeZ;
        public double SmokeRadius => Terrain.SmokeRadius;

        public bool Smoke(double x, double z)
        {
            if (!SmokeAvailable || !CanThrow(x, z)) return false;
            Terrain.SmokeX = x;
            Terrain.SmokeZ = z;
            SmokeTime = 0;
            return true;
        }

        bool CanThrow(double x, double z)
        {
            double dx = x - X, dz = z - Z;
            return dx * dx + dz * dz <= 14 * 14 && Terrain.Free(x, z) &&
                Terrain.Clear(X, Eye, Z, x, .1, z);
        }

        void AdvanceSmoke(double dt)
        {
            if (SmokeTime < 0 || SmokeTime >= SmokeDuration) return;
            SmokeTime = Math.Min(SmokeDuration, SmokeTime + dt);
            double spread = (SmokeTime - SmokeFlight) / SmokeSpread;
            double fade = (SmokeDuration - SmokeTime) / SmokeFade;
            double t = Math.Max(0, Math.Min(1, Math.Min(spread, fade)));
            Terrain.SmokeRadius = 4.5 * t * t * (3 - 2 * t);
        }

        public int BlastKills { get; private set; }
        // Bit positions match the stable guard indices. A shot snapshot
        // carries these events once, instead of resending them every frame.
        public int BlastHits { get; private set; }
        public int BlastDeaths { get; private set; }
        public double BlastDamage { get; private set; }
        bool explosionSound;

        void HitProp(int prop)
        {
            Terrain.Damage(prop, 1);
            if (LastShot.Surface != 8) return;
            var walls = Terrain.Solids;
            int drum = Terrain.Block(prop);
            double x = walls[drum, 0], z = walls[drum, 1];
            soundX = x; soundZ = z;
            explosionSound = true;

            // Exclude the burst drum, but keep all other cover in place
            // until every target has been tested against the same scene.
            double d = Distance(x - X, z - Z);
            if (d < BlastRadius && Terrain.Clear(x, .7, z, X, Eye * .8, Z))
            {
                double before = Health;
                ReceiveHit(Math.Ceiling(110 * (1 - d / BlastRadius)));
                BlastDamage = before - Health;
                if (Health == 0) Phase = YardPhase.Failed;
            }

            for (int i = 0; i < Guards.Length; i++)
            {
                var p = Guards[i];
                if (!p.Alive) continue;
                d = Distance(x - p.X, z - p.Z);
                if (d >= BlastRadius || !Terrain.Clear(x, .7, z, p.X, 1.1, p.Z)) continue;
                BlastHits |= 1 << i;
                int damage = d < 2.6 ? 3 : d < 4.4 ? 2 : 1;
                for (int n = 0; n < damage && p.Alive; n++) p.Hit(false);
                if (p.Alive) continue;
                BlastDeaths |= 1 << i;
                Kills++;
                BlastKills++;
            }

            int broken = 0;
            for (int i = 0; i < Terrain.Count; i++)
            {
                int block = Terrain.Block(i);
                if (Terrain.Health(i) == 0 || walls[block, 5] != 3) continue;
                double cx = walls[block, 0], cz = walls[block, 1];
                double w = walls[block, 2] / 2, depth = walls[block, 3] / 2;
                double px = Math.Max(cx - w, Math.Min(cx + w, x));
                double pz = Math.Max(cz - depth, Math.Min(cz + depth, z));
                if (Distance(px - x, pz - z) < BlastRadius &&
                    Terrain.Clear(x, .7, z, px, .7, pz, ignore: block)) broken |= 1 << i;
            }
            for (int i = 0; i < Terrain.Count; i++)
                if ((broken & (1 << i)) != 0) Terrain.Damage(i, 3);
        }
    }
}
