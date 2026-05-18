namespace APLWEB.Server.Models
{
    public class Transfer : BaseEntity
    {
        public int UserId { get; set; }
        public User User { get; set; } = null!;

        public int? FromTeamId { get; set; }
        public Team? FromTeam { get; set; }

        public int? ToTeamId { get; set; }
        public Team? ToTeam { get; set; }

        public DateTime TransferDate { get; set; } = DateTime.UtcNow;
        public string Notes { get; set; } = string.Empty;
    }
}
