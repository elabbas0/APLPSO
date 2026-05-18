using APLWEB.Server.Data;
using APLWEB.Server.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class TransfersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public TransfersController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<TransferResponseDTO>>> GetTransfers()
        {
            var transfers = await _context.Transfers
                .AsNoTracking()
                .Include(t => t.User)
                .Include(t => t.FromTeam)
                .Include(t => t.ToTeam)
                .OrderByDescending(t => t.TransferDate)
                .Take(100)
                .ToListAsync();

            return Ok(transfers.Select(MapTransfer));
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
                FromTeam = transfer.FromTeam is null
                    ? null
                    : new TransferTeamDTO
                    {
                        Id = transfer.FromTeam.Id,
                        TeamName = transfer.FromTeam.TeamName,
                        TeamAbbreviation = TeamBranding.NormalizeAbbreviation(transfer.FromTeam.TeamAbbreviation, transfer.FromTeam.TeamName),
                        TeamLogo = transfer.FromTeam.TeamLogo,
                        DiscordRoleId = transfer.FromTeam.DiscordRoleId
                    },
                ToTeam = transfer.ToTeam is null
                    ? null
                    : new TransferTeamDTO
                    {
                        Id = transfer.ToTeam.Id,
                        TeamName = transfer.ToTeam.TeamName,
                        TeamAbbreviation = TeamBranding.NormalizeAbbreviation(transfer.ToTeam.TeamAbbreviation, transfer.ToTeam.TeamName),
                        TeamLogo = transfer.ToTeam.TeamLogo,
                        DiscordRoleId = transfer.ToTeam.DiscordRoleId
                    }
            };
        }
    }
}
