using System.Text.Json;
using System.Text.Json.Serialization;

namespace Wallpapers.Core;

/// Same wallpaper on every monitor, or each its own (SPEC §10.25.6).
public enum MonitorMode { Same, Different }

/// The app's own settings (settings.json in the data folder; SPEC §10.25.4). Wallpaper settings
/// live in the pages' localStorage, not here.
public sealed record AppSettings(bool DrawAboveIcons = false, Rect? SettingsBounds = null, MonitorMode Monitors = MonitorMode.Same,
    bool FollowMouse = true, bool DesktopClicks = true, bool OfferInstall = true)
{
    /// The screen saver's options (SPEC §10.25.12).
    public SaverSettings Saver { get; init; } = new();

    /// Let the desktop's pages make a sound. The screen saver's never do (SPEC §10.25.9).
    public bool AllowSound { get; init; }

    /// Look for a new release about once a day and download it, ready to install from the tray (SPEC §4.10).
    public bool CheckForUpdates { get; init; } = true;

    /// When the updater last asked GitHub (UTC), or null.
    public DateTime? UpdateCheckedAt { get; init; }

    static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },   // "monitors": "different"
    };

    /// Missing → defaults. Unreadable → defaults, with the bad file kept beside it as settings.bad.json.
    public static AppSettings Load(string path)
    {
        if (!File.Exists(path)) return new AppSettings();
        var text = File.ReadAllText(path);
        try { return JsonSerializer.Deserialize<AppSettings>(text, Options) ?? new AppSettings(); }
        catch (JsonException)
        {
            File.WriteAllText(Path.Combine(Path.GetDirectoryName(path) ?? ".", Path.GetFileNameWithoutExtension(path) + ".bad.json"), text);
            return new AppSettings();
        }
    }

    /// Written to a temporary file, then moved over the old one: a crash mid-save never leaves half a file.
    public void Save(string path)
    {
        var temp = path + ".tmp";
        File.WriteAllText(temp, JsonSerializer.Serialize(this, Options));
        File.Move(temp, path, overwrite: true);
    }
}
