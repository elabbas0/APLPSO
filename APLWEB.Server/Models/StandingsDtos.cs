namespace APLWEB.Server.Models
{
    public class StandingsResponseDTO
    {
        public LeaderboardsDTO Leaderboards { get; set; } = new();
        public List<DivisionTableDTO> Tables { get; set; } = new();
        public TeamOfTheWeekDTO TeamOfTheWeek { get; set; } = new();
    }

    public class LeaderboardsDTO
    {
        public List<PlayerLeaderboardEntryDTO> MostGoals { get; set; } = new();
        public List<PlayerLeaderboardEntryDTO> MostAssists { get; set; } = new();
        public List<PlayerLeaderboardEntryDTO> MostSaves { get; set; } = new();
    }

    public class PlayerLeaderboardEntryDTO
    {
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string? TeamName { get; set; }
        public string? TeamLogo { get; set; }
        public int Value { get; set; }
        public double AverageRating { get; set; }
    }

    public class DivisionTableDTO
    {
        public string Division { get; set; } = string.Empty;
        public List<LeagueTableRowDTO> Rows { get; set; } = new();
    }

    public class LeagueTableRowDTO
    {
        public int TeamId { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamAbbreviation { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public int Played { get; set; }
        public int Wins { get; set; }
        public int Draws { get; set; }
        public int Losses { get; set; }
        public int GoalsFor { get; set; }
        public int GoalsAgainst { get; set; }
        public int GoalDifference { get; set; }
        public int Points { get; set; }
    }

    public class TeamOfTheWeekDTO
    {
        public int Matchday { get; set; }
        public List<TeamOfTheWeekSlotDTO> Lineup { get; set; } = new();
    }

    public class TeamOfTheWeekSlotDTO
    {
        public string SlotKey { get; set; } = string.Empty;
        public string SlotLabel { get; set; } = string.Empty;
        public string Position { get; set; } = string.Empty;
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string? TeamName { get; set; }
        public string? TeamAbbreviation { get; set; }
        public string? TeamLogo { get; set; }
        public double Rating { get; set; }
        public int Score { get; set; }
        public int Goals { get; set; }
        public int Assists { get; set; }
        public int Saves { get; set; }
    }
}
