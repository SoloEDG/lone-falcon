using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardPatrolTests
    {
        [TestCase(.033)]
        [TestCase(.1)]
        public void PatrolTurnsBeforeMovingScansAtRestAndChangesPace(double dt)
        {
            var game = new YardMission(544);
            var guard = game.Guards[0] = new Patrol(0, 0, -9, 9, 1, new Random(79), role: GuardRole.Assault);
            int turns = 0, jog = 0, walk = 0, bends = 0;
            double previousX = 0, previousZ = 0;
            for (int i = 0; i < 100 / dt; i++)
            {
                double yaw = guard.Yaw, x = guard.X, z = guard.Z;
                game.Tick(dt);
                double dx = guard.X - x, dz = guard.Z - z;
                double speed = Math.Sqrt(dx * dx + dz * dz) / dt;
                double turn = Math.Abs(Math.Atan2(Math.Sin(guard.Yaw - yaw), Math.Cos(guard.Yaw - yaw)));
                Assert.LessOrEqual(turn, 4.31 * dt);
                Assert.LessOrEqual(speed, 3.1);
                Assert.True(game.Terrain.Clear(x, .52, z, guard.X, .52, guard.Z, .47));
                if (speed < .001 && turn > dt * .3) turns++;
                if (speed > 2.3) jog++;
                if (speed > 1 && speed < 1.8) walk++;
                if (speed > .6 && Math.Abs(dx * previousZ - dz * previousX) > dt * dt * .1) bends++;
                previousX = dx; previousZ = dz;
            }
            Assert.Greater(turns, 10);
            Assert.Greater(walk, 10);
            Assert.Greater(jog, 10);
            Assert.Greater(bends, 0);
            Assert.False(game.Detected);
        }

        [Test]
        public void ADecoyInterruptsARestingScanWithoutResumingTheOldRoute()
        {
            var game = new YardMission(16);
            var guard = game.Guards[0] = new Patrol(0, 23, -2, 2, 1, new Random(5));
            for (int i = 1; i < game.Guards.Length; i++)
                game.Guards[i] = new Patrol(-30, i, -31, -29, 1, new Random(i));
            game.PoseChange(500);
            bool wasWalking = false, stopped = false;
            for (int i = 0; i < 300; i++)
            {
                game.Tick(.05);
                if (wasWalking && !guard.Walking) { stopped = true; break; }
                wasWalking |= guard.Walking;
            }
            Assert.True(stopped);
            Assert.True(game.Lure(0, 26));
            for (int i = 0; i < 11; i++) game.Tick(.05);
            Assert.True(guard.Tracking);
            Assert.AreEqual(Math.Atan2(-guard.X, guard.Z - 26), guard.Yaw, .0001);
            for (int i = 0; i < 110; i++) game.Tick(.05);
            Assert.False(guard.Tracking);
            Assert.False(game.Detected);
        }
    }
}
