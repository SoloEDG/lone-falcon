using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardAssignmentTests
    {
        [TestCase(true, 1)]
        [TestCase(false, 2)]
        public void HighwaySupplyStacksOnceWithTheSideMission(bool armour, int assignment)
        {
            var g = new YardMission(19, assignment);
            Assert.True(g.RelaySupply(armour));
            Assert.False(g.RelaySupply(!armour));
            Assert.False(g.TaskDone);
            Assert.AreEqual(armour ? 1 : 0, g.Plates);
            Assert.AreEqual(armour ? 1 : 2, g.Lures);
            Visit(g);
            Assert.AreEqual(armour ? 3 : 0, g.Plates);
            Assert.AreEqual(armour ? 1 : 3, g.Lures);
        }

        static void Visit(YardMission g)
        {
            g.Move(0, 31 - g.Z);
            g.Move(g.TaskX, 0);
            g.Move(0, g.TaskZ + 1.6 - g.Z);
            Assert.True(g.AtTask);
            Assert.True(g.Collect());
            Assert.False(g.AtTask || g.Collect());
            g.Move(0, 31 - g.Z);
            g.Move(-g.X, 0);
        }

        [Test]
        public void EveryAssignmentHasReachableObjectivesAndPaysOnlyAfterExtraction()
        {
            for (int code = 0; code < 27; code++)
            {
                var g = new YardMission(113, code);
                Assert.True(YardMap.Free(g.TaskX, g.TaskZ, .62));
                Assert.False(g.AtTask || g.Collect());
                Visit(g);
                Assert.AreEqual(0, g.Result(25000).Bounty);
                Assert.AreEqual(code % 3 == 0, g.Jammed);
                Assert.AreEqual(code % 3 == 1 ? 2 : 0, g.Plates);
                Assert.AreEqual(code % 3 == 2 ? 2 : 1, g.Lures);
                foreach (var c in g.Civilians)
                {
                    Assert.AreEqual(g.RescueZ, c.Z);
                    Assert.True(YardMap.Free(c.X, c.Z, .42));
                }
                g.Move(0, g.RescueZ - g.Z);
                Assert.True(g.Interact());
                g.Move(0, 35 - g.Z);
                for (int i = 0; i < 330 && !g.CanInteract; i++) g.Tick(.05);
                Assert.True(g.Interact(), "assignment " + code);
                Assert.AreEqual(2500, g.Result(55000).Bounty);
                Assert.False(g.Collect() || g.Interact());
            }
        }

        [Test]
        public void TwoArmourPlatesBlockExactlyTwoHits()
        {
            var g = new YardMission(19, 1);
            Visit(g);
            g.Move(0, 20 - g.Z);
            g.Fire(g.X, g.Eye, g.Z, 0, 1, 0);
            for (int i = 0; i < 300 && g.EnemyShots < 3; i++)
            {
                g.Tick(.05);
                Assert.AreEqual(Math.Max(0, 2 - g.EnemyShots), g.Plates);
                Assert.AreEqual(g.EnemyShots == 3, g.Wounded);
            }
            Assert.AreEqual(3, g.EnemyShots);
            Assert.AreEqual(86, g.Health);
        }

        [Test]
        public void SupplyRestoresAnAlreadyUsedDecoyAndCannotInterruptAThrow()
        {
            var g = new YardMission(10, 2);
            Assert.True(g.Lure(0, 33));
            Visit(g);
            Assert.False(g.Lure(0, 33));
            for(int i = 0; i < 6; i++) g.Tick(.1);
            Assert.True(g.Lure(0, 33));
            Assert.AreEqual(0, g.Lures);
            for(int i = 0; i < 6; i++) g.Tick(.1);
            Assert.False(g.Lure(0, 33));
        }
    }
}
