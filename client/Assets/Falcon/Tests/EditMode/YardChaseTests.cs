using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardChaseTests
    {
        static void Wait(YardMission g, int frames)
        {
            for (int i = 0; i < frames; i++) g.Tick(.05);
        }

        static YardMission Isolate(GuardRole role, double x = -2, double z = 20)
        {
            var g = new YardMission(29);
            for (int i = 1; i < g.Guards.Length; i++)
                g.Guards[i] = new Patrol(25 + i * .7, 28, 24, 30, 1, new Random(i));
            g.Guards[0] = new Patrol(x, z, x, x, 1, new Random(0), role: role);
            return g;
        }

        static int Shoot(YardMission g, Patrol p, double height = 1.7) =>
            g.Fire(g.X, g.Eye, g.Z, p.X - g.X, height - g.Eye, p.Z - g.Z);

        [TestCase(GuardRole.Patrol, 2)]
        [TestCase(GuardRole.Heavy, 3)]
        public void BodyArmourProtectsTheTorsoOnly(GuardRole role, int hits)
        {
            var g = Isolate(role);
            g.Move(0, -16);
            for (int i = 1; i <= hits; i++)
            {
                Assert.AreEqual(i == hits ? 2 : 1, Shoot(g, g.Guards[0], 1.1));
                Assert.AreEqual(i == hits ? 1 : 0, g.Kills);
                Wait(g, 7);
            }
            g = Isolate(role);
            g.Move(0, -16);
            Assert.AreEqual(3, Shoot(g, g.Guards[0]));
            Assert.AreEqual(1, g.Kills);
        }

        [TestCase(GuardRole.Patrol, 14, 1.35)]
        [TestCase(GuardRole.Assault, 14, 1.05)]
        [TestCase(GuardRole.Heavy, 18, 2.1)]
        public void CloseRangeCadenceStillGivesTimeToEscape(GuardRole role, int damage, double gap)
        {
            var g = Isolate(role);
            g.Move(0, -16);
            for (int i = 0; i < 40 && !g.Detected; i++) g.Tick(.05);
            Assert.True(g.Detected);
            Wait(g, 11);
            Assert.AreEqual(0, g.EnemyShots);
            for (int i = 0; i < 5 && g.EnemyShots == 0; i++) g.Tick(.05);
            Assert.AreEqual(100 - damage, g.Health);
            int count = 0;
            while (count < 55 && g.EnemyShots == 1) { count++; g.Tick(.05); }
            Assert.AreEqual(100 - 2 * damage, g.Health);
            Assert.AreEqual(gap, count * .05, .051);
        }

        [Test]
        public void SniperWarnsAcrossTheStreetAndLosesAimOnADodgeOrCover()
        {
            var g = Isolate(GuardRole.Sniper, -20, -19);
            var sniper = g.Guards[0];
            g.Move(0, -55);
            Wait(g, 50);
            Assert.That(sniper.AimProgress, Is.InRange(.6, .8));
            g.Move(0, 2.3);
            g.Tick(.05);
            Assert.Less(sniper.AimProgress, .05);
            Wait(g, 26);
            Assert.AreEqual(0, g.EnemyShots);
            Assert.Greater(sniper.AimProgress, .75);
            g.Move(0, -30 - g.Z);
            Wait(g, 15);
            Assert.False(sniper.SeesPlayer);
            Assert.AreEqual(0, sniper.AimProgress);
            Assert.AreEqual(0, g.EnemyShots);

            g = Isolate(GuardRole.Sniper, -20, -19);
            g.Move(0, -55);
            Wait(g, 59);
            Assert.AreEqual(0, g.EnemyShots);
            Wait(g, 7);
            Assert.AreEqual(1, g.EnemyShots);
            Assert.AreEqual(76, g.Health);
            Assert.AreEqual(0, g.Guards[0].AimProgress);
        }

        static void Jam(YardMission g)
        {
            g.Move(0, -5);
            g.Move(g.TaskX, 0);
            Assert.True(g.Collect() && g.Jammed);
            g.Move(-g.X, 0);
        }

        static void Alarm(YardMission g)
        {
            g.Move(0, 20 - g.Z);
            g.Fire(g.X, g.Eye, g.Z, 0, 1, 0);
            for (int i = 0; i < 35 && !g.Detected; i++) g.Tick(.05);
            Assert.True(g.Detected);
        }

        static void Rescue(YardMission g)
        {
            g.Move(0, g.RescueZ - g.Z);
            Assert.True(g.Interact());
        }

        [TestCase(true)]
        [TestCase(false)]
        public void PursuitWaitsForRescueContactAndAnyPendingDrop(bool jam)
        {
            var g = new YardMission(20);
            if (jam) Jam(g);
            Alarm(g);
            Assert.AreEqual(-1, g.ChaseTime);
            Rescue(g);
            g.Move(0, 35 - g.Z);
            if (!jam)
            {
                Wait(g, 169);
                Assert.AreEqual(-1, g.ChaseTime);
                Wait(g, 1);
                Assert.AreEqual(GuardRole.Assault, g.Guards[7].Role);
                Assert.AreEqual(GuardRole.Heavy, g.Guards[8].Role);
            }
            else Assert.AreEqual(-1, g.DropTime);
            Assert.AreEqual(0, g.ChaseTime);
            var team = g.Guards;
            Wait(g, 59);
            Assert.AreSame(team, g.Guards);
            Assert.AreEqual(0, g.Pursuers);
            Wait(g, 1);
            Assert.AreEqual(jam ? 9 : YardMission.MaxGuards, g.Guards.Length);
            Assert.AreEqual(2, g.Pursuers);
            for (int i = 0; i < team.Length; i++) Assert.AreSame(team[i], g.Guards[i]);
            var full = g.Guards;
            var a = full[team.Length];
            var b = full[team.Length + 1];
            Assert.AreEqual(g.ChaseZ, a.Z);
            Assert.AreEqual(GuardRole.Assault, a.Role);
            Assert.AreEqual(GuardRole.Patrol, b.Role);
            double max = -40;
            for (int i = 0; i < 320; i++)
            {
                double ax = a.X, az = a.Z, bx = b.X, bz = b.Z;
                g.Tick(.05);
                CheckPath(a, ax, az);
                CheckPath(b, bx, bz);
                max = Math.Max(max, Math.Min(a.Z, b.Z));
            }
            Assert.Greater(max, 12);
            Assert.AreSame(full, g.Guards);
            Assert.AreEqual(0, g.Pursuers);
            Assert.AreEqual(0, g.EnemyShots);
            Assert.True(g.Interact());

            void CheckPath(Patrol p, double x, double z)
            {
                Assert.True(YardMap.Clear(x, .52, z, p.X, .52, p.Z, .47));
                Assert.LessOrEqual(Math.Sqrt(Math.Pow(p.X - x, 2) + Math.Pow(p.Z - z, 2)), .321);
                Assert.Less(p.Z, 14);
            }
        }

        [Test]
        public void LateAlarmStillDispatchesOnceAndTheTwoRolesStopAtDifferentRanges()
        {
            var g = Isolate(GuardRole.Patrol);
            Jam(g);
            Rescue(g);
            Wait(g, 80);
            Assert.AreEqual(-1, g.ChaseTime);
            Alarm(g);
            Assert.AreEqual(3, Shoot(g, g.Guards[0]));
            g.Move(0, -22);
            Wait(g, 60);
            Assert.AreEqual(2, g.Pursuers);
            var point = g.Guards[7];
            var rear = g.Guards[8];
            for (int i = 0; i < 225 && g.EnemyShots == 0; i++) g.Tick(.05);
            Assert.AreEqual(8, g.LastAttacker);
            Assert.True(rear.SeesPlayer && !rear.Walking && point.Walking);
            Assert.AreEqual(3, Shoot(g, rear));
            Assert.AreEqual(1, g.Pursuers);
            for (int i = 0; i < 90 && g.EnemyShots == 1; i++) g.Tick(.05);
            Assert.AreEqual(7, g.LastAttacker);
            Assert.Greater(point.Z - rear.Z, 4);
            Assert.AreEqual(3, Shoot(g, point));
            Wait(g, 300);
            Assert.AreEqual(0, g.Pursuers);
            Assert.AreEqual(9, g.Guards.Length);
            Assert.False(g.Guards[0].Alive || rear.Alive || point.Alive);
            Assert.AreEqual(3, g.Kills);
        }

        [Test]
        public void TheEastSniperCanFindAnAngleOnTheWarehouseApproach()
        {
            var g = new YardMission(7);
            var sniper = g.Guards[6];
            Assert.AreEqual(GuardRole.Sniper, sniper.Role);
            g.Move(0, -22 - g.Z);
            g.Fire(g.X, g.Eye, g.Z, 0, 1, 0);
            int warning = 0;
            for (int i = 0; i < 240 && g.Active && g.LastAttacker != 6; i++)
            {
                g.Tick(.05);
                if (sniper.AimProgress <= 0) continue;
                Assert.True(YardMap.Clear(sniper.X, 1.4, sniper.Z, g.X, g.Eye * .88, g.Z));
                warning++;
            }
            Assert.AreEqual(6, g.LastAttacker);
            Assert.GreaterOrEqual(warning, 32);
        }

        [Test]
        public void RepeatedNoiseBehindTheWallDoesNotFreezeThePursuit()
        {
            var g = Isolate(GuardRole.Patrol);
            Jam(g);
            Alarm(g);
            Rescue(g);
            Wait(g, 60);
            for (int i = 0; i < 4; i++)
            {
                g.Fire(g.X, g.Eye, g.Z, 0, 1, 0);
                Wait(g, 6);
            }
            for (int i = 7; i < 9; i++)
            {
                Assert.Greater(g.Guards[i].Z - g.ChaseZ, 4);
                Assert.False(g.Guards[i].SeesPlayer);
            }
            Assert.AreEqual(0, g.EnemyShots);
        }

        [Test]
        public void ReachingTheGateDuringTheWarningDoesNotSpawnGuardsOnThePlayer()
        {
            var g = Isolate(GuardRole.Patrol);
            Jam(g);
            Alarm(g);
            Rescue(g);
            g.Move(0, -21 - g.Z);
            g.Move(g.ChaseX, 0);
            g.Move(0, g.ChaseZ - g.Z);
            Wait(g, 60);
            Assert.AreEqual(2, g.Pursuers);
            Assert.GreaterOrEqual(g.Z - g.ChaseZ, 6);
            Wait(g, 12);
            Assert.AreEqual(0, g.EnemyShots);
        }

        [Test]
        public void CentralRoadCanBeClearedWithReturnFireAndBothReinforcementWaves()
        {
            for (int seed = 0; seed < 12; seed++)
            {
                var g = new YardMission(seed);
                Alarm(g);
                int next = 0;
                for (int frame = 0; frame < 800 && g.Active; frame++)
                {
                    double target = g.Phase == YardPhase.Infiltrate ? g.RescueZ : YardMap.ExitZ;
                    g.Move(0, Math.Sign(target - g.Z) * Math.Min(.25, Math.Abs(target - g.Z)));
                    if (g.CanInteract) g.Interact();
                    if (frame >= next)
                    {
                        Patrol best = null;
                        double distance = 22;
                        foreach (var p in g.Guards)
                        {
                            if (!p.Alive || !YardMap.Clear(g.X, g.Eye, g.Z, p.X, 1.7, p.Z)) continue;
                            double d = Math.Sqrt(p.X * p.X + Math.Pow(p.Z - g.Z, 2));
                            if (d >= distance) continue;
                            best = p;
                            distance = d;
                        }
                        if (best != null)
                        {
                            Shoot(g, best);
                            next = frame + 18;
                            if (g.Ammo == 0) g.Reload();
                        }
                    }
                    g.Tick(.05);
                }
                Assert.AreEqual(YardPhase.Safe, g.Phase, "seed " + seed);
                Assert.AreEqual(YardMission.MaxGuards, g.Guards.Length);
            }
        }
    }
}
