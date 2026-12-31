using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class YardWeaponTests
    {
        static void Wait(YardMission g, int steps)
        {
            for (int i = 0; i < steps; i++) g.Tick(.02);
        }

        static int Fire(YardMission g) => g.Fire(g.X, g.Eye, g.Z, 0, 1, 0);

        [Test]
        public void SwapHasAMidpointAndPausesWithTheSimulation()
        {
            var g = new YardMission(1);
            Assert.False(g.SwitchWeapon(-1) || g.SwitchWeapon(0) || g.SwitchWeapon(2));
            Assert.True(g.SwitchWeapon(1));
            Wait(g, 13);
            Assert.AreEqual(0, g.Weapon);
            double saved = g.Switching;
            g.Tick(0);
            Assert.AreEqual(saved, g.Switching);
            Assert.False(g.SwitchWeapon(1));
            Wait(g, 1);
            Assert.AreEqual(1, g.Weapon);
            Assert.False(g.SwitchWeapon(0));
            Assert.AreEqual(-1, Fire(g));
            g.Reload();
            Assert.AreEqual(0, g.Reloading);
            Wait(g, 14);
            Assert.AreEqual(1, g.Switches);
            Assert.AreEqual(0, g.Switching);
            Assert.AreEqual(20, g.Ammo);
            Assert.AreEqual(0, Fire(g));
            Assert.AreEqual(19, g.Ammo);
        }

        [Test]
        public void CancelReloadPreservesPartialMagazinesAndSeparateTimers()
        {
            var g = new YardMission(2);
            Fire(g); g.Reload(); Wait(g, 36);
            Assert.True(g.SwitchWeapon(1));
            Assert.AreEqual(0, g.Reloading);
            Wait(g, 28);
            Fire(g);
            Wait(g, 6);
            Assert.AreEqual(-1, Fire(g));
            Wait(g, 1);
            Assert.AreEqual(0, Fire(g));
            Assert.AreEqual(18, g.Ammo);
            Assert.AreEqual(9, g.OtherAmmo);
            g.SwitchWeapon(0);
            Wait(g, 28);
            Assert.AreEqual(9, g.Ammo);
            g.Reload(); Wait(g, 67);
            Assert.AreEqual(9, g.Ammo);
            Wait(g, 1);
            Assert.AreEqual(10, g.Ammo);
            Assert.AreEqual(18, g.OtherAmmo);
            Assert.AreEqual(3, g.Shots);
        }

        [Test]
        public void EmptyWeaponReloadsOnReturnButCannotShootDuringSwap()
        {
            var g = new YardMission(3);
            g.SwitchWeapon(1); Wait(g, 28);
            for (int i = 0; i < 20; i++) { Assert.AreEqual(0, Fire(g)); Wait(g, 7); }
            Assert.AreEqual(0, g.Ammo);
            g.Reload();
            g.SwitchWeapon(0); Wait(g, 28);
            Assert.AreEqual(10, g.Ammo);
            g.SwitchWeapon(1); Wait(g, 28);
            Assert.AreEqual(0, g.Ammo);
            Assert.AreEqual(1.1, g.Reloading, .001);
            Wait(g, 54);
            Assert.AreEqual(-1, Fire(g));
            Wait(g, 1);
            Assert.AreEqual(20, g.Ammo);
        }

        [Test]
        public void SuppressorReducesTheAlertRadiusButNearbyGuardsStillHearIt()
        {
            bool Hears(int slot, double distance)
            {
                var g = new YardMission(31);
                if (slot == 1) { g.SwitchWeapon(1); Wait(g, 28); }
                var p = g.Guards[0] = new Patrol(0, g.Z - distance, -1, 1, 1, new Random(1));
                Fire(g);
                g.Tick(.02);
                return p.Tracking;
            }
            Assert.True(Hears(0, 14));
            Assert.False(Hears(1, 14));
            Assert.True(Hears(1, 7));
        }

        [Test]
        public void CompactUsesItsOwnZeroAndCanClearATighterCorner()
        {
            var g = new YardMission(9);
            g.Move(-6,-7.7);
            Assert.True(g.Obstructed(0,-.43,-1));
            g.SwitchWeapon(1); Wait(g, 28);
            Assert.False(g.Obstructed(0,-.43,-1));
            Assert.AreEqual(0,g.Fire(g.X,g.Eye,g.Z,0,0,1));
            var shot = g.LastShot;
            Assert.AreEqual(g.Equipped.Speed,shot.Vz,.001);
            Assert.AreEqual(g.Eye,shot.Height(g.Equipped.Zero/shot.Vz),.001);
            Assert.Less(shot.Height(27/shot.Vz),g.Eye);
        }
    }
}
