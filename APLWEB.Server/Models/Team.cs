namespace APLWEB.Server.Models
{
    public enum Division
    {
        Premier,
        First,
        Second,
        Amateur
    }

    public class Team : BaseEntity
    {
        public string TeamName { get; set; } = string.Empty;
        public string TeamAbbreviation { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string DiscordRoleId { get; set; } = string.Empty;
        public Division Division { get; set; } = Division.Amateur;

        public int OwnerId { get; set; }
        public User Owner { get; set; } = null!;

        public int? CoOwnerId { get; set; }
        public User? CoOwner { get; set; }

        public List<TeamStats> MatchStats { get; set; } = new();
    }
}
