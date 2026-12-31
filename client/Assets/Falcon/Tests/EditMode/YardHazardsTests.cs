using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardHazardsTests
    {
        static int Prop(double x, double z)
        {
            int prop = 0;
            var b = YardMap.Solids;
            for (int i = 0; i < b.GetLength(0); i++)
            {
                if (b[i, 5] != 3 && b[i, 5] != 8) continue;
                if (b[i, 0] == x && b[i, 1] == z) return prop;
                prop++;
            }
            throw new ArgumentException("Missing prop");
        }

        static int Aim(YardMission g, double x, double z, double y = .64) =>
            g.Fire(g.X, g.Eye, g.Z, x - g.X, y - g.Eye, z - g.Z);

        static void Wait(YardMission g, int frames)
        {
            for (int i = 0; i < frames; i++) g.Tick(.05);
        }

        [Test]
        public void WoodYieldsOnTheThirdRoundAndClearsOnlyTheCurrentMission()
        {
            var g = new YardMission(10);
            var untouched = new YardMission(10);
            const double x = 5.55, z = 28.65;
            int box = Prop(x, z);
            Assert.AreEqual(13, g.Terrain.Count);
            for (int hp = 3; hp > 0; hp--)
            {
                Assert.False(g.Terrain.Free(x, z));
                Assert.False(g.Terrain.Clear(x, 1, z + 1.5, x, 1, z - 1));
                Assert.AreEqual(hp, g.Terrain.Health(box));
                Assert.AreEqual(0, Aim(g, x, z, 1.2));
                Assert.AreEqual(box, g.LastShot.Prop);
                Assert.AreEqual(3, g.LastShot.Surface);
                Assert.AreEqual(z + .9, g.LastShot.Z + g.LastShot.Vz * g.LastShot.Duration, .0001);
                Wait(g, 6);
            }
            Assert.True(g.Terrain.Free(x, z));
            Assert.True(g.Terrain.Clear(x, 1, z + 1.5, x, 1, z - 1));
            Assert.AreEqual(0, g.Terrain.Health(box));
            Assert.AreEqual(0, Aim(g, x, z, 1.2));
            Assert.AreNotEqual(box, g.LastShot.Prop);
            g.Move(0, 31 - g.Z);
            g.Move(x, 0);
            g.Move(0, z - g.Z);
            Assert.AreEqual(z, g.Z, .001);
            Assert.AreEqual(3, untouched.Terrain.Health(box));
            Assert.False(untouched.Terrain.Free(x, z));
            Assert.False(YardMap.Free(x, z));
        }

        [Test]
        public void OpeningACrateRestoresSightButTheAdjacentDrumStillProtectsACrouchingPlayer()
        {
            var g = new YardMission(18);
            const double z = 28.65;
            g.Move(0, z - g.Z);
            var guard = g.Guards[0] = new Patrol(7.8, z, 7.8, 7.8, -1, new Random(9));
            for (int shot = 0; shot < 3; shot++)
            {
                g.Tick(.05);
                Assert.False(guard.SeesPlayer);
                Assert.AreEqual(0, Aim(g, 5.55, z, 1.45));
                Assert.AreEqual(3, g.LastShot.Surface);
                Wait(g, 5);
            }
            Assert.True(guard.SeesPlayer);
            g.PoseChange(0);
            Wait(g, 5);
            Assert.False(guard.SeesPlayer);
            Assert.AreEqual(1, g.Terrain.Health(Prop(3.95, z)));
        }

        [Test]
        public void BothWorkersCanFollowThePlayerThroughDestroyedCover()
        {
            var g = new YardMission(10);
            for (int i = 0; i < g.Guards.Length; i++)
                g.Guards[i] = new Patrol(-30, -8 + i, -31, -29, 1, new Random(i));
            g.Move(0, g.RescueZ - g.Z);
            Assert.True(g.Interact());
            g.Move(0, 31 - g.Z);
            for (int i = 0; i < 3; i++)
            {
                Aim(g, 5.55, 28.65, 1.45);
                Assert.AreEqual(3, g.LastShot.Surface);
                Wait(g, 6);
            }
            g.Move(5.55, 0);
            g.Move(0, 28.65 - g.Z);
            g.Move(2.55, 0);
            var entered = new bool[2];
            for (int i = 0; i < 600; i++)
            {
                g.Tick(.05);
                for (int j = 0; j < 2; j++)
                {
                    var c = g.Civilians[j];
                    entered[j] |= Math.Abs(c.X - 5.55) < 1 && Math.Abs(c.Z - 28.65) < .9;
                }
            }
            Assert.True(entered[0] && entered[1]);
        }

        [Test]
        public void RoundDrumsHaveAFlatLidAndEmptyCorners()
        {
            var g = new YardMission(9);
            const double x = 3.95, z = 28.65;
            var lid = new YardFlight(x, 2, z, 0, -1, 0, terrain: g.Terrain);
            Assert.AreEqual(8, lid.Surface);
            Assert.AreEqual(1.28, lid.Height(lid.Duration), .00001);
            var corner = new YardFlight(x + .4, 2, z + .4, 0, -1, 0, terrain: g.Terrain);
            Assert.AreEqual(YardFlight.Ground, corner.Surface);
            Assert.True(g.Terrain.Free(x + .4, z + .4, 0));
            Assert.True(g.Terrain.Clear(x + .4, 2, z + .4, x + .4, .1, z + .4));
        }

        [Test]
        public void GuardsHearingAnExplosionInvestigateTheDrumWithoutSpottingTheShooter()
        {
            var g = new YardMission(75);
            var guard = g.Guards[1] = new Patrol(-9, 13.8, -11, -7, -1, new Random(14));
            Aim(g, -3.65, 15.5);
            g.Tick(.05);
            Assert.True(guard.Tracking);
            Assert.False(guard.SeesPlayer || g.Detected);
            Assert.AreEqual(Math.Atan2(-3.65 - guard.X, guard.Z - 15.5), guard.Yaw, .001);
        }

        [Test]
        public void AGuardInFrontOfTheDrumInterceptsTheShot()
        {
            var g = new YardMission(91);
            g.Guards[0] = new Patrol(3.95 / 2, (36 + 28.65) / 2, 0, 3, 1);
            Assert.AreEqual(1, Aim(g, 3.95, 28.65));
            Assert.AreEqual(YardFlight.Actor, g.LastShot.Surface);
            Assert.AreEqual(-1, g.LastShot.Prop);
            Assert.AreEqual(1, g.Terrain.Health(Prop(3.95, 28.65)));
            Assert.AreEqual(0, g.BlastHits);
        }

        [Test]
        public void BlastBreaksNearbyWoodButItShieldsActorsForThisExplosion()
        {
            var g = new YardMission(8);
            const double x = 3.95, z = 28.65;
            int drum = Prop(x, z), box = Prop(5.55, z);
            // Open, behind the box, behind the low wall, edge of range, outside.
            g.Guards[0] = new Patrol(2.3, z, 0, 3, 1);
            g.Guards[1] = new Patrol(7.4, z, 7, 8, -1);
            g.Guards[2] = new Patrol(6, 25, 4, 8, -1);
            g.Guards[3] = new Patrol(-1.3, z, -2, 0, 1);
            g.Guards[4] = new Patrol(-2.2, z, -3, 0, 1);
            Assert.AreEqual(0, Aim(g, x, z));
            var path = g.LastShot;
            double dx = path.X + path.Vx * path.Duration - x;
            double dz = path.Z + path.Vz * path.Duration - z;
            Assert.AreEqual(.48, Math.Sqrt(dx * dx + dz * dz), .000001);
            Assert.AreEqual(drum, path.Prop);
            Assert.AreEqual(8, path.Surface);
            Assert.AreEqual(0, g.Terrain.Health(drum));
            Assert.AreEqual(0, g.Terrain.Health(box));
            Assert.AreEqual(1 | (1 << 3), g.BlastHits);
            Assert.AreEqual(1, g.BlastDeaths);
            Assert.False(g.Guards[0].Alive);
            Assert.True(g.Guards[3].Alive);
            Assert.AreEqual(100, g.Health);
            Assert.AreEqual(1, g.Kills);
            Assert.AreEqual(1, g.BlastKills);
            Assert.AreEqual(0, g.Headshots);
            Wait(g, 6);
            Aim(g, x, z);
            Assert.AreEqual(0, g.BlastDeaths);
            Assert.AreEqual(0, g.BlastHits);
            Assert.AreEqual(1, g.Kills);
            Assert.AreNotEqual(drum, g.LastShot.Prop);
        }

        [Test]
        public void OneOpeningShotCanEliminateAPatrolAndNearbyHeavy()
        {
            var g = new YardMission(37);
            g.Guards[1] = new Patrol(-5.2, 16, -8, -4, 1, role: GuardRole.Heavy);
            g.Guards[2] = new Patrol(-7.1, 16, -8, -4, 1, role: GuardRole.Heavy);
            Aim(g, -3.65, 15.5);
            Assert.AreEqual(3, g.BlastDeaths);
            Assert.AreEqual(7, g.BlastHits);
            Assert.AreEqual(2, g.Kills);
            Assert.AreEqual(2, g.BlastKills);
            Assert.AreEqual(0, g.Headshots);
            Assert.AreEqual(1, g.Shots);
            Assert.AreEqual(-1, g.LastTarget);
            g.Tick(.05);
            Assert.True(g.Guards[2].Tracking);
        }

        [Test]
        public void RiskFallsWithDistanceAndArmourCanAbsorbTheBlast()
        {
            double Damage(double z, bool collect = false)
            {
                var g = new YardMission(264, 1);
                g.Move(0, 31 - g.Z);
                if (collect)
                {
                    g.Move(g.TaskX, 0);
                    Assert.True(g.Collect());
                    g.Move(-g.X, 0);
                }
                g.Move(0, z - g.Z);
                g.Move(2, 0);
                Assert.AreEqual(0, Aim(g, 3.55, 19.3));
                Assert.AreEqual(8, g.LastShot.Surface);
                Assert.AreEqual(100 - g.Health, g.BlastDamage);
                Assert.AreEqual(g.BlastDamage > 0, g.Wounded);
                if (collect) Assert.AreEqual(1, g.Plates);
                return g.BlastDamage;
            }
            Assert.Greater(Damage(21), Damage(24));
            Assert.Greater(Damage(24), 0);
            Assert.AreEqual(0, Damage(26));
            Assert.AreEqual(0, Damage(21, true));
        }

        [Test]
        public void SmokeRejectsBadThrowsAndHasOneBoundedLifetime()
        {
            var g = new YardMission(5);
            Assert.AreEqual(-1, g.SmokeTime);
            Assert.False(g.Smoke(0, 21.99));
            Assert.False(g.Smoke(3.95, 28.65));
            Assert.False(g.Smoke(-6, 25));
            Assert.False(g.Smoke(double.NaN, 27));
            Assert.True(g.SmokeAvailable);
            Assert.True(g.Smoke(0, 22));
            Assert.False(g.Smoke(0, 29));
            Assert.True(g.LureAvailable);
            Wait(g, 10);
            Assert.AreEqual(0, g.SmokeRadius);
            Wait(g, 12);
            Assert.That(g.SmokeRadius, Is.InRange(2, 2.3));
            Wait(g, 13);
            Assert.AreEqual(4.5, g.SmokeRadius);
            Assert.False(g.Terrain.Visible(0, g.Eye, 30, 0, 1.68, 14));
            Assert.True(g.Terrain.Visible(-5, g.Eye, 25, -5, 1.68, 14));
            Assert.True(g.Terrain.Clear(0, g.Eye, 30, 0, 1.68, 14));
            Assert.True(g.Terrain.Free(0, 22));
            Wait(g, 160);
            Assert.Less(g.SmokeRadius, 4.5);
            Wait(g, 40);
            Assert.AreEqual(0, g.SmokeRadius);
            Assert.True(g.Terrain.Visible(0, g.Eye, 30, 0, 1.68, 14));
            Assert.False(g.SmokeAvailable);
            Assert.AreEqual(0, g.Shots);
        }

        [Test]
        public void SmokeBreaksASniperLockButAnUnaidedRoundCanStillHit()
        {
            var g = new YardMission(51);
            for (int i = 1; i < g.Guards.Length; i++)
                g.Guards[i] = new Patrol(25 + i * .7, 28, 24, 30, 1, new Random(i));
            var sniper = g.Guards[0] = new Patrol(-10, 20, -11, -9, 1, role: GuardRole.Sniper);
            g.Move(0, -16);
            Wait(g, 42);
            Assert.Greater(sniper.AimProgress, .3);
            Assert.True(g.Smoke(-5, 20));
            Wait(g, 12);
            Assert.False(sniper.SeesPlayer);
            Assert.AreEqual(0, sniper.AimProgress);
            Wait(g, 24);
            Assert.AreEqual(0, g.EnemyShots);
            Assert.False(g.Terrain.Visible(g.X, g.Eye, g.Z, sniper.X, 1.68, sniper.Z));
            Assert.AreEqual(3, Aim(g, sniper.X, sniper.Z, 1.7));
            Assert.AreEqual(1, g.Headshots);
        }
    }
}
