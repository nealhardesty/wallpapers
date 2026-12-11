using System.Security.Cryptography;
using System.Text.Json;

namespace Wallpapers.Core;

/// A newer release on GitHub, as the updater needs it (SPEC §4.10): its version, its page, and this platform's zip
/// and signature.
public sealed record UpdateRelease(AppVersion Version, string PageUrl, string ZipUrl, string SigUrl, long ZipSize);

/// Reading GitHub's "latest release" answer (SPEC §4.10). The repository comes from the homepage build.sh stamps
/// in, so no C# names it.
public static class UpdateFeed
{
    /// The biggest zip we'll fetch: today's is about 25 MB.
    public const long MaxZip = 300L * 1024 * 1024;

    /// "https://github.com/owner/repo" → its latest-release API address; null for anything else (a build without a
    /// homepage never checks).
    public static string? ApiUrl(string? homepage)
    {
        if (homepage == null || !Uri.TryCreate(homepage.TrimEnd('/'), UriKind.Absolute, out var uri)
            || uri.Scheme != "https" || uri.Host != "github.com") return null;
        var parts = uri.AbsolutePath.Trim('/').Split('/');
        return parts is [{ Length: > 0 } owner, { Length: > 0 } repo]
            ? $"https://api.github.com/repos/{owner}/{repo}/releases/latest" : null;
    }

    /// The release, with `wallpapers-{platform}-{version}.zip` and its `.sig`; null when it's a draft or
    /// prerelease, the tag isn't a version, either asset is missing, or the zip is implausibly big. Throws
    /// JsonException on text that isn't JSON.
    public static UpdateRelease? Parse(string json, string platform)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object || Bool(root, "draft") || Bool(root, "prerelease")) return null;
        if (AppVersion.Parse(Text(root, "tag_name")?.TrimStart('v')) is not { Stamp: 0 } version) return null;
        var page = Text(root, "html_url");
        if (page == null || !root.TryGetProperty("assets", out var assets) || assets.ValueKind != JsonValueKind.Array) return null;
        var zipName = $"wallpapers-{platform}-{version.Display}.zip";
        string? zip = null, sig = null;
        long size = 0;
        foreach (var asset in assets.EnumerateArray())
        {
            var name = Text(asset, "name");
            var url = Text(asset, "browser_download_url");
            if (url == null || !url.StartsWith("https://", StringComparison.Ordinal)) continue;
            if (name == zipName)
            {
                zip = url;
                size = asset.TryGetProperty("size", out var s) && s.TryGetInt64(out var n) ? n : 0;
            }
            else if (name == zipName + ".sig") sig = url;
        }
        return zip != null && sig != null && size is > 0 and <= MaxZip ? new UpdateRelease(version, page, zip, sig, size) : null;
    }

    static string? Text(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    static bool Bool(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
}

/// The release signature (SPEC §4.10): ECDSA P-256 over SHA-256 of the whole zip, DER, base64, made in CI by
/// tools/update-sign.mjs. The public key is base64 SubjectPublicKeyInfo (tools/update-key.pem without its lines).
public static class UpdateSignature
{
    /// False for a bad signature, a bad key, or text that isn't base64; never throws for those.
    public static bool Verify(Stream data, string signatureBase64, string publicKeyBase64)
    {
        try
        {
            using var ecdsa = ECDsa.Create();
            ecdsa.ImportSubjectPublicKeyInfo(Convert.FromBase64String(publicKeyBase64.Trim()), out _);
            if (ecdsa.KeySize != 256) return false;
            return ecdsa.VerifyData(data, Convert.FromBase64String(signatureBase64.Trim()), HashAlgorithmName.SHA256,
                DSASignatureFormat.Rfc3279DerSequence);
        }
        catch (Exception e) when (e is FormatException or CryptographicException) { return false; }
    }

    public static bool VerifyFile(string zip, string sigFile, string publicKeyBase64)
    {
        if (!File.Exists(zip) || !File.Exists(sigFile)) return false;
        using var stream = File.OpenRead(zip);
        return Verify(stream, File.ReadAllText(sigFile), publicKeyBase64);
    }
}

/// When to ask GitHub again (SPEC §4.10): about once a day while checking is on.
public static class UpdateSchedule
{
    public static readonly TimeSpan Every = TimeSpan.FromHours(24);

    /// Never checked, a day gone, or a last check in the future (the clock moved back): due.
    public static bool Due(bool enabled, DateTime? lastChecked, DateTime now) =>
        enabled && (lastChecked is not { } last || now - last >= Every || last > now);
}

/// Downloaded updates waiting to be installed (SPEC §4.10): `<folder>\<version>\update.zip` and `update.zip.sig`,
/// unpacked into `<version>\app` only when the person installs it.
public sealed class UpdateStaging(string folder)
{
    public string Folder => folder;
    public string Dir(AppVersion v) => Path.Combine(folder, v.Display);
    public string Zip(AppVersion v) => Path.Combine(Dir(v), "update.zip");
    public string Sig(AppVersion v) => Zip(v) + ".sig";
    public string AppDir(AppVersion v) => Path.Combine(Dir(v), "app");

    /// The newest staged version newer than `running` whose zip verifies, or null. Everything else (installed or
    /// older versions, unverifiable or half-downloaded ones, stray files) is deleted on the way; best effort.
    public AppVersion? Tidy(AppVersion running, string publicKey, Action<string>? log = null)
    {
        if (!Directory.Exists(folder)) return null;
        var good = new List<AppVersion>();
        foreach (var dir in Directory.EnumerateDirectories(folder))
        {
            var v = AppVersion.Parse(Path.GetFileName(dir));
            if (v is { Stamp: 0 } && v > running && UpdateSignature.VerifyFile(Zip(v), Sig(v), publicKey)) good.Add(v);
            else Remove(dir, log);
        }
        foreach (var file in Directory.EnumerateFiles(folder)) Remove(file, log);
        var best = good.Max();
        foreach (var v in good.Where(v => v != best)) Remove(Dir(v), log);
        return best;
    }

    static void Remove(string path, Action<string>? log)
    {
        try
        {
            if (Directory.Exists(path)) Directory.Delete(path, true);
            else File.Delete(path);
            log?.Invoke($"update: removed {Path.GetFileName(path)}");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { log?.Invoke($"update: left {path}: {e.Message}"); }
    }
}
