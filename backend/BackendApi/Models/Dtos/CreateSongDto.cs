namespace BackendApi.Models.Dtos;

public class CreateSongDto
{
    public string Name { get; set; } = string.Empty;
    public string? Artist { get; set; }
    public string? Description { get; set; }
    [System.ComponentModel.DataAnnotations.Range(30, 300)]
    public int? Bpm { get; set; }
    public string Content { get; set; } = string.Empty;
    public string? RootNote { get; set; }
    public List<string> Tags { get; set; } = new();
}