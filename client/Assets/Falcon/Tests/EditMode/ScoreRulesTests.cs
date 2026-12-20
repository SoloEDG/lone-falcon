using System;
using Falcon.Domain;
using NUnit.Framework;

namespace Falcon.Tests
{
    public class ScoreRulesTests
    {
        [TestCase(false,true,true,false,150000,0,"",0)]
        [TestCase(true,false,false,true,360001,50,"C",1000)]
        [TestCase(true,false,false,true,360000,60,"B",1200)]
        [TestCase(true,false,false,false,240001,70,"A",1200)]
        [TestCase(true,false,false,false,240000,75,"A",1200)]
        [TestCase(true,false,true,false,300000,80,"S",2000)]
        [TestCase(true,true,true,true,325000,85,"S",2500)]
        [TestCase(true,true,true,false,240001,95,"SS",2500)]
        [TestCase(true,true,true,false,240000,100,"SSS",2500)]
        [TestCase(true,true,true,false,360001,85,"S",2300)]
        public void Fixed(bool success,bool a,bool b,bool wrong,long ms,int score,string rank,int bounty)
        {
            var award=ScoreRules.Evaluate(success,a,b,wrong,ms);
            Assert.AreEqual(score,award.Points);
            Assert.AreEqual(rank,award.Rank);
            Assert.AreEqual(bounty,award.Bounty);
        }

        [Test] public void AllCombinations()
        {
            int count=0;
            foreach(var ms in new[]{0,239999,240000,240001,359999,360000,360001})
            for(int mask=0;mask<16;mask++)
            {
                var r=ScoreRules.Evaluate(mask<8,(mask&1)!=0,(mask&2)!=0,(mask&4)!=0,ms);
                int basePoints=new[]{50,65,60,75}[mask%4];
                int p=mask>=8?0:basePoints+(mask<4?10:0)+(ms>360000?0:ms>240000?10:15);
                int b=mask>=8?0:new[]{1000,1500,1300,1800}[mask%4]+(ms<=360000?200:0)+(p>=80?500:0);
                Assert.AreEqual(p,r.Points);
                Assert.AreEqual(b,r.Bounty);
                count++;
            }
            Assert.AreEqual(112,count);
            Assert.Throws<ArgumentOutOfRangeException>(()=>ScoreRules.Evaluate(true,false,false,false,-1));
        }
    }
}
