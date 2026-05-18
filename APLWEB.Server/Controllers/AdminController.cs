using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using APLWEB.Server.Data;
using APLWEB.Server.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Authorize]
    [Route("api/[controller]")]
    public class AdminController : ControllerBase
    {
        private const string MidSeasonMockResultSource = "admin_midseason_mock";
        private const string MidSeasonMockTeamPrefix = "MS Mock";
        private const string MidSeasonMockPsoPrefix = "MSMOCK_";
        private const string MidSeasonMockPassword = "MockSeason!26";
        private const string TransferHistoryTestTeamPrefix = "Transfer Test";
        private const string TransferHistoryTestNotePrefix = "Admin transfer history test";
        private const string AwardSeedResultSource = "admin_awards_seed";
        private const string AwardSeedTeamPrefix = "Awards Demo";
        private const string AwardSeedPsoPrefix = "AWDEMO_";
        private const string PremierSeedTeamPrefix = "Premier Test";
        private const string PremierSeedPsoPrefix = "PRMTEST_";

        private static readonly string[] MockPositions = ["LW", "RW", "CM", "LB", "RB", "GK"];
        private static readonly Dictionary<Division, string[]> MockDivisionTeamNames = new()
        {
            [Division.Premier] = ["Iron Wolves", "Neon Falcons", "Green Pulse", "North Kings", "Metro Rangers", "Solar Eleven", "Night Arrows", "Apex Union"],
            [Division.First] = ["River Saints", "Cobalt Foxes", "Royal Bloom", "Atlas City", "Golden Sparks", "Delta Crew", "Street Vision", "Blue Horizon"],
            [Division.Second] = ["Forest Comets", "Rapid Oaks", "Silver Lane", "Crimson Port", "Echo United", "Urban Storm", "Nova District", "Quartz Rovers"],
            [Division.Amateur] = ["Sunday Sparks", "Casual Crown", "Orbit Juniors", "Meadow Club", "Pixel Albion", "Local Drift", "Fresh Roots", "Arcade Town"]
        };

        private readonly AppDbContext _context;

        public AdminController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("settings")]
        public async Task<ActionResult<LeagueSettingsDTO>> GetSettings()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var settings = await GetOrCreateSettingsAsync();
            return Ok(MapSettings(settings));
        }

        [HttpPut("settings")]
        public async Task<ActionResult<LeagueSettingsDTO>> UpdateSettings(LeagueSettingsDTO dto)
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var settings = await GetOrCreateSettingsAsync();
            settings.IsTransferWindowOpen = dto.IsTransferWindowOpen;
            settings.AreTeamsDeletable = dto.AreTeamsDeletable;

            await _context.SaveChangesAsync();

            return Ok(MapSettings(settings));
        }

        [HttpPost("mock-profile-stats")]
        public async Task<ActionResult<MockProfileStatsSeedResponseDTO>> SeedMockProfileStats()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == 1);
            if (user is null)
            {
                return NotFound(new { message = "User #1 was not found." });
            }

            const string resultSource = "admin_mock_profile";
            var existingMatches = await _context.Matches
                .Include(match => match.PlayerStats)
                .Include(match => match.TeamStats)
                .Where(match => match.ResultSource == resultSource)
                .ToListAsync();

            if (existingMatches.Count > 0)
            {
                _context.PlayerStats.RemoveRange(existingMatches.SelectMany(match => match.PlayerStats));
                _context.TeamStats.RemoveRange(existingMatches.SelectMany(match => match.TeamStats));
                _context.Matches.RemoveRange(existingMatches);
                await _context.SaveChangesAsync();
            }

            var homeTeam = await GetOrCreateMockTeamAsync("Profile Test Alpha", user.Id);
            var awayTeam = await GetOrCreateMockTeamAsync("Profile Test Beta", user.Id);

            var filePaths = new[]
            {
                @"C:\Users\arkan\Downloads\MatchStats_2026.03.21T17.13.31Z.txt",
                @"C:\Users\arkan\Downloads\MatchStats_2026.03.28T19.54.02Z (3).txt"
            };

            var mockEntries = new List<(Match Match, TeamStats HomeStats, TeamStats AwayStats, PlayerStats PlayerStats)>();
            for (var index = 0; index < filePaths.Length; index++)
            {
                if (!System.IO.File.Exists(filePaths[index]))
                {
                    return BadRequest(new { message = $"Mock stats file was not found: {filePaths[index]}" });
                }

                using var document = JsonDocument.Parse(await System.IO.File.ReadAllTextAsync(filePaths[index]));
                var sample = SelectMockSample(document.RootElement, user);
                if (sample is null)
                {
                    return BadRequest(new { message = $"Could not find usable player stats in {System.IO.Path.GetFileName(filePaths[index])}." });
                }

                var match = new Match
                {
                    HomeTeamId = homeTeam.Id,
                    AwayTeamId = awayTeam.Id,
                    Matchday = index + 1,
                    Leg = 1,
                    MatchDate = DateTime.UtcNow.AddDays(-14 + (index * 7)),
                    Status = MatchStatus.Finished,
                    ResultMode = MatchResultMode.UploadedStats,
                    ResultReason = "Admin test profile import",
                    ResultSource = resultSource,
                    HomeScore = ReadInt(sample.Value.HomeTeamStats, "goals"),
                    AwayScore = ReadInt(sample.Value.AwayTeamStats, "goals")
                };

                _context.Matches.Add(match);
                await _context.SaveChangesAsync();

                mockEntries.Add((
                    match,
                    MapTeamStats(sample.Value.HomeTeamStats, match.Id, homeTeam.Id, true),
                    MapTeamStats(sample.Value.AwayTeamStats, match.Id, awayTeam.Id, false),
                    MapPlayerStats(sample.Value.PlayerStats, user.Id, match.Id, sample.Value.IsHomeTeam)));
            }

            _context.TeamStats.AddRange(mockEntries.SelectMany(entry => new[] { entry.HomeStats, entry.AwayStats }));
            _context.PlayerStats.AddRange(mockEntries.Select(entry => entry.PlayerStats));
            await _context.SaveChangesAsync();

            return Ok(new MockProfileStatsSeedResponseDTO
            {
                MatchesCreated = mockEntries.Count,
                PlayerStatsCreated = mockEntries.Count,
                Username = user.Username,
                Psoid = user.PSOID
            });
        }

        [HttpPost("mock-mid-season")]
        public async Task<ActionResult<MidSeasonMockSeedResponseDTO>> SeedMidSeasonMockData()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            await RemoveExistingMidSeasonMockDataAsync();

            var random = new Random(260404);
            var rostersByDivision = new Dictionary<Division, List<MockTeamRoster>>();

            foreach (var division in Enum.GetValues<Division>())
            {
                rostersByDivision[division] = new List<MockTeamRoster>();

                for (var teamIndex = 0; teamIndex < 8; teamIndex++)
                {
                    var teamName = $"{MidSeasonMockTeamPrefix} {division} {MockDivisionTeamNames[division][teamIndex]}";
                    var captain = await CreateMockUserAsync(teamName, division, "CM", teamIndex, isCaptain: true, random);

                    var team = new Team
                    {
                        TeamName = teamName,
                        TeamLogo = string.Empty,
                        Division = division,
                        OwnerId = captain.Id
                    };

                    _context.Teams.Add(team);
                    await _context.SaveChangesAsync();

                    captain.TeamId = team.Id;

                    var players = new List<User> { captain };
                    foreach (var position in MockPositions.Where(position => position != "CM"))
                    {
                        var member = await CreateMockUserAsync(teamName, division, position, teamIndex, isCaptain: false, random);
                        member.TeamId = team.Id;
                        players.Add(member);
                    }

                    await _context.SaveChangesAsync();
                    rostersByDivision[division].Add(new MockTeamRoster(team, players));
                }
            }

            var finishedMatches = 0;
            var upcomingMatches = 0;

            foreach (var divisionRosters in rostersByDivision.Values)
            {
                var rounds = BuildRoundRobinRounds(divisionRosters.Count);

                for (var roundIndex = 0; roundIndex < rounds.Count; roundIndex++)
                {
                    foreach (var pairing in rounds[roundIndex])
                    {
                        var homeRoster = divisionRosters[pairing.HomeIndex];
                        var awayRoster = divisionRosters[pairing.AwayIndex];

                        await CreateMockFinishedMatchAsync(homeRoster, awayRoster, roundIndex + 1, DateTime.UtcNow.AddDays(-28 + (roundIndex * 3)), random);
                        finishedMatches++;

                        await CreateMockUpcomingMatchAsync(awayRoster.Team.Id, homeRoster.Team.Id, roundIndex + 8, DateTime.UtcNow.AddDays(4 + (roundIndex * 3)));
                        upcomingMatches++;
                    }
                }
            }

            return Ok(new MidSeasonMockSeedResponseDTO
            {
                TeamsCreated = rostersByDivision.Values.Sum(division => division.Count),
                UsersCreated = rostersByDivision.Values.Sum(division => division.Sum(roster => roster.Players.Count)),
                MatchesCreated = finishedMatches + upcomingMatches,
                FinishedMatchesCreated = finishedMatches,
                UpcomingMatchesCreated = upcomingMatches,
                DefaultPassword = MidSeasonMockPassword
            });
        }

        [HttpPost("mock-premier-eight")]
        public async Task<IActionResult> SeedPremierEightTeams()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            await RemoveExistingPremierEightSeedDataAsync();

            var random = new Random(260405);
            var rosters = new List<MockTeamRoster>();

            for (var teamIndex = 0; teamIndex < 8; teamIndex++)
            {
                var teamName = $"{PremierSeedTeamPrefix} {MockDivisionTeamNames[Division.Premier][teamIndex]}";
                var captain = await CreateSeedUserAsync(teamName, Division.Premier, "CM", teamIndex, PremierSeedPsoPrefix, isCaptain: true, random);

                var team = new Team
                {
                    TeamName = teamName,
                    TeamLogo = string.Empty,
                    Division = Division.Premier,
                    OwnerId = captain.Id
                };

                _context.Teams.Add(team);
                await _context.SaveChangesAsync();

                captain.TeamId = team.Id;

                var players = new List<User> { captain };
                foreach (var position in MockPositions.Where(position => position != "CM"))
                {
                    var member = await CreateSeedUserAsync(teamName, Division.Premier, position, teamIndex, PremierSeedPsoPrefix, isCaptain: false, random);
                    member.TeamId = team.Id;
                    players.Add(member);
                }

                await _context.SaveChangesAsync();
                rosters.Add(new MockTeamRoster(team, players));
            }

            return Ok(new
            {
                message = "Premier test teams created.",
                teamsCreated = rosters.Count,
                usersCreated = rosters.Sum(roster => roster.Players.Count),
                division = Division.Premier.ToString(),
                positions = MockPositions
            });
        }

        [HttpDelete("mock-mid-season")]
        public async Task<IActionResult> CleanupMidSeasonMockData()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            await RemoveExistingMidSeasonMockDataAsync();

            return Ok(new { message = "Mid-season mock data was cleaned up." });
        }

        [HttpDelete("current-league-data")]
        public async Task<IActionResult> CleanupCurrentLeagueData()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var playerStats = await _context.PlayerStats.ToListAsync();
            var teamStats = await _context.TeamStats.ToListAsync();
            var matches = await _context.Matches.ToListAsync();
            var transfers = await _context.Transfers.ToListAsync();
            var lftListings = await _context.LftListings.ToListAsync();
            var lfpListings = await _context.LfpListings.ToListAsync();

            _context.PlayerStats.RemoveRange(playerStats);
            _context.TeamStats.RemoveRange(teamStats);
            _context.Matches.RemoveRange(matches);
            _context.Transfers.RemoveRange(transfers);
            _context.LftListings.RemoveRange(lftListings);
            _context.LfpListings.RemoveRange(lfpListings);
            await _context.SaveChangesAsync();

            var users = await _context.Users.ToListAsync();
            foreach (var user in users)
            {
                user.TeamId = null;
            }

            await _context.SaveChangesAsync();

            var teams = await _context.Teams.ToListAsync();
            _context.Teams.RemoveRange(teams);
            await _context.SaveChangesAsync();

            var nonAdminUsers = users.Where(user => !user.IsAdmin).ToList();
            _context.Users.RemoveRange(nonAdminUsers);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Current league matches, teams, transfers, and non-admin users were cleaned up.",
                matchesRemoved = matches.Count,
                usersRemoved = nonAdminUsers.Count,
                teamsRemoved = teams.Count,
                transfersRemoved = transfers.Count
            });
        }

        [HttpPost("mock-transfer-history")]
        public async Task<IActionResult> SeedMockTransferHistory()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == 1);
            if (user is null)
            {
                return NotFound(new { message = "User #1 was not found." });
            }

            await RemoveExistingTransferHistoryTestDataAsync(user.Id);

            var sourceTeam = new Team
            {
                TeamName = $"{TransferHistoryTestTeamPrefix} Alpha",
                TeamLogo = string.Empty,
                Division = Division.Premier,
                OwnerId = user.Id
            };

            var destinationTeam = new Team
            {
                TeamName = $"{TransferHistoryTestTeamPrefix} Beta",
                TeamLogo = string.Empty,
                Division = Division.Premier,
                OwnerId = user.Id
            };

            _context.Teams.AddRange(sourceTeam, destinationTeam);
            await _context.SaveChangesAsync();

            user.TeamId = destinationTeam.Id;

            _context.Transfers.AddRange(
                new Transfer
                {
                    UserId = user.Id,
                    FromTeamId = null,
                    ToTeamId = sourceTeam.Id,
                    TransferDate = DateTime.UtcNow.AddDays(-18),
                    Notes = $"{TransferHistoryTestNotePrefix}: signed from free agency"
                },
                new Transfer
                {
                    UserId = user.Id,
                    FromTeamId = sourceTeam.Id,
                    ToTeamId = null,
                    TransferDate = DateTime.UtcNow.AddDays(-9),
                    Notes = $"{TransferHistoryTestNotePrefix}: released back to free agency"
                },
                new Transfer
                {
                    UserId = user.Id,
                    FromTeamId = null,
                    ToTeamId = destinationTeam.Id,
                    TransferDate = DateTime.UtcNow.AddDays(-2),
                    Notes = $"{TransferHistoryTestNotePrefix}: signed by test team"
                });

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Transfer history test data was created for user #1.",
                username = user.Username,
                teamName = destinationTeam.TeamName,
                transfersCreated = 3
            });
        }

        [HttpPost("seed-awards")]
        public async Task<IActionResult> SeedAwardsDemoData()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            await RemoveExistingAwardsSeedDataAsync();

            var adminId = GetCurrentUserId();
            if (adminId is null)
            {
                return Unauthorized();
            }

            var adminUser = await _context.Users.FirstOrDefaultAsync(user => user.Id == adminId.Value);
            if (adminUser is null)
            {
                return Unauthorized();
            }

            var (passwordHash, passwordSalt) = BuildMockPasswordCredentials();

            var northTeam = new Team
            {
                TeamName = $"{AwardSeedTeamPrefix} North",
                TeamLogo = string.Empty,
                Division = Division.Premier,
                OwnerId = adminUser.Id
            };

            var southTeam = new Team
            {
                TeamName = $"{AwardSeedTeamPrefix} South",
                TeamLogo = string.Empty,
                Division = Division.Premier,
                OwnerId = adminUser.Id
            };

            _context.Teams.AddRange(northTeam, southTeam);
            await _context.SaveChangesAsync();

            var players = new[]
            {
                new User
                {
                    Username = "AwardsLeftWing",
                    UserID = Guid.NewGuid().ToString(),
                    PSOID = $"{AwardSeedPsoPrefix}LW",
                    PasswordHash = passwordHash,
                    PasswordSalt = passwordSalt,
                    TeamId = northTeam.Id
                },
                new User
                {
                    Username = "AwardsPlaymaker",
                    UserID = Guid.NewGuid().ToString(),
                    PSOID = $"{AwardSeedPsoPrefix}CM",
                    PasswordHash = passwordHash,
                    PasswordSalt = passwordSalt,
                    TeamId = northTeam.Id
                },
                new User
                {
                    Username = "AwardsRightWing",
                    UserID = Guid.NewGuid().ToString(),
                    PSOID = $"{AwardSeedPsoPrefix}RW",
                    PasswordHash = passwordHash,
                    PasswordSalt = passwordSalt,
                    TeamId = northTeam.Id
                },
                new User
                {
                    Username = "AwardsLeftBack",
                    UserID = Guid.NewGuid().ToString(),
                    PSOID = $"{AwardSeedPsoPrefix}LB",
                    PasswordHash = passwordHash,
                    PasswordSalt = passwordSalt,
                    TeamId = southTeam.Id
                },
                new User
                {
                    Username = "AwardsRightBack",
                    UserID = Guid.NewGuid().ToString(),
                    PSOID = $"{AwardSeedPsoPrefix}RB",
                    PasswordHash = passwordHash,
                    PasswordSalt = passwordSalt,
                    TeamId = southTeam.Id
                },
                new User
                {
                    Username = "AwardsKeeper",
                    UserID = Guid.NewGuid().ToString(),
                    PSOID = $"{AwardSeedPsoPrefix}KEEPER",
                    PasswordHash = passwordHash,
                    PasswordSalt = passwordSalt,
                    TeamId = southTeam.Id
                }
            };

            _context.Users.AddRange(players);
            await _context.SaveChangesAsync();

            var matchOne = new Match
            {
                HomeTeamId = northTeam.Id,
                AwayTeamId = southTeam.Id,
                MatchDate = DateTime.UtcNow.AddDays(-9),
                Status = MatchStatus.Finished,
                Matchday = 1,
                Leg = 1,
                HomeScore = 4,
                AwayScore = 1,
                ResultMode = MatchResultMode.UploadedStats,
                ResultReason = "Admin awards demo data",
                ResultSource = AwardSeedResultSource
            };

            var matchTwo = new Match
            {
                HomeTeamId = southTeam.Id,
                AwayTeamId = northTeam.Id,
                MatchDate = DateTime.UtcNow.AddDays(-3),
                Status = MatchStatus.Finished,
                Matchday = 2,
                Leg = 2,
                HomeScore = 2,
                AwayScore = 3,
                ResultMode = MatchResultMode.UploadedStats,
                ResultReason = "Admin awards demo data",
                ResultSource = AwardSeedResultSource
            };

            _context.Matches.AddRange(matchOne, matchTwo);
            await _context.SaveChangesAsync();

            _context.PlayerStats.AddRange(
                new PlayerStats
                {
                    UserId = players[0].Id,
                    MatchId = matchOne.Id,
                    IsHomeTeam = true,
                    Position = "LW",
                    Goals = 2,
                    Assists = 1,
                    Shots = 5,
                    ShotsOnTarget = 4,
                    Passes = 14,
                    KeyPasses = 2,
                    Tackles = 1,
                    KeyTackles = 0,
                    Interceptions = 1,
                    KeyInterceptions = 0,
                    PossessionsLost = 5,
                    Score = 735,
                    OverallRating = 91
                },
                new PlayerStats
                {
                    UserId = players[1].Id,
                    MatchId = matchOne.Id,
                    IsHomeTeam = true,
                    Position = "CM",
                    Goals = 1,
                    Assists = 3,
                    Shots = 3,
                    ShotsOnTarget = 2,
                    Passes = 26,
                    KeyPasses = 5,
                    Tackles = 2,
                    KeyTackles = 1,
                    Interceptions = 2,
                    KeyInterceptions = 1,
                    PossessionsLost = 4,
                    Score = 710,
                    OverallRating = 90
                },
                new PlayerStats
                {
                    UserId = players[2].Id,
                    MatchId = matchOne.Id,
                    IsHomeTeam = true,
                    Position = "RW",
                    Goals = 1,
                    Assists = 1,
                    Shots = 4,
                    ShotsOnTarget = 3,
                    Passes = 16,
                    KeyPasses = 2,
                    Tackles = 1,
                    KeyTackles = 0,
                    Interceptions = 1,
                    KeyInterceptions = 0,
                    PossessionsLost = 5,
                    Score = 670,
                    OverallRating = 87
                },
                new PlayerStats
                {
                    UserId = players[3].Id,
                    MatchId = matchOne.Id,
                    IsHomeTeam = false,
                    Position = "LB",
                    Goals = 1,
                    Assists = 0,
                    Shots = 1,
                    ShotsOnTarget = 1,
                    Passes = 20,
                    KeyPasses = 1,
                    Tackles = 5,
                    KeyTackles = 2,
                    Interceptions = 5,
                    KeyInterceptions = 2,
                    PossessionsLost = 5,
                    Score = 610,
                    OverallRating = 84
                },
                new PlayerStats
                {
                    UserId = players[4].Id,
                    MatchId = matchOne.Id,
                    IsHomeTeam = false,
                    Position = "RB",
                    Goals = 0,
                    Assists = 1,
                    Shots = 1,
                    ShotsOnTarget = 0,
                    Passes = 21,
                    KeyPasses = 2,
                    Tackles = 6,
                    KeyTackles = 2,
                    Interceptions = 4,
                    KeyInterceptions = 1,
                    PossessionsLost = 6,
                    Score = 620,
                    OverallRating = 83
                },
                new PlayerStats
                {
                    UserId = players[5].Id,
                    MatchId = matchOne.Id,
                    IsHomeTeam = false,
                    Position = "GK",
                    Goals = 0,
                    Assists = 0,
                    Shots = 0,
                    ShotsOnTarget = 0,
                    Passes = 11,
                    KeyPasses = 0,
                    Tackles = 0,
                    KeyTackles = 0,
                    Interceptions = 1,
                    KeyInterceptions = 0,
                    PossessionsLost = 2,
                    GKSaves = 8,
                    GKCatches = 3,
                    Score = 640,
                    OverallRating = 88
                },
                new PlayerStats
                {
                    UserId = players[0].Id,
                    MatchId = matchTwo.Id,
                    IsHomeTeam = false,
                    Position = "LW",
                    Goals = 2,
                    Assists = 1,
                    Shots = 4,
                    ShotsOnTarget = 3,
                    Passes = 15,
                    KeyPasses = 2,
                    Tackles = 1,
                    KeyTackles = 0,
                    Interceptions = 0,
                    KeyInterceptions = 0,
                    PossessionsLost = 4,
                    Score = 710,
                    OverallRating = 93
                },
                new PlayerStats
                {
                    UserId = players[1].Id,
                    MatchId = matchTwo.Id,
                    IsHomeTeam = false,
                    Position = "CM",
                    Goals = 1,
                    Assists = 2,
                    Shots = 2,
                    ShotsOnTarget = 1,
                    Passes = 25,
                    KeyPasses = 4,
                    Tackles = 2,
                    KeyTackles = 1,
                    Interceptions = 2,
                    KeyInterceptions = 1,
                    PossessionsLost = 5,
                    Score = 690,
                    OverallRating = 91
                },
                new PlayerStats
                {
                    UserId = players[2].Id,
                    MatchId = matchTwo.Id,
                    IsHomeTeam = false,
                    Position = "RW",
                    Goals = 0,
                    Assists = 2,
                    Shots = 3,
                    ShotsOnTarget = 1,
                    Passes = 18,
                    KeyPasses = 4,
                    Tackles = 1,
                    KeyTackles = 0,
                    Interceptions = 2,
                    KeyInterceptions = 0,
                    PossessionsLost = 4,
                    Score = 660,
                    OverallRating = 89
                },
                new PlayerStats
                {
                    UserId = players[3].Id,
                    MatchId = matchTwo.Id,
                    IsHomeTeam = true,
                    Position = "LB",
                    Goals = 1,
                    Assists = 0,
                    Shots = 1,
                    ShotsOnTarget = 1,
                    Passes = 24,
                    KeyPasses = 2,
                    Tackles = 7,
                    KeyTackles = 2,
                    Interceptions = 6,
                    KeyInterceptions = 2,
                    PossessionsLost = 4,
                    Score = 675,
                    OverallRating = 90
                },
                new PlayerStats
                {
                    UserId = players[4].Id,
                    MatchId = matchTwo.Id,
                    IsHomeTeam = true,
                    Position = "RB",
                    Goals = 1,
                    Assists = 1,
                    Shots = 1,
                    ShotsOnTarget = 0,
                    Passes = 23,
                    KeyPasses = 2,
                    Tackles = 8,
                    KeyTackles = 3,
                    Interceptions = 5,
                    KeyInterceptions = 2,
                    PossessionsLost = 4,
                    Score = 680,
                    OverallRating = 92
                },
                new PlayerStats
                {
                    UserId = players[5].Id,
                    MatchId = matchTwo.Id,
                    IsHomeTeam = true,
                    Position = "GK",
                    Goals = 0,
                    Assists = 0,
                    Shots = 0,
                    ShotsOnTarget = 0,
                    Passes = 13,
                    KeyPasses = 0,
                    Tackles = 0,
                    KeyTackles = 0,
                    Interceptions = 1,
                    KeyInterceptions = 0,
                    PossessionsLost = 3,
                    GKSaves = 9,
                    GKCatches = 3,
                    Score = 700,
                    OverallRating = 94
                });

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Awards demo data created.",
                teamsCreated = 2,
                usersCreated = players.Length,
                matchesCreated = 2
            });
        }

        [HttpDelete("seed-awards")]
        public async Task<IActionResult> CleanupAwardsDemoData()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            await RemoveExistingAwardsSeedDataAsync();
            return Ok(new { message = "Awards demo data cleaned up." });
        }

        [HttpGet("user-removal-options")]
        public async Task<IActionResult> GetUserRemovalOptions()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var currentUserId = GetCurrentUserId();
            var teamOwnerIds = await _context.Teams
                .Select(team => team.OwnerId)
                .Distinct()
                .ToListAsync();

            var users = await _context.Users
                .AsNoTracking()
                .OrderBy(user => user.Username)
                .Select(user => new
                {
                    user.Id,
                    user.Username,
                    user.IsAdmin,
                    user.TeamId
                })
                .ToListAsync();

            var result = users.Select(user =>
            {
                var isCurrentUser = currentUserId == user.Id;
                var ownsTeam = teamOwnerIds.Contains(user.Id);
                var canDelete = !isCurrentUser && !ownsTeam;
                var reason = isCurrentUser
                    ? "Current session account"
                    : ownsTeam
                        ? "Team owner"
                        : "Can be removed";

                return new
                {
                    user.Id,
                    user.Username,
                    user.IsAdmin,
                    user.TeamId,
                    OwnsTeam = ownsTeam,
                    CanDelete = canDelete,
                    Reason = reason
                };
            });

            return Ok(result);
        }

        [HttpGet("user-admin-options")]
        public async Task<IActionResult> GetUserAdminOptions()
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var currentUserId = GetCurrentUserId();
            var adminCount = await _context.Users.CountAsync(user => user.IsAdmin);

            var users = await _context.Users
                .AsNoTracking()
                .OrderBy(user => user.Username)
                .Select(user => new
                {
                    user.Id,
                    user.Username,
                    user.IsAdmin,
                    user.TeamId
                })
                .ToListAsync();

            var result = users.Select(user =>
            {
                var isCurrentUser = currentUserId == user.Id;
                var canGrantAdmin = !user.IsAdmin;
                var canRevokeAdmin = user.IsAdmin && !isCurrentUser && adminCount > 1;
                var reason = user.IsAdmin
                    ? isCurrentUser
                        ? "Current session admin"
                        : adminCount <= 1
                            ? "Last remaining admin"
                            : "Admin access can be removed"
                    : "Admin access can be granted";

                return new
                {
                    user.Id,
                    user.Username,
                    user.IsAdmin,
                    user.TeamId,
                    CanGrantAdmin = canGrantAdmin,
                    CanRevokeAdmin = canRevokeAdmin,
                    Reason = reason
                };
            });

            return Ok(result);
        }

        [HttpPost("users/{userId:int}/grant-admin")]
        public async Task<IActionResult> GrantAdminAccess(int userId)
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == userId);
            if (user is null)
            {
                return NotFound(new { message = "User was not found." });
            }

            if (user.IsAdmin)
            {
                return Ok(new { message = $"{user.Username} already has admin access." });
            }

            user.IsAdmin = true;
            await _context.SaveChangesAsync();

            return Ok(new { message = $"{user.Username} can now access the admin panel." });
        }

        [HttpPost("users/{userId:int}/revoke-admin")]
        public async Task<IActionResult> RevokeAdminAccess(int userId)
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var currentUserId = GetCurrentUserId();
            if (currentUserId == userId)
            {
                return BadRequest(new { message = "You cannot remove your own admin access." });
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == userId);
            if (user is null)
            {
                return NotFound(new { message = "User was not found." });
            }

            if (!user.IsAdmin)
            {
                return Ok(new { message = $"{user.Username} is already a regular user." });
            }

            var adminCount = await _context.Users.CountAsync(candidate => candidate.IsAdmin);
            if (adminCount <= 1)
            {
                return BadRequest(new { message = "At least one admin account must remain." });
            }

            user.IsAdmin = false;
            await _context.SaveChangesAsync();

            return Ok(new { message = $"{user.Username} no longer has admin access." });
        }

        [HttpPost("users/{userId:int}/reset-password")]
        public async Task<IActionResult> ResetUserPassword(int userId, [FromBody] AdminResetPasswordDTO dto)
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var nextPassword = dto.Password?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(nextPassword))
            {
                return BadRequest(new { message = "Password cannot be empty." });
            }

            if (nextPassword.Length < 4)
            {
                return BadRequest(new { message = "Password must be at least 4 characters." });
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == userId);
            if (user is null)
            {
                return NotFound(new { message = "User was not found." });
            }

            var (passwordHash, passwordSalt) = BuildPasswordCredentials(nextPassword);
            user.PasswordHash = passwordHash;
            user.PasswordSalt = passwordSalt;
            await _context.SaveChangesAsync();

            return Ok(new { message = $"Password for {user.Username} was updated." });
        }

        [HttpDelete("users/{userId:int}")]
        public async Task<IActionResult> DeleteUser(int userId)
        {
            if (!await CurrentUserIsAdminAsync())
            {
                return Forbid();
            }

            var currentUserId = GetCurrentUserId();
            if (currentUserId == userId)
            {
                return BadRequest(new { message = "You cannot delete your own account." });
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == userId);
            if (user is null)
            {
                return NotFound(new { message = "User was not found." });
            }

            var ownsTeam = await _context.Teams.AnyAsync(team => team.OwnerId == user.Id);
            if (ownsTeam)
            {
                return BadRequest(new { message = "This user owns a team. Reassign or delete that team first." });
            }

            var playerStats = await _context.PlayerStats.Where(stat => stat.UserId == user.Id).ToListAsync();
            var transfers = await _context.Transfers.Where(transfer => transfer.UserId == user.Id).ToListAsync();
            var lftListings = await _context.LftListings.Where(listing => listing.UserId == user.Id).ToListAsync();
            var lfpListings = await _context.LfpListings.Where(listing => listing.CreatedByUserId == user.Id).ToListAsync();

            if (lftListings.Count > 0)
            {
                _context.LftListings.RemoveRange(lftListings);
            }

            if (lfpListings.Count > 0)
            {
                _context.LfpListings.RemoveRange(lfpListings);
            }

            if (playerStats.Count > 0)
            {
                _context.PlayerStats.RemoveRange(playerStats);
            }

            if (transfers.Count > 0)
            {
                _context.Transfers.RemoveRange(transfers);
            }

            user.TeamId = null;
            await _context.SaveChangesAsync();

            _context.Users.Remove(user);
            await _context.SaveChangesAsync();

            return Ok(new { message = $"User {user.Username} was deleted." });
        }

        private async Task RemoveExistingMidSeasonMockDataAsync()
        {
            var mockTeamIds = await _context.Teams
                .Where(team => team.TeamName.StartsWith(MidSeasonMockTeamPrefix))
                .Select(team => team.Id)
                .ToListAsync();

            var mockUserIds = await _context.Users
                .Where(user => user.PSOID.StartsWith(MidSeasonMockPsoPrefix))
                .Select(user => user.Id)
                .ToListAsync();

            if (mockTeamIds.Count == 0 && mockUserIds.Count == 0)
            {
                var orphanMockMatches = await _context.Matches
                    .Where(match => match.ResultSource == MidSeasonMockResultSource)
                    .ToListAsync();

                if (orphanMockMatches.Count > 0)
                {
                    _context.Matches.RemoveRange(orphanMockMatches);
                    await _context.SaveChangesAsync();
                }

                return;
            }

            var mockMatches = await _context.Matches
                .Include(match => match.PlayerStats)
                .Include(match => match.TeamStats)
                .Where(match => match.ResultSource == MidSeasonMockResultSource
                    || mockTeamIds.Contains(match.HomeTeamId)
                    || mockTeamIds.Contains(match.AwayTeamId))
                .ToListAsync();

            if (mockMatches.Count > 0)
            {
                _context.PlayerStats.RemoveRange(mockMatches.SelectMany(match => match.PlayerStats));
                _context.TeamStats.RemoveRange(mockMatches.SelectMany(match => match.TeamStats));
                _context.Matches.RemoveRange(mockMatches);
            }

            var mockTransfers = await _context.Transfers
                .Where(transfer => mockUserIds.Contains(transfer.UserId)
                    || (transfer.FromTeamId.HasValue && mockTeamIds.Contains(transfer.FromTeamId.Value))
                    || (transfer.ToTeamId.HasValue && mockTeamIds.Contains(transfer.ToTeamId.Value)))
                .ToListAsync();

            if (mockTransfers.Count > 0)
            {
                _context.Transfers.RemoveRange(mockTransfers);
            }

            var mockLftListings = await _context.LftListings
                .Where(listing => mockUserIds.Contains(listing.UserId))
                .ToListAsync();

            if (mockLftListings.Count > 0)
            {
                _context.LftListings.RemoveRange(mockLftListings);
            }

            var mockLfpListings = await _context.LfpListings
                .Where(listing => mockTeamIds.Contains(listing.TeamId) || mockUserIds.Contains(listing.CreatedByUserId))
                .ToListAsync();

            if (mockLfpListings.Count > 0)
            {
                _context.LfpListings.RemoveRange(mockLfpListings);
            }

            await _context.SaveChangesAsync();

            var mockUsers = await _context.Users
                .Where(user => mockUserIds.Contains(user.Id))
                .ToListAsync();

            foreach (var user in mockUsers)
            {
                user.TeamId = null;
            }

            await _context.SaveChangesAsync();

            var mockTeams = await _context.Teams
                .Where(team => mockTeamIds.Contains(team.Id))
                .ToListAsync();

            if (mockTeams.Count > 0)
            {
                _context.Teams.RemoveRange(mockTeams);
                await _context.SaveChangesAsync();
            }

            if (mockUsers.Count > 0)
            {
                _context.Users.RemoveRange(mockUsers);
                await _context.SaveChangesAsync();
            }
        }

        private async Task RemoveExistingTransferHistoryTestDataAsync(int userId)
        {
            var testTeamIds = await _context.Teams
                .Where(team => team.TeamName.StartsWith(TransferHistoryTestTeamPrefix))
                .Select(team => team.Id)
                .ToListAsync();

            var testTransfers = await _context.Transfers
                .Where(transfer => transfer.UserId == userId
                    && (transfer.Notes.StartsWith(TransferHistoryTestNotePrefix)
                        || (transfer.FromTeamId.HasValue && testTeamIds.Contains(transfer.FromTeamId.Value))
                        || (transfer.ToTeamId.HasValue && testTeamIds.Contains(transfer.ToTeamId.Value))))
                .ToListAsync();

            if (testTransfers.Count > 0)
            {
                _context.Transfers.RemoveRange(testTransfers);
            }

            var user = await _context.Users.FirstOrDefaultAsync(candidate => candidate.Id == userId);
            if (user is not null && user.TeamId.HasValue && testTeamIds.Contains(user.TeamId.Value))
            {
                user.TeamId = null;
            }

            await _context.SaveChangesAsync();

            var testTeams = await _context.Teams
                .Where(team => testTeamIds.Contains(team.Id))
                .ToListAsync();

            if (testTeams.Count > 0)
            {
                _context.Teams.RemoveRange(testTeams);
                await _context.SaveChangesAsync();
            }
        }

        private async Task RemoveExistingAwardsSeedDataAsync()
        {
            var awardTeamIds = await _context.Teams
                .Where(team => team.TeamName.StartsWith(AwardSeedTeamPrefix))
                .Select(team => team.Id)
                .ToListAsync();

            var awardUserIds = await _context.Users
                .Where(user => user.PSOID.StartsWith(AwardSeedPsoPrefix))
                .Select(user => user.Id)
                .ToListAsync();

            var awardMatches = await _context.Matches
                .Include(match => match.PlayerStats)
                .Include(match => match.TeamStats)
                .Where(match => match.ResultSource == AwardSeedResultSource
                    || awardTeamIds.Contains(match.HomeTeamId)
                    || awardTeamIds.Contains(match.AwayTeamId))
                .ToListAsync();

            if (awardMatches.Count > 0)
            {
                _context.PlayerStats.RemoveRange(awardMatches.SelectMany(match => match.PlayerStats));
                _context.TeamStats.RemoveRange(awardMatches.SelectMany(match => match.TeamStats));
                _context.Matches.RemoveRange(awardMatches);
            }

            var awardTransfers = await _context.Transfers
                .Where(transfer => awardUserIds.Contains(transfer.UserId)
                    || (transfer.FromTeamId.HasValue && awardTeamIds.Contains(transfer.FromTeamId.Value))
                    || (transfer.ToTeamId.HasValue && awardTeamIds.Contains(transfer.ToTeamId.Value)))
                .ToListAsync();

            if (awardTransfers.Count > 0)
            {
                _context.Transfers.RemoveRange(awardTransfers);
            }

            var awardLftListings = await _context.LftListings
                .Where(listing => awardUserIds.Contains(listing.UserId))
                .ToListAsync();

            if (awardLftListings.Count > 0)
            {
                _context.LftListings.RemoveRange(awardLftListings);
            }

            var awardLfpListings = await _context.LfpListings
                .Where(listing => awardTeamIds.Contains(listing.TeamId) || awardUserIds.Contains(listing.CreatedByUserId))
                .ToListAsync();

            if (awardLfpListings.Count > 0)
            {
                _context.LfpListings.RemoveRange(awardLfpListings);
            }

            await _context.SaveChangesAsync();

            var awardUsers = await _context.Users
                .Where(user => awardUserIds.Contains(user.Id))
                .ToListAsync();

            foreach (var user in awardUsers)
            {
                user.TeamId = null;
            }

            await _context.SaveChangesAsync();

            if (awardUsers.Count > 0)
            {
                _context.Users.RemoveRange(awardUsers);
                await _context.SaveChangesAsync();
            }

            var awardTeams = await _context.Teams
                .Where(team => awardTeamIds.Contains(team.Id))
                .ToListAsync();

            if (awardTeams.Count > 0)
            {
                _context.Teams.RemoveRange(awardTeams);
                await _context.SaveChangesAsync();
            }
        }

        private async Task RemoveExistingPremierEightSeedDataAsync()
        {
            var teamIds = await _context.Teams
                .Where(team => team.TeamName.StartsWith(PremierSeedTeamPrefix))
                .Select(team => team.Id)
                .ToListAsync();

            var userIds = await _context.Users
                .Where(user => user.PSOID.StartsWith(PremierSeedPsoPrefix))
                .Select(user => user.Id)
                .ToListAsync();

            if (teamIds.Count == 0 && userIds.Count == 0)
            {
                return;
            }

            var transfers = await _context.Transfers
                .Where(transfer => userIds.Contains(transfer.UserId)
                    || (transfer.FromTeamId.HasValue && teamIds.Contains(transfer.FromTeamId.Value))
                    || (transfer.ToTeamId.HasValue && teamIds.Contains(transfer.ToTeamId.Value)))
                .ToListAsync();

            if (transfers.Count > 0)
            {
                _context.Transfers.RemoveRange(transfers);
            }

            var lftListings = await _context.LftListings
                .Where(listing => userIds.Contains(listing.UserId))
                .ToListAsync();

            if (lftListings.Count > 0)
            {
                _context.LftListings.RemoveRange(lftListings);
            }

            var lfpListings = await _context.LfpListings
                .Where(listing => teamIds.Contains(listing.TeamId) || userIds.Contains(listing.CreatedByUserId))
                .ToListAsync();

            if (lfpListings.Count > 0)
            {
                _context.LfpListings.RemoveRange(lfpListings);
            }

            await _context.SaveChangesAsync();

            var users = await _context.Users
                .Where(user => userIds.Contains(user.Id))
                .ToListAsync();

            foreach (var user in users)
            {
                user.TeamId = null;
            }

            await _context.SaveChangesAsync();

            if (users.Count > 0)
            {
                _context.Users.RemoveRange(users);
                await _context.SaveChangesAsync();
            }

            var teams = await _context.Teams
                .Where(team => teamIds.Contains(team.Id))
                .ToListAsync();

            if (teams.Count > 0)
            {
                _context.Teams.RemoveRange(teams);
                await _context.SaveChangesAsync();
            }
        }

        private async Task<User> CreateMockUserAsync(string teamName, Division division, string position, int teamIndex, bool isCaptain, Random random)
        {
            return await CreateSeedUserAsync(teamName, division, position, teamIndex, MidSeasonMockPsoPrefix, isCaptain, random);
        }

        private async Task<User> CreateSeedUserAsync(string teamName, Division division, string position, int teamIndex, string psoPrefix, bool isCaptain, Random random)
        {
            var normalizedTeamName = teamName
                .Replace(MidSeasonMockTeamPrefix, string.Empty, StringComparison.OrdinalIgnoreCase)
                .Replace(PremierSeedTeamPrefix, string.Empty, StringComparison.OrdinalIgnoreCase)
                .Trim()
                .Replace(" ", string.Empty, StringComparison.OrdinalIgnoreCase);
            var captainSuffix = isCaptain ? "Captain" : "Player";
            var username = $"{normalizedTeamName}{position}{captainSuffix}";
            var psoid = $"{psoPrefix}{(int)division}_{teamIndex + 1}_{position}_{(isCaptain ? "C" : "P")}";
            var (passwordHash, passwordSalt) = BuildMockPasswordCredentials();

            var user = new User
            {
                Username = username,
                UserID = Guid.NewGuid().ToString(),
                PSOID = psoid,
                AvatarURL = string.Empty,
                ProfileBio = $"{position} for {teamName}. Mid-season mock player used for standings and leaderboard testing.",
                PasswordHash = passwordHash,
                PasswordSalt = passwordSalt,
                SteamId = string.Empty,
                SteamHours = random.Next(120, 1600),
                TeamId = null,
                IsAdmin = false
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();
            return user;
        }

        private static (string PasswordHash, string PasswordSalt) BuildMockPasswordCredentials()
        {
            return BuildPasswordCredentials(MidSeasonMockPassword);
        }

        private static (string PasswordHash, string PasswordSalt) BuildPasswordCredentials(string password)
        {
            var saltBytes = RandomNumberGenerator.GetBytes(32);
            var salt = Convert.ToBase64String(saltBytes);
            var passwordBytes = Encoding.UTF8.GetBytes(password);

            var hashBytes = Rfc2898DeriveBytes.Pbkdf2(
                passwordBytes,
                saltBytes,
                100_000,
                HashAlgorithmName.SHA256,
                32);

            return (Convert.ToBase64String(hashBytes), salt);
        }

        private static List<List<MockMatchPairing>> BuildRoundRobinRounds(int teamCount)
        {
            var indices = Enumerable.Range(0, teamCount).ToList();
            var rounds = new List<List<MockMatchPairing>>();

            for (var round = 0; round < teamCount - 1; round++)
            {
                var pairings = new List<MockMatchPairing>();

                for (var index = 0; index < teamCount / 2; index++)
                {
                    var homeIndex = indices[index];
                    var awayIndex = indices[teamCount - 1 - index];

                    if (round % 2 == 1)
                    {
                        (homeIndex, awayIndex) = (awayIndex, homeIndex);
                    }

                    pairings.Add(new MockMatchPairing(homeIndex, awayIndex));
                }

                rounds.Add(pairings);

                var last = indices[^1];
                indices.RemoveAt(indices.Count - 1);
                indices.Insert(1, last);
            }

            return rounds;
        }

        private async Task CreateMockUpcomingMatchAsync(int homeTeamId, int awayTeamId, int matchday, DateTime matchDate)
        {
            _context.Matches.Add(new Match
            {
                HomeTeamId = homeTeamId,
                AwayTeamId = awayTeamId,
                MatchDate = matchDate,
                Status = MatchStatus.Upcoming,
                Matchday = matchday,
                Leg = 2,
                IsPostponed = false,
                ResultMode = MatchResultMode.Pending,
                ResultReason = string.Empty,
                ResultSource = MidSeasonMockResultSource
            });

            await _context.SaveChangesAsync();
        }

        private async Task CreateMockFinishedMatchAsync(MockTeamRoster homeRoster, MockTeamRoster awayRoster, int matchday, DateTime matchDate, Random random)
        {
            var homeScore = random.Next(0, 6);
            var awayScore = random.Next(0, 6);

            var match = new Match
            {
                HomeTeamId = homeRoster.Team.Id,
                AwayTeamId = awayRoster.Team.Id,
                MatchDate = matchDate,
                Status = MatchStatus.Finished,
                Matchday = matchday,
                Leg = 1,
                IsPostponed = false,
                HomeScore = homeScore,
                AwayScore = awayScore,
                ResultMode = MatchResultMode.UploadedStats,
                ResultReason = "Mid-season mock result",
                ResultSource = MidSeasonMockResultSource
            };

            _context.Matches.Add(match);
            await _context.SaveChangesAsync();

            var homePlayerStats = BuildMockPlayerStats(homeRoster.Players, match.Id, true, homeScore, awayScore, random);
            var awayPlayerStats = BuildMockPlayerStats(awayRoster.Players, match.Id, false, awayScore, homeScore, random);

            _context.PlayerStats.AddRange(homePlayerStats);
            _context.PlayerStats.AddRange(awayPlayerStats);
            _context.TeamStats.Add(BuildMockTeamStats(homeRoster.Team.Id, match.Id, true, homePlayerStats, homeScore, random));
            _context.TeamStats.Add(BuildMockTeamStats(awayRoster.Team.Id, match.Id, false, awayPlayerStats, awayScore, random));

            await _context.SaveChangesAsync();
        }

        private static List<PlayerStats> BuildMockPlayerStats(List<User> players, int matchId, bool isHomeTeam, int goalsFor, int goalsAgainst, Random random)
        {
            var positionLookup = players.ToDictionary(player => player.Id, ExtractMockPosition);
            var stats = players
                .Select(player =>
                {
                    var position = positionLookup[player.Id];
                    var isKeeper = position == "GK";
                    var passes = isKeeper ? random.Next(7, 22) : random.Next(8, 36);
                    var keyPasses = isKeeper ? random.Next(0, 3) : random.Next(0, 5);
                    var assists = 0;
                    var shots = isKeeper ? 0 : random.Next(0, 7);
                    var shotsOnTarget = isKeeper ? 0 : random.Next(0, shots + 1);
                    var tackles = isKeeper ? random.Next(0, 3) : random.Next(2, 24);
                    var keyTackles = isKeeper ? 0 : random.Next(0, Math.Min(tackles, 4) + 1);
                    var interceptions = random.Next(isKeeper ? 0 : 1, isKeeper ? 7 : 18);
                    var keyInterceptions = random.Next(0, Math.Min(interceptions, 4) + 1);
                    var possessionsLost = random.Next(4, 30);
                    var gkSaves = isKeeper ? Math.Max(0, goalsAgainst + random.Next(1, 7) - goalsAgainst) : 0;
                    var gkCatches = isKeeper ? random.Next(0, 7) : 0;
                    var baseRating = position switch
                    {
                        "LW" or "RW" => random.Next(54, 93),
                        "CM" => random.Next(58, 95),
                        "LB" or "RB" => random.Next(56, 94),
                        "GK" => random.Next(52, 96),
                        _ => random.Next(50, 90)
                    };

                    return new PlayerStats
                    {
                        UserId = player.Id,
                        MatchId = matchId,
                        IsHomeTeam = isHomeTeam,
                        Position = position,
                        Passes = passes,
                        KeyPasses = keyPasses,
                        Assists = assists,
                        Shots = shots,
                        ShotsOnTarget = shotsOnTarget,
                        Goals = 0,
                        Tackles = tackles,
                        KeyTackles = keyTackles,
                        Interceptions = interceptions,
                        KeyInterceptions = keyInterceptions,
                        PossessionsLost = possessionsLost,
                        GKSaves = gkSaves,
                        GKCatches = gkCatches,
                        Score = (passes * 6) + (keyPasses * 35) + (shotsOnTarget * 40) + (tackles * 10) + (interceptions * 12) + (gkSaves * 60) - (possessionsLost * 2),
                        OverallRating = baseRating
                    };
                })
                .ToList();

            var scorerPool = stats.Where(playerStats => playerStats.Position != "GK").ToList();
            for (var goalIndex = 0; goalIndex < goalsFor; goalIndex++)
            {
                var scorer = scorerPool[random.Next(0, scorerPool.Count)];
                scorer.Goals += 1;
                scorer.Shots = Math.Max(scorer.Shots, scorer.Goals + random.Next(0, 3));
                scorer.ShotsOnTarget = Math.Max(scorer.ShotsOnTarget, scorer.Goals);
                scorer.Score += 180;
                scorer.OverallRating = Math.Min(100, (scorer.OverallRating ?? 65) + 4);

                var assisterCandidates = scorerPool.Where(playerStats => playerStats.UserId != scorer.UserId).ToList();
                if (assisterCandidates.Count > 0 && random.NextDouble() > 0.2)
                {
                    var assister = assisterCandidates[random.Next(0, assisterCandidates.Count)];
                    assister.Assists += 1;
                    assister.KeyPasses = Math.Max(assister.KeyPasses, assister.Assists);
                    assister.Score += 110;
                    assister.OverallRating = Math.Min(100, (assister.OverallRating ?? 65) + 2);
                }
            }

            return stats;
        }

        private static TeamStats BuildMockTeamStats(int teamId, int matchId, bool isHomeTeam, List<PlayerStats> playerStats, int goals, Random random)
        {
            return new TeamStats
            {
                MatchId = matchId,
                TeamId = teamId,
                IsHomeTeam = isHomeTeam,
                Passes = playerStats.Sum(player => player.Passes),
                KeyPasses = playerStats.Sum(player => player.KeyPasses),
                Assists = playerStats.Sum(player => player.Assists),
                Shots = playerStats.Sum(player => player.Shots),
                ShotsOnTarget = playerStats.Sum(player => player.ShotsOnTarget),
                Goals = goals,
                Tackles = playerStats.Sum(player => player.Tackles),
                KeyTackles = playerStats.Sum(player => player.KeyTackles),
                Interceptions = playerStats.Sum(player => player.Interceptions),
                KeyInterceptions = playerStats.Sum(player => player.KeyInterceptions),
                Possession = random.Next(42, 59),
                PossessionsLost = playerStats.Sum(player => player.PossessionsLost),
                Fouls = random.Next(0, 6),
                Offsides = random.Next(0, 3),
                Handballs = random.Next(0, 2),
                SetPieceTimeouts = random.Next(0, 2),
                FreeKicks = random.Next(0, 5),
                Penalties = random.Next(0, 2),
                GoalKicks = random.Next(1, 10),
                CornerKicks = random.Next(0, 9),
                ThrowIns = random.Next(5, 20),
                YellowCards = random.Next(0, 3),
                RedCards = random.Next(0, 2) == 0 ? 0 : random.Next(0, 2)
            };
        }

        private static string ExtractMockPosition(User player)
        {
            var parts = player.PSOID.Split('_', StringSplitOptions.RemoveEmptyEntries);
            return parts.Length >= 3 ? parts[^2].ToUpperInvariant() : "CM";
        }

        private async Task<bool> CurrentUserIsAdminAsync()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return false;
            }

            return await _context.Users
                .Where(u => u.Id == userId)
                .Select(u => u.IsAdmin)
                .FirstOrDefaultAsync();
        }

        private int? GetCurrentUserId()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claimValue, out var userId) ? userId : null;
        }

        private async Task<LeagueSettings> GetOrCreateSettingsAsync()
        {
            var settings = await _context.LeagueSettings.FirstOrDefaultAsync();
            if (settings is not null)
            {
                return settings;
            }

            settings = new LeagueSettings();
            _context.LeagueSettings.Add(settings);
            await _context.SaveChangesAsync();
            return settings;
        }

        private static LeagueSettingsDTO MapSettings(LeagueSettings settings)
        {
            return new LeagueSettingsDTO
            {
                IsTransferWindowOpen = settings.IsTransferWindowOpen,
                AreTeamsDeletable = settings.AreTeamsDeletable
            };
        }

        private async Task<Team> GetOrCreateMockTeamAsync(string teamName, int ownerId)
        {
            var team = await _context.Teams.FirstOrDefaultAsync(candidate => candidate.TeamName == teamName);
            if (team is not null)
            {
                return team;
            }

            team = new Team
            {
                TeamName = teamName,
                TeamLogo = string.Empty,
                Division = Division.Premier,
                OwnerId = ownerId
            };

            _context.Teams.Add(team);
            await _context.SaveChangesAsync();
            return team;
        }

        private static (JsonElement HomeTeamStats, JsonElement AwayTeamStats, JsonElement PlayerStats, bool IsHomeTeam)? SelectMockSample(JsonElement root, User user)
        {
            var team1Stats = root.GetProperty("team1Stats");
            var team2Stats = root.GetProperty("team2Stats");

            if (root.TryGetProperty("team1PlayerStats", out var team1Players))
            {
                foreach (var player in team1Players.EnumerateArray())
                {
                    if (PlayerMatchesUser(player, user))
                    {
                        return (team1Stats, team2Stats, player, true);
                    }
                }
            }

            if (root.TryGetProperty("team2PlayerStats", out var team2Players))
            {
                foreach (var player in team2Players.EnumerateArray())
                {
                    if (PlayerMatchesUser(player, user))
                    {
                        return (team1Stats, team2Stats, player, false);
                    }
                }
            }

            if (root.TryGetProperty("team1PlayerStats", out team1Players))
            {
                var fallback = SelectFallbackOutfieldPlayer(team1Players);
                if (fallback.HasValue)
                {
                    return (team1Stats, team2Stats, fallback.Value, true);
                }
            }

            if (root.TryGetProperty("team2PlayerStats", out team2Players))
            {
                var fallback = SelectFallbackOutfieldPlayer(team2Players);
                if (fallback.HasValue)
                {
                    return (team1Stats, team2Stats, fallback.Value, false);
                }
            }

            return null;
        }

        private static bool PlayerMatchesUser(JsonElement player, User user)
        {
            var playerId = ReadString(player, "playerId");
            var playerName = ReadString(player, "playerName");

            return (!string.IsNullOrWhiteSpace(playerId) && string.Equals(playerId, user.PSOID, StringComparison.OrdinalIgnoreCase))
                || (!string.IsNullOrWhiteSpace(playerName) && string.Equals(playerName, user.Username, StringComparison.OrdinalIgnoreCase));
        }

        private static JsonElement? SelectFallbackOutfieldPlayer(JsonElement players)
        {
            JsonElement? best = null;
            var bestScore = int.MinValue;

            foreach (var player in players.EnumerateArray())
            {
                var position = ReadString(player, "postion").ToUpperInvariant();
                if (position == "GK")
                {
                    continue;
                }

                var score = ReadInt(player, "score");
                if (score > bestScore)
                {
                    best = player;
                    bestScore = score;
                }
            }

            return best;
        }

        private static PlayerStats MapPlayerStats(JsonElement source, int userId, int matchId, bool isHomeTeam)
        {
            return new PlayerStats
            {
                MatchId = matchId,
                UserId = userId,
                IsHomeTeam = isHomeTeam,
                Position = ReadString(source, "postion"),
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
                PossessionsLost = ReadInt(source, "possessionsLost"),
                GKSaves = ReadNullableInt(source, "gKSaves"),
                GKCatches = ReadNullableInt(source, "gKCatches"),
                Score = ReadInt(source, "score"),
                OverallRating = ReadNullableInt(source, "overallRating")
            };
        }

        private static TeamStats MapTeamStats(JsonElement source, int matchId, int teamId, bool isHomeTeam)
        {
            return new TeamStats
            {
                MatchId = matchId,
                TeamId = teamId,
                IsHomeTeam = isHomeTeam,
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

        private static string ReadString(JsonElement source, string propertyName)
        {
            return source.TryGetProperty(propertyName, out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString() ?? string.Empty
                : string.Empty;
        }

        private static int ReadInt(JsonElement source, string propertyName)
        {
            if (!source.TryGetProperty(propertyName, out var value))
            {
                return 0;
            }

            if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var intValue))
            {
                return intValue;
            }

            if (value.ValueKind == JsonValueKind.String && int.TryParse(value.GetString(), out intValue))
            {
                return intValue;
            }

            return 0;
        }

        private static int? ReadNullableInt(JsonElement source, string propertyName)
        {
            if (!source.TryGetProperty(propertyName, out var value))
            {
                return null;
            }

            if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var intValue))
            {
                return intValue;
            }

            if (value.ValueKind == JsonValueKind.String && int.TryParse(value.GetString(), out intValue))
            {
                return intValue;
            }

            return null;
        }

        private record MockTeamRoster(Team Team, List<User> Players);

        private record MockMatchPairing(int HomeIndex, int AwayIndex);

    }
}
