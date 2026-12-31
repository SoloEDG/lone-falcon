using System;
using System.Collections.Generic;

namespace Falcon.Domain
{
    public enum YardPhase { Infiltrate, Escort, Safe, Failed, Extracting }

    public sealed partial class Patrol
    {
        internal YardTerrain Terrain;
        const double Radius = .47;
        readonly double left, right, minZ, maxZ;
        readonly Random random;
        double goalX, goalZ, pause, pace, speed;
        double lastX, lastZ, memory;
        int probes;
        bool hasGoal;
        internal int Hits;
        internal double Cooldown, Reaction;
        public double X { get; internal set; }
        public double Z { get; private set; }
        public double Yaw { get; internal set; }
        public double Alert { get; internal set; }
        public bool Alive => !Embarked && Hits < (Role == GuardRole.Heavy ? 3 : 2);
        public bool Walking { get; private set; }
        public bool Tracking => Alive && (memory > 0 || Committed || Pursuing);
        public bool SeesPlayer { get; private set; }
        public bool Supporting { get; private set; }

        public Patrol(double start, double z, double from, double to, int dir, Random rng = null,
            double? patrolZ = null, GuardRole role = GuardRole.Patrol)
        {
            Role = role;
            X = start; Z = z; left = from; right = to;
            minZ = (patrolZ ?? z) - 2.3;
            maxZ = (patrolZ ?? z) + 2.3;
            random = rng ?? new Random();
            Yaw = dir * Math.PI / 2;
        }

        bool CanWalk(double x, double z) => Terrain.Free(x, z, Radius) &&
            Terrain.Clear(X, .52, Z, x, .52, z, Radius);

        void ChooseWaypoint()
        {
            for (int i = 0; i < 12; i++)
            {
                double x = left + (right - left) * random.NextDouble();
                double z = minZ + random.NextDouble() * (maxZ - minZ);
                if ((x - X) * (x - X) + (z - Z) * (z - Z) < 6.25 ||
                    !CanWalk(x, z)) continue;
                StartRoute(x, z);
                return;
            }
            scanDuration = 0;
            pause = .3;
        }

        // Every clue is a point in time. Once the player breaks sight, only
        // a new noise or a fresh report can change the destination.
        internal void Investigate(double x, double z, bool support = false, bool lure = false)
        {
            Yaw = Math.Atan2(x - X, Z - z);
            // Ground reinforcements can turn toward a shot without losing
            // their route or restarting their sprint on every round.
            if (Pursuing) return;
            lastX = x; lastZ = z;
            memory = lure ? 5 : support ? 4.2 : 3.4;
            Supporting = support;
            Alert = Math.Max(Alert, lure ? .2 : support ? .34 : .58);
            pause = support ? .45 : .25;
            probes = 2;
            Stop();
        }

        // Try a short approach, including detours to the sides of cargo.
        // Prefer a viewpoint overlooking the clue. Sample only at decisions,
        // at most twice per search, and stay inside the assigned sector.
        void Approach()
        {
            probes--;
            double dx = lastX - X, dz = lastZ - Z;
            double d = Math.Sqrt(dx * dx + dz * dz);
            if (d < 1.2) return;
            double forward = Math.Min(3.5, d - .8);
            double best = d + (Terrain.Clear(X, 1.52, Z, lastX, 1.4, lastZ) ? 0 : 4);
            for (int i = 0; i < 7; i++)
            {
                double side = i == 0 ? 0 : (i % 2 == 0 ? -1 : 1) * (i <= 2 ? 1.8 : 3.2);
                double along = i <= 4 ? forward : 0;
                double x = Math.Max(left, Math.Min(right, X + (along * dx - side * dz) / d));
                double z = Math.Max(minZ, Math.Min(Math.Max(maxZ, Z), Z + (along * dz + side * dx) / d));
                double step = Math.Sqrt((x - X) * (x - X) + (z - Z) * (z - Z));
                if (step < .6 || !CanWalk(x, z)) continue;
                double cost = Math.Sqrt((x - lastX) * (x - lastX) + (z - lastZ) * (z - lastZ));
                if (!Terrain.Clear(x, 1.52, z, lastX, 1.4, lastZ)) cost += 4;
                if (cost >= best) continue;
                best = cost;
                goalX = x; goalZ = z;
                pace = Role == GuardRole.Assault ? 3.15 : Supporting ? 2.55 : 2.15;
                hasGoal = true;
            }
        }

        void Stop()
        {
            Walking = false;
            speed = scanDuration = 0;
            bend = hasGoal = false;
        }

        internal void Hit(bool head)
        {
            Hits += head ? 3 : 1;
            if (Alive) return;
            Stop();
            SeesPlayer = Supporting = false;
        }

        internal void PatrolStep(double dt, bool sees, double x, double z)
        {
            coverDelay = Math.Max(0, coverDelay - dt);
            SeesPlayer = sees;
            if (sees)
            {
                lastX = x; lastZ = z;
                memory = 3.4;
                probes = 2;
                pause = .38;
                Supporting = false;
                Yaw = Math.Atan2(x - X, Z - z);
                Stop();
                return;
            }
            if (Tracking)
            {
                memory = Math.Max(0, memory - dt);
                if (!Tracking)
                {
                    Stop();
                    Supporting = false;
                    pause = .35;
                }
            }
            Walking = false;
            if (pause > 0)
            {
                if (!Tracking) LookAround(dt);
                pause -= dt;
                return;
            }
            if (!hasGoal && Tracking)
            {
                if (probes > 0) Approach();
                if (!hasGoal)
                {
                    probes = 0;
                    Yaw = Math.Atan2(lastX - X, Z - lastZ) + .68 * Math.Sin(3 * memory);
                }
            }
            else if (!hasGoal) ChooseWaypoint();
            if (!hasGoal) return;
            Walk(dt);
        }

        void Walk(double dt)
        {
            double dx = goalX - X, dz = goalZ - Z;
            double distance = Math.Sqrt(dx * dx + dz * dz);
            double heading = Math.Atan2(dx, -dz);
            bool patrolling = !Tracking;
            double desired = patrolling ? WalkingPace(heading, distance, dt) : pace;
            if (!patrolling) Yaw = heading;
            if (desired <= 0) { Walking = false; return; }
            bool turning = (Pursuing && pursuitLeg < 3) || (patrolling && bend);
            speed = Math.Min(desired, speed + dt * (Pursuing ? 8 : 4));
            if (!turning) speed = Math.Min(speed, Math.Sqrt(7 * distance));
            double step = Math.Min(distance, dt * speed);
            if (step >= distance)
            {
                X = goalX; Z = goalZ;
                if (patrolling && bend)
                {
                    goalX = finalX; goalZ = finalZ;
                    legLength = Length(goalX - X, goalZ - Z);
                    bend = false;
                    Walking = true;
                    return;
                }
                if (patrolling) PauseAndScan();
                else pause = Committed ? 0 : .16;
                hasGoal = false;
                speed = turning ? Math.Min(3, speed) : 0;
            }
            else
            {
                X += dx * step / distance; Z += dz * step / distance;
                Walking = true;
            }
        }
    }

    public sealed class Civilian
    {
        readonly Queue<(double x, double z)> trail = new Queue<(double, double)>();
        public double X { get; private set; }
        public double Z { get; private set; } = YardMap.RescueZ;
        public double Yaw { get; private set; } = Math.PI;
        public double Speed { get; private set; }
        public double Response { get; private set; }
        public bool Walking => Speed > .01;
        public bool Ready { get; private set; }
        bool split;
        double lane;
        readonly YardTerrain Terrain;
        public Civilian(double x, double z = YardMap.RescueZ, YardTerrain terrain = null)
        {
            X = x; Z = z;
            Terrain = terrain ?? new YardTerrain();
        }

        internal void RestoreAtGate(double laneX)
        {
            X = laneX;
            Z = YardMap.ExitZ;
            Ready = true;
            Speed = Response = 0;
            trail.Clear();
        }

        internal void Respond(double x, double z, double delay)
        {
            Response = delay;
            Yaw = Math.Atan2(x - X, Z - z);
            Record(x, z);
        }

        bool Clear(double x, double z) => Terrain.Clear(X, .5, Z, x, .5, z, .23);

        internal void Escort(double x, double z, double dt, int index, bool atExit, double ux, double uz)
        {
            Ready = false;
            if (!atExit)
            {
                split = false;
                lane = 0;
            }
            if (Response > 0)
            {
                Response = Math.Max(0, Response - dt);
                Speed = 0;
                return;
            }
            if (!atExit)
            {
                Follow(x, z, dt, (index + 1) * 1.55);
                return;
            }

            // The approach vector stays fixed until the player leaves the circle.
            // Step aside before passing the player, then walk to separate places.
            double side = index == 0 ? 1 : -1;
            double dx = side * uz, dz = -side * ux;
            const double center = YardMap.ExitZ;
            if (lane == 0) lane = 1.15;
            if (!split)
            {
                double ax = 4.9 * ux + lane * dx, az = center + 4.9 * uz + lane * dz;
                if (Terrain.Free(ax, az, .25) && Clear(ax, az) &&
                    (X * ux + (Z - center) * uz > 4.4))
                {
                    Follow(ax, az, dt, 0);
                    split = Math.Abs(X - ax) + Math.Abs(Z - az) < .05;
                    return;
                }
                // No space for the outside step (e.g. by the truck). Use a
                // clear inner lane or keep following the trail around the corner.
                split = true;
            }
            double tx = lane * dx, tz = center + lane * dz;
            if ((tx - x) * (tx - x) + (tz - z) * (tz - z) < .64)
            {
                lane = lane == 1.15 ? 2.45 : 1.15;
                tx = lane * dx;
                tz = center + lane * dz;
            }
            if (!Clear(tx, tz))
            {
                if (Clear(0, center)) Follow(0, center, dt, 0);
                else Follow(x, z, dt, 0);
                return;
            }
            Follow(tx, tz, dt, 0);
            Ready = Math.Abs(X - tx) + Math.Abs(Z - tz) < .05;
        }

        // Follow the player's actual turns; discard detours only with full walking clearance.
        internal void Record(double x, double z) => trail.Enqueue((x, z));
        void Follow(double x, double z, double dt, double spacing)
        {
            double remaining = 5.7 * dt;
            Speed = 0;
            if (Clear(x, z)) trail.Clear();
            while (remaining > 1e-6)
            {
                var next = trail.Count == 0 ? (x, z) : trail.Peek();
                if (!Clear(next.Item1, next.Item2)) break;
                double dx = next.Item1 - X, dz = next.Item2 - Z;
                double d = Math.Sqrt(dx * dx + dz * dz);
                double step = Math.Min(remaining, d - (trail.Count == 0 ? spacing : 0));
                if (step > 1e-6)
                {
                    X += dx * step / d; Z += dz * step / d;
                    Yaw = Math.Atan2(dx, -dz);
                    remaining -= step;
                    Speed += step / dt;
                }
                if (trail.Count == 0 || d > step + 1e-6) break;
                trail.Dequeue();
            }
            // Keep the last clear corner even if the next step breaks line of sight.
            if (trail.Count == 0) trail.Enqueue((x, z));
        }
    }

    public sealed partial class YardMission
    {
        public const int Capacity = 10;
        public int InitialGuards { get; }
        public Patrol[] Guards { get; private set; }
        readonly Random random;
        public YardMission(int? seed = null, int assignment = 0)
        {
            (TaskX, TaskZ) = Site(assignment);
            Task = (YardTask)(assignment % 3);
            RescueZ = YardMap.RescueZ + (assignment / 9 == 1 ? -2.6 : assignment / 9 == 2 ? 2.6 : 0);
            Civilians = new[] { new Civilian(-1.2, RescueZ, Terrain), new Civilian(1.2, RescueZ, Terrain) };
            random = seed.HasValue ? new Random(seed.Value) : new Random();
            Guards = new[] {
                // Walk inland from the south post. The extraction circle stays
                // outside normal sight range while the two workers assemble.
                new Patrol(-2,16,-10,11,1,random,10.95), new Patrol(14,-3,4,20,-1,random,role: GuardRole.Assault),
                new Patrol(-11,-4,-12,2,1,random), new Patrol(3,-21,-12,11,-1,random),
                // East freight apron, inner west street and warehouse flank.
                // Investigation stays in-sector, keeping the service lane open.
                new Patrol(13,14.3,12.4,20,-1,random,role: GuardRole.Assault),
                new Patrol(-9,5,-11.5,-3,1,random,role: GuardRole.Heavy),
                new Patrol(17.2,-18.3,12.2,22,-1,random,role: GuardRole.Sniper)
            };
            InitialGuards = Guards.Length;
            Commander = Array.FindIndex(Guards, p => p.Role == GuardRole.Heavy);
        }
        public readonly Civilian[] Civilians;
        public YardPhase Phase { get; private set; }
        public double X { get; private set; }
        public double Z { get; private set; } = 36;
        public int Pose { get; private set; }
        // Pose is the selected stance. Visibility and rendering share the
        // interpolated stance, even when the user reverses a transition.
        // Use a time coordinate so one long frame can cross the crouch
        // breakpoint without speeding up either half of the transition.
        double stanceTime;
        public double Stance
        {
            get
            {
                double u = stanceTime <= .20 ? stanceTime / .20 : (stanceTime - .20) / .32;
                return (stanceTime <= .20 ? 0 : 1) + u * u * (3 - 2 * u);
            }
        }
        public double Eye => Stance <= 1 ? 1.48 - .49 * Stance : .99 - .6 * (Stance - 1);
        double Reach => Stance <= 1 ? 17 - 6 * Stance : 11 - 5 * (Stance - 1);
        public bool Active => Phase == YardPhase.Infiltrate || Phase == YardPhase.Escort;
        public bool Hidden => Pose != 0 && still >= 1 && noise <= 0;
        public double Reloading { get; private set; }
        public double Health { get; private set; } = 100;
        public int Kills { get; private set; }
        public int Headshots { get; private set; }
        public int Shots { get; private set; }
        public YardFlight LastShot { get; private set; }
        public int LastTarget { get; private set; } = -1;
        public int LastAttacker { get; private set; } = -1;
        public int EnemyShots { get; private set; }
        public int Calls { get; private set; }
        public int LastCaller { get; private set; } = -1;
        public bool LureAvailable => Active && Lures > 0 && lureTime <= 0;
        public bool Detected { get; private set; }
        public bool Wounded { get; private set; }
        double still, noise, cooldown, sinceDamage, entryX, entryZ;
        double soundX, soundZ, teamCooldown, radioCooldown;
        double lureX, lureZ, lureTime = -1;
        bool assembling, soundPending;

        static double Distance(double x, double z) => Math.Sqrt(x * x + z * z);
        public void PoseChange(double hold)
        {
            if (!Active) return;
            Pose = hold >= 450 ? 2 : Pose == 0 ? 1 : 0;
            still = 0;
        }
        public void Move(double dx, double dz)
        {
            if (!Active || (dx == 0 && dz == 0)) return;
            int n = Math.Max(1, (int)Math.Ceiling(Math.Max(Math.Abs(dx), Math.Abs(dz)) * 10));
            for (int i = 0; i < n; i++)
            {
                double ox = X, oz = Z;
                if (PlayerCanStand(X + dx / n, Z)) X += dx / n;
                if (PlayerCanStand(X, Z + dz / n)) Z += dz / n;
                if (X == ox && Z == oz) continue;
                still = 0;
                if (Phase == YardPhase.Escort) foreach (var c in Civilians) c.Record(X, Z);
            }
        }

        public bool InExit => Distance(X, Z - YardMap.ExitZ) <= 4.5;
        public int Arrived
        {
            get
            {
                int n = 0;
                foreach (var c in Civilians) if (c.Ready && Distance(c.X, c.Z - YardMap.ExitZ) <= 4.5) n++;
                return n;
            }
        }
        public bool CanInteract => Phase == YardPhase.Infiltrate ?
            Distance(X, Z - RescueZ) <= 3 && Terrain.Clear(X, Eye, Z, 0, 1, RescueZ) :
            Phase == YardPhase.Escort && InExit && Arrived == Civilians.Length;
        public bool Interact()
        {
            if (!CanInteract) return false;
            if (Phase == YardPhase.Infiltrate)
            {
                Phase = YardPhase.Escort;
                Civilians[0].Respond(X, Z, .22);
                Civilians[1].Respond(X, Z, .54);
                AdvanceChase(0);
            }
            else Phase = relayClaimed ? YardPhase.Extracting : YardPhase.Safe;
            return true;
        }

        public bool Lure(double x, double z)
        {
            if (!LureAvailable || !CanThrow(x, z)) return false;
            Lures--; lureX = x; lureZ = z; lureTime = .52;
            return true;
        }

        void RingLure()
        {
            Patrol first = null, second = null;
            double nearest = 16, next = 16;
            foreach (var p in Guards)
            {
                if (!p.Alive || p.Tracking || p.Committed) continue;
                double d = Distance(lureX - p.X, lureZ - p.Z);
                if (d >= next || (d > 9 && !Terrain.Clear(p.X, 1.52, p.Z, lureX, .1, lureZ))) continue;
                if (d < nearest)
                {
                    second = first; next = nearest;
                    first = p; nearest = d;
                }
                else { second = p; next = d; }
            }
            first?.Investigate(lureX, lureZ, lure: true);
            second?.Investigate(lureX, lureZ, lure: true);
        }

        // The shoulder camera converges 24 m ahead. Test the same line from
        // the character to avoid spending a round inside nearby solid cover.
        public bool Obstructed(double dx, double dy, double dz)
        {
            double len = Math.Sqrt(dx * dx + dy * dy + dz * dz);
            if (len < 1e-6) return false;
            double extent = Equipped.Reach / len;
            return !Terrain.Clear(X, Eye, Z, X + dx * extent, Eye + dy * extent, Z + dz * extent, .04, .04);
        }

        // Converge the shoulder view and muzzle at the depth under the reticle.
        // Aiming at the edge of a silhouette must preserve the reticle offset.
        double SightDistance(double x, double y, double z, double dx, double dy, double dz)
        {
            double best = Terrain.Trace(x, y, z, dx, dy, dz, 0, 110, out _, out _);
            foreach (var p in Guards)
            {
                if (!p.Alive || Terrain.ThroughSmoke(X, Z, p.X, p.Z)) continue;
                double along = ((p.X - x) * dx + (p.Z - z) * dz) / Math.Max(1e-8, dx * dx + dz * dz);
                if (along <= 0 || along >= best) continue;
                double h = y + dy * along;
                if (h > 0 && h < 2.2 && Distance(x + dx * along - p.X, z + dz * along - p.Z) < .48)
                    best = along;
            }
            return best;
        }

        public int Fire(double x, double y, double z, double dx, double dy, double dz,
            double aimDistance = YardFlight.Zero, double? muzzleX = null, double? muzzleY = null, double? muzzleZ = null)
        {
            double len = Math.Sqrt(dx * dx + dy * dy + dz * dz);
            if (!CanFire || !(len >= 1e-6) || double.IsInfinity(len)) return -1;
            double mx = muzzleX ?? X, my = muzzleY ?? Eye, mz = muzzleZ ?? Z;
            dx /= len; dy /= len; dz /= len;
            if (Obstructed(x + dx * aimDistance - X, y + dy * aimDistance - Eye, z + dz * aimDistance - Z) ||
                my <= 0 || !Terrain.Clear(X, Eye, Z, mx, my, mz)) return -2;
            double distance = SightDistance(x, y, z, dx, dy, dz);
            // A wall between the camera and the barrel cannot be shot through.
            if (distance <= (mx - x) * dx + (my - y) * dy + (mz - z) * dz + .001) return -2;
            var gun = Equipped;
            var shot = new YardFlight(mx, my, mz, x + dx * distance - mx, y + dy * distance - my,
                z + dz * distance - mz, gun.Speed, gun.Zero, Terrain);
            rounds[Weapon]--; Shots++; cooldown = gun.Interval; noise = Weapon == 1 ? 1.1 : 2.2; still = 0;
            soundX = X; soundZ = Z; soundPending = true; explosionSound = false;
            LastTarget = -1;
            bool head = false;
            double speed2 = shot.Vx * shot.Vx + shot.Vz * shot.Vz;
            for (int i = 0; i < Guards.Length; i++)
            {
                var p = Guards[i];
                if (!p.Alive || speed2 < 1e-8) continue;
                double t = ((p.X - mx) * shot.Vx + (p.Z - mz) * shot.Vz) / speed2;
                if (t <= 0 || t >= shot.Duration) continue;
                double h = shot.Height(t);
                double miss = Distance(mx + shot.Vx * t - p.X, mz + shot.Vz * t - p.Z);
                bool top = h >= 1.51 && h <= 1.93 && miss <= .23;
                if (!top && (h < .08 || h > 1.54 || miss > .41)) continue;
                if (!Terrain.Clear(x, y, z, p.X, h, p.Z) || !Terrain.Clear(X, Eye, Z, p.X, h, p.Z)) continue;
                head = top; shot = shot.HitAt(t); LastTarget = i;
            }
            LastShot = shot;
            BlastHits = BlastDeaths = 0;
            BlastDamage = 0;
            if (LastTarget < 0)
            {
                if (shot.Prop >= 0) HitProp(shot.Prop);
                return 0;
            }
            var hit = Guards[LastTarget];
            hit.Hit(head);
            if (!hit.Alive) Kills++;
            else if (!hit.Tracking && !hit.Committed) hit.Investigate(X, Z);
            if (head) Headshots++;
            return head ? 3 : hit.Alive ? 1 : 2;
        }

        public void Tick(double seconds)
        {
            if (!Active || seconds <= 0) return;
            double dt = Math.Min(seconds, .1);
            double target = Pose == 2 ? .52 : Pose == 1 ? .20 : 0;
            stanceTime += Math.Sign(target - stanceTime) * Math.Min(dt, Math.Abs(target - stanceTime));
            still += dt; sinceDamage += dt;
            noise = Math.Max(0, noise - dt);
            AdvanceWeapon(dt);
            AdvanceSmoke(dt);
            if (Phase == YardPhase.Escort)
            {
                bool inside = InExit;
                if (inside && !assembling)
                {
                    double r = Distance(X, Z - YardMap.ExitZ);
                    entryX = r < .01 ? 0 : X / r;
                    entryZ = r < .01 ? -1 : (Z - YardMap.ExitZ) / r;
                }
                assembling = inside;
                for (int i = 0; i < Civilians.Length; i++)
                    Civilians[i].Escort(X, Z, dt, i, inside, entryX, entryZ);
            }
            if (sinceDamage >= 5) Health = Math.Min(100, Health + dt * 8);
            UpdateGuards(dt);
            if (Active && lureTime > 0)
            {
                lureTime -= dt;
                if (lureTime < 1e-8)
                {
                    lureTime = 0;
                    RingLure();
                }
            }
        }

        void UpdateGuards(double dt)
        {
            if (relayClaimed)
            {
                Chief.Terrain = Terrain;
                CommandDetail();
            }
            bool inbound = DropTime >= 0;
            teamCooldown = Math.Max(0, teamCooldown - dt);
            radioCooldown = Math.Max(0, radioCooldown - dt);
            int caller = -1;
            double reach = Reach * (Hidden ? .53 : 1);
            for (int i = 0; i < Guards.Length; i++)
            {
                var p = Guards[i];
                if (!p.Alive) continue;
                p.Terrain = Terrain;
                if (p.Retreating) { p.RunForTruck(dt); continue; }
                p.Cooldown = Math.Max(0, p.Cooldown - dt);
                if (soundPending && !p.Committed)
                {
                    double range = Distance(soundX - p.X, soundZ - p.Z);
                    if (range < (explosionSound ? 18 : Equipped.BlockedSound) || (range < (explosionSound ? 32 : Equipped.ClearSound) && Terrain.Clear(p.X, 1.52, p.Z, soundX, 1.4, soundZ)))
                        p.Investigate(soundX, soundZ);
                }
                double dx = X - p.X, dz = Z - p.Z;
                double dist = Distance(dx, dz);
                double dot = dx * Math.Sin(p.Yaw) - dz * Math.Cos(p.Yaw);
                bool locked = p.SeesPlayer && p.Alert >= .85 && !InExit;
                bool sniper = p.Role == GuardRole.Sniper;
                double rangeLimit = locked ? (sniper ? 31 : 23) : sniper ? reach * 1.7 : reach;
                bool sees = !(p.Pursuing && InExit) && dist < rangeLimit &&
                    (dist < 2.4 || dot > (sniper ? .72 : .55) * dist) && Terrain.Visible(p.X, 1.52, p.Z, X, Eye, Z);
                if (p.Committed)
                {
                    p.Manoeuvre(dt, sees, X, Eye, Z);
                    continue;
                }
                if (p.Pursuing && p.AdvancePursuit(dt, sees, X, Eye, Z)) continue;
                p.PatrolStep(dt, sees, X, Z);
                bool confirmed = p.Alert >= 1;
                p.Alert = sees ? Math.Min(1, p.Alert + dt * (dist < 5 ? 1.2 : .72)) : Math.Max(0, p.Alert - dt * .4);
                if (!sees || p.Alert < 1)
                {
                    p.Reaction = 0;
                    continue;
                }
                ReportContact();
                Detected = true;
                if (!confirmed && radioCooldown <= 0 && caller < 0) caller = i;
                if (!p.ReadyToFire(dt, X, Eye, Z)) continue;
                // A team shares a firing cadence. A second guard cannot
                // stack another hit in the same frame or erase reaction time.
                if (p.Cooldown > 0 || teamCooldown > 0 ||
                    !Terrain.Clear(p.X, 1.4, p.Z, X, Eye * .88, Z)) continue;
                teamCooldown = .85;
                ReceiveHit(p.FireAtPlayer());
                LastAttacker = i; EnemyShots++;
                if (Health == 0) { Phase = YardPhase.Failed; break; }
                if (!p.Pursuing) p.SeekCover(Eye);
            }
            soundPending = false;
            if (caller >= 0 && Active) RequestSupport(caller);
            if (inbound && Active) AdvanceDrop(dt);
            if (Active) AdvanceChase(dt);
        }

        // One nearby responder gets a snapshot after all sight tests. It
        // still needs a clear view and its own warning interval to fire.
        void RequestSupport(int caller)
        {
            Patrol source = Guards[caller], responder = null;
            double nearest = 22;
            foreach (var p in Guards)
            {
                if (!p.Alive || p.SeesPlayer || p.Supporting || p.Committed || p.Pursuing) continue;
                double d = Distance(p.X - source.X, p.Z - source.Z);
                if (d >= nearest) continue;
                nearest = d;
                responder = p;
            }
            if (responder == null) return;
            responder.Investigate(X, Z, support: true);
            responder.Flank(source.X, source.Z);
            LastCaller = caller; Calls++;
            radioCooldown = 5;
        }

        public Award Result(int time)
        {
            if (Phase != YardPhase.Safe) return new Award(0, "", 0);
            int score = 60 + (!Detected ? 15 : 0) + (!Wounded ? 10 : 0) + (Shots == 0 && highwayShots == 0 ? 5 : 0) + (time <= 240000 ? 10 : 0);
            return new Award(score, new[] { "B", "A", "S", "SS", "SSS" }[score / 10 - 6], 1000 + (score - 60) * 35 + (TaskDone ? TaskBonus : 0) +
                (relayClaimed && ChiefDown ? CommandBonus : 0));
        }
    }
}
