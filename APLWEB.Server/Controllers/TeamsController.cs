using System.Security.Claims;
using APLWEB.Server.Data;
using APLWEB.Server.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class TeamsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TeamsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<TeamResponseDTO>>> GetTeams()
        {
            var teams = await _context.Teams
                .AsNoTracking()
                .Include(t => t.Owner)
                .Include(t => t.CoOwner)
                .OrderBy(t => t.TeamName)
                .ToListAsync();

            return Ok(teams.Select(team => MapTeam(team, new List<User>())));
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<TeamResponseDTO>> GetTeam(int id)
        {
            var team = await _context.Teams
                .AsNoTracking()
                .Include(t => t.Owner)
                .Include(t => t.CoOwner)
                .FirstOrDefaultAsync(t => t.Id == id);

            if (team is null)
            {
                return NotFound();
            }

            var members = await _context.Users
                .AsNoTracking()
                .Where(u => u.TeamId == id)
                .OrderBy(u => u.Username)
                .ToListAsync();

            return Ok(MapTeam(team, members));
        }

        [Authorize]
        [HttpPost]
        public async Task<ActionResult<TeamResponseDTO>> CreateTeam(TeamUpsertDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null || !currentUser.IsAdmin)
            {
                return Forbid();
            }

            var validationError = ValidateBasicTeamFields(dto, requireTeamLogo: true);
            if (validationError is not null)
            {
                return validationError;
            }

            if (!Enum.IsDefined(dto.Division))
            {
                return BadRequest(new { message = "Division is invalid." });
            }

            var settings = await GetOrCreateSettingsAsync();
            if (!settings.IsTransferWindowOpen)
            {
                return BadRequest(new { message = "The transfer window is closed." });
            }

            var owner = await ValidateOwnerAsync(dto.OwnerId, null);
            if (owner is null)
            {
                return BadRequest(new { message = "Owner user was not found or already belongs to another team." });
            }

            User? coOwner = null;
            if (dto.CoOwnerId.HasValue)
            {
                coOwner = await ValidateCoOwnerAsync(dto.CoOwnerId.Value, owner.Id, null);
                if (coOwner is null)
                {
                    return BadRequest(new { message = "Co-owner user was not found, matches the owner, or already belongs to another team." });
                }
            }

            var team = new Team
            {
                TeamName = dto.TeamName.Trim(),
                TeamAbbreviation = TeamBranding.NormalizeAbbreviation(dto.TeamAbbreviation, dto.TeamName),
                TeamLogo = dto.TeamLogo?.Trim() ?? string.Empty,
                DiscordRoleId = NormalizeDiscordRoleId(dto.DiscordRoleId),
                Division = dto.Division,
                OwnerId = owner!.Id,
                CoOwnerId = coOwner?.Id
            };

            _context.Teams.Add(team);
            await _context.SaveChangesAsync();

            await AssignUserToTeamAsync(owner, null, team.Id, "Initial team owner");
            if (coOwner is not null)
            {
                await AssignUserToTeamAsync(coOwner, null, team.Id, "Initial team co-owner");
            }

            return CreatedAtAction(nameof(GetTeam), new { id = team.Id }, await BuildTeamResponseAsync(team.Id));
        }

        [Authorize]
        [HttpPut("{id:int}")]
        public async Task<ActionResult<TeamResponseDTO>> UpdateTeam(int id, TeamUpsertDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var team = await _context.Teams.FirstOrDefaultAsync(t => t.Id == id);
            if (team is null)
            {
                return NotFound();
            }

            var isAdmin = currentUser.IsAdmin;
            var isOwner = team.OwnerId == currentUser.Id;
            var isCoOwner = team.CoOwnerId == currentUser.Id;
            if (!isAdmin && !isOwner && !isCoOwner)
            {
                return Forbid();
            }

            User? owner = null;
            User? coOwner = null;
            var ownerChanged = false;
            var coOwnerChanged = false;
            if (isAdmin)
            {
                var baseValidationError = ValidateBasicTeamFields(dto);
                if (baseValidationError is not null)
                {
                    return baseValidationError;
                }

                if (!Enum.IsDefined(dto.Division))
                {
                    return BadRequest(new { message = "Division is invalid." });
                }

                var settings = await GetOrCreateSettingsAsync();
                ownerChanged = dto.OwnerId != team.OwnerId;
                coOwnerChanged = dto.CoOwnerId != team.CoOwnerId;
                if ((ownerChanged || coOwnerChanged) && !settings.IsTransferWindowOpen)
                {
                    return BadRequest(new { message = "The transfer window is closed." });
                }

                owner = await ValidateOwnerAsync(dto.OwnerId, team.Id);
                if (owner is null)
                {
                    return BadRequest(new { message = "Owner user was not found or already belongs to another team." });
                }

                if (dto.CoOwnerId.HasValue)
                {
                    coOwner = await ValidateCoOwnerAsync(dto.CoOwnerId.Value, owner.Id, team.Id);
                    if (coOwner is null)
                    {
                        return BadRequest(new { message = "Co-owner user was not found, matches the owner, or already belongs to another team." });
                    }
                }

                team.Division = dto.Division;
                team.OwnerId = owner.Id;
                team.CoOwnerId = coOwner?.Id;
                if (dto.DiscordRoleId is not null)
                {
                    team.DiscordRoleId = NormalizeDiscordRoleId(dto.DiscordRoleId);
                }
            }
            else
            {
                var baseValidationError = ValidateBasicTeamFields(dto);
                if (baseValidationError is not null)
                {
                    return baseValidationError;
                }

                if (dto.OwnerId != team.OwnerId || dto.Division != team.Division || dto.CoOwnerId != team.CoOwnerId)
                {
                    return BadRequest(new { message = "Only admins can change owner, co-owner, or division." });
                }

                if (!string.IsNullOrWhiteSpace(dto.DiscordRoleId)
                    && NormalizeDiscordRoleId(dto.DiscordRoleId) != team.DiscordRoleId)
                {
                    return BadRequest(new { message = "Only admins can change the Discord team role." });
                }
            }

            team.TeamName = dto.TeamName.Trim();
            team.TeamAbbreviation = TeamBranding.NormalizeAbbreviation(dto.TeamAbbreviation, dto.TeamName);
            team.TeamLogo = dto.TeamLogo?.Trim() ?? string.Empty;

            await _context.SaveChangesAsync();

            if (isAdmin && ownerChanged && owner is not null && owner.TeamId != team.Id)
            {
                await AssignUserToTeamAsync(owner, owner.TeamId, team.Id, "Team owner assigned");
            }

            if (isAdmin && coOwnerChanged && coOwner is not null && coOwner.TeamId != team.Id)
            {
                await AssignUserToTeamAsync(coOwner, coOwner.TeamId, team.Id, "Team co-owner assigned");
            }

            return Ok(await BuildTeamResponseAsync(team.Id));
        }

        [Authorize]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteTeam(int id)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var team = await _context.Teams.FirstOrDefaultAsync(t => t.Id == id);
            if (team is null)
            {
                return NotFound();
            }

            var canManage = currentUser.IsAdmin || team.OwnerId == currentUser.Id || team.CoOwnerId == currentUser.Id;
            if (!canManage)
            {
                return Forbid();
            }

            var settings = await GetOrCreateSettingsAsync();
            if (!settings.AreTeamsDeletable)
            {
                return BadRequest(new { message = "Teams cannot be deleted right now." });
            }

            var users = await _context.Users
                .Where(u => u.TeamId == team.Id)
                .ToListAsync();

            foreach (var user in users)
            {
                user.TeamId = null;
            }

            var transfers = await _context.Transfers
                .Where(transfer => transfer.FromTeamId == team.Id || transfer.ToTeamId == team.Id)
                .ToListAsync();

            foreach (var transfer in transfers)
            {
                if (transfer.FromTeamId == team.Id)
                {
                    transfer.FromTeamId = null;
                }

                if (transfer.ToTeamId == team.Id)
                {
                    transfer.ToTeamId = null;
                }
            }

            var matches = await _context.Matches
                .Include(match => match.PlayerStats)
                .Include(match => match.TeamStats)
                .Where(match => match.HomeTeamId == team.Id || match.AwayTeamId == team.Id)
                .ToListAsync();

            foreach (var match in matches)
            {
                if (match.PlayerStats.Count > 0)
                {
                    _context.PlayerStats.RemoveRange(match.PlayerStats);
                }

                if (match.TeamStats.Count > 0)
                {
                    _context.TeamStats.RemoveRange(match.TeamStats);
                }
            }

            if (matches.Count > 0)
            {
                _context.Matches.RemoveRange(matches);
            }

            _context.Teams.Remove(team);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [Authorize]
        [HttpPost("{id:int}/members")]
        public async Task<ActionResult<TeamResponseDTO>> AddMember(int id, TeamMemberUpsertDTO dto)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var team = await _context.Teams.FirstOrDefaultAsync(t => t.Id == id);
            if (team is null)
            {
                return NotFound();
            }

            var canManage = currentUser.IsAdmin || team.OwnerId == currentUser.Id || team.CoOwnerId == currentUser.Id;
            if (!canManage)
            {
                return Forbid();
            }

            var settings = await GetOrCreateSettingsAsync();
            if (!settings.IsTransferWindowOpen)
            {
                return BadRequest(new { message = "The transfer window is closed." });
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == dto.UserId);
            if (user is null)
            {
                return BadRequest(new { message = "User was not found." });
            }

            if (user.TeamId == team.Id)
            {
                return BadRequest(new { message = "User is already in this team." });
            }

            if (user.Id == team.OwnerId)
            {
                return BadRequest(new { message = "This user is already the team owner." });
            }

            var isOwnerElsewhere = await _context.Teams.AnyAsync(t => t.OwnerId == user.Id && t.Id != team.Id);
            if (isOwnerElsewhere)
            {
                return BadRequest(new { message = "This user owns another team and cannot be transferred." });
            }

            await AssignUserToTeamAsync(user, user.TeamId, team.Id, "Squad transfer");

            return Ok(await BuildTeamResponseAsync(team.Id));
        }

        [Authorize]
        [HttpDelete("{id:int}/members/{userId:int}")]
        public async Task<ActionResult<TeamResponseDTO>> RemoveMember(int id, int userId)
        {
            var currentUser = await GetCurrentUserAsync();
            if (currentUser is null)
            {
                return Forbid();
            }

            var team = await _context.Teams.FirstOrDefaultAsync(t => t.Id == id);
            if (team is null)
            {
                return NotFound();
            }

            var canManage = currentUser.IsAdmin || team.OwnerId == currentUser.Id || team.CoOwnerId == currentUser.Id;
            if (!canManage)
            {
                return Forbid();
            }

            var settings = await GetOrCreateSettingsAsync();
            if (!settings.IsTransferWindowOpen)
            {
                return BadRequest(new { message = "The transfer window is closed." });
            }

            if (team.OwnerId == userId)
            {
                return BadRequest(new { message = "The owner cannot be removed. Choose a new owner first." });
            }

            if (team.CoOwnerId == userId)
            {
                return BadRequest(new { message = "The co-owner cannot be removed. Clear the co-owner slot first." });
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId && u.TeamId == id);
            if (user is null)
            {
                return NotFound();
            }

            await AssignUserToTeamAsync(user, team.Id, null, "Released to free agency");

            return Ok(await BuildTeamResponseAsync(team.Id));
        }

        private ObjectResult? ValidateBasicTeamFields(TeamUpsertDTO dto)
        {
            return ValidateBasicTeamFields(dto, requireTeamLogo: false);
        }

        private ObjectResult? ValidateBasicTeamFields(TeamUpsertDTO dto, bool requireTeamLogo)
        {
            var hasTeamLogo = !string.IsNullOrWhiteSpace(dto.TeamLogo);
            var parsedTeamLogo = hasTeamLogo
                ? Uri.TryCreate(dto.TeamLogo, UriKind.Absolute, out var teamLogoUri)
                    ? teamLogoUri
                    : null
                : null;

            if (string.IsNullOrWhiteSpace(dto.TeamName))
            {
                return BadRequest(new { message = "Team name is required." });
            }

            if (dto.TeamName.Trim().Length > 60)
            {
                return BadRequest(new { message = "Team name must be 60 characters or fewer." });
            }

            var normalizedAbbreviation = TeamBranding.NormalizeAbbreviation(dto.TeamAbbreviation, dto.TeamName);
            if (string.IsNullOrWhiteSpace(normalizedAbbreviation))
            {
                return BadRequest(new { message = "Team abbreviation is required." });
            }

            if (normalizedAbbreviation.Length > 5)
            {
                return BadRequest(new { message = "Team abbreviation must be 5 characters or fewer." });
            }

            if (requireTeamLogo && !hasTeamLogo)
            {
                return BadRequest(new { message = "Team logo is required." });
            }

            if (hasTeamLogo && parsedTeamLogo is null)
            {
                return BadRequest(new { message = "Team logo must be a valid absolute URL." });
            }

            if (parsedTeamLogo is not null && parsedTeamLogo.Scheme is not ("http" or "https"))
            {
                return BadRequest(new { message = "Team logo must use http or https." });
            }

            return null;
        }

        private static string NormalizeDiscordRoleId(string? value)
        {
            return (value ?? string.Empty)
                .Trim()
                .Trim('<', '@', '&', '>');
        }

        private async Task<User?> ValidateOwnerAsync(int ownerId, int? currentTeamId)
        {
            var owner = await _context.Users.FirstOrDefaultAsync(u => u.Id == ownerId);
            if (owner is null)
            {
                return null;
            }

            var isOwnerElsewhere = await _context.Teams.AnyAsync(t => t.OwnerId == owner.Id && t.Id != currentTeamId);
            if (isOwnerElsewhere)
            {
                return null;
            }

            if (owner.TeamId.HasValue && owner.TeamId != currentTeamId)
            {
                return owner;
            }

            return owner;
        }

        private async Task<User?> ValidateCoOwnerAsync(int coOwnerId, int ownerId, int? currentTeamId)
        {
            if (coOwnerId == ownerId)
            {
                return null;
            }

            var coOwner = await _context.Users.FirstOrDefaultAsync(u => u.Id == coOwnerId);
            if (coOwner is null)
            {
                return null;
            }

            var isOwnerElsewhere = await _context.Teams.AnyAsync(t => t.OwnerId == coOwner.Id && t.Id != currentTeamId);
            if (isOwnerElsewhere)
            {
                return null;
            }

            var isCoOwnerElsewhere = await _context.Teams.AnyAsync(t => t.CoOwnerId == coOwner.Id && t.Id != currentTeamId);
            if (isCoOwnerElsewhere)
            {
                return null;
            }

            if (coOwner.TeamId.HasValue && coOwner.TeamId != currentTeamId)
            {
                return coOwner;
            }

            return coOwner;
        }

        private async Task<User?> GetCurrentUserAsync()
        {
            var claimValue = User.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(claimValue, out var userId))
            {
                return null;
            }

            return await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);
        }

        private async Task AssignUserToTeamAsync(User user, int? fromTeamId, int? toTeamId, string notes)
        {
            user.TeamId = toTeamId;
            _context.Transfers.Add(new Transfer
            {
                UserId = user.Id,
                FromTeamId = fromTeamId,
                ToTeamId = toTeamId,
                TransferDate = DateTime.UtcNow,
                Notes = notes
            });
            await _context.SaveChangesAsync();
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

        private async Task<TeamResponseDTO> BuildTeamResponseAsync(int teamId)
        {
            var team = await _context.Teams
                .AsNoTracking()
                .Include(t => t.Owner)
                .Include(t => t.CoOwner)
                .FirstAsync(t => t.Id == teamId);

            var members = await _context.Users
                .AsNoTracking()
                .Where(u => u.TeamId == teamId)
                .OrderBy(u => u.Username)
                .ToListAsync();

            return MapTeam(team, members);
        }

        private static TeamResponseDTO MapTeam(Team team, List<User> members)
        {
            return new TeamResponseDTO
            {
                Id = team.Id,
                TeamName = team.TeamName,
                TeamAbbreviation = TeamBranding.NormalizeAbbreviation(team.TeamAbbreviation, team.TeamName),
                TeamLogo = team.TeamLogo,
                DiscordRoleId = team.DiscordRoleId,
                Division = team.Division,
                OwnerId = team.OwnerId,
                CoOwnerId = team.CoOwnerId,
                Owner = new TeamOwnerDTO
                {
                    Id = team.Owner.Id,
                    Username = team.Owner.Username,
                    PSOID = team.Owner.PSOID,
                    AvatarURL = team.Owner.AvatarURL,
                    IsAdmin = team.Owner.IsAdmin
                },
                CoOwner = team.CoOwner is null
                    ? null
                    : new TeamOwnerDTO
                    {
                        Id = team.CoOwner.Id,
                        Username = team.CoOwner.Username,
                        PSOID = team.CoOwner.PSOID,
                        AvatarURL = team.CoOwner.AvatarURL,
                        IsAdmin = team.CoOwner.IsAdmin
                    },
                Members = members
                    .Select(member => new TeamMemberDTO
                    {
                        Id = member.Id,
                        Username = member.Username,
                        PSOID = member.PSOID,
                        AvatarURL = member.AvatarURL,
                        IsAdmin = member.IsAdmin,
                        IsOwner = member.Id == team.OwnerId,
                        IsCoOwner = member.Id == team.CoOwnerId
                    })
                    .ToList()
            };
        }
    }
}
