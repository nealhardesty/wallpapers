using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Wallpapers.Tests;

public class UpdatesTests
{
    static AppVersion V(string s) => AppVersion.Parse(s)!;

    static string Release(string tag = "v0.37.0", bool draft = false, bool prerelease = false, long size = 26_000_000, string? only = null)
    {
        var assets = new List<object>();
        foreach (var name in new[] { "wallpapers-0.37.0.apk", "wallpapers-windows-0.37.0.zip", "wallpapers-windows-0.37.0.zip.sig",
                     "wallpapers-windows-0.37.0.zip.sha256", "wallpapers-mac-0.37.0.zip", "wallpapers-mac-0.37.0.zip.sig" })
            if (only == null || name.Contains(only) || !name.Contains("windows"))
                assets.Add(new { name, size, browser_download_url = $"https://github.com/owner/repo/releases/download/{tag}/{name}" });
        return JsonSerializer.Serialize(new { tag_name = tag, html_url = $"https://github.com/owner/repo/releases/tag/{tag}", draft, prerelease, assets });
    }

    [Fact]
    public void Api_url_comes_from_the_homepage()
    {
        Assert.Equal("https://api.github.com/repos/owner/repo/releases/latest", UpdateFeed.ApiUrl("https://github.com/owner/repo"));
        Assert.Equal("https://api.github.com/repos/owner/repo/releases/latest", UpdateFeed.ApiUrl("https://github.com/owner/repo/"));
        Assert.Null(UpdateFeed.ApiUrl(null));
        Assert.Null(UpdateFeed.ApiUrl("http://github.com/owner/repo"));
        Assert.Null(UpdateFeed.ApiUrl("https://example.com/owner/repo"));
        Assert.Null(UpdateFeed.ApiUrl("https://github.com/owner"));
        Assert.Null(UpdateFeed.ApiUrl("https://github.com/owner/repo/tree/main"));
    }

    [Fact]
    public void Parses_this_platforms_zip_and_signature()
    {
        var r = UpdateFeed.Parse(Release(), "windows")!;
        Assert.Equal(V("0.37.0"), r.Version);
        Assert.EndsWith("/wallpapers-windows-0.37.0.zip", r.ZipUrl);
        Assert.EndsWith("/wallpapers-windows-0.37.0.zip.sig", r.SigUrl);
        Assert.Equal("https://github.com/owner/repo/releases/tag/v0.37.0", r.PageUrl);
        Assert.Equal(26_000_000, r.ZipSize);
        Assert.EndsWith("/wallpapers-mac-0.37.0.zip", UpdateFeed.Parse(Release(), "mac")!.ZipUrl);
    }

    [Fact]
    public void Refuses_what_it_cant_install()
    {
        Assert.Null(UpdateFeed.Parse(Release(draft: true), "windows"));
        Assert.Null(UpdateFeed.Parse(Release(prerelease: true), "windows"));
        Assert.Null(UpdateFeed.Parse(Release(tag: "nightly"), "windows"));
        Assert.Null(UpdateFeed.Parse(Release(only: ".zip.sha256"), "windows"));                    // no zip, no signature
        Assert.Null(UpdateFeed.Parse(Release(only: "windows-0.37.0.zip.sig"), "windows"));        // a signature alone
        Assert.Null(UpdateFeed.Parse(Release(size: UpdateFeed.MaxZip + 1), "windows"));
        Assert.Null(UpdateFeed.Parse(Release(size: 0), "windows"));
        Assert.Null(UpdateFeed.Parse("[]", "windows"));
        Assert.ThrowsAny<JsonException>(() => UpdateFeed.Parse("<html>rate limited</html>", "windows"));
    }

    [Fact]
    public void Release_versions_carry_no_stamp_so_a_local_build_of_the_same_version_isnt_older() =>
        Assert.False(UpdateFeed.Parse(Release(tag: "v0.37.0"), "windows")!.Version > V("0.37.0+20261211090000"));

    /// Made by tools/update-sign.mjs's method (Node's crypto.sign, DER) with a throwaway key: .NET must agree.
    [Fact]
    public void Verifies_a_signature_made_by_node()
    {
        var f = JsonDocument.Parse(Fixture.Read("update-signature.json")).RootElement;
        var key = f.GetProperty("publicKey").GetString()!;
        var data = Convert.FromBase64String(f.GetProperty("data").GetString()!);
        var sig = f.GetProperty("signature").GetString()!;
        Assert.True(UpdateSignature.Verify(new MemoryStream(data), sig, key));
        data[0] ^= 1;
        Assert.False(UpdateSignature.Verify(new MemoryStream(data), sig, key));
    }

    [Fact]
    public void Refuses_another_key_and_garbage()
    {
        using var ours = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        using var theirs = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var data = Encoding.UTF8.GetBytes("zip");
        var sig = Convert.ToBase64String(theirs.SignData(data, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence));
        var key = Convert.ToBase64String(ours.ExportSubjectPublicKeyInfo());
        Assert.False(UpdateSignature.Verify(new MemoryStream(data), sig, key));
        Assert.False(UpdateSignature.Verify(new MemoryStream(data), "not base64!", key));
        Assert.False(UpdateSignature.Verify(new MemoryStream(data), sig, "not a key"));
        Assert.False(UpdateSignature.Verify(new MemoryStream(data), "", key));
        using var big = ECDsa.Create(ECCurve.NamedCurves.nistP384);   // only P-256 is ours
        var bigSig = Convert.ToBase64String(big.SignData(data, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence));
        Assert.False(UpdateSignature.Verify(new MemoryStream(data), bigSig, Convert.ToBase64String(big.ExportSubjectPublicKeyInfo())));
    }

    [Fact]
    public void Due_once_a_day_while_on()
    {
        var now = new DateTime(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc);
        Assert.True(UpdateSchedule.Due(true, null, now));
        Assert.False(UpdateSchedule.Due(false, null, now));
        Assert.False(UpdateSchedule.Due(true, now.AddHours(-23), now));
        Assert.True(UpdateSchedule.Due(true, now.AddHours(-24), now));
        Assert.True(UpdateSchedule.Due(true, now.AddHours(1), now));   // the clock went back
    }

    [Fact]
    public void Staging_keeps_only_the_newest_verified_update()
    {
        using var dir = new TempDir();
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var pub = Convert.ToBase64String(key.ExportSubjectPublicKeyInfo());
        var staging = new UpdateStaging(dir.Path);
        void Stage(string version, bool good = true)
        {
            var v = V(version);
            Directory.CreateDirectory(staging.Dir(v));
            var zip = Encoding.UTF8.GetBytes($"zip {version}");
            File.WriteAllBytes(staging.Zip(v), zip);
            if (!good) zip[0] ^= 1;
            File.WriteAllText(staging.Sig(v), Convert.ToBase64String(key.SignData(zip, HashAlgorithmName.SHA256, DSASignatureFormat.Rfc3279DerSequence)));
        }
        Stage("0.36.0");                      // installed already
        Stage("0.37.0");
        Stage("0.38.0");
        Stage("0.39.0", good: false);         // tampered
        Directory.CreateDirectory(Path.Combine(dir.Path, "0.40.0"));   // half a download: no zip
        Directory.CreateDirectory(Path.Combine(dir.Path, "junk"));
        File.WriteAllText(Path.Combine(dir.Path, "stray.tmp"), "");

        var logged = new List<string>();
        Assert.Equal(V("0.38.0"), staging.Tidy(V("0.36.5+20261211090000"), pub, logged.Add));
        Assert.Equal(["0.38.0"], Directory.EnumerateFileSystemEntries(dir.Path).Select(Path.GetFileName));
        Assert.Contains("update: removed 0.39.0", logged);

        Assert.Null(staging.Tidy(V("0.38.0"), pub));   // installed: nothing left to offer, and the folder is emptied
        Assert.Empty(Directory.EnumerateFileSystemEntries(dir.Path));
        Assert.Null(new UpdateStaging(dir.File("missing")).Tidy(V("0.1.0"), pub));
    }

    [Fact]
    public void Update_is_a_mode() => Assert.Equal(InstallMode.Update, InstallArgs.Parse(["--update"]).Mode);

    [Fact]
    public void Settings_check_for_updates_by_default_and_round_trip_the_last_check()
    {
        using var dir = new TempDir();
        Assert.True(new AppSettings().CheckForUpdates);
        var s = new AppSettings { CheckForUpdates = false, UpdateCheckedAt = new DateTime(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc) };
        s.Save(dir.File("settings.json"));
        Assert.Equal(s, AppSettings.Load(dir.File("settings.json")));
    }
}
