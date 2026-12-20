namespace Falcon.Domain
{
    public enum Phase { Explore, Challenge, Retry, Return, Confirm, Completed, Abandoned }

    public sealed class MissionSession
    {
        public Challenge Puzzle { get; }
        public Phase State { get; private set; }
        public bool Third { get; private set; }
        public bool Recording { get; private set; }

        public MissionSession(int seed) => Puzzle = new Challenge(seed);

        public bool Select(int slot,int stage,bool inZone)
        {
            if(State != Phase.Challenge || !Puzzle.Submit(slot,stage,inZone)) return false;
            if(Puzzle.Complete) State = Phase.Return;
            if(Puzzle.Failed) State = Phase.Retry;
            return true;
        }

        public bool Apply(string command)
        {
            switch(command)
            {
                case "meet" when State == Phase.Explore: State = Phase.Challenge; break;
                case "record" when !Recording && (State == Phase.Explore || State == Phase.Return):
                    Recording = true; break;
                case "third" when State == Phase.Return && !Third: Third = true; break;
                case "retry" when State == Phase.Retry: Puzzle.Retry(); State = Phase.Challenge; break;
                case "depart" when State == Phase.Return: State = Phase.Confirm; break;
                case "cancel" when State == Phase.Confirm: State = Phase.Return; break;
                case "confirm" when State == Phase.Confirm: State = Phase.Completed; break;
                case "quit" when State != Phase.Completed && State != Phase.Abandoned:
                    State = Phase.Abandoned; break;
                default: return false;
            }
            return true;
        }
    }
}
