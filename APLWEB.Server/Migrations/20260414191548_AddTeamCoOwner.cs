using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace APLWEB.Server.Migrations
{
    /// <inheritdoc />
    public partial class AddTeamCoOwner : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CoOwnerId",
                table: "Teams",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Teams_CoOwnerId",
                table: "Teams",
                column: "CoOwnerId");

            migrationBuilder.AddForeignKey(
                name: "FK_Teams_Users_CoOwnerId",
                table: "Teams",
                column: "CoOwnerId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Teams_Users_CoOwnerId",
                table: "Teams");

            migrationBuilder.DropIndex(
                name: "IX_Teams_CoOwnerId",
                table: "Teams");

            migrationBuilder.DropColumn(
                name: "CoOwnerId",
                table: "Teams");
        }
    }
}
