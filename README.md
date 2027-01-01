# wallpapers

Toy animated wallpapers: snow, a fireplace, northern lights, a fish tank, a
self-playing 8-bit adventure, koi, a night train, the real satellites
overhead, an orrery of the solar system right now, your own Jellyfin videos
in an old TV, endless sports leagues, a ski run, a New England town at
Christmas, and many more. Each
one is a full-screen canvas animation with no page around it. Most just
play; some also respond to you: feed the fish, rake the sand, or take over
Pixel Quest's hero with the arrow keys.

**[Try it: nealhardesty.github.io/wallpapers](https://nealhardesty.github.io/wallpapers/)**, then press `,`.

![The settings panel open over the fireplace](docs/panel.webp)

Everything is plain HTML, CSS and JavaScript, with no build step. Most
wallpapers work fully offline; the online ones need no API keys. How it all
works is in [SPEC.md](SPEC.md) and the chapters it lists.

## Install

Downloads are on the [latest release](https://github.com/nealhardesty/wallpapers/releases/latest).
The Mac and Windows zips each have a `.sha256` beside them.

| Where | Get it | How |
|---|---|---|
| **Web page** | [Hosted copy](https://nealhardesty.github.io/wallpapers/) | Open it, or `web/index.html` from a clone, or `make serve`. Set it as Chrome's startup page if you like |
| **Any phone** | [Hosted copy](https://nealhardesty.github.io/wallpapers/) | Browser menu → *Add to Home screen*. Opens full screen |
| **Chrome new tab** | `wallpapers-extension-<version>.zip` from [Releases](https://github.com/nealhardesty/wallpapers/releases/latest) | Unzip, then **Load unpacked** (below) |
| **Android live wallpaper** | `wallpapers-<version>.apk` from [Releases](https://github.com/nealhardesty/wallpapers/releases/latest) | Sideload it, open **Wallpapers**, **Set as wallpaper** |
| **macOS 14+ desktop and screen saver** | `wallpapers-mac-<version>.zip` from [Releases](https://github.com/nealhardesty/wallpapers/releases/latest) | Unzip, move `Wallpapers.app` to `~/Applications`, open it (signed and notarized) |
| **Windows 11 desktop and screen saver** | `wallpapers-windows-<version>.zip` from [Releases](https://github.com/nealhardesty/wallpapers/releases/latest) | Unzip, run `Wallpapers.exe`, choose **Install** or **Just Run** |
| **Self-hosted** | A clone | `make docker-build && make docker-run`, then http://localhost:8000 |

<details>
<summary><b>Chrome extension</b></summary>

1. Unzip the extension somewhere it can stay (or build it: `make extension` → `dist/extension/`).
2. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick that folder.
3. Open a new tab; Chrome asks once whether to keep the change. Keep it.

Its ID is always `hajnldgffgkdnbimdihipffnimjckgcp`, so a new version unpacked
elsewhere keeps your settings. Chrome focuses the address bar on a new tab:
click the page before pressing `,`, or use the gear top-right. Its site
access covers only the services the online wallpapers read (Bing, Open-Meteo,
CelesTrak, Wikimedia, Hacker News).

**Coming from the old homepage?** Its wallpaper settings can come with you.
On an old homepage tab, open the console (⌥⌘J / Ctrl+Shift+J; type `allow
pasting` if asked), paste this, and press Enter to download
`homepage-wallpapers.json`:

```js
(() => {
  const keep = k => /Config$/.test(k) || ['wallpaperPreference', 'adventCelebrated', 'adventLastSeen'].includes(k);
  const data = { app: 'homepage', exported: new Date().toISOString(),
    localStorage: Object.fromEntries(Object.keys(localStorage).filter(keep).map(k => [k, localStorage.getItem(k)])) };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'homepage-wallpapers.json';
  a.click();
})();
```

Turn the old homepage off, install this extension, open a new tab, press
`,` → **Import** and pick the file. It imports on the hosted copy and on
Android too.
</details>

<details>
<summary><b>Android</b></summary>

Your phone asks once to allow installs from the browser (or `make
android-install` with a phone connected). Open **Wallpapers** from the app
drawer: it's the panel, with a **Set as wallpaper** button. Taps and drags
reach the wallpaper, depth layers pan as you swipe home screens, and it
pauses when covered and runs at Medium, 30 fps at most. More in SPEC §6.
</details>

<details>
<summary><b>macOS</b></summary>

The release is signed with a Developer ID and notarized by Apple, so it opens
with no warning. Or build it yourself: `make mac-run` / `make mac-install`
(ad-hoc signed, which your own Mac trusts; `MAC_SIGN=auto make mac-install`
signs with your own Developer ID if the login keychain has one). An ad-hoc
build copied from elsewhere is blocked the first time: try to open it, then
System Settings → Privacy & Security → **Open Anyway**, or
`xattr -dr com.apple.quarantine ~/Applications/Wallpapers.app`. The wallpaper sits
behind your icons on every display; the menu bar item picks a wallpaper,
pauses, opens **Settings** and sets open-at-login. For the screen saver: menu
bar item → **Screen Saver → Install Screen Saver…**, then pick **Wallpapers**
under System Settings → Wallpaper → Screen Saver → Other. It shows what the
desktop shows, Jellyfin included: the app hands it your sign-in in a file only
you can read, and deletes that file when you sign out. It keeps itself up
to date: about once a day it looks for a new release and downloads it in the
background, then the menu bar icon gets a dot and the menu opens with
**Install Update X and Restart**. Nothing installs until you click that.
**Updates → Check Automatically** turns the daily check off; **Check Now**
checks on demand. A copy it can't replace (one run straight from Downloads, or
from a folder you can't write to) only links to the release. More in SPEC
§10.55 (macOS) and §4.10 (updates).
</details>

<details>
<summary><b>Windows</b></summary>

The exe is unsigned by default: SmartScreen asks, so **More info → Run
anyway** (or right-click the zip → Properties → **Unblock** first).
**Install** puts it in `%LOCALAPPDATA%\Programs\Wallpapers` (no admin), in the
Start menu and Settings → Apps, starting with Windows; running a newer
download offers **Update**. The installed app also updates itself: about once
a day it downloads a new release in the background, the tray icon gets a dot,
and the menu opens with **Install Update X and Restart**. Nothing installs
until you click it; **Updates → Check Automatically** turns the check off.
Smart App Control can refuse a new unsigned build, in which case the row
becomes **Download…** (SPEC §4.10). A tray icon (drag it out from behind **^**)
picks wallpapers, per-monitor or the same on all, performance, **Play in a
Window…** for wallpapers that want keys, and **Screen Saver → Use Wallpapers
as the Screen Saver…** (installed copy only). It pauses whenever it can't be
seen. Uninstall from Settings → Apps. Data and logs live in
`%LOCALAPPDATA%\Wallpapers`. More in SPEC §10.25.
</details>

## Use

On first run it's **Seasonal** 📅, which picks by month: snow in winter, the
fish tank in May, fireflies in summer, leaves in September, Halloween,
Harvest Valley in November, and a different Christmas wallpaper each day in
December, with Sky Island every other day all year. New Year's Eve and New
Year's Day belong to First Light, the midnight rolling round the globe,
except around your own midnight: from 22:00 Bokeh Christmas counts down,
and from midnight to 01:00 Ice Lanterns relights the lake from the shore.

| Key | Action |
|---|---|
| `,` or `c` | The panel: the current wallpaper's settings, and the gallery |
| `[` / `]` | Previous / next wallpaper (remembered); `←` / `→` too while the panel is open |
| `f` | Fullscreen |
| `k` | The clock, on or off |
| `?` | All keys, including the current wallpaper's own |
| `Esc` | Close |

On a touch screen, hold a right-hand corner for the panel (half a second: a
ring fills under your finger, and holding on longer is fine); with a mouse, a
gear appears near that corner. The left-hand corners toggle fullscreen. The
Android live wallpaper leaves its corners to the launcher: its settings are
in the app.

<img src="docs/phone.webp" width="220" align="right" alt="The panel as a bottom sheet on a phone">

**The panel.** Its header shows the current wallpaper (thumbnail and name)
with ‹ › to step through them. Click it to open the **gallery**: the panel
widens into a grid of every wallpaper with a search box (just start typing),
filter chips (All, Interactive, Calm, Live data, Easy on battery), a 🎲
**Surprise me** button, and live previews on hover. Arrow keys move around;
Enter or a click picks one, Esc goes back to settings. `?panel=gallery`
opens straight into it.

![The gallery: every wallpaper, with search and filters](docs/gallery.webp)

Below the header:
- The wallpaper's settings, live as you change them. A dot marks a changed
  setting; click it to put it back.
- **Performance**: **Auto** (default) trades detail for smoothness as the
  device needs, and remembers per wallpaper; **Low**, **Medium**, **High** pin
  it. **Save power on battery** keeps Auto at Medium or below. ⚡ badges show
  how hard each wallpaper works a phone (SPEC §4.8).
- **Clock**: a clock over any wallpaper, in many formats, looks and
  positions (drifting, bouncing, following the pointer), with a second
  timezone and a dim-at-night option (SPEC §4.9).
- Reset, Export and Import, to move settings to another browser.

**Interactive wallpapers** (👆 in the [appendix](#appendix-the-wallpapers))
respond to taps, drags or keys: press `?` on one to see its keys. Each has a
setting to ignore touch, and on Android a sideways swipe between home
screens never counts.

**Online, but never blank** (📡): Weather and Lighthouse (Open-Meteo),
Satellites (CelesTrak), Wiki Pond (Wikipedia's live edits) and Flip Clock's
opt-in weather and headlines draw their own scene offline. Weather and
Satellites ask where you are, typed or from the device, rounded to about 10 km
and kept in your browser. The Bing photo needs a page that's served: locally,
`make bing-json` then `make serve`.

<br clear="right">

### Jellyfin 📺

Plays your own [Jellyfin](https://jellyfin.org) server's playlists, libraries
or favourites in a frame drawn in code (an old TV, a mantel, a drive-in, a
cinema, Christmas frames and more).
1. In the panel pick 📺 Jellyfin, type your server's address, press **Connect**.
2. **Sign in with Quick Connect** and enter the six digits in any signed-in
   Jellyfin app (or use a username and password; the password is never
   stored).
3. Pick what to play. Sign out tells the server to forget this device.

Each frame has its own controls, part of the picture: the old TVs' knobs
and POWER button, the camcorder's and the VCR's keys, the arcade's
joystick, buttons and coin slots, the cinema organ's stop tabs (and its
curtains), the drive-in's car radio, a remote on the mantel, a ship's
engine-order telegraph, a museum audio guide, and baubles at Christmas.
The plain frames get a transport bar that shows when you move the mouse
or tap. Turn them off with **Controls on the frame**. Keys: `Space` pause,
`←`/`→` or `J`/`L` 15 seconds (with Shift, a minute), `Home` back to the
start, `N`/`P` next and previous, `M` sound, `S` subtitles, `I` what's
playing, `V` the frame.

It starts muted (`M` or a tap for sound), resumes where it left off, picks
subtitles for you, and plays in one tab at a time (tap "Playing in another
tab" to take it back). The sign-in never leaves the device
(Export skips it). From the hosted https copy, allow Chrome's "local network"
prompt and use the server's IP address for an http server; on Android allow
"Nearby devices". In the Mac app, allow Wallpapers on the local network when
macOS asks (or later in System Settings → Privacy & Security → Local
Network); Connect checks, and offers to open that page if it's off. On an iPhone or iPad (and in Safari anywhere) the hosted
copy can't reach an http server at all, and there's no prompt to allow it:
give Jellyfin an https address, for example with
`tailscale serve --bg 8096`, which serves it at
`https://<machine>.<tailnet>.ts.net`. Details in SPEC §10.21 (Jellyfin).

### URL options

For this visit only; nothing is saved.

| Add to the URL | Effect |
|---|---|
| `?w=fishtank` | Show this wallpaper |
| `?panel=open` | Open its settings on load (`?panel=gallery`: the gallery) |
| `?date=2026-12-31T23:59:50` | Time-travel anything that follows the date or hour (advent: `&theme=`) |
| `?tier=low` | Low, medium or high performance tier |
| `?hud=1` | A corner readout: frame rate, frame cost, quality step, power |
| `?clock=on` / `off` / `bounce` | Try the clock overlay for one load |

`web/stage.html?w=<id>` shows one wallpaper without the player around it; there,
`&seed=7` draws the same random scene every time.

![Pixel Quest, mid-adventure](docs/quest.webp)

## Development

You need `make`, `git`, `zip` and Node.js 22+ with npm. `make lint` installs
ESLint into `node_modules/` the first time (`npm ci`); it's the only npm
dependency, and nothing in `web/` uses it. `make smoke`, and so `make ci`, needs
Chrome or Chromium (`CHROME_PATH=` if not found). Optional: `openssl` for https,
Docker, the .NET 10 SDK for the Windows app (cross-compiles in WSL or Linux;
`make ci` skips its tests without it), and the Android SDK plus JDK 17+ for
Android (found where Android Studio puts them; `ANDROID_HOME=`, `JAVA_HOME=`).

```sh
make hooks   # audit every commit, commit message and push
make ci      # lint, audit, test and smoke: the same thing CI runs
```

Run `make` (that's `make help`) to list every target with its description.

| Area | Targets |
|---|---|
| Run it | `open` (opens `web/index.html`; `PAGE='?w=harvest'`), `serve-http` (:8000; `HOST=0.0.0.0` for the LAN), `serve-https` (:8443, self-signed; `make serve` is the same), `cert` |
| Check | `lint` (syntax, dead code, JSON), `audit`, `audit-staged`, `audit-history`, `test`, `smoke` (screenshots in `dist/smoke/`), `smoke-clock`, `smoke-player` (the player: panel, keys, corner holds), `smoke-live` (against the deployed site), `ci` (everything CI runs) |
| Performance | `bench` (every wallpaper, every tier, simulated phone; writes the ⚡ badges), `bench-clock`, `android-bench` (on a real phone), `wayfarer-sight`, `wayfarer-budget` (Wayfarer's triangles a frame, by tier and place) |
| Generated, committed | `thumbnails`, `screenshots`, `icons`, `world-land`, `world-atlas`, `first-light-data` (First Light's time zones and city lights), `kotoba-data` (Kotoba's JLPT decks), `jellyfin-fixtures` (review the diffs) |
| Build | `extension`, `extension-tools` (installs `zip` if missing; `extension` runs it first), `site` (GitHub Pages copy), `deploy` (put master on GitHub Pages now, without waiting for CI; also Actions → deploy → Run workflow), `bing-json`, `docker-build`, `docker-run`, `clean` |
| Debug aids | `ski-filmstrip` (Fresh Tracks motion as frames and plots), `wayfarer-gait` (Wayfarer's animals walking, as frames), `wayfarer-models` (Wayfarer's trees and houses at each level of detail), `jellyfin-media`, `jellyfin-dev` (Docker Jellyfin at :8096, user and password `wallpapers`), `jellyfin-stop`, `jellyfin-mock` (fixture API at :8097) |
| Android | `android-build`, `android-install`, `android-logcat`, `android-emulator` (`AVD=`), `android-keystore` (once, ever), `android-release` |
| macOS | `mac-build`, `mac-run`, `mac-dev` (from this checkout's `web/`), `mac-test`, `mac-release`, `mac-install`, `mac-uninstall`, `mac-saver-test`, `mac-saver-live`, `mac-saver-log` |
| Desktop updates | `update-key` (once, ever: the signing key), `release-sign` (sign `dist/`'s Mac and Windows zips; CI does it on release) |
| Windows | `win-build`, `win-run` (from WSL), `win-dev`, `win-reload`, `win-unit`, `win-ci` (the same, skipped without `dotnet`), `win-test`, `win-test-zip`, `win-release`, `win-sign`, `win-sign-tools`, `win-install`, `win-uninstall`, `win-saver`, `win-log` (`FLAVOR=`, `FOLLOW=1`) |
| Setup | `hooks`, `help` |

**Phones:** `make serve-https` and open the printed address;
accept the self-signed certificate once (or trust `.cert/cert.pem`).

**Jellyfin without a server:** `make jellyfin-media && make jellyfin-dev`,
then point the wallpaper at `localhost:8096`. For a phone,
`JELLYFIN_HOST=0.0.0.0 make jellyfin-dev`; the Android emulator can reach
`make jellyfin-mock` (port 8097) but not Docker Desktop's ports.

### Releasing

1. Once: `make android-keystore`, back the key up, and `gh secret set` the
   four `WALLPAPERS_KEY*` secrets it prints. Losing it means people must
   uninstall to update. Without them CI ships a debug APK instead.
2. In Claude Code, type `/releaseme` (optionally `patch`, `minor` or `X.Y.Z`;
   the skill is in `.agents/skills/releaseme`). By hand: on a `version-X.Y.Z`
   branch, bump the version in its four places (SPEC §5 "Version":
   `web/manifest.json`, `WP.VERSION` in `web/core/wp.js`, Jellyfin's
   `VERSION`, and SPEC's example), open a "Version X.Y.Z" PR, merge it once
   green, and tag the merge commit: `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. CI checks everything and publishes a GitHub Release with the APK, the
   extension zip, the universal Mac zip and the Windows zip, the two desktop
   zips each with a `.sha256` and a `.sig` for their updaters
   (signed with the `WALLPAPERS_UPDATE_KEY` secret; without it the release
   warns and installed apps don't see it as an update). If the Mac build or the Windows
   self-test fails, the release goes out without it and the run warns.
4. `gh workflow run ci.yml --ref <branch>` tries the Mac build, signed and
   notarized, without publishing (the zip is the run's `wallpapers-mac`
   artifact); every CI run uploads the Windows zip as an artifact.
5. The Mac app is Developer ID signed and notarized when the six `MAC_*`
   secrets are set (SPEC §10.55; on master pushes, tags and manual runs, not
   pull requests); without them it's ad-hoc signed and `make mac-release`
   ends by saying `NOT notarized`. The Windows app is unsigned
   unless all six `WALLPAPERS_SIGN_*` secrets (Azure Trusted Signing) are
   set; `make win-release` ends by saying `signed` or `unsigned`. Never
   commit a value. Details in SPEC §10.25.
6. The updaters' key is already made (`tools/update-key.pem` is its public
   half, built into both apps). Replace it only if the secret is lost or
   leaked: `make update-key`, `gh secret set WALLPAPERS_UPDATE_KEY <
   ~/.wallpapers-update-key.pem`, commit the new public half. Copies built
   with the old key then stop auto-updating, and their owners have to install
   the next release by hand once (SPEC §4.10).

### Adding a wallpaper

See "Building a new wallpaper" in [AGENTS.md](AGENTS.md) and SPEC §4. In
short: a folder under `web/wallpapers/` with the code, `defaults.js` and
`settings.js`, an entry in `catalog.js`, `make thumbnails`, and `make ci`.

### Keeping it public-safe

`make audit` fails on private IP addresses, email addresses (other than
`noreply@`), home-directory paths, strings shaped like API keys, URLs off the
allowlist in `tools/audit.mjs`, image metadata, and files over 1 MB. Put your
own personal terms one per line in `.audit-denylist` (git-ignored). With
`make hooks` it runs on each staged commit, each commit message, and the full
history before each push. Findings are redacted; mark a false positive with
`audit-allow: <reason>` on that line or the one above. More in SPEC §7.

## Appendix: the wallpapers

Click a name to see it live. 👆 responds to you · 📡 uses the network (and
still draws offline). 📅 **Seasonal** isn't one itself: it picks one by date.

| Wallpaper | | What it is |
|---|:-:|---|
| ⬛ [Blank](https://nealhardesty.github.io/wallpapers/?w=blank) | | Just black |
| ❄️ [Snow](https://nealhardesty.github.io/wallpapers/?w=snow) | | Snow falling |
| 🌧️ [Rain](https://nealhardesty.github.io/wallpapers/?w=rain) | | Rain falling |
| 🍂 [Falling Leaves](https://nealhardesty.github.io/wallpapers/?w=leaves) | | Autumn leaves on the wind |
| ✨ [Fireflies](https://nealhardesty.github.io/wallpapers/?w=fireflies) | | Fireflies drifting on a summer night |
| 🔥 [Fireplace](https://nealhardesty.github.io/wallpapers/?w=fireplace) | | Real-looking wood burning down to coals, laid how you like |
| 🌌 [Northern Lights](https://nealhardesty.github.io/wallpapers/?w=northern-lights) | | The aurora rippling over a night sky |
| ☁️ [Parallax Clouds](https://nealhardesty.github.io/wallpapers/?w=parallax-clouds) | | Layers of clouds drifting by |
| 🏔️ [Mountains](https://nealhardesty.github.io/wallpapers/?w=mountains) | | Layered mountain ranges |
| 🌠 [Starfield](https://nealhardesty.github.io/wallpapers/?w=starfield) | | A deep field of drifting stars |
| 🌸 [Cherry Blossoms](https://nealhardesty.github.io/wallpapers/?w=cherry-blossoms) | 👆 | A blossoming bough; shake it, or puff the wind |
| 🎃 [Halloween Night](https://nealhardesty.github.io/wallpapers/?w=halloween) | 👆 | A spooky night; light the jack-o'-lanterns |
| 🌾 [Harvest Valley](https://nealhardesty.github.io/wallpapers/?w=harvest) | 👆 | A cosy Thanksgiving valley under the real moon |
| 🐈 [Neko](https://nealhardesty.github.io/wallpapers/?w=neko) | 👆 | The classic cat that chases your pointer |
| 🟩 [Matrix](https://nealhardesty.github.io/wallpapers/?w=matrix) | 👆 | The film's falling code |
| 🐠 [Fish Tank](https://nealhardesty.github.io/wallpapers/?w=fishtank) | 👆 | An aquarium; click to feed the fish |
| 🎁 [Advent Calendar](https://nealhardesty.github.io/wallpapers/?w=advent) | 👆 | A door a day through December |
| 🐾 [The Cat vs. the Ornament](https://nealhardesty.github.io/wallpapers/?w=cat-ornament) | 👆 | Nine cats, one low ornament, and sometimes the tree comes down |
| 💡 [The Last Bulb on the Strand](https://nealhardesty.github.io/wallpapers/?w=last-bulb) | 👆 | Old C9 lights, and the loose last bulb |
| 🧊 [Frost on the Glass](https://nealhardesty.github.io/wallpapers/?w=frost) | 👆 | Frost creeping over a window onto a warm room |
| 🔆 [Bokeh Christmas](https://nealhardesty.github.io/wallpapers/?w=bokeh-christmas) | 👆 | Christmas lights, all out of focus: a hidden porch, tree or street you never quite see; now and then the focus almost gets there |
| 🌲 [Lone Tree](https://nealhardesty.github.io/wallpapers/?w=lone-tree) | 👆 | One fir on a snowy hillside at night, brightly lit, its light warm on the snow; painted, and photographed: focus on the tree, the foreground, or tap to focus; a deer, a fox or a young black bear now and then |
| 🛖 [Aurora Cabin](https://nealhardesty.github.io/wallpapers/?w=aurora-cabin) | 👆 | A lone log cabin in deep snow under the northern lights, painted: warm windows, chimney smoke, decorations you choose; reindeer by the frozen lake, a fox, a raccoon or a red squirrel now and then |
| 🎄 [A Very Small Christmas](https://nealhardesty.github.io/wallpapers/?w=small-christmas) | 👆 | A tiny pixel tree with a toy train |
| ☃️ [Christmas Village](https://nealhardesty.github.io/wallpapers/?w=christmas-village) | 👆 | A New England town in the snow from the hill above it, as a painting (or toy bricks, a storybook, a picture-book: press V): lamplight on snow, a toy train, a sledding hill, bears in the woods |
| 🔥 [Torchlight Descent](https://nealhardesty.github.io/wallpapers/?w=torchlight) | 👆 | An alpine valley at nightfall, painted: skiers with torches snake down the mountain, a cat rides in a rucksack, and on New Year's Eve they spell the year |
| 🔮 [Snow Globe](https://nealhardesty.github.io/wallpapers/?w=snow-globe) | 👆 | A painted heirloom snow globe on the windowsill, mantel, desk, or black across four lighting moods: twelve living 3D dioramas (Alpine Viaduct Express, Dragon's Tower, Wizard's Observatory, Winter Onsen, Stormy Sea, Fairy Hollow, Moon Rocket, and more), trapped air bubble, caustics, live brass music-box window, 3D tilt parallax, and a redesigned companion cat that taps, loafs, curls up, and peeks magnified behind the glass |
| 🏝️ [Sky Island](https://nealhardesty.github.io/wallpapers/?w=sky-island) | 👆 | A pixel village on a floating island, new each load |
| ⚔️ [Pixel Quest](https://nealhardesty.github.io/wallpapers/?w=quest) | 👆 | A self-playing 8-bit adventure; take over the hero |
| 🐾 [Im-paw-sible Tower](https://nealhardesty.github.io/wallpapers/?w=impawsible-tower) | 👆 | A self-playing climbing game in a giant house: one of sixteen villains (a few only in season) took the treats to the top, and treats earn friends along the way; five difficulties up to Im-paw-sible; a Christmas tree to climb in December; take over with the keys, a tap, or Pixel Quest's on-screen controller (Settings → Playing along) |
| 🌇 [Synthwave](https://nealhardesty.github.io/wallpapers/?w=synthwave) | | The endless neon drive |
| 🚆 [Night Train](https://nealhardesty.github.io/wallpapers/?w=night-train) | | The view from a train at night |
| 🛰️ [Satellites](https://nealhardesty.github.io/wallpapers/?w=satellites) | 👆 📡 | The real satellites crossing your sky |
| 🌦️ [Weather](https://nealhardesty.github.io/wallpapers/?w=weather) | 👆 📡 | Your forecast, over a sky that matches outside |
| 🕰️ [Flip Clock](https://nealhardesty.github.io/wallpapers/?w=flip-clock) | 👆 📡 | A retro split-flap clock, white on black, and very configurable: eight faces (flip cards, Solari, LED, VFD, LCD, Nixie, dot matrix, CRT), and everything in the face's own style: AM and PM on a little card of their own, the date, opt-in weather (its icon too) and headlines (Wikipedia or Hacker News, grim stories skipped) as rows of small flaps that riffle like a station board, a night dimmer and burn-in care, 33 sleep sounds, chimes, timers and a stopwatch, and Neko's cats dashing by. Keys: S seconds, H 12/24, L face, T timer, W stopwatch, N sound, D dim, M a cat |
| 🌍 [World Clock](https://nealhardesty.github.io/wallpapers/?w=world-clock) | 👆 | Your cities on the real day-and-night world |
| 🥂 [First Light](https://nealhardesty.github.io/wallpapers/?w=first-light) | 👆 | The real midnight rolling round a turning night-side globe: on New Year's Eve each time zone's cities light up gold as it passes, from UTC+14 to UTC−12, a New Year's Eve that lasts all day; tap a city for its countdown, or press D to preview it any day; Z (or *View*) zooms to a curved horizon from low orbit that follows the midnight from zone to zone |
| 🪐 [Orrery](https://nealhardesty.github.io/wallpapers/?w=orrery) | 👆 | The solar system as it is right now |
| 🌊 [Lighthouse](https://nealhardesty.github.io/wallpapers/?w=lighthouse) | 📡 | A lighthouse keeping a real light's rhythm |
| 🪷 [Wiki Pond](https://nealhardesty.github.io/wallpapers/?w=wiki-pond) | 📡 | Every Wikipedia edit as a ripple on a pond |
| 🌀 [Fractal Explorer](https://nealhardesty.github.io/wallpapers/?w=fractal-explorer) | | Endless dives into ten fractals. Pick a fractal and palette or mix three colours, then tune the zoom speed, spin, colour bands and spacing between nested copies. The camera keeps moving inward as each rotated copy fills the screen. |
| 🖋️ [Harmonograph](https://nealhardesty.github.io/wallpapers/?w=harmonograph) | | A pendulum pen inking its figures |
| 🛋️ [Pixel Room](https://nealhardesty.github.io/wallpapers/?w=pixel-room) | 👆 | A pixel-art room with a cat that keeps real hours |
| 🪨 [Zen Garden](https://nealhardesty.github.io/wallpapers/?w=zen-garden) | 👆 | Sand and stones to rake |
| 🎏 [Koi Pond](https://nealhardesty.github.io/wallpapers/?w=koi-pond) | 👆 | Koi to feed and ripple |
| 🪟 [Rainy Window](https://nealhardesty.github.io/wallpapers/?w=rainy-window) | 👆 | A fogged, rainy window to draw on |
| 🎆 [Fireworks](https://nealhardesty.github.io/wallpapers/?w=fireworks) | 👆 | Fireworks, with a New Year's countdown |
| ✴️ [Girih](https://nealhardesty.github.io/wallpapers/?w=girih) | | Islamic star patterns that breathe |
| ⛪ [Stained Glass](https://nealhardesty.github.io/wallpapers/?w=stained-glass) | | A stained-glass window lit by the time of day |
| 🐦 [Murmuration](https://nealhardesty.github.io/wallpapers/?w=murmuration) | 👆 | A starling flock; scatter it as the falcon |
| 🏮 [Lantern Festival](https://nealhardesty.github.io/wallpapers/?w=lanterns) | 👆 | Sky lanterns to release |
| 📺 [Jellyfin](https://nealhardesty.github.io/wallpapers/?w=jellyfin) | 👆 📡 | Your own Jellyfin videos in a frame of your choice |
| 🛩️ [Ice Patrol](https://nealhardesty.github.io/wallpapers/?w=ice-patrol) | 👆 | A low flight over an ice world, from the cockpit (WebGL) |
| 🤼 [Sumo Championship](https://nealhardesty.github.io/wallpapers/?w=sumo) | 👆 | An endless tournament as a moving woodblock print |
| 🏒 [Pocket Hockey](https://nealhardesty.github.io/wallpapers/?w=pocket-hockey) | 👆 | An invented three-on-three hockey league, in pixel art |
| ⚾ [The Never-Ending Baseball Season](https://nealhardesty.github.io/wallpapers/?w=baseball) | 👆 | A whole pixel-art league, a pitch at a time |
| 🥾 [Wayfarer](https://nealhardesty.github.io/wallpapers/?w=wayfarer) | 👆 | An endless walk through a cosy fantasy world (WebGL) |
| ⛷️ [Fresh Tracks](https://nealhardesty.github.io/wallpapers/?w=ski-run) | 👆 | An endless ski run; ride it yourself (WebGL) |
| 📚 [The Reading Room](https://nealhardesty.github.io/wallpapers/?w=reading-room) | 👆 | A grand university library, painted: the real sun's shafts across the floor, lamps lit at dusk, and cats |
| 🎩 [Humbug Lane](https://nealhardesty.github.io/wallpapers/?w=humbug-lane) | 👆 | A Christmas street out of an old London that never ends, drawn four ways: painted, toy bricks, storybook, picture-book. Bookshops of every sort, a library with stone lions, a music hall, a station, a frozen canal and more |
| 🎴 [Kotoba](https://nealhardesty.github.io/wallpapers/?w=kotoba) | 👆 | Japanese flashcards: kana, words, sentences, sign and menu kanji, JLPT N5 to N1 |
| 🖼️ [Bing Image of the Day](https://nealhardesty.github.io/wallpapers/?w=bing) | 📡 | Bing's photo of the day, with its credit |
| 🐈 [Nine Lives Run](https://nealhardesty.github.io/wallpapers/?w=nine-lives-run) | 👆 | An endless pixel stroll: a cat ambles from the garden over the fences and rooftops, through the park, the market and the town at night, out into Pixel Quest's lands and round again, sniffing flowers, bonking crates of treats, stomping critters and kicking shells with a classic side-scroller's run and jump, and napping at the end of each stretch; day and night by the clock, lights in December; take over with the keys, a tap or the on-screen controller |
| 🕯️ [Ice Lanterns on the Lake](https://nealhardesty.github.io/wallpapers/?w=ice-lanterns) | 👆 | A frozen lake at night, painted: dozens of candles in carved ice, a lamplighter going round at dusk, skaters gliding between them and scratching the ice; at midnight on New Year's Eve the lanterns hush, then relight from the shore outward until the whole lake glows, and the year appears in candles |
| 🕳️ [Gravity Sucks](https://nealhardesty.github.io/wallpapers/?w=gravity-sucks) | 👆 | A self-playing toroidal gravity arena in procedural pixel art: evolve from dwarf planet to ringed giant, star, pulsar and black hole while multi-archetype NPCs battle, slingshot, and survive five cosmic events; take over with WASD, mouse, or touch |
| 🎇 [Flurry](https://nealhardesty.github.io/wallpapers/?w=flurry) | 👆 | Authentic tribute to Mac OS X 10.2 Jaguar's Flurry: swirling, additive-blended WebGL aurora ribbons driven by Calum Robinson's Star/Spark/Smoke inverse-square gravity algorithm with Classic, RGB, Water, Fire, Psychedelic and Insane presets |
| 🍞 [Sky Kitchen](https://nealhardesty.github.io/wallpapers/?w=sky-kitchen) | 👆 | Retro Mac Flying Toasters expanded into a whimsical sky-bound breakfast fleet: winged chrome toasters, baby toasterettes, steaming winged coffee mugs, croissants, Belgian waffles and toast with an adjustable toast-darkness slider |
| 🧶 [Fuzzball Alert](https://nealhardesty.github.io/wallpapers/?w=fuzzball-alert) | 👆 | Dedicated Tribbles tribute: chirpy, purring puffballs tumble out of retro starship air ducts, multiply geometrically into a cozy mountain, and beam away in a shimmering golden transporter sweep; tap to pet & split or drag to toss |
| 🚀 [Starship Patrol](https://nealhardesty.github.io/wallpapers/?w=starship-patrol) | 👆 | Animated 1992 retro sci-fi mission voyage: USS Odyssey cruises through six encounters (ringed worlds, spinning warning buoy, frontier starbase, nebula anomaly, cloaking cruisers and transporter orbit) bridged by warp-streak jumps |
| 👾 [Fringe Patrol](https://nealhardesty.github.io/wallpapers/?w=fringe-patrol) | 👆 | Faithful tribute to 1991's Lunatic Fringe: self-playing toroidal space shooter with a 5-system ship damage model, sector radar, Cosmic Chickens, inflating Puffers, HammerHeads, MultiBlasters and Motherships; take over with touch, mouse or keys |

Most have a chapter of their own in
[docs/spec/wallpapers](docs/spec/wallpapers), with the design and how it works;
the rest are in [docs/spec/inventory.md](docs/spec/inventory.md).

## License

[MIT](LICENSE)
