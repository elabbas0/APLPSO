using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace APLWEB.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddTeamAbbreviation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "TeamAbbreviation",
                table: "Teams",
                type: "nvarchar(5)",
                maxLength: 5,
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "TeamAbbreviation",
                table: "Teams");
        }
    }
}
