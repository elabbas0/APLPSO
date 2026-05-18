namespace APLWEB.Server.Models
{
    public class LeagueSettings : BaseEntity
    {
        public bool IsTransferWindowOpen { get; set; } = true;
        public bool AreTeamsDeletable { get; set; } = true;
    }
}
