## 6. Android live wallpaper (`android/`)

### 6.1 Rendering strategy: VirtualDisplay

A `WallpaperService.Engine` hands us a bare `Surface`. A WebView is a View and
does not draw onto a bare surface by itself. The candidates were:

1. **VirtualDisplay → Presentation → WebView.** A private `VirtualDisplay`
   whose output is the engine's surface, and a `Presentation` holding a
   hardware-accelerated WebView on that display. No per-frame copies.
2. Offscreen WebView drawn into the surface with
   `lockHardwareCanvas()` from the page's rAF: a copy per frame.
3. Native ports of a few wallpapers. Last resort.

**Strategy 1 works**, and it's what ships (`LiveWallpaper.kt`). It was
proven on the API 37 emulator (software GPU). What that found, and phones
since:
- **The Presentation's window must be made hardware accelerated
  explicitly** (`FLAG_HARDWARE_ACCELERATED`): a window created from a
  service isn't, and the WebView then runs its JS but draws nothing (all
  black, even in a DevTools screenshot).
- **Don't resize the virtual display's density** to render fewer pixels:
  the WebView keeps its old density, so the page saw a quarter-size
  viewport. The page's own pixel-ratio scaling (§4.8) is used instead, so
  the surface stays at full size.
- **Ignore a 0×0 surface.** A foldable hands the engine one mid-fold, and
  `createVirtualDisplay` throws on it ("width must be positive"); two such
  crashes in a row and Android puts its default wallpaper back
  (2026-11-20, a Galaxy Z Fold on Android 17: every crash of ours since
  11-05 was this). `onSurfaceChanged` returns until the real size follows.
- **The page's process can go without us** (killed for memory, or a crash),
  and unless `onRenderProcessGone` returns true Android ends the whole app.
  `Web.kt` hands it to `onGone`: the engine closes the page and opens a new
  one, after 2 s if it's visible, else when next seen; settings reopens at
  once.
- Not yet measured: frame rate, CPU and battery on a real phone (the
  emulator was software-rendered on an overloaded host, at 2–5 fps, and
  its battery numbers mean nothing). `make android-bench` (§4.8) does it;
  record the table there. Strategy 2 stays the fallback if a device's
  VirtualDisplay misbehaves.

### 6.2 App shape

- Kotlin, single module, AGP 9 (which compiles Kotlin itself), Gradle
  wrapper pinned with its SHA-256. Application ID
  `com.roadwaffle.wallpapers` (permanent after the first release),
  `minSdk 26`, compile and target SDK 37. Its version is
  `web/manifest.json`'s (0.6.0 → versionCode 600), read through
  `providers.fileContents` so the configuration cache sees a bump (read
  directly, local builds kept an old version and the phone refused them as
  a downgrade).
- `web/` becomes the assets at build time (`SyncWeb` in
  `app/build.gradle.kts`: everything but `bing.json` and the two web
  manifests), served by `WebViewAssetLoader` at
  `https://appassets.androidplatform.net/`, so every WebView in the app
  shares one `localStorage`.
- Files (`android/app/src/main/kotlin/com/roadwaffle/wallpapers/`):
  - `LiveWallpaper.kt`: the engine (§6.1). Loads
    `index.html?host=android`. Forwards touches to the WebView; pushes
    `WP.power({ hidden })` on visibility, `WP.power({ preview })` in the
    picker, the battery, saver and thermal state from `Power.kt`, and
    `WP.scroll(x)` from `onOffsetsChanged`. Reports Material You colours
    (`onComputeColors`) from the current wallpaper's catalog accent,
    which the player sends through the bridge. Links (Bing's credit) open
    the browser.
  - `SettingsActivity.kt`: the launcher icon and the wallpaper's Settings,
    `index.html?host=android&panel=open` (§6.3).
  - `Web.kt`: the shared WebView: asset loader, no file access, nothing
    outside our origin, the page's console in logcat under `Wallpapers`,
    WebView debugging in debug builds only.
  - `BingJson.kt`: answers the page's request for `bing.json` by fetching
    Bing's archive natively (no CORS for the app), in the same shape
    `tools/bing.mjs` writes, cached for an hour. The web code has no
    Android case.
  - `Bridge.kt`: `window.WallpapersApp`: `setAccent(color)`,
    `canSetWallpaper()`, `setWallpaper()`, `canLocate()`, `locate()` (Use my
    location, §10.1), `needsLocalNetwork()`, `askLocalNetwork()` (Jellyfin,
    §10.21) and `vibrate(patternJson)` (Flip Clock's buzzes, §10.54;
    `Haptics.kt`, two seconds at most). Setting the wallpaper, location and
    the local network work only on the settings screen: nothing asks for a
    permission from the background.
  - `MediaProxy.kt`: Jellyfin's video and pictures (§10.21). WebView blocks
    http media on our https page even with mixed content allowed (fetches get
    through), so the page asks our origin and the app streams it from the
    server: GETs of Jellyfin's media and image paths only.
  - `Power.kt`: the sticky battery intent, power-save changes and the
    thermal listener (API 29+), as the JSON `WP.power()` takes.
- Permissions: `INTERNET` (the online wallpapers), `ACCESS_COARSE_LOCATION`
  (§10.1), `ACCESS_LOCAL_NETWORK` (§10.21, Android 17) and `VIBRATE`
  (§10.54). Cleartext http is allowed, for a home Jellyfin server.
- Performance and power follow §4.8: hidden pauses; Auto with a Medium
  ceiling at 30 fps; battery, saver and heat lower it; the picker preview
  gets High.
- Icons: `make icons` renders the launcher PNGs from the same SVG.
- `make android-build | android-install | android-logcat |
  android-emulator | android-bench | android-keystore | android-release`.

### 6.3 Settings on Android

The settings screen is the same page with the panel open. It shares
`localStorage` with the wallpaper's WebView, and the wallpaper follows
changes through `storage` events (the player listens for `wp:current`,
`wp:<id>`, `wp:performance`, `wp:clock` and the shared location; the same
code keeps several browser tabs in step). The panel adds **Set as wallpaper** there, which opens the
system picker on our component. No native settings UI.

### 6.4 Android-only extras

- `onOffsetsChanged` → `WP.scroll(x)` → `onScroll(x)`: wallpapers with
  depth layers (starfield, mountains, parallax-clouds and others) pan them
  as you swipe between home screens.
- `onComputeColors()` gives the current wallpaper's accent as the primary
  colour, so Material You follows the wallpaper (Android 8.1 on).

### 6.5 Mobile readiness

Every wallpaper steps by time, takes pointer events and has quality tiers:
§4.8.

### 6.6 Distribution

Sideloaded APKs on GitHub Releases. `make android-keystore` makes the
release key once, outside the repo (`~/.wallpapers-release.jks`); CI
signs with it from four secrets (`WALLPAPERS_KEYSTORE_BASE64`,
`_PASSWORD`, `WALLPAPERS_KEY_ALIAS`, `WALLPAPERS_KEY_PASSWORD`). Pushing a
tag `vX.Y.Z` that matches `web/manifest.json`'s version runs `make ci`,
builds the signed APK and the extension zip, and publishes them on a GitHub
Release with the Mac (§10.55) and Windows (§10.25) zips. Without the keystore
secret it ships the debug APK instead, with a warning: that one sideloads
but can't update over a build signed with another key. Every CI run but the
nightly one also uploads the debug APK as an artifact.

