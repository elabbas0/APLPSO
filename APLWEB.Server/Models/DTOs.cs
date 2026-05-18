namespace APLWEB.Server.Models
{
    public class UserDTO
    {
        public int Id { get; set; }
        public required string Username { get; set; }  // was int — typo
        public required string Password { get; set; }
    }

    public class TeamDTO
    {
        public int Id { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamAbbreviation { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public int OwnerId { get; set; }
    }

    public class RegisterDTO
    {
        public required string Username { get; set; }
        public required string Password { get; set; }
        public required string PSOID { get; set; }
        public string? DiscordUserId { get; set; }
        public string? DiscordUsername { get; set; }
        public string? DiscordAvatarUrl { get; set; }
    }
    public class LoginDTO
    {
        public required string Username { get; set; }
        public required string Password { get; set; }
    }

    public class AdminResetPasswordDTO
    {
        public required string Password { get; set; }
    }

    public class MockProfileStatsSeedResponseDTO
    {
        public int MatchesCreated { get; set; }
        public int PlayerStatsCreated { get; set; }
        public string Username { get; set; } = string.Empty;
        public string Psoid { get; set; } = string.Empty;
    }

    public class MidSeasonMockSeedResponseDTO
    {
        public int TeamsCreated { get; set; }
        public int UsersCreated { get; set; }
        public int MatchesCreated { get; set; }
        public int FinishedMatchesCreated { get; set; }
        public int UpcomingMatchesCreated { get; set; }
        public string DefaultPassword { get; set; } = string.Empty;
    }
}
