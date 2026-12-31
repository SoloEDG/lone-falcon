using System;
using System.Text;
using Falcon.Domain;
using Microsoft.JSInterop;

public static class YardBridge
{
    static YardMission mission;
    static YardMission Mission => mission ??= new YardMission();

    [JSInvokable]
    public static string YardBrief(int assignment)
    {
        mission ??= new YardMission(assignment: assignment);
        return YardLayout();
    }

    [JSInvokable]
    public static string YardLayout()
    {
        var b = YardMap.Solids;
        var rows = new System.Collections.Generic.List<string>();
        for (int i = 0; i < b.GetLength(0); i++)
            rows.Add(FormattableString.Invariant($"[{b[i, 0]},{b[i, 1]},{b[i, 2]},{b[i, 3]},{b[i, 4]},{b[i, 5]}]"));
        int chief = Mission.Commander;
        return FormattableString.Invariant($"{{\"chief\":{chief},\"chiefBonus\":{YardMission.CommandBonus},\"width\":{YardMap.Width},\"length\":{YardMap.Length},\"rescue\":{Mission.RescueZ},\"task\":{(int)Mission.Task},\"site\":{{\"x\":{Mission.TaskX},\"z\":{Mission.TaskZ}}},\"bonus\":{YardMission.TaskBonus},\"maxGuards\":{YardMission.MaxGuards},\"exit\":{YardMap.ExitZ},\"capacity\":{YardMission.Capacity},\"compact\":{YardMission.Compact.Capacity},\"switchTime\":{YardMission.SwitchTime},\"chaseWarning\":{YardMission.ChaseWarning},\"blastRadius\":{YardMission.BlastRadius},\"smokeDuration\":{YardMission.SmokeDuration},\"patrols\":{Mission.InitialGuards},\"gravity\":{YardFlight.Gravity},\"speed\":{YardFlight.Speed},\"blocks\":[{string.Join(",", rows)}]}}");
    }

    [JSInvokable]
    public static string YardMove(double x, double z, double hold)
    {
        if (hold >= 0) Mission.PoseChange(hold);
        Mission.Move(x, z);
        return FormattableString.Invariant($"[{Mission.X:F4},{Mission.Z:F4},{Mission.Pose},0]");
    }

    [JSInvokable]
    public static string YardShot(double x, double y, double z, double dx, double dy, double dz,
        double aimDistance, double mx, double my, double mz)
    {
        int result = Mission.Fire(x, y, z, dx, dy, dz, aimDistance, mx, my, mz);
        if (result < 0) return $"{{\"result\":{result}}}";
        var p = Mission.LastShot;
        return FormattableString.Invariant($"{{\"result\":{result},\"speed\":{Mission.Equipped.Speed},\"origin\":[{p.X},{p.Y},{p.Z}],\"velocity\":[{p.Vx},{p.Vy},{p.Vz}],\"duration\":{p.Duration},\"surface\":{p.Surface},\"prop\":{p.Prop},\"blast\":{Indices(Mission.BlastDeaths)},\"blastHits\":{Indices(Mission.BlastHits)},\"damage\":{Mission.BlastDamage:F2}}}");
    }

    static string Indices(int mask)
    {
        if (mask == 0) return "[]";
        var s = new StringBuilder("[");
        for (int i = 0; i < YardMission.MaxGuards; i++)
            if ((mask & (1 << i)) != 0) s.Append(i).Append(',');
        s.Length--;
        return s.Append(']').ToString();
    }

    [JSInvokable]
    public static bool YardRelaySupply(bool armour, bool roadWound) => Mission.RelaySupply(armour, roadWound);

    [JSInvokable]
    public static bool YardResumeDrive(bool detected, bool wounded, bool collected, bool chiefDown, int shots) =>
        Mission.ResumeDrive(detected, wounded, collected, chiefDown, shots);

    [JSInvokable]
    public static bool YardCompleteDrive(bool safe, int shots) => Mission.CompleteDrive(safe, shots);

    [JSInvokable]
    public static bool YardCollect() => Mission.Collect();

    [JSInvokable]
    public static bool YardInteract() => Mission.Interact();

    [JSInvokable]
    public static bool YardLure(double x, double z) => Mission.Lure(x, z);

    [JSInvokable]
    public static bool YardSmoke(double x, double z) => Mission.Smoke(x, z);

    [JSInvokable]
    public static bool YardSwitch(int slot) => Mission.SwitchWeapon(slot);

    [JSInvokable]
    public static void YardReload() => Mission.Reload();

    [JSInvokable]
    public static string YardResult(int time)
    {
        var a = Mission.Result(time);
        return $"{a.Points},{a.Rank},{a.Bounty}";
    }

    // The bridge is synchronous. Reuse the buffer across frames and write
    // numbers directly into it, avoiding temporary strings for every actor.
    static readonly StringBuilder snapshot = new StringBuilder(3200);

    // Fixed numeric fields keep the JS bridge trim-safe in the published WASM build.
    [JSInvokable]
    public static string YardView(double seconds) => Snapshot(seconds, false);

    [JSInvokable]
    public static string YardFrame(double seconds) => Snapshot(seconds, true);

    static int Milli(double value) => (int)Math.Round(value * 1000);
    static string Snapshot(double seconds, bool compact)
    {
        var g = Mission;
        g.Tick(seconds);
        var s = snapshot.Clear();
        s.Append(System.Globalization.CultureInfo.InvariantCulture, $"{{\"phase\":\"{g.Phase}\",\"chiefEscaped\":{Flag(g.ChiefEscaped)},\"chiefRunning\":{Flag(g.ChiefRunning)},\"chiefDown\":{Flag(g.ChiefDown)},\"chaseTime\":{g.ChaseTime:F4},\"chaseX\":{g.ChaseX},\"chaseZ\":{g.ChaseZ},\"pursuers\":{g.Pursuers},\"dropTime\":{g.DropTime:F4},\"dropX\":{g.DropX},\"dropZ\":{g.DropZ},\"leftZ\":{g.LandingZ(-1)},\"rightZ\":{g.LandingZ(1)},\"collected\":{Flag(g.TaskDone)},\"atTask\":{Flag(g.AtTask)},\"plates\":{g.Plates},\"jammed\":{Flag(g.Jammed)},\"lures\":{g.Lures},\"hp\":{g.Health:F1},\"switches\":{g.Switches},\"weapon\":{g.Weapon},\"swap\":{g.Switching:F4},\"otherAmmo\":{g.OtherAmmo},\"ready\":{Flag(g.CanFire)},\"ammo\":{g.Ammo},\"reload\":{g.Reloading:F2},\"hidden\":{Flag(g.Hidden)},\"interact\":{Flag(g.CanInteract)},\"exit\":{Flag(g.InExit)},\"arrived\":{g.Arrived},\"kills\":{g.Kills},\"heads\":{g.Headshots},\"shots\":{g.Shots},\"target\":{g.LastTarget},\"attacker\":{g.LastAttacker},\"enemyShots\":{g.EnemyShots},\"calls\":{g.Calls},\"caller\":{g.LastCaller},\"lure\":{Flag(g.LureAvailable)},\"detected\":{Flag(g.Detected)},\"wounded\":{Flag(g.Wounded)},\"pose\":{g.Pose},\"stance\":{g.Stance:F4},\"eye\":{g.Eye:F4},\"smoke\":{Flag(g.SmokeAvailable)},\"smokeTime\":{g.SmokeTime:F4},\"smokeX\":{g.SmokeX:F3},\"smokeZ\":{g.SmokeZ:F3},\"smokeRadius\":{g.SmokeRadius:F3},\"blastKills\":{g.BlastKills},\"props\":[");
        for (int i = 0; i < g.Terrain.Count; i++)
        {
            if (i != 0) s.Append(',');
            s.Append(g.Terrain.Health(i));
        }
        s.Append("],\"guards\":[");
        foreach (var p in g.Guards)
        {
            bool visible = p.Alive && g.Terrain.Visible(g.X, g.Eye, g.Z, p.X, 1.68, p.Z);
            if (compact)
            {
                // See combat-frame.js. Keep the diagnostic snapshot readable
                // while avoiding per-actor float formatting on the frame loop.
                int bits = Flag(p.Walking) | Flag(p.Alive) << 1 | Flag(visible) << 2 |
                    Flag(p.Tracking) << 3 | Flag(p.SeesPlayer) << 4 | Flag(p.Supporting) << 5 |
                    Flag(p.Flanking) << 6 | Flag(p.TakingCover) << 7 | Flag(p.Pursuing) << 8;
                s.Append(Milli(p.X)).Append(',').Append(Milli(p.Z)).Append(',')
                    .Append(Milli(p.Yaw)).Append(',').Append(Milli(p.Alert)).Append(',')
                    .Append(Milli(p.AimProgress)).Append(',').Append((int)p.Role).Append(',')
                    .Append(bits).Append(',');
            }
            else
                s.Append(System.Globalization.CultureInfo.InvariantCulture, $"{{\"x\":{Milli(p.X)/1000.0},\"z\":{Milli(p.Z)/1000.0},\"yaw\":{Milli(p.Yaw)/1000.0},\"walk\":{Flag(p.Walking)},\"alive\":{Flag(p.Alive)},\"alert\":{Milli(p.Alert)/1000.0},\"seen\":{Flag(visible)},\"search\":{Flag(p.Tracking)},\"sees\":{Flag(p.SeesPlayer)},\"role\":{(int)p.Role},\"aim\":{Milli(p.AimProgress) / 1000.0},\"pursuit\":{Flag(p.Pursuing)},\"support\":{Flag(p.Supporting)},\"flank\":{Flag(p.Flanking)},\"cover\":{Flag(p.TakingCover)}}},");
        }
        s.Length--;
        s.Append("],\"crew\":[");
        foreach (var p in g.Civilians)
        {
            bool visible = g.Terrain.Visible(g.X, g.Eye, g.Z, p.X, g.Phase == YardPhase.Infiltrate ? 1.24 : 1.6, p.Z);
            s.Append(System.Globalization.CultureInfo.InvariantCulture, $"{{\"x\":{p.X:F3},\"z\":{p.Z:F3},\"yaw\":{p.Yaw:F3},\"walk\":{Flag(p.Walking)},\"speed\":{p.Speed:F2},\"response\":{p.Response:F2},\"seen\":{Flag(visible)},\"ready\":{Flag(p.Ready)}}},");
        }
        s.Length--;
        return s.Append("]}").ToString();
    }
    static int Flag(bool b) => b ? 1 : 0;
}
