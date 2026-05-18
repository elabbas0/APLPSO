using APLWEB.Server.Models;
using Microsoft.EntityFrameworkCore;

namespace APLWEB.Server.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options) { }

        public DbSet<User> Users { get; set; }
        public DbSet<Team> Teams { get; set; }
        public DbSet<Match> Matches { get; set; }
        public DbSet<PlayerStats> PlayerStats { get; set; }
        public DbSet<TeamStats> TeamStats { get; set; }
        public DbSet<Transfer> Transfers { get; set; }
        public DbSet<LeagueSettings> LeagueSettings { get; set; }
        public DbSet<LftListing> LftListings { get; set; }
        public DbSet<LfpListing> LfpListings { get; set; }
        public DbSet<MatchLineupEntry> MatchLineupEntries { get; set; }

        // Auto-set CreatedAt / UpdatedAt on every save
        public override Task<int> SaveChangesAsync(CancellationToken ct = default)
        {
            var now = DateTime.UtcNow;
            foreach (var entry in ChangeTracker.Entries<BaseEntity>())
            {
                if (entry.State == EntityState.Added)
                {
                    entry.Entity.CreatedAt = now;
                    entry.Entity.UpdatedAt = now;
                }
                else if (entry.State == EntityState.Modified)
                {
                    entry.Entity.UpdatedAt = now;
                }
            }
            return base.SaveChangesAsync(ct);
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<Match>()
                .HasOne(m => m.HomeTeam)
                .WithMany()
                .HasForeignKey(m => m.HomeTeamId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Match>()
                .HasOne(m => m.AwayTeam)
                .WithMany()
                .HasForeignKey(m => m.AwayTeamId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<PlayerStats>()
                .HasOne(ps => ps.Match)
                .WithMany(m => m.PlayerStats)
                .HasForeignKey(ps => ps.MatchId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<PlayerStats>()
                .HasOne(ps => ps.User)
                .WithMany(u => u.PlayerStats)
                .HasForeignKey(ps => ps.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<PlayerStats>()
                .HasIndex(ps => new { ps.UserId, ps.MatchId })
                .IsUnique();

            modelBuilder.Entity<MatchLineupEntry>()
                .HasOne(entry => entry.Match)
                .WithMany(match => match.LineupEntries)
                .HasForeignKey(entry => entry.MatchId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<MatchLineupEntry>()
                .HasOne(entry => entry.Team)
                .WithMany()
                .HasForeignKey(entry => entry.TeamId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<MatchLineupEntry>()
                .HasOne(entry => entry.User)
                .WithMany(user => user.MatchLineupEntries)
                .HasForeignKey(entry => entry.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<MatchLineupEntry>()
                .HasIndex(entry => new { entry.MatchId, entry.TeamId, entry.Position })
                .IsUnique();

            modelBuilder.Entity<MatchLineupEntry>()
                .HasIndex(entry => new { entry.MatchId, entry.TeamId, entry.UserId })
                .IsUnique();

            modelBuilder.Entity<TeamStats>()
                .HasOne(ts => ts.Match)
                .WithMany(m => m.TeamStats)
                .HasForeignKey(ts => ts.MatchId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<TeamStats>()
                .HasOne(ts => ts.Team)
                .WithMany(t => t.MatchStats)
                .HasForeignKey(ts => ts.TeamId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Team>()
                .HasOne(t => t.Owner)
                .WithMany()
                .HasForeignKey(t => t.OwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Team>()
                .HasOne(t => t.CoOwner)
                .WithMany()
                .HasForeignKey(t => t.CoOwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<User>()
                .HasOne(u => u.Team)
                .WithMany()
                .HasForeignKey(u => u.TeamId)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Transfer>()
                .HasOne(t => t.User)
                .WithMany()
                .HasForeignKey(t => t.UserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Transfer>()
                .HasOne(t => t.FromTeam)
                .WithMany()
                .HasForeignKey(t => t.FromTeamId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<Transfer>()
                .HasOne(t => t.ToTeam)
                .WithMany()
                .HasForeignKey(t => t.ToTeamId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<LftListing>()
                .HasOne(listing => listing.User)
                .WithMany()
                .HasForeignKey(listing => listing.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<LfpListing>()
                .HasOne(listing => listing.Team)
                .WithMany()
                .HasForeignKey(listing => listing.TeamId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<LfpListing>()
                .HasOne(listing => listing.CreatedByUser)
                .WithMany()
                .HasForeignKey(listing => listing.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);

            modelBuilder.Entity<User>()
                .HasIndex(user => user.DiscordId)
                .IsUnique()
                .HasFilter("[DiscordId] <> ''");
        }
    }
}
