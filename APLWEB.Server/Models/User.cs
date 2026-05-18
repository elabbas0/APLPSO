namespace APLWEB.Server.Models
{
    public class User : BaseEntity
    {
        public required string Username { get; set; }
        public required string UserID { get; set; }
        public required string PSOID { get; set; }
        public string AvatarURL { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
        public string ProfileBio { get; set; } = string.Empty;
        public string PasswordHash { get; set; } = string.Empty;
        public string PasswordSalt { get; set; } = string.Empty;
        public string SteamId { get; set; } = string.Empty;
        public int? SteamHours { get; set; }
        public string DiscordId { get; set; } = string.Empty;
        public string DiscordUsername { get; set; } = string.Empty;
        public string DiscordAvatarUrl { get; set; } = string.Empty;

        public int? TeamId { get; set; }
        public Team? Team { get; set; }

        public List<PlayerStats> PlayerStats { get; set; } = new();
        public List<MatchLineupEntry> MatchLineupEntries { get; set; } = new();

        public bool IsAdmin { get; set; } = false;
    }
}
