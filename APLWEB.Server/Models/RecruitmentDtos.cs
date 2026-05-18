namespace APLWEB.Server.Models
{
    public class PagedResponseDTO<T>
    {
        public List<T> Items { get; set; } = new();
        public int Page { get; set; }
        public int PageSize { get; set; }
        public int TotalItems { get; set; }
        public int TotalPages { get; set; }
    }

    public class LftUpsertDTO
    {
        public string Description { get; set; } = string.Empty;
        public List<string> Positions { get; set; } = new();
    }

    public class LfpUpsertDTO
    {
        public string Description { get; set; } = string.Empty;
        public List<string> PreferredPositions { get; set; } = new();
    }

    public class LftListingDTO
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string Username { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public List<string> Positions { get; set; } = new();
        public int? SteamHours { get; set; }
        public bool SteamLinked { get; set; }
        public DateTime UpdatedAt { get; set; }
    }

    public class LfpListingDTO
    {
        public int Id { get; set; }
        public int TeamId { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public List<string> PreferredPositions { get; set; } = new();
        public DateTime UpdatedAt { get; set; }
    }

    public class CurrentUserContextDTO
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public int? TeamId { get; set; }
        public int? OwnedTeamId { get; set; }
        public bool IsAdmin { get; set; }
        public bool DiscordLinked { get; set; }
        public string DiscordUsername { get; set; } = string.Empty;
        public string DiscordAvatarURL { get; set; } = string.Empty;
        public bool SteamLinked { get; set; }
        public int? SteamHours { get; set; }
        public LftListingDTO? MyLftListing { get; set; }
        public LfpListingDTO? MyLfpListing { get; set; }
    }
}
