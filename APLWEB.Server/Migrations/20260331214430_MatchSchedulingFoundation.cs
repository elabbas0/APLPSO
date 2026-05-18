using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace APLWEB.Server.Migrations
{
    /// <inheritdoc />
    public partial class MatchSchedulingFoundation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AwayScore",
                table: "Matches",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "HomeScore",
                table: "Matches",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsPostponed",
                table: "Matches",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "Leg",
                table: "Matches",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Matchday",
                table: "Matches",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "OriginalMatchDate",
                table: "Matches",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ResultMode",
                table: "Matches",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "ResultReason",
                table: "Matches",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "ResultSource",
                table: "Matches",
                type: "nvarchar(max)",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AwayScore",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "HomeScore",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "IsPostponed",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "Leg",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "Matchday",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "OriginalMatchDate",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "ResultMode",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "ResultReason",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "ResultSource",
                table: "Matches");
        }
    }
}
