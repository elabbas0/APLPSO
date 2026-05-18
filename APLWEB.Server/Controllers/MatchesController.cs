using System.Security.Claims;
using System.Text.Json;
using APLWEB.Server.Data;
using APLWEB.Server.Models;
using APLWEB.Server.Utilities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class MatchesController : ControllerBase
    {
        private static readonly string[] LineupPositions = ["LW", "RW", "CM", "LB", "RB", "GK"];
        private static readonly string[] BenchPositions = ["SUB1", "SUB2", "SUB3"];
        private static readonly string[] RequiredMatchResultRootFields =
        [
            "team1Stats", "team2Stats", "team1PlayerStats", "team2PlayerStats", "noTeamPlayerStats"
        ];

        private static readonly string[] RequiredTeamStatsFields =
        [
            "teamName", "passes", "keyPasses", "assists", "shots", "shotsOnTarget", "goals", "tackles",
            "keyTackles", "interceptions", "keyInterceptions", "possession", "possessionsLost", "fouls",
            "offsides", "handballs", "setPieceTimeouts", "freeKicks", "penalties", "goalKicks",
            "cornerKicks", "throwIns", "yellowCards", "redCards"
        ];

        private static readonly string[] RequiredPlayerStatsFields =
        [
            "playerName", "playerId", "postion", "team", "passes", "keyPasses", "assists", "shots",
            "shotsOnTarget", "goals", "tackles", "keyTackles", "interceptions", "keyInterceptions",
            "possessionsLost", "gKSaves", "gKCatches", "overallRating", "score"
        ];
        private static readonly (int DayOffset, int Hour, int Minute, string Label)[] WeeklyFixturePattern =
        [
            (0, 16, 0, "Thu 19:00 TR"),
            (0, 17, 0, "Thu 20:00 TR"),
            (0, 18, 0, "Thu 21:00 TR"),
            (0, 19, 0, "Thu 22:00 TR")
        ];

        private readonly AppDbContext _context;

        public MatchesController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<MatchSummaryDTO>>> GetMatches([FromQuery] string? status)
        {
            var currentUser = await GetCurrentUserAsync();
            var query = _context.Matches
                .AsNoTracking()
                .Include(m => m.HomeTeam)
                    .ThenInclude(t => t.Owner)
                .Include(m => m.AwayTeam)
                    .ThenInclude(t => t.Owner)
                .Include(m => m.TeamStats)
                .Include(m => m.PlayerStats)
                    .ThenInclude(ps => ps.User)
                .Include(m => m.LineupEntries)
                    .ThenInclude(entry => entry.User)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(status)
                && Enum.TryParse<MatchStatus>(status, true, out var parsedStatus))
            {
                query = query.Where(m => m.Status == parsedStatus);
            }

            var matches = await query
                .OrderBy(m => m.MatchDate)
                .ToListAsync();

            var cardUserIds = matches
                .SelectMany(match => match.PlayerStats)
                .Select(playerStats => playerStats.UserId)
                .Distinct()
                .ToList();
            var cardRatings = await BuildPlayerCardRatingLookupAsync(cardUserIds);

            return Ok(matches.Select(match => MapMatch(match, currentUser, cardRatings: cardRatings)));
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<MatchSummaryDTO>> GetMatch(int id)
        {
            var currentUser = await GetCurrentUserAsync();
            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            var editableTeamId = GetCaptainTeamId(match, currentUser);
            var canAdminOverrideLineup = currentUser?.IsAdmin == true;
            List<User>? editablePlayers = null;
            List<User>? homeRoster = null;
            List<User>? awayRoster = null;
            Dictionary<int, double?>? averageRatings = null;
            Dictionary<int, PlayerCardRatings>? cardRatings = null;

            if (editableTeamId.HasValue || canAdminOverrideLineup || match.LineupEntries.Count > 0 || match.Status == MatchStatus.Upcoming)
            {
                homeRoster = await _context.Users
                    .AsNoTracking()
                    .Where(user => user.TeamId == match.HomeTeamId)
                    .OrderBy(user => user.Username)
                    .ToListAsync();

                awayRoster = await _context.Users
                    .AsNoTracking()
                    .Where(user => user.TeamId == match.AwayTeamId)
                    .OrderBy(user => user.Username)
                    .ToListAsync();

                var rosterUserIds = homeRoster.Select(user => user.Id)
                    .Concat(awayRoster.Select(user => user.Id))
                    .Distinct()
                    .ToList();

                averageRatings = await BuildAverageRatingLookupAsync(rosterUserIds);
                editablePlayers = editableTeamId == match.HomeTeamId ? homeRoster : editableTeamId == match.AwayTeamId ? awayRoster : null;
            }

            var cardUserIds = match.PlayerStats.Select(playerStats => playerStats.UserId)
                .Concat(homeRoster?.Select(user => user.Id) ?? Enumerable.Empty<int>())
                .Concat(awayRoster?.Select(user => user.Id) ?? Enumerable.Empty<int>())
                .Distinct()
                .ToList();
            cardRatings = await BuildPlayerCardRatingLookupAsync(cardUserIds);
            averageRatings ??= cardRatings.ToDictionary(item => item.Key, item => item.Value.AverageRating);

            return Ok(MapMatch(match, currentUser, homeRoster, awayRoster, averageRatings, editablePlayers, cardRatings));
        }

        [Authorize]
        [HttpPost("fixtures/decide")]
        public async Task<ActionResult<DecideFixturesResponseDTO>> DecideFixtures()
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            if (await _context.Matches.AnyAsync())
            {
                return BadRequest(new { message = "Fixtures have already been created." });
            }

            var teams = await _context.Teams
                .AsNoTracking()
                .Include(t => t.Owner)
                .OrderBy(t => t.TeamName)
                .ToListAsync();

            if (teams.Count != 8)
            {
                return BadRequest(new { message = "Fixtures can only be decided when exactly 8 teams exist." });
            }

            var rng = new Random();
            var orderedTeams = teams.OrderBy(_ => rng.Next()).ToList();
            var rounds = BuildRoundRobin(orderedTeams);
            var baseDate = NextLeagueKickoffUtc();
            var generatedMatches = BuildScheduledMatches(rounds, baseDate);

            _context.Matches.AddRange(generatedMatches);
            await _context.SaveChangesAsync();

            return Ok(BuildFixturePlanResponse(generatedMatches));
        }

        [Authorize]
        [HttpPost("fixtures/reschedule")]
        public async Task<ActionResult<DecideFixturesResponseDTO>> RescheduleFixtures()
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            var upcomingMatches = await _context.Matches
                .Where(match => match.Status != MatchStatus.Finished)
                .OrderBy(match => match.Matchday)
                .ThenBy(match => match.MatchDate)
                .ThenBy(match => match.Id)
                .ToListAsync();

            if (upcomingMatches.Count == 0)
            {
                return BadRequest(new { message = "There are no fixtures available to reschedule." });
            }

            var firstScheduledKickoff = upcomingMatches.Min(match => match.MatchDate);
            var rebalanceBaseDate = new DateTime(
                firstScheduledKickoff.Year,
                firstScheduledKickoff.Month,
                firstScheduledKickoff.Day,
                WeeklyFixturePattern[0].Hour,
                WeeklyFixturePattern[0].Minute,
                0,
                DateTimeKind.Utc);
            var firstMatchday = upcomingMatches.Min(match => match.Matchday);

            foreach (var group in upcomingMatches.GroupBy(match => match.Matchday).OrderBy(group => group.Key))
            {
                var matchdayBaseDate = rebalanceBaseDate.AddDays((group.Key - firstMatchday) * 7);
                foreach (var scheduled in group.Select((match, slot) => new { Match = match, Slot = slot }))
                {
                    var nextKickoff = BuildFixtureKickoff(matchdayBaseDate, scheduled.Slot);
                    if (!scheduled.Match.OriginalMatchDate.HasValue && scheduled.Match.MatchDate != nextKickoff)
                    {
                        scheduled.Match.OriginalMatchDate = scheduled.Match.MatchDate;
                    }

                    scheduled.Match.MatchDate = nextKickoff;
                }
            }

            await _context.SaveChangesAsync();

            return Ok(BuildFixturePlanResponse(upcomingMatches));
        }

        [Authorize]
        [HttpDelete("fixtures/current")]
        public async Task<ActionResult> DeleteCurrentFixtures()
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            var currentFixtures = await _context.Matches
                .Include(match => match.LineupEntries)
                .Where(match => match.Status != MatchStatus.Finished)
                .ToListAsync();

            if (currentFixtures.Count == 0)
            {
                return BadRequest(new { message = "There are no current fixtures to delete." });
            }

            var fixtureIds = currentFixtures.Select(match => match.Id).ToList();
            var relatedTeamStats = await _context.TeamStats.Where(stats => fixtureIds.Contains(stats.MatchId)).ToListAsync();
            var relatedPlayerStats = await _context.PlayerStats.Where(stats => fixtureIds.Contains(stats.MatchId)).ToListAsync();

            if (relatedPlayerStats.Count > 0)
            {
                _context.PlayerStats.RemoveRange(relatedPlayerStats);
            }

            if (relatedTeamStats.Count > 0)
            {
                _context.TeamStats.RemoveRange(relatedTeamStats);
            }

            var lineupEntries = currentFixtures.SelectMany(match => match.LineupEntries).ToList();
            if (lineupEntries.Count > 0)
            {
                _context.MatchLineupEntries.RemoveRange(lineupEntries);
            }

            _context.Matches.RemoveRange(currentFixtures);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                deletedCount = currentFixtures.Count,
                message = $"Deleted {currentFixtures.Count} current fixtures."
            });
        }

        [Authorize]
        [HttpPut("{id:int}/schedule")]
        public async Task<ActionResult<MatchSummaryDTO>> UpdateSchedule(int id, MatchScheduleUpdateDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            if (!match.OriginalMatchDate.HasValue)
            {
                match.OriginalMatchDate = match.MatchDate;
            }

            match.MatchDate = dto.MatchDate;
            match.IsPostponed = true;

            await _context.SaveChangesAsync();

            return Ok(MapMatch(match, currentUser));
        }

        [Authorize]
        [HttpPost("{id:int}/decision")]
        public async Task<ActionResult<MatchSummaryDTO>> DecideMatchByAdmin(int id, MatchDecisionDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            await ReplaceTeamStatsAsync(match, dto);
            match.Status = MatchStatus.Finished;
            match.ResultSource = "Admin";
            match.ResultReason = dto.Reason?.Trim() ?? string.Empty;
            match.ResultMode = dto.Outcome.Trim().ToLowerInvariant() switch
            {
                "home_win_by_law" => MatchResultMode.HomeWinByLaw,
                "away_win_by_law" => MatchResultMode.AwayWinByLaw,
                _ => MatchResultMode.AdminDecision
            };

            await _context.SaveChangesAsync();

            return Ok(MapMatch(match, currentUser));
        }

        [Authorize]
        [HttpPost("{id:int}/results")]
        [RequestSizeLimit(10_000_000)]
        public async Task<ActionResult<MatchSummaryDTO>> UploadResultFile(int id, [FromForm] UploadMatchResultDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            var canSubmit = currentUser.IsAdmin
                || match.HomeTeam.OwnerId == currentUser.Id
                || match.AwayTeam.OwnerId == currentUser.Id;

            if (!canSubmit)
            {
                return Forbid();
            }

            if (match.ResultMode == MatchResultMode.UploadedStats && match.PlayerStats.Count > 0)
            {
                return BadRequest(new { message = "A result file is already uploaded for this match. Delete it before uploading another one." });
            }

            if (dto.File is null || dto.File.Length == 0)
            {
                return BadRequest(new { message = "Upload a match stats file." });
            }

            var uploadFileError = ValidateUploadedResultFile(dto.File);
            if (uploadFileError is not null)
            {
                return BadRequest(new { message = uploadFileError });
            }

            string payload;
            await using (var stream = dto.File.OpenReadStream())
            using (var reader = new StreamReader(stream))
            {
                payload = await reader.ReadToEndAsync();
            }

            JsonDocument document;
            try
            {
                document = JsonDocument.Parse(payload);
            }
            catch (JsonException)
            {
                return BadRequest(new { message = "The uploaded file is not valid JSON." });
            }

            var formatError = ValidateUploadedResultFormat(match, document.RootElement);
            if (formatError is not null)
            {
                return BadRequest(new { message = formatError });
            }

            await ApplyUploadedResultAsync(match, document.RootElement);
            match.Status = MatchStatus.Finished;
            match.ResultMode = MatchResultMode.UploadedStats;
            match.ResultSource = "Captain Upload";
            match.ResultReason = "Match stats file uploaded";

            await _context.SaveChangesAsync();

            return Ok(MapMatch(match, currentUser));
        }

        [Authorize]
        [HttpDelete("{id:int}/results")]
        public async Task<ActionResult<MatchSummaryDTO>> DeleteResultFile(int id)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            var canDelete = currentUser.IsAdmin
                || match.HomeTeam.OwnerId == currentUser.Id
                || match.AwayTeam.OwnerId == currentUser.Id;

            if (!canDelete)
            {
                return Forbid();
            }

            if (match.ResultMode != MatchResultMode.UploadedStats)
            {
                return BadRequest(new { message = "There is no captain-uploaded result file to delete for this match." });
            }

            _context.PlayerStats.RemoveRange(match.PlayerStats);
            _context.TeamStats.RemoveRange(match.TeamStats);
            match.Status = match.MatchDate <= DateTime.UtcNow ? MatchStatus.Live : MatchStatus.Upcoming;
            match.HomeScore = null;
            match.AwayScore = null;
            match.ResultMode = MatchResultMode.Pending;
            match.ResultReason = string.Empty;
            match.ResultSource = string.Empty;

            await _context.SaveChangesAsync();

            return Ok(MapMatch(match, currentUser));
        }

        [Authorize]
        [HttpPut("{id:int}/lineup")]
        public async Task<ActionResult<MatchSummaryDTO>> UpdateLineup(int id, UpdateMatchLineupDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            var teamId = GetCaptainTeamId(match, currentUser);
            if (!teamId.HasValue)
            {
                return Forbid();
            }

            var saveResult = await SaveLineupForTeamAsync(id, match, currentUser, teamId.Value, dto.Starters, dto.Subs, enforceWindow: true);
            if (saveResult.ErrorMessage is not null)
            {
                return BadRequest(new { message = saveResult.ErrorMessage });
            }

            return Ok(saveResult.Match);
        }

        [Authorize]
        [HttpPut("{id:int}/lineup/admin")]
        public async Task<ActionResult<MatchSummaryDTO>> AdminUpdateLineup(int id, AdminUpdateMatchLineupDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            var match = await LoadMatchAsync(id);
            if (match is null)
            {
                return NotFound();
            }

            if (dto.TeamId != match.HomeTeamId && dto.TeamId != match.AwayTeamId)
            {
                return BadRequest(new { message = "Choose either the home team or away team for the admin lineup override." });
            }

            var saveResult = await SaveLineupForTeamAsync(id, match, currentUser, dto.TeamId, dto.Starters, dto.Subs, enforceWindow: false);
            if (saveResult.ErrorMessage is not null)
            {
                return BadRequest(new { message = saveResult.ErrorMessage });
            }

            return Ok(saveResult.Match);
        }

        private async Task<Match?> LoadMatchAsync(int id)
        {
            return await _context.Matches
                .Include(m => m.HomeTeam).ThenInclude(t => t.Owner)
                .Include(m => m.HomeTeam).ThenInclude(t => t.CoOwner)
                .Include(m => m.AwayTeam).ThenInclude(t => t.Owner)
                .Include(m => m.AwayTeam).ThenInclude(t => t.CoOwner)
                .Include(m => m.TeamStats)
                .Include(m => m.PlayerStats).ThenInclude(ps => ps.User)
                .Include(m => m.LineupEntries).ThenInclude(entry => entry.User)
                .FirstOrDefaultAsync(m => m.Id == id);
        }

        private static string? ValidateLineupWindow(DateTime matchDate)
        {
            var now = DateTime.UtcNow;
            if (matchDate <= now.AddMinutes(-10))
            {
                return "Lineups can only be submitted until 10 minutes after kickoff.";
            }

            if (matchDate > now.AddMinutes(30))
            {
                return "Lineups can only be submitted within 30 minutes before kickoff or up to 10 minutes after kickoff.";
            }

            return null;
        }

        private async Task<(string? ErrorMessage, MatchSummaryDTO? Match)> SaveLineupForTeamAsync(
            int matchId,
            Match match,
            User currentUser,
            int teamId,
            List<MatchLineupAssignmentDTO>? starterSource,
            List<MatchLineupAssignmentDTO>? subSource,
            bool enforceWindow)
        {
            if (match.ResultMode != MatchResultMode.Pending)
            {
                return ("Lineups can only be changed before a result is uploaded.", null);
            }

            if (enforceWindow)
            {
                if (match.Status != MatchStatus.Upcoming)
                {
                    return ("Lineups can only be set before kickoff and before a result is uploaded.", null);
                }

                var lineupWindowError = ValidateLineupWindow(match.MatchDate);
                if (lineupWindowError is not null)
                {
                    return (lineupWindowError, null);
                }
            }

            var starters = starterSource ?? new List<MatchLineupAssignmentDTO>();
            var subs = subSource ?? new List<MatchLineupAssignmentDTO>();
            if (starters.Count != LineupPositions.Length)
            {
                return ("You must set all 6 starting positions.", null);
            }

            if (subs.Count > BenchPositions.Length)
            {
                return ("You can set up to 3 subs.", null);
            }

            var normalizedStarters = starters
                .Select(item => new MatchLineupAssignmentDTO
                {
                    UserId = item.UserId,
                    Position = item.Position.Trim().ToUpperInvariant()
                })
                .ToList();

            var normalizedSubs = subs
                .Select((item, index) => new MatchLineupAssignmentDTO
                {
                    UserId = item.UserId,
                    Position = string.IsNullOrWhiteSpace(item.Position) ? BenchPositions[index] : item.Position.Trim().ToUpperInvariant()
                })
                .ToList();

            if (normalizedStarters.Any(item => item.UserId <= 0))
            {
                return ("Each starting position must have a player selected.", null);
            }

            if (normalizedSubs.Any(item => item.UserId <= 0))
            {
                return ("If you add subs, each selected bench slot must have a valid player.", null);
            }

            var positions = normalizedStarters.Select(item => item.Position).ToList();
            if (positions.Any(position => !LineupPositions.Contains(position)))
            {
                return ("Starting positions must be LW, RW, CM, LB, RB, or GK.", null);
            }

            if (positions.Distinct().Count() != LineupPositions.Length)
            {
                return ("Each starting position can only be assigned once.", null);
            }

            var subPositions = normalizedSubs.Select(item => item.Position).ToList();
            if (subPositions.Any(position => !BenchPositions.Contains(position)))
            {
                return ("Bench positions must be SUB1, SUB2, or SUB3.", null);
            }

            if (subPositions.Distinct().Count() != subPositions.Count)
            {
                return ("Each bench position can only be assigned once.", null);
            }

            var allAssignments = normalizedStarters.Concat(normalizedSubs).ToList();
            var userIds = allAssignments.Select(item => item.UserId).ToList();
            if (userIds.Distinct().Count() != userIds.Count)
            {
                return ("Every starter and sub must be a different player.", null);
            }

            var roster = await _context.Users
                .Where(user => user.TeamId == teamId)
                .ToListAsync();

            if (roster.Count == 0)
            {
                return ("This team does not have any players available for lineup selection.", null);
            }

            var rosterUserIds = roster.Select(user => user.Id).ToHashSet();
            if (userIds.Any(userId => !rosterUserIds.Contains(userId)))
            {
                return ("All starters and subs must belong to the selected team roster.", null);
            }

            var existingEntries = await _context.MatchLineupEntries
                .Where(entry => entry.MatchId == match.Id && entry.TeamId == teamId)
                .ToListAsync();

            if (existingEntries.Count > 0)
            {
                _context.MatchLineupEntries.RemoveRange(existingEntries);
            }

            _context.MatchLineupEntries.AddRange(allAssignments.Select(item => new MatchLineupEntry
            {
                MatchId = match.Id,
                TeamId = teamId,
                UserId = item.UserId,
                Position = item.Position
            }));

            await _context.SaveChangesAsync();

            var refreshedMatch = await LoadMatchAsync(matchId);
            if (refreshedMatch is null)
            {
                return ("Could not reload the updated match.", null);
            }

            var homeRoster = await _context.Users
                .AsNoTracking()
                .Where(user => user.TeamId == refreshedMatch.HomeTeamId)
                .OrderBy(user => user.Username)
                .ToListAsync();
            var awayRoster = await _context.Users
                .AsNoTracking()
                .Where(user => user.TeamId == refreshedMatch.AwayTeamId)
                .OrderBy(user => user.Username)
                .ToListAsync();
            var averageRatings = await BuildAverageRatingLookupAsync(homeRoster.Select(user => user.Id).Concat(awayRoster.Select(user => user.Id)).Distinct().ToList());
            var editablePlayers = teamId == refreshedMatch.HomeTeamId ? homeRoster : awayRoster;

            return (null, MapMatch(refreshedMatch, currentUser, homeRoster, awayRoster, averageRatings, editablePlayers));
        }

        private async Task ApplyUploadedResultAsync(Match match, JsonElement root)
        {
            _context.PlayerStats.RemoveRange(match.PlayerStats);
            _context.TeamStats.RemoveRange(match.TeamStats);
            await _context.SaveChangesAsync();

            var team1 = root.GetProperty("team1Stats");
            var team2 = root.GetProperty("team2Stats");
            var homeIsTeam1 = NamesMatch(team1.GetProperty("teamName").GetString(), match.HomeTeam.TeamName);

            var homeStatsJson = homeIsTeam1 ? team1 : team2;
            var awayStatsJson = homeIsTeam1 ? team2 : team1;

            match.HomeScore = homeStatsJson.GetProperty("goals").GetInt32();
            match.AwayScore = awayStatsJson.GetProperty("goals").GetInt32();

            _context.TeamStats.Add(MapTeamStats(homeStatsJson, match.Id, match.HomeTeamId, true));
            _context.TeamStats.Add(MapTeamStats(awayStatsJson, match.Id, match.AwayTeamId, false));

            var homeUsers = await _context.Users.Where(user => user.TeamId == match.HomeTeamId).ToListAsync();
            var awayUsers = await _context.Users.Where(user => user.TeamId == match.AwayTeamId).ToListAsync();

            if (root.TryGetProperty("team1PlayerStats", out var team1Players))
            {
                await AddPlayerStatsAsync(homeIsTeam1 ? homeUsers : awayUsers, match.Id, homeIsTeam1, team1Players);
            }

            if (root.TryGetProperty("team2PlayerStats", out var team2Players))
            {
                await AddPlayerStatsAsync(homeIsTeam1 ? awayUsers : homeUsers, match.Id, !homeIsTeam1, team2Players);
            }
        }

        private static string? ValidateUploadedResultFormat(Match match, JsonElement root)
        {
            if (root.ValueKind != JsonValueKind.Object)
            {
                return "Match stats file must contain a JSON object at the root.";
            }

            var rootShapeError = ValidateObjectFields(root, RequiredMatchResultRootFields, "root");
            if (rootShapeError is not null)
            {
                return rootShapeError;
            }

            if (!root.TryGetProperty("team1Stats", out var team1Stats) || team1Stats.ValueKind != JsonValueKind.Object)
            {
                return "Match stats file is missing a valid team1Stats object.";
            }

            if (!root.TryGetProperty("team2Stats", out var team2Stats) || team2Stats.ValueKind != JsonValueKind.Object)
            {
                return "Match stats file is missing a valid team2Stats object.";
            }

            var team1Error = ValidateStatsObject(team1Stats, RequiredTeamStatsFields, "team1Stats");
            if (team1Error is not null)
            {
                return team1Error;
            }

            var team2Error = ValidateStatsObject(team2Stats, RequiredTeamStatsFields, "team2Stats");
            if (team2Error is not null)
            {
                return team2Error;
            }

            var team1Name = ReadString(team1Stats, "teamName");
            var team2Name = ReadString(team2Stats, "teamName");
            var fileContainsCurrentFixture =
                (NamesMatch(team1Name, match.HomeTeam.TeamName) && NamesMatch(team2Name, match.AwayTeam.TeamName))
                || (NamesMatch(team1Name, match.AwayTeam.TeamName) && NamesMatch(team2Name, match.HomeTeam.TeamName));

            if (!fileContainsCurrentFixture)
            {
                return $"Uploaded file teams ({team1Name} vs {team2Name}) do not match this fixture ({match.HomeTeam.TeamName} vs {match.AwayTeam.TeamName}).";
            }

            if (!root.TryGetProperty("team1PlayerStats", out var team1Players) || team1Players.ValueKind != JsonValueKind.Array)
            {
                return "Match stats file is missing a valid team1PlayerStats array.";
            }

            if (!root.TryGetProperty("team2PlayerStats", out var team2Players) || team2Players.ValueKind != JsonValueKind.Array)
            {
                return "Match stats file is missing a valid team2PlayerStats array.";
            }

            if (!root.TryGetProperty("noTeamPlayerStats", out var noTeamPlayers) || noTeamPlayers.ValueKind != JsonValueKind.Array)
            {
                return "Match stats file is missing a valid noTeamPlayerStats array.";
            }

            var team1PlayersError = ValidatePlayerStatsArray(team1Players, "team1PlayerStats", team1Name);
            if (team1PlayersError is not null)
            {
                return team1PlayersError;
            }

            var team2PlayersError = ValidatePlayerStatsArray(team2Players, "team2PlayerStats", team2Name);
            if (team2PlayersError is not null)
            {
                return team2PlayersError;
            }

            var noTeamPlayersError = ValidatePlayerStatsArray(noTeamPlayers, "noTeamPlayerStats", "no team");
            if (noTeamPlayersError is not null)
            {
                return noTeamPlayersError;
            }

            if (team1Players.GetArrayLength() == 0 && team2Players.GetArrayLength() == 0)
            {
                return "Match stats file does not contain any player stats rows.";
            }

            return null;
        }

        private static string? ValidateUploadedResultFile(IFormFile file)
        {
            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (extension is not ".txt" and not ".json")
            {
                return "Match result uploads must be a .txt or .json file.";
            }

            var contentType = (file.ContentType ?? string.Empty).Trim().ToLowerInvariant();
            var contentTypeIsAllowed =
                string.IsNullOrWhiteSpace(contentType)
                || contentType.StartsWith("text/plain", StringComparison.OrdinalIgnoreCase)
                || contentType.StartsWith("application/json", StringComparison.OrdinalIgnoreCase)
                || contentType.StartsWith("application/octet-stream", StringComparison.OrdinalIgnoreCase);

            if (!contentTypeIsAllowed)
            {
                return "Match result upload content type must be text/plain or application/json.";
            }

            return null;
        }

        private static string? ValidatePlayerStatsArray(JsonElement playersJson, string sectionName, string expectedTeamName)
        {
            var index = 0;
            foreach (var playerJson in playersJson.EnumerateArray())
            {
                if (playerJson.ValueKind != JsonValueKind.Object)
                {
                    return $"{sectionName}[{index}] must be a JSON object.";
                }

                var playerError = ValidateStatsObject(playerJson, RequiredPlayerStatsFields, $"{sectionName}[{index}]");
                if (playerError is not null)
                {
                    return playerError;
                }

                var position = NormalizeUploadedPosition(ReadString(playerJson, "postion"));
                var isStartingPosition = position is "LW" or "RW" or "CM" or "LB" or "RB" or "GK";
                var isSubPosition = position == "SUB" || System.Text.RegularExpressions.Regex.IsMatch(position, @"^SUB\d+$");
                if (!string.IsNullOrWhiteSpace(position) && !isStartingPosition && !isSubPosition)
                {
                    return $"{sectionName}[{index}].postion must be one of LW, RW, CM, LB, RB, GK, SUB, SUB<number>, or empty.";
                }

                var playerTeam = ReadString(playerJson, "team");
                if (!NamesMatch(playerTeam, expectedTeamName))
                {
                    return $"{sectionName}[{index}].team must be '{expectedTeamName}'.";
                }

                index++;
            }

            return null;
        }

        private static string? ValidateStatsObject(JsonElement jsonObject, string[] requiredFields, string sectionName)
        {
            var shapeError = ValidateObjectFields(jsonObject, requiredFields, sectionName);
            if (shapeError is not null)
            {
                return shapeError;
            }

            foreach (var field in requiredFields)
            {
                if (!jsonObject.TryGetProperty(field, out var value))
                {
                    return $"{sectionName} is missing required field '{field}'.";
                }

                var expectsString = field is "teamName" or "playerName" or "playerId" or "postion" or "team";
                if (expectsString)
                {
                    if (value.ValueKind is not JsonValueKind.String)
                    {
                        return $"{sectionName}.{field} must be a string.";
                    }
                }
                else if (!IsJsonNumber(value))
                {
                    return $"{sectionName}.{field} must be a number.";
                }
            }

            return null;
        }

        private static string? ValidateObjectFields(JsonElement jsonObject, string[] allowedFields, string sectionName)
        {
            var allowed = new HashSet<string>(allowedFields, StringComparer.Ordinal);

            foreach (var property in jsonObject.EnumerateObject())
            {
                if (!allowed.Contains(property.Name))
                {
                    return $"{sectionName} contains unsupported field '{property.Name}'.";
                }
            }

            return null;
        }

        private async Task AddPlayerStatsAsync(List<User> candidates, int matchId, bool isHomeTeam, JsonElement playersJson)
        {
            foreach (var playerJson in playersJson.EnumerateArray())
            {
                var playerId = playerJson.TryGetProperty("playerId", out var playerIdElement) ? playerIdElement.GetString() : null;
                var playerName = playerJson.TryGetProperty("playerName", out var playerNameElement) ? playerNameElement.GetString() : null;

                var user = candidates.FirstOrDefault(candidate =>
                    (!string.IsNullOrWhiteSpace(playerId) && string.Equals(candidate.PSOID, playerId, StringComparison.OrdinalIgnoreCase))
                    || (!string.IsNullOrWhiteSpace(playerName) && string.Equals(candidate.Username, playerName, StringComparison.OrdinalIgnoreCase)));

                if (user is null)
                {
                    continue;
                }

                _context.PlayerStats.Add(new PlayerStats
                {
                    MatchId = matchId,
                    UserId = user.Id,
                    IsHomeTeam = isHomeTeam,
                    Position = NormalizeUploadedPosition(ReadString(playerJson, "postion")),
                    Passes = ReadInt(playerJson, "passes"),
                    KeyPasses = ReadInt(playerJson, "keyPasses"),
                    Assists = ReadInt(playerJson, "assists"),
                    Shots = ReadInt(playerJson, "shots"),
                    ShotsOnTarget = ReadInt(playerJson, "shotsOnTarget"),
                    Goals = ReadInt(playerJson, "goals"),
                    Tackles = ReadInt(playerJson, "tackles"),
                    KeyTackles = ReadInt(playerJson, "keyTackles"),
                    Interceptions = ReadInt(playerJson, "interceptions"),
                    KeyInterceptions = ReadInt(playerJson, "keyInterceptions"),
                    PossessionsLost = ReadInt(playerJson, "possessionsLost"),
                    GKSaves = ReadNullableInt(playerJson, "gKSaves"),
                    GKCatches = ReadNullableInt(playerJson, "gKCatches"),
                    Score = ReadInt(playerJson, "score"),
                    OverallRating = ReadNullableInt(playerJson, "overallRating")
                });
            }

            await Task.CompletedTask;
        }

        private async Task ReplaceTeamStatsAsync(Match match, MatchDecisionDTO dto)
        {
            _context.PlayerStats.RemoveRange(match.PlayerStats);
            _context.TeamStats.RemoveRange(match.TeamStats);
            await _context.SaveChangesAsync();

            var outcome = dto.Outcome.Trim().ToLowerInvariant();
            var homeScore = dto.HomeScore ?? (outcome == "home_win_by_law" ? 3 : 0);
            var awayScore = dto.AwayScore ?? (outcome == "away_win_by_law" ? 3 : 0);

            match.HomeScore = homeScore;
            match.AwayScore = awayScore;

            _context.TeamStats.Add(new TeamStats { MatchId = match.Id, TeamId = match.HomeTeamId, IsHomeTeam = true, Goals = homeScore, ShotsOnTarget = homeScore, Shots = homeScore });
            _context.TeamStats.Add(new TeamStats { MatchId = match.Id, TeamId = match.AwayTeamId, IsHomeTeam = false, Goals = awayScore, ShotsOnTarget = awayScore, Shots = awayScore });
        }

        private static TeamStats MapTeamStats(JsonElement source, int matchId, int teamId, bool isHome)
        {
            return new TeamStats
            {
                MatchId = matchId,
                TeamId = teamId,
                IsHomeTeam = isHome,
                Passes = ReadInt(source, "passes"),
                KeyPasses = ReadInt(source, "keyPasses"),
                Assists = ReadInt(source, "assists"),
                Shots = ReadInt(source, "shots"),
                ShotsOnTarget = ReadInt(source, "shotsOnTarget"),
                Goals = ReadInt(source, "goals"),
                Tackles = ReadInt(source, "tackles"),
                KeyTackles = ReadInt(source, "keyTackles"),
                Interceptions = ReadInt(source, "interceptions"),
                KeyInterceptions = ReadInt(source, "keyInterceptions"),
                Possession = ReadInt(source, "possession"),
                PossessionsLost = ReadInt(source, "possessionsLost"),
                Fouls = ReadInt(source, "fouls"),
                Offsides = ReadInt(source, "offsides"),
                Handballs = ReadInt(source, "handballs"),
                SetPieceTimeouts = ReadInt(source, "setPieceTimeouts"),
                FreeKicks = ReadInt(source, "freeKicks"),
                Penalties = ReadInt(source, "penalties"),
                GoalKicks = ReadInt(source, "goalKicks"),
                CornerKicks = ReadInt(source, "cornerKicks"),
                ThrowIns = ReadInt(source, "throwIns"),
                YellowCards = ReadInt(source, "yellowCards"),
                RedCards = ReadInt(source, "redCards")
            };
        }

        private static List<List<(Team Home, Team Away)>> BuildRoundRobin(List<Team> seededTeams)
        {
            var teams = seededTeams.ToList();
            var rounds = new List<List<(Team Home, Team Away)>>();
            var secondLegRounds = new List<List<(Team Home, Team Away)>>();

            for (var round = 0; round < teams.Count - 1; round++)
            {
                var pairings = new List<(Team Home, Team Away)>();
                for (var i = 0; i < teams.Count / 2; i++)
                {
                    var home = teams[i];
                    var away = teams[teams.Count - 1 - i];
                    if (round % 2 == 1)
                    {
                        (home, away) = (away, home);
                    }

                    pairings.Add((home, away));
                }

                rounds.Add(pairings);
                secondLegRounds.Add(pairings.Select(pairing => (pairing.Away, pairing.Home)).ToList());

                var first = teams[0];
                var rotating = teams.Skip(1).ToList();
                var last = rotating[^1];
                rotating.RemoveAt(rotating.Count - 1);
                rotating.Insert(0, last);
                teams = new List<Team> { first };
                teams.AddRange(rotating);
            }

            rounds.AddRange(secondLegRounds);
            return rounds;
        }

        private static DateTime NextLeagueKickoffUtc()
        {
            var now = DateTime.UtcNow;
            var baseDate = now.Date.AddDays(((int)DayOfWeek.Thursday - (int)now.DayOfWeek + 7) % 7);
            if (baseDate <= now.Date)
            {
                baseDate = baseDate.AddDays(7);
            }

            return new DateTime(
                baseDate.Year,
                baseDate.Month,
                baseDate.Day,
                WeeklyFixturePattern[0].Hour,
                WeeklyFixturePattern[0].Minute,
                0,
                DateTimeKind.Utc);
        }

        private static List<Match> BuildScheduledMatches(List<List<(Team Home, Team Away)>> rounds, DateTime baseDate)
        {
            var generatedMatches = new List<Match>();
            foreach (var round in rounds.Select((pairings, index) => new { Pairings = pairings, Matchday = index + 1 }))
            {
                var matchdayBaseDate = baseDate.AddDays((round.Matchday - 1) * 7);
                foreach (var pairing in round.Pairings.Select((pairing, slot) => new { pairing.Home, pairing.Away, Slot = slot }))
                {
                    generatedMatches.Add(new Match
                    {
                        HomeTeamId = pairing.Home.Id,
                        AwayTeamId = pairing.Away.Id,
                        Matchday = round.Matchday,
                        Leg = round.Matchday <= 7 ? 1 : 2,
                        MatchDate = BuildFixtureKickoff(matchdayBaseDate, pairing.Slot),
                        Status = MatchStatus.Upcoming
                    });
                }
            }

            return generatedMatches;
        }

        private static DateTime BuildFixtureKickoff(DateTime matchdayBaseDate, int slotIndex)
        {
            var slot = WeeklyFixturePattern[slotIndex % WeeklyFixturePattern.Length];
            return matchdayBaseDate
                .AddDays(slot.DayOffset)
                .AddHours(slot.Hour - WeeklyFixturePattern[0].Hour)
                .AddMinutes(slot.Minute - WeeklyFixturePattern[0].Minute);
        }

        private static DecideFixturesResponseDTO BuildFixturePlanResponse(IEnumerable<Match> matches)
        {
            var materialized = matches
                .OrderBy(match => match.MatchDate)
                .ToList();

            return new DecideFixturesResponseDTO
            {
                MatchCount = materialized.Count,
                Matchdays = materialized.Select(match => match.Matchday).Distinct().Count(),
                CompetitionTimezone = "TR kickoff windows (stored in UTC, shown as CET/CEST and TR on the site)",
                MatchdayDateSpread = "Each matchday now stacks its four fixtures on the same league night using 19:00 to 22:00 Turkish time slots.",
                KickoffSlots = WeeklyFixturePattern.Select(slot => slot.Label).ToList(),
                FirstKickoffUtc = materialized.FirstOrDefault()?.MatchDate,
                LastKickoffUtc = materialized.LastOrDefault()?.MatchDate
            };
        }

        private async Task<User?> GetCurrentUserAsync()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return null;
            }

            return await _context.Users.FirstOrDefaultAsync(user => user.Id == userId);
        }

        private async Task<Dictionary<int, double?>> BuildAverageRatingLookupAsync(List<int> userIds)
        {
            if (userIds.Count == 0)
            {
                return new Dictionary<int, double?>();
            }

            var playerStats = await _context.PlayerStats
                .AsNoTracking()
                .Include(playerStats => playerStats.Match)
                    .ThenInclude(match => match.LineupEntries)
                .Where(playerStats => userIds.Contains(playerStats.UserId))
                .ToListAsync();

            return playerStats
                .Where(playerStats => !IsSubstituteStat(playerStats))
                .GroupBy(playerStats => playerStats.UserId)
                .ToDictionary(
                    group => group.Key,
                    group => PerformanceRating.AveragePlayerStatsOrNull(group));
        }

        private async Task<Dictionary<int, PlayerCardRatings>> BuildPlayerCardRatingLookupAsync(List<int> userIds)
        {
            if (userIds.Count == 0)
            {
                return new Dictionary<int, PlayerCardRatings>();
            }

            var playerStats = await _context.PlayerStats
                .AsNoTracking()
                .Include(playerStats => playerStats.Match)
                    .ThenInclude(match => match.LineupEntries)
                .Where(playerStats => userIds.Contains(playerStats.UserId))
                .ToListAsync();

            return playerStats
                .Where(playerStats => !IsSubstituteStat(playerStats))
                .GroupBy(playerStats => playerStats.UserId)
                .ToDictionary(group => group.Key, group => BuildPlayerCardRatings(group.ToList()));
        }

        private static PlayerCardRatings BuildPlayerCardRatings(List<PlayerStats> stats)
        {
            var matches = Math.Max(1, stats.Count);
            var averageRating = PerformanceRating.AveragePlayerStatsOrNull(stats);
            var averageScore = stats.Count == 0 ? 0 : stats.Average(stat => stat.Score);
            var goalsPerMatch = stats.Sum(stat => stat.Goals) / (double)matches;
            var shotsPerMatch = stats.Sum(stat => stat.Shots) / (double)matches;
            var onTargetPerMatch = stats.Sum(stat => stat.ShotsOnTarget) / (double)matches;
            var assistsPerMatch = stats.Sum(stat => stat.Assists) / (double)matches;
            var passesPerMatch = stats.Sum(stat => stat.Passes) / (double)matches;
            var keyPassesPerMatch = stats.Sum(stat => stat.KeyPasses) / (double)matches;
            var tacklesPerMatch = stats.Sum(stat => stat.Tackles) / (double)matches;
            var keyTacklesPerMatch = stats.Sum(stat => stat.KeyTackles) / (double)matches;
            var interceptionsPerMatch = stats.Sum(stat => stat.Interceptions) / (double)matches;
            var keyInterceptionsPerMatch = stats.Sum(stat => stat.KeyInterceptions) / (double)matches;
            var lossesPerMatch = stats.Sum(stat => stat.PossessionsLost) / (double)matches;
            var savesPerMatch = stats.Sum(stat => stat.GKSaves ?? 0) / (double)matches;
            var catchesPerMatch = stats.Sum(stat => stat.GKCatches ?? 0) / (double)matches;

            var shooting = ScaleCardAttribute(32
                + (goalsPerMatch * 18)
                + (onTargetPerMatch * 8)
                + (shotsPerMatch * 3)
                + Math.Min(averageScore / 55, 12));

            var dribbling = ScaleCardAttribute(34
                + (passesPerMatch * 1.15)
                + (keyPassesPerMatch * 4.5)
                + (assistsPerMatch * 10)
                + Math.Min(averageScore / 45, 16)
                - (lossesPerMatch * 0.2));

            var defence = ScaleCardAttribute(30
                + (tacklesPerMatch * 4.5)
                + (keyTacklesPerMatch * 8)
                + (interceptionsPerMatch * 5)
                + (keyInterceptionsPerMatch * 8)
                + (savesPerMatch * 6)
                + (catchesPerMatch * 4)
                + Math.Min(averageScore / 80, 9));

            return new PlayerCardRatings
            {
                AverageRating = averageRating,
                Overall = averageRating.HasValue ? ScaleCardAttribute(averageRating.Value) : null,
                Shooting = shooting,
                Dribbling = dribbling,
                Defence = defence
            };
        }

        private static int ScaleCardAttribute(double value)
        {
            return (int)Math.Round(Math.Clamp(value, 20, 99));
        }

        private static double? GetCardAverageRating(Dictionary<int, PlayerCardRatings>? cardRatings, int userId)
        {
            return cardRatings?.TryGetValue(userId, out var card) == true ? card.AverageRating : null;
        }

        private static int? GetCardOverallRating(Dictionary<int, PlayerCardRatings>? cardRatings, int userId)
        {
            return cardRatings?.TryGetValue(userId, out var card) == true ? card.Overall : null;
        }

        private static int? GetCardValue(Dictionary<int, PlayerCardRatings>? cardRatings, int userId, Func<PlayerCardRatings, int> selector)
        {
            return cardRatings?.TryGetValue(userId, out var card) == true ? selector(card) : null;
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

        private static int? GetCaptainTeamId(Match match, User? currentUser)
        {
            if (currentUser is null)
            {
                return null;
            }

            if (match.HomeTeam.OwnerId == currentUser.Id)
            {
                return match.HomeTeamId;
            }

            if (match.HomeTeam.CoOwnerId == currentUser.Id)
            {
                return match.HomeTeamId;
            }

            if (match.AwayTeam.OwnerId == currentUser.Id)
            {
                return match.AwayTeamId;
            }

            if (match.AwayTeam.CoOwnerId == currentUser.Id)
            {
                return match.AwayTeamId;
            }

            return null;
        }

        private static MatchSummaryDTO MapMatch(
            Match match,
            User? currentUser,
            List<User>? homeRoster = null,
            List<User>? awayRoster = null,
            Dictionary<int, double?>? averageRatings = null,
            List<User>? editablePlayers = null,
            Dictionary<int, PlayerCardRatings>? cardRatings = null)
        {
            var currentUserTeamId = currentUser?.TeamId;
            var canUploadResult = currentUser is not null && (
                currentUser.IsAdmin
                || match.HomeTeam.OwnerId == currentUser.Id
                || match.AwayTeam.OwnerId == currentUser.Id);
            var canDeleteResult = currentUser is not null && (
                currentUser.IsAdmin
                || match.HomeTeam.OwnerId == currentUser.Id
                || match.AwayTeam.OwnerId == currentUser.Id);
            var isCurrentUserMatch = currentUserTeamId.HasValue
                && (match.HomeTeamId == currentUserTeamId || match.AwayTeamId == currentUserTeamId);
            var startsSoon = isCurrentUserMatch
                && match.Status == MatchStatus.Upcoming
                && match.MatchDate > DateTime.UtcNow
                && match.MatchDate <= DateTime.UtcNow.AddMinutes(30);
            var editableLineupTeamId = GetCaptainTeamId(match, currentUser);
            var homeLineup = BuildTeamLineup(match, true, homeRoster, averageRatings, cardRatings);
            var awayLineup = BuildTeamLineup(match, false, awayRoster, averageRatings, cardRatings);
            var canAdminOverrideLineup = currentUser?.IsAdmin == true && match.ResultMode == MatchResultMode.Pending && match.Status != MatchStatus.Finished;
            var adminLineupTeams = canAdminOverrideLineup
                ? BuildAdminLineupTeams(match, homeRoster, awayRoster)
                : new List<AdminEditableLineupTeamDTO>();

            return new MatchSummaryDTO
            {
                Id = match.Id,
                Matchday = match.Matchday,
                Leg = match.Leg,
                MatchDate = match.MatchDate,
                Status = match.Status,
                IsPostponed = match.IsPostponed,
                OriginalMatchDate = match.OriginalMatchDate,
                HomeScore = match.HomeScore,
                AwayScore = match.AwayScore,
                ResultMode = match.ResultMode,
                ResultReason = match.ResultReason,
                ResultSource = match.ResultSource,
                HomeTeam = MapTeam(match.HomeTeam),
                AwayTeam = MapTeam(match.AwayTeam),
                GoalEvents = BuildGoalEvents(match),
                TeamStats = match.TeamStats.Select(teamStats => new TeamStatsDTO
                {
                    TeamId = teamStats.TeamId,
                    Goals = teamStats.Goals,
                    GoalsScored = teamStats.Goals
                }).ToList(),
                PlayerStats = match.PlayerStats.Select(playerStats => new PlayerStatsDTO
                {
                    Id = playerStats.Id,
                    UserId = playerStats.UserId,
                    Username = playerStats.User.Username,
                    AvatarURL = playerStats.User.AvatarURL,
                    CardImageURL = playerStats.User.CardImageURL,
                    Position = playerStats.Position,
                    AverageRating = GetCardAverageRating(cardRatings, playerStats.UserId),
                    CardOverallRating = GetCardOverallRating(cardRatings, playerStats.UserId),
                    CardShooting = GetCardValue(cardRatings, playerStats.UserId, card => card.Shooting),
                    CardDribbling = GetCardValue(cardRatings, playerStats.UserId, card => card.Dribbling),
                    CardDefence = GetCardValue(cardRatings, playerStats.UserId, card => card.Defence),
                    Goals = playerStats.Goals,
                    Assists = playerStats.Assists,
                    Passes = playerStats.Passes,
                    KeyPasses = playerStats.KeyPasses,
                    Shots = playerStats.Shots,
                    ShotsOnTarget = playerStats.ShotsOnTarget,
                    Tackles = playerStats.Tackles,
                    KeyTackles = playerStats.KeyTackles,
                    Interceptions = playerStats.Interceptions,
                    KeyInterceptions = playerStats.KeyInterceptions,
                    PossessionsLost = playerStats.PossessionsLost,
                    GoalkeeperSaves = playerStats.GKSaves ?? 0,
                    GoalkeeperCatches = playerStats.GKCatches ?? 0,
                    Score = playerStats.Score,
                    OverallRating = (int)Math.Round(PerformanceRating.FromStats(playerStats)),
                    IsHomeTeam = playerStats.IsHomeTeam
                }).ToList(),
                IsCurrentUserMatch = isCurrentUserMatch,
                StartsWithinThirtyMinutes = startsSoon,
                CanManageResult = canUploadResult || canDeleteResult,
                CanUploadResult = canUploadResult,
                CanDeleteResult = canDeleteResult,
                HasUploadedResult = match.ResultMode == MatchResultMode.UploadedStats && match.PlayerStats.Count > 0,
                HomeLineup = homeLineup,
                AwayLineup = awayLineup,
                EditableLineupTeamId = editableLineupTeamId,
                EditableLineupTeamName = editableLineupTeamId == match.HomeTeamId ? match.HomeTeam.TeamName
                    : editableLineupTeamId == match.AwayTeamId ? match.AwayTeam.TeamName
                    : string.Empty,
                EditableLineupPlayers = (editablePlayers ?? new List<User>())
                    .OrderBy(player => player.Username)
                    .Select(player => new TeamMemberDTO
                    {
                        Id = player.Id,
                        Username = player.Username,
                        PSOID = player.PSOID,
                        AvatarURL = player.AvatarURL,
                        IsAdmin = player.IsAdmin,
                        IsOwner = player.Id == (editableLineupTeamId == match.HomeTeamId ? match.HomeTeam.OwnerId : match.AwayTeam.OwnerId),
                        IsCoOwner = player.Id == (editableLineupTeamId == match.HomeTeamId ? match.HomeTeam.CoOwnerId : match.AwayTeam.CoOwnerId)
                    })
                    .ToList(),
                CanAdminOverrideLineup = canAdminOverrideLineup,
                AdminEditableLineupTeams = adminLineupTeams
            };
        }

        private static List<AdminEditableLineupTeamDTO> BuildAdminLineupTeams(
            Match match,
            List<User>? homeRoster,
            List<User>? awayRoster)
        {
            return
            [
                new AdminEditableLineupTeamDTO
                {
                    TeamId = match.HomeTeamId,
                    TeamName = match.HomeTeam.TeamName,
                    Players = MapEditablePlayers(homeRoster, match.HomeTeam.OwnerId, match.HomeTeam.CoOwnerId)
                },
                new AdminEditableLineupTeamDTO
                {
                    TeamId = match.AwayTeamId,
                    TeamName = match.AwayTeam.TeamName,
                    Players = MapEditablePlayers(awayRoster, match.AwayTeam.OwnerId, match.AwayTeam.CoOwnerId)
                }
            ];
        }

        private static List<TeamMemberDTO> MapEditablePlayers(List<User>? roster, int ownerId, int? coOwnerId)
        {
            return (roster ?? new List<User>())
                .OrderBy(player => player.Username)
                .Select(player => new TeamMemberDTO
                {
                    Id = player.Id,
                    Username = player.Username,
                    PSOID = player.PSOID,
                    AvatarURL = player.AvatarURL,
                    IsAdmin = player.IsAdmin,
                    IsOwner = player.Id == ownerId,
                    IsCoOwner = player.Id == coOwnerId
                })
                .ToList();
        }

        private static MatchTeamLineupDTO BuildTeamLineup(
            Match match,
            bool isHomeTeam,
            List<User>? roster,
            Dictionary<int, double?>? averageRatings,
            Dictionary<int, PlayerCardRatings>? cardRatings)
        {
            var teamId = isHomeTeam ? match.HomeTeamId : match.AwayTeamId;
            var teamName = isHomeTeam ? match.HomeTeam.TeamName : match.AwayTeam.TeamName;

            if (match.PlayerStats.Count > 0)
            {
                var teamPlayers = match.PlayerStats
                    .Where(playerStats => playerStats.IsHomeTeam == isHomeTeam)
                    .ToList();

                var usedIds = new HashSet<int>();
                var starters = new List<MatchLineupPlayerDTO>();
                foreach (var position in LineupPositions)
                {
                    var starter = teamPlayers.FirstOrDefault(player => !usedIds.Contains(player.UserId) && string.Equals(player.Position, position, StringComparison.OrdinalIgnoreCase))
                        ?? teamPlayers.FirstOrDefault(player => !usedIds.Contains(player.UserId));
                    if (starter is null)
                    {
                        continue;
                    }

                    usedIds.Add(starter.UserId);
                    starters.Add(new MatchLineupPlayerDTO
                    {
                        UserId = starter.UserId,
                        Username = starter.User.Username,
                        AvatarURL = starter.User.AvatarURL,
                        CardImageURL = starter.User.CardImageURL,
                        PSOID = starter.User.PSOID,
                        Position = string.IsNullOrWhiteSpace(starter.Position) ? position : starter.Position.ToUpperInvariant(),
                        AverageRating = GetCardAverageRating(cardRatings, starter.UserId) ?? PerformanceRating.FromStats(starter),
                        CardOverallRating = GetCardOverallRating(cardRatings, starter.UserId),
                        CardShooting = GetCardValue(cardRatings, starter.UserId, card => card.Shooting),
                        CardDribbling = GetCardValue(cardRatings, starter.UserId, card => card.Dribbling),
                        CardDefence = GetCardValue(cardRatings, starter.UserId, card => card.Defence)
                    });
                }

                var subs = teamPlayers
                    .Where(player => !usedIds.Contains(player.UserId))
                    .Take(BenchPositions.Length)
                    .Select(player => new MatchLineupPlayerDTO
                    {
                        UserId = player.UserId,
                        Username = player.User.Username,
                        AvatarURL = player.User.AvatarURL,
                        CardImageURL = player.User.CardImageURL,
                        PSOID = player.User.PSOID,
                        Position = string.IsNullOrWhiteSpace(player.Position) ? "SUB" : player.Position.ToUpperInvariant(),
                        AverageRating = GetCardAverageRating(cardRatings, player.UserId) ?? PerformanceRating.FromStats(player),
                        CardOverallRating = GetCardOverallRating(cardRatings, player.UserId),
                        CardShooting = GetCardValue(cardRatings, player.UserId, card => card.Shooting),
                        CardDribbling = GetCardValue(cardRatings, player.UserId, card => card.Dribbling),
                        CardDefence = GetCardValue(cardRatings, player.UserId, card => card.Defence)
                    })
                    .ToList();

                return new MatchTeamLineupDTO
                {
                    TeamId = teamId,
                    TeamName = teamName,
                    IsConfigured = starters.Count > 0,
                    Starters = starters,
                    Subs = subs
                };
            }

            var storedEntries = match.LineupEntries
                .Where(entry => entry.TeamId == teamId)
                .ToList();

            var starterEntries = storedEntries
                .Where(entry => LineupPositions.Contains(entry.Position.ToUpperInvariant()))
                .OrderBy(entry => Array.IndexOf(LineupPositions, entry.Position.ToUpperInvariant()))
                .ToList();

            var benchEntries = storedEntries
                .Where(entry => BenchPositions.Contains(entry.Position.ToUpperInvariant()))
                .OrderBy(entry => Array.IndexOf(BenchPositions, entry.Position.ToUpperInvariant()))
                .ToList();

            var selectedIds = storedEntries.Select(entry => entry.UserId).ToHashSet();
            var startersFromEntries = starterEntries
                .Select(entry => new MatchLineupPlayerDTO
                {
                    UserId = entry.UserId,
                    Username = entry.User.Username,
                    AvatarURL = entry.User.AvatarURL,
                    CardImageURL = entry.User.CardImageURL,
                    PSOID = entry.User.PSOID,
                    Position = entry.Position.ToUpperInvariant(),
                    AverageRating = GetCardAverageRating(cardRatings, entry.UserId) ?? (averageRatings?.TryGetValue(entry.UserId, out var rating) == true ? rating : null),
                    CardOverallRating = GetCardOverallRating(cardRatings, entry.UserId),
                    CardShooting = GetCardValue(cardRatings, entry.UserId, card => card.Shooting),
                    CardDribbling = GetCardValue(cardRatings, entry.UserId, card => card.Dribbling),
                    CardDefence = GetCardValue(cardRatings, entry.UserId, card => card.Defence)
                })
                .ToList();

            var subsFromEntries = benchEntries
                .Select(entry => new MatchLineupPlayerDTO
                {
                    UserId = entry.UserId,
                    Username = entry.User.Username,
                    AvatarURL = entry.User.AvatarURL,
                    CardImageURL = entry.User.CardImageURL,
                    PSOID = entry.User.PSOID,
                    Position = entry.Position.ToUpperInvariant(),
                    AverageRating = GetCardAverageRating(cardRatings, entry.UserId) ?? (averageRatings?.TryGetValue(entry.UserId, out var rating) == true ? rating : null),
                    CardOverallRating = GetCardOverallRating(cardRatings, entry.UserId),
                    CardShooting = GetCardValue(cardRatings, entry.UserId, card => card.Shooting),
                    CardDribbling = GetCardValue(cardRatings, entry.UserId, card => card.Dribbling),
                    CardDefence = GetCardValue(cardRatings, entry.UserId, card => card.Defence)
                })
                .ToList();

            return new MatchTeamLineupDTO
            {
                TeamId = teamId,
                TeamName = teamName,
                IsConfigured = startersFromEntries.Count == LineupPositions.Length,
                Starters = startersFromEntries,
                Subs = subsFromEntries
            };
        }

        private static List<MatchGoalEventDTO> BuildGoalEvents(Match match)
        {
            var scorers = match.PlayerStats
                .Where(playerStats => playerStats.Goals > 0)
                .SelectMany(playerStats => Enumerable.Range(0, playerStats.Goals).Select(_ => new
                {
                    playerStats.UserId,
                    PlayerName = playerStats.User.Username,
                    TeamName = playerStats.IsHomeTeam ? match.HomeTeam.TeamName : match.AwayTeam.TeamName,
                    playerStats.IsHomeTeam
                }))
                .ToList();

            if (scorers.Count == 0)
            {
                return new List<MatchGoalEventDTO>();
            }

            var minuteStep = Math.Max(6, 90 / (scorers.Count + 1));
            return scorers.Select((scorer, index) => new MatchGoalEventDTO
            {
                Minute = Math.Min(90, 8 + (index * minuteStep)),
                UserId = scorer.UserId,
                PlayerName = scorer.PlayerName,
                TeamName = scorer.TeamName,
                IsHomeTeam = scorer.IsHomeTeam
            }).ToList();
        }

        private static MatchTeamSummaryDTO MapTeam(Team team)
        {
            return new MatchTeamSummaryDTO
            {
                Id = team.Id,
                TeamName = team.TeamName,
                TeamLogo = team.TeamLogo,
                DiscordRoleId = team.DiscordRoleId,
                Division = team.Division,
                Captain = new TeamOwnerDTO
                {
                    Id = team.Owner.Id,
                    Username = team.Owner.Username,
                    PSOID = team.Owner.PSOID,
                    AvatarURL = team.Owner.AvatarURL,
                    IsAdmin = team.Owner.IsAdmin
                }
            };
        }

        private static bool NamesMatch(string? left, string? right)
        {
            return string.Equals(left?.Trim(), right?.Trim(), StringComparison.OrdinalIgnoreCase);
        }

        private static int ReadInt(JsonElement source, string propertyName)
        {
            return source.TryGetProperty(propertyName, out var property) && property.TryGetInt32(out var value)
                ? value
                : 0;
        }

        private static int? ReadNullableInt(JsonElement source, string propertyName)
        {
            return source.TryGetProperty(propertyName, out var property) && property.TryGetInt32(out var value)
                ? value
                : null;
        }

        private static string ReadString(JsonElement source, string propertyName)
        {
            return source.TryGetProperty(propertyName, out var property)
                ? property.GetString() ?? string.Empty
                : string.Empty;
        }

        private static string NormalizeUploadedPosition(string rawPosition)
        {
            var trimmed = rawPosition.Trim().ToUpperInvariant();
            if (string.IsNullOrWhiteSpace(trimmed))
            {
                return string.Empty;
            }

            return System.Text.RegularExpressions.Regex.Replace(trimmed, @"\s+", string.Empty);
        }

        private static bool IsJsonNumber(JsonElement value)
        {
            if (value.ValueKind == JsonValueKind.Number)
            {
                return true;
            }

            return value.ValueKind == JsonValueKind.String
                && int.TryParse(value.GetString(), out _);
        }

        private class PlayerCardRatings
        {
            public double? AverageRating { get; set; }
            public int? Overall { get; set; }
            public int Shooting { get; set; }
            public int Dribbling { get; set; }
            public int Defence { get; set; }
        }
    }
}
