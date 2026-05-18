using APLWEB.Server.Data;
using APLWEB.Server.Models;
using APLWEB.Server.Utilities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class StandingsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public StandingsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<StandingsResponseDTO>> GetStandings()
        {
            var teams = await _context.Teams
                .AsNoTracking()
                .OrderBy(team => team.Division)
                .ThenBy(team => team.TeamName)
                .ToListAsync();

            var finishedMatches = await _context.Matches
                .AsNoTracking()
                .Where(match => match.Status == MatchStatus.Finished && match.HomeScore.HasValue && match.AwayScore.HasValue)
                .Select(match => new FinishedMatchResultRow
                {
                    HomeTeamId = match.HomeTeamId,
                    AwayTeamId = match.AwayTeamId,
                    HomeScore = match.HomeScore!.Value,
                    AwayScore = match.AwayScore!.Value
                })
                .ToListAsync();

            var playerStats = await _context.PlayerStats
                .AsNoTracking()
                .Include(playerStats => playerStats.User)
                    .ThenInclude(user => user.Team)
                .Include(playerStats => playerStats.Match)
                    .ThenInclude(match => match.LineupEntries)
                .Where(playerStats => playerStats.Match.Status == MatchStatus.Finished)
                .ToListAsync();

            playerStats = playerStats
                .Where(playerStats => !IsSubstituteStat(playerStats))
                .ToList();

            var divisionTables = BuildDivisionTables(teams, finishedMatches);

            return Ok(new StandingsResponseDTO
            {
                Leaderboards = BuildLeaderboards(playerStats),
                Tables = divisionTables,
                TeamOfTheWeek = BuildTeamOfTheWeek(playerStats, divisionTables)
            });
        }

        private static LeaderboardsDTO BuildLeaderboards(List<PlayerStats> playerStats)
        {
            var players = playerStats
                .GroupBy(playerStats => playerStats.UserId)
                .Select(group => new
                {
                    User = group.First().User,
                    Goals = group.Sum(item => item.Goals),
                    Assists = group.Sum(item => item.Assists),
                    Saves = group.Sum(item => item.GKSaves ?? 0),
                    AverageRating = PerformanceRating.AveragePlayerStatsOrNull(group) ?? 0
                })
                .ToList();

            return new LeaderboardsDTO
            {
                MostGoals = players
                    .OrderByDescending(player => player.Goals)
                    .ThenByDescending(player => player.AverageRating)
                    .ThenBy(player => player.User.Username)
                    .Take(10)
                    .Select(player => MapLeaderboardEntry(player.User, player.Goals, player.AverageRating))
                    .ToList(),
                MostAssists = players
                    .OrderByDescending(player => player.Assists)
                    .ThenByDescending(player => player.AverageRating)
                    .ThenBy(player => player.User.Username)
                    .Take(10)
                    .Select(player => MapLeaderboardEntry(player.User, player.Assists, player.AverageRating))
                    .ToList(),
                MostSaves = players
                    .OrderByDescending(player => player.Saves)
                    .ThenByDescending(player => player.AverageRating)
                    .ThenBy(player => player.User.Username)
                    .Take(10)
                    .Select(player => MapLeaderboardEntry(player.User, player.Saves, player.AverageRating))
                    .ToList()
            };
        }

        private static List<DivisionTableDTO> BuildDivisionTables(List<Team> teams, IEnumerable<FinishedMatchResultRow> finishedMatches)
        {
            var rows = teams.ToDictionary(
                team => team.Id,
                team => new LeagueTableRowDTO
                {
                    TeamId = team.Id,
                    TeamName = team.TeamName,
                    TeamAbbreviation = TeamBranding.NormalizeAbbreviation(team.TeamAbbreviation, team.TeamName),
                    TeamLogo = team.TeamLogo
                });

            foreach (var match in finishedMatches)
            {
                if (!rows.TryGetValue(match.HomeTeamId, out LeagueTableRowDTO? homeRow)
                    || !rows.TryGetValue(match.AwayTeamId, out LeagueTableRowDTO? awayRow))
                {
                    continue;
                }

                homeRow.Played += 1;
                awayRow.Played += 1;

                homeRow.GoalsFor += match.HomeScore;
                homeRow.GoalsAgainst += match.AwayScore;
                homeRow.GoalDifference = homeRow.GoalsFor - homeRow.GoalsAgainst;

                awayRow.GoalsFor += match.AwayScore;
                awayRow.GoalsAgainst += match.HomeScore;
                awayRow.GoalDifference = awayRow.GoalsFor - awayRow.GoalsAgainst;

                if (match.HomeScore > match.AwayScore)
                {
                    homeRow.Wins += 1;
                    homeRow.Points += 3;
                    awayRow.Losses += 1;
                }
                else if (match.HomeScore < match.AwayScore)
                {
                    awayRow.Wins += 1;
                    awayRow.Points += 3;
                    homeRow.Losses += 1;
                }
                else
                {
                    homeRow.Draws += 1;
                    awayRow.Draws += 1;
                    homeRow.Points += 1;
                    awayRow.Points += 1;
                }
            }

            return teams
                .GroupBy(team => team.Division)
                .OrderBy(group => group.Key)
                .Select(group => new DivisionTableDTO
                {
                    Division = group.Key.ToString(),
                    Rows = group
                        .Select(team => rows[team.Id])
                        .OrderByDescending(row => row.Points)
                        .ThenByDescending(row => row.GoalDifference)
                        .ThenByDescending(row => row.GoalsFor)
                        .ThenBy(row => row.TeamName)
                        .ToList()
                })
                .ToList();
        }

        private static PlayerLeaderboardEntryDTO MapLeaderboardEntry(User user, int value, double averageRating)
        {
            return new PlayerLeaderboardEntryDTO
            {
                UserId = user.Id,
                Username = user.Username,
                AvatarURL = user.AvatarURL,
                PSOID = user.PSOID,
                TeamName = user.Team?.TeamName,
                TeamLogo = user.Team?.TeamLogo,
                Value = value,
                AverageRating = averageRating
            };
        }

        private static TeamOfTheWeekDTO BuildTeamOfTheWeek(List<PlayerStats> playerStats, List<DivisionTableDTO> divisionTables)
        {
            var latestMatchday = playerStats
                .Where(item => item.Match.Status == MatchStatus.Finished)
                .Select(item => item.Match.Matchday)
                .DefaultIfEmpty(0)
                .Max();

            if (latestMatchday == 0)
            {
                return new TeamOfTheWeekDTO();
            }

            var weeklyStats = playerStats
                .Where(item => item.Match.Matchday == latestMatchday && item.Match.Status == MatchStatus.Finished)
                .ToList();

            if (weeklyStats.Count == 0)
            {
                return new TeamOfTheWeekDTO { Matchday = latestMatchday };
            }

            var teamRankLookup = divisionTables
                .SelectMany(table => table.Rows.Select((row, index) => new { row.TeamId, Rank = index + 1 }))
                .ToDictionary(item => item.TeamId, item => item.Rank);

            var slotDefinitions = new[]
            {
                new { SlotKey = "gk", SlotLabel = "Goalkeeper", Position = "GK" },
                new { SlotKey = "lb", SlotLabel = "Left Back", Position = "LB" },
                new { SlotKey = "rb", SlotLabel = "Right Back", Position = "RB" },
                new { SlotKey = "cm", SlotLabel = "Midfield", Position = "CM" },
                new { SlotKey = "lw", SlotLabel = "Left Wing", Position = "LW" },
                new { SlotKey = "rw", SlotLabel = "Right Wing", Position = "RW" },
            };

            var lineup = new List<TeamOfTheWeekSlotDTO>();
            var usedUsers = new HashSet<int>();

            foreach (var slot in slotDefinitions)
            {
                var candidate = weeklyStats
                    .Where(item => NormalizePosition(item.Position) == slot.Position && !usedUsers.Contains(item.UserId))
                    .OrderByDescending(item => item.Score)
                    .ThenBy(item => GetTeamRank(item, teamRankLookup))
                    .ThenByDescending(GetRating)
                    .ThenByDescending(item => item.Goals + item.Assists + (item.GKSaves ?? 0))
                    .ThenBy(item => item.User.Username)
                    .FirstOrDefault();

                if (candidate is null)
                {
                    continue;
                }

                usedUsers.Add(candidate.UserId);
                lineup.Add(new TeamOfTheWeekSlotDTO
                {
                    SlotKey = slot.SlotKey,
                    SlotLabel = slot.SlotLabel,
                    Position = slot.Position,
                    UserId = candidate.UserId,
                    Username = candidate.User.Username,
                    AvatarURL = candidate.User.AvatarURL,
                    TeamName = candidate.User.Team?.TeamName,
                    TeamAbbreviation = TeamBranding.NormalizeAbbreviation(candidate.User.Team?.TeamAbbreviation, candidate.User.Team?.TeamName),
                    TeamLogo = candidate.User.Team?.TeamLogo,
                    Rating = Math.Round(GetRating(candidate), 1),
                    Score = candidate.Score,
                    Goals = candidate.Goals,
                    Assists = candidate.Assists,
                    Saves = candidate.GKSaves ?? 0,
                });
            }

            return new TeamOfTheWeekDTO
            {
                Matchday = latestMatchday,
                Lineup = lineup
            };
        }

        private static double GetRating(PlayerStats playerStats)
        {
            return PerformanceRating.FromStats(playerStats);
        }

        private static string NormalizePosition(string position)
        {
            var normalized = (position ?? string.Empty).Trim().ToUpperInvariant();

            return normalized switch
            {
                "LWB" => "LB",
                "RWB" => "RB",
                "CDM" => "CM",
                "CAM" => "CM",
                "LM" => "LW",
                "RM" => "RW",
                _ => normalized
            };
        }

        private static bool IsSubstituteStat(PlayerStats playerStats)
        {
            var position = (playerStats.Position ?? string.Empty).Trim().ToUpperInvariant();
            if (position == "SUB" || position.StartsWith("SUB", StringComparison.OrdinalIgnoreCase))
            {
                return !HasMeaningfulSubPerformance(playerStats);
            }

            var listedAsSubstitute = playerStats.Match.LineupEntries.Any(entry =>
                entry.UserId == playerStats.UserId
                && IsSubstitutePosition(entry.Position));

            if (!listedAsSubstitute)
            {
                return false;
            }

            return !HasMeaningfulSubPerformance(playerStats);
        }

        private static bool IsSubstitutePosition(string position)
        {
            var normalized = (position ?? string.Empty).Trim().ToUpperInvariant();
            return normalized == "SUB" || normalized.StartsWith("SUB", StringComparison.OrdinalIgnoreCase);
        }

        private static bool HasMeaningfulSubPerformance(PlayerStats playerStats)
        {
            return playerStats.Score >= 100;
        }

        private static int GetTeamRank(PlayerStats playerStats, IReadOnlyDictionary<int, int> teamRankLookup)
        {
            var teamId = playerStats.IsHomeTeam
                ? playerStats.Match.HomeTeamId
                : playerStats.Match.AwayTeamId;

            return teamRankLookup.TryGetValue(teamId, out var rank) ? rank : int.MaxValue;
        }

        private class FinishedMatchResultRow
        {
            public int HomeTeamId { get; set; }
            public int AwayTeamId { get; set; }
            public int HomeScore { get; set; }
            public int AwayScore { get; set; }
        }
    }
}
