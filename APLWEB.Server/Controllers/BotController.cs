using System.Text.RegularExpressions;
using APLWEB.Server.Data;
using APLWEB.Server.Models;
using APLWEB.Server.Utilities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/bot")]
    public class BotController : ControllerBase
    {
        private static readonly string[] LineupPositions = ["LW", "RW", "CM", "LB", "RB", "GK"];
        private static readonly string[] BenchPositions = ["SUB1", "SUB2", "SUB3"];
        private readonly AppDbContext _context;
        private readonly IConfiguration _config;
        private readonly IWebHostEnvironment _environment;

        public BotController(AppDbContext context, IConfiguration config, IWebHostEnvironment environment)
        {
            _context = context;
            _config = config;
            _environment = environment;
        }

        [HttpGet("transfers")]
        public async Task<ActionResult<IEnumerable<TransferResponseDTO>>> GetTransfers([FromQuery] int? afterId)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var query = _context.Transfers
                .AsNoTracking()
                .Include(t => t.User)
                .Include(t => t.FromTeam)
                .Include(t => t.ToTeam)
                .AsQueryable();

            if (afterId.HasValue)
            {
                query = query.Where(transfer => transfer.Id > afterId.Value);
            }

            var transfers = await query
                .OrderBy(transfer => transfer.Id)
                .Take(100)
                .ToListAsync();

            return Ok(transfers.Select(MapTransfer));
        }

        [HttpGet("fixtures")]
        public async Task<ActionResult<IEnumerable<BotFixtureDTO>>> GetFixtures([FromQuery] int days = 14)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var now = DateTime.UtcNow;
            var maxDate = now.AddDays(Math.Clamp(days, 1, 30));

            var fixtures = await _context.Matches
                .AsNoTracking()
                .Include(match => match.HomeTeam).ThenInclude(team => team.Owner)
                .Include(match => match.AwayTeam).ThenInclude(team => team.Owner)
                .Include(match => match.PlayerStats)
                    .ThenInclude(playerStats => playerStats.User)
                .Where(match => match.MatchDate >= now && match.MatchDate <= maxDate)
                .OrderBy(match => match.MatchDate)
                .ToListAsync();

            return Ok(fixtures.Select(match => new BotFixtureDTO
            {
                Id = match.Id,
                Matchday = match.Matchday,
                MatchDate = match.MatchDate,
                HomeTeamName = match.HomeTeam.TeamName,
                HomeTeamLogo = match.HomeTeam.TeamLogo,
                HomeTeamRoleId = match.HomeTeam.DiscordRoleId,
                AwayTeamName = match.AwayTeam.TeamName,
                AwayTeamLogo = match.AwayTeam.TeamLogo,
                AwayTeamRoleId = match.AwayTeam.DiscordRoleId,
                HomeCaptainPsoid = match.HomeTeam.Owner.PSOID,
                AwayCaptainPsoid = match.AwayTeam.Owner.PSOID,
                Status = match.Status,
                HomeScore = match.HomeScore,
                AwayScore = match.AwayScore,
                IsPostponed = match.IsPostponed,
                ResultMode = match.ResultMode.ToString(),
                ResultReason = match.ResultReason ?? string.Empty,
                GoalEvents = BuildGoalEvents(match)
            }));
        }

        [HttpGet("matches/feed")]
        public async Task<ActionResult<IEnumerable<BotFixtureDTO>>> GetMatchFeed([FromQuery] int daysPast = 2, [FromQuery] int daysAhead = 7)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var now = DateTime.UtcNow;
            var startDate = now.AddDays(-Math.Clamp(daysPast, 0, 14));
            var endDate = now.AddDays(Math.Clamp(daysAhead, 1, 21));

            var matches = await _context.Matches
                .AsNoTracking()
                .Include(match => match.HomeTeam).ThenInclude(team => team.Owner)
                .Include(match => match.AwayTeam).ThenInclude(team => team.Owner)
                .Include(match => match.PlayerStats)
                    .ThenInclude(playerStats => playerStats.User)
                .Where(match => match.MatchDate >= startDate && match.MatchDate <= endDate)
                .OrderBy(match => match.MatchDate)
                .ToListAsync();

            return Ok(matches.Select(match => new BotFixtureDTO
            {
                Id = match.Id,
                Matchday = match.Matchday,
                MatchDate = match.MatchDate,
                HomeTeamName = match.HomeTeam.TeamName,
                HomeTeamLogo = match.HomeTeam.TeamLogo,
                HomeTeamRoleId = match.HomeTeam.DiscordRoleId,
                AwayTeamName = match.AwayTeam.TeamName,
                AwayTeamLogo = match.AwayTeam.TeamLogo,
                AwayTeamRoleId = match.AwayTeam.DiscordRoleId,
                HomeCaptainPsoid = match.HomeTeam.Owner.PSOID,
                AwayCaptainPsoid = match.AwayTeam.Owner.PSOID,
                Status = match.Status,
                HomeScore = match.HomeScore,
                AwayScore = match.AwayScore,
                IsPostponed = match.IsPostponed,
                ResultMode = match.ResultMode.ToString(),
                ResultReason = match.ResultReason ?? string.Empty,
                GoalEvents = BuildGoalEvents(match)
            }));
        }

        [HttpGet("standings")]
        public async Task<ActionResult<StandingsResponseDTO>> GetStandings()
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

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
                .Where(playerStats => playerStats.Match.Status == MatchStatus.Finished)
                .ToListAsync();

            return Ok(new StandingsResponseDTO
            {
                Leaderboards = BuildLeaderboards(playerStats),
                Tables = BuildDivisionTables(teams, finishedMatches)
            });
        }

        [HttpGet("users/search")]
        public async Task<ActionResult<BotUserLookupDTO>> SearchUser([FromQuery] string query)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var users = await _context.Users
                .AsNoTracking()
                .Include(user => user.Team)
                .ToListAsync();

            var matchedUser = FindBestUser(users, query);
            if (matchedUser is null)
            {
                return NotFound(new { message = "User was not found." });
            }

            var stats = await _context.PlayerStats
                .AsNoTracking()
                .Where(playerStats => playerStats.UserId == matchedUser.Id)
                .ToListAsync();

            return Ok(new BotUserLookupDTO
            {
                Id = matchedUser.Id,
                Username = matchedUser.Username,
                PSOID = matchedUser.PSOID,
                AvatarURL = matchedUser.AvatarURL,
                TeamName = matchedUser.Team?.TeamName,
                TeamLogo = matchedUser.Team?.TeamLogo,
                Division = matchedUser.Team?.Division.ToString(),
                IsAdmin = matchedUser.IsAdmin,
                DiscordLinked = !string.IsNullOrWhiteSpace(matchedUser.DiscordId),
                AverageRating = PerformanceRating.AveragePlayerStatsOrNull(stats),
                MatchesPlayed = stats.Count,
                Goals = stats.Sum(item => item.Goals),
                Assists = stats.Sum(item => item.Assists),
                Saves = stats.Sum(item => item.GKSaves ?? 0)
            });
        }

        [HttpGet("teams/search")]
        public async Task<ActionResult<BotTeamLookupDTO>> SearchTeam([FromQuery] string query)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var teams = await _context.Teams
                .AsNoTracking()
                .Include(team => team.Owner)
                .OrderBy(team => team.TeamName)
                .ToListAsync();

            var team = FindBestTeam(teams, query);
            if (team is null)
            {
                return NotFound(new { message = "Team was not found." });
            }

            var membersCount = await _context.Users.CountAsync(user => user.TeamId == team.Id);
            var row = await BuildTeamLookupRowAsync(team);

            return Ok(new BotTeamLookupDTO
            {
                Id = team.Id,
                TeamName = team.TeamName,
                TeamLogo = team.TeamLogo,
                DiscordRoleId = team.DiscordRoleId,
                Division = team.Division.ToString(),
                CaptainName = team.Owner.Username,
                CaptainPsoid = team.Owner.PSOID,
                MembersCount = membersCount,
                Played = row.Played,
                Wins = row.Wins,
                Draws = row.Draws,
                Losses = row.Losses,
                GoalsFor = row.GoalsFor,
                GoalsAgainst = row.GoalsAgainst,
                GoalDifference = row.GoalDifference,
                Points = row.Points
            });
        }

        [HttpGet("next-match")]
        public async Task<ActionResult<BotNextMatchDTO>> GetNextMatch([FromQuery] string discordUserId)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var user = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(existing => existing.DiscordId == discordUserId);

            if (user is null || !user.TeamId.HasValue)
            {
                return NotFound(new { message = "No linked league account with an upcoming match was found for this Discord user." });
            }

            var start = DateTime.UtcNow.Date;
            var end = start.AddDays(7);

            var match = await _context.Matches
                .AsNoTracking()
                .Include(existing => existing.HomeTeam)
                .Include(existing => existing.AwayTeam)
                .Where(existing =>
                    existing.Status == MatchStatus.Upcoming
                    && existing.MatchDate >= start
                    && existing.MatchDate < end
                    && (existing.HomeTeamId == user.TeamId.Value || existing.AwayTeamId == user.TeamId.Value))
                .OrderBy(existing => existing.MatchDate)
                .FirstOrDefaultAsync();

            if (match is null)
            {
                return NotFound(new { message = "No upcoming match this week." });
            }

            var isHomeTeam = match.HomeTeamId == user.TeamId.Value;
            return Ok(new BotNextMatchDTO
            {
                UserId = user.Id,
                Username = user.Username,
                DiscordId = discordUserId,
                MatchId = match.Id,
                MatchDate = match.MatchDate,
                TeamName = isHomeTeam ? match.HomeTeam.TeamName : match.AwayTeam.TeamName,
                OpponentName = isHomeTeam ? match.AwayTeam.TeamName : match.HomeTeam.TeamName,
                IsHomeTeam = isHomeTeam,
                Matchday = match.Matchday
            });
        }

        [HttpPost("users/link")]
        public async Task<ActionResult<BotDiscordLinkResponseDTO>> LinkDiscord(BotDiscordLinkRequestDTO dto)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var psoid = (dto.Psoid ?? string.Empty).Trim();
            var discordUserId = (dto.DiscordUserId ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(psoid) || string.IsNullOrWhiteSpace(discordUserId))
            {
                return BadRequest(new { message = "PSO ID and Discord user ID are required." });
            }

            var normalizedPsoid = psoid.ToLower();
            var user = await _context.Users
                .Include(existing => existing.Team)
                .FirstOrDefaultAsync(existing => existing.PSOID.ToLower() == normalizedPsoid);

            if (user is null)
            {
                return NotFound(new { message = "No league account was found with that PSO ID." });
            }

            var linkedElsewhere = await _context.Users
                .AnyAsync(existing => existing.Id != user.Id && existing.DiscordId == discordUserId);
            if (linkedElsewhere)
            {
                return BadRequest(new { message = "This Discord account is already linked to another league account." });
            }

            user.DiscordId = discordUserId;
            user.DiscordUsername = (dto.DiscordUsername ?? string.Empty).Trim();
            user.DiscordAvatarUrl = (dto.DiscordAvatarUrl ?? string.Empty).Trim();
            if (!string.IsNullOrWhiteSpace(user.DiscordAvatarUrl))
            {
                user.AvatarURL = user.DiscordAvatarUrl;
            }

            await _context.SaveChangesAsync();

            var allRoleIds = await GetAllTeamRoleIdsAsync();
            return Ok(new BotDiscordLinkResponseDTO
            {
                UserId = user.Id,
                Username = user.Username,
                Psoid = user.PSOID,
                DiscordUserId = user.DiscordId,
                DiscordAvatarUrl = user.DiscordAvatarUrl,
                TeamName = user.Team?.TeamName,
                TeamRoleId = user.Team?.DiscordRoleId,
                AllTeamRoleIds = allRoleIds
            });
        }

        [HttpPut("users/photo")]
        public async Task<ActionResult<BotCardPhotoResponseDTO>> SetCardPhoto(BotCardPhotoRequestDTO dto)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var discordUserId = (dto.DiscordUserId ?? string.Empty).Trim();
            var cardImageUrl = (dto.CardImageURL ?? string.Empty).Trim();
            var cardImageBase64 = (dto.CardImageBase64 ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(discordUserId))
            {
                return BadRequest(new { message = "Discord user ID is required." });
            }

            if (string.IsNullOrWhiteSpace(cardImageUrl) && string.IsNullOrWhiteSpace(cardImageBase64))
            {
                return BadRequest(new { message = "Card image is required." });
            }

            if (!string.IsNullOrWhiteSpace(cardImageUrl)
                && (!Uri.TryCreate(cardImageUrl, UriKind.Absolute, out var parsedCardImageUrl)
                    || parsedCardImageUrl.Scheme is not ("http" or "https")))
            {
                return BadRequest(new { message = "Card image must be a valid http or https URL." });
            }

            var user = await _context.Users
                .FirstOrDefaultAsync(existing => existing.DiscordId == discordUserId);

            if (user is null)
            {
                return NotFound(new { message = "Use /link first so I know which league account owns this card." });
            }

            if (!string.IsNullOrWhiteSpace(cardImageBase64))
            {
                var savedUrl = await SaveCardPhotoAsync(user.Id, dto.FileName, dto.ContentType, cardImageBase64);
                if (savedUrl is null)
                {
                    return BadRequest(new { message = "Upload a valid PNG, JPG, WEBP, or GIF image under 5 MB." });
                }

                cardImageUrl = savedUrl;
            }

            user.CardImageURL = cardImageUrl;
            await _context.SaveChangesAsync();

            return Ok(new BotCardPhotoResponseDTO
            {
                UserId = user.Id,
                Username = user.Username,
                Psoid = user.PSOID,
                CardImageURL = user.CardImageURL
            });
        }

        [HttpGet("users/card-photos/{fileName}")]
        public IActionResult GetCardPhoto(string fileName)
        {
            var safeFileName = Path.GetFileName(fileName ?? string.Empty);
            if (string.IsNullOrWhiteSpace(safeFileName) || safeFileName != fileName)
            {
                return BadRequest();
            }

            var filePath = Path.Combine(GetCardPhotoStoragePath(), safeFileName);
            if (!System.IO.File.Exists(filePath))
            {
                return NotFound();
            }

            return PhysicalFile(filePath, GetCardPhotoContentType(Path.GetExtension(safeFileName)));
        }

        [HttpGet("team-roles")]
        public async Task<ActionResult<IEnumerable<BotTeamRoleDTO>>> GetTeamRoles()
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var teams = await _context.Teams
                .AsNoTracking()
                .OrderBy(team => team.TeamName)
                .Select(team => new BotTeamRoleDTO
                {
                    TeamId = team.Id,
                    TeamName = team.TeamName,
                    TeamLogo = team.TeamLogo,
                    DiscordRoleId = team.DiscordRoleId
                })
                .ToListAsync();

            return Ok(teams);
        }

        [HttpPost("team-role")]
        public async Task<ActionResult<BotTeamRoleDTO>> SetTeamRole(BotTeamRoleSetRequestDTO dto)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var teams = await _context.Teams
                .OrderBy(team => team.TeamName)
                .ToListAsync();

            var team = FindBestTeam(teams, dto.TeamName);
            if (team is null)
            {
                return NotFound(new { message = "Team was not found." });
            }

            team.DiscordRoleId = NormalizeRoleId(dto.RoleId);
            await _context.SaveChangesAsync();

            return Ok(new BotTeamRoleDTO
            {
                TeamId = team.Id,
                TeamName = team.TeamName,
                TeamLogo = team.TeamLogo,
                DiscordRoleId = team.DiscordRoleId
            });
        }

        [HttpGet("users/role-sync")]
        public async Task<ActionResult<BotRoleSyncDTO>> GetRoleSync([FromQuery] string discordUserId)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var user = await _context.Users
                .AsNoTracking()
                .Include(existing => existing.Team)
                .FirstOrDefaultAsync(existing => existing.DiscordId == discordUserId);

            if (user is null)
            {
                return NotFound(new { message = "No linked league account was found for this Discord user." });
            }

            return Ok(new BotRoleSyncDTO
            {
                UserId = user.Id,
                Username = user.Username,
                DiscordUserId = user.DiscordId,
                TeamId = user.TeamId,
                TeamName = user.Team?.TeamName,
                TeamRoleId = user.Team?.DiscordRoleId,
                AllTeamRoleIds = await GetAllTeamRoleIdsAsync()
            });
        }

        [HttpPut("matches/{id:int}/lineup")]
        public async Task<ActionResult<BotMatchLineupResponseDTO>> SetMatchLineup(int id, BotMatchLineupRequestDTO dto)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var discordUserId = (dto.DiscordUserId ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(discordUserId))
            {
                return BadRequest(new { message = "Discord user ID is required." });
            }

            var user = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(existing => existing.DiscordId == discordUserId);

            if (user is null)
            {
                return NotFound(new { message = "Use /link first so I know which league account is yours." });
            }

            var match = await LoadLineupMatchAsync(id);
            if (match is null)
            {
                return NotFound(new { message = "Match was not found." });
            }

            var teamId = GetManagedTeamId(match, user);
            if (!teamId.HasValue)
            {
                return BadRequest(new { message = "This is not your team or this match is not yours." });
            }

            var validationMessage = ValidateLineupMatch(match, enforceWeekWindow: true, enforceThirtyMinuteWindow: true);
            if (validationMessage is not null)
            {
                return BadRequest(new { message = validationMessage });
            }

            return await SaveBotLineupAsync(match, teamId.Value, dto.Starters, dto.Subs);
        }

        [HttpPut("matches/{id:int}/lineup/admin")]
        public async Task<ActionResult<BotMatchLineupResponseDTO>> SetAdminMatchLineup(int id, BotAdminMatchLineupRequestDTO dto)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var discordUserId = (dto.DiscordUserId ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(discordUserId))
            {
                return BadRequest(new { message = "Discord user ID is required." });
            }

            var adminUser = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(existing => existing.DiscordId == discordUserId);

            if (adminUser is null)
            {
                return NotFound(new { message = "Use /link first so I know which league account is yours." });
            }

            if (!adminUser.IsAdmin)
            {
                return Forbid();
            }

            var match = await LoadLineupMatchAsync(id);
            if (match is null)
            {
                return NotFound(new { message = "Match was not found." });
            }

            var validationMessage = ValidateLineupMatch(match, enforceWeekWindow: false, enforceThirtyMinuteWindow: false);
            if (validationMessage is not null)
            {
                return BadRequest(new { message = validationMessage });
            }

            var team = ResolveMatchTeam(match, dto.TeamQuery);
            if (team is null)
            {
                return BadRequest(new { message = "Team must match either the home side or away side for this fixture." });
            }

            return await SaveBotLineupAsync(match, team.Id, dto.Starters, dto.Subs);
        }

        [HttpPost("matches/{id:int}/result")]
        public async Task<ActionResult<BotMatchResultResponseDTO>> SetMatchResult(int id, BotMatchResultRequestDTO dto)
        {
            if (!HasValidBotKey())
            {
                return Unauthorized();
            }

            var discordUserId = (dto.DiscordUserId ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(discordUserId))
            {
                return BadRequest(new { message = "Discord user ID is required." });
            }

            var adminUser = await _context.Users.FirstOrDefaultAsync(existing => existing.DiscordId == discordUserId);
            if (adminUser is null)
            {
                return NotFound(new { message = "Use /link first so I know which league account is yours." });
            }

            if (!adminUser.IsAdmin)
            {
                return Forbid();
            }

            var match = await _context.Matches
                .Include(existing => existing.HomeTeam).ThenInclude(team => team.Owner)
                .Include(existing => existing.HomeTeam).ThenInclude(team => team.CoOwner)
                .Include(existing => existing.AwayTeam).ThenInclude(team => team.Owner)
                .Include(existing => existing.AwayTeam).ThenInclude(team => team.CoOwner)
                .FirstOrDefaultAsync(existing => existing.Id == id);

            if (match is null)
            {
                return NotFound(new { message = "Match was not found." });
            }

            var outcome = NormalizeOutcome(dto.Outcome);
            if (outcome is null)
            {
                return BadRequest(new { message = "Outcome must be played, home_win_by_law, away_win_by_law, or admin_decision." });
            }

            var decision = new MatchDecisionDTO
            {
                Outcome = outcome,
                Reason = (dto.Reason ?? string.Empty).Trim(),
                HomeScore = dto.HomeScore,
                AwayScore = dto.AwayScore
            };
            
            await ReplaceTeamStatsAsync(match, decision);
            match.Status = MatchStatus.Finished;
            match.ResultSource = "Discord Admin";
            match.ResultReason = decision.Reason;
            match.ResultMode = outcome switch
            {
                "home_win_by_law" => MatchResultMode.HomeWinByLaw,
                "away_win_by_law" => MatchResultMode.AwayWinByLaw,
                _ => MatchResultMode.AdminDecision
            };

            await _context.SaveChangesAsync();

            return Ok(new BotMatchResultResponseDTO
            {
                MatchId = match.Id,
                HomeTeamName = match.HomeTeam.TeamName,
                AwayTeamName = match.AwayTeam.TeamName,
                HomeScore = match.HomeScore ?? 0,
                AwayScore = match.AwayScore ?? 0,
                Outcome = outcome,
                Reason = match.ResultReason
            });
        }

        private async Task<ActionResult<BotMatchLineupResponseDTO>> SaveBotLineupAsync(Models.Match match, int teamId, List<BotMatchLineupAssignmentDTO>? startersInput, List<BotMatchLineupAssignmentDTO>? subsInput)
        {
            var starters = startersInput ?? new List<BotMatchLineupAssignmentDTO>();
            var subs = subsInput ?? new List<BotMatchLineupAssignmentDTO>();
            if (starters.Count != LineupPositions.Length)
            {
                return BadRequest(new { message = "You must set RW, LB, CM, LW, RB, and GK." });
            }

            if (subs.Count > BenchPositions.Length)
            {
                return BadRequest(new { message = "You can set up to 3 subs." });
            }

            var normalizedStarters = starters
                .Select(item => new BotMatchLineupAssignmentDTO
                {
                    Position = (item.Position ?? string.Empty).Trim().ToUpperInvariant(),
                    PlayerQuery = (item.PlayerQuery ?? string.Empty).Trim()
                })
                .ToList();

            var normalizedSubs = subs
                .Select((item, index) => new BotMatchLineupAssignmentDTO
                {
                    Position = string.IsNullOrWhiteSpace(item.Position) ? BenchPositions[index] : (item.Position ?? string.Empty).Trim().ToUpperInvariant(),
                    PlayerQuery = (item.PlayerQuery ?? string.Empty).Trim()
                })
                .ToList();

            var positions = normalizedStarters.Select(item => item.Position).ToList();
            if (positions.Any(position => !LineupPositions.Contains(position)))
            {
                return BadRequest(new { message = "Starting positions must be LW, RW, CM, LB, RB, or GK." });
            }

            if (positions.Distinct().Count() != LineupPositions.Length)
            {
                return BadRequest(new { message = "Each starting position can only be assigned once." });
            }

            var benchPositions = normalizedSubs.Select(item => item.Position).ToList();
            if (benchPositions.Any(position => !BenchPositions.Contains(position)))
            {
                return BadRequest(new { message = "Bench positions must be SUB1, SUB2, or SUB3." });
            }

            if (benchPositions.Distinct().Count() != benchPositions.Count)
            {
                return BadRequest(new { message = "Each bench position can only be assigned once." });
            }

            var allAssignments = normalizedStarters.Concat(normalizedSubs).ToList();
            if (allAssignments.Any(item => string.IsNullOrWhiteSpace(item.PlayerQuery)))
            {
                return BadRequest(new { message = "Every position needs a player name or regex." });
            }

            var roster = await _context.Users
                .Where(existing => existing.TeamId == teamId)
                .OrderBy(existing => existing.Username)
                .ToListAsync();

            var resolvedAssignments = new List<(BotMatchLineupAssignmentDTO Assignment, User Player)>();
            foreach (var assignment in allAssignments)
            {
                var resolution = ResolveRosterPlayer(roster, assignment.PlayerQuery);
                if (!resolution.Success)
                {
                    return BadRequest(new { message = $"[{assignment.Position}] {resolution.ErrorMessage}" });
                }

                assignment.Username = resolution.Player!.Username;
                assignment.PSOID = resolution.Player.PSOID;
                resolvedAssignments.Add((assignment, resolution.Player));
            }

            var duplicateUsers = resolvedAssignments
                .GroupBy(item => item.Player.Id)
                .Where(group => group.Count() > 1)
                .Select(group => group.First().Player.Username)
                .ToList();
            if (duplicateUsers.Count > 0)
            {
                return BadRequest(new { message = $"Each starter and sub must be different. Duplicate selections: {string.Join(", ", duplicateUsers)}." });
            }

            var existingEntries = await _context.MatchLineupEntries
                .Where(entry => entry.MatchId == match.Id && entry.TeamId == teamId)
                .ToListAsync();

            if (existingEntries.Count > 0)
            {
                _context.MatchLineupEntries.RemoveRange(existingEntries);
            }

            _context.MatchLineupEntries.AddRange(resolvedAssignments.Select(item =>
            {
                    return new MatchLineupEntry
                    {
                        MatchId = match.Id,
                        TeamId = teamId,
                        UserId = item.Player.Id,
                        Position = item.Assignment.Position
                    };
                }));

            await _context.SaveChangesAsync();

            return Ok(new BotMatchLineupResponseDTO
            {
                MatchId = match.Id,
                MatchDate = match.MatchDate,
                TeamName = teamId == match.HomeTeamId ? match.HomeTeam.TeamName : match.AwayTeam.TeamName,
                Starters = normalizedStarters,
                Subs = normalizedSubs
            });
        }

        private async Task<Models.Match?> LoadLineupMatchAsync(int id)
        {
            return await _context.Matches
                .Include(existing => existing.HomeTeam).ThenInclude(team => team.Owner)
                .Include(existing => existing.HomeTeam).ThenInclude(team => team.CoOwner)
                .Include(existing => existing.AwayTeam).ThenInclude(team => team.Owner)
                .Include(existing => existing.AwayTeam).ThenInclude(team => team.CoOwner)
                .FirstOrDefaultAsync(existing => existing.Id == id);
        }

        private static string? ValidateLineupMatch(Models.Match match, bool enforceWeekWindow, bool enforceThirtyMinuteWindow)
        {
            if (enforceWeekWindow)
            {
                var weekError = ValidateCurrentWeek(match.MatchDate);
                if (weekError is not null)
                {
                    return weekError;
                }
            }

            if (match.Status != MatchStatus.Upcoming || match.ResultMode != MatchResultMode.Pending)
            {
                return "Lineups can only be set before kickoff and before a result is uploaded.";
            }

            if (enforceThirtyMinuteWindow)
            {
                return ValidateLineupWindow(match.MatchDate);
            }

            if (match.MatchDate <= DateTime.UtcNow.AddMinutes(-10))
            {
                return "Lineups can only be set until 10 minutes after kickoff.";
            }

            return null;
        }

        private static Team? ResolveMatchTeam(Models.Match match, string? teamQuery)
        {
            var query = (teamQuery ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(query))
            {
                return null;
            }

            return FindBestTeam([match.HomeTeam, match.AwayTeam], query);
        }

        private bool HasValidBotKey()
        {
            var configuredKey = _config["DiscordBot:ApiKey"];
            var providedKey = Request.Headers["X-Bot-Key"].ToString();
            return !string.IsNullOrWhiteSpace(configuredKey)
                && string.Equals(configuredKey, providedKey, StringComparison.Ordinal);
        }

        private async Task<string?> SaveCardPhotoAsync(int userId, string? originalFileName, string? contentType, string cardImageBase64)
        {
            byte[] bytes;
            try
            {
                bytes = Convert.FromBase64String(cardImageBase64);
            }
            catch (FormatException)
            {
                return null;
            }

            const int maxBytes = 5 * 1024 * 1024;
            if (bytes.Length == 0 || bytes.Length > maxBytes)
            {
                return null;
            }

            var extension = GetAllowedCardPhotoExtension(contentType, originalFileName);
            if (extension is null)
            {
                return null;
            }

            var storagePath = GetCardPhotoStoragePath();
            Directory.CreateDirectory(storagePath);

            var fileName = $"user-{userId}-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}{extension}";
            var filePath = Path.Combine(storagePath, fileName);
            await System.IO.File.WriteAllBytesAsync(filePath, bytes);

            return $"/api/bot/users/card-photos/{fileName}";
        }

        private string GetCardPhotoStoragePath()
        {
            return Path.Combine(_environment.ContentRootPath, "App_Data", "card-photos");
        }

        private static string? GetAllowedCardPhotoExtension(string? contentType, string? fileName)
        {
            var normalizedContentType = (contentType ?? string.Empty).Split(';')[0].Trim().ToLowerInvariant();
            var extensionFromType = normalizedContentType switch
            {
                "image/jpeg" => ".jpg",
                "image/jpg" => ".jpg",
                "image/png" => ".png",
                "image/webp" => ".webp",
                "image/gif" => ".gif",
                _ => null
            };

            if (extensionFromType is not null)
            {
                return extensionFromType;
            }

            var extension = Path.GetExtension(fileName ?? string.Empty).ToLowerInvariant();
            return extension switch
            {
                ".jpg" or ".jpeg" => ".jpg",
                ".png" => ".png",
                ".webp" => ".webp",
                ".gif" => ".gif",
                _ => null
            };
        }

        private static string GetCardPhotoContentType(string extension)
        {
            return extension.ToLowerInvariant() switch
            {
                ".jpg" or ".jpeg" => "image/jpeg",
                ".png" => "image/png",
                ".webp" => "image/webp",
                ".gif" => "image/gif",
                _ => "application/octet-stream"
            };
        }

        private async Task<List<string>> GetAllTeamRoleIdsAsync()
        {
            return await _context.Teams
                .AsNoTracking()
                .Where(team => team.DiscordRoleId != string.Empty)
                .Select(team => team.DiscordRoleId)
                .Distinct()
                .ToListAsync();
        }

        private static string NormalizeRoleId(string? value)
        {
            return (value ?? string.Empty)
                .Trim()
                .Trim('<', '@', '&', '>');
        }

        private static string? ValidateCurrentWeek(DateTime matchDate)
        {
            var now = DateTime.UtcNow;
            var weekStart = now.Date;
            var weekEnd = weekStart.AddDays(7);
            if (matchDate < weekStart || matchDate >= weekEnd)
            {
                return "This match is not scheduled for this week.";
            }

            return null;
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

        private static (bool Success, User? Player, string ErrorMessage) ResolveRosterPlayer(List<User> roster, string query)
        {
            var matcher = BuildMatcher(query);
            var matches = roster
                .Where(player => matcher(player.Username))
                .OrderBy(player => player.Username.Length)
                .ThenBy(player => player.Username)
                .ToList();

            return matches.Count switch
            {
                0 => (false, null, $"No player in your match roster matched `{query}`."),
                > 1 => (false, null, $"`{query}` matched multiple players: {string.Join(", ", matches.Take(5).Select(player => player.Username))}. Use a narrower regex/name."),
                _ => (true, matches[0], string.Empty)
            };
        }

        private static int? GetManagedTeamId(Models.Match match, User user)
        {
            if (match.HomeTeam.OwnerId == user.Id || match.HomeTeam.CoOwnerId == user.Id)
            {
                return match.HomeTeamId;
            }

            if (match.AwayTeam.OwnerId == user.Id || match.AwayTeam.CoOwnerId == user.Id)
            {
                return match.AwayTeamId;
            }

            return null;
        }

        private async Task<LeagueTableRowDTO> BuildTeamLookupRowAsync(Team team)
        {
            var matches = await _context.Matches
                .AsNoTracking()
                .Where(match =>
                    match.Status == MatchStatus.Finished
                    && match.HomeScore.HasValue
                    && match.AwayScore.HasValue
                    && (match.HomeTeamId == team.Id || match.AwayTeamId == team.Id))
                .ToListAsync();

            var row = new LeagueTableRowDTO
            {
                TeamId = team.Id,
                TeamName = team.TeamName,
                TeamLogo = team.TeamLogo
            };

            foreach (var match in matches)
            {
                var isHome = match.HomeTeamId == team.Id;
                var goalsFor = isHome ? match.HomeScore!.Value : match.AwayScore!.Value;
                var goalsAgainst = isHome ? match.AwayScore!.Value : match.HomeScore!.Value;

                row.Played += 1;
                row.GoalsFor += goalsFor;
                row.GoalsAgainst += goalsAgainst;

                if (goalsFor > goalsAgainst)
                {
                    row.Wins += 1;
                    row.Points += 3;
                }
                else if (goalsFor < goalsAgainst)
                {
                    row.Losses += 1;
                }
                else
                {
                    row.Draws += 1;
                    row.Points += 1;
                }
            }

            row.GoalDifference = row.GoalsFor - row.GoalsAgainst;
            return row;
        }

        private static User? FindBestUser(List<User> users, string query)
        {
            var matcher = BuildMatcher(query);
            return users
                .Where(user => matcher(user.Username) || matcher(user.PSOID))
                .OrderBy(user => user.Username.Length)
                .ThenBy(user => user.Username)
                .FirstOrDefault();
        }

        private static Team? FindBestTeam(List<Team> teams, string query)
        {
            var matcher = BuildMatcher(query);
            return teams
                .Where(team => matcher(team.TeamName))
                .OrderBy(team => team.TeamName.Length)
                .ThenBy(team => team.TeamName)
                .FirstOrDefault();
        }

        private static Func<string?, bool> BuildMatcher(string query)
        {
            query = query?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(query))
            {
                return _ => false;
            }

            try
            {
                var regex = new Regex(query, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
                return value => !string.IsNullOrWhiteSpace(value) && regex.IsMatch(value);
            }
            catch
            {
                return value => !string.IsNullOrWhiteSpace(value) && value.Contains(query, StringComparison.OrdinalIgnoreCase);
            }
        }

        private static string? NormalizeOutcome(string? outcome)
        {
            return (outcome ?? string.Empty).Trim().ToLowerInvariant() switch
            {
                "played" => "admin_decision",
                "admin_decision" => "admin_decision",
                "home_win_by_law" => "home_win_by_law",
                "away_win_by_law" => "away_win_by_law",
                _ => null
            };
        }

        private async Task ReplaceTeamStatsAsync(Models.Match match, MatchDecisionDTO dto)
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

        private static TransferResponseDTO MapTransfer(Transfer transfer)
        {
            return new TransferResponseDTO
            {
                Id = transfer.Id,
                UserId = transfer.UserId,
                PlayerName = transfer.User.Username,
                PlayerPsoid = transfer.User.PSOID,
                PlayerDiscordId = transfer.User.DiscordId,
                TransferDate = transfer.TransferDate,
                Notes = transfer.Notes,
                FromTeam = transfer.FromTeam is null ? null : new TransferTeamDTO
                {
                    Id = transfer.FromTeam.Id,
                    TeamName = transfer.FromTeam.TeamName,
                    TeamAbbreviation = TeamBranding.NormalizeAbbreviation(transfer.FromTeam.TeamAbbreviation, transfer.FromTeam.TeamName),
                    TeamLogo = transfer.FromTeam.TeamLogo,
                    DiscordRoleId = transfer.FromTeam.DiscordRoleId
                },
                ToTeam = transfer.ToTeam is null ? null : new TransferTeamDTO
                {
                    Id = transfer.ToTeam.Id,
                    TeamName = transfer.ToTeam.TeamName,
                    TeamAbbreviation = TeamBranding.NormalizeAbbreviation(transfer.ToTeam.TeamAbbreviation, transfer.ToTeam.TeamName),
                    TeamLogo = transfer.ToTeam.TeamLogo,
                    DiscordRoleId = transfer.ToTeam.DiscordRoleId
                }
            };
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
                    TeamLogo = team.TeamLogo
                });

            foreach (var match in finishedMatches)
            {
                if (!rows.TryGetValue(match.HomeTeamId, out var homeRow)
                    || !rows.TryGetValue(match.AwayTeamId, out var awayRow))
                {
                    continue;
                }

                homeRow.Played += 1;
                awayRow.Played += 1;
                homeRow.GoalsFor += match.HomeScore;
                homeRow.GoalsAgainst += match.AwayScore;
                awayRow.GoalsFor += match.AwayScore;
                awayRow.GoalsAgainst += match.HomeScore;
                homeRow.GoalDifference = homeRow.GoalsFor - homeRow.GoalsAgainst;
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

        private static List<MatchGoalEventDTO> BuildGoalEvents(APLWEB.Server.Models.Match match)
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

        private class FinishedMatchResultRow
        {
            public int HomeTeamId { get; set; }
            public int AwayTeamId { get; set; }
            public int HomeScore { get; set; }
            public int AwayScore { get; set; }
        }
    }
}
