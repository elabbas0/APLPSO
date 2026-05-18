using Microsoft.AspNetCore.Http;

namespace APLWEB.Server.Models
{
    public class MatchTeamSummaryDTO
    {
        public int Id { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string DiscordRoleId { get; set; } = string.Empty;
        public Division Division { get; set; }
        public TeamOwnerDTO Captain { get; set; } = new();
    }

    public class MatchSummaryDTO
    {
        public int Id { get; set; }
        public int Matchday { get; set; }
        public int Leg { get; set; }
        public DateTime MatchDate { get; set; }
        public MatchStatus Status { get; set; }
        public bool IsPostponed { get; set; }
        public DateTime? OriginalMatchDate { get; set; }
        public int? HomeScore { get; set; }
        public int? AwayScore { get; set; }
        public MatchResultMode ResultMode { get; set; }
        public string ResultReason { get; set; } = string.Empty;
        public string ResultSource { get; set; } = string.Empty;
        public MatchTeamSummaryDTO HomeTeam { get; set; } = new();
        public MatchTeamSummaryDTO AwayTeam { get; set; } = new();
        public List<MatchGoalEventDTO> GoalEvents { get; set; } = new();
        public List<TeamStatsDTO> TeamStats { get; set; } = new();
        public List<PlayerStatsDTO> PlayerStats { get; set; } = new();
        public bool IsCurrentUserMatch { get; set; }
        public bool StartsWithinThirtyMinutes { get; set; }
        public bool CanManageResult { get; set; }
        public bool CanUploadResult { get; set; }
        public bool CanDeleteResult { get; set; }
        public bool HasUploadedResult { get; set; }
        public MatchTeamLineupDTO HomeLineup { get; set; } = new();
        public MatchTeamLineupDTO AwayLineup { get; set; } = new();
        public int? EditableLineupTeamId { get; set; }
        public string EditableLineupTeamName { get; set; } = string.Empty;
        public List<TeamMemberDTO> EditableLineupPlayers { get; set; } = new();
        public bool CanAdminOverrideLineup { get; set; }
        public List<AdminEditableLineupTeamDTO> AdminEditableLineupTeams { get; set; } = new();
    }

    public class MatchScheduleUpdateDTO
    {
        public DateTime MatchDate { get; set; }
    }

    public class DecideFixturesResponseDTO
    {
        public int MatchCount { get; set; }
        public int Matchdays { get; set; }
        public string CompetitionTimezone { get; set; } = string.Empty;
        public string MatchdayDateSpread { get; set; } = string.Empty;
        public List<string> KickoffSlots { get; set; } = new();
        public DateTime? FirstKickoffUtc { get; set; }
        public DateTime? LastKickoffUtc { get; set; }
    }

    public class MatchDecisionDTO
    {
        public string Outcome { get; set; } = string.Empty;
        public string Reason { get; set; } = string.Empty;
        public int? HomeScore { get; set; }
        public int? AwayScore { get; set; }
    }

    public class UploadMatchResultDTO
    {
        public IFormFile? File { get; set; }
    }

    public class UpdateMatchLineupDTO
    {
        public List<MatchLineupAssignmentDTO> Starters { get; set; } = new();
        public List<MatchLineupAssignmentDTO> Subs { get; set; } = new();
    }

    public class AdminUpdateMatchLineupDTO
    {
        public int TeamId { get; set; }
        public List<MatchLineupAssignmentDTO> Starters { get; set; } = new();
        public List<MatchLineupAssignmentDTO> Subs { get; set; } = new();
    }

    public class MatchLineupAssignmentDTO
    {
        public int UserId { get; set; }
        public string Position { get; set; } = string.Empty;
    }

    public class MatchTeamLineupDTO
    {
        public int TeamId { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public bool IsConfigured { get; set; }
        public List<MatchLineupPlayerDTO> Starters { get; set; } = new();
        public List<MatchLineupPlayerDTO> Subs { get; set; } = new();
    }

    public class AdminEditableLineupTeamDTO
    {
        public int TeamId { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public List<TeamMemberDTO> Players { get; set; } = new();
    }

    public class MatchLineupPlayerDTO
    {
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string Position { get; set; } = string.Empty;
        public double? AverageRating { get; set; }
        public int? CardOverallRating { get; set; }
        public int? CardShooting { get; set; }
        public int? CardDribbling { get; set; }
        public int? CardDefence { get; set; }
    }

    public class TeamStatsDTO
    {
        public int TeamId { get; set; }
        public int Goals { get; set; }
        public int GoalsScored { get; set; }
    }

    public class PlayerStatsDTO
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string CardImageURL { get; set; } = string.Empty;
        public string Position { get; set; } = string.Empty;
        public double? AverageRating { get; set; }
        public int? CardOverallRating { get; set; }
        public int? CardShooting { get; set; }
        public int? CardDribbling { get; set; }
        public int? CardDefence { get; set; }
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
        public int? OverallRating { get; set; }
        public bool IsHomeTeam { get; set; }
    }

    public class MatchGoalEventDTO
    {
        public int Minute { get; set; }
        public int UserId { get; set; }
        public string PlayerName { get; set; } = string.Empty;
        public string TeamName { get; set; } = string.Empty;
        public bool IsHomeTeam { get; set; }
    }
}
