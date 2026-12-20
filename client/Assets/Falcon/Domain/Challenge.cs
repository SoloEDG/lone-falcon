using System;

namespace Falcon.Domain
{
    public sealed class Challenge
    {
        private readonly string[] layouts;
        public int Stage { get; private set; } = 1;
        public int Mistakes { get; private set; }
        public bool EverWrong { get; private set; }
        public bool Failed => Mistakes >= 3;
        public bool Complete => Stage == 3;
        public string Layout => Complete ? "" : layouts[Stage - 1];
        public char Target => Stage == 1 ? 'O' : 'A';

        public Challenge(int seed)
        {
            var random = new Random(seed);
            var second = new[] {"AO~","A~O","O~A","OA~","~OA","~AO"};
            layouts = new[] { random.Next(2)==0 ? "O~" : "~O", second[random.Next(second.Length)] };
        }

        public bool Submit(int slot, int pressedStage, bool eligible)
        {
            if (!eligible || Failed || Complete || Stage != pressedStage || slot < 0 || slot >= Layout.Length)
                return false;
            if (Layout[slot] == Target) Stage++;
            else { Mistakes++; EverWrong = true; }
            return true;
        }

        public void Retry()
        {
            if (!Failed) return;
            Stage = 1;
            Mistakes = 0;
        }
    }
}
