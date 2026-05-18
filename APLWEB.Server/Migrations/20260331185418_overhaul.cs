using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace APLWEB.Server.Migrations
{
    /// <inheritdoc />
    public partial class overhaul : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Matches_Teams_AwayTeamStatsId",
                table: "Matches");

            migrationBuilder.DropForeignKey(
                name: "FK_Matches_Teams_HomeTeamStatsId",
                table: "Matches");

            migrationBuilder.DropForeignKey(
                name: "FK_PlayerStats_Teams_TeamId",
                table: "PlayerStats");

            migrationBuilder.DropForeignKey(
                name: "FK_Users_PlayerStats_PlayerStatsId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Team",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Assists",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "CornerKicks",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Fouls",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Goals",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Interceptions",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "KeyInterceptions",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "KeyPasses",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "KeyTackles",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Offsides",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Passes",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Penalties",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "PossessionsLost",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "RedCards",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Shots",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "ShotsOnTarget",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "Tackles",
                table: "Teams");

            migrationBuilder.RenameColumn(
                name: "PlayerStatsId",
                table: "Users",
                newName: "TeamId");

            migrationBuilder.RenameIndex(
                name: "IX_Users_PlayerStatsId",
                table: "Users",
                newName: "IX_Users_TeamId");

            migrationBuilder.RenameColumn(
                name: "YellowCards",
                table: "Teams",
                newName: "OwnerId");

            migrationBuilder.RenameColumn(
                name: "TeamId",
                table: "PlayerStats",
                newName: "UserId");

            migrationBuilder.RenameColumn(
                name: "Rating",
                table: "PlayerStats",
                newName: "OverallRating");

            migrationBuilder.RenameColumn(
                name: "PreferredPosition",
                table: "PlayerStats",
                newName: "Position");

            migrationBuilder.RenameColumn(
                name: "PossessionLost",
                table: "PlayerStats",
                newName: "Score");

            migrationBuilder.RenameColumn(
                name: "AverageScore",
                table: "PlayerStats",
                newName: "PossessionsLost");

            migrationBuilder.RenameIndex(
                name: "IX_PlayerStats_TeamId",
                table: "PlayerStats",
                newName: "IX_PlayerStats_UserId");

            migrationBuilder.RenameColumn(
                name: "HomeTeamStatsId",
                table: "Matches",
                newName: "HomeTeamId");

            migrationBuilder.RenameColumn(
                name: "AwayTeamStatsId",
                table: "Matches",
                newName: "AwayTeamId");

            migrationBuilder.RenameIndex(
                name: "IX_Matches_HomeTeamStatsId",
                table: "Matches",
                newName: "IX_Matches_HomeTeamId");

            migrationBuilder.RenameIndex(
                name: "IX_Matches_AwayTeamStatsId",
                table: "Matches",
                newName: "IX_Matches_AwayTeamId");

            migrationBuilder.AddColumn<string>(
                name: "TeamLogo",
                table: "Teams",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "TeamName",
                table: "Teams",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "IsHomeTeam",
                table: "PlayerStats",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "TeamStats",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    MatchId = table.Column<int>(type: "int", nullable: false),
                    TeamId = table.Column<int>(type: "int", nullable: false),
                    IsHomeTeam = table.Column<bool>(type: "bit", nullable: false),
                    Passes = table.Column<int>(type: "int", nullable: false),
                    KeyPasses = table.Column<int>(type: "int", nullable: false),
                    Assists = table.Column<int>(type: "int", nullable: false),
                    Shots = table.Column<int>(type: "int", nullable: false),
                    ShotsOnTarget = table.Column<int>(type: "int", nullable: false),
                    Goals = table.Column<int>(type: "int", nullable: false),
                    Tackles = table.Column<int>(type: "int", nullable: false),
                    KeyTackles = table.Column<int>(type: "int", nullable: false),
                    Interceptions = table.Column<int>(type: "int", nullable: false),
                    KeyInterceptions = table.Column<int>(type: "int", nullable: false),
                    Possession = table.Column<int>(type: "int", nullable: false),
                    PossessionsLost = table.Column<int>(type: "int", nullable: false),
                    Fouls = table.Column<int>(type: "int", nullable: false),
                    Offsides = table.Column<int>(type: "int", nullable: false),
                    Handballs = table.Column<int>(type: "int", nullable: false),
                    SetPieceTimeouts = table.Column<int>(type: "int", nullable: false),
                    FreeKicks = table.Column<int>(type: "int", nullable: false),
                    Penalties = table.Column<int>(type: "int", nullable: false),
                    GoalKicks = table.Column<int>(type: "int", nullable: false),
                    CornerKicks = table.Column<int>(type: "int", nullable: false),
                    ThrowIns = table.Column<int>(type: "int", nullable: false),
                    YellowCards = table.Column<int>(type: "int", nullable: false),
                    RedCards = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TeamStats", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TeamStats_Matches_MatchId",
                        column: x => x.MatchId,
                        principalTable: "Matches",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_TeamStats_Teams_TeamId",
                        column: x => x.TeamId,
                        principalTable: "Teams",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Teams_OwnerId",
                table: "Teams",
                column: "OwnerId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStats_MatchId",
                table: "TeamStats",
                column: "MatchId");

            migrationBuilder.CreateIndex(
                name: "IX_TeamStats_TeamId",
                table: "TeamStats",
                column: "TeamId");

            migrationBuilder.AddForeignKey(
                name: "FK_Matches_Teams_AwayTeamId",
                table: "Matches",
                column: "AwayTeamId",
                principalTable: "Teams",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Matches_Teams_HomeTeamId",
                table: "Matches",
                column: "HomeTeamId",
                principalTable: "Teams",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PlayerStats_Users_UserId",
                table: "PlayerStats",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Teams_Users_OwnerId",
                table: "Teams",
                column: "OwnerId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Users_Teams_TeamId",
                table: "Users",
                column: "TeamId",
                principalTable: "Teams",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Matches_Teams_AwayTeamId",
                table: "Matches");

            migrationBuilder.DropForeignKey(
                name: "FK_Matches_Teams_HomeTeamId",
                table: "Matches");

            migrationBuilder.DropForeignKey(
                name: "FK_PlayerStats_Users_UserId",
                table: "PlayerStats");

            migrationBuilder.DropForeignKey(
                name: "FK_Teams_Users_OwnerId",
                table: "Teams");

            migrationBuilder.DropForeignKey(
                name: "FK_Users_Teams_TeamId",
                table: "Users");

            migrationBuilder.DropTable(
                name: "TeamStats");

            migrationBuilder.DropIndex(
                name: "IX_Teams_OwnerId",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "TeamLogo",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "TeamName",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "IsHomeTeam",
                table: "PlayerStats");

            migrationBuilder.RenameColumn(
                name: "TeamId",
                table: "Users",
                newName: "PlayerStatsId");

            migrationBuilder.RenameIndex(
                name: "IX_Users_TeamId",
                table: "Users",
                newName: "IX_Users_PlayerStatsId");

            migrationBuilder.RenameColumn(
                name: "OwnerId",
                table: "Teams",
                newName: "YellowCards");

            migrationBuilder.RenameColumn(
                name: "UserId",
                table: "PlayerStats",
                newName: "TeamId");

            migrationBuilder.RenameColumn(
                name: "Score",
                table: "PlayerStats",
                newName: "PossessionLost");

            migrationBuilder.RenameColumn(
                name: "PossessionsLost",
                table: "PlayerStats",
                newName: "AverageScore");

            migrationBuilder.RenameColumn(
                name: "Position",
                table: "PlayerStats",
                newName: "PreferredPosition");

            migrationBuilder.RenameColumn(
                name: "OverallRating",
                table: "PlayerStats",
                newName: "Rating");

            migrationBuilder.RenameIndex(
                name: "IX_PlayerStats_UserId",
                table: "PlayerStats",
                newName: "IX_PlayerStats_TeamId");

            migrationBuilder.RenameColumn(
                name: "HomeTeamId",
                table: "Matches",
                newName: "HomeTeamStatsId");

            migrationBuilder.RenameColumn(
                name: "AwayTeamId",
                table: "Matches",
                newName: "AwayTeamStatsId");

            migrationBuilder.RenameIndex(
                name: "IX_Matches_HomeTeamId",
                table: "Matches",
                newName: "IX_Matches_HomeTeamStatsId");

            migrationBuilder.RenameIndex(
                name: "IX_Matches_AwayTeamId",
                table: "Matches",
                newName: "IX_Matches_AwayTeamStatsId");

            migrationBuilder.AddColumn<string>(
                name: "Team",
                table: "Users",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Assists",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "CornerKicks",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Fouls",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Goals",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Interceptions",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "KeyInterceptions",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "KeyPasses",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "KeyTackles",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Offsides",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Passes",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Penalties",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "PossessionsLost",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "RedCards",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Shots",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "ShotsOnTarget",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Tackles",
                table: "Teams",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddForeignKey(
                name: "FK_Matches_Teams_AwayTeamStatsId",
                table: "Matches",
                column: "AwayTeamStatsId",
                principalTable: "Teams",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Matches_Teams_HomeTeamStatsId",
                table: "Matches",
                column: "HomeTeamStatsId",
                principalTable: "Teams",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_PlayerStats_Teams_TeamId",
                table: "PlayerStats",
                column: "TeamId",
                principalTable: "Teams",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Users_PlayerStats_PlayerStatsId",
                table: "Users",
                column: "PlayerStatsId",
                principalTable: "PlayerStats",
                principalColumn: "Id");
        }
    }
}
