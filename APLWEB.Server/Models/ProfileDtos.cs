namespace APLWEB.Server.Models
{
    public class PlayerProfileStatsDTO
    {
        public int MatchesPlayed { get; set; }
        public double? AverageRating { get; set; }
        public double AverageScore { get; set; }
        public double ShootingStrength { get; set; }
        public double PassingStrength { get; set; }
        public double DefenceStrength { get; set; }
        public double GoalkeepingStrength { get; set; }
        public string PrimaryPosition { get; set; } = string.Empty;
        public List<double> RecentForm { get; set; } = new();
        public int Goals { get; set; }
        public int Assists { get; set; }
        public int Passes { get; set; }
        public int KeyPasses { get; set; }
        public int Shots { get; set; }
        public int ShotsOnTarget { get; set; }
        public int Tackles { get; set; }
        public int KeyTackles { get; set; }
        public int Interceptions { get; set; }
        public int KeyInterceptions { get; set; }
        public int PossessionsLost { get; set; }
        public int GoalkeeperSaves { get; set; }
        public int GoalkeeperCatches { get; set; }
        public int Score { get; set; }
    }

    public class ProfileTeamSummaryDTO
    {
        public int Id { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string Division { get; set; } = string.Empty;
        public TeamOwnerDTO Captain { get; set; } = new();
        public TeamOwnerDTO? CoOwner { get; set; }
        public int MembersCount { get; set; }
    }

    public class CurrentUserProfileDTO
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
        public string ProfileBio { get; set; } = string.Empty;
        public bool IsAdmin { get; set; }
        public bool DiscordLinked { get; set; }
        public string DiscordUsername { get; set; } = string.Empty;
        public string DiscordAvatarURL { get; set; } = string.Empty;
        public bool SteamLinked { get; set; }
        public int? SteamHours { get; set; }
        public ProfileTeamSummaryDTO? Team { get; set; }
        public PlayerProfileStatsDTO Stats { get; set; } = new();
        public List<ProfileMatchHistoryDTO> MatchHistory { get; set; } = new();
        public List<TransferResponseDTO> TransferHistory { get; set; } = new();
    }

    public class ProfileMatchHistoryDTO
    {
        public int MatchId { get; set; }
        public DateTime MatchDate { get; set; }
        public string HomeTeamName { get; set; } = string.Empty;
        public string AwayTeamName { get; set; } = string.Empty;
        public int? HomeScore { get; set; }
        public int? AwayScore { get; set; }
        public string Position { get; set; } = string.Empty;
        public int Score { get; set; }
        public int? Rating { get; set; }
        public string Result { get; set; } = string.Empty;
    }

    public class UpdatePlayerProfileDTO
    {
        public string? Username { get; set; }
        public string AvatarURL { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
        public string ProfileBio { get; set; } = string.Empty;
    }

    public class LinkSteamProfileDTO
    {
        public string SteamProfile { get; set; } = string.Empty;
    }

    public class BeginSteamAuthDTO
    {
        public string ReturnUrl { get; set; } = string.Empty;
    }

    public class BeginDiscordAuthDTO
    {
        public string ReturnUrl { get; set; } = string.Empty;
    }
}
