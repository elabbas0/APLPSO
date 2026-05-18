using System.Security.Claims;
using System.Text.RegularExpressions;
using APLWEB.Server.Data;
using APLWEB.Server.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class RecruitmentController : ControllerBase
    {
        private static readonly HashSet<string> AllowedPositions = new(StringComparer.OrdinalIgnoreCase)
        {
            "LB", "CB", "RB", "LW", "RW", "CM", "GK"
        };

        private readonly AppDbContext _context;

        public RecruitmentController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("lft")]
        public async Task<ActionResult<PagedResponseDTO<LftListingDTO>>> GetLftListings([FromQuery] int page = 1, [FromQuery] int pageSize = 8)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 24);

            var query = _context.LftListings
                .AsNoTracking()
                .Include(listing => listing.User)
                .Where(listing => listing.IsActive)
                .OrderByDescending(listing => listing.UpdatedAt);

            var totalItems = await query.CountAsync();
            var items = await query
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            return Ok(new PagedResponseDTO<LftListingDTO>
            {
                Items = items.Select(MapLft).ToList(),
                Page = page,
                PageSize = pageSize,
                TotalItems = totalItems,
                TotalPages = Math.Max(1, (int)Math.Ceiling(totalItems / (double)pageSize))
            });
        }

        [Authorize]
        [HttpPost("lft")]
        public async Task<ActionResult<LftListingDTO>> UpsertLftListing(LftUpsertDTO dto)
        {
            var user = await GetCurrentUserAsync();
            if (user is null)
            {
                return Unauthorized();
            }

            if (user.TeamId.HasValue)
            {
                return BadRequest(new { message = "Players in a team cannot create LFT cards." });
            }

            var positions = NormalizePositions(dto.Positions);
            if (positions.Count == 0)
            {
                return BadRequest(new { message = "Choose at least one position." });
            }

            var listing = await _context.LftListings
                .Include(item => item.User)
                .FirstOrDefaultAsync(item => item.UserId == user.Id);

            if (listing is null)
            {
                listing = new LftListing { UserId = user.Id };
                _context.LftListings.Add(listing);
            }

            listing.IsActive = true;
            listing.PositionsCsv = string.Join(",", positions);
            listing.Description = SanitizeDescription(dto.Description);

            await _context.SaveChangesAsync();
            await _context.Entry(listing).Reference(item => item.User).LoadAsync();

            return Ok(MapLft(listing));
        }

        [Authorize]
        [HttpDelete("lft")]
        public async Task<IActionResult> DeleteLftListing()
        {
            var user = await GetCurrentUserAsync();
            if (user is null)
            {
                return Unauthorized();
            }

            var listing = await _context.LftListings.FirstOrDefaultAsync(item => item.UserId == user.Id && item.IsActive);
            if (listing is null)
            {
                return NotFound(new { message = "No active LFT card found." });
            }

            listing.IsActive = false;
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [Authorize]
        [HttpDelete("lft/{listingId:int}")]
        public async Task<IActionResult> AdminDeleteLftListing(int listingId)
        {
            var user = await GetCurrentUserAsync();
            if (user is null)
            {
                return Unauthorized();
            }

            if (!user.IsAdmin)
            {
                return Forbid();
            }

            var listing = await _context.LftListings.FirstOrDefaultAsync(item => item.Id == listingId && item.IsActive);
            if (listing is null)
            {
                return NotFound(new { message = "No active LFT card found." });
            }

            listing.IsActive = false;
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpGet("lfp")]
        public async Task<ActionResult<PagedResponseDTO<LfpListingDTO>>> GetLfpListings([FromQuery] int page = 1, [FromQuery] int pageSize = 8)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 24);

            var query = _context.LfpListings
                .AsNoTracking()
                .Include(listing => listing.Team)
                .Where(listing => listing.IsActive)
                .OrderByDescending(listing => listing.UpdatedAt);

            var totalItems = await query.CountAsync();
            var items = await query
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            return Ok(new PagedResponseDTO<LfpListingDTO>
            {
                Items = items.Select(MapLfp).ToList(),
                Page = page,
                PageSize = pageSize,
                TotalItems = totalItems,
                TotalPages = Math.Max(1, (int)Math.Ceiling(totalItems / (double)pageSize))
            });
        }

        [Authorize]
        [HttpPost("lfp")]
        public async Task<ActionResult<LfpListingDTO>> UpsertLfpListing(LfpUpsertDTO dto)
        {
            var user = await GetCurrentUserAsync();
            if (user is null)
            {
                return Unauthorized();
            }

            var ownedTeam = await _context.Teams.FirstOrDefaultAsync(team => team.OwnerId == user.Id);
            if (ownedTeam is null)
            {
                return BadRequest(new { message = "Only team owners can create LFP cards." });
            }

            var positions = NormalizePositions(dto.PreferredPositions);
            if (positions.Count == 0)
            {
                return BadRequest(new { message = "Choose at least one preferred position." });
            }

            var listing = await _context.LfpListings
                .Include(item => item.Team)
                .FirstOrDefaultAsync(item => item.TeamId == ownedTeam.Id);

            if (listing is null)
            {
                listing = new LfpListing
                {
                    TeamId = ownedTeam.Id,
                    CreatedByUserId = user.Id
                };
                _context.LfpListings.Add(listing);
            }

            listing.IsActive = true;
            listing.PreferredPositionsCsv = string.Join(",", positions);
            listing.Description = SanitizeDescription(dto.Description);

            await _context.SaveChangesAsync();
            await _context.Entry(listing).Reference(item => item.Team).LoadAsync();

            return Ok(MapLfp(listing));
        }

        [Authorize]
        [HttpDelete("lfp")]
        public async Task<IActionResult> DeleteLfpListing()
        {
            var user = await GetCurrentUserAsync();
            if (user is null)
            {
                return Unauthorized();
            }

            var ownedTeam = await _context.Teams.FirstOrDefaultAsync(team => team.OwnerId == user.Id);
            if (ownedTeam is null)
            {
                return BadRequest(new { message = "Only team owners can remove LFP cards." });
            }

            var listing = await _context.LfpListings.FirstOrDefaultAsync(item => item.TeamId == ownedTeam.Id && item.IsActive);
            if (listing is null)
            {
                return NotFound(new { message = "No active LFP card found." });
            }

            listing.IsActive = false;
            await _context.SaveChangesAsync();

            return NoContent();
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

        private static List<string> NormalizePositions(IEnumerable<string>? input)
        {
            return (input ?? Enumerable.Empty<string>())
                .Select(item => item?.Trim().ToUpperInvariant() ?? string.Empty)
                .Where(item => AllowedPositions.Contains(item))
                .Distinct()
                .ToList();
        }

        private static string SanitizeDescription(string? description)
        {
            var value = description ?? string.Empty;
            value = Regex.Replace(value, "<.*?>", string.Empty);
            value = value.Replace("\0", string.Empty).Trim();
            if (value.Length > 600)
            {
                value = value[..600];
            }

            return value;
        }

        private static LftListingDTO MapLft(LftListing listing)
        {
            return new LftListingDTO
            {
                Id = listing.Id,
                UserId = listing.UserId,
                Username = listing.User.Username,
                AvatarURL = listing.User.AvatarURL,
                Description = listing.Description,
                Positions = listing.PositionsCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList(),
                SteamLinked = !string.IsNullOrWhiteSpace(listing.User.SteamId),
                SteamHours = listing.User.SteamHours,
                UpdatedAt = listing.UpdatedAt
            };
        }

        private static LfpListingDTO MapLfp(LfpListing listing)
        {
            return new LfpListingDTO
            {
                Id = listing.Id,
                TeamId = listing.TeamId,
                TeamName = listing.Team.TeamName,
                Description = listing.Description,
                PreferredPositions = listing.PreferredPositionsCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList(),
                UpdatedAt = listing.UpdatedAt
            };
        }
    }
}
