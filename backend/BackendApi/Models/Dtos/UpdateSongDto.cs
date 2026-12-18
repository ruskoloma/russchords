namespace BackendApi.Models.Dtos;

public class UpdateSongDto
{
    public string? Name { get; set; }
    public string? Artist { get; set; }
    public string? Description { get; set; }
    [System.ComponentModel.DataAnnotations.Range(30, 300)]
    public int? Bpm { get => _bpm; set { _bpm = value; HasBpm = true; } }
    private int? _bpm;
    [System.Text.Json.Serialization.JsonIgnore]
    public bool HasBpm { get; private set; }
    public string? Content { get; set; }
    public string? RootNote { get; set; }
    /// <summary>
    /// Full replacement list of tags. Null means "no change"; an empty list
    /// means "remove all tags". Anything else is the new canonical set.
    /// </summary>
    public List<string>? Tags { get; set; }
}