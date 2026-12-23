### 4.10 Desktop app updates (Mac and Windows; owner pick, 2026-12-11)

The Mac app (§10.55) and the installed Windows app (§10.25) keep themselves
up to date from this repo's GitHub Releases. **Passive** by the owner's
choice: the check and the download happen on their own, but nothing is
installed until the person picks it from the menu. No dialog, notification or
balloon comes up unasked.

- **Owner decisions (2026-12-11).** Download on its own, install from the
  menu; on by default with a *Check Automatically* toggle; a dot on the menu
  bar or tray icon while an update waits; every zip signed with a project key
  the apps carry, on both platforms (on the Mac on top of the Developer ID
  check); hand-rolled on the Mac (no Sparkle). This replaced an earlier "no
  online update check" decision for Windows (§10.25.20).
- **The one network use.** About once a day (an hourly tick asks whether a
  check is due: never checked, 24 h gone, or a last check in the future),
  plus *Check Now*: `GET
  https://api.github.com/repos/<owner>/<repo>/releases/latest`, the repo taken
  from `web/manifest.json`'s `homepage_url`, which the build stamps in
  (`WPHomepage` in the Mac Info.plist, `AssemblyMetadata("Homepage")` on
  Windows), so no Swift or C# names it. The User-Agent is `Wallpapers/<version>`
  and nothing else is sent: no ID, no telemetry. When a newer version exists,
  its `.sig` and zip are downloaded from the release (github.com, redirected
  to GitHub's asset host). Unauthenticated, so 60 requests an hour per IP is
  far more than enough. The first look is a minute after launch.
- **The feed** (`UpdateFeed.Parse` / `Updater.parse`, the same rules on
  both): not a draft or prerelease, a `vX.Y.Z` tag, and both
  `wallpapers-<mac|windows>-X.Y.Z.zip` and its `.sig` as `https://` assets, the
  zip at most 300 MB. Anything else is "up to date". Newer means
  major.minor.patch only: a local Windows build's `+stamp` never makes a
  release of the same version look newer.
- **The signature.** ECDSA P-256 over SHA-256 of the whole zip, DER, base64,
  in `<zip>.sig` (`tools/update-sign.mjs`). P-256, not Ed25519, because
  .NET 10 has no built-in Ed25519 and CryptoKit, .NET and Node all do P-256
  with no extra library. The public half is `tools/update-key.pem`
  (committed), stamped into both builds (`WPUpdateKey`;
  `AssemblyMetadata("UpdateKey")`; `WP_UPDATE_KEY=<pem>` swaps in a test key);
  the private half exists only as the `WALLPAPERS_UPDATE_KEY` repo secret
  (made 2026-12-11; no other copy was kept, by the owner's choice). The CI
  `release` job runs `make release-sign`, which refuses a key that doesn't
  match `tools/update-key.pem`, signs both desktop zips, verifies them, and
  publishes the `.sig` files. No secret: a warning, and the apps see no
  signature, so they treat the release as nonexistent rather than installing
  something unsigned. A download that doesn't verify is deleted, never kept.
  A cross-check fixture (`windows/Wallpapers.Tests/Fixtures/update-signature.json`,
  signed by Node with a throwaway key) is verified by the .NET tests and the
  Mac self-test.
- **Staging.** `<data>/updates/<X.Y.Z>/update.zip` and `.sig` (Windows:
  `%LOCALAPPDATA%\Wallpapers\updates`; Mac: `~/Library/Application
  Support/Wallpapers/Updates`). At launch, `Tidy` re-verifies what's there,
  keeps the newest version newer than the running one (it shows as ready with
  no network), and deletes the rest: installed or older versions, half
  downloads (Windows writes `.part` and renames), tampered zips, strays.
- **The menu.** While an update waits, the menu opens with a bold **Install
  Update X and Restart** (above a separator), and the icon wears a dot: on the
  Mac a dot in the template image's lower right with a clear ring around it
  (amber in the colour style); on Windows a white-ringed amber dot drawn on
  the tray icon. The Mac's tooltip says so too; Windows' does only until the
  tray next writes what's showing over it. **Updates ▸** holds a status row
  (*Up to date (0.36.5), checked 2 h ago*, *Downloading 0.37.0…*, *Couldn't
  check: …*), **Check Now**, **Check Automatically** (Mac `checkForUpdates`
  in UserDefaults; Windows `checkForUpdates` in settings.json, last check
  `updateCheckedAt`) and **Release Notes…** once a version is known.
- **Can't install, only link.** On the Mac, a copy under App Translocation
  (run from Downloads with the quarantine flag) or in a folder the user
  can't write; on Windows, a copy not run from the install folder (*Just
  Run*). They still check, and the top row becomes **Download Wallpapers
  X…**, which opens the release page.
- **Installing on the Mac.** Verify the zip again; `ditto -x -k` it into an
  `itemReplacementDirectory` beside the app (the same volume); the app inside
  must have our bundle identifier, the expected version, and a code signature
  that passes `SecStaticCodeCheckValidity` (all architectures, nested code,
  strict) against `identifier "com.roadwaffle.wallpapers.mac"`, plus `anchor
  apple generic and certificate leaf[subject.OU] = "<team>"` when the running
  copy has a Developer ID team (an ad-hoc build relies on the release
  signature). Then `FileManager.replaceItemAt` swaps the bundles (an atomic
  exchange; the running binary stays mapped). A `/bin/sh` waits for our pid
  to end and `open`s the app, and the app quits; the new copy replaces the
  installed screen saver at launch as it always has (§10.55, `WPBuild`).
  *Not verified by hand yet:* the relaunch through `open` (the self-test
  covers everything up to and including the swap on a scratch copy).
- **Installing on Windows.** Verify the zip again; extract it into
  `updates\X.Y.Z\app` (`ZipFile.ExtractToDirectory` refuses entries outside
  it); `Wallpapers\Wallpapers.exe` there must carry version X.Y.Z; start it
  with `--update`. That copy runs `Install.Update()`: §10.25.13's Apply
  without the dialog (it asks the running app to quit over the pipe, swaps the
  exe, `.scr` and `web\`, rolls back on failure and restarts the old copy),
  then starts the installed exe. If it fails with nothing left running it
  starts whatever is installed, never itself, which would only offer the same
  update again. If Windows refuses to start the downloaded exe (Smart App
  Control judges an unsigned build's hash; a file our own process downloads
  has no Mark of the Web, so SmartScreen doesn't ask), the row becomes
  **Download…** with the reason in the status row.
- **Off:** in `make mac-dev` (`WP_WEB_ROOT`), in Windows' dev and test
  flavours, in a build with no key or homepage, and in both self-tests (they
  never start the clock, so `make mac-test` and `make win-test` make no
  network call; the Windows one checks *Updates are off in the test build*).
- **Tests.** `make win-unit` (`UpdatesTests`: the API address, the feed and
  what it refuses, the Node signature and forgeries, the schedule, staging,
  `--update`, settings). `make mac-test` (the same feed, versions, Node
  signature and staging checks, the badge's pixels, and a whole install on a
  scratch copy of the app: zipped, signed with a throwaway key, unpacked,
  signature-checked, swapped, plus a tampered zip and a wrong version
  refused). `make win-test` reads Updates ▸ and the badge's pixels.
- **Losing the key.** If the secret is lost or leaked: `make update-key`, set
  the new secret, commit the new public half. Copies built with the old key
  won't accept anything signed with the new one, so their owners install the
  next release by hand once.

