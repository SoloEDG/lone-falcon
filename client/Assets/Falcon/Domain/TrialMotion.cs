using System;

namespace Falcon.Domain
{
    // Coordinates in metres. Negative Z points to the station.
    public sealed class TrialMotion
    {
        public double X { get; private set; }
        public double Z { get; private set; } = 16;
        public int Pose { get; private set; }
        private bool UnderRoof => Math.Abs(X - 5) < 2.2 && Math.Abs(Z - 7) < 1.9;
        public bool NearWall => Math.Abs(X + 5) < 1.95 && Math.Abs(Z - 7) < 1.6;
        public void ChangePose(double heldMs)
        {
            if (UnderRoof) return;
            Pose = heldMs >= 450 ? 2 : Pose == 0 ? 1 : 0;
        }

        public bool Vault()
        {
            if (!NearWall) return false;
            Z = Z > 7 ? 5.65 : 8.35;
            Pose = 0;
            return true;
        }

        public void AtWindow() { X = 0; Z = -15; Pose = 0; }

        // [x, z, width, depth] for solid scenery, also used by the preview renderer.
        public static readonly double[,] Blocks = {
            {0,7,5,1.8}, {-9.5,7,4,2}, {9.5,7,4,2},
            {-10,1,5,6}, {-4.5,-1,3,4}, {4.5,-1,3,4},
            {12.5,0,1,8}, {10,4,5,0.6}, {10,-4,5,0.6},
            {-4.5,-13,0.6,8}, {4.5,-13,0.6,8}, {0,-17,9,0.6},
            {-11,-14,3.5,6}, {10,-13,6,5}
        };

        private bool Blocked()
        {
            if (Math.Abs(X)>14 || Z>18 || Z < -16 || (UnderRoof && Pose != 2)) return true;
            if (Math.Abs(X + 5)<2.8 && Math.Abs(Z - 7)<0.62) return true;
            for (int i = 0; i < Blocks.GetLength(0); i++)
                if (Math.Abs(X-Blocks[i,0]) < Blocks[i,2]*0.5+0.35 &&
                    Math.Abs(Z-Blocks[i,1]) < Blocks[i,3]*0.5+0.35) return true;
            return false;
        }

        public void Move(double dx, double dz)
        {
            int steps = Math.Max(1,(int)Math.Ceiling(Math.Max(Math.Abs(dx),Math.Abs(dz))*10));
            for (int i = 0; i < steps; i++)
            {
                double x = X, z = Z;
                X += dx / steps;
                if (Blocked()) X = x;
                Z += dz / steps;
                if (Blocked()) Z = z;
            }
        }
    }
}
