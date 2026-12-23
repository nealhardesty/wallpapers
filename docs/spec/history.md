## 9. History

What was decided while the project was built, where the reason still
matters, and what is still waiting for the owner. The full task lists, with
each task's done-check, are in git (`git show v0.39.0:SPEC.md`, §9).
Comments that say "task 8.5" or "Phase 9" mean those lists; the checks
themselves are now unit tests and smoke checks.

### Still waiting for the owner

- **0.2** Revoke the old homepage's third-party weather API key: it is in
  that repo's history (§7.1).
- **6.2, 6.4a** Run `make android-bench` on a real phone, and record frame
  rate, CPU and mAh per hour in §4.8. Everything so far was measured on an
  emulator or a throttled desktop.
- **7.2** Switch over from the old homepage: save its settings with the
  README's console snippet, turn its extension off, load this one, Import
  the file, and archive the private repo once nothing is missed.
- **Phase 8** Try touch, home-screen swipes, location and Jellyfin by hand on a
  real phone.
- **Windows** The by-hand passes (§10.25.16) and the two-monitor pass, W6.

### Phases

| Phase | When | What |
|---|---|---|
| 1 Safety net | 2026-10-22 | The Makefile, `make audit` and its hooks, CI: all before any code landed, because the source repo's history is private |
| 2 Import | 2026-10-22 | 16 wallpaper modules and Bing, byte for byte from one commit, then made to stand alone |
| 3 Core | 2026-10-22 | The player, the stage, `defaults.js`, Seasonal, URL parameters, tiers |
| 4 Panel | 2026-10-22 | Schemas, the panel, keys, Neko and Bing redone, thumbnails |
| 5 Chrome and hosting | 2026-10-22 | The extension, GitHub Pages |
| 6 Performance and Android | 2026-10-22 | Auto's governor, a tiered pass over every wallpaper, `make bench`, the Android app |
| 7 The old homepage | 2026-10-23 | Parity checked, Import built (Appendix B) |
| 8 New wallpapers | 2026-10-22 | Fifteen, the owner's picks from a brainstorm: §10.6 (task 8.1) to §10.20 (8.15), in order; `host.now()` (8.0) and `location` came with them |
| 9 Jellyfin | 2026-10-23 | §10.21: the first wallpaper with a server the user chooses, and with a `<video>` |
| 10 Clock overlay | 2026-10-28 | §4.9 |
| 11 Harvest Valley | 2026-10-28 | §10.22; from here on, each wallpaper is one request with its own chapter |
| macOS | 2026-10-28 | §10.55 |
| Windows | from 2026-11-02 | §10.25 |

### Decisions worth keeping

- **A stage iframe instead of wrapping each module** (Phase 3). The plan had
  been to give every module a wrapper, a lifecycle and leak fixes. A dropped
  iframe takes every global, listener and loop with it (§4.1).
- **The homepage's standalone presets won** where they differed from its own
  defaults, since the standalone page is now the main host. They are the
  `defaults.js` values of snow, leaves, fireplace, fishtank, halloween,
  advent and quest.
- **The two standalone forks** (`snow.html`, `leaves.html`) were diffed and
  dropped. The one improvement in them, rebuilding the snow banks on a
  resize, was merged so that it stretches them instead of clearing them.
- **Settings became data** (Phase 4). A one-off tool opened each legacy
  dialog in headless Chrome and matched every control to its config key by
  changing one at a time. It found 26 values the dialogs never exposed, now
  under Advanced, and five sliders whose step couldn't hold the real
  default, so Apply had been silently rounding it: hence the test that
  defaults sit on the step grid.
- **Text from the network is text.** Bing's overlay had put its JSON into
  `innerHTML`; it was rebuilt with `textContent` on the way in.
- **A body background covers every `z-index: -1` canvas,** so only the root
  element is painted (`theme.css`).
- **Render scale is a pixel ratio, not a zoom** (Phase 6). The first version
  laid the stage out smaller and scaled the iframe up, which zoomed
  everything sized in CSS px (§4.8).
- **Android renders through a VirtualDisplay** (spike A0, §6.1).
- **A pinned extension ID** (Phase 7), so settings survive a reinstall (§5).
- **Jellyfin needed no extension permission** (spike 9.0): its CORS answers
  every origin, so the planned `optional_host_permissions` was dropped, and
  a test keeps it out. What Android and macOS needed instead is in §10.21.

---

## Appendix B: moving from the old homepage

Every wallpaper, setting and key of the homepage was checked against this
repo at the homepage's last commit (2026-10-23). What it kept that has no
place here: links, search and the status bar. Its weather and clocks came
back as wallpapers (§10.2, §10.3).

**Settings.** It kept 301 of them in 18 stored configs. All but 13 carried
over as they were at the time: Neko's `theme` became `coat`, and 12 were
retired (`statusBarHeight` ×8 for host insets, `quality` ×2 for the Auto
governor, quest's `dim`, neko's `enableSounds`). Rebuilding Matrix (§10.32)
and Cherry Blossoms (§10.33) retired a few more. `WP.LEGACY.GONE` in
`core/legacy.js` gives the reason for each, and `legacy.test.mjs` fails if a
homepage setting is neither a setting now nor explained there.

**Import** (`core/legacy.js`, loaded only then): the README's console
snippet saves the old wallpaper keys (never the links) as
`{ app: 'homepage', localStorage }`. Import recognises the shape and:

- keeps only values that differ from the homepage's own defaults, since
  its dialogs saved every value on Apply, and lays them over today's
  defaults. The legacy defaults were read by running each module as
  imported in headless Chrome; snow's are the homepage's Reset values;
- fits each value to today's control (numbers clamped and snapped to the
  step; options, toggles and colours must be valid) and skips the rest,
  logging which;
- ignores a config with another `configVersion`, as the homepage did;
- maps neko's sprite themes to coats, `wallpaperPreference` to
  `wp:current`, and advent's `adventCelebrated` and `adventLastSeen` to
  its `wp:advent:*` state; prefers the homepage's quest over the
  standalone page's;
- reloads, then says what came over ("From the old homepage: 3 changed
  settings, for Fish Tank and Snow. Your wallpaper, Fish Tank, is back.").

Tested by unit tests and end to end: the smoke test feeds a dump through
the panel's real file input.
