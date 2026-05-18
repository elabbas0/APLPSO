namespace APLWEB.Server.Models
{
    public enum MatchStatus
    {
        Upcoming,
        Live,
        Finished
    }

    public enum MatchResultMode
    {
        Pending,
        UploadedStats,
        HomeWinByLaw,
        AwayWinByLaw,
        AdminDecision
    }

    public class Match : BaseEntity
    {
        public int HomeTeamId { get; set; }
        public Team HomeTeam { get; set; } = null!;

        public int AwayTeamId { get; set; }
        public Team AwayTeam { get; set; } = null!;

        public DateTime MatchDate { get; set; }
        public MatchStatus Status { get; set; } = MatchStatus.Upcoming;
        public int Matchday { get; set; }
        public int Leg { get; set; } = 1;
        public bool IsPostponed { get; set; }
        public DateTime? OriginalMatchDate { get; set; }
        public int? HomeScore { get; set; }
        public int? AwayScore { get; set; }
        public MatchResultMode ResultMode { get; set; } = MatchResultMode.Pending;
        public string ResultReason { get; set; } = string.Empty;
        public string ResultSource { get; set; } = string.Empty;

        public List<PlayerStats> PlayerStats { get; set; } = new();
        public List<TeamStats> TeamStats { get; set; } = new();
        public List<MatchLineupEntry> LineupEntries { get; set; } = new();
    }
}
