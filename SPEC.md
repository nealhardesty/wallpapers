# wallpapers — SPEC

A set of toy animated wallpapers: full-screen canvas animations with no page
chrome around them. Most are ambient; many also take the pointer, touch or
keys, an optional capability of the wallpaper contract (§4.1, §4.5). They
began in a private homepage project, since retired; this **public** repo is
their only home. The same web code runs in five hosts:

1. **Standalone page**: `web/index.html` from disk, from a server, or from
   GitHub Pages at https://nealhardesty.github.io/wallpapers/. Just the
   wallpaper, plus a hidden switcher and settings panel (§5).
2. **Chrome new tab**: the same page as an extension (§5).
3. **Android live wallpaper** (`android/`, §6).
4. **macOS desktop and screen saver** (`mac/`, §10.55).
5. **Windows desktop, tray app and screen saver** (`windows/`, §10.25).

This file is the core: ground rules, layout, architecture and contracts,
hosts, licensing, tests. Everything about one platform or one wallpaper is
in its own chapter under `docs/spec/`, indexed at the end.

**Where things stand.** All five hosts are built and released together, as
a GitHub Release per version. `web/wallpapers/catalog.js` is the list of
wallpapers. What only the owner can still do or check (real-phone
measurements, by-hand passes) is in [history](docs/spec/history.md), and
questions waiting for an answer are in
[open-questions](docs/spec/open-questions.md).

---

## 1. Ground rules

- **Public repo. Nothing personal, ever.** No links, hosts, IPs, accounts,
  API keys, employer names, emails (except `noreply` attribution), absolute
  home paths or personal photos. `make audit` enforces this (§7).
- **Zero build for the web app.** Plain classic scripts and static files,
  served as-is: no bundler, no modules (they can't load from `file://`), no
  npm packages. Tooling is Node and headless Chrome; ESLint, for `make
  lint`, is the one development dependency.
- **Offline by default; network is an opt-in capability.** Most wallpapers
  are self-contained and work offline, from `file://`, from
  `chrome-extension://` and from the apps' assets. Those that are online by
  nature declare it (`network`, §4.1). Every online wallpaper must:
  - show a sensible offline or error state, never a blank screen or a spinner
  - list the hosts it talks to, which the tests hold equal to the audit
    allowlist and the extension's `host_permissions`
  - **never need an API key**, since this repo is public. Prefer keyless
    APIs (e.g. Open-Meteo for weather), or proxy through something the
    owner runs privately, configured outside the repo.
- **Everything has a `make` target** (see `AGENTS.md`).

---

## 3. Repository layout

```
wallpapers/
├── web/                         # the product: a static site, zero build
│   ├── index.html               # the player: wallpaper only (core/player.js)
│   ├── stage.html               # one wallpaper, in an iframe or alone (core/stage.js)
│   ├── manifest.json            # Chrome MV3 extension: the new tab is index.html
│   ├── app.webmanifest          # installable web app (Add to Home screen), linked only when served
│   ├── core/
│   │   ├── wp.js                # WP namespace + pure logic: seasons, params, settings, renames, tiers
│   │   ├── perf.js              # pure: quality per tier, Auto's ladder and governor, power policy (§4.8)
│   │   ├── player.js            # chooses, mounts and crossfades stages; global keys
│   │   ├── stage.js             # host, frame pacing, DPR cap, settings, messaging, boot
│   │   ├── panel.js, panel.css  # the switcher, gallery and settings overlay (§4.4)
│   │   ├── settings.js          # renders a settings schema into controls (§4.4)
│   │   ├── clockface*.js, .css  # the clock overlay (§4.9): logic, settings, view; loaded when wanted
│   │   ├── location.js          # the panel's place picker (§10.1), loaded when wanted
│   │   ├── legacy.js            # Import from the old homepage (Appendix B), loaded when wanted
│   │   └── theme.css            # tokens and base styles
│   ├── wallpapers/
│   │   ├── catalog.js           # every wallpaper's metadata, in menu order
│   │   ├── costs.js             # the ⚡ badges, written by `make bench`
│   │   ├── shared/              # scripts several wallpapers load (§2)
│   │   └── <id>/                # defaults.js, settings.js, thumb.webp, the wallpaper's scripts
│   └── icons/                   # icon.svg (ours) and the PNGs `make icons` renders from it
├── tools/                       # node scripts behind the make targets
│   ├── audit.mjs, lint.mjs, serve.mjs, build.mjs, bench.mjs, thumbnails.mjs, …
│   ├── chrome.mjs               # headless Chrome over the DevTools protocol, shared
│   ├── natural-earth.mjs        # shared by the world-land, world-atlas and first-light-data generators
│   ├── smoke.mjs                # the smoke test's runner
│   ├── smoke/                   # its harness, fixtures and suites (player, clock, extension)
│   │   └── checks/<id>.mjs      # a wallpaper's own smoke checks
│   ├── tests/                   # unit tests (`make test`)
│   ├── fixtures/                # the fixture Jellyfin's clip and backdrop
│   └── wayfarer/                # Wayfarer's sight, gait, model and budget tools
├── docs/                        # README screenshots (`make screenshots`)
│   └── spec/                    # SPEC's chapters; wallpapers/<id>.md for one wallpaper
├── android/                     # the live wallpaper app (§6): Gradle wrapper, app/ (Kotlin)
├── mac/                         # the macOS app and screen saver (§10.55, Swift)
├── windows/                     # the Windows app and screen saver (§10.25, C#)
├── bench/                       # make bench results (results.json; android.json from a phone)
├── .agents/skills/releaseme/    # how a release is cut (.claude/skills links to it)
├── .githooks/                   # the audit on commit, message and push (`make hooks`)
├── .github/workflows/ci.yml     # `make ci`, the apps, Pages, and a Release on a tag
├── .github/workflows/deploy.yml # manual only: master → GitHub Pages now, no `make ci` (`make deploy`)
├── Dockerfile                   # the site in a container, served by tools/serve.mjs
├── package.json                 # ESLint, for `make lint`; nothing in web/ needs npm
├── eslint.config.mjs            # what `make lint` checks
├── Makefile
├── AGENTS.md                    # rules for coding agents; how to build a wallpaper
├── README.md                    # setup and use
├── SPEC.md                      # this file
└── THIRD_PARTY.md               # provenance and licences of anything not ours
```

`web/` is the single source of truth. The Chrome extension *is* `web/`
(`make extension` copies it to `dist/extension/` and zips it); GitHub Pages
serves `web/` plus a fresh `bing.json` (`make site`); the Android, Mac and
Windows builds copy `web/` into their apps. The extension and the site take
only files git knows about (tracked, or new and not ignored), so nothing
local ships.

---

## 4. Architecture

### 4.1 The player, the stage and the wallpaper contract

**Every wallpaper runs in its own iframe, the stage** (`stage.html?w=<id>`),
which the player (`index.html`) creates, crossfades in and throws away. Why
an iframe rather than wrapping each module:

- **Nothing can leak between wallpapers.** Dropping the iframe drops every
  global, listener, timer, canvas and animation loop, and top-level class
  names can't collide. So a wallpaper needs no `destroy()`.
- **Pacing, pause and DPR for every module, with no module changes.**
  `core/stage.js` loads before any wallpaper code and replaces
  `requestAnimationFrame` (fps cap, pause, per-frame timing for the
  governor) and the [Replaceable] `devicePixelRatio` (the tier's DPR cap ×
  render scale, so a wallpaper draws fewer pixels at the same layout size).
- **One page, many uses:** the same `stage.html` serves the gallery's live
  previews and the thumbnails (§4.7), and direct links.

The player and stage talk **only through `postMessage`**. On `file://`,
Chrome makes frames cross-origin to each other, so neither can reach into
the other, though `localStorage` is shared (tested before building on it).
Messages carry their type in `wp`:

| Stage → player | Meaning |
|---|---|
| `ready {id}` | booted and drawing; the player fades it in |
| `error {id, message}` | boot failed; the player shows a toast, and the stage anyway |
| `saved {value}` | a wallpaper with `applySettings` saved its own settings (a key, a drag): the player must not take the write for another page's and rebuild it (§4.4) |
| `rebuild` | settings changed and this wallpaper can't take them live: mount it again |
| `key {key, held}` | a player key (§4.5) pressed while the stage has focus; `held` for a corner hold that fired |
| `corner {near}` | the mouse is near a corner (`tl`, `tr`, `bl`, `br`) or none: show its button |
| `hold {at, ms, released}` | a touch hold in a corner is filling, ended or let go |
| `toast {text, ms}` | `host.toast` |
| `panel {feed}` | `host.panel`: what the panel's extras show (§4.4) |
| `stats {fps, ms, label, rung, of, idle, reasons, tier}` | once a second, for the panel's readout and `?hud=1` |
| `luma {value}`, `pointer {x, y}` | answers for the clock overlay (§4.9) |

| Player → stage | Meaning |
|---|---|
| `apply {config}` | settings changed in the panel |
| `key {key, shift}` | a wallpaper's declared key, pressed while the player has focus |
| `mode` | the Performance setting changed: plan the quality again |
| `power {policy}` | the power policy (§4.8): plan again, and pause or resume by `policy.pause` |
| `scroll {x}` | Android's home-screen page, 0 to 1 |
| `action {name, inputs}` | a button in the panel's extras (§4.4) |
| `sample {x, y, w, h}`, `track {on}` | the clock overlay: how bright is it there, and report the pointer (§4.9) |

The stage pauses itself on `visibilitychange`: no frames while hidden, and
the pacer restarts cleanly on return.

**The catalog** (`web/wallpapers/catalog.js`) lists every wallpaper in menu
order. It's one small file, so the player can show names and icons without
loading any wallpaper code, and the stage loads only the chosen wallpaper's
`defaults.js` and scripts.

```js
// web/wallpapers/catalog.js
{ id: 'fishtank', name: 'Fish Tank', icon: '🐠', accent: '#45d0c4', scripts: ['fishtank/fishtank.js'],
  make: host => new FishTankAnimationManager(host), cost: 'high', interactive: true,
  effects: [['depthBlur', 'medium'], ['caustics', 'medium']] },

// web/wallpapers/fishtank/defaults.js: every default value, and nothing else
WP.defaults('fishtank', {
    configVersion: 1,
    fishCount: 26,
    waterTheme: 'planted',
    // …
});
```

| Field | Meaning |
|---|---|
| `id`, `name`, `icon`, `accent` | the id is also the folder; `accent` is the panel's colour while it shows |
| `scripts` | loaded in order, as `wallpapers/<path>`, after `<id>/defaults.js`. A path may be in another wallpaper's folder, in `shared/`, or outside (`'../core/clockface.js'`) |
| `make(host)`, `prepare(manager, host)` | builds the manager; `prepare` is optional and runs before `init()` |
| `settingsScripts` | data its `settings.js` is built from (World Clock's cities), loaded before it in the panel and the tests |
| `background` | the stage's colour behind the canvas |
| `interactive`, `keys` | it takes the pointer or keys; its declared shortcuts (§4.5) |
| `motion: 'slow'` | gets the slow fps cap (§4.8) |
| `effects` | `[name, lowest tier that keeps it]`, most expensive first (§4.8) |
| `cost` | a hint, set by hand, of how heavy it is by design; no code reads it. The ⚡ badges are `costs.js`, measured |
| `network` | its hosts; or `'user'`: one server the user types, never a fixed host (Jellyfin) |
| `offline` | a network wallpaper that still draws its own scene without it: it gets a thumbnail, live previews and the smoke pixel check |
| `needs: ['location']`, `locationOptional` | §10.1; the stage iframe gets `allow="geolocation"` |
| `media` | plays sound or video: the iframe gets `allow="autoplay"`, so sound can follow a gesture |
| `secrets` | `host.storage` keys that Export and Import never carry (a sign-in token) |
| `disabled`, `pseudo` | why it can't be shown; not a real wallpaper (Seasonal) |

**Settings.** Each wallpaper's defaults live in its own `defaults.js` and
its controls in `settings.js` (§4.4). They are scripts, not JSON, because
Chrome blocks `fetch()` of local files from `file://`.

- Modules read and write through `WP.settings`: `load()` (defaults merged
  with the stored overrides), `save(config)` (writes only what differs from
  the defaults, under `wp:<id>`) and `defaults()` (a fresh copy).
- Saved settings are **overrides only**: a retuned default reaches everyone
  who never touched that setting. Overrides from another `configVersion`,
  and keys the defaults no longer have, are dropped.
- State that isn't a setting (advent's last-seen day, a league's season)
  goes through `host.storage`, under `wp:<id>:<key>`.

**The manager**, what `make(host)` returns:

| Member | | Meaning |
|---|---|---|
| constructor `(host)` | required | keep `host`: insets, quality, clock and the rest (§4.3) |
| `init()` | optional | async setup before `start()` |
| `start()` / `stop()` | required | begin and end drawing. Player switches drop the iframe instead of calling `stop()`; tests and a wallpaper's own rebuild use it |
| `config` | expected | the settings in use; the smoke test reads it |
| `applySettings(config)` | optional | take the panel's changes live; without it the player rebuilds the wallpaper |
| `onQuality(quality)` | optional | scale counts and toggle effects as Auto moves (§4.8). fps, DPR and render scale apply without it |
| `onPower(policy)` | optional | the power policy changed |
| `onPause()` / `onResume()` | optional | for what rAF doesn't stop: a stream, a timer, a `<video>` |
| `onScroll(x)` | optional | Android's home-screen page, 0 to 1, for parallax (§6.4) |
| `onAction(name, inputs)` | optional | a button in the panel's extras (§4.4) |

### 4.2 Player (`core/player.js`)

- Owns the current wallpaper. Switching mounts a new stage, fades it in on
  `ready` (or after 4 s regardless), then removes the old one.
- Persists the choice as `wp:current`. Export and Import carry every `wp:`
  key but the declared secrets, per-display `wp:current@<key>` entries
  included; keys for monitors that another machine doesn't have are
  harmless. Import also reads the old homepage's settings (Appendix B).
- **Renamed wallpapers.** `WP.RENAMED` in `core/wp.js` maps an old id to
  its new one, with its settings' `configVersion` before (`was`) and after.
  One so far: `painted-village` → `christmas-village` (2026-12-03, §10.40),
  whose `configVersion` went from 1 to 2 because the id had been the flat
  village's, with other settings. Before anything reads a choice, the
  player runs `WP.migrate` over storage (`WP.store.migrate`): `wp:current`
  and every `wp:current@<key>` naming the old id name the new one;
  `wp:<old>`, `wp:<old>:*` and `wp:perf:<old>` move over, replacing whatever
  the new id held; with nothing to move, the new id's settings from another
  `configVersion` are dropped. It is idempotent and writes nothing on a
  fresh run. Import maps a file the same way (`WP.migrated`), and
  `?w=<old id>` opens the new id, which also covers old links and the Mac
  and Windows savers' saved picks (they pass their pick as `?w=`).
- **URL parameters.** They override for **this page load only**: nothing is
  persisted, the saved choice and Seasonal are untouched, and a reload
  without them returns to normal.

  | Parameter | Effect |
  |---|---|
  | `w=<id>` | Show this wallpaper instead of the saved one, e.g. `index.html?w=fishtank`. A renamed wallpaper's old id means its new one; an unknown id is ignored, with a console warning |
  | `panel=open`, `panel=gallery` | Open the panel on load, on the settings or on the gallery (§4.4) |
  | `date=YYYY-MM-DD` | The time every wallpaper sees (`host.now()`), ticking forward. A time may follow (`T23:59` or `T23:59:50`), in local time, or in UTC with a `Z` (`2026-06-21T12:00:00Z`). Seasonal's pick still goes by the real date |
  | `theme=<id>` | Advent's theme, e.g. `?w=advent&date=2026-12-25&theme=…` |
  | `tier=low\|medium\|high` | Pin a performance tier (§4.8), e.g. to see Low on a desktop |
  | `host=android` | Simulate a host (§4.3). The Windows app passes `host=windows`, its saver `host=windows-saver` |
  | `hud=1` | The performance readout (§4.8) |
  | `insets=t,r,b,l` | CSS px kept clear on each edge, on any host (the Windows app passes its taskbar), e.g. `?w=harvest&insets=0,0,48,0`. Malformed values fall back to the host's default (48 px at the bottom on Android, else 0) |
  | `display=<key>` | The choice is kept per display, as `wp:current@<key>` (Windows' Different mode). With no value of its own it shows `wp:current`, then Seasonal. A key must match `[a-z0-9-]{1,40}`, else it is ignored |
  | `clock=on\|off\|<motion>` | Force the clock overlay on or off, or on with a motion (`static`, `drift`, `bounce`, `teleport`, `follow`; §4.9) |
  | `seed=<n>`, `thumb=1` | On `stage.html` only (the player doesn't pass them on): the same random scene every time, and thumbnail mode (§4.7) |

  Picking a wallpaper while `w=` is active does persist, as usual, and
  drops `w=` from the address bar (`history.replaceState`), so a reload
  shows what was picked.
- **Seasonal** is a pseudo-wallpaper and the first-run default. It plays the
  wallpaper for the date, with that wallpaper's own saved settings, and the
  player checks once a minute, so it rolls over without a reload. Picking
  any real wallpaper turns it off; picking Seasonal turns it back on. The
  table lives once, as `WP.SEASONS` in `core/wp.js`:

  | Months | Wallpapers, taking turns by the day of the month |
  |---|---|
  | Jan – Apr | snow, sky-island |
  | May | fishtank, sky-island |
  | Jun – Aug | fireflies, sky-island |
  | Sep | leaves, sky-island |
  | Oct | halloween, sky-island |
  | Nov | harvest, sky-island |
  | Dec | advent, cat-ornament, last-bulb, bokeh-christmas, frost, christmas-village, lone-tree, small-christmas, sky-island |
  | 31 Dec, 1 Jan | first-light (§10.51), except from 22:00 on the Eve (bokeh-christmas's countdown) and from midnight to 01:00 (ice-lanterns, §10.52, the lake relighting from the shore outward): `WP.NEW_YEAR`, the owner's split |

  Sky Island (§10.31) is in every month because it dresses itself for the
  season and the holiday. December's order is deliberate: of nine, the
  sixth falls on Christmas Eve (the village) and the seventh on Christmas
  Day (Lone Tree and its presents). Aurora Cabin waits for an eleventh,
  since ten would put Advent and Bokeh on one index (§10.53.5). It uses
  the local calendar, so it is Northern-Hemisphere only.

### 4.3 Host (`WP.host`, built in `core/stage.js`)

One object, passed to every wallpaper's constructor and also available as
`WP.host`, so the wallpapers never know where they run:

```js
host = {
  kind: 'standalone' | 'extension' | 'android' | 'windows' | 'windows-saver' | 'mac' | 'mac-saver',
  id: 'fishtank',                         // this stage's wallpaper
  params: { date, theme, … },             // URL parameters (§4.2)
  insets: { top, right, bottom, left },   // px kept clear: ?insets= (Windows' taskbar), Android's gesture bar; else 0
  storage: { get(key), set(key, value) }, // non-setting state, under wp:<id>:<key>
  quality: { tier, label, fps, renderScale, dpr, density, effects },  // the current quality (§4.8)
  frames: { count, workMs, recent },      // from the frame pacer, for tests and benchmarks
  reducedMotion: boolean,                 // prefers-reduced-motion
  now(): Date,                            // the time: real, or ?date= ticking forward
  gestures({ tap, start, move, end }),    // taps and drags; Android page swipes are neither. Returns a stop function
  location(): Promise<{lat, lon, label, source} | null>,  // §10.1, for wallpapers that declare needs: ['location']
  idleUntil(ms),                          // no frames for ms from now, or until input (§4.8); 0 wakes the stage at once
  toast(text, ms),                        // a message in the player's toast
  panel(feed),                            // what the panel's extras show of this wallpaper (§4.4)
  power,                                  // the power policy now: { ceiling, fpsCap, pause, reasons }
}
```

The kind comes from the page's protocol (the extension) and `?host=`
(the native apps). `?host=android` lets a desktop
browser simulate the Android host (a 48 px bottom inset and the Medium
ceiling) for testing.

§4.4, settings schemas and the panel, is [panel](docs/spec/panel.md).

### 4.5 Keyboard map

| Key | Where | Action |
|---|---|---|
| `,` or `C` | everywhere | open or close the panel |
| `Esc` | everywhere | close the key help, then step back from the gallery, then close the panel |
| `[` / `]` | everywhere | previous or next wallpaper (remembered) |
| `←` / `→` | panel open | previous or next wallpaper (in the gallery: move, §4.4) |
| `F` | everywhere | fullscreen |
| `K` | everywhere | show or hide the clock overlay (§4.9); a toast says which |
| `?` | everywhere | key help, listing the current wallpaper's own keys too |
| wallpaper keys | panel closed | declared in the catalog, `{ keys: [event.key…], label, run(manager, { shift, key }) }`; run inside the stage, and may return a toast |

Keys are ignored when Ctrl, Meta or Alt is held, or when focus is in a form
field. The player's keys work wherever focus is: the stage forwards them
when it has it. No wallpaper may declare `c` or `k`; a unit test checks
both. Behind Android's launcher `,`, `C` and `F` do nothing.

§4.6, the Bing image of the day, is
[bing](docs/spec/wallpapers/bing.md).

### 4.7 Thumbnails

- **Static:** `make thumbnails` (`tools/thumbnails.mjs`) renders every
  wallpaper that draws offline in headless Chrome at 1280×800 and saves a
  320×200 WebP to `web/wallpapers/<id>/thumb.webp`. They're committed, so
  they work offline, on Android and from `file://`; a unit test checks each
  is there and under 40 KB.
  - It uses `?seed=7`: the stage replaces `Math.random` with a seeded
    generator before any wallpaper code loads, so any wallpaper is
    reproducible without a seed option of its own. Frame timing still
    varies, so re-renders differ slightly; the tool reports which images
    changed, so committing new ones is a deliberate step.
  - Settle times, dates and a few render-only presets for a better picture
    are in the tool. Thumb mode never saves.
  - Seasonal's tile shows the day's pick. Blank and Bing have none.
- **Live:** hovering or focusing a tile for 450 ms plays that wallpaper in
  it: `stage.html?w=<id>&thumb=1&tier=low&seed=7`. One at a time; not for
  the wallpaper already showing; skipped on Android and under reduced
  motion. Thumb mode ignores keys and the corners.

---

## 5. Hosts: standalone and Chrome

- **Standalone:** open `web/index.html` from disk, from `make serve`, or from
  the hosted copy on GitHub Pages:
  - `ci.yml` has a `pages` job after `ci`, on pushes to `master`, a daily
    schedule (09:23 UTC, after Bing's new image) and manual runs. It runs
    `make site` (`web/` plus `bing.json` from `tools/bing.mjs`) and deploys
    with `actions/deploy-pages`, then `make smoke-live` (§8). Bing being
    down doesn't stop a deploy; the wallpaper then shows its note. The
    deploy runs once more after 30 s if it fails: GitHub's artifact list
    can lag the upload, and `deploy-pages` then says `No artifacts named
    "github-pages"` (every nightly run, 2026-11-21 to 23).
  - `deploy.yml` deploys master straight away, skipping `make ci` (about
    50 minutes) and the live smoke: the owner wants a merged fix on the
    site at their command (2026-12-18). It runs only by hand (`make deploy`,
    or Actions → deploy → Run workflow), only from master, and shares the
    `pages` concurrency group with `ci.yml`, so the two never deploy at
    once.
  - GitHub turns off scheduled workflows after 60 days without commits; a
    manual run (or any push) turns the daily refresh back on.
  - `app.webmanifest` makes the hosted copy installable: *Add to Home
    screen* opens it full screen, the way to run it on an iPhone. The
    player links it only over http(s), since Chrome refuses to read a
    manifest from `file://` and logs an error.
- **Chrome new tab:** `web/manifest.json` (MV3) with
  `chrome_url_overrides.newtab = index.html`, and `host_permissions` for
  exactly the catalog's `network` hosts. No `permissions`: settings live in
  `localStorage`, which extension pages have, so `storage` isn't needed.
  - **A pinned ID:** the manifest's `key` is a public RSA key, so the ID is
    always `hajnldgffgkdnbimdihipffnimjckgcp`, wherever it's unpacked.
    Without it, Chrome derives the ID from the folder, and the storage
    (every setting) goes with the ID: a release zip unpacked into a new
    folder would start from scratch. The private half was never kept:
    unpacked installs don't need it, and the Web Store would assign its
    own ID. A unit test derives the ID from the key, and the smoke test
    checks Chrome agrees.
  - `make extension` builds `dist/extension/` (load unpacked) and
    `dist/wallpapers-extension-<version>.zip`. CI uploads the zip as the
    `wallpapers-extension` artifact of every run.
  - **CSP:** MV3 pages may not run inline scripts. Both pages load only
    deferred external scripts (`player.js` and `stage.js` start themselves),
    and both carry the same policy in a meta tag (`script-src 'self';
    object-src 'none'; base-uri 'none'`), so `file://`, Pages and the smoke
    test all enforce the extension's rules. A unit test forbids inline
    `<script>` and `on…=` attributes.
  - The icon is ours: `web/icons/icon.svg`, a window onto a dusk scene with
    a crescent moon and fireflies. `make icons` renders the PNGs (and the
    apps' icons); they're committed, since the extension can't use an SVG.
  - Known Chrome behaviour: a new tab puts keyboard focus in the omnibox,
    so `,` only works after a click on the page. The corner gear works with
    a mouse regardless.
- **Version:** `manifest.json`'s `version` is the source of truth: the
  file names of every download and the apps' versions come from it. It's
  bumped by hand, once per release, together with `WP.VERSION`
  (`core/wp.js`), Jellyfin's `VERSION` (`jellyfin/jellyfin.js`) and the
  example here; the tests keep the first three equal. The panel's last line
  shows it ("Wallpapers 0.40.0"). `.agents/skills/releaseme` is how a
  release is cut.
- **Homepage-as-URL alternative:** point Chrome's "Open a specific page" at
  the hosted URL. No extension needed, but the page doesn't replace the new tab.
- **Local web server** (`tools/serve.mjs`, Node built-ins only):
  - `make serve-http`: http on port 8000, on localhost; `HOST=0.0.0.0`
    makes it reachable from a phone.
  - `make serve` (`serve-https`): https on 8443, on the LAN too, with a
    self-signed certificate made by `openssl` on first use and kept in the
    gitignored `.cert/`. It covers localhost and the machine's LAN
    addresses; `make cert` remakes it. HTTPS matters off localhost: a LAN
    address isn't a secure context, and the battery API (§4.8) needs one.
  - Files are sent with `Cache-Control: no-cache` and `Last-Modified`, so
    edits show on reload and unchanged files cost a 304. Paths are confined
    to `web/`.
- **Container:** the `Dockerfile` runs that same server on
  `node:22-alpine`, plain http; TLS belongs to the reverse proxy in front
  of it. It holds only `web/` and `tools/serve.mjs` (`.dockerignore` is an
  allowlist), runs as the unprivileged `node` user, works with
  `--read-only`, and has a health check. `make docker-build`,
  `make docker-run`.

---

## 7. Security and licensing

### 7.1 What stayed behind in the source repo

The private homepage's configuration and git history hold a third-party API
key, private addresses, employer URLs and personal links. So the wallpapers
came in as a fresh copy with no history (never `git subtree` or
`filter-repo` that repo), its config was never imported, and the extension
got a new key. The wallpaper modules themselves were swept and clean: no
URLs, no network calls, no names. The old key has to be rotated regardless
(§9, for the owner).

### 7.2 Ongoing enforcement: `make audit`

`tools/audit.mjs` (Node built-ins only) fails on:

- RFC 1918 or CGNAT (`100.64/10`) addresses
- email addresses other than `noreply` ones
- home-directory paths (macOS, Linux and Windows)
- private keys, known token formats, 32+ character hex strings, and
  assignments to names like `apiKey`, `secret`, `token` or `appid`
- any `http(s)://` URL in `web/` outside `URL_ALLOW`, keyed by path prefix.
  Online wallpapers add their hosts there; a test holds it, the catalog's
  `network` and the extension manifest together.
- image metadata in PNG, JPEG and WebP
- files over 1 MB

It also reads an optional **gitignored** `.audit-denylist`, where the owner
lists personal terms (names, hosts, employer). The public repo never contains
them, but every local commit is checked against them.

| Mode | Scans | Wired to |
|---|---|---|
| `--tree` | tracked + untracked, not ignored | `make audit`, CI |
| `--staged` | the index, i.e. exactly what is being committed | pre-commit hook, `make audit-staged` |
| `--message FILE` | the commit message (messages are public too) | commit-msg hook |
| `--history` | every blob reachable from any ref, so a leak that was committed and later deleted is still caught | pre-push hook, `make audit-history`, CI |

- File paths are checked as well as contents.
- Findings are **redacted** (`abc…(32)`), because CI logs are public.
- A false positive is allowed with `audit-allow: <why>` on the line or
  the line above, so every exception is visible in review.
- `make hooks` sets `core.hooksPath` to the tracked `.githooks/`.

### 7.3 Third-party content

`THIRD_PARTY.md` lists everything that isn't ours, with its licence. The
decisions behind it:

- **Art is drawn in code** wherever it can be. Anything else needs a clear
  licence and a line there.
- **Neko:** the homepage's 79 sprite themes (20 MB) were not imported. They
  came from an MIT repo that credits nobody for the sprites, which trace
  back to decades of skin packs, several of them trademarked characters.
  The cat is the one set of original bitmaps that is plainly public domain
  (Gotoh, Koba and Kato, via oneko), recoloured in code (§10.24).
- **Snow:** the homepage's sprites looked like xsnow's (GPL-3+), so they
  were dropped for our own.
- **Pixel Quest's text** is affectionate parody ("IT'S A SECRET TO
  EVERYBODY", Lonk, Zelderp): kept, low risk.
- **Fonts:** system fonts and emoji only; nothing to ship.
- **Data:** Natural Earth (public domain), and Kotoba's JLPT decks, which
  are CC BY-SA 4.0 and not MIT.

---

## 8. Testing

`make ci` is lint, audit, audit-history, test, `win-ci` (the Windows unit
tests, skipped without `dotnet`) and smoke. GitHub Actions runs that, and
builds and self-tests the apps in jobs of their own (§6, §10.25.15, §10.55).

- **`make lint`** (`tools/lint.mjs`): ESLint on every script for syntax and
  dead code, not style (`eslint.config.mjs`), and a parse of every JSON
  file.
- **`make audit`**: §7.2.
- **`make test`**: Node unit tests (`tools/tests/*.test.mjs`), no browser.
  They load the same classic scripts the browser runs into a Node `vm`.
  - `wp.test.mjs`: Seasonal, URL parameters, the settings merge and diff,
    renames, tiers, the governor with a fake clock, the power policy, frame
    pacing; and the rules every wallpaper must meet: its files exist, its
    schema and defaults agree (each control has a default and the reverse,
    in range, on the step grid, among the options), it has a thumbnail, its
    hosts are allowed. Also the manifests, the pinned ID and the CSP.
  - `<id>.test.mjs`: a wallpaper's pure logic.
  - `audit.test.mjs` (every rule, plus real throwaway git repos),
    `clockface.test.mjs` (§4.9), `legacy.test.mjs` (Appendix B), and
    `docs.test.mjs`: every § cited leads to one heading, and every link,
    chapter and `make` target the documents name exists.
- **`make smoke`**: headless Chrome over the DevTools protocol, against the
  real pages on `file://`, as a user opens them. All network is
  intercepted: local files load, the declared services get fixtures
  (`tools/smoke/fixtures.mjs`), and anything else fails the run, so
  "offline" is tested, not assumed. Screenshots go to `dist/smoke/`.
  `tools/smoke.mjs` runs four things:
  - **Every wallpaper** on `stage.html?w=<id>` with fresh storage. It must
    boot and draw, log no errors, **save nothing on a fresh run** (proving
    its `defaults.js` matches what the module uses) and write no storage
    outside `wp:<id>:*` (and `wp:perf:<id>`).
  - **Its own checks**, `tools/smoke/checks/<id>.mjs` if it has any: a list
    of `[name, async () => true if it passed]`, on the helpers in
    `tools/smoke/harness.mjs`. A file that also exports `localOnly` needs
    the fixtures, so the live run skips it. `node tools/smoke.mjs <id>…`
    runs just these wallpapers.
  - **The player suite** (`make smoke-player` alone), on `index.html`:
    first run, URL parameters, keys, a full cycle that leaks nothing, the
    panel and gallery, **every wallpaper's panel round trip** (all its
    controls render, and a change reaches the running wallpaper), corner
    holds with real touches, tiers, pause, idling, Auto stepping down under
    injected work, Import; and the clock overlay's (`make smoke-clock`).
  - **The extension suite**, on the built `dist/extension/` loaded
    unpacked: it has its pinned ID, takes over the new tab, and Bing works
    with fixtures served **without** CORS headers, so only
    `host_permissions` can make it work. Chrome 137+ ignores
    `--load-extension`, so `tools/chrome.mjs` uses
    `Extensions.loadUnpacked`, which answers only on the
    `--remote-debugging-pipe` transport (with
    `--enable-unsafe-extension-debugging`).

  Every page carries the extension's CSP (§5), and a violation is a logged
  error, so every suite fails on one.
- **`make smoke-live`**: the wallpapers and the player suite against a
  deployed copy (`SMOKE_URL=`, default GitHub Pages) with real network. CI
  runs it after every deploy and daily, with one retry for the CDN. A
  declared service having a bad moment isn't a failure.
- **By hand, not in CI:** `make bench` and `make android-bench` (§4.8);
  `make thumbnails` (§4.7) and `make screenshots` (the README's images),
  whose output is committed.

---

## Chapters

`§` numbers are stable names: code and docs cite them, and `make test` fails
on one that leads nowhere. A new wallpaper gets a chapter,
`docs/spec/wallpapers/<id>.md`, headed with the next free §10 number, and a
line in the second table.

| Chapter | § | About |
|---|---|---|
| [panel](docs/spec/panel.md) | §4.4 | Settings as data, the panel and the gallery |
| [performance](docs/spec/performance.md) | §4.8 | Performance tiers and the power budget |
| [clock-overlay](docs/spec/clock-overlay.md) | §4.9 | The clock overlay |
| [desktop-updates](docs/spec/desktop-updates.md) | §4.10 | How the Mac and Windows apps update themselves |
| [android](docs/spec/android.md) | §6 | The Android live wallpaper |
| [mac](docs/spec/mac.md) | §10.55 | The macOS desktop app and screen saver |
| [windows](docs/spec/windows.md) | §10.25 | The Windows desktop app and screen saver |
| [location](docs/spec/location.md) | §10.1 | The shared `location` capability |
| [inventory](docs/spec/inventory.md) | §2 | The wallpapers with no chapter of their own, and who shares whose code |
| [ideas](docs/spec/ideas.md) | §10 | Ideas not built, and the rules the §10 designs share |
| [open-questions](docs/spec/open-questions.md) | – | Questions waiting for the owner |
| [history](docs/spec/history.md) | §9 | What was decided on the way, what still waits for the owner, and moving from the old homepage (Appendix B) |

Wallpapers with a chapter of their own (the rest are in
[inventory](docs/spec/inventory.md)):

| Wallpaper | § |
|---|---|
| [bing](docs/spec/wallpapers/bing.md) | §4.6 |
| [weather](docs/spec/wallpapers/weather.md) | §10.2 |
| [world-clock](docs/spec/wallpapers/world-clock.md) | §10.3 |
| [harmonograph](docs/spec/wallpapers/harmonograph.md) | §10.6 |
| [girih](docs/spec/wallpapers/girih.md) | §10.7 |
| [stained-glass](docs/spec/wallpapers/stained-glass.md) | §10.8 |
| [pixel-room](docs/spec/wallpapers/pixel-room.md) | §10.9 |
| [synthwave](docs/spec/wallpapers/synthwave.md) | §10.10 |
| [zen-garden](docs/spec/wallpapers/zen-garden.md) | §10.11 |
| [koi-pond](docs/spec/wallpapers/koi-pond.md) | §10.12 |
| [murmuration](docs/spec/wallpapers/murmuration.md) | §10.13 |
| [lanterns](docs/spec/wallpapers/lanterns.md) | §10.14 |
| [rainy-window](docs/spec/wallpapers/rainy-window.md) | §10.15 |
| [night-train](docs/spec/wallpapers/night-train.md) | §10.16 |
| [fireworks](docs/spec/wallpapers/fireworks.md) | §10.17 |
| [lighthouse](docs/spec/wallpapers/lighthouse.md) | §10.18 |
| [wiki-pond](docs/spec/wallpapers/wiki-pond.md) | §10.19 |
| [satellites](docs/spec/wallpapers/satellites.md) | §10.20 |
| [jellyfin](docs/spec/wallpapers/jellyfin.md) | §10.21 |
| [harvest](docs/spec/wallpapers/harvest.md) | §10.22 |
| [fireplace](docs/spec/wallpapers/fireplace.md) | §10.23 |
| [neko](docs/spec/wallpapers/neko.md) | §10.24 |
| [orrery](docs/spec/wallpapers/orrery.md) | §10.26 |
| [cat-ornament](docs/spec/wallpapers/cat-ornament.md) | §10.27 |
| [last-bulb](docs/spec/wallpapers/last-bulb.md) | §10.28 |
| [frost](docs/spec/wallpapers/frost.md) | §10.29 |
| [small-christmas](docs/spec/wallpapers/small-christmas.md) | §10.30 |
| [sky-island](docs/spec/wallpapers/sky-island.md) | §10.31 |
| [matrix](docs/spec/wallpapers/matrix.md) | §10.32 |
| [cherry-blossoms](docs/spec/wallpapers/cherry-blossoms.md) | §10.33 |
| [ice-patrol](docs/spec/wallpapers/ice-patrol.md) | §10.34 |
| [sumo](docs/spec/wallpapers/sumo.md) | §10.35 |
| [pocket-hockey](docs/spec/wallpapers/pocket-hockey.md) | §10.36 |
| [baseball](docs/spec/wallpapers/baseball.md) | §10.37 |
| [wayfarer](docs/spec/wallpapers/wayfarer.md) | §10.38 |
| [ski-run](docs/spec/wallpapers/ski-run.md) | §10.39 |
| [christmas-village](docs/spec/wallpapers/christmas-village.md) | §10.40, §10.41 |
| [torchlight](docs/spec/wallpapers/torchlight.md) | §10.42 |
| [snow-globe](docs/spec/wallpapers/snow-globe.md) | §10.43 |
| [reading-room](docs/spec/wallpapers/reading-room.md) | §10.44 |
| [humbug-lane](docs/spec/wallpapers/humbug-lane.md) | §10.45 |
| [kotoba](docs/spec/wallpapers/kotoba.md) | §10.46 |
| [bokeh-christmas](docs/spec/wallpapers/bokeh-christmas.md) | §10.47 |
| [lone-tree](docs/spec/wallpapers/lone-tree.md) | §10.48 |
| [impawsible-tower](docs/spec/wallpapers/impawsible-tower.md) | §10.49 |
| [nine-lives-run](docs/spec/wallpapers/nine-lives-run.md) | §10.50 |
| [first-light](docs/spec/wallpapers/first-light.md) | §10.51 |
| [ice-lanterns](docs/spec/wallpapers/ice-lanterns.md) | §10.52 |
| [aurora-cabin](docs/spec/wallpapers/aurora-cabin.md) | §10.53 |
| [flip-clock](docs/spec/wallpapers/flip-clock.md) | §10.54 |
| [gravity-sucks](docs/spec/wallpapers/gravity-sucks.md) | §10.56 |
| [flurry](docs/spec/wallpapers/flurry.md) | §10.57 |
| [sky-kitchen](docs/spec/wallpapers/sky-kitchen.md) | §10.58 |
| [fuzzball-alert](docs/spec/wallpapers/fuzzball-alert.md) | §10.59 |
| [starship-patrol](docs/spec/wallpapers/starship-patrol.md) | §10.60 |
| [fringe-patrol](docs/spec/wallpapers/fringe-patrol.md) | §10.61 |
