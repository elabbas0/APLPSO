namespace APLWEB.Server.Models
{
    public class TeamUpsertDTO
    {
        public string TeamName { get; set; } = string.Empty;
        public string TeamAbbreviation { get; set; } = string.Empty;
        public string? TeamLogo { get; set; }
        public string? DiscordRoleId { get; set; }
        public Division Division { get; set; } = Division.Amateur;
        public int OwnerId { get; set; }
        public int? CoOwnerId { get; set; }
    }

    public class TeamResponseDTO
    {
        public int Id { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamAbbreviation { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string DiscordRoleId { get; set; } = string.Empty;
        public Division Division { get; set; }
        public int OwnerId { get; set; }
        public int? CoOwnerId { get; set; }
        public TeamOwnerDTO Owner { get; set; } = new();
        public TeamOwnerDTO? CoOwner { get; set; }
        public List<TeamMemberDTO> Members { get; set; } = new();
    }

    public class TeamOwnerDTO
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public bool IsAdmin { get; set; }
    }

    public class TeamMemberDTO
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public bool IsAdmin { get; set; }
        public bool IsOwner { get; set; }
        public bool IsCoOwner { get; set; }
    }

    public class UserDirectoryDTO
    {
        public int Id { get; set; }
        public string Username { get; set; } = string.Empty;
        public string PSOID { get; set; } = string.Empty;
        public string AvatarURL { get; set; } = string.Empty;
        public bool IsAdmin { get; set; }
        public int? TeamId { get; set; }
    }

    public class TeamMemberUpsertDTO
    {
        public int UserId { get; set; }
    }

    public class TransferResponseDTO
    {
        public int Id { get; set; }
        public int UserId { get; set; }
        public string PlayerName { get; set; } = string.Empty;
        public string PlayerPsoid { get; set; } = string.Empty;
        public string PlayerDiscordId { get; set; } = string.Empty;
        public DateTime TransferDate { get; set; }
        public string Notes { get; set; } = string.Empty;
        public TransferTeamDTO? FromTeam { get; set; }
        public TransferTeamDTO? ToTeam { get; set; }
    }

    public class TransferTeamDTO
    {
        public int Id { get; set; }
        public string TeamName { get; set; } = string.Empty;
        public string TeamAbbreviation { get; set; } = string.Empty;
        public string TeamLogo { get; set; } = string.Empty;
        public string DiscordRoleId { get; set; } = string.Empty;
    }

    public class LeagueSettingsDTO
    {
        public bool IsTransferWindowOpen { get; set; }
        public bool AreTeamsDeletable { get; set; }
    }
}
