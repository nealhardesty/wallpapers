### 10.25 Windows: live desktop, tray app and screen saver (`windows/`, owner pick, 2026-11-02)

One native Windows 11 app that runs the same `web/` wallpapers behind the
desktop icons, on every monitor, controlled from a tray icon, and as the
screen saver: the Mac app (§10.55) for Windows, going further where Windows
allows. First released in v0.11.0 (2026-11-05); self-updating since
2026-12-11 (§4.10).

Everything below is built unless it says otherwise. It was developed and
checked mostly over Remote Desktop, on one monitor at 200%; what still needs
a person at the console with two monitors is in §10.25.16. **W0** to **W6**,
here and in code comments, are the stages it was built in: W0 the spikes
(W0.1 to W0.4, results in §10.25.21), W1 the desktop core, W2 monitors and
power, W3 the mouse, W4 install and release, W5 the screen saver, W6 the
two-monitor pass by hand.

#### 10.25.1 Intent

The Mac app proved the idea: the same `web/` wallpapers, unchanged, as the
real desktop background and as the screen saver. The owner wanted the same on
Windows 11, in front of a two-monitor desktop all day. Windows is friendlier
ground, so this goes further:

- The wallpaper sits **behind the desktop icons**, inside Explorer's own
  wallpaper layer (the Mac's is a window just above the picture).
- **Each monitor its own world**, or the same wallpaper on all.
- **It reacts to the real mouse**: fish follow the cursor, a click on bare
  desktop is a tap, Neko chases the pointer.
- **The screen saver is a first-class citizen**: a Windows `.scr` is just a
  program, and the app can select itself in one click (macOS can't).

#### 10.25.2 Goals, non-goals, anti-goals

**Goals (owner)**
1. Live wallpaper behind the icons on Windows 11, every monitor.
2. A tray icon that does everything (there are no global hotkeys, so the
   menu must be complete).
3. Per-monitor wallpapers.
4. Interactive: pointer moves and desktop clicks reach the wallpaper.
   **Required.**
5. Pause per monitor when it's covered (fullscreen *or* a maximized or
   snapped window filling it).
6. On battery: drop to the power-save quality, never stop.
7. Ground lines sit above the taskbar.
8. C# (.NET), WebView2.
9. The same app is the screen saver, sharing settings.
10. Survives Explorer restarts, monitor hot-plug, DPI changes, sleep, lock and
    Remote Desktop without a relaunch.
11. Installs per user with no admin rights, and uninstalls cleanly from
    Settings → Apps.
12. Developed and built from WSL; CI builds and tests it.

**Not built (owner: later)**
- **Span mode**, one wallpaper across all monitors (sketch in §10.25.6). No
  wallpaper learns about monitor edges (no Neko crossing screens).
- **Jellyfin on the Windows desktop.** Pages load from an https origin and a
  home Jellyfin server is usually plain http: mixed content and local-network
  blocks, which Android gets round with its `MediaProxy`. Jellyfin shows its
  own offline or sign-in state like any unreachable server, and neither
  Surprise Me nor the saver's random pool picks it. The later plan is in
  §10.25.19.

**Non-goals (owner):** the lock screen, an accent colour, global hotkeys,
playlists or rotation on the desktop.

**Anti-goals: failure even if it "works"**
- Any wallpaper code forked or special-cased for Windows. `web/` got only
  small, host-neutral additions (§10.25.7); a wallpaper never checks for
  Windows.
- Icons, desktop right-click, icon drag and drop or rubber-band selection
  breaking or lagging because of us.
- A stale frame or black desktop left behind after Quit or a crash.
- Burning GPU or CPU while nobody can see it: covered, locked, display off,
  fullscreen game.
- Stealing focus, appearing in Alt-Tab or the taskbar, or showing a console.
- Changing the user's Windows wallpaper or screen saver without asking.

#### 10.25.3 How the desktop works, and what the design rests on

| Goal | How |
|---|---|
| Behind the icons | Explorer's undocumented `0x052C` message to `Progman` creates the wallpaper layer; our window goes into it. Wallpaper Engine and Lively work this way. 24H2 changed the layout (below) |
| WebView2 in it | WebView2 is on every Windows 11 machine. **Visual hosting**: `CoreWebView2CompositionController` draws into our own DirectComposition visual |
| Pointer moves and clicks | Raw Input with `RIDEV_INPUTSINK` sees the mouse with no hook and no permission; a hit test tells bare desktop from icons and apps |
| Per-monitor pause | Enumerate top-level windows on window events; measure how much of each monitor is covered |
| Screen saver | A `.scr` is an exe run with `/s`, `/p <hwnd>`, `/c`; selecting it is `HKCU\Control Panel\Desktop` + `SystemParametersInfo` |
| Per-user install, no admin | `%LOCALAPPDATA%\Programs\Wallpapers`, `HKCU` Run and Uninstall keys |

**The 24H2 change.** Through 23H2, `0x052C` split the desktop into two
top-level `WorkerW` windows, and wallpaper apps parented into the one *behind*
the icon view. From 24H2 the desktop is "raised": `Progman` has
`WS_EX_NOREDIRECTIONBITMAP`, the icon view (`SHELLDLL_DefView`) is a *layered
child* of `Progman`, and Explorer's own wallpaper layer is a `WorkerW` child
of `Progman` below it. What works there, from other projects' reports and
proven on 25H2 (build 26200) by spike W0.1:

- Send `0x052C` with **wParam `0xD`, lParam `1`** (with `0, 0` the shell
  silently does nothing on new builds), only if the layer doesn't exist yet,
  and give Explorer up to ~2 s to build it.
- Put our window in a **layered child of `Progman` (alpha 255)**, Z-ordered
  **directly below `SHELLDLL_DefView` and above Explorer's `WorkerW`**. Check
  the order periodically and repair it only if Explorer changed it.
- The process needs a manifest declaring Windows 8 or later (layered *child*
  windows need it).
- Read the window tree and pick a layout: **classic** (23H2 and before: two
  top-level `WorkerW`s, parent into the one without the icons), **raised**
  (24H2 on), **not split** (the message was sent and no layer came), or **no
  shell** (Explorer isn't running). Only Explorer's visible `WorkerW`s count:
  many processes own hidden ones.

Reports disagree on details across builds (one finds parenting into
`SHELLDLL_DefView` works where `Progman` didn't; on ours it never showed).
Sources: [lively#2074](https://github.com/lively-community/lively/issues/2074),
[kirie#11](https://github.com/UnhingedSoftware/kirie/pull/11),
[Intonaco#5](https://github.com/77worldd/Intonaco/pull/5),
[beautiful-wallpaper#83](https://github.com/C0uki/beautiful-wallpaper/pull/83).

**Occlusion is not a problem here.** Chromium computes native-window
occlusion from the Z-order and treats a covered page as a background tab, as
the Mac saver's host does to WebKit. On 25H2 it never throttled our host, with
or without flags, under the icons or under a maximized window: the host's
top-level ancestor is Explorer's, not ours, so Chromium's pass ignores it
(W0.2). Two consequences: no browser flags are needed, and nothing pauses us
for free, so visibility is ours to set through the controller's `IsVisible`
(§10.25.9). Visual hosting won over a windowed controller on cost (~10× less
CPU) and on Explorer restarts (§10.25.5).

**Remote Desktop and virtual displays are first-class cases:** the owner
often works over RDP, which shows one virtual screen.

#### 10.25.4 Architecture

One process, one exe. WinForms (for `NotifyIcon`, the settings window and the
WebView2 control) plus hand-written P/Invoke. The only NuGet package is
`Microsoft.Web.WebView2` (and xUnit in the test project).

```
windows/
  Wallpapers/                  net10.0-windows, WinForms, the exe
    Program.cs                 mode dispatch (below)
    App.cs                     startup, shutdown, crash cleanup, what the pipe's commands do
    AppPaths.cs                the flavour (run, dev, test) and where its data and web folder are
    SingleInstance.cs          one app per flavour: a named mutex, and the pipe
    Tray.cs                    NotifyIcon and the whole menu (§10.25.10)
    DesktopLayer.cs            finds or creates Explorer's wallpaper layer, attaches hosts, repairs Z-order (§10.25.5)
    Desktop.cs                 one Surface per monitor; reconciles on display change (§10.25.6)
    DisplayConfig.cs           QueryDisplayConfig: monitor device paths and friendly names (§10.25.6)
    IdentifyWindow.cs          the big numbers of Identify Monitors
    Surface.cs                 a host window + its WebView2; bounds, DPI, visibility, power push
    Dcomp.cs                   the little of DirectComposition that visual hosting needs, as COM interfaces
    WebFactory.cs              the shared CoreWebView2Environment; serves web/ and bing.json; policies (§10.25.14)
    BingJson.cs                answers bing.json natively, like Android and the Mac
    Pointer.cs                 Raw Input → pointer events in the right page (§10.25.8)
    Coverage.cs                win-event hooks + EnumWindows: top-level window rects per monitor
    Power.cs                   lock, display, sleep, battery, Energy Saver, RDP, fullscreen apps (§10.25.9)
    SettingsWindow.cs          the panel in a normal window (§10.25.11)
    PlayWindow.cs              a wallpaper in a normal focused window, for keyboard games (§10.25.8)
    Saver/                     SaverMain (entry), SaverSession (/s), SaverWindow (one monitor), SaverPreview (/p) (§10.25.12)
    SaverSelection.cs          which saver Windows runs: the registry and SystemParametersInfo
    SaverControl.cs            the saver choices behind the tray and the options window
    SaverOptionsWindow.cs      what /c opens
    Install.cs                 per-user install and update, Run key, Uninstall entry, uninstall stage 2, the offer (§10.25.13)
    ShellLink.cs               the Start menu shortcut (IShellLinkW by hand-written COM)
    Updater.cs                 the daily check, download and hand-over (§4.10)
    Native.cs, Shell.cs, Log.cs  P/Invoke; opening links and repainting the picture; the log
    SelfTest.cs                --selftest (§10.25.15)
    app.manifest               PerMonitorV2 DPI, Windows 8–11 compatibility, asInvoker
  Wallpapers.Core/             net10.0, no Windows references: everything decided without Windows, unit-tested on Linux
    Layout.cs, Geometry.cs     monitors → surfaces, insets, numbers; the fake layout's fit
    DisplayKey.cs              the stable `m-xxxxxx` key of a monitor
    DesktopShape.cs            window-tree snapshot → Raised | Classic | NotSplit | NoShell, attach target, z check
    Coverage.cs, Power.cs      covered fraction and hysteresis; the power state → each page's `WP.power` JSON
    Pointer.cs, Gesture.cs     hit test, coordinates, move throttle; presses, double clicks, the click script
    Saver*.cs                  arguments, settings, picker, input rule, watchdog, registry values, lease
    Install*.cs, AppVersion.cs folder, shortcut, Run and Uninstall values per flavour; versions and the offer; arguments
    Updates.cs                 the release feed, signature, schedule and staging (§4.10)
    AppSettings.cs             settings.json with defaults
    PageUrl.cs, WebFiles.cs    our pages' URLs; a URL → a file under web/ (nothing outside it) and its type
    Catalog.cs                 the page's catalog for the tray, its labels, Surprise Me
    WindowPlacement.cs         where the settings window reopens, kept on a monitor that's there
    BingArchive.cs, RollingLog.cs, Repaint.cs
  Wallpapers.Tests/            xUnit over Core; recorded layouts and window trees in Fixtures/
  build.sh  release.sh  sign.sh  run.sh   (§10.25.15)
```

**Host kinds:** `?host=windows` and `?host=windows-saver`. The page code is
the same apart from §10.25.7's small additions.

**Program modes.** With no arguments, the app.

| Arguments | Does |
|---|---|
| `--just-run` | the app, without the install offer |
| `--install` | a quiet install or update (§10.25.13) |
| `--update` | the updater's downloaded copy: replace the installed app without asking, start it (§4.10) |
| `--uninstall [--keep-settings\|--delete-settings]` | uninstall; asks unless told |
| `--uninstall-stage2 <root>` | uninstall's own second stage, from `%TEMP%` |
| `--quit`, `--reload` | tell the running app |
| `--settings`, `--saver-options` | open that window (in the running app when there is one) |
| `--dump-displays` | write `displays.json` and `tree.json` to the data folder |
| `/s`, `/p <hwnd>`, `/c` | the screen saver (§10.25.12) |
| `--selftest [--bad-web-root]` | §10.25.15 |
| `--cover-for-test <rect>` | the self-test's covering window: it has to be another process, because coverage ignores our own |

**Single instance.** A second launch asks the first, over the named pipe, to
open Settings, and exits. The pipe also carries `quit`, `reload`,
`saver-options`, `saver-on` and `saver-off`.

**Flavours.** `run` is the normal app. `dev` (`WP_DEV=1`) and `test`
(`--selftest`) have their own data folders, mutexes and registry keys
(`…-dev`, `…-test`), so neither can touch the real one's settings. The test
folder is wiped by every run.

**Where things live (per user):**

| What | Where |
|---|---|
| App | `%LOCALAPPDATA%\Programs\Wallpapers\` (`Wallpapers.exe`, `Wallpapers.scr`, `web\`) |
| Web storage (all wallpaper settings) | `%LOCALAPPDATA%\Wallpapers\WebView2\` (one shared user data folder) |
| App settings: monitors mode, mouse toggles, Draw Above Icons, the settings window's place, the saver's choices, updates, the declined offer | `…\Wallpapers\settings.json` (unreadable → defaults, the bad file kept as `settings.bad.json`; written to a temporary file and moved, so never half a file) |
| Logs | `…\Wallpapers\log.txt`, and the saver's `saver-log.txt` (each rolls at 1 MB, keeping one old) |
| Downloaded updates | `…\Wallpapers\updates\` |

#### 10.25.5 Behind the icons (`DesktopLayer.cs`)

- **Attach:** detect the layout as in §10.25.3 and create one **host window**
  per surface: `WS_CHILD | WS_VISIBLE | WS_CLIPCHILDREN | WS_CLIPSIBLINGS`,
  `WS_EX_LAYERED | WS_EX_NOACTIVATE`, alpha 255, created directly with
  Explorer's window as its parent, positioned in the parent's client
  coordinates (the virtual screen's origin can be negative: a monitor left of
  or above the primary).
- **Z-order:** raised: directly below `SHELLDLL_DefView`. Classic: inside the
  back `WorkerW`. Checked every 5 s; repaired only when wrong.
- **Explorer restarts:** listen for the registered `TaskbarCreated` message on
  a hidden *top-level* window (an `HWND_MESSAGE` one never gets broadcasts).
  The host is a child of Explorer's `Progman`, so it **dies with Explorer**:
  re-detect, send `0x052C` again (the new `Progman` has no layer), and create
  new hosts. **The page survives without a reload**, because the
  `CoreWebView2CompositionController` is parented to a hidden top-level window
  of *ours* and only the DirectComposition target lives on the host: detach
  the visual from the dead target (`SetRoot(null)`), bind it to the new host's
  target, `Commit`. Measured: 7 ms, frame counter unbroken. (A controller
  parented to the host is disposed with it: recreate and reload, ~3 s.) The
  5 s check also re-attaches when the parent window has died.
- **At login** Explorer may not be ready: retry after 0, 1, 2, 4, 8, 15 and
  30 s, then stay running and attach on the next `TaskbarCreated`.
- **A dead renderer** reloads its page (at most 3 times a minute); a dead
  browser process rebuilds every surface.
- **Quit, logoff and crash:** destroy the hosts, then make Explorer repaint
  its own picture by re-applying the current wallpaper path
  (`SPI_GETDESKWALLPAPER` → `SPI_SETDESKWALLPAPER` with the same path, no
  `SPIF_UPDATEINIFILE`), so no stale frame is left. A solid colour or a
  slideshow gives an empty path: skipped, never set. After a crash's cleanup
  the app exits: with no wallpaper and no tray left, staying would only hold
  the single-instance lock.
- **Not split** (a safety net for a *future* Windows build that breaks the
  layer): a tray balloon explains, and the app keeps running, tray and saver
  included. It draws in front of the icons only if the owner ticks
  *Troubleshooting → Draw Above Icons*. That window is click-through.

#### 10.25.6 Monitors: Same and Different (`Desktop.cs`, `Core/Layout.cs`)

A tray choice, `Monitors ▸`, stored in `settings.json`:

| Mode | Surfaces | Which wallpaper |
|---|---|---|
| **Same on All** (default) | one per monitor | all follow `wp:current` |
| **Different per Monitor** | one per monitor | each its own (`?display=<key>`, §10.25.7) |

- **Display keys** must survive reboots and port changes, so not
  `\\.\DISPLAY1` (Remote Desktop gives a new number every session). The key is
  `m-` + the first six hex digits of SHA-256 of the lowercased monitor device
  path from `QueryDisplayConfig` + `DisplayConfigGetDeviceInfo`, or of `gdi:` +
  the GDI name when there is no path; a duplicate gets `-2`, `-3`. Friendly
  names for the menu come from the same call. Monitor numbers are 1-based:
  primary first, then by left, then top.
- **The same wallpaper on two monitors shares its settings** (`wp:<id>`) in
  Different mode too; only the *choice* is per monitor. It keeps the panel and
  the storage model unchanged.
- **Hot-plug, resolution, DPI, taskbar moves:** `WM_DISPLAYCHANGE`,
  `WM_SETTINGCHANGE` (`SPI_SETWORKAREA`) and `WM_DPICHANGED`, debounced 500 ms,
  then reconcile. Surfaces whose key still exists are kept and moved: a resize
  or a scale change doesn't reload the page; only a changed inset does, and
  only that surface's. New monitors get a surface; gone ones are disposed. A
  monitor that comes back gets its old wallpaper back (its `wp:current@<key>`
  stays in storage).
- **A surface that fails to start** is dropped and tried again at the next 5 s
  tick, then every 30 s while it keeps failing (logged once per streak), and
  at any display change.
- **Over Remote Desktop** there is a monitor device path (`Default_Monitor`)
  but no friendly name, so menus say "Display 1". The key was the same across
  two runs; whether it survives a disconnect and reconnect is not verified
  (§10.25.16). The `displays-rdp-200*.json` fixtures were recorded before
  paths were read and test the GDI-name fallback.
- **DPI:** the process is PerMonitorV2. Each surface uses its monitor's scale
  (WebView2 `RasterizationScale`, set by us: `ShouldDetectMonitorScaleChanges`
  is off), so CSS px match Windows' scaling on each screen.
- **Taskbar → `host.insets`:** per surface, `monitor rect − work area` on each
  side (a taskbar on any edge, and Windows 11's on secondary monitors), in CSS
  px, passed as `?insets=t,r,b,l`. An auto-hide taskbar gives 0.

**Span (not built). The sketch:** `Layout` returns a list of surfaces, each
with its own bounds, scale, insets and key, so span is a list of one.
- One surface over the **bounding box** of all monitors; parts no monitor
  shows are drawn but never seen. A new `host.screens` (`?screens=x,y,w,h;…`,
  CSS px) would let a wallpaper avoid them; none has to.
- **Insets:** bottom = canvas bottom − the highest work-area bottom of any
  monitor, so ground lines sit above every taskbar; the same for other edges.
- **Mixed DPI:** one web view has one scale: the primary monitor's. Others
  show things slightly larger or smaller. Accepted.
- **Pause** only when *every* monitor is covered. **Cost:** one page instead
  of two; the governor (§4.8) handles it as it does a 5K browser window.

#### 10.25.7 What `web/` gained (small, additive, host-neutral)

Each is useful beyond Windows and can be tried in a browser with URL
parameters. Unit tests cover the parameters and the policy;
`tools/smoke/player.mjs` proves `insets` reaches `host.insets` and `display=`
keeps two choices apart.

1. **Host kinds** `windows` and `windows-saver` (`WP.hostKind`), with the
   desktop defaults: Auto, ceiling High, battery-aware.
2. **`?insets=t,r,b,l`** (CSS px, `WP.parseInsets`) sets `host.insets` on any
   host. Without it `host=android` keeps its 48 px default. Try ground lines
   in a browser: `?w=harvest&insets=0,0,48,0`.
3. **`?display=<key>`** (`WP.currentKey`): the player reads and writes the
   choice as `wp:current@<key>`. With nothing saved there it inherits
   `wp:current` (a new monitor starts with what the others show), then
   Seasonal. A pick in a panel opened with `display=` persists to that key.
4. (`?screens=` would come with span, §10.25.6.)
5. **Power policy: a `remote` signal** (a Remote Desktop session) lowers the
   ceiling to Low, since RDP sends every changed pixel over the network; the
   reason reads `remote desktop`. **No extra fps cap** (owner, 2026-11-04):
   RDP turns animation effects off, so Chromium reports
   `prefers-reduced-motion` and the existing 20 fps cap paces to 16 fps on
   RDP's 32 Hz frames; a 15 fps cap would have paced to about 10.7.
6. (Tests: above.)
7. **No corner buttons** on these hosts (`WP.cornerButtons`), as on Android
   (owner, 2026-11-04). Real pointer moves reach the desktop pages, so a mouse
   near a corner would show the gear and full-screen buttons, but a desktop
   click goes into the stage, not the player, so they could never be pressed.
   `,` still opens the panel in *Play in a Window*, and the settings window
   opens with `panel=open`, which gives it the buttons back: clicks arrive
   there, and the gear reopens a closed panel.

#### 10.25.8 The mouse (`Pointer.cs`)

The host windows never take input: clicks belong to Explorer (icons,
right-click menu, rubber band). We *watch* the mouse and replay it into the
page, as the Mac does. There is no hook anywhere, `SetForegroundWindow` is
never called, and no button goes through `SendMouseInput`.

- **Source:** Raw Input (mouse, `RIDEV_INPUTSINK`) on a hidden top-level
  window: delivered though we're never focused, with nothing Windows can time
  out and no lag added to the user's mouse. Position from `GetCursorPos`
  (physical px); buttons from the raw flags. A position counts as a move when
  `GetCursorPos` changed, not by `lLastX/Y` (RDP's mouse is absolute).
  Registered only while a toggle allows it and some surface is visible.
- **Moves** go to the visible surface under the cursor, at most one per 16 ms
  (the latest position is flushed when a burst ends), over app windows too
  (fish still follow), as on the Mac. They are sent with
  `CoreWebView2CompositionController.SendMouseInput`: real, trusted
  `pointermove`s, which Chromium coalesces to its frame rate, with `Leave`
  when the cursor leaves a surface.
- **Clicks** (left button only) are forwarded only from **bare desktop**:
  `WindowFromPoint` is a desktop window (`SysListView32` in
  `SHELLDLL_DefView`, `Progman`, `WorkerW` or our host) and UI Automation's
  `ElementFromPoint` there isn't a `ListItem` (an icon). UI Automation is
  asked **only** when the window already says desktop (over app windows it's
  slower and not needed), on one MTA worker thread (a UI Automation client on
  a UI thread can deadlock on our own windows). Down and up go through one
  queue to it, so they reach the page in order or not at all.
- **The press decides:** a gesture that starts on an icon is never forwarded,
  even if it ends on bare desktop (an icon drag); one that starts bare is
  forwarded through its release, and its drag's moves go to the pressed
  surface even off it. Down, up and click, so `host.gestures` sees taps and
  drags. A drag also draws Explorer's selection rectangle: expected, harmless.
- **Click delivery is by script**, the Mac's way: `ExecuteScriptAsync`
  dispatches `PointerEvent`s and `MouseEvent`s at the CSS point into the
  active `iframe.stage`. `SendMouseInput` presses land too, but **WebView2
  then takes the foreground** (despite `WS_EX_NOACTIVATE`), so keys typed on
  the desktop afterwards would go to us. Handing the foreground straight back
  works but leaves a 100–200 ms gap. No wallpaper reads `isTrusted`.
- **Double click:** a second bare press within `GetDoubleClickTime()`, on the
  same surface, within half of `SM_CXDOUBLECLK`/`SM_CYDOUBLECLK` each way,
  adds `dblclick` to its release. The Fish Tank therefore gets its glass tap
  and two foods.
- **Coordinates:** physical px − the surface's origin, ÷ its rasterization
  scale. One rule for real monitors, mixed DPI and fake layouts.
- **UI Automation is hand-written COM, not WPF:** `CUIAutomation8` with 500 ms
  connection and transaction timeouts, falling back to `CUIAutomation` (no
  timeouts). `UseWPF` would have grown the exe from 52 to 76 MB. A UI
  Automation failure counts the press as **bare** (owner).
- **Stale presses are dropped:** a verdict more than ~1 s late is discarded,
  so a hung Explorer can't replay old clicks. A new down first releases a
  still-pressed surface (a missed up), and a gesture ends when its surface is
  hidden.
- **Chromium's input window.** Visual hosting makes WebView2 create a
  top-level, full-screen `Chrome_WidgetWin_1` (layered, alpha 0) directly above
  `Progman`. With the controller parented to the *host* it **swallows the
  first right-click on the desktop** and covers every hit test (0 of 24
  right). Parented to **our own hidden window** (§10.25.5) it's harmless (24 of
  24), though it sits at the same place in the z-order; why isn't known. Belt
  and braces: add `WS_EX_TRANSPARENT` to it, found among the environment's own
  process ids, after every start and every 5 s. `EnableWindow(false)` doesn't
  help.
- **Elevated apps:** while an admin window has focus, Windows withholds raw
  input from us (UIPI) but `GetCursorPos` still works, so a 33 ms poll counts
  whenever raw input has been silent for 250 ms: fish still follow. Clicks are
  lost until focus moves (clicking the desktop moves it anyway). Accepted.
- **Toggles (tray):** *Wallpaper Follows the Mouse* and *Clicks on the Desktop
  Play* (`followMouse`, `desktopClicks`), both on by default. Touchscreens
  should arrive as mouse raw input (not tried).
- **Keyboard:** never forwarded from the desktop, where typing jumps between
  icons. **Play in a Window** (`PlayWindow.cs`) opens the current wallpaper
  (`?host=windows&w=<id>`) in a normal, focused, resizable window where keys
  and clicks work natively and sound is on (owner). A pick or `n`/`p` inside
  it writes the shared `wp:current`, so in Same mode it changes the desktop,
  as the settings window does. It's ours, so it never counts as covering a
  monitor.

*Not verified:* real mouse input of any kind by a test (the self-test feeds
the forwarder and never synthesizes input), an icon verdict through this COM
path on real icons, the stale drop, and the app's CPU with the mouse busy
(§10.25.16).

#### 10.25.9 Visibility and power (`Power.cs`, `Coverage.cs`)

Everything becomes `WP.power({...})` on each page, as on Mac and Android, plus
`IsVisible = false` on hidden web views: Chromium then stops rendering
outright. The owner's rule: battery and Energy Saver *lower* quality and never
pause; only invisibility pauses. (A critical thermal state also pauses,
§4.8, but Windows sends none.)

**Per-monitor coverage.** Needed for power, not tidiness: a covered visual
surface costs ~10× an exposed one (~55% of a core against ~5% for Harvest
Valley, W0.2).
- **Candidates:** top-level windows that are visible, not minimized, not
  cloaked (`DWMWA_CLOAKED`: other virtual desktops, suspended UWP apps, Task
  View), not ours (our process and our WebView2 children, whose input overlay
  is full-screen), not shell windows (`Progman`, `WorkerW`, `Shell_TrayWnd`,
  `Shell_SecondaryTrayWnd`), and not click-through overlays
  (`WS_EX_TRANSPARENT`, or layered with alpha 0: GeForce and Discord overlays
  are full-screen and must not pause us; a per-pixel-alpha overlay without
  `WS_EX_TRANSPARENT` counts as covering). Rects from
  `DWMWA_EXTENDED_FRAME_BOUNDS`, which excludes the invisible resize border.
- **Covered** at ≥ 97% of the monitor's work area (rectangle subtraction).
  That catches fullscreen, maximized and two snapped halves.
- **When:** `SetWinEventHook` (out of context) for foreground, show and hide,
  minimize, move-size end, cloak and top-level location changes, read 150 ms
  after the first event (later events don't push it back), plus a 2 s safety
  timer. An `EnumWindows` pass is well under a millisecond.
- **Hysteresis:** uncovered shows at once; covered hides after 300 ms, so
  Alt-Tab and window drags don't flicker. Off in a fake layout.

| Signal | Windows source | Effect |
|---|---|---|
| Monitor covered | coverage, above | that surface: `hidden` |
| Fullscreen game, presentation | `SHQueryUserNotificationState` (`QUNS_RUNNING_D3D_FULL_SCREEN`, `QUNS_PRESENTATION_MODE`), polled | all: `hidden` |
| Locked, user switched, disconnected | `WTSRegisterSessionNotification`, and polled | all: `hidden` |
| Display off, sleep | `RegisterPowerSettingNotification(GUID_CONSOLE_DISPLAY_STATE)`, `WM_POWERBROADCAST` | all: `hidden` |
| Screen saver running | our saver tells the app over the pipe; `SPI_GETSCREENSAVERRUNNING`, polled, for any other | desktop: `hidden` |
| Tray Pause | menu | all: `hidden` |
| On battery | `GUID_ACDC_POWER_SOURCE`, `GUID_BATTERY_PERCENTAGE_REMAINING` | `battery {charging, level}` → ceiling Medium, Low under 20% |
| Energy Saver on | `GUID_ENERGY_SAVER_STATUS` (24H2 on; its value, `550E8400-…`, looks like a textbook example but is Microsoft's), else `GUID_POWER_SAVING_STATUS` | `saver` → Low, 15 fps |
| Remote Desktop | `GetSystemMetrics(SM_REMOTESESSION)` + session change | `remote` → Low (§10.25.7 item 5) |
| Animation effects off | Chromium maps it to `prefers-reduced-motion` | the reduced-motion profile |

- `battery` is left out when Windows reports none: a `null` would override the
  page's own `navigator.getBattery()`. A *dimmed* display still draws.
- The polls run every 2 s, so a missed lock or disconnect message can't leave
  the wallpaper hidden.
- A console display-off does not hide a remote session: the setting is the
  physical console's, and an RDP viewer still sees the wallpaper.
- `DisplayOff` is never re-read: a missed display-on without a sleep leaves
  the wallpaper hidden. A known limit. `Asleep` is cleared by a resume message
  or by the second poll tick after the suspend (a tick only fires while the
  machine runs; in modern standby ticks keep coming, which is harmless, since
  `DisplayOff` still hides).
- Every surface's `IsVisible` is set before any script is awaited, so one hung
  page can't hold the others in the wrong state.

**GPU on hybrid laptops:** WebView2 renders on the adapter Chromium picks,
usually the one driving the display. To force the power-saving GPU: Settings →
System → Display → Graphics, add `Wallpapers.exe`.

**Sound:** desktop pages are muted (`IsMuted`) until *Allow Sound* in the
tray is ticked (`allowSound`, off by default): a desktop that talks
unexpectedly is a failure. The saver's are always muted. Play in a Window
and the settings window have sound, whatever the wallpaper's own setting
asks for. `WebFactory.BrowserArgs` lifts Chromium's autoplay rule, since a
desktop press is replayed by script and never counts as a gesture. (Not yet
heard on a real PC.)

#### 10.25.10 The tray (`Tray.cs`)

Our icon (`app.ico`, from `web/icons/icon.svg` by `make icons`); its tooltip
says what's showing, or that an update waits. Left or right click opens the same menu (left click calls
`NotifyIcon`'s private `ShowContextMenu` by reflection, which also makes the
menu close on a click elsewhere). Everything is here, since there are no
hotkeys:

```
Install Update X and Restart             (or Download Wallpapers X…; only while an update waits, §4.10)
───
❄  Snow                                  (what's showing; one row per monitor in Different mode)
Wallpaper                             ▸  the catalog, current ticked
Surprise Me · Next · Previous
  — in Different mode those four become one submenu per monitor:
Monitor 1 · <name> (main)             ▸  Wallpaper ▸ · Surprise Me · Next · Previous · Settings… · Play in a Window…
───
Pause / Resume
Wallpaper Follows the Mouse           ✓
Clicks on the Desktop Play            ✓
Allow Sound                              (off by default)
Play in a Window…
───
Monitors                              ▸  ● Same on All · ○ Different per Monitor ── Identify Monitors
Performance                           ▸  ● Auto · Low · Medium · High ── ✓ Save Power on Battery ── now: Medium, fewer · 30 fps · on battery
Settings…
Screen Saver                          ▸  (§10.25.12)
───
Start with Windows                    ✓  (installed; otherwise Install…)
Updates                               ▸  status ── Check Now · ✓ Check Automatically · Release Notes…   (normal flavour only)
Troubleshooting                       ▸  Open Log Folder · Reload Wallpapers · Draw Above Icons · Developer Tools (WP_DEBUG)
About Wallpapers X
Quit
```

- The catalog and the current choice come from a page, as on the Mac
  (`ExecuteScriptAsync` on monitor 1's).
- Rows show the wallpaper's `thumb.webp` (the page draws it to a canvas and
  hands over PNGs, so the app decodes no WebP), falling back to the emoji.
- Next and Previous in Same mode step on the first surface and tell the
  others: stepping each would race through storage events.
- Surprise Me never picks the current wallpaper, Seasonal, Blank or Jellyfin.
- Performance writes `wp:performance` through the page, so the panel, the tray
  and every surface agree.
- Identify Monitors shows each monitor's number and name for 3 s, sized from
  that monitor's own height, click-through and never focused.

#### 10.25.11 Settings window (`SettingsWindow.cs`)

The panel, as Android and the Mac do it: a normal window with
`index.html?host=windows&panel=open` (`&display=<key>` in Different mode; the
title says which monitor, and another monitor's *Settings…* re-points the same
window). It shares the user data folder, so changes reach the desktop through
`storage` events. It remembers its size and position. Closing (×, Esc or the
panel's own ×) hides it and sends the page to `about:blank`, so it costs
nothing hidden; it's in the taskbar only while open. The first-run hint
(`wp:hinted`) is pre-set on desktop surfaces, as on the Mac: "press , for
settings" is wrong on a desktop that ignores keys.

#### 10.25.12 Screen saver (`Saver/`)

The same exe, installed a second time as `Wallpapers.scr` beside
`Wallpapers.exe`. `SaverArgs` reads `/s`, `/p 123`, `/p:123`, `/c`, `/c:456`,
any case and with `-` too; a `.scr` run with no argument is `/c`.

**Choices** (tray `Screen Saver ▸`, installed copy only, and the same in the
options window):
```
✓ Use Wallpapers as the Screen Saver…      (asks first; unticking puts the old saver back)
Start After                             ▸  1 · 3 · 5 · 10 · 15 · 30 min
Show                                    ▸  ● Same as the Desktop · ○ A Different One Each Time · ○ One Wallpaper ▸
Change Every                            ▸  1 · 5 · 15 · 30 min            (for "Different"; 5 by default)
Show a Clock                               (the web clock overlay, §4.9: ?clock=drift; off by default)
───
Preview Now
Open Windows Screen Saver Settings…
```

**The saver shares the app's WebView2 user data folder; there is no mirror**
(unlike the Mac's `saver.json`). The two processes share one browser process
and `localStorage`, in either start order: storage events arrive in ~1 ms, a
saver started alone reads the last values, and a crash of the app leaves the
saver running (W0.3). **The environment options must be identical**: a
mismatch in browser arguments fails `CreateAsync` with `0x8007139F`, so both
come from `WebFactory.BrowserArgs`.

- **`/s`.** One topmost borderless window per monitor, holding a `Surface`
  (visual hosting, as the desktop does), so the form gets every key, click and
  move itself, with Chromium's input window made click-through (§10.25.8). It
  ends on a key, a click, the wheel, a mouse move of more than 8 px from where
  it started, losing activation, or `WM_CLOSE`. The cursor is hidden;
  `SC_SCREENSAVE` is swallowed; a second `/s` exits at once (a mutex). Ceiling
  High. Windows' *On resume, display logon screen* is Windows' own doing when
  our process exits. Its pages hide only on lock, display off, sleep and
  disconnect: the app's full rule would count this very saver.
- **A Different One Each Time** loads each window on `?w=blank` and, once the
  page answers, calls `WP.player.show(pick)`: black first, then a crossfade.
  Picks (`SaverPicker`) skip Blank, Jellyfin and Bing (nothing to show without
  a network), monitors avoid each other's wallpaper, and a rotation always
  changes something. `show` without `persist` never saves, so the desktop's
  choice is untouched.
- **The desktop hides while the saver runs, on a lease.** The saver sends
  `saver-on` over the pipe at once and every 4 s; the app counts it as running
  for 10 s after the last ping, on the monotonic clock (so a wall clock set
  back can't stretch it), or while Windows says one is. A saver that dies
  leaves the desktop hidden for at most 10 s.
- **Watchdog.** Every 4 s the page's rAF counter is read, with a 2 s timeout
  (the top-level page's, not the stage's: a still wallpaper idles its stage).
  Two stalls in a row take the next step: reload, recreate the surface, then a
  clock on black, with a fresh surface tried under it about every minute. A
  dead renderer takes the next step at once. It waits while the windows are
  hidden.
- **The fallback clock** is native: the time in the user's format, white on
  black, moving to a random spot each minute. It also shows with no WebView2
  runtime, a bad web root, or an environment that can't be created. Each
  window starts on its own, so one failing doesn't stop the others.
- **`/p <hwnd>`** makes a child window in the little monitor of Windows'
  dialog and draws a live surface at 0.5 scale, or the app icon on black if
  that can't start. It exits when the parent goes.
- **`/c`** asks the running app over the pipe to open the options window
  (after `AllowSetForegroundWindow`), or starts `Wallpapers.exe
  --saver-options`. The window is a small native dialog, each choice applied
  at once; an open one doesn't follow changes made elsewhere until one of its
  controls is used.
- **Selection** (`SaverSelection.cs`) writes `HKCU\Control Panel\Desktop`:
  `SCRNSAVE.EXE` (Windows accepts a path outside `System32`; the short 8.3 one
  when there is one, for legacy readers), `ScreenSaveActive=1`, and the
  timeout through `SystemParametersInfo` (5 minutes if Windows had none). The
  saver it replaced is kept in `settings.json` and put back on untick and on
  uninstall. A group policy (`Software\Policies\Microsoft\Windows\Control
  Panel\Desktop`, HKCU or HKLM) disables the row, and its tooltip says why.
  Only the normal flavour touches the real key; `test` and `dev` write
  `Software\Wallpapers-<flavour>\…`.
- **Logs:** `saver-log.txt`, apart from the app's log, because two processes
  must not roll one file. `saver-state.json` (test flavour, or `WP_DEBUG`)
  says what a running saver is doing.

#### 10.25.13 Install, start, uninstall (`Install.cs`)

No admin rights anywhere; no services, scheduled tasks or drivers. Everything
is under `HKCU` and the user's profile.

- **The download** is a zip with one folder, `Wallpapers\`: `Wallpapers.exe`
  (self-contained, single-file, .NET included, ~52 MB), `web\`, the licence
  and `THIRD_PARTY.md`. An exe with no `web\` beside it (opened inside the zip
  from Explorer, which copies only the exe to `%TEMP%`) says *Unzip the whole
  download first* and exits.
- **The offer.** Not installed and not declined before → *Install* / *Just
  Run*; installed and this exe newer → *Update* / *Just Run*; the same or
  older → no dialog. Versions compare `major.minor.patch`, then the `+` build
  stamp. *Just Run* is remembered (`offerInstall`), though an update is still
  offered after it; closing the dialog asks again next time. The offer comes
  **before** the single-instance check, so a newer download can offer Update
  while the installed app runs.
- **Install and update (`Apply`)** check the source, ask a running app to quit
  over the pipe and wait up to 15 s for it, then **stage and swap**: copy to
  `Wallpapers.exe.new`, `Wallpapers.scr.new` and `web.new`, move the old ones
  aside, move the new ones in. Any failure rolls all three back and starts the
  old copy again if it had quit. A running saver locks the `.scr`, which is
  checked before anything is staged ("Wallpapers.scr is in use…"). Then the
  Uninstall entry and the shortcut, and for a fresh install the Run value (an
  update leaves *Start with Windows* alone). If the update leaves Windows'
  `SCRNSAVE.EXE` naming a file that's gone (an 8.3 name), it's written again.
  Settings are never touched. It never throws; it returns the reason.
- **`Wallpapers.scr` is a full copy of the exe**, so the installed app is
  about twice the exe's ~52 MB: a hard link or a stub would be smaller, but the
  `.scr` must run on its own and survive the exe being replaced.
- **What it writes:** the shortcut
  `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Wallpapers.lnk`, the Run
  value `Wallpapers`, and
  `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Wallpapers`. The
  `test` flavour adds `-test` to all of them; `dev` never installs.
- **Start with Windows** is the Run value, read each time the tray opens. Not
  installed, the row is **Install…**: it installs, starts the installed exe
  and quits this one. Over an installed copy it asks *Replace … with …?*
- **Uninstall** (Settings → Apps, or About) has two stages, since an exe can't
  delete itself. Stage 1 copies the exe to `%TEMP%` and starts it with
  `--uninstall-stage2 "<root>"`. **Stage 2 acts only on the run or test
  install folder**, so a command line can't point it anywhere else. It asks
  *Keep My Settings* / *Delete My Settings Too* / *Cancel* (unless told),
  quits the app, restores Windows' screen saver if ours was selected, removes
  the Run value, the key, the shortcut and the folder (and
  `%LOCALAPPDATA%\Wallpapers` when told; folders retry for ~3 s because
  WebView2 helpers linger), logs to `%TEMP%\Wallpapers-uninstall.log`, and
  deletes its own copy through a hidden `cmd`. A step that fails doesn't stop
  the others and is named in the result.
- **About:** version, WebView2 runtime, folders, whether it's installed;
  *Uninstall…* and *Project Page* (`homepage_url` from `web/manifest.json`,
  stamped in by `build.sh`, never written in C#). The exe is compressed inside
  the single file, so `strings` on it doesn't find the homepage; look at the
  Uninstall entry's `URLInfoAbout`.
- **Updates** come from GitHub about once a day and install from the tray
  (§4.10); running a newer download by hand still offers Update.
- **SmartScreen:** an unsigned exe from the internet shows "Windows protected
  your PC" → *More info* → *Run anyway* (README). Local builds have no Mark of
  the Web and no warning.
- **Smart App Control** (the owner's machine enforces it) judges every
  unsigned binary by its hash, from cloud reputation, with no *Run anyway*,
  local builds included. It blocked 2 of about 25 spike builds outright (Code
  Integrity events 3033 and 3077); a blocked hash stays blocked, and any
  changed byte gives a new one, which is why `build.sh` stamps every build. So
  an unsigned release may not run on such a machine. Through WSL interop a
  refusal shows only as `Invalid argument` (PowerShell shows "An Application
  Control policy has blocked this file"); `run.sh` treats both as a refusal
  and builds again, up to 3 times.
- **Signing** (`sign.sh`) is optional: Azure Trusted Signing through jsign 7.6
  (pinned sha256; a token by Entra client credentials). All six
  `WALLPAPERS_SIGN_*` variables sign; none builds unsigned; a partial set
  fails, naming the missing ones, so a release never goes out unsigned by
  accident. `win-release` then runs `osslsigncode verify` against Microsoft's
  root (downloaded, sha256-pinned). The token is jsign's `--storepass`, so it
  shows in the process list while signing: fine on a CI runner, noted for a
  shared machine. **The signed path has never run**: there are no secrets yet;
  only the unsigned path, the partial-set failure and `sign.sh --fetch` have
  been tried.

#### 10.25.14 Web view details (`WebFactory.cs`)

- One `CoreWebView2Environment` for the app, with one browser argument, for
  sound (`BrowserArgs`; §10.25.3, §10.25.9, §10.25.12). DevTools and the page's context menu only with
  `WP_DEBUG=1`.
- **Serving `web/`:** pages load from `https://wallpapers.example/`: one
  origin for every web view (shared storage), a secure context (battery API,
  geolocation), the CSP holds, no local server, no open port. `.example` is
  reserved and never resolves. The app answers every request to it in
  `WebResourceRequested`, from the web folder (`Core/WebFiles.cs`: nothing
  outside it; `Cache-Control: no-cache`, so *Reload Wallpapers* shows an edit).
  *Not* `SetVirtualHostNameToFolderMapping`: `WebResourceRequested` never fires
  for a mapped host
  ([Microsoft's docs](https://learn.microsoft.com/microsoft-edge/webview2/how-to/webresourcerequested)),
  so `bing.json` couldn't be answered. `WP_WEB_ROOT` overrides the folder.
- **`bing.json`:** `BingJson.cs` fetches Bing's archive natively (no CORS for
  the app) in `tools/bing.mjs`'s shape, cached an hour, with
  `X-Wallpapers-Bing: native` (503 when Bing can't be reached).
- **Navigation:** only our origin and `about:` load; any `http(s)` link
  (Bing's credit) opens the default browser, new windows likewise.
- Page errors go to the log (`WP_DEBUG=1`: everything the page logs). The
  default background is black, so a slow first load isn't white.

#### 10.25.15 Build, develop, test, ship

**Toolchain.** The .NET 10 SDK cross-compiles Windows desktop apps on Linux
(`EnableWindowsTargeting=true`), so the whole build runs in WSL and on Ubuntu
CI. Running it needs Windows; `run.sh` starts it from WSL or Git Bash.
Windows' own tools are called by full path: they weren't on WSL's `PATH`.

| Target | Does |
|---|---|
| `win-build` | publish the self-contained exe to `dist/win/`, copy `web/` beside it, stamp the version, homepage and update key |
| `win-unit` | the xUnit tests over Core (no Windows needed). `make ci` runs them when `dotnet` is there, else says it skipped |
| `win-run` | build and run it, with your normal settings and no install offer |
| `win-dev` | the same with its own settings, DevTools, and `WP_WEB_ROOT` on this checkout's `web/` through `\\wsl.localhost\…` |
| `win-reload` | reload the running app's pages after an edit (the `win-dev` one; `FLAVOR=run`) |
| `win-log` | the log (`FLAVOR=dev`, `test` or `saver`; `FOLLOW=1`) |
| `win-test` | `--selftest` against a throwaway data folder |
| `win-saver` | run the saver full screen with your settings, then show its log. It takes over the screen; the running app stays and stands aside |
| `win-install`, `win-uninstall` | install or uninstall the built app for this Windows user (`DELETE_SETTINGS=1` removes settings too) |
| `win-release` | build, sign if it can, check, and zip: `dist/wallpapers-windows-<version>.zip` and `.sha256` |
| `win-test-zip` | the self-test against the app inside that zip: what ships is what's tested |
| `win-sign`, `win-sign-tools` | sign the built exe (§10.25.13); install `osslsigncode` |

`run.sh` copies the build to `%LOCALAPPDATA%\Wallpapers-build\<mode>` first,
and starts apps through `Start-Process`: one started straight from WSL
inherits its pipes, and the script would wait until the app quit.
`WIN_ARGS=` passes extra arguments (`WIN_ARGS=--dump-displays`).

**Unit tests** cover everything in Core: surfaces and insets for side-by-side,
stacked, offset, mixed-size, mixed-DPI and negative-origin layouts and a
taskbar on each edge; window trees; coverage; keys; pointer and gestures;
saver arguments, picks, watchdog and lease; install, versions and updates.
Layouts are captured with `--dump-displays` and committed as fixtures **with
made-up paths and names**: real device paths carry hardware ids, and this repo
is public.

**`--selftest`** runs the real app, prints one line per check and exits
non-zero on a failure (240 s limit). The checks:

- *Desktop:* `layer` (found, hosts attached, z-order), `animates`, `insets`,
  `overlay` (Chromium's input window is click-through), `storage`, `pause`,
  `shell restart (simulated)` (never the real Explorer), `renderer crash`,
  `power after reload`, `bing.json`, `cleanup` (no host windows left), and with
  `--bad-web-root`, `web root`.
- *Pointer:* `pointer move`, `tap`, `double click`, `icon`, `hidden`,
  `toggles`, `classify`, `(fake monitor 2)`. They never synthesize input
  (owner's rule): they feed the forwarder and classify real points without
  clicking. `pointer classify` skips when every icon, or every bare point, is
  covered.
- *Monitors and power:* `coverage` (another process's borderless,
  non-activating window hides only its monitor and takes no focus; skipped
  when something already covers every surface), `power`, `display=`, `resize in
  place` (and with a monitor removed), `performance` in every mode and the
  battery toggle. They compare against the stricter of the picked mode and the
  page's ceiling, which battery, Energy Saver or RDP can lower.
- *Saver:* `saver run`, `overlay`, `rotation`, `input` (move, key, click),
  `hides the desktop`, `watchdog`, `start fault`, `preview`, `options (/c)`,
  `menu`. The saver runs only in small harness windows that never activate,
  and input is posted to that process alone.
- *Install:* `install`, `saver selection`, `update` (also with a busy exe, a
  busy `.scr` and a rollback), `uninstall`, `uninstall restores the saver`, and
  `updates menu`. They use the **test layout only**, refuse any other, select
  the saver only in a scratch key, and clean up in a `finally`.

**Two monitors without two monitors.** `WP_FAKE_DISPLAYS=<file.json>` lays the
surfaces out as if that layout were real, each in an ordinary window, so
Different mode, the per-monitor menus, hot-plug (edit the file) and pointer
mapping work on one screen. `run.sh` translates the path; keep the file under
`/mnt/c` so Windows sees edits. The self-test has its own fake pair, two
1920×720 monitors. **WebView2 renders no smaller than about 0.5
`RasterizationScale`**, so a layout fitted below that maps pointers wrongly;
and at a fit factor of exactly 1 a scale bug hides (at 1280×720 over RDP it
did). So the pair is resized to fit at about 0.75 when 1920×720 would fall
outside [0.5, 1), and `pointer (fake monitor 2)` skips rather than pass
vacuously. An RDP client's *Use all my monitors* is a cheap real check.

**CI.** The `ci` job (Ubuntu) runs `make ci` and `make win-release` on every
push and uploads `wallpapers-windows`; on tags it also gets the signing
secrets. The `win` job (`windows-2025`) downloads that zip and runs
`make win-test-zip`, then uploads the report and log. A release attaches the
zip only when `win` passed; otherwise it warns and ships without it, as for a
failed Mac build. Runner facts (image of 2026-10-30): it has an Explorer
desktop (*Raised*), GNU make and WebView2 preinstalled, and a fixed 1024×768
screen that `Set-DisplayResolution` won't enlarge; `pointer classify` skips
there.

#### 10.25.16 By-hand checks that remain (owner)

What no script can do: real mice, monitors, power events, Windows' own
dialogs. None of these is recorded as done. Watch `make win-log FOLLOW=1`; the
pointer's debug lines need `make win-dev` and `FLAVOR=dev`. Already checked by
the owner over RDP: icons, right-click, icon drag and double-click, rubber
band and Win+D with a live wallpaper; an Explorer restart; every W1 tray item;
Quit; an RDP resize and reconnect.

**Monitors (console, two monitors)**
1. *Keys.* `WIN_ARGS=--dump-displays make win-run`, then `displays.json`: a
   path, a name and a distinct key each, the same after a reboot. After an RDP
   disconnect and reconnect, is the RDP key the same? If not, Different mode
   loses its choices over RDP.
2. *Different mode.* A pick, *Settings…* and *Play in a Window…* act on their
   own monitor; choices survive a restart. *Identify Monitors* is right on
   each, at the same relative size at different scales, taking no focus.
3. *Unplug and replug monitor 2.* Monitor 1 doesn't reload; monitor 2 comes
   back with its key and wallpaper.
4. *Change one monitor's scale, a resolution, the taskbar's edge.* Only the
   taskbar change navigates, and only that surface. The same for a live RDP
   resize (no reload).
5. *Explorer restart* from Task Manager with both hosts: no reload.
6. *Coverage.* A maximized window hides only its monitor within ~0.5 s and
   restoring shows it at once. Two snapped halves cover; a window straddling
   both monitors, a GeForce or Discord overlay, another virtual desktop and our
   own windows don't. A maximized window with an auto-hide taskbar does.

**Power and session**

7. *Lock and unlock; display off and on; sleep and wake; RDP disconnect and
   reconnect.* `IsVisible=false`, then animating within a second. Locking also
   confirms the poll's `WTSINFOEX` flag reads right. A console display timeout
   must not hide an RDP session.
8. *Unplug the laptop; Energy Saver.* Quality drops, nothing pauses; `?hud=1`
   gives the reason.
9. *A fullscreen game, presentation mode, another screen saver:* hidden within
   2 s.
10. *Performance* on the console: each mode changes the scene and the `now:`
    line; the panel agrees.

**The mouse**

11. *Neko* runs to the cursor over app windows too, only on its own monitor. A
    click on bare desktop tosses yarn.
12. *Fish Tank.* Food drops under the cursor at each monitor's scale; a double
    click also taps the glass; right-click opens Explorer's menu the first
    time; middle-click does nothing.
13. *Icons, apps, the taskbar:* click, double-click and drag an icon,
    rubber-band across icons, click in a window: nothing is forwarded but the
    rubber band's one gesture. With *Draw Above Icons* ticked too.
14. *Task Manager focused:* fish still follow; no click is invented.
15. *Focus.* An arrow key after a bare click moves the desktop's selection.
16. *Toggles, Pause, lock:* each stops what it says; with both toggles off the
    app's CPU is ~0 while the mouse is busy.
17. *Play in a Window* with Pixel Quest: keys, `,`, `f` and back (also from
    maximized), sound; closing it leaves the desktop unchanged.
18. *Touch,* if there's a touchscreen: a tap on bare desktop feeds.
19. *Numbers to record:* the app's CPU with the mouse busy, and UI Automation
    timings against real icons (`make win-test` at the console, with part of
    the desktop showing, prints them in `pointer classify`).

**Install (from a downloaded release)**

20. Unzip and run: SmartScreen or Smart App Control says what the README says;
    *Install*; the Start menu and Settings → Apps have it. Note whether SAC
    accepts the exe, and the `.scr` (a separate file).
21. *Sign out and in:* the wallpaper is back within ~10 s of the desktop;
    unticked, it doesn't start. Start menu while running: Settings opens.
22. *An update* by running a newer download, and one through the tray (§4.10):
    settings, wallpaper and *Start with Windows* unchanged. An older exe: no
    dialog.
23. *Just Run*, then again (no dialog), then the tray's *Install…*.
24. *Uninstall* from Settings → Apps with the app running, keeping and then
    deleting settings; nothing of ours left in `%TEMP%`. *About*'s buttons.

**The screen saver**

25. *Select it from the tray:* Windows' dialog shows Wallpapers and the same
    wait; its *Settings…* opens our options, with the app running and not; the
    little monitor shows a live page and stops with the dialog.
26. *Wait it out:* it starts on every monitor, and the desktop behind it
    stops. A key, a click, the wheel and a real move end it on each monitor; a
    nudge doesn't; no click lands on the desktop afterwards.
27. *Each Show choice, Change Every, the clock,* and *On resume, display logon
    screen*.
28. *The fallback clock:* in a copy with `web\` renamed, `Wallpapers.exe /s`.
29. *Update while selected* (still selected, still starts) and while running
    (refused). *Untick* and *uninstall* bring the old saver back.
30. *Group policy,* only if you can set one: the row is disabled and says so.

#### 10.25.17 Risks

| Risk | Mitigation |
|---|---|
| A future Windows build changes the desktop layers again | Layout detection with clear logging; *Draw Above Icons*; the saver and tray keep working regardless |
| Two monitors × a heavy wallpaper on a laptop | Per-monitor pause, battery ceiling, governor |
| Smart App Control blocks unsigned builds, SmartScreen scares a first-time user | Sign releases (§10.25.13, §10.25.20); until then the README says so. The owner could turn SAC off, irreversibly without a reset |
| RDP shows one virtual screen, unlike the console | Fake layouts and fixtures (§10.25.15), and the checks in §10.25.16 |

#### 10.25.19 Ideas for later (not in scope)

- **Match Windows to the wallpaper:** Mica and the Alt-Tab and Task View
  backdrops sample the *real* wallpaper picture, not our window. A confirmable
  *Use a Still as the Windows Wallpaper* (as the Mac's lock-screen item does)
  would make them match, and cover the lock screen.
- **A bench target** driving the desktop web views over the DevTools port,
  like `android-bench`, for real two-monitor numbers.
- **Desktop toys:** a double-click on bare desktop as a second gesture
  (fireworks launch a big one); the cursor as a light source in Night Train.
- **winget** manifest once releases are signed.
- **Jellyfin:** a `WebResourceRequested` proxy on our origin for the user's
  server (API and streamed media, ranges included), like Android's
  `MediaProxy`, so no Chromium security flags are needed.

#### 10.25.20 Decisions

**Owner, 2026-11-02**
1. C# / .NET with WebView2.
2. Required: behind the icons, a tray with everything, per-monitor,
   interactive, per-monitor pause, battery → power save (never stop), ground
   above the taskbar.
3. No accent colour, global hotkeys, playlists or lock screen.
4. The screen saver, installer and recovery paths are all in; the saver came
   last.
5. If the wallpaper couldn't live behind the icons, the project would have
   stopped: no tray-only or saver-only consolation, and drawing in front of
   the icons is never a default.
6. Two-monitor testing later, but the implementation plans for it.
7. Jellyfin on Windows later.
8. Span mode later, and no wallpaper learns about monitor edges.

**Owner, 2026-11-04**
- Remote Desktop: ceiling Low, no extra fps cap. No corner buttons. Play in a
  Window has sound. A UI Automation failure counts as bare desktop.
- **Ship unsigned first;** set up Azure Trusted Signing (an Azure account, an
  identity validation, about USD 10 a month) before telling anyone else about
  the app.
- The exe stays self-contained, rather than requiring the .NET runtime.
- A failed Windows self-test drops the Windows zip from that release with a
  warning. If the runner proves flaky, making it advice is one `if` in
  `ci.yml`.
- No online update check: superseded 2026-12-11, when the owner asked for one
  that downloads in the background and installs from the tray (§4.10). Still
  no telemetry.

**Design calls made without the owner (check these)**
- The same wallpaper on two monitors shares its settings.
- Covered = 97% of a monitor's work area; pause after 300 ms.
- Moves are forwarded even over app windows; clicks only from bare desktop,
  left button only; keys never.
- Desktop pages are muted until *Allow Sound*.
- `Wallpapers.scr` is a full copy of the exe. `SCRNSAVE.EXE` holds the 8.3
  path: if the install folder were deleted and recreated while selected, it
  could point at a sibling (theoretical: updates keep the folder and uninstall
  restores first).
- The saver's Different mode starts on black and crossfades to the pick.
- The desktop's saver flag is a 10 s lease rather than an on/off switch.
- `make ci` runs the unit tests only when `dotnet` is installed.

#### 10.25.21 Spike results

Windows 11 25H2 build 26200, over Remote Desktop, one monitor 2940×1686 at
200%, 2026-11-03. The spikes were throwaway code, replaced by
`windows/Wallpapers`; they're in git history. The console and two monitors
were never spiked.

**W0.1 behind the icons: passes.**
- **Tree before:** `Progman` (`WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP`)
  → `SHELLDLL_DefView` (`WS_EX_LAYERED`) → `SysListView32`; no wallpaper
  `WorkerW` yet. The desktop also has a dozen tiny hidden top-level
  `WorkerW`s, some owned by other processes.
- **`0x052C` (0xD, 1)** built the layer in **~105 ms**: a visible `WorkerW`
  child of `Progman`, just below `SHELLDLL_DefView`. Later runs found it there.
- **Candidate (a), the winner:** `CreateWindowEx` directly with `Progman` (in
  Explorer's process) as the parent, no `SetParent` dance, then
  `SetWindowPos(host, DefView)`. Icons, labels and the selection highlight
  draw over it; `WindowFromPoint` on bare desktop is still `SysListView32`;
  right-click opens Explorer's menu (a XAML
  `Microsoft.UI.Content.PopupWindowSiteBridge`, not `#32768`). Owner by eye:
  icon drag, rubber band, double-click and Win+D normal, no lag.
- **Candidate (b)**, a child of that `WorkerW`: invisible unless layered;
  layered, it passes the same checks. A fallback, not needed.
- **Candidate (c)**, a child of `SHELLDLL_DefView` below `SysListView32`: never
  visible (the list view paints opaquely). Ruled out.
- **Explorer restart** (killed; back in ~0.8 s): our host died with it.
  `TaskbarCreated` arrived ~2.4 s after the kill; the new `Progman` had no
  layer, so `0x052C` was sent again.
- **Ctrl+C through WSL interop terminates the Windows process outright** (no
  `CancelKeyPress`), like `taskkill /f`: Windows destroys the dead process's
  host and Explorer's own `WorkerW` shows through, so nothing stale is left
  even without our cleanup.
- **Gotchas:** WinForms' `NativeWindow.CreateHandle` superclasses a custom
  class name, so create with `CreateWindowEx` and `AssignHandle`. After an
  Explorer restart the first desktop menu can take ~5 s (cold XAML). Synthetic
  right-clicks over RDP sometimes landed on the taskbar instead, with no host
  attached as well.

**W0.2 WebView2 animating behind the icons: passes.** (WebView2 runtime
156.0.4314.58; ANGLE on the Intel Iris Xe, Direct3D 11, even over RDP; mains
power)
- **The reference rate:** over RDP a normal window's own rAF runs at **32 Hz**,
  with animation effects off, so the page sees `prefers-reduced-motion`. To
  test at full rate, runs emulated reduced motion off (DevTools
  `Emulation.setEmulatedMedia`). Pass = median ≥ 0.9 of it, no 10 s window
  below 0.5, `visibilityState` visible throughout.

  | Run (2940×1686, High, full motion) | Length | fps median / min | WebView2 CPU (of one core) |
  |---|---|---|---|
  | (a) windowed + occlusion flags, Harvest | 10 min | 32.0 / 31.1 | 65% |
  | windowed, no flags (60 s covered by a maximized window) | 3 min | 32.0 / 31.7 | 64–76% |
  | windowed, unlayered host | 2.5 min | 32.0 / 31.8 | 56% |
  | **(b) visual + flags, Harvest** | **10 min** | **32.0 / 31.7** | **5.6%** |
  | visual, unlayered host | 2.5 min each | 32.0 / 31.8 | 3.6–4.0% |
  | visual, no flags, exposed → covered | 4 min | 32.0 / 31.7 | 3.9% → 54.8% |
  | visual + flags, exposed → covered | 4 min | 32.0 / 31.7 | 5.7% → 55.9% |
  | visual, Fish Tank, exposed / covered | 5 min | 32.0 / 30.6 | ~98% / ~121% |
  | visual, Fish Tank, **defaults** (Auto, system motion) | 3 min | 15.9 / 15.8 | 28% |

  Our app itself: 0.3–0.7% of a core. WebView2 private memory ~0.9 GB across
  its 6 processes (Harvest). The Fish Tank costs ~15× Harvest at a forced High.
- **`IsVisible = false` works:** frames stop at once, resume within a second.
- **The input catch:** Chromium's alpha-0 input window swallowed the first
  desktop right-click in 4 of 4 tries; windowed and no-web-view runs never
  did. With `WS_EX_TRANSPARENT` added the menu opens first time (§10.25.8).
- **Explorer restart with a live page:** controller parented to the host →
  disposed with it, animating again ~3 s after the kill; parented to our own
  hidden window → no reload, re-bound in 7 ms.
- GUI windows started from WSL can come up minimized: force the window state
  after `Shown`.

**W0.3 two processes, one user data folder: works; no mirror.** (the "saver"
was the same exe renamed `.scr`)
- **App first, saver second:** one shared browser process; the saver read the
  value written before it started, then got **29 of ~30** writes as `storage`
  events, **median 1 ms**, max 3 ms. **Saver first, app second:** 22 of 22,
  median 1 ms. **Saver alone afterwards** reads the last value.
- **Mismatched browser arguments:** `COMException 0x8007139F`: it fails loudly
  rather than silently getting a separate profile.
- **App killed mid-run:** the saver's page stayed alive.

**W0.4 Raw Input and the bare-desktop hit test: works.** (visual hosting, the
Fish Tank)
- **Raw Input with `RIDEV_INPUTSINK`** arrives with other apps focused, over
  them and the taskbar: 100–275 raw moves a second when the mouse is busy.
- **Classifier** (every icon centre plus a grid of bare points): 24 of 24 with
  our own hidden window as the controller's parent, **0 of 24** with a
  host-parented one.
- **The owner's real clicks:** 26 presses, all classified correctly (14 bare, 6
  icons, 4 app windows, 2 taskbar; an icon drag not delivered, a rubber band as
  one gesture). 1891 moves sent arrived as 1235 trusted `pointermove`s.
- **`SendMouseInput` presses took the foreground;** script clicks never did,
  and an arrow key after one still reached the desktop.
- **UI Automation latency** over 54 lookups: median 12.5 ms, p95 72 ms; on the
  desktop alone median 10 ms, p95 37 ms.
- **Elevated foreground** (Task Manager, opened inside the session: over RDP,
  Ctrl+Shift+Esc opens the *local* one): zero raw moves for 15 s while
  `GetCursorPos` still moved.
- The Fish Tank's own cursor reaction is subtle; Neko is the obvious visual
  check.
