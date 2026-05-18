namespace APLWEB.Server.Models
{
    public class PlayerStats : BaseEntity
    {
        public int UserId { get; set; }
        public User User { get; set; } = null!;

        public int MatchId { get; set; }
        public Match Match { get; set; } = null!;

        public bool IsHomeTeam { get; set; }
        public string Position { get; set; } = string.Empty;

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
        public int PossessionsLost { get; set; }

        public int? GKSaves { get; set; }
        public int? GKCatches { get; set; }

        public int Score { get; set; }
        public int? OverallRating { get; set; }
    }
}
