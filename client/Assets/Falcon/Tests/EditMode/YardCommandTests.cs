using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardCommandTests
    {
        static YardMission ReachedGate(bool chief)
        {
            var g = new YardMission(284);
            Assert.True(g.RelaySupply(true));
            if (chief) g.Guards[g.Commander].Hit(true);
            g.Move(0, g.RescueZ - g.Z);
            Assert.True(g.Interact());
            g.Move(0, 35 - g.Z);
            for (int i = 0; i < 330 && !g.CanInteract; i++) g.Tick(.05);
            Assert.True(g.Interact());
            Assert.AreEqual(YardPhase.Extracting, g.Phase);
            return g;
        }

        [Test]
        public void RestoredConvoyRetainsScoringInputsAndCannotSettleTwice()
        {
            var g = new YardMission(284);
            Assert.False(g.ResumeDrive(false, false, false, false, -1));
            Assert.True(g.ResumeDrive(true, true, true, true, 2));
            Assert.AreEqual(YardPhase.Extracting, g.Phase);
            Assert.AreEqual(0, g.Result(180000).Bounty);
            Assert.AreEqual(2, g.Arrived);
            Assert.True(g.ChiefDown && g.TaskDone && g.Wounded && g.Detected);
            Assert.False(g.ResumeDrive(false, false, false, false, 0));
            Assert.True(g.CompleteDrive(true, 0));
            Assert.AreEqual(70, g.Result(180000).Points);
            Assert.AreEqual(1600, g.Result(180000).Bounty);
            Assert.False(g.CompleteDrive(true, 0));
            Assert.False(ReachedGate(false).ResumeDrive(false, false, false, false, 0));
        }

        [Test]
        public void RewardWaitsForBothPassengersToReachTheBase()
        {
            Assert.False(new YardMission().CompleteDrive(true, 0));
            var g = ReachedGate(false);
            g.Tick(.1);
            Assert.AreEqual(0, g.Result(100000).Bounty);
            Assert.False(g.Interact() || g.CompleteDrive(true, -1));
            Assert.True(g.CompleteDrive(true, 3));
            Assert.AreEqual(95, g.Result(100000).Points);
            Assert.False(g.CompleteDrive(false, 3));
            Assert.AreEqual(YardPhase.Safe, g.Phase);
        }

        [Test]
        public void ConvoyFailureCannotPayEvenAfterYardRescue()
        {
            var g = ReachedGate(true);
            Assert.True(g.CompleteDrive(false, 1));
            Assert.AreEqual(0, g.Result(100000).Bounty);
            Assert.False(g.CompleteDrive(true, 1));
        }

        [Test]
        public void HealingAtTheRelayDoesNotEraseAnEarlierInjury()
        {
            var g = new YardMission(284);
            Assert.True(g.RelaySupply(true, roadWound: true));
            Assert.True(g.Wounded);
            Assert.AreEqual(100, g.Health);
        }

        [Test]
        public void CommandRewardIsOnlyForTheDefeatedChief()
        {
            var g = ReachedGate(true);
            Assert.True(g.CompleteDrive(true, 1));
            Assert.AreEqual(2225 + YardMission.CommandBonus, g.Result(100000).Bounty);
        }

        [Test]
        public void WoundedCommanderOrdersCoverAndCanReachTheArmouredTruck()
        {
            var g = new YardMission(284);
            g.RelaySupply(false);
            var p = g.Guards[g.Commander];
            p.Hit(false);
            g.Tick(.05);
            Assert.AreEqual(g.Commander, g.LastCaller);
            Assert.IsTrue(g.Guards[1].Supporting && g.Guards[4].Supporting);
            p.Hit(false);
            for (int k = 0; k < 160 && !g.ChiefEscaped; k++)
            {
                g.Tick(.05);
                Assert.True(g.Terrain.Free(p.X, p.Z, .47));
            }
            Assert.True(g.ChiefEscaped);
            Assert.False(g.ChiefDown);
            Assert.AreEqual(0, g.Kills);
        }
    }
}
