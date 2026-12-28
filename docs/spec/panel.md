### 4.4 Settings schema and the panel

#### Settings are data

Each wallpaper has `wallpapers/<id>/settings.js`, next to its
`defaults.js`. `core/settings.js` renders it, so no wallpaper has a dialog
of its own:

```js
WP.schema('fishtank', [
    { group: '🐟 Livestock' },
    { key: 'fishCount', label: 'Fish Count', type: 'range', min: 4, max: 80, step: 1, help: '…' },
    { key: 'swimSpeed', label: 'Swim Speed', type: 'range', min: 0.3, max: 2.5, step: 0.05, unit: '×', digits: 2 },
    { key: 'population', label: 'Stocking', type: 'select', options: [['community', '🐟 Community'], …] },
    { group: '⚙️ Advanced', advanced: true },            // collapsed by default
    { key: 'waterLevel', label: 'Gap Above the Water', type: 'range', …, unit: '%', scale: 100, digits: 1 },
]);
```

- **Groups:** `advanced: true` or `collapsed: true` starts one closed,
  `when(config)` hides it, and `summary(config)` adds a hint to its title.
- **Types:**
  - `range`: `min`, `max`, `step`, shown as value × `scale` with `unit` to
    `digits` places
  - `select`: `[value, text]` options as a list, or as a function of the
    config, e.g. Quest's Look follows the chosen hero. A third item previews
    the option in that font
  - `toggle`, `multi` (chips over an array; `empty: true` allows none),
    `colors` (a palette editor, up to eight), `number`, `text`
    (`placeholder`) and `color`
- **Accessors:** `get(config)` and `set(config, value)`, e.g. advent's
  "theme for this month" inside a per-month map. `derived: true` marks a
  control worked out from others, with no default of its own. Labels may be
  functions.
- **Extras the wallpaper drives** (first for Jellyfin's sign-in). They have
  no `key`, are never saved, and render as `.setting-extra` rows:
  - `{ type: 'action', name, label, primary?, asks? }`: a button. The panel
    posts `action {name, inputs}` to the stage, which calls the manager's
    `onAction(name, inputs)`. `asks: 'localNetwork'` first asks the app
    around the page: Android 17's local network permission, from the
    settings screen, or macOS's Local Network privacy
    (`window.WallpapersApp`'s `needsLocalNetwork()`/`askLocalNetwork()`,
    answered with `WP.localNetworkAnswered(granted)`; §10.21).
  - `{ type: 'status', name }`: a line of text from the wallpaper, or a big
    code (`{ text, code }`, Quick Connect's six digits).
  - `{ type: 'input', name, label, input? }`: a field whose value goes with
    every action, then is cleared if it's a password. Never stored.
  - Any control may have `when(config, feed)`, and a select's
    `options(config, feed)` may list what the wallpaper loaded (playlists).
  - The feed is whatever the wallpaper last passed to `host.panel(feed)`;
    the player keeps it per stage and the panel re-renders on each one.
- **Tested:** unit tests hold schema and defaults together (each control a
  default and each default a control, in range, on the step grid, among the
  options); the smoke test renders every control of every panel and checks
  that a change reaches storage and then the running wallpaper.

#### How the panel applies them

The panel (`core/panel.js`, `core/panel.css`) lives in the player page, not
the stage, so it survives stage rebuilds. It reads and writes settings
directly (storage is shared) and tells the player to apply them:

- A wallpaper with `applySettings(config)` takes changes live. Any other is
  rebuilt behind a crossfade, debounced 400 ms so a slider drag rebuilds
  once.
- A stage's own `WP.settings.save` raises a `storage` event in the player
  (another document on the same storage), which the player would take for a
  change from another tab and answer with a rebuild. So a wallpaper that
  applies settings live says so (`saved {value}`, the string it wrote) and
  the player lets that one write pass. Found on Wayfarer, 2026-11-16, where
  every orbit drag and every V, T or X started a new world (§10.38).
  Wallpapers without `applySettings` are rebuilt after their own saves.
- The same `storage` events keep several tabs, and Android's settings
  screen and wallpaper, in step.

#### Look and layout

```
┌────────────────────────────────────┐
│ [▣ 🐠 Fish Tank      ⌄] ‹ ›    ×   │  ← switcher: a click opens the gallery
│     17 of 64 · all wallpapers      │
│ 🕐 Clock                   off  ⌄  │  ← the clock overlay (§4.9)
│ 🐟 Livestock                    ⌃  │
│ Stocking                           │
│ [🐟 Community                 ▾]   │
│ • Fish Count                   34  │  ← • = changed; click to reset
│ ━━━━━━━━━━━━━●━━━━━━━━━━           │
│ ⚙️ Advanced                     ⌄  │  ← collapsed
├────────────────────────────────────┤
│ Performance [Auto|Low|Medium|High] │
│ Save power on battery          [●] │
│ Reset   Export   Import            │
│ ←→ switch   ? all keys   Esc close │
└────────────────────────────────────┘
```

- Smoked glass over the live wallpaper; a right-hand drawer on desktop, a
  bottom sheet on phones. **Its accent follows the wallpaper on screen**
  (`accent` in the catalog), and each gallery tile is washed in its own.
- **The header is the switcher:** the wallpaper on screen as a card, with
  ‹ › to step and × to close. A click on the card opens the **gallery** in
  place of the settings; another goes back.
- **The gallery.** The drawer widens to 780 px (the bottom sheet grows to
  86% of the height) into a grid of every wallpaper, Seasonal first. It is
  a grid because the filmstrip it replaced (2026-11) took a long sideways
  scroll to cross, and touch had nothing else.
  - Over it, sticky: a search field (every word must match the name or id),
    🎲 *Surprise me* (any tile shown but the current one), and chips, each
    with its count for the search: All, Interactive (`interactive`), Calm
    (`motion: 'slow'`), Live data (`network`) and Easy on battery
    (`WP.costs` 1). All read from the catalog; nothing is tagged by hand.
  - Tiles carry 👆, 📡 and ⚡ badges; hovering or focusing one plays a live
    preview (§4.7).
  - Keys, through `WP.panel.key` before the player's own: typing anywhere
    goes to the search (`,`, `?`, `[` and `]` keep their meaning), arrows
    move through the grid as laid out (↓ from the search to the first
    match, ↑ from the top row back to it), Enter picks (in the search, the
    first match), and `Esc` clears the search, then goes back to the
    settings, then closes.
  - A pick goes back to the settings. The chip is kept between visits,
    unless it would hide the wallpaper on screen; the search is not.
- **The settings:** where you are, for wallpapers that need it (§10.1),
  then the groups. A dot appears next to any changed setting; clicking it
  resets that setting, and its tooltip names the default.
- **The footer:** Performance (§4.8), Reset (two clicks, no blocking
  dialog), Export and Import (all settings as JSON, e.g. to move a tuned
  setup to the phone), on Android *Set as wallpaper*, key hints (hidden on
  touch screens), and the version.
- Range sliders are `touch-action: pan-y`: a vertical swipe that starts on
  a slider scrolls the panel, only a sideways drag moves it.

#### Opening it

- `,` toggles it; `Esc` closes it. `?panel=open` (or `gallery`) opens it on
  load, as soon as the player mounts rather than when the wallpaper is
  ready, so a slow or failing wallpaper still leaves its settings reachable
  (Android's settings screen relies on it). While it's open, wallpaper keys
  are suspended.
- **With a mouse,** a ⚙︎ gear fades in when the pointer nears either
  right-hand corner, and a ⛶ button near the left-hand ones, for
  fullscreen. Android and the Windows and Mac desktops get neither (`WP.cornerButtons`):
  nothing there can click them. A page opened with `?panel=`, as the apps'
  settings windows are, does.
- **On a touch screen,** a long press in either right-hand corner opens it
  (the top can sit under Safari's status bar), and in a left-hand one goes
  fullscreen: 500 ms, within 72 px of the corner, moving less than 12 px. A
  ring under the finger (clamped on screen) fills while it holds, so a hold
  let go too soon shows that it was. Once it fires, the rest of that press
  is the hold's: holding on is harmless (a hold only opens, never closes),
  its release is no tap for the wallpaper, a context menu is refused, and
  the player swallows mouse events and clicks until 600 ms after the lift
  (8 s at most). A `pointercancel` ends a filling hold like a lift.
  - Why the swallowing (2026-12, the owner's iPad): a hold opened the panel
    and the lift closed it at once. iOS sends compatibility mouse events
    and a click after `touchend`, hit-tested where the finger was, which by
    then is the freshly opened panel's ×, inside the hot corner.
  - iOS Safari turns a long press into a text selection and callout, which
    would swallow the hold, so `theme.css` switches selection, the callout
    and the tap highlight off (text inputs excepted). To debug on a phone:
    Settings → Safari → Advanced → Web Inspector, then Develop → the device
    in desktop Safari.
  - iPhone Safari has no fullscreen API for pages (iPad does), so `f` and
    the left-hand corners toast a pointer to Add to Home Screen instead.
- **On Android's settings screen** (`panel=open`) the gear is always shown,
  10% of the height down to clear the status bar, since there is no hover
  there, so a closed panel can always be reopened.
- **Never on Android's live wallpaper itself** (`host=android` without
  `panel=`): behind the launcher, the corners are the home screen's, and a
  hold there kept opening the panel over it (2026-11). `,`, `c` and `f` do
  nothing there, and there's no first-run hint; settings are the app's own
  screen.
