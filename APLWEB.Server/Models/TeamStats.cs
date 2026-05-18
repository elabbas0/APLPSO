namespace APLWEB.Server.Models
{
    public class TeamStats : BaseEntity
    {
        public int MatchId { get; set; }
        public Match Match { get; set; } = null!;

        public int TeamId { get; set; }
        public Team Team { get; set; } = null!;

        public bool IsHomeTeam { get; set; }

        public int Passes { get; set; }
        public int KeyPasses { get; set; }
        public int Assists { get; set; }
        public int Shots { get; set; }
        public int ShotsOnTarget { get; set; }
        public int Goals { get; set; }
        public int Tackles { get; set; }
        public int KeyTackles { get; set; }
        public int Interceptions { get; set; }
        public int KeyInterceptions { get; set; }
        public int Possession { get; set; }
        public int PossessionsLost { get; set; }
        public int Fouls { get; set; }
        public int Offsides { get; set; }
        public int Handballs { get; set; }
        public int SetPieceTimeouts { get; set; }
        public int FreeKicks { get; set; }
        public int Penalties { get; set; }
        public int GoalKicks { get; set; }
        public int CornerKicks { get; set; }
        public int ThrowIns { get; set; }
        public int YellowCards { get; set; }
        public int RedCards { get; set; }
    }
}
