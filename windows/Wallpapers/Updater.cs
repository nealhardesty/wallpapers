using System.Diagnostics;
using System.IO.Compression;
using System.Reflection;

namespace Wallpapers;

/// Keeps the app up to date (SPEC §4.10): about once a day it asks GitHub for the latest release, downloads a
/// newer one's zip and signature in the background, and verifies it against the key build.sh stamped in. Nothing
/// is installed until the person picks Install Update in the tray; then the downloaded exe runs with --update,
/// which replaces this install through Install.Apply (as the Update offer does) and restarts it. Only the
/// installed run flavour installs; a copy run from a download says a newer one is out and links to it.
sealed class Updater : IDisposable
{
    public enum Phase { Idle, Checking, Downloading, Ready, Available, Installing }

    /// tools/update-key.pem's base64, stamped by build.sh; null in a build without it (it never checks).
    static string? PublicKey { get; } =
        typeof(App).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>().FirstOrDefault(a => a.Key == "UpdateKey")?.Value is { Length: > 0 } k ? k : null;

    static readonly TimeSpan FirstCheck = TimeSpan.FromMinutes(1), Tick = TimeSpan.FromHours(1);

    readonly App app;
    readonly AppVersion? running = AppVersion.Parse(App.Version);
    readonly string? api = UpdateFeed.ApiUrl(App.Homepage);
    readonly UpdateStaging staging;
    readonly System.Windows.Forms.Timer timer = new();
    readonly HttpClient http;
    bool disposed;

    public Phase State { get; private set; }
    /// The newer version: Ready (downloaded and verified) or Available (only a link).
    public AppVersion? Version { get; private set; }
    /// Its release page, for Release Notes… and Download….
    public string? Page { get; private set; }
    /// Why the last check, download or install didn't work, or null.
    public string? Problem { get; private set; }
    public event Action? Changed;

    /// This build can check: the normal flavour, with a version, a homepage and a key.
    public bool Supported => app.Paths.Flavor == "run" && running != null && api != null && PublicKey != null;
    public bool Enabled => app.Settings.CheckForUpdates;
    /// An update waits to be installed, or (not installed) to be downloaded by hand: the tray badges its icon.
    public bool Waiting => State is Phase.Ready or Phase.Available;

    public Updater(App app)
    {
        this.app = app;
        staging = new UpdateStaging(Path.Combine(app.Paths.Root, "updates"));
        http = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        // GitHub's API wants a User-Agent; ours names the app and its version, nothing about the person.
        http.DefaultRequestHeaders.UserAgent.ParseAdd($"Wallpapers/{running?.Display ?? "0"}");
        timer.Tick += (_, _) =>
        {
            timer.Interval = (int)Tick.TotalMilliseconds;
            if (UpdateSchedule.Due(Enabled, app.Settings.UpdateCheckedAt, DateTime.UtcNow)) _ = CheckAsync(manual: false);
        };
    }

    /// Picks up a download left from an earlier run (verified again), clears installed ones, and starts the clock.
    public async Task StartAsync()
    {
        if (!Supported) { Log.Info($"update: off in this build ({app.Paths.Flavor}{(PublicKey == null ? ", no key" : "")}{(api == null ? ", no homepage" : "")})"); return; }
        var found = await Task.Run(() => staging.Tidy(running!, PublicKey!, Log.Info));
        if (disposed) return;
        if (found != null && CanInstall)
        {
            Version = found;
            Set(Phase.Ready);
            Log.Info($"update: {found.Display} downloaded earlier, ready to install");
        }
        timer.Interval = (int)FirstCheck.TotalMilliseconds;
        timer.Start();
    }

    bool CanInstall => app.Installer?.InstalledHere == true;

    public void SetEnabled(bool on)
    {
        app.SaveSettings(app.Settings with { CheckForUpdates = on });
        Log.Info($"update: check automatically {(on ? "on" : "off")}");
        Changed?.Invoke();
        if (on && UpdateSchedule.Due(true, app.Settings.UpdateCheckedAt, DateTime.UtcNow)) _ = CheckAsync(manual: false);
    }

    /// Asks GitHub, and downloads a newer release when this copy can install it. Quiet: a failure only shows in
    /// the tray's status row.
    public async Task CheckAsync(bool manual)
    {
        if (!Supported || State is Phase.Checking or Phase.Downloading or Phase.Installing) return;
        var before = State;
        Problem = null;
        Set(Phase.Checking);
        try
        {
            var json = await GetStringAsync(api!);
            app.SaveSettings(app.Settings with { UpdateCheckedAt = DateTime.UtcNow });
            var release = UpdateFeed.Parse(json, "windows");
            if (release == null || !(release.Version > running))
            {
                Log.Info($"update: up to date ({running!.Display}; latest {release?.Version.Display ?? "has no Windows zip"}){(manual ? " (asked)" : "")}");
                Version = null;
                Set(Phase.Idle);
                return;
            }
            Version = release.Version;
            Page = release.PageUrl;
            if (before == Phase.Ready && File.Exists(staging.Zip(release.Version))) { Set(Phase.Ready); return; }
            if (!CanInstall)
            {
                Log.Info($"update: {release.Version.Display} is out; not installed, so only a link");
                Set(Phase.Available);
                return;
            }
            Set(Phase.Downloading);
            await DownloadAsync(release);
            Log.Info($"update: {release.Version.Display} downloaded and verified, ready to install");
            Set(Phase.Ready);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or IOException or UnauthorizedAccessException
                                      or System.Text.Json.JsonException or InvalidDataException)
        {
            Problem = e is TaskCanceledException ? "timed out" : e.Message;
            Log.Warn($"update: {Problem}");
            Set(before is Phase.Ready or Phase.Available ? before : Phase.Idle);
        }
    }

    async Task<string> GetStringAsync(string url)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.Accept.ParseAdd("application/vnd.github+json");
        using var cancel = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        using var response = await http.SendAsync(request, cancel.Token);
        if (!response.IsSuccessStatusCode) throw new HttpRequestException($"GitHub answered {(int)response.StatusCode}");
        return await response.Content.ReadAsStringAsync(cancel.Token);
    }

    /// The signature, then the zip into .part (renamed only when whole and verified): a half download never
    /// looks ready, and Tidy clears it next time.
    async Task DownloadAsync(UpdateRelease release)
    {
        var v = release.Version;
        Directory.CreateDirectory(staging.Dir(v));
        var sig = await GetStringAsync(release.SigUrl);
        var part = staging.Zip(v) + ".part";
        using (var response = await http.GetAsync(release.ZipUrl, HttpCompletionOption.ResponseHeadersRead))
        {
            response.EnsureSuccessStatusCode();
            if (response.Content.Headers.ContentLength is > UpdateFeed.MaxZip) throw new InvalidDataException("the download is too big");
            await using var file = File.Create(part);
            await using var body = await response.Content.ReadAsStreamAsync();
            var buffer = new byte[81920];
            long total = 0;
            for (int n; (n = await body.ReadAsync(buffer)) > 0;)
            {
                total += n;
                if (total > UpdateFeed.MaxZip) throw new InvalidDataException("the download is too big");
                await file.WriteAsync(buffer.AsMemory(0, n));
            }
        }
        File.WriteAllText(staging.Sig(v), sig);
        if (!await Task.Run(() => UpdateSignature.VerifyFile(part, staging.Sig(v), PublicKey!)))
        {
            File.Delete(part);
            File.Delete(staging.Sig(v));
            throw new InvalidDataException($"the {v.Display} download isn't signed by this project's key; not kept");
        }
        File.Move(part, staging.Zip(v), overwrite: true);
    }

    /// Install Update: verifies the zip again, unpacks it, and starts its exe with --update; that copy quits this
    /// one, swaps the files and starts the new install. Stays put when Windows won't start it (Smart App Control
    /// can refuse an unsigned exe), and offers the download page instead.
    public async Task InstallAsync()
    {
        if (State != Phase.Ready || Version is not { } v) return;
        Set(Phase.Installing);
        try
        {
            var exe = await Task.Run(() =>
            {
                if (!UpdateSignature.VerifyFile(staging.Zip(v), staging.Sig(v), PublicKey!))
                    throw new InvalidDataException($"the {v.Display} download no longer verifies; it'll be fetched again");
                var dir = staging.AppDir(v);
                if (Directory.Exists(dir)) Directory.Delete(dir, true);
                ZipFile.ExtractToDirectory(staging.Zip(v), dir);   // refuses entries that point outside dir
                var exe = Path.Combine(dir, "Wallpapers", "Wallpapers.exe");
                var version = File.Exists(exe) ? AppVersion.Parse(FileVersionInfo.GetVersionInfo(exe).ProductVersion) : null;
                if (version?.Display != v.Display) throw new InvalidDataException($"the {v.Display} download holds {version?.Display ?? "no Wallpapers.exe"}");
                return exe;
            });
            Log.Info($"update: starting {exe} --update");
            N.AllowSetForegroundWindow(N.ASFW_ANY);   // its "couldn't update" dialog comes up in front
            Process.Start(new ProcessStartInfo(exe, "--update") { WorkingDirectory = Path.GetDirectoryName(exe)!, UseShellExecute = false });
            // It asks us to quit over the pipe once it's ready to swap. Still here a minute later: it died first.
            await Task.Delay(TimeSpan.FromMinutes(1));
            if (!disposed && State == Phase.Installing)
            {
                Problem = "the new version started but didn't take over; see the log";
                Log.Warn($"update: install: {Problem}");
                Set(Phase.Ready);
            }
        }
        catch (Exception e) when (e is InvalidDataException or IOException or UnauthorizedAccessException)
        {
            Problem = e.Message;
            Log.Warn($"update: install: {e.Message}");
            try { Directory.Delete(staging.Dir(v), true); } catch (Exception x) when (x is IOException or UnauthorizedAccessException) { }
            Version = null;
            Set(Phase.Idle);
        }
        catch (System.ComponentModel.Win32Exception e)
        {
            Problem = $"Windows wouldn't start the new version ({e.Message}); download it from the release page instead";
            Log.Warn($"update: install: {Problem}");
            Set(Phase.Available);
        }
    }

    /// The tray's status row.
    public string Status()
    {
        if (!Supported) return app.Paths.Flavor == "run" ? "Updates aren't available in this build" : $"Updates are off in the {app.Paths.Flavor} build";
        var latest = Version?.Display;
        var line = State switch
        {
            Phase.Checking => "Checking for updates…",
            Phase.Downloading => $"Downloading {latest}…",
            Phase.Installing => $"Installing {latest}…",
            Phase.Ready => Problem != null ? $"{latest} is ready; last try: {Problem}" : $"{latest} is downloaded and ready",
            Phase.Available => Problem != null ? $"{latest} is out; {Problem}" : $"{latest} is out",
            _ when Problem != null => $"Couldn't check: {Problem}",
            _ => app.Settings.UpdateCheckedAt is { } at ? $"Up to date ({running!.Display}), checked {Ago(at)}" : $"Version {running!.Display}",
        };
        return line;
    }

    static string Ago(DateTime utc)
    {
        var span = DateTime.UtcNow - utc;
        return span.TotalMinutes < 1 ? "just now" : span.TotalHours < 1 ? $"{(int)span.TotalMinutes} min ago"
            : span.TotalDays < 1 ? $"{(int)span.TotalHours} h ago" : utc.ToLocalTime().ToString("d MMM");
    }

    void Set(Phase phase)
    {
        State = phase;
        if (!disposed) Changed?.Invoke();
    }

    public void Dispose()
    {
        disposed = true;
        timer.Dispose();
        http.Dispose();
    }
}
