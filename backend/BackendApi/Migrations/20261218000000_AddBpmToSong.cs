using Microsoft.EntityFrameworkCore.Migrations;

namespace BackendApi.Migrations;

public partial class AddBpmToSong : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(name: "Bpm", table: "songs", type: "integer", nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(name: "Bpm", table: "songs");
    }
}
