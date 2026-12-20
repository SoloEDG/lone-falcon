using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class TrialMotionTests
    {
        [Test] public void TapAndHoldRespectCeiling()
        {
            var m = new TrialMotion();
            m.ChangePose(449);
            Assert.AreEqual(1, m.Pose);
            m.ChangePose(450);
            Assert.AreEqual(2, m.Pose);
            m.Move(5, -9);
            Assert.Less(m.Z, 8);
            m.ChangePose(40);
            Assert.AreEqual(2, m.Pose);
            m.Move(0, -4);
            m.ChangePose(40);
            Assert.AreEqual(0, m.Pose);
        }
        [Test] public void WallBlocksUntilVaultAndBoundsHold()
        {
            var m = new TrialMotion();
            m.Move(-5, 0);
            m.Move(0, -14);
            Assert.Greater(m.Z, 7);
            Assert.True(m.Vault());
            Assert.Less(m.Z, 6);
            Assert.True(m.Vault());
            m.Move(0, 20);
            Assert.LessOrEqual(m.Z,18);
        }
    }
}
