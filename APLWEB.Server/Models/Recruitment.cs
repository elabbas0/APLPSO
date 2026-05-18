namespace APLWEB.Server.Models
{
    public class LftListing : BaseEntity
    {
        public int UserId { get; set; }
        public User User { get; set; } = null!;
        public string Description { get; set; } = string.Empty;
        public string PositionsCsv { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
    }

    public class LfpListing : BaseEntity
    {
        public int TeamId { get; set; }
        public Team Team { get; set; } = null!;
        public int CreatedByUserId { get; set; }
        public User CreatedByUser { get; set; } = null!;
        public string Description { get; set; } = string.Empty;
        public string PreferredPositionsCsv { get; set; } = string.Empty;
        public bool IsActive { get; set; } = true;
    }
}
