### 10.55 macOS: live desktop and screen saver (`mac/`, owner idea)

One native Mac app that runs the same `web/` wallpapers as the desktop
background *and* as a screen saver, the way `android/` does for phones. The
desktop is the must-have; the saver is a bonus (owner), because it runs inside
an Apple host with bugs of its own. macOS 14 or later. The app updates itself
(§4.10). **M0** to **M4**, here and in code comments, are the stages it was
built in; the spikes (M0) are at the end.

#### What macOS allows

| Goal | How | Risk |
|---|---|---|
| Live desktop background | One borderless `NSWindow` per display at the desktop window level, holding a `WKWebView` | Low |
| Lock screen | A rendered still as the real desktop picture (`NSWorkspace.setDesktopImageURL`) | Low |
| Screen saver | A `.saver` bundle (`ScreenSaverView`) run by Apple's `legacyScreenSaver` host | **Medium to high:** the host's bugs, below |
| A "Set as wallpaper" picker entry, as on Android | None: macOS has no third-party live-wallpaper API | the app *is* the wallpaper |

- Every live-wallpaper app for macOS puts its own window just above the
  desktop picture and below the icons: level
  `CGWindowLevelForKey(.desktopWindow) + 1` (use the function, never a
  hard-coded number)
  ([example of the technique](https://dev.to/gruffix/building-ambient-desktop-particles-for-macos-with-caemitterlayer)).
- A window at that level does **not** show on the lock screen or login window:
  those draw the desktop *picture*.
- `CGWindowListCreateImage` is going away
  ([Apple forums](https://developer.apple.com/forums/thread/849969)). We don't
  need it: `WKWebView.takeSnapshot` renders the still and the self-test's
  frames.
- `.saver` bundles still load on macOS 26 (Tahoe), and Apple said no
  app-extension saver API was coming in it
  ([thread](https://developer.apple.com/forums/thread/787444)). Tahoe moved the
  saver's settings into the Wallpaper pane; the old `ScreenSaver-Settings` deep
  link no longer works.
- **Known host bugs**, reported by others and without a code fix:
  - partial rendering, and `setInterval` firing about once a second, on Sonoma
    ([thread](https://developer.apple.com/forums/thread/736716))
  - a `WKWebView` saver blank on the second display on Tahoe, and third-party
    savers stopping it from showing at all
  - macOS 26.4: `WKWebView` content disappears after about 3 seconds
    (FB22353950, [thread](https://developer.apple.com/forums/thread/820860))
  - the saver's **Options** button can do nothing
    ([WebViewScreenSaver](https://github.com/liquidx/webviewscreensaver) says
    the same), so settings can't live in the saver
  - the host is sandboxed: preferences and files behave differently
    ([thread](https://developer.apple.com/forums/thread/119731)), and its
    `localStorage` isn't the app's
  - its web view can lose every canvas's contents at once (Harvest Valley's
    "stroke", §10.22): wallpapers that bake layers should probe for it and
    rebake
- The Aerial saver moved to Apple's private app-extension API. We won't:
  private API breaks with every OS update and can't be distributed cleanly.

#### Architecture

`swiftc`, from `mac/build.sh`: no Xcode project and no packages. The build
makes the app and the saver, and puts the saver inside the app.

```
mac/
  Wallpapers/              the app: a menu bar agent (LSUIElement)
    main, App              launch, one copy at a time, wiring
    Desktop                one window and web view per display; the mouse
    MenuBar, MenuBarIcon   the menu; the icon, drawn in code
    SettingsWindow         the page with its panel open, in a normal window
    WebFactory             web views: one data store, links open in the browser
    AssetScheme            serves web/ at wp://app/, and bing.json
    Power                  occlusion, lock, sleep, Low Power Mode, heat, battery → WP.power
    Still                  a still of each display's page as the desktop picture
    SaverInstall, SaverSync   puts the saver in place; mirrors settings to it
    LocalNetwork           macOS's Local Network permission, for Jellyfin (§10.21)
    Updater                §4.10
    SelfTest, Log
  Saver/                   Wallpapers.saver: WallpapersSaverView, SaverConfig, ClockOverlay (and AssetScheme, Power)
  SaverHarness/            loads the built saver outside Apple's host, for tests
  build.sh  release.sh  saver-live.sh
```

- **The page** gets `?host=mac` (the saver `?host=mac-saver`). Both are
  host kinds (`WP.hostKind`) with no corner buttons on the desktop, where
  nothing can click them (the settings window has them), and otherwise the browser defaults (Auto, ceiling High,
  battery-aware; Medium on battery, Low under 20%).
- **Serving `web/`:** a custom scheme, `wp://app/`, not `file://`, so every web
  view shares one `localStorage` origin and the CSP (§5) holds. No local
  server, no open port. `web/` is copied into the bundle at build time;
  `WP_WEB_ROOT` serves a checkout instead (`make mac-dev`), and `WP_WALLPAPER`
  pins one wallpaper.
- **`bing.json`** is answered by the app, from Bing's archive, cached for an
  hour: a page can't fetch it itself (no CORS). `bing.js` asks for it on `wp:`
  pages for that reason.
- **Windows:** borderless, black, never key or main, ignoring the mouse, on
  every Space (`.canJoinAllSpaces, .stationary, .ignoresCycle,
  .fullScreenAuxiliary`). They follow displays half a second after
  `didChangeScreenParameters`, which gives displays time to settle.
  Every display shows the same wallpaper: a per-display choice isn't built.
- **Settings:** the same panel in a normal window. The desktop ignores keys and
  clicks, so the menu (**Settings…**) or opening the app again shows it. It
  shares the desktop's data store, so changes arrive as `storage` events. The
  app is in the Dock only while it's open. The first-run hint (`wp:hinted`) is
  pre-set: "press , for settings" is wrong on a desktop that ignores keys.
- **Power (§4.8):** `WP.power({ hidden, saver, thermal, battery })` per window.
  `hidden` when the window is occluded (a full-screen app pauses only its
  display), displays asleep, the session locked (asked at launch too: the app
  may start behind the lock screen), a screen saver running, or the menu's
  Pause. Low Power Mode → `saver`; `thermalState` fair, serious, critical →
  `light`, `severe`, `critical`; IOKit's internal battery → `battery`.
- **The mouse:** the windows ignore it (it belongs to Finder and the icons),
  but a global `NSEvent` monitor needs no permission. Moves, at most 30 a
  second, become pointer events in the stage, so fish follow and fireflies
  flee; a click counts only on the **bare desktop**, when the front window at
  that point in the window list is at or below Finder's icon level. **Wallpaper
  Reacts to the Mouse** turns it off. Keys never reach the wallpaper, and there
  is no "play in a window" as on Windows.
- **The menu:** what's showing; Wallpaper ▸, Surprise Me, Next, Previous;
  Pause, Wallpaper Reacts to the Mouse, Menu Bar Icon ▸; Settings…, Screen
  Saver ▸, Use as Lock Screen Picture…, Open at Login (`SMAppService`),
  Updates ▸; Quit. While an update waits it opens with Install Update (§4.10).
- **The icon** (`MenuBarIcon.swift`) is the project's own (`icon.svg`), drawn
  in code at 18 pt from the SVG's geometry. By default a **template image**
  (black and alpha; the moon, stars, far ridge and fireflies cut out), so macOS
  tints it for light and dark bars, inverts it while the menu is open, and
  honours Increase Contrast and Reduce Transparency. **In Colour** draws the
  scene with a faint white edge so the dark sky keeps a shape on a dark bar.
- **Lock screen still** (`Still.swift`): renders each display's page at native
  pixels and makes it the desktop picture. Only on request, with a
  confirmation: it replaces the user's own picture.

#### The screen saver

A `WKWebView` in the saver, sharing `AssetScheme` and `Power` with the app,
with its own copy of `web/` and a thumbnail for System Settings. Two
alternatives weren't needed, since this works on 26.5.2: a pre-rendered video
loop played by `AVPlayerLayer` (immune to the host's web view bugs, but not
live), which stays the option if a later macOS breaks web views in savers for
good; and native Metal ports.

- **Installing** (menu: Screen Saver → Install Screen Saver…) copies it to
  `~/Library/Screen Savers`, no admin rights. At launch the app replaces an
  installed copy that differs (`WPBuild` in the saver's Info.plist, a hash of
  its binary) and restarts the host.
- **A new saver isn't listed until the wallpaper service rescans.** macOS 26
  reads `~/Library/Screen Savers` only when `WallpaperAgent` starts, so
  installing restarts it and `legacyScreenSaver` (which keeps a loaded saver in
  memory); launchd brings both back at once.
- **Choosing it is manual.** macOS 26 keeps the choice in the wallpaper store,
  which has no public way in, and `com.apple.screensaver` `moduleDict` does
  nothing; the app opens the right System Settings pane.
- **Settings reach it as files.** The saver can read
  `~/Library/Application Support/Wallpapers/` in the real home, but not the
  app's preferences or `localStorage` (spike M0.3). `SaverSync` mirrors every
  `wp:` key to `saver.json` a second after it settles (a user script wraps
  `Storage` in every frame), with the menu's choices and the catalog;
  `wp:hinted` is left out. The saver seeds its own throwaway page storage from
  it before the page's scripts run. With no file it shows Seasonal.
- **Sign-in tokens** (the catalog's `secrets`, Jellyfin's) go to
  `saver-secrets.json` beside it (owner, 2026-12), so the saver can play from
  a server you signed in to: created 0600 on a temporary file, then renamed, so
  it's never readable by anyone else even for a moment, and deleted when there
  are none. The saver reaches the server from Apple's host, whose Local Network
  permission the app can't ask for; if macOS blocks it, the frame shows its
  offline state.
- **Choices** (menu, Screen Saver): *Same as the Desktop* (default; follows the
  mirrored `wp:current`, Seasonal included), *A Different One Each Time*
  (changing every 1, 5, 15 or 30 minutes, 5 by default) or *One Wallpaper*; and
  *Show a Clock* (time and date, native, moving each minute). Random skips
  Blank, wallpapers that play media, and those that need a network to draw
  (Bing, Jellyfin). Displays avoid each other's wallpaper, since one host
  process holds every display's view.
- **Watchdog.** The page's frame counter is checked every 4 s. Two stalls in a
  row take the next step: reload, rebuild the web view, then a clock on black,
  with the page tried again a minute later. A dead web-content process takes
  the next step at once.
- **Stopping:** `stopAnimation` and the saver's start and stop notifications
  pause the page, because macOS 26's host can leave a saver running after it
  ends.
- **Options button:** Tahoe's does nothing; older macOS shows a sheet that
  points to the menu.

#### Signing and distribution

A signed, notarized zip on the GitHub Release (owner: a paid Apple Developer
account since December 2026). No Mac App Store: a `.saver` can't go there. A
Homebrew cask was considered and left out: a second repo and a token for
little gain. Bundle ids `com.roadwaffle.wallpapers.mac` and
`com.roadwaffle.wallpapers.mac.saver`.

- **`mac/build.sh` signs inside-out:** the saver, then the app that carries it.
  Those are the only Mach-O files, so nothing else needs a signature. With a
  Developer ID each gets `--options runtime --timestamp` (notarization requires
  both). There is no entitlements file: the app isn't sandboxed, so it needs
  none for the network, and WebKit's JIT runs in WebKit's own processes.
- **`mac/release.sh`** builds both architectures and checks before it zips: app
  and saver universal, versions matching `web/manifest.json`, `web/`, the icon
  and the updater's key in, signatures valid. Then it submits with `xcrun
  notarytool submit --wait` (an App Store Connect API key; on failure it
  prints the `notarytool log`), staples the ticket (so a download opens with no
  warning, offline too), zips with `ditto` (which keeps the signature and
  ticket), and checks an unzipped copy with `codesign`, `stapler validate` and
  `spctl`. Output: `dist/wallpapers-mac-<version>.zip` and `.sha256`.
- **Who signs.** `MAC_SIGN_IDENTITY` (a name or SHA-1) selects the identity;
  `MAC_SIGN=auto` takes the keychain's first "Developer ID Application" one
  (`MAC_SIGN=auto make mac-install`). `MAC_NOTARY_KEY` (path to the `.p8`),
  `MAC_NOTARY_KEY_ID` and `MAC_NOTARY_ISSUER_ID` turn on notarization, which
  refuses to start without a Developer ID; `MAC_TEAM_ID`, if set, must match.
  With none of them the build is ad-hoc (the app with the hardened runtime, the
  saver without), and `mac-release` ends `NOT notarized`. That is what forks,
  pull requests and contributors get, and it needs nothing.
- **CI secrets** (repository secrets; never a value in the repo):
  - `MAC_CERT_P12_BASE64`: base64 of a `.p12` with the "Developer ID
    Application: … (TEAMID)" certificate and its private key. Made once: a CSR
    from Keychain Access, the certificate from developer.apple.com →
    Certificates, then Keychain Access → My Certificates → export with its key,
    and `base64 -i cert.p12 | gh secret set MAC_CERT_P12_BASE64`. (A `.p12`
    from OpenSSL 3 needs `-legacy`, or `security import` can't read it.)
  - `MAC_CERT_PASSWORD`: that `.p12`'s password.
  - `MAC_NOTARY_KEY_BASE64`: base64 of an App Store Connect **Team** API key
    (`.p8`, Users and Access → Integrations → Team Keys) with Developer access;
    Apple lets it be downloaded once.
  - `MAC_NOTARY_KEY_ID`, `MAC_NOTARY_ISSUER_ID`: that key's id and the team's
    issuer id, from the same page.
  - `MAC_TEAM_ID`: the 10-character team id, which picks the identity out of
    the `.p12` and is checked against the signature.
- **The CI `mac` job** (`macos-26`) runs `make mac-test`, `make mac-saver-test`
  (the hosted runner gives a web view a screen), then `make mac-release`, and
  uploads the zip on every run but the nightly one. On pushes to master, tags
  and manual runs (never pull requests, which keeps the key away from PR code)
  it first imports the certificate into a throwaway keychain with a random
  password, adds Apple's Developer ID G2 intermediate in case the `.p12` lacks
  it, and exports the identity's SHA-1; an `always()` step deletes the keychain
  and keys. So the self-tests run on the same Developer ID build that ships,
  and a notarization problem shows up on the merge, not on release day. An
  empty secret means the ad-hoc path; a certificate with no matching identity
  fails the job.
- **A failed Mac job doesn't stop a release:** the rest ships with a warning.
  `gh workflow run ci.yml --ref <branch>` tries the whole job, signing
  included, without a tag.
- **Ad-hoc builds:** a downloaded copy carries the quarantine flag and
  Gatekeeper blocks it. Try to open it, then System Settings → Privacy &
  Security → **Open Anyway**, or `xattr -dr com.apple.quarantine` (right-click
  → Open no longer bypasses it). A build from source on your own Mac is never
  quarantined.

#### Testing

- `make mac-test`: the real app against a throwaway store, saver mirror and
  saver folder. Window level and order, drawing, hidden and visible, the mouse
  (injected events), shared settings, `bing.json`, the mirror and the token
  file, the installer, power, the icon's pixels, the Local Network question,
  the still, and the updater up to a swap on a scratch copy. The animation
  checks skip when the screen is locked or covered.
- `make mac-saver-test`: the built bundle in a harness window, outside Apple's
  host: choices, two displays, the clock, no settings file, the watchdog's three
  steps, stopping.
- `make mac-saver-live` runs the installed, chosen saver in the real host and
  reads its log; `make mac-saver-log` shows that log.
- `make mac-build`, `mac-run`, `mac-dev`, `mac-install` (the app, to
  `~/Applications`) and `mac-uninstall` do what they say. The Swift targets
  aren't part of `make ci`, which has to run on Linux.
- **Never verified (each needs a person at the Mac):** Spaces, full-screen apps,
  Stage Manager and "Click wallpaper to reveal desktop"; a second display, for
  the desktop and the saver; pointer forwarding with a real mouse; Open at
  Login (it changes the owner's login items); a long soak of the saver in the
  real host (the "content vanishes" bug didn't show on 26.5.2 in a short run)
  and its CPU; macOS 14 and 15.

#### Ideas (not built)

- Per-display wallpapers, a rotation every N minutes, a hotkey.
- The menu bar icon in the wallpaper's accent (the player already reports it
  for Android), or with a tiny snowflake or leaf to match.
- **Dock-to-saver handoff:** the saver fades in the *same* scene you were
  looking at (the app would write its seed with the settings).
- **Focus-mode scenes:** map a macOS Focus to a wallpaper (needs a permission).
- **Lid-open ceremony:** a one-second flourish on wake.
- ⌥-click the menu item to copy the current frame.

#### Spike results (macOS 26.5.2 Tahoe, Apple silicon, one display, Oct 2026)

**M0.1 desktop window: passes.**
- Level `CGWindowLevelForKey(.desktopWindow) + 1` (-2147483622) lands between
  Apple's wallpaper (`Dock Wallpaper`, -2147483624) and Finder's icon window
  (-2147483603); desktop widgets (-2147483601) are above the icons. Read from
  `CGWindowListCopyWindowInfo`, which needs no permission. Owner by eye: icons
  in front, fireflies animating.
- About 60 fps and 1.5% CPU for the app plus the WebKit process on one display.
  Under an Apple aerial wallpaper, ours covers it and Apple's keeps running.
- Screenshots of the desktop need Screen Recording permission for the terminal;
  use `WKWebView.takeSnapshot` for self-checks.

**M0.2 screen saver: passes, with two workarounds.**
- After the user picks it once in System Settings, `open -a ScreenSaverEngine`
  runs it, which is how we test. An ad-hoc signature is enough.
- The view's window is an `NSServiceViewControllerWindow`; the sandbox home is
  `~/Library/Containers/com.apple.ScreenSaver.Engine.legacyScreenSaver/Data/`.
  Two view instances are created per start.
- **Gotcha 1:** `Bundle.resourceURL` is a *relative* URL there. `loadFileURL`
  raises on it and the host swallows the exception (the saver is just black, no
  log). Build the path from `bundlePath`.
- **Gotcha 2:** the host window reports `occlusionState` not visible, so WebKit
  hides the page and `requestAnimationFrame` runs exactly once. Calling
  `-[WKWebView _setWindowOcclusionDetectionEnabled:NO]` fixes it: about 58 fps.
  It's private, so it's guarded by `responds(to:)`; without it the page stalls
  and the watchdog ends at the clock.

**M0.3 what the sandbox lets the saver read:** the real home's
`Application Support/Wallpapers`, the shared-users folder and
`~/Library/Screen Savers`; not the app's preferences or `localStorage`.
