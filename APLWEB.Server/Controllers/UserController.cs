using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Text;
using System.Text.Json;
using APLWEB.Server.Data;
using APLWEB.Server.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.WebUtilities;
using System.Net;
using System.Net.Http.Headers;
using System.Globalization;
using System.Xml.Linq;
using APLWEB.Server.Utilities;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class UsersController : ControllerBase
    {
        private const int MaxReasonableSteamHours = 100_000;

        private readonly AppDbContext _context;
        private readonly IConfiguration _config;
        private readonly IHttpClientFactory _httpClientFactory;

        public UsersController(AppDbContext context, IConfiguration config, IHttpClientFactory httpClientFactory)
        {
            _context = context;
            _config = config;
            _httpClientFactory = httpClientFactory;
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterDTO dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var username = dto.Username?.Trim() ?? string.Empty;
            var password = dto.Password ?? string.Empty;
            var psoid = dto.PSOID?.Trim() ?? string.Empty;

            if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(psoid))
            {
                return BadRequest(new { message = "Username, password, and PSO ID are required." });
            }

            if (await _context.Users.AnyAsync(u => u.Username == username))
                return BadRequest(new { message = "Username already exists." });

            var botRegistration = TryGetTrustedBotRegistration(dto);
            if (botRegistration.HasValue)
            {
                var duplicateDiscordOwner = await _context.Users
                    .AsNoTracking()
                    .Where(existing => existing.DiscordId == botRegistration.Value.DiscordId)
                    .Select(existing => existing.Username)
                    .FirstOrDefaultAsync();

                if (!string.IsNullOrWhiteSpace(duplicateDiscordOwner))
                {
                    return BadRequest(new { message = $"This Discord account is already linked to {duplicateDiscordOwner}." });
                }
            }

            byte[] saltBytes = RandomNumberGenerator.GetBytes(32);
            string salt = Convert.ToBase64String(saltBytes);
            string hash = HashPassword(password, salt);

            var user = new User
            {
                Username = username,
                UserID = Guid.NewGuid().ToString(),
                PSOID = psoid,
                PasswordHash = hash,
                PasswordSalt = salt
            };

            if (botRegistration.HasValue)
            {
                user.DiscordId = botRegistration.Value.DiscordId;
                user.DiscordUsername = botRegistration.Value.DiscordUsername;
                user.DiscordAvatarUrl = botRegistration.Value.DiscordAvatarUrl;

                if (!string.IsNullOrWhiteSpace(botRegistration.Value.DiscordAvatarUrl))
                {
                    user.AvatarURL = botRegistration.Value.DiscordAvatarUrl;
                }
            }

            _context.Users.Add(user);
            await _context.SaveChangesAsync();
            await SendSignupLogAsync(user);

            return Ok(new { message = "User registered successfully.", userId = user.Id });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDTO dto)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var username = dto.Username?.Trim() ?? string.Empty;
            var password = dto.Password ?? string.Empty;

            if (string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password))
            {
                return Unauthorized(new { message = "Invalid username or password." });
            }

            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.Username.ToLower() == username.ToLower());

            if (user == null)
                return Unauthorized(new { message = "Invalid username or password." });

            var loginVerified = VerifyPassword(password, user.PasswordSalt, user.PasswordHash, out var shouldUpgradeHash);
            if (!loginVerified)
                return Unauthorized(new { message = "Invalid username or password." });

            if (shouldUpgradeHash)
            {
                var upgradedSaltBytes = RandomNumberGenerator.GetBytes(32);
                user.PasswordSalt = Convert.ToBase64String(upgradedSaltBytes);
                user.PasswordHash = HashPassword(password, user.PasswordSalt);
                await _context.SaveChangesAsync();
            }

            string token = GenerateJwt(user);

            return Ok(new
            {
                token,
                user = new
                {
                    user.Id,
                    user.Username,
                    user.PSOID,
                    user.AvatarURL,
                    user.IsAdmin,
                    user.TeamId
                }
            });
        }

        [Authorize]
        [HttpGet("directory")]
        public async Task<IActionResult> GetDirectory()
        {
            var users = await _context.Users
                .AsNoTracking()
                .OrderBy(u => u.Username)
                .Select(u => new UserDirectoryDTO
                {
                    Id = u.Id,
                    Username = u.Username,
                    PSOID = u.PSOID,
                    AvatarURL = u.AvatarURL,
                    IsAdmin = u.IsAdmin,
                    TeamId = u.TeamId
                })
                .ToListAsync();

            return Ok(users);
        }

        [Authorize]
        [HttpGet("me")]
        public async Task<ActionResult<CurrentUserContextDTO>> GetCurrentUserContext()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var user = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == userId);

            if (user is null)
            {
                return Unauthorized();
            }

            var ownedTeamId = await _context.Teams
                .Where(team => team.OwnerId == user.Id)
                .Select(team => (int?)team.Id)
                .FirstOrDefaultAsync();

            var myLft = await _context.LftListings
                .AsNoTracking()
                .Include(listing => listing.User)
                .Where(listing => listing.UserId == user.Id && listing.IsActive)
                .OrderByDescending(listing => listing.UpdatedAt)
                .FirstOrDefaultAsync();

            var myLfp = ownedTeamId.HasValue
                ? await _context.LfpListings
                    .AsNoTracking()
                    .Include(listing => listing.Team)
                    .Where(listing => listing.TeamId == ownedTeamId.Value && listing.IsActive)
                    .OrderByDescending(listing => listing.UpdatedAt)
                    .FirstOrDefaultAsync()
                : null;

            return Ok(new CurrentUserContextDTO
            {
                Id = user.Id,
                Username = user.Username,
                AvatarURL = user.AvatarURL,
                TeamId = user.TeamId,
                OwnedTeamId = ownedTeamId,
                IsAdmin = user.IsAdmin,
                DiscordLinked = !string.IsNullOrWhiteSpace(user.DiscordId),
                DiscordUsername = user.DiscordUsername,
                DiscordAvatarURL = user.DiscordAvatarUrl,
                SteamLinked = !string.IsNullOrWhiteSpace(user.SteamId),
                SteamHours = user.SteamHours,
                MyLftListing = myLft is null ? null : new LftListingDTO
                {
                    Id = myLft.Id,
                    UserId = myLft.UserId,
                    Username = user.Username,
                    AvatarURL = user.AvatarURL,
                    Description = myLft.Description,
                    Positions = SplitPositions(myLft.PositionsCsv),
                    SteamLinked = !string.IsNullOrWhiteSpace(user.SteamId),
                    SteamHours = user.SteamHours,
                    UpdatedAt = myLft.UpdatedAt
                },
                MyLfpListing = myLfp is null ? null : new LfpListingDTO
                {
                    Id = myLfp.Id,
                    TeamId = myLfp.TeamId,
                    TeamName = myLfp.Team.TeamName,
                    Description = myLfp.Description,
                    PreferredPositions = SplitPositions(myLfp.PreferredPositionsCsv),
                    UpdatedAt = myLfp.UpdatedAt
                }
            });
        }

        [Authorize]
        [HttpGet("profile")]
        public async Task<ActionResult<CurrentUserProfileDTO>> GetProfile()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var profile = await BuildCurrentUserProfileAsync(userId);
            if (profile is null)
            {
                return Unauthorized();
            }

            return Ok(profile);
        }

        [Authorize]
        [HttpPut("profile")]
        public async Task<ActionResult<CurrentUserProfileDTO>> UpdateProfile(UpdatePlayerProfileDTO dto)
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);
            if (user is null)
            {
                return Unauthorized();
            }

            if (dto.Username is not null)
            {
                var username = NormalizeEditableUsername(dto.Username);
                var usernameError = ValidateEditableUsername(username);
                if (usernameError is not null)
                {
                    return BadRequest(new { message = usernameError });
                }

                var usernameTaken = await _context.Users.AnyAsync(existing =>
                    existing.Id != user.Id && existing.Username.ToLower() == username.ToLower());
                if (usernameTaken)
                {
                    return Conflict(new { message = "Username already exists." });
                }

                user.Username = username;
            }

            var avatarUrl = dto.AvatarURL?.Trim() ?? string.Empty;
            var cardImageUrl = dto.CardImageURL?.Trim() ?? string.Empty;
            var avatarError = ValidateOptionalHttpUrl(avatarUrl, "Profile picture");
            if (avatarError is not null)
            {
                return BadRequest(new { message = avatarError });
            }

            var cardImageError = ValidateOptionalHttpUrl(cardImageUrl, "Card image");
            if (cardImageError is not null)
            {
                return BadRequest(new { message = cardImageError });
            }

            user.AvatarURL = avatarUrl;
            user.CardImageURL = cardImageUrl;
            user.ProfileBio = SanitizeProfileBio(dto.ProfileBio);

            await _context.SaveChangesAsync();

            var profile = await BuildCurrentUserProfileAsync(user.Id);
            return Ok(profile);
        }

        [Authorize]
        [HttpGet("profile/{userId:int}")]
        public async Task<ActionResult<CurrentUserProfileDTO>> GetProfileById(int userId)
        {
            var profile = await BuildCurrentUserProfileAsync(userId);
            if (profile is null)
            {
                return NotFound(new { message = "Profile was not found." });
            }

            return Ok(profile);
        }

        [Authorize]
        [HttpPost("profile/steam-auth-url")]
        public IActionResult BeginSteamAuth(BeginSteamAuthDTO dto)
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var returnUrl = dto.ReturnUrl?.Trim() ?? string.Empty;
            if (!Uri.TryCreate(returnUrl, UriKind.Absolute, out var parsedReturnUrl))
            {
                return BadRequest(new { message = "Return URL must be a valid absolute URL." });
            }

            if (parsedReturnUrl.Scheme is not ("http" or "https"))
            {
                return BadRequest(new { message = "Return URL must use http or https." });
            }

            var state = BuildSteamAuthStateToken(userId, parsedReturnUrl.ToString());
            var callbackUrl = $"{Request.Scheme}://{Request.Host}/api/users/profile/steam-callback";
            var steamUrl = QueryHelpers.AddQueryString("https://steamcommunity.com/openid/login", new Dictionary<string, string?>
            {
                ["openid.ns"] = "http://specs.openid.net/auth/2.0",
                ["openid.mode"] = "checkid_setup",
                ["openid.return_to"] = QueryHelpers.AddQueryString(callbackUrl, "state", state),
                ["openid.realm"] = $"{Request.Scheme}://{Request.Host}",
                ["openid.identity"] = "http://specs.openid.net/auth/2.0/identifier_select",
                ["openid.claimed_id"] = "http://specs.openid.net/auth/2.0/identifier_select",
            });

            return Ok(new { url = steamUrl });
        }

        [HttpGet("profile/steam-callback")]
        public async Task<IActionResult> SteamCallback([FromQuery] string state)
        {
            var callbackState = ValidateSteamAuthStateToken(state);
            if (callbackState is null)
            {
                return Redirect("/profile?steam=invalid");
            }

            var stateValue = callbackState.Value;

            if (!await VerifySteamOpenIdResponseAsync())
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "steam", "denied"));
            }

            var claimedId = Request.Query["openid.claimed_id"].ToString();
            var match = Regex.Match(claimedId, @"(\d{17})$");
            if (!match.Success)
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "steam", "invalid"));
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == stateValue.UserId);
            if (user is null)
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "steam", "missing-user"));
            }

            user.SteamId = match.Groups[1].Value;
            user.SteamHours = await GetPsoHoursAsync(user.SteamId);

            await _context.SaveChangesAsync();

            return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, new Dictionary<string, string?>
            {
                ["steam"] = "linked",
                ["hours"] = (user.SteamHours ?? 0).ToString(CultureInfo.InvariantCulture),
            }));
        }

        [Authorize]
        [HttpPost("profile/discord-auth-url")]
        public IActionResult BeginDiscordAuth(BeginDiscordAuthDTO dto)
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var returnUrl = dto.ReturnUrl?.Trim() ?? string.Empty;
            if (!Uri.TryCreate(returnUrl, UriKind.Absolute, out var parsedReturnUrl))
            {
                return BadRequest(new { message = "Return URL must be a valid absolute URL." });
            }

            if (parsedReturnUrl.Scheme is not ("http" or "https"))
            {
                return BadRequest(new { message = "Return URL must use http or https." });
            }

            var clientId = _config["Discord:ClientId"];
            if (string.IsNullOrWhiteSpace(clientId))
            {
                return BadRequest(new { message = "Discord login is not configured on the server." });
            }

            var state = BuildDiscordAuthStateToken(userId, parsedReturnUrl.ToString());
            var callbackUrl = $"{Request.Scheme}://{Request.Host}/api/users/profile/discord-callback";
            var discordUrl = QueryHelpers.AddQueryString("https://discord.com/oauth2/authorize", new Dictionary<string, string?>
            {
                ["client_id"] = clientId,
                ["response_type"] = "code",
                ["redirect_uri"] = callbackUrl,
                ["scope"] = "identify",
                ["prompt"] = "consent",
                ["state"] = state
            });

            return Ok(new { url = discordUrl });
        }

        [HttpGet("profile/discord-callback")]
        public async Task<IActionResult> DiscordCallback([FromQuery] string state, [FromQuery] string? code, [FromQuery] string? error)
        {
            var callbackState = ValidateDiscordAuthStateToken(state);
            if (callbackState is null)
            {
                return Redirect("/profile?discord=invalid");
            }

            var stateValue = callbackState.Value;
            if (!string.IsNullOrWhiteSpace(error) || string.IsNullOrWhiteSpace(code))
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "discord", "denied"));
            }

            var discordUser = await ExchangeDiscordCodeAsync(code);
            if (discordUser is null)
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "discord", "invalid"));
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == stateValue.UserId);
            if (user is null)
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "discord", "missing-user"));
            }

            var duplicateOwner = await _context.Users
                .Where(existing => existing.DiscordId == discordUser.Value.DiscordId && existing.Id != user.Id)
                .Select(existing => existing.Id)
                .FirstOrDefaultAsync();

            if (duplicateOwner != 0)
            {
                return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, "discord", "taken"));
            }

            user.DiscordId = discordUser.Value.DiscordId;
            user.DiscordUsername = discordUser.Value.Username;
            user.DiscordAvatarUrl = discordUser.Value.AvatarUrl;
            if (!string.IsNullOrWhiteSpace(discordUser.Value.AvatarUrl))
            {
                user.AvatarURL = discordUser.Value.AvatarUrl;
            }

            await _context.SaveChangesAsync();

            return Redirect(QueryHelpers.AddQueryString(stateValue.ReturnUrl, new Dictionary<string, string?>
            {
                ["discord"] = "linked",
                ["discordUser"] = user.DiscordUsername
            }));
        }

        [Authorize]
        [HttpDelete("profile/discord-link")]
        public async Task<ActionResult<CurrentUserProfileDTO>> UnlinkDiscordProfile()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);
            if (user is null)
            {
                return Unauthorized();
            }

            user.DiscordId = string.Empty;
            user.DiscordUsername = string.Empty;
            user.DiscordAvatarUrl = string.Empty;

            await _context.SaveChangesAsync();

            var profile = await BuildCurrentUserProfileAsync(user.Id);
            return Ok(profile);
        }

        [Authorize]
        [HttpPost("profile/steam-link")]
        public async Task<ActionResult<CurrentUserProfileDTO>> LinkSteamProfile(LinkSteamProfileDTO dto)
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);
            if (user is null)
            {
                return Unauthorized();
            }

            var input = dto.SteamProfile?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(input))
            {
                return BadRequest(new { message = "Enter a Steam profile URL, vanity name, or SteamID64." });
            }

            var resolved = await ResolveSteamProfileAsync(input);
            if (resolved is null)
            {
                return BadRequest(new { message = "Steam profile could not be resolved. Make sure the profile exists and is public." });
            }

            user.SteamId = resolved.Value.SteamId64;
            user.SteamHours = resolved.Value.PsoHours;

            await _context.SaveChangesAsync();

            var profile = await BuildCurrentUserProfileAsync(user.Id);
            return Ok(profile);
        }

        [Authorize]
        [HttpDelete("profile/steam-link")]
        public async Task<ActionResult<CurrentUserProfileDTO>> UnlinkSteamProfile()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return Unauthorized();
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);
            if (user is null)
            {
                return Unauthorized();
            }

            user.SteamId = string.Empty;
            user.SteamHours = null;

            await _context.SaveChangesAsync();

            var profile = await BuildCurrentUserProfileAsync(user.Id);
            return Ok(profile);
        }

        // Helpers
        // -------------------------------------------------------

        private async Task<CurrentUserProfileDTO?> BuildCurrentUserProfileAsync(int userId)
        {
            var user = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.Id == userId);

            if (user is null)
            {
                return null;
            }

            var team = user.TeamId.HasValue
                ? await _context.Teams
                    .AsNoTracking()
                    .Include(t => t.Owner)
                    .Include(t => t.CoOwner)
                    .FirstOrDefaultAsync(t => t.Id == user.TeamId.Value)
                : null;

            var membersCount = team is null
                ? 0
                : await _context.Users.CountAsync(member => member.TeamId == team.Id);

            var stats = await _context.PlayerStats
                .AsNoTracking()
                .Include(playerStats => playerStats.Match)
                    .ThenInclude(match => match.HomeTeam)
                .Include(playerStats => playerStats.Match)
                    .ThenInclude(match => match.AwayTeam)
                .Include(playerStats => playerStats.Match)
                    .ThenInclude(match => match.LineupEntries)
                .Where(playerStats => playerStats.UserId == user.Id)
                .OrderByDescending(playerStats => playerStats.Match.MatchDate)
                .ThenByDescending(playerStats => playerStats.CreatedAt)
                .ToListAsync();

            stats = stats
                .Where(playerStats => !IsSubstituteStat(playerStats))
                .ToList();

            var transfers = await _context.Transfers
                .AsNoTracking()
                .Where(transfer => transfer.UserId == user.Id)
                .Include(transfer => transfer.User)
                .Include(transfer => transfer.FromTeam)
                .Include(transfer => transfer.ToTeam)
                .OrderByDescending(transfer => transfer.TransferDate)
                .Take(25)
                .ToListAsync();

            return new CurrentUserProfileDTO
            {
                Id = user.Id,
                Username = user.Username,
                PSOID = user.PSOID,
                AvatarURL = user.AvatarURL,
                CardImageURL = user.CardImageURL,
                ProfileBio = user.ProfileBio,
                IsAdmin = user.IsAdmin,
                DiscordLinked = !string.IsNullOrWhiteSpace(user.DiscordId),
                DiscordUsername = user.DiscordUsername,
                DiscordAvatarURL = user.DiscordAvatarUrl,
                SteamLinked = !string.IsNullOrWhiteSpace(user.SteamId),
                SteamHours = user.SteamHours,
                Team = team is null ? null : new ProfileTeamSummaryDTO
                {
                    Id = team.Id,
                    TeamName = team.TeamName,
                    TeamLogo = team.TeamLogo,
                    Division = team.Division.ToString(),
                    MembersCount = membersCount,
                    Captain = new TeamOwnerDTO
                    {
                        Id = team.Owner.Id,
                        Username = team.Owner.Username,
                        PSOID = team.Owner.PSOID,
                        AvatarURL = team.Owner.AvatarURL,
                        IsAdmin = team.Owner.IsAdmin
                    },
                    CoOwner = team.CoOwner is null ? null : new TeamOwnerDTO
                    {
                        Id = team.CoOwner.Id,
                        Username = team.CoOwner.Username,
                        PSOID = team.CoOwner.PSOID,
                        AvatarURL = team.CoOwner.AvatarURL,
                        IsAdmin = team.CoOwner.IsAdmin
                    }
                },
                Stats = BuildProfileStats(stats),
                MatchHistory = stats.Select(MapProfileMatchHistory).ToList(),
                TransferHistory = transfers.Select(MapTransfer).ToList()
            };
        }

        private static string HashPassword(string password, string salt)
        {
            byte[] saltBytes = Convert.FromBase64String(salt);
            byte[] passwordBytes = Encoding.UTF8.GetBytes(password);

            byte[] hash = Rfc2898DeriveBytes.Pbkdf2(
                passwordBytes,
                saltBytes,
                iterations: 100_000,
                hashAlgorithm: HashAlgorithmName.SHA256,
                outputLength: 32
            );

            return Convert.ToBase64String(hash);
        }

        private static bool VerifyPassword(string password, string salt, string storedHash, out bool shouldUpgradeHash)
        {
            shouldUpgradeHash = false;

            if (string.IsNullOrWhiteSpace(password) || string.IsNullOrWhiteSpace(salt) || string.IsNullOrWhiteSpace(storedHash))
            {
                return false;
            }

            if (VerifyPbkdf2Password(password, salt, storedHash))
            {
                return true;
            }

            if (VerifyLegacyHmacSha512Password(password, salt, storedHash))
            {
                shouldUpgradeHash = true;
                return true;
            }

            return false;
        }

        private static bool VerifyPbkdf2Password(string password, string salt, string storedHash)
        {
            try
            {
                var saltBytes = Convert.FromBase64String(salt);
                var passwordBytes = Encoding.UTF8.GetBytes(password);
                var candidates = new (HashAlgorithmName Algorithm, int Iterations)[]
                {
                    (HashAlgorithmName.SHA256, 100_000),
                    (HashAlgorithmName.SHA256, 10_000),
                    (HashAlgorithmName.SHA256, 1_000),
                    (HashAlgorithmName.SHA512, 100_000),
                    (HashAlgorithmName.SHA512, 10_000),
                    (HashAlgorithmName.SHA512, 1_000),
                    (HashAlgorithmName.SHA1, 100_000),
                    (HashAlgorithmName.SHA1, 10_000),
                    (HashAlgorithmName.SHA1, 1_000),
                };

                foreach (var candidate in candidates)
                {
                    var hashBytes = Rfc2898DeriveBytes.Pbkdf2(
                        passwordBytes,
                        saltBytes,
                        candidate.Iterations,
                        candidate.Algorithm,
                        32
                    );

                    var computedHash = Convert.ToBase64String(hashBytes);
                    if (FixedTimeEquals(computedHash, storedHash))
                    {
                        return true;
                    }
                }

                return false;
            }
            catch
            {
                return false;
            }
        }

        private static bool VerifyLegacyHmacSha512Password(string password, string salt, string storedHash)
        {
            try
            {
                var saltBytes = Convert.FromBase64String(salt);
                var storedHashBytes = Convert.FromBase64String(storedHash);

                using var hmac = new HMACSHA512(saltBytes);
                var computedHashBytes = hmac.ComputeHash(Encoding.UTF8.GetBytes(password));
                return CryptographicOperations.FixedTimeEquals(computedHashBytes, storedHashBytes);
            }
            catch
            {
                return false;
            }
        }

        private static bool FixedTimeEquals(string left, string right)
        {
            var leftBytes = Encoding.UTF8.GetBytes(left);
            var rightBytes = Encoding.UTF8.GetBytes(right);
            return CryptographicOperations.FixedTimeEquals(leftBytes, rightBytes);
        }

        private string GenerateJwt(User user)
        {
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                new Claim(ClaimTypes.Name,            user.Username),
                new Claim(ClaimTypes.Role,            user.IsAdmin ? "Admin" : "User"),
                new Claim("isAdmin",                  user.IsAdmin.ToString()),
            };

            var token = new JwtSecurityToken(
                issuer: _config["Jwt:Issuer"],
                audience: _config["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddDays(7),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        private static List<string> SplitPositions(string csv)
        {
            return csv
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .ToList();
        }

        private static string? ValidateOptionalHttpUrl(string value, string label)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return null;
            }

            if (!Uri.TryCreate(value, UriKind.Absolute, out var parsedUrl))
            {
                return $"{label} must be a valid absolute URL.";
            }

            if (parsedUrl.Scheme is not ("http" or "https"))
            {
                return $"{label} must use http or https.";
            }

            return null;
        }

        private static PlayerProfileStatsDTO BuildProfileStats(List<PlayerStats> stats)
        {
            var shootingStrength = CalculateStrength(
                stats.Sum(item => item.Shots),
                stats.Sum(item => item.ShotsOnTarget),
                stats.Sum(item => item.Goals));

            var passingStrength = CalculateStrength(
                stats.Sum(item => item.Passes),
                stats.Sum(item => item.KeyPasses),
                stats.Sum(item => item.Assists));

            var defenceStrength = CalculateDefenceStrength(
                stats.Sum(item => item.Tackles),
                stats.Sum(item => item.KeyTackles),
                stats.Sum(item => item.Interceptions),
                stats.Sum(item => item.KeyInterceptions));

            var goalkeepingStrength = CalculateGoalkeepingStrength(
                stats.Sum(item => item.GKSaves ?? 0),
                stats.Sum(item => item.GKCatches ?? 0));

            var calculatedRating = PerformanceRating.AveragePlayerStatsOrNull(stats) ?? 0;

            var primaryPosition = stats
                .Where(item => !string.IsNullOrWhiteSpace(item.Position))
                .GroupBy(item => item.Position.Trim().ToUpperInvariant())
                .OrderByDescending(group => group.Count())
                .ThenBy(group => group.Key)
                .Select(group => group.Key)
                .FirstOrDefault() ?? "N/A";

            var recentForm = stats
                .Take(5)
                .Select(PerformanceRating.FromStats)
                .ToList();

            return new PlayerProfileStatsDTO
            {
                MatchesPlayed = stats.Count,
                AverageRating = stats.Count == 0 ? null : calculatedRating,
                AverageScore = stats.Count == 0 ? 0 : Math.Round(stats.Average(item => item.Score), 1),
                ShootingStrength = shootingStrength,
                PassingStrength = passingStrength,
                DefenceStrength = defenceStrength,
                GoalkeepingStrength = goalkeepingStrength,
                PrimaryPosition = primaryPosition,
                RecentForm = recentForm,
                Goals = stats.Sum(item => item.Goals),
                Assists = stats.Sum(item => item.Assists),
                Passes = stats.Sum(item => item.Passes),
                KeyPasses = stats.Sum(item => item.KeyPasses),
                Shots = stats.Sum(item => item.Shots),
                ShotsOnTarget = stats.Sum(item => item.ShotsOnTarget),
                Tackles = stats.Sum(item => item.Tackles),
                KeyTackles = stats.Sum(item => item.KeyTackles),
                Interceptions = stats.Sum(item => item.Interceptions),
                KeyInterceptions = stats.Sum(item => item.KeyInterceptions),
                PossessionsLost = stats.Sum(item => item.PossessionsLost),
                GoalkeeperSaves = stats.Sum(item => item.GKSaves ?? 0),
                GoalkeeperCatches = stats.Sum(item => item.GKCatches ?? 0),
                Score = stats.Sum(item => item.Score)
            };
        }

        private static double CalculateStrength(int baseActions, int setupActions, int endActions)
        {
            if (baseActions <= 0 || setupActions <= 0 || endActions < 0)
            {
                return 0;
            }

            var setupRatio = Math.Clamp((double)setupActions / baseActions, 0, 1);
            var finishRatio = Math.Clamp((double)endActions / setupActions, 0, 1);
            return Math.Round(((setupRatio * 0.55) + (finishRatio * 0.45)) * 100, 1);
        }

        private static double CalculateDefenceStrength(int tackles, int keyTackles, int interceptions, int keyInterceptions)
        {
            var components = new List<double>();

            if (tackles > 0)
            {
                components.Add(Math.Clamp((double)keyTackles / tackles, 0, 1));
            }

            if (interceptions > 0)
            {
                components.Add(Math.Clamp((double)keyInterceptions / interceptions, 0, 1));
            }

            return components.Count == 0 ? 0 : Math.Round(components.Average() * 100, 1);
        }

        private static double CalculateGoalkeepingStrength(int saves, int catches)
        {
            var totalActions = saves + catches;
            if (totalActions <= 0)
            {
                return 0;
            }

            return Math.Round((Math.Clamp((double)catches / totalActions, 0, 1) * 100), 1);
        }

        private static TransferResponseDTO MapTransfer(Transfer transfer)
        {
            return new TransferResponseDTO
            {
                Id = transfer.Id,
                UserId = transfer.UserId,
                PlayerName = transfer.User?.Username ?? string.Empty,
                PlayerPsoid = transfer.User?.PSOID ?? string.Empty,
                TransferDate = transfer.TransferDate,
                Notes = transfer.Notes,
                FromTeam = transfer.FromTeam is null ? null : new TransferTeamDTO
                {
                    Id = transfer.FromTeam.Id,
                    TeamName = transfer.FromTeam.TeamName,
                    TeamLogo = transfer.FromTeam.TeamLogo
                },
                ToTeam = transfer.ToTeam is null ? null : new TransferTeamDTO
                {
                    Id = transfer.ToTeam.Id,
                    TeamName = transfer.ToTeam.TeamName,
                    TeamLogo = transfer.ToTeam.TeamLogo
                }
            };
        }

        private static ProfileMatchHistoryDTO MapProfileMatchHistory(PlayerStats playerStats)
        {
            var match = playerStats.Match;
            var ownScore = playerStats.IsHomeTeam ? match.HomeScore : match.AwayScore;
            var opponentScore = playerStats.IsHomeTeam ? match.AwayScore : match.HomeScore;

            var result = "D";
            if (ownScore.HasValue && opponentScore.HasValue)
            {
                if (ownScore > opponentScore)
                {
                    result = "W";
                }
                else if (ownScore < opponentScore)
                {
                    result = "L";
                }
            }

            return new ProfileMatchHistoryDTO
            {
                MatchId = match.Id,
                MatchDate = match.MatchDate,
                HomeTeamName = match.HomeTeam?.TeamName ?? "Home Team",
                AwayTeamName = match.AwayTeam?.TeamName ?? "Away Team",
                HomeScore = match.HomeScore,
                AwayScore = match.AwayScore,
                Position = string.IsNullOrWhiteSpace(playerStats.Position) ? "N/A" : playerStats.Position,
                Score = playerStats.Score,
                Rating = (int)Math.Round(PerformanceRating.FromStats(playerStats)),
                Result = result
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

        private static string NormalizeEditableUsername(string value)
        {
            return Regex.Replace(value ?? string.Empty, @"\s+", " ").Trim();
        }

        private static string? ValidateEditableUsername(string username)
        {
            if (string.IsNullOrWhiteSpace(username))
            {
                return "Username is required.";
            }

            if (username.Length < 2 || username.Length > 40)
            {
                return "Username must be between 2 and 40 characters.";
            }

            if (username.Contains('<') || username.Contains('>') || username.Contains('\0'))
            {
                return "Username contains unsupported characters.";
            }

            if (username.Any(char.IsControl))
            {
                return "Username cannot contain control characters.";
            }

            return null;
        }

        private static string SanitizeProfileBio(string? value)
        {
            var bio = value ?? string.Empty;
            bio = Regex.Replace(bio, "<.*?>", string.Empty);
            bio = bio.Replace("\0", string.Empty).Trim();

            if (bio.Length > 900)
            {
                bio = bio[..900];
            }

            return bio;
        }

        private async Task<(string SteamId64, int PsoHours)?> ResolveSteamProfileAsync(string input)
        {
            var normalized = NormalizeSteamProfileInput(input);
            if (normalized is null)
            {
                return null;
            }

            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
            client.DefaultRequestHeaders.UserAgent.ParseAdd("APLWEB/1.0");

            var profileUrl = normalized.StartsWith("profiles/", StringComparison.OrdinalIgnoreCase)
                ? $"https://steamcommunity.com/{normalized}/?xml=1"
                : $"https://steamcommunity.com/id/{normalized}/?xml=1";

            var profileXml = await client.GetStringAsync(profileUrl);
            var profileDoc = XDocument.Parse(profileXml);
            var steamId64 = profileDoc.Root?.Element("steamID64")?.Value?.Trim();

            if (string.IsNullOrWhiteSpace(steamId64))
            {
                return null;
            }

            var gamesXml = await client.GetStringAsync($"https://steamcommunity.com/profiles/{steamId64}/games?xml=1");
            var gamesDoc = XDocument.Parse(gamesXml);

            var hours = gamesDoc
                .Descendants("game")
                .FirstOrDefault(game => string.Equals(game.Element("appID")?.Value?.Trim(), "1583320", StringComparison.Ordinal))
                ?.Element("hoursOnRecord")
                ?.Value;

            return (steamId64, ParseSteamHours(hours));
        }

        private static string? NormalizeSteamProfileInput(string input)
        {
            var trimmed = input.Trim();

            if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri))
            {
                if (!uri.Host.Contains("steamcommunity.com", StringComparison.OrdinalIgnoreCase))
                {
                    return null;
                }

                var parts = uri.AbsolutePath.Trim('/').Split('/', StringSplitOptions.RemoveEmptyEntries);
                if (parts.Length >= 2 &&
                    (string.Equals(parts[0], "id", StringComparison.OrdinalIgnoreCase) ||
                     string.Equals(parts[0], "profiles", StringComparison.OrdinalIgnoreCase)))
                {
                    return $"{parts[0].ToLowerInvariant()}/{parts[1]}";
                }

                return null;
            }

            if (Regex.IsMatch(trimmed, @"^\d{17}$"))
            {
                return $"profiles/{trimmed}";
            }

            if (Regex.IsMatch(trimmed, @"^[A-Za-z0-9_-]{2,64}$"))
            {
                return trimmed;
            }

            return null;
        }

        private static int ParseSteamHours(string? rawHours)
        {
            if (string.IsNullOrWhiteSpace(rawHours))
            {
                return 0;
            }

            var match = Regex.Match(rawHours, @"[\d.,]+");
            if (!match.Success)
            {
                return 0;
            }

            var normalized = match.Value.Replace(",", string.Empty);
            return double.TryParse(normalized, out var value)
                ? (int)Math.Round(value, MidpointRounding.AwayFromZero)
                : 0;
        }

        private string BuildSteamAuthStateToken(int userId, string returnUrl)
        {
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim("purpose", "steam-link"),
                new Claim("returnUrl", returnUrl),
            };

            var token = new JwtSecurityToken(
                issuer: _config["Jwt:Issuer"],
                audience: _config["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(10),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        private string BuildDiscordAuthStateToken(int userId, string returnUrl)
        {
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim("purpose", "discord-link"),
                new Claim("returnUrl", returnUrl),
            };

            var token = new JwtSecurityToken(
                issuer: _config["Jwt:Issuer"],
                audience: _config["Jwt:Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddMinutes(10),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        private (int UserId, string ReturnUrl)? ValidateSteamAuthStateToken(string? state)
        {
            if (string.IsNullOrWhiteSpace(state))
            {
                return null;
            }

            var tokenHandler = new JwtSecurityTokenHandler();

            try
            {
                var principal = tokenHandler.ValidateToken(state, new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    ValidIssuer = _config["Jwt:Issuer"],
                    ValidAudience = _config["Jwt:Audience"],
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!)),
                    ClockSkew = TimeSpan.FromMinutes(1)
                }, out _);

                var purpose = principal.FindFirstValue("purpose");
                var userIdValue = principal.FindFirstValue(ClaimTypes.NameIdentifier);
                var returnUrl = principal.FindFirstValue("returnUrl");

                if (purpose != "steam-link" || !int.TryParse(userIdValue, out var userId) || string.IsNullOrWhiteSpace(returnUrl))
                {
                    return null;
                }

                return (userId, returnUrl);
            }
            catch
            {
                return null;
            }
        }

        private (int UserId, string ReturnUrl)? ValidateDiscordAuthStateToken(string? state)
        {
            if (string.IsNullOrWhiteSpace(state))
            {
                return null;
            }

            var tokenHandler = new JwtSecurityTokenHandler();

            try
            {
                var principal = tokenHandler.ValidateToken(state, new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateLifetime = true,
                    ValidateIssuerSigningKey = true,
                    ValidIssuer = _config["Jwt:Issuer"],
                    ValidAudience = _config["Jwt:Audience"],
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!)),
                    ClockSkew = TimeSpan.FromMinutes(1)
                }, out _);

                var purpose = principal.FindFirstValue("purpose");
                var userIdValue = principal.FindFirstValue(ClaimTypes.NameIdentifier);
                var returnUrl = principal.FindFirstValue("returnUrl");

                if (purpose != "discord-link" || !int.TryParse(userIdValue, out var userId) || string.IsNullOrWhiteSpace(returnUrl))
                {
                    return null;
                }

                return (userId, returnUrl);
            }
            catch
            {
                return null;
            }
        }

        private async Task<bool> VerifySteamOpenIdResponseAsync()
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
            client.DefaultRequestHeaders.UserAgent.ParseAdd("APLWEB/1.0");

            var values = Request.Query
                .Where(item => item.Key.StartsWith("openid.", StringComparison.Ordinal))
                .ToDictionary(item => item.Key, item => item.Value.ToString());

            values["openid.mode"] = "check_authentication";

            var response = await client.PostAsync("https://steamcommunity.com/openid/login", new FormUrlEncodedContent(values));
            if (!response.IsSuccessStatusCode)
            {
                return false;
            }

            var body = await response.Content.ReadAsStringAsync();
            return body.Contains("is_valid:true", StringComparison.OrdinalIgnoreCase);
        }

        private async Task<int> GetPsoHoursAsync(string steamId64)
        {
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);
            client.DefaultRequestHeaders.UserAgent.ParseAdd("APLWEB/1.0");

            var hoursFromAppEndpoint = await TryGetPsoHoursFromAppEndpointAsync(client, steamId64);
            if (hoursFromAppEndpoint > 0)
            {
                return hoursFromAppEndpoint;
            }

            var gamesXml = await client.GetStringAsync($"https://steamcommunity.com/profiles/{steamId64}/games?xml=1");
            var hoursFromGamesXml = ExtractPsoHoursFromGamesXml(gamesXml);
            if (hoursFromGamesXml > 0)
            {
                return hoursFromGamesXml;
            }

            var profileHtml = await client.GetStringAsync($"https://steamcommunity.com/profiles/{steamId64}");
            var hoursFromProfile = ExtractPsoHoursFromProfileHtml(profileHtml);
            return hoursFromProfile;
        }

        private async Task<(string DiscordId, string Username, string AvatarUrl)?> ExchangeDiscordCodeAsync(string code)
        {
            var clientId = _config["Discord:ClientId"];
            var clientSecret = _config["Discord:ClientSecret"];
            if (string.IsNullOrWhiteSpace(clientId) || string.IsNullOrWhiteSpace(clientSecret))
            {
                return null;
            }

            var callbackUrl = $"{Request.Scheme}://{Request.Host}/api/users/profile/discord-callback";
            var client = _httpClientFactory.CreateClient();
            client.Timeout = TimeSpan.FromSeconds(10);

            var tokenResponse = await client.PostAsync("https://discord.com/api/oauth2/token", new FormUrlEncodedContent(new Dictionary<string, string?>
            {
                ["client_id"] = clientId,
                ["client_secret"] = clientSecret,
                ["grant_type"] = "authorization_code",
                ["code"] = code,
                ["redirect_uri"] = callbackUrl
            }));

            if (!tokenResponse.IsSuccessStatusCode)
            {
                return null;
            }

            using var tokenDocument = JsonDocument.Parse(await tokenResponse.Content.ReadAsStringAsync());
            var accessToken = tokenDocument.RootElement.TryGetProperty("access_token", out var accessTokenElement)
                ? accessTokenElement.GetString()
                : null;

            if (string.IsNullOrWhiteSpace(accessToken))
            {
                return null;
            }

            using var request = new HttpRequestMessage(HttpMethod.Get, "https://discord.com/api/users/@me");
            request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", accessToken);
            var profileResponse = await client.SendAsync(request);
            if (!profileResponse.IsSuccessStatusCode)
            {
                return null;
            }

            using var profileDocument = JsonDocument.Parse(await profileResponse.Content.ReadAsStringAsync());
            var root = profileDocument.RootElement;

            var discordId = root.TryGetProperty("id", out var idElement) ? idElement.GetString() : null;
            var username = root.TryGetProperty("global_name", out var globalNameElement) && !string.IsNullOrWhiteSpace(globalNameElement.GetString())
                ? globalNameElement.GetString()
                : root.TryGetProperty("username", out var usernameElement)
                    ? usernameElement.GetString()
                    : null;

            if (string.IsNullOrWhiteSpace(discordId) || string.IsNullOrWhiteSpace(username))
            {
                return null;
            }

            var avatarHash = root.TryGetProperty("avatar", out var avatarElement) ? avatarElement.GetString() : null;
            var avatarUrl = BuildDiscordAvatarUrl(discordId, avatarHash);

            return (discordId, username, avatarUrl);
        }

        private static string BuildDiscordAvatarUrl(string discordId, string? avatarHash)
        {
            if (!string.IsNullOrWhiteSpace(avatarHash))
            {
                var extension = avatarHash.StartsWith("a_", StringComparison.OrdinalIgnoreCase) ? "gif" : "png";
                return $"https://cdn.discordapp.com/avatars/{discordId}/{avatarHash}.{extension}?size=256";
            }

            var defaultIndex = (int)(ulong.Parse(discordId, CultureInfo.InvariantCulture) >> 22) % 6;
            return $"https://cdn.discordapp.com/embed/avatars/{defaultIndex}.png";
        }

        private async Task<int> TryGetPsoHoursFromAppEndpointAsync(HttpClient client, string steamId64)
        {
            try
            {
                var response = await client.GetStringAsync($"https://decapi.me/steam/hours/{steamId64}/1583320");
                var parsedHours = ParseSteamHours(response);
                return IsReasonableSteamHours(parsedHours) ? parsedHours : 0;
            }
            catch
            {
                return 0;
            }
        }

        private static int ExtractPsoHoursFromGamesXml(string gamesXml)
        {
            if (string.IsNullOrWhiteSpace(gamesXml))
            {
                return 0;
            }

            var psoGameMatch = Regex.Match(
                gamesXml,
                @"<game>.*?<appID>\s*1583320\s*</appID>.*?<hoursOnRecord>(.*?)</hoursOnRecord>.*?</game>",
                RegexOptions.Singleline | RegexOptions.IgnoreCase);

            if (!psoGameMatch.Success)
            {
                return 0;
            }

            var encodedHours = psoGameMatch.Groups[1].Value;
            var decodedHours = WebUtility.HtmlDecode(encodedHours);
            var parsedHours = ParseSteamHours(decodedHours);
            return IsReasonableSteamHours(parsedHours) ? parsedHours : 0;
        }

        private static int ExtractPsoHoursFromProfileHtml(string profileHtml)
        {
            if (string.IsNullOrWhiteSpace(profileHtml))
            {
                return 0;
            }

            var decodedHtml = WebUtility.HtmlDecode(profileHtml);

            var exactGameBlockMatch = Regex.Match(
                decodedHtml,
                @"Pro Soccer Online.*?(\d[\d,.]*)\s*Hours played",
                RegexOptions.Singleline | RegexOptions.IgnoreCase);

            if (exactGameBlockMatch.Success)
            {
                var parsedHours = ParseSteamHours(exactGameBlockMatch.Groups[1].Value);
                return IsReasonableSteamHours(parsedHours) ? parsedHours : 0;
            }

            var favoriteGameMatch = Regex.Match(
                decodedHtml,
                @"favoritegame_showcase.*?1583320.*?(\d[\d,.]*)\s*Hours played",
                RegexOptions.Singleline | RegexOptions.IgnoreCase);

            if (favoriteGameMatch.Success)
            {
                var parsedHours = ParseSteamHours(favoriteGameMatch.Groups[1].Value);
                return IsReasonableSteamHours(parsedHours) ? parsedHours : 0;
            }

            return 0;
        }

        private static bool IsReasonableSteamHours(int hours)
        {
            return hours >= 0 && hours <= MaxReasonableSteamHours;
        }

        private (string DiscordId, string DiscordUsername, string DiscordAvatarUrl)? TryGetTrustedBotRegistration(RegisterDTO dto)
        {
            var discordId = dto.DiscordUserId?.Trim();
            if (string.IsNullOrWhiteSpace(discordId))
            {
                return null;
            }

            var configuredKey = (_config["DiscordBot:ApiKey"] ?? string.Empty).Trim();
            var providedKey = Request.Headers["X-Bot-Key"].FirstOrDefault()?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(configuredKey) || !string.Equals(configuredKey, providedKey, StringComparison.Ordinal))
            {
                return null;
            }

            var discordUsername = dto.DiscordUsername?.Trim();
            if (string.IsNullOrWhiteSpace(discordUsername))
            {
                discordUsername = discordId;
            }

            return (
                discordId,
                discordUsername,
                dto.DiscordAvatarUrl?.Trim() ?? string.Empty
            );
        }

        private async Task SendSignupLogAsync(User user)
        {
            var ingressUrl = (_config["DiscordBot:IngressUrl"] ?? "http://127.0.0.1:4010/events/signup").Trim();
            var apiKey = (_config["DiscordBot:ApiKey"] ?? string.Empty).Trim();
            if (string.IsNullOrWhiteSpace(ingressUrl) || string.IsNullOrWhiteSpace(apiKey))
            {
                return;
            }

            try
            {
                using var client = _httpClientFactory.CreateClient();
                using var request = new HttpRequestMessage(HttpMethod.Post, ingressUrl);
                request.Headers.Add("X-Bot-Key", apiKey);
                request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
                request.Content = new StringContent(
                    JsonSerializer.Serialize(new
                    {
                        userId = user.Id,
                        username = user.Username,
                        psoid = user.PSOID,
                        ipAddress = GetClientIpAddress()
                    }),
                    Encoding.UTF8,
                    "application/json");

                using var response = await client.SendAsync(request);
                response.EnsureSuccessStatusCode();
            }
            catch
            {
                // Signup should never fail because the Discord bot ingress is unavailable.
            }
        }

        private string GetClientIpAddress()
        {
            var forwarded = Request.Headers["X-Forwarded-For"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(forwarded))
            {
                foreach (var candidate in forwarded.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries))
                {
                    var normalizedCandidate = NormalizeIpAddress(candidate);
                    if (!string.IsNullOrWhiteSpace(normalizedCandidate) && normalizedCandidate != "unknown")
                    {
                        return normalizedCandidate;
                    }
                }
            }

            return NormalizeIpAddress(HttpContext.Connection.RemoteIpAddress?.ToString());
        }

        private static string NormalizeIpAddress(string? rawIp)
        {
            if (string.IsNullOrWhiteSpace(rawIp))
            {
                return "unknown";
            }

            if (!IPAddress.TryParse(rawIp, out var parsedIp))
            {
                return rawIp.Trim();
            }

            if (parsedIp.IsIPv4MappedToIPv6)
            {
                parsedIp = parsedIp.MapToIPv4();
            }

            return IPAddress.IsLoopback(parsedIp) ? "loopback" : parsedIp.ToString();
        }
    }
}
