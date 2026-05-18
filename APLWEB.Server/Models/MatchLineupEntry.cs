namespace APLWEB.Server.Models
{
    public class MatchLineupEntry : BaseEntity
    {
        public int MatchId { get; set; }
        public Match Match { get; set; } = null!;

        public int TeamId { get; set; }
        public Team Team { get; set; } = null!;

        public int UserId { get; set; }
        public User User { get; set; } = null!;

        public string Position { get; set; } = string.Empty;
    }
}
