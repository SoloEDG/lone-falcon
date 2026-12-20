using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class ChallengeTests
    {
        [Test] public void IgnoreInvalidSlotAndStalePress()
        {
            var c=new Challenge(3);
            Assert.False(c.Submit(9,1,true));
            Assert.False(c.Submit(0,1,false));
            Assert.True(c.Submit(c.Layout.IndexOf('O'),1,true));
            Assert.False(c.Submit(0,1,true));
            Assert.AreEqual(0,c.Mistakes);
        }
        [Test] public void ThirdMistakeEndsAttempt()
        {
            var c=new Challenge(5);
            var first=c.Layout;
            c.Submit(first.IndexOf('~'),1,true);
            c.Submit(first.IndexOf('O'),1,true);
            c.Submit(c.Layout.IndexOf('O'),2,true);
            c.Submit(c.Layout.IndexOf('O'),2,true);
            Assert.True(c.Failed);
            Assert.False(c.Submit(c.Layout.IndexOf('A'),2,true));
            c.Retry();
            Assert.AreEqual(first,c.Layout);
            Assert.True(c.EverWrong);
            Assert.AreEqual(0,c.Mistakes);
        }
    }
}
