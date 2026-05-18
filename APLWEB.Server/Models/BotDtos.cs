namespace APLWEB.Server.Models
{
    public class BotFixtureDTO
    {
        public int Id { get; set; }
        public int Matchday { get; set; }
        public DateTime MatchDate { get; set; }
        public string HomeTeamName { get; set; } = string.Empty;
        public string HomeTeamLogo { get; set; } = string.Empty;
        public string HomeTeamRoleId { get; set; } = string.Empty;
        public string AwayTeamName { get; set; } = string.Empty;
        public string AwayTeamLogo { get; set; } = string.Empty;
        public string AwayTeamRoleId { get; set; } = string.Empty;
        public string HomeCaptainPsoid { get; set; } = string.Empty;
        public string AwayCaptainPsoid { get; set; } = string.Empty;
        public MatchStatus Status { get; set; }
        public int? HomeScore { get; set; }
        public int? AwayScore { get; set; }
        public bool IsPostponed { get; set; }
        public string ResultMode { get; set; } = string.Empty;
        public string ResultReason { get; set; } = string.Empty;
        public List<MatchGoalEventDTO> GoalEvents { get; set; } = new();
    }

    public class BotUserLookupDTO
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string? TeamName { get; set; }
        public string? TeamLogo { get; set; }
        public string? Division { get; set; }
        public bool IsAdmin { get; set; }
        public bool DiscordLinked { get; set; }
        public double? AverageRating { get; set; }
        public int MatchesPlayed { get; set; }
        public int Goals { get; set; }
        public int Assists { get; set; }
        public int Saves { get; set; }
    }

    public class BotTeamLookupDTO
    {
        public int Id { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string DiscordRoleId { get; set; } = string.Empty;
        public string Division { get; set; } = string.Empty;
        public string CaptainName { get; set; } = string.Empty;
        public string CaptainPsoid { get; set; } = string.Empty;
        public int MembersCount { get; set; }
        public int Played { get; set; }
        public int Wins { get; set; }
        public int Draws { get; set; }
        public int Losses { get; set; }
        public int GoalsFor { get; set; }
        public int GoalsAgainst { get; set; }
        public int GoalDifference { get; set; }
        public int Points { get; set; }
    }

    public class BotNextMatchDTO
    {
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string DiscordId { get; set; } = string.Empty;
        public int MatchId { get; set; }
        public DateTime MatchDate { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string OpponentName { get; set; } = string.Empty;
        public bool IsHomeTeam { get; set; }
        public int Matchday { get; set; }
    }

    public class BotDiscordLinkRequestDTO
    {
        public string Psoid { get; set; } = string.Empty;
        public string DiscordUserId { get; set; } = string.Empty;
        public string DiscordUsername { get; set; } = string.Empty;
        public string DiscordAvatarUrl { get; set; } = string.Empty;
    }

    public class BotDiscordLinkResponseDTO
    {
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string Psoid { get; set; } = string.Empty;
        public string DiscordUserId { get; set; } = string.Empty;
        public string DiscordAvatarUrl { get; set; } = string.Empty;
        public string? TeamName { get; set; }
        public string? TeamRoleId { get; set; }
        public List<string> AllTeamRoleIds { get; set; } = new();
    }

    public class BotCardPhotoRequestDTO
    {
        public string DiscordUserId { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
        public string CardImageBase64 { get; set; } = string.Empty;
        public string FileName { get; set; } = string.Empty;
        public string ContentType { get; set; } = string.Empty;
    }

    public class BotCardPhotoResponseDTO
    {
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string Psoid { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
    }

    public class BotTeamRoleDTO
    {
        public int TeamId { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string DiscordRoleId { get; set; } = string.Empty;
    }

    public class BotTeamRoleSetRequestDTO
    {
        public string TeamName { get; set; } = string.Empty;
        public string RoleId { get; set; } = string.Empty;
    }

    public class BotRoleSyncDTO
    {
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string DiscordUserId { get; set; } = string.Empty;
        public int? TeamId { get; set; }
        public string? TeamName { get; set; }
        public string? TeamRoleId { get; set; }
        public List<string> AllTeamRoleIds { get; set; } = new();
    }

    public class BotMatchLineupRequestDTO
    {
        public string DiscordUserId { get; set; } = string.Empty;
        public List<BotMatchLineupAssignmentDTO> Starters { get; set; } = new();
        public List<BotMatchLineupAssignmentDTO> Subs { get; set; } = new();
    }

    public class BotAdminMatchLineupRequestDTO
    {
        public string DiscordUserId { get; set; } = string.Empty;
        public string TeamQuery { get; set; } = string.Empty;
        public List<BotMatchLineupAssignmentDTO> Starters { get; set; } = new();
        public List<BotMatchLineupAssignmentDTO> Subs { get; set; } = new();
    }

    public class BotMatchLineupAssignmentDTO
    {
        public string Position { get; set; } = string.Empty;
        public string PlayerQuery { get; set; } = string.Empty;
        public string Username { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
    }

    public class BotMatchResultRequestDTO
    {
        public string DiscordUserId { get; set; } = string.Empty;
        public string Outcome { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
        public int? HomeScore { get; set; }
        public int? AwayScore { get; set; }
    }

    public class BotMatchResultResponseDTO
    {
        public int MatchId { get; set; }
        public string HomeTeamName { get; set; } = string.Empty;
        public string AwayTeamName { get; set; } = string.Empty;
        public int HomeScore { get; set; }
        public int AwayScore { get; set; }
        public string Outcome { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
    }

    public class BotMatchLineupResponseDTO
    {
        public int MatchId { get; set; }
        public DateTime MatchDate { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public List<BotMatchLineupAssignmentDTO> Starters { get; set; } = new();
        public List<BotMatchLineupAssignmentDTO> Subs { get; set; } = new();
    }
}
