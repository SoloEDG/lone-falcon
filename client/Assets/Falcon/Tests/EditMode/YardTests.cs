using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardTests
    {
        [Test]
        public void EyesMoveThroughCrouchAndCanReverseWhileGoingProne()
        {
            var g = new YardMission();
            g.PoseChange(510);
            Assert.AreEqual(1.48, g.Eye, .001);
            g.Tick(.1); g.Tick(.1);
            Assert.AreEqual(.99, g.Eye, .001);
            g.Tick(.1);
            double middle = g.Eye;
            Assert.That(middle, Is.InRange(.40, .98));
            g.PoseChange(0);
            Assert.AreEqual(middle, g.Eye);
            for (int i = 0; i < 6; i++) g.Tick(.1);
            Assert.AreEqual(1.48, g.Eye, .001);
            g.PoseChange(450);
            for (int i = 0; i < 6; i++) g.Tick(.1);
            Assert.AreEqual(.39, g.Eye, .001);
        }

        [Test]
        public void ImmediateCoverPreventsFiringUntilThePlayerCanSeeOverIt()
        {
            var g = new YardMission();
            g.Move(-6, -7.99);
            g.PoseChange(0);
            for (int i = 0; i < 3; i++) g.Tick(.1);
            Assert.AreEqual(-2, g.Fire(-5, 1.57, 31, 0, 0, -1));
            Assert.AreEqual(0, g.Shots);
            Assert.AreEqual(10, g.Ammo);
            g.PoseChange(0);
            for (int i = 0; i < 3; i++) g.Tick(.1);
            Assert.That(g.Fire(-5, 2, 31, 0, 0, -1), Is.GreaterThanOrEqualTo(0));
            Assert.AreEqual(9, g.Ammo);
        }

        [TestCase(.1)]
        [TestCase(.033)]
        public void WestServiceLaneAndBackDoorAllowNoShotRescue(double dt)
        {
            for (int seed = 0; seed < 16; seed++)
            {
                CheckWestRoute(new YardMission(seed), dt, false);
                CheckWestRoute(new YardMission(seed), dt, true);
            }
        }

        static void CheckWestRoute(YardMission g, double dt, bool prone)
        {
            void Go(double x, double z)
            {
                for (int i = 0; i < 1200; i++)
                {
                    double dx = x - g.X, dz = z - g.Z, dist = Math.Sqrt(dx * dx + dz * dz);
                    if (dist < .02) return;
                    double step = Math.Min(1, (g.Pose == 2 ? 1.95 : 5.25) * dt / dist);
                    g.Move(dx * step, dz * step);
                    g.Tick(dt);
                }
                Assert.Fail($"Route blocked at {g.X} {g.Z} {g.Health}");
            }
            Go(0, 39); Go(-29.5, 39); Go(-29.5, -39);
            Assert.False(g.Detected);
            // A sprint through the warehouse can draw the original doorway
            // sentry's attention. Crawling through the exposed section is quiet.
            if (prone) g.PoseChange(450);
            Go(-4, -39);
            Go(-4, -30); Go(-1, -30);
            Assert.True(g.Interact());
            Go(-4, -30); Go(-4, -39); Go(-29.5, -39);
            if (prone) g.PoseChange(0);
            Go(-29.5, 39); Go(0, 39);
            for (int i = 0; i < 200; i++) g.Tick(dt);
            Assert.True(g.Interact());
            Assert.AreEqual(0, g.Shots);
            if (prone)
            {
                Assert.False(g.Detected || g.Wounded);
                Assert.AreEqual(-1, g.DropTime);
                Assert.AreEqual(7, g.Guards.Length);
            }
        }

        [Test]
        public void CoverHasHeightAndBlocksMovementAndShots()
        {
            var g = new YardMission();
            g.Move(-6, 0);
            g.Move(0, -15);
            Assert.Greater(g.Z, 26);
            Assert.False(YardMap.Clear(-6, 1.5, 29, -6, .5, 25));
            Assert.True(YardMap.Clear(-6, 1.6, 29, -6, 1.6, 25));
            Assert.False(YardMap.Clear(-18, 1.6, 31, -18, 1.6, 15));
            g.Move(0, 100);
            Assert.LessOrEqual(g.Z, YardMap.Length);
            Assert.AreEqual(0, g.Fire(-6, 1, 31, 0, 0, -1));
        }

        [Test]
        public void PatrolsWalkInFreeSpaceAndDoNotSpotPlayerAtSpawn()
        {
            var g = new YardMission();
            Assert.AreEqual(7, g.Guards.Length);
            foreach (var p in g.Guards) Assert.True(YardMap.Free(p.X, p.Z, .47));
            var start = g.Guards[0].X;
            for (int i = 0; i < 900; i++)
            {
                g.Tick(.1);
                foreach (var p in g.Guards) Assert.True(YardMap.Free(p.X, p.Z));
                if (i == 20) Assert.AreNotEqual(start, g.Guards[0].X);
            }
            Assert.AreEqual(100, g.Health);
            Assert.False(g.Detected);
        }

        [Test]
        public void PatrolsUseBothAxesAndVaryBySeedWithoutCuttingCorners()
        {
            var a = new YardMission(124);
            var b = new YardMission(124);
            var other = new YardMission(817);
            var z = new double[a.Guards.Length];
            var starts = new double[a.Guards.Length];
            for (int i = 0; i < starts.Length; i++) starts[i] = a.Guards[i].Z;
            bool varied = false, paused = false;
            for (int frame = 0; frame < 800; frame++)
            {
                a.Tick(.075); b.Tick(.075); other.Tick(.075);
                for (int i = 0; i < a.Guards.Length; i++)
                {
                    var p = a.Guards[i];
                    z[i] = Math.Max(z[i], Math.Abs(p.Z - starts[i]));
                    Assert.AreEqual(p.X, b.Guards[i].X);
                    Assert.AreEqual(p.Z, b.Guards[i].Z);
                    varied |= Math.Abs(p.Z - other.Guards[i].Z) > .5;
                    paused |= !p.Walking;
                    Assert.True(YardMap.Free(p.X, p.Z, .45));
                }
            }
            Assert.True(varied && paused);
            foreach(double spread in z) Assert.Greater(spread, .5);
        }

        [Test]
        public void LureRequiresReachableGroundAndIsSpentEvenIfNoOneHearsIt()
        {
            var g = new YardMission(9);
            Assert.False(g.Lure(0, 21.99), "outside the 14 m radius");
            Assert.False(g.Lure(6, 36), "inside the truck");
            Assert.False(g.Lure(7, 24), "hidden by a low wall");
            Assert.False(g.Lure(double.NaN, 22));
            Assert.True(g.LureAvailable);
            Assert.True(g.Lure(0, 41));
            Assert.False(g.LureAvailable);
            Assert.False(g.Lure(0, 22));
            for (int i = 0; i < 12; i++) g.Tick(.1);
            foreach (var p in g.Guards) Assert.False(p.Tracking);
            Assert.AreEqual(0, g.Shots);
            Assert.AreEqual(YardMission.Capacity, g.Ammo);
            Assert.True(new YardMission().Lure(0, 22), "exactly 14 m");
        }

        [Test]
        public void LandingAttractsTwoPatrolsThenTheyResumeTheirRoutes()
        {
            var g = new YardMission(124);
            // Put a third sentry within earshot, further from the landing.
            var third = g.Guards[1] = new Patrol(-4, 11, -5, -3.5, 1, new Random(12));
            const double lx = 4.86, lz = 23.08;
            Assert.True(g.Lure(lx, lz));
            for (int i = 0; i < 10; i++) g.Tick(.05);
            g.Tick(.019);
            foreach (var p in g.Guards) Assert.False(p.Tracking);
            g.Tick(.001);
            Assert.Less((third.X - lx) * (third.X - lx) + (third.Z - lz) * (third.Z - lz), 16 * 16);
            Assert.True(YardMap.Clear(third.X, 1.52, third.Z, lx, .1, lz));
            for (int i = 0; i < g.Guards.Length; i++)
                Assert.AreEqual(i == 0 || i == 4, g.Guards[i].Tracking);
            double x = g.Guards[0].X, z = g.Guards[4].Z;
            for (int i = 0; i < 18; i++) g.Tick(.1);
            Assert.Greater(g.Guards[0].X, x + 1);
            Assert.Greater(g.Guards[4].Z, z + .5);
            for (int i = 0; i < 40; i++) g.Tick(.1);
            foreach (var p in g.Guards) Assert.False(p.Tracking);
            Assert.False(g.Detected);
            Assert.AreEqual(0, g.Calls);
        }

        [Test]
        public void NoiseIsInvestigatedAtTheShotOriginWithoutTrackingAnUnseenPlayer()
        {
            YardMission MoveAfterShot(double side)
            {
                var game = new YardMission(18);
                game.Fire(0, game.Eye, 36, 0, 1, 0);
                game.Move(side, 4);
                game.Tick(.05);
                return game;
            }
            var a = MoveAfterShot(-3);
            var b = MoveAfterShot(3);
            var p = a.Guards[0];
            Assert.True(p.Tracking && !p.SeesPlayer);
            Assert.AreEqual(Math.Atan2(2, -20), p.Yaw, .0001);
            for (int i = 0; i < 70; i++)
            {
                a.Tick(.05); b.Tick(.05);
                Assert.AreEqual(p.X, b.Guards[0].X);
                Assert.AreEqual(p.Z, b.Guards[0].Z);
                Assert.AreEqual(p.Yaw, b.Guards[0].Yaw);
            }
            Assert.False(p.Tracking);
            Assert.AreEqual(0, a.EnemyShots);
        }

        [Test]
        public void NearbyGunshotThroughCoverStartsAnInvestigationButGivesNoFiringSolution()
        {
            var g = new YardMission(8);
            var p = g.Guards[0] = new Patrol(-6, 24, -9, -1, -1, new Random(9));
            g.Move(-6, -7.8);
            g.PoseChange(0);
            g.Tick(.1); g.Tick(.1);
            Assert.AreEqual(0, g.Fire(g.X, g.Eye, g.Z, 0, 1, 0));
            for (int i = 0; i < 10; i++)
            {
                g.Tick(.05);
                Assert.True(p.Tracking && !p.SeesPlayer);
            }
            Assert.AreEqual(0, g.EnemyShots);
        }

        [Test]
        public void OneNeighbourRespondsThenLosesTheTrailAndReturnsToPatrol()
        {
            var g = new YardMission(71);
            g.Move(0, -16);
            g.Fire(0, g.Eye, g.Z, 0, 1, 0);
            for (int i = 0; i < 30 && g.Calls == 0; i++) g.Tick(.05);
            Assert.AreEqual(1, g.Calls);
            Assert.True(g.Guards[g.LastCaller].SeesPlayer);
            var responders = Array.FindAll(g.Guards, p => p.Supporting);
            Assert.AreEqual(1, responders.Length);
            var helper = responders[0];
            Assert.False(helper.SeesPlayer);
            Assert.True(helper.Flanking);
            g.Move(0, 20);
            double startX = helper.X, startZ = helper.Z, detour = 0;
            for (int i = 0; i < 100; i++)
            {
                double x = helper.X, z = helper.Z;
                g.Tick(.05);
                if (helper.Walking && helper.Flanking)
                    detour = Math.Max(detour, Math.Abs(helper.X - startX));
                Assert.True(YardMap.Clear(x, .52, z, helper.X, .52, helper.Z, .45));
                Assert.LessOrEqual((x - helper.X) * (x - helper.X) + (z - helper.Z) * (z - helper.Z), .18 * .18);
            }
            Assert.Greater(detour, 2);
            Assert.False(YardMap.Clear(startX, .52, startZ, helper.X, .52, helper.Z, .45),
                "the cargo blocks a straight path to the new angle");
            Assert.False(helper.Supporting || helper.Tracking || helper.Flanking);
            Assert.AreEqual(1, g.Calls);
            Assert.AreEqual(0, g.EnemyShots);
        }

        [Test]
        public void DefenderRunsBehindCargoHoldsAndPeeksBeforeReturningFire()
        {
            var g = new YardMission(42);
            // An isolated sentry at the west corner of the big blue container.
            for (int i = 1; i < g.Guards.Length; i++)
                g.Guards[i] = new Patrol(25 + i * .7, 28, 24, 30, 1, new Random(i));
            var p = g.Guards[0] = new Patrol(3.5, 12.5, 2, 5, 1, new Random(2));
            g.Move(0, -37);
            g.Fire(0, g.Eye, g.Z, 0, 1, 0);
            int hiddenFrames = 0, lastHidden = -1;
            bool emerging = false;
            for (int i = 0; i < 160 && g.EnemyShots < 2; i++)
            {
                double x = p.X, z = p.Z;
                g.Tick(.05);
                Assert.True(YardMap.Clear(x, .52, z, p.X, .52, p.Z, .45));
                Assert.LessOrEqual((x - p.X) * (x - p.X) + (z - p.Z) * (z - p.Z), .16 * .16);
                if (!YardMap.Clear(g.X, g.Eye, g.Z, p.X, 1.68, p.Z))
                {
                    Assert.False(p.SeesPlayer);
                    Assert.True(p.TakingCover);
                    Assert.AreEqual(1, g.EnemyShots);
                    if (!p.Walking) hiddenFrames++;
                    lastHidden = i;
                }
                else if (lastHidden >= 0 && p.TakingCover) emerging = true;
                if (g.EnemyShots == 2)
                {
                    Assert.True(p.SeesPlayer);
                    Assert.GreaterOrEqual(i - lastHidden, 12);
                }
            }
            Assert.AreEqual(2, g.EnemyShots);
            Assert.GreaterOrEqual(hiddenFrames, 12);
            Assert.True(emerging);
        }

        [Test]
        public void LivePatrolUsesCoverDuringAStreetEngagement()
        {
            var g = new YardMission(37);
            RaiseAlarm(g, 7);
            for (int i = 0; i < 70; i++)
            {
                g.Tick(.1);
                foreach (var p in g.Guards)
                {
                    if (p.TakingCover && !p.Walking && !p.SeesPlayer &&
                        !YardMap.Clear(p.X, 1.52, p.Z, g.X, g.Eye, g.Z)) return;
                }
            }
            Assert.Fail("No sentry reached cover during the firefight.");
        }

        static void RaiseAlarm(YardMission g, double z)
        {
            g.Move(-g.X, z - g.Z);
            g.Fire(g.X, g.Eye, g.Z, 0, 1, 0);
            for (int i = 0; i < 35 && !g.Detected; i++) g.Tick(.05);
            Assert.True(g.Detected);
        }

        [TestCase(20)]
        [TestCase(-15)]
        public void ConfirmedContactSendsOnePairToTheFartherClearing(double z)
        {
            var g = new YardMission(19);
            var original = g.Guards;
            RaiseAlarm(g, z);
            Assert.AreEqual(0, g.DropTime);
            Assert.AreEqual(z > 0 ? -10 : 10, g.DropZ);
            Assert.True(YardMap.Free(g.DropX, g.DropZ, 4));
            g.Move(0, 40 - g.Z);
            for (int i = 0; i < 84; i++) g.Tick(.1);
            g.Tick(0);
            Assert.AreEqual(8.4, g.DropTime, .0001);
            Assert.AreSame(original, g.Guards);
            Assert.AreEqual(7, g.Guards.Length);
            g.Tick(.1);
            Assert.AreEqual(YardMission.DropGuards, g.Guards.Length);
            Assert.AreEqual(9, g.Guards.Length);
            for (int i = 0; i < 7; i++) Assert.AreSame(original[i], g.Guards[i]);
            var team = g.Guards;
            Assert.True(team[7].Flanking);
            Assert.False(team[8].Flanking);
            for (int i = 0; i < 6; i++) g.Tick(.1);
            for (int i = 7; i < 9; i++)
            {
                int side = i == 7 ? -1 : 1;
                Assert.AreEqual(g.DropX + side * 1.45, team[i].X);
                Assert.AreEqual(g.LandingZ(side), team[i].Z);
                Assert.False(team[i].Walking || team[i].SeesPlayer);
            }
            for (int i = 0; i < 220; i++) g.Tick(.1);
            Assert.Greater(g.DropTime, 12);
            Assert.AreSame(team, g.Guards);
            Assert.AreEqual(0, g.EnemyShots);
        }

        [TestCase(-1)]
        [TestCase(1)]
        public void RopeAvoidsThePlayerAndThereIsNoInstantHitAtTouchdown(int side)
        {
            var g = new YardMission(8);
            RaiseAlarm(g, 20);
            g.Move(0, 20);
            for (int i = 0; i < 82; i++) g.Tick(.1);
            g.Move(0, g.DropZ - g.Z);
            g.Move(side * 1.45, 0);
            for (int i = 0; i < 3; i++) g.Tick(.1);
            var p = g.Guards[side < 0 ? 7 : 8];
            Assert.GreaterOrEqual(Math.Abs(g.Z - p.Z), 1);
            Assert.True(YardMap.Free(p.X, p.Z, .47));
            Assert.AreEqual(0, g.EnemyShots);
            Assert.False(p.SeesPlayer);
        }

        [Test]
        public void OccupiedLandingSlotsPreserveClearanceAndNoOneCutsThroughCargo()
        {
            for (int seed = 0; seed < 12; seed++)
            {
                var g = new YardMission(seed);
                RaiseAlarm(g, seed % 2 == 0 ? 20 : -15);
                g.Move(0, 40 - g.Z);
                // A sentry occupying each rope endpoint, unable to leave it.
                for (int side = -1; side <= 1; side += 2)
                {
                    double x = side * 1.45;
                    g.Guards[side < 0 ? 1 : 2] = new Patrol(x, g.DropZ, x, x, side, new Random(seed));
                }
                double dt = seed % 3 == 0 ? .1 : .033;
                var px = new double[YardMission.MaxGuards];
                var pz = new double[YardMission.MaxGuards];
                while (g.DropTime < 15)
                {
                    int n = g.Guards.Length;
                    for (int i = 0; i < n; i++)
                    {
                        px[i] = g.Guards[i].X;
                        pz[i] = g.Guards[i].Z;
                    }
                    g.Tick(dt);
                    Assert.True(g.Active);
                    for (int i = 0; i < n; i++)
                    {
                        var p = g.Guards[i];
                        double dx = px[i] - p.X, dz = pz[i] - p.Z;
                        if (dx == 0 && dz == 0) continue;
                        Assert.True(dx * dx + dz * dz <= 3.41 * 3.41 * dt * dt);
                        Assert.True(YardMap.Clear(px[i], .52, pz[i], p.X, .52, p.Z, .45));
                    }
                    if (n == g.Guards.Length) continue;
                    Assert.That(g.DropTime, Is.InRange(8.5, 8.5 + dt));
                    Assert.GreaterOrEqual(Math.Abs(g.Guards[7].Z - g.DropZ), 1);
                    Assert.GreaterOrEqual(Math.Abs(g.Guards[8].Z - g.DropZ), 1);
                }
                Assert.AreEqual(9, g.Guards.Length);
                Assert.AreEqual(0, g.EnemyShots);
            }
        }

        [Test]
        public void DisablingTheRadioPreventsTheFlightOnlyBeforeContact()
        {
            void VisitRadio(YardMission g)
            {
                g.Move(0, 39 - g.Z);
                g.Move(g.TaskX, 0);
                g.Move(0, g.TaskZ - g.Z);
                Assert.True(g.Collect());
                g.Move(0, 39 - g.Z);
                g.Move(-g.X, 0);
            }
            var silent = new YardMission(19);
            VisitRadio(silent);
            Assert.True(silent.Jammed);
            RaiseAlarm(silent, 20);
            silent.Move(0, 20);
            for (int i = 0; i < 130; i++) silent.Tick(.1);
            Assert.AreEqual(-1, silent.DropTime);
            Assert.AreEqual(7, silent.Guards.Length);

            var late = new YardMission(19);
            RaiseAlarm(late, 20);
            VisitRadio(late);
            Assert.False(late.Jammed);
            for (int i = 0; i < 90; i++) late.Tick(.1);
            Assert.AreEqual(9, late.Guards.Length);
        }

        [Test]
        public void AlertedGuardsIgnoreTheLureAndStaggerTheirShots()
        {
            var g = new YardMission(12);
            g.Move(0, -16);
            g.Fire(0, g.Eye, g.Z, 0, 1, 0);
            for (int i = 0; i < 16; i++) g.Tick(.05);
            var first = g.Guards[0];
            Assert.True(first.SeesPlayer && first.Alert == 1);
            Assert.True(g.Lure(4, 18));
            int previous = -100, count = 0;
            bool another = false;
            for (int i = 0; i < 100; i++)
            {
                g.Tick(.05);
                Assert.True(first.SeesPlayer && first.Alert == 1);
                if (g.EnemyShots == count) continue;
                Assert.AreEqual(++count, g.EnemyShots);
                Assert.GreaterOrEqual((i - previous) * .05, .85);
                previous = i;
                Assert.True(g.Guards[g.LastAttacker].SeesPlayer);
                another |= g.LastAttacker != 0;
                Assert.AreEqual(100 - count * 14, g.Health);
            }
            Assert.True(another);
            Assert.GreaterOrEqual(count, 4);
        }

        [Test]
        public void StationaryProneConcealsAndFiringBreaksIt()
        {
            var g = new YardMission();
            g.PoseChange(450);
            for (int i = 0; i < 14; i++) g.Tick(.1);
            Assert.True(g.Hidden);
            g.Fire(0, .39, 36, 0, 0, -1);
            Assert.False(g.Hidden);
            g.PoseChange(0);
            Assert.AreEqual(0, g.Pose);
        }

        [Test]
        public void FlightIsZeroedAtTheSightAndDropsWithTime()
        {
            var path = new YardFlight(0, 1.48, 36, 0, 0, -1);
            double time = 24 / YardFlight.Speed;
            Assert.Greater(path.Height(time / 2), 1.48);
            Assert.AreEqual(1.48, path.Height(time), .00001);
            Assert.Less(path.Height(2 * time), 1.48);
            Assert.AreEqual(YardFlight.Gravity * time * time, 1.48 - path.Height(2 * time), .00001);
        }

        [Test]
        public void FirstImpactCanBeTheFaceOrTheTopOfCoverOrTheGround()
        {
            var wall = new YardFlight(-6, 1, 31, 0, 0, -1);
            Assert.AreEqual(0, wall.Surface);
            Assert.AreEqual(27.5, wall.Z + wall.Vz * wall.Duration, .00001);
            var top = new YardFlight(-6, 1.58, 31, 0, -.1, -1);
            Assert.AreEqual(0, top.Surface);
            Assert.AreEqual(1.18, top.Height(top.Duration), .00001);
            var sand = new YardFlight(0, 1.5, 36, 0, -.42, -1);
            Assert.AreEqual(YardFlight.Ground, sand.Surface);
            Assert.AreEqual(0, sand.Height(sand.Duration), .00001);
        }

        [Test]
        public void ActualMuzzleAndViewMustBothClearCover()
        {
            var g = new YardMission();
            g.Move(-6, -7.99);
            Assert.AreEqual(-2, g.Fire(-6, 2, 31, 0, 0, -1, 24, -6, 1.12, 27.12));
            Assert.AreEqual(0, g.Shots);
            Assert.AreEqual(YardMission.Capacity, g.Ammo);
        }

        [Test]
        public void DistantHitUsesFallingPathInsteadOfSightHeight()
        {
            var g = new YardMission();
            var guard = g.Guards[3];
            // At the far end of the road the line of sight passes through
            // the head band, but the projectile has already dropped below it.
            Assert.AreEqual(1, g.Fire(0, g.Eye, g.Z, guard.X, 1.60 - g.Eye, guard.Z - g.Z));
            Assert.AreEqual(3, g.LastTarget);
            Assert.AreEqual(0, g.Headshots);
            Assert.Less(g.LastShot.Height(g.LastShot.Duration), 1.51);
        }

        [Test]
        public void FlightEndsAtTheHitAndIsUnaffectedByFurtherTicks()
        {
            var g = new YardMission();
            Assert.AreEqual(3, g.Fire(0, 1.48, 36, -2, .21, -20, 24, .12, 1.4, 35.12));
            var path = g.LastShot;
            Assert.AreEqual(YardFlight.Actor, path.Surface);
            Assert.AreEqual(16, path.Z + path.Vz * path.Duration, .001);
            Assert.That(path.Height(path.Duration), Is.InRange(1.68, 1.72));
            g.Tick(.1);
            Assert.AreEqual(-1, g.Fire(0, 1.48, 36, 1, 0, 0));
            Assert.AreEqual(path, g.LastShot);
        }

        [Test]
        public void ShotCooldownHeadHitAndReloadAreAuthoritative()
        {
            var g = new YardMission();
            var guard = g.Guards[0];
            double dx = guard.X - g.X, dz = guard.Z - g.Z;
            Assert.AreEqual(3, g.Fire(0, 1.6, g.Z, dx, .09, dz));
            Assert.False(guard.Alive);
            Assert.AreEqual(1, g.Headshots);
            Assert.AreEqual(-1, g.Fire(0, 1.6, g.Z, dx, .09, dz));
            Assert.AreEqual(YardMission.Capacity - 1, g.Ammo);
            g.Reload();
            Assert.AreEqual(-1, g.Fire(0, 1.6, g.Z, 0, 0, -1));
            for (int i = 0; i < 20; i++) g.Tick(.1);
            Assert.AreEqual(YardMission.Capacity, g.Ammo);
            Assert.AreEqual(1, g.Kills);
        }

        [Test]
        public void PatrolReturnsFireAndFailureLocksTheSession()
        {
            var g = new YardMission();
            g.Move(0, -16);
            g.Fire(0, 1.5, g.Z, 0, 1, 0);
            for (int i = 0; i < 180; i++) g.Tick(.1);
            Assert.AreEqual(YardPhase.Failed, g.Phase);
            Assert.False(g.LureAvailable || g.Lure(g.X, g.Z));
            Assert.False(g.Interact());
            Assert.AreEqual(0, g.Result(1000).Bounty);
            Assert.AreEqual(-1, g.Fire(0, 1.5, g.Z, 0, 0, -1));
        }

        [Test]
        public void RescueNeedsBothFollowersAndSettlesOnce()
        {
            var g = new YardMission();
            Assert.False(g.Interact());
            g.Move(0, -65);
            Assert.True(g.Interact());
            Assert.AreEqual(YardPhase.Escort, g.Phase);
            Assert.False(g.Interact());
            g.Move(0, 63);
            Assert.False(g.Interact());
            for (int i = 0; i < 175; i++) g.Tick(.1);
            Assert.True(g.Interact());
            Assert.AreEqual(YardPhase.Safe, g.Phase);
            Assert.Greater(g.Result(120000).Bounty, 0);
            Assert.False(g.Interact());
        }

        [TestCase(0, 4.46)]
        [TestCase(0, -4.46)]
        [TestCase(-4.46, 0)]
        [TestCase(3.9, 1.9)]
        [TestCase(-3.7, 2.35)]
        [TestCase(0, 0)]
        public void BoardingKeepsSeparatePlacesAndReassemblesAfterLeaving(double dx, double dz)
        {
            var g = new YardMission();
            g.Move(0, -66);
            Assert.True(g.Interact());
            g.Move(0, 65 + dz);
            g.Move(dx, 0);
            Assert.True(g.InExit);
            Assert.False(g.CanInteract);
            void Assemble()
            {
                for (int i = 0; i < 350; i++)
                {
                    g.Tick(.05);
                    foreach (var c in g.Civilians) Assert.True(YardMap.Free(c.X, c.Z, .2));
                }
                Assert.AreEqual(2, g.Arrived);
                var a = g.Civilians[0]; var b = g.Civilians[1];
                double Square(double x) => x * x;
                Assert.Greater(Square(a.X - b.X) + Square(a.Z - b.Z), .81);
                foreach (var c in g.Civilians)
                    Assert.Greater(Square(c.X - g.X) + Square(c.Z - g.Z), .36);
            }
            Assemble();
            g.Move(-dx, 0);
            g.Move(0, -6 - dz);
            g.Tick(.08);
            Assert.False(g.CanInteract);
            g.Move(0, 6 + dz);
            g.Move(dx, 0);
            Assemble();
            Assert.True(g.Interact());
            Assert.False(g.Interact());
        }

        [Test]
        public void AlertGivesTimeToReactAndLosingSightCancelsDamage()
        {
            var g = new YardMission();
            g.Move(0, -16);
            g.Fire(0, 1.5, g.Z, 0, 1, 0);
            for (int i = 0; i < 40 && !g.Detected; i++) g.Tick(.05);
            Assert.True(g.Detected);
            Assert.False(g.Wounded);
            g.Move(0, 21);
            for (int i = 0; i < 30; i++) g.Tick(.05);
            Assert.AreEqual(100, g.Health);
        }

        [Test]
        public void FollowersCanRoundACornerWithoutCuttingThroughAWall()
        {
            var g = new YardMission();
            g.Move(0, -65);
            Assert.True(g.Interact());
            g.Move(0, 9);
            g.Move(-10, 0);
            g.Move(0, 6);
            g.Move(10, 0);
            g.Move(0, 48);
            for (int i = 0; i < 205; i++)
            {
                g.Tick(.1);
                foreach (var p in g.Civilians) Assert.True(YardMap.Free(p.X, p.Z, .2));
            }
            Assert.True(g.Interact());
        }
    }
}
