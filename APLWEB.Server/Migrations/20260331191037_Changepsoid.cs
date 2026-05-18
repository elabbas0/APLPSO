using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace APLWEB.Server.Migrations
{
    /// <inheritdoc />
    public partial class Changepsoid : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "SteamID",
                table: "Users",
                newName: "PSOID");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "PSOID",
                table: "Users",
                newName: "SteamID");
        }
    }
}
