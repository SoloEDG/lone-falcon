using System;

using Falcon.Domain;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using Microsoft.JSInterop;

await WebAssemblyHostBuilder.CreateDefault(args).Build().RunAsync();

public static class Game
{
    static TrialMotion motion = new TrialMotion();

    static readonly MissionSession session = new MissionSession(Environment.TickCount);
    static Challenge challenge => session.Puzzle;

    [JSInvokable]
    public static string Command(string action)
    {
        session.Apply(action);
        return $"{session.State},{(session.Recording ? 1 : 0)},{(session.Third ? 1 : 0)}";
    }

    [JSInvokable]
    public static string Select(int slot, int stage)
    {
        if (slot == -2) { motion.AtWindow(); session.Apply("retry"); }
        else session.Select(slot,stage,Math.Abs(motion.X)<=2.5 && motion.Z<=-13);
        return $"{challenge.Stage},{challenge.Mistakes},{challenge.Layout},{challenge.Target}";
    }

    [JSInvokable]
    public static string Score(int elapsedMs)
    {
        var award = ScoreRules.Evaluate(session.State == Phase.Completed, session.Third,
            session.Recording, challenge.EverWrong, elapsedMs);
        return $"{award.Points},{award.Rank},{award.Bounty},{(challenge.EverWrong ? 1 : 0)}";
    }

    [JSInvokable]
    public static string Layout()
    {
        var rows = new System.Collections.Generic.List<string>();
        var b = TrialMotion.Blocks;
        for (int i = 0; i < b.GetLength(0); i++)
            rows.Add(FormattableString.Invariant($"[{b[i,0]},{b[i,1]},{b[i,2]},{b[i,3]}]"));
        return "[" + string.Join(",",rows) + "]";
    }

    [JSInvokable]
    public static string Step(double x, double z, double hold)
    {
        if (hold >= 0) motion.ChangePose(hold);
        if (hold == -2) motion.Vault();
        motion.Move(x,z);
        return FormattableString.Invariant($"[{motion.X:F4},{motion.Z:F4},{motion.Pose},{(motion.NearWall ? 1 : 0)}]");
    }
}
