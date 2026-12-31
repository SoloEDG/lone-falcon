using System;

namespace Falcon.Domain
{
    // Simulation values in game metres and seconds. The presentation reads the
    // same magazine limits and transition duration as the authoritative rules.
    public readonly struct YardWeapon
    {
        public readonly int Capacity;
        public readonly double ReloadTime, Interval, Speed, Zero, Reach, ClearSound, BlockedSound;
        public YardWeapon(int capacity, double reload, double interval, double speed, double zero,
            double reach, double clearSound, double blockedSound)
        {
            Capacity = capacity; ReloadTime = reload; Interval = interval;
            Speed = speed; Zero = zero; Reach = reach;
            ClearSound = clearSound; BlockedSound = blockedSound;
        }
    }

    public sealed partial class YardMission
    {
        public static readonly YardWeapon Rifle =
            new YardWeapon(Capacity, 1.35, .29, YardFlight.Speed, YardFlight.Zero, .92, 23, 13);
        public static readonly YardWeapon Compact =
            new YardWeapon(20, 1.10, .135, 156, 15, .78, 9, 4);
        public const double SwitchTime = .56;
        public int Weapon { get; private set; }
        public int Switches { get; private set; }
        public int RequestedWeapon { get; private set; }
        public double Switching { get; private set; }
        public YardWeapon Equipped => Weapon == 0 ? Rifle : Compact;
        readonly int[] rounds = { Rifle.Capacity, Compact.Capacity };
        public int Ammo => rounds[Weapon];
        public int OtherAmmo => rounds[1 - Weapon];
        public bool CanFire => Active && Switching <= 0 && cooldown <= 0 && Reloading <= 0 && Ammo > 0;

        public bool SwitchWeapon(int slot)
        {
            if (!Active || Switching > 0 || slot == Weapon || (slot != 0 && slot != 1)) return false;
            RequestedWeapon = slot;
            // Cancelling a reload never awards a free magazine.
            Reloading = 0;
            Switching = SwitchTime;
            return true;
        }

        public void Reload()
        {
            if (Active && Switching <= 0 && Ammo < Equipped.Capacity && Reloading <= 0)
                Reloading = Equipped.ReloadTime;
        }

        void AdvanceWeapon(double dt)
        {
            cooldown = Math.Max(0, cooldown - dt);
            if (Switching > 0)
            {
                Switching = Math.Max(0, Switching - dt);
                if (Switching <= SwitchTime / 2 + 1e-8) Weapon = RequestedWeapon;
                if (Switching < 1e-8)
                {
                    Switching = 0;
                    Switches++;
                    if (Ammo == 0) Reload();
                }
                return;
            }
            if (Reloading <= 0) return;
            Reloading -= dt;
            if (Reloading < 1e-8)
            {
                Reloading = 0;
                rounds[Weapon] = Equipped.Capacity;
            }
        }
    }
}
