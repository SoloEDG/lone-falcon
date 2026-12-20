using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class MissionSessionTests
    {
        [Test] public void RetryKeepsHistory()
        {
            var game = new MissionSession(8);
            Assert.False(game.Apply("depart"));
            Assert.True(game.Apply("record"));
            game.Apply("meet");
            var before = game.Puzzle.Layout;
            for(int i=0;i<3;i++) game.Select(before.IndexOf('~'),1,true);
            Assert.False(game.Apply("third"));
            Assert.True(game.Apply("retry"));
            Assert.AreEqual(before,game.Puzzle.Layout);
            Assert.True(game.Recording && game.Puzzle.EverWrong);
        }

        [Test] public void EightRoutes()
        {
            foreach(var route in new[]{-5,5})
            foreach(var third in new[]{true,false})
            foreach(var record in new[]{true,false})
            {
                var m = new TrialMotion();
                m.Move(route,0);
                if(route==5) m.ChangePose(450);
                m.Move(0,-11);
                if(route<0) Assert.True(m.Vault());
                else m.ChangePose(1);
                m.Move(-route,0);
                m.Move(0,-20);
                Assert.Less(m.Z,-13);
                var game=new MissionSession(42);
                if(record && route==5)game.Apply("record");
                Assert.True(game.Apply("meet"));
                Assert.False(game.Apply("record"));
                for(int i=1;i<=2;i++)
                    game.Select(game.Puzzle.Layout.IndexOf(game.Puzzle.Target),i,true);
                Assert.True(game.Apply("depart"));
                Assert.True(game.Apply("cancel"));
                if(third)Assert.True(game.Apply("third"));
                if(record && route<0) Assert.True(game.Apply("record"));
                Assert.True(game.Apply("depart"));
                Assert.True(game.Apply("confirm"));
                Assert.False(game.Apply("confirm"));
                Assert.AreEqual(third,game.Third);
                Assert.AreEqual(record,game.Recording);
            }
        }
    }
}
