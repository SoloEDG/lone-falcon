using System;

namespace Falcon.Domain
{
    public sealed partial class Patrol
    {
        double finalX, finalZ, legLength;
        double restHeading, scanArc, scanDuration;
        bool bend;

        // The destination and both legs of a detour must be clear before
        // committing. No random numbers or route probes in the walking loop.
        void StartRoute(double x, double z)
        {
            double dx = x - X, dz = z - Z;
            legLength = Length(dx, dz);
            double tempo = random.NextDouble();
            pace = 1.04 + .79 * tempo;
            if (Role == GuardRole.Heavy) pace *= .89;
            else if (legLength > 5.5 && tempo > (Role == GuardRole.Assault ? .64 : .86))
                pace = 2.45 + .54 * tempo;
            hasGoal = true;
            goalX = x; goalZ = z;
            bend = false;
            if (legLength < 4.8 || random.NextDouble() < .32) return;
            double arc = Math.Min(1.65, .19 * legLength) * (random.NextDouble() < .5 ? -1 : 1);
            for (int i = 0; i < 2; i++, arc = -arc)
            {
                double bx = (X + x) * .5 + dz * arc / legLength;
                double bz = (Z + z) * .5 - dx * arc / legLength;
                if (bx < left || bx > right || bz < minZ || bz > maxZ ||
                    !CanWalk(bx, bz) || !Segment(bx, bz, x, z)) continue;
                finalX = x; finalZ = z;
                goalX = bx; goalZ = bz;
                legLength = Length(bx - X, bz - Z);
                bend = true;
                break;
            }
        }

        void PauseAndScan()
        {
            restHeading = Yaw;
            double look = 2 * random.NextDouble() - 1;
            scanArc = Math.Abs(look) < .3 ? 0 : 1.18 * look;
            pause = scanDuration = .42 + .92 * random.NextDouble() + .94 * Math.Abs(scanArc);
        }

        void LookAround(double dt)
        {
            if (scanDuration <= 0 || scanArc == 0) return;
            double t = 1 - Math.Max(0, pause - dt) / scanDuration;
            // Turn, linger briefly at the far side, and lead with the eyes
            // before starting another leg. This also turns the vision cone.
            double u = Math.Min(1, Math.Min(t * 2.2, (1 - t) * 2.85));
            Yaw = restHeading + scanArc * u * u * (3 - 2 * u);
        }

        double WalkingPace(double heading, double distance, double dt)
        {
            double angle = heading - Yaw;
            double turn = Math.Atan2(Math.Sin(angle), Math.Cos(angle));
            double limit = dt * (Role == GuardRole.Heavy ? 3.2 : 4.3);
            Yaw += Math.Max(-limit, Math.Min(limit, turn));
            // Facing changes precede acceleration. Carry momentum through
            // a shallow dogleg, then slow down before a complete stop.
            if (Math.Abs(turn) > .93) return 0;
            double progress = 1 - distance / legLength;
            double rhythm = .91 + .12 * Math.Sin(progress * Math.PI);
            double corner = bend ? .86 + .14 * Math.Min(1, distance / .8) : 1;
            return pace * rhythm * corner;
        }
    }
}
