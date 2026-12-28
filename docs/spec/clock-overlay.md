### 4.9 Clock overlay (owner idea)

A time and date drawn over whatever wallpaper is showing, with an optional
smaller second clock for another timezone. **Off by default**, everywhere.

**Decided (owner, 2026-10-28):**

1. **A global overlay owned by the player, not a wallpaper.** It sits over
   every wallpaper, survives crossfades, and no wallpaper's code changes.
2. **Every host gets it**, Android included, and it is off by default on
   all of them.
3. **System fonts only** for now (§7.3: nothing to ship, no licence line).
4. **Adaptive colour** is one of the colour modes.
5. **The macOS saver's own *Show a Clock* stays separate** (§10.55). This
   overlay is web code and knows nothing of it; see Open questions for the
   one place they meet.
6. **A quiet panel.** One collapsed section, a single row until the clock
   is ticked on, and everything else behind sub-sections that are collapsed
   too, plus looks (presets) so most people never open them.

#### Where it lives

- **Files:** `core/clockface.js` (pure, no DOM: formats, zones, motion,
  colour, `sanitize`), `clockface-settings.js` (the defaults and the schema,
  registered as `WP.defaults('clock', …)` and `WP.schema('clock', …)` in the
  same format as a wallpaper's, so the panel, merge, diff and the
  schema-agrees-with-defaults test all apply), `clockface-view.js` (the
  element, motion, sampling, and the panel's section) and `clockface.css`.
- **Loaded on demand** (`WP.loadClock()` in the player): when the clock is
  on or `?clock=` asks for it, when `K` is pressed, and when the panel first
  opens. A page with the clock off never fetches them (a smoke check proves
  it).
- The namespace is `WP.clockface`: `WP.clock` already means the `host.now()`
  time source (`core/wp.js`), which the overlay reuses:
  `WP.clock(params.date)`, so `?date=2026-12-31T23:59:50` works here as it
  does in the stages.
- One `<div id="clock">` in `index.html`, above the stage iframes and below
  the panel, its gear and the toast. `pointer-events: none`, never
  selectable, so it can't get in the way of a click. It is built once and
  **reused across wallpaper switches**: no remount, no flicker.
- The decisions are functions Node can test:
  `WP.clockface.format(date, config, { locale }) → { time, grid, sub,
  second }`, `nextChange` (when to redraw), and motion as pure functions of
  a place and a time (`bounceStart`, `bounceLeg`, `bounceAt`, `driftPoint`,
  `driftFrames`, `stepFollow`, `pickCell`, `cellPoint`).
- **Stage messages:** `sample` and `track` from the player; `luma` and
  `pointer` back. `stats` carries the stage's `tier`, which is how the clock
  knows to give Low a tint instead of glass. The stage forwards `K`.
- Settings live under **`wp:clock`** (`configVersion: 1`, only what differs
  from the defaults is stored). Export and Import carry it like every `wp:`
  key, and the Mac app's `SaverSync` mirrors it, so the live desktop wallpaper
  shows the same clock.
- Styles are set through the CSSOM (`style.setProperty`), never `style="…"`
  attributes or inline `<style>`: the extension's CSP forbids them (§1).
- No network, no storage outside `wp:clock`, no new permission.

#### The panel

A collapsed row after the gallery, above the wallpaper's own settings (so
it's found without scrolling past a long list). Its summary line shows the
state, so you can see what's on without opening it.

```
 off, closed                 off, open                    on, open
┌───────────────────────┐   ┌───────────────────────┐   ┌─────────────────────────────┐
│ 🕐 Clock · off      ⌄ │   │ 🕐 Clock · off      ⌃ │   │ 🕐 Clock · Digital · Drift ⌃│
└───────────────────────┘   │ Show a clock      [ ] │   │ Show a clock            [✓] │
                            └───────────────────────┘   │ Look      [Minimal      ▾] │
                                                        │ Time      [Digital      ▾] │
                                                        │ Date      [Wed, Oct 28  ▾] │
                                                        │ Position  [Drift        ▾] │
                                                        │ Size      ━━━━●━━━━━━    7 │
                                                        │ Colour    [Adaptive     ▾] │
                                                        │ 🕰️ Format                 ⌄ │
                                                        │ 🌍 Second clock           ⌄ │
                                                        │ 🎨 Style                  ⌄ │
                                                        │ 🧭 Position               ⌄ │
                                                        │ ⚙️ Advanced               ⌄ │
                                                        └─────────────────────────────┘
```

Rules that keep it small:

- Off means **one row**. Nothing else is in the DOM.
- On, the main block is the switch and seven rows. Everything else is in a
  sub-section that is collapsed (`details`, like Advanced) and has a one-line
  summary of its current values ("Format · 24h · seconds").
- Each control has `when(config)`, so a control appears only while it
  matters: the second colour only for Gradient, the shadow colour only when
  there is a shadow, the plate's opacity only with a plate, Teleport's
  interval only for Teleport, and the whole *Second clock* body only once
  *Add a second clock* is ticked.
- **Looks first.** *Look* is a preset menu: Minimal, Neon, Terminal,
  Newsprint, Frosted, Retro LCD, Sunset, Blueprint, plus Custom. A look is a
  patch over the Style settings (font, weight, colour mode, effect, outline,
  plate); picking it sets them all at once. It is **derived, not stored**:
  the menu shows whichever look the current values match, else *Custom*, so
  editing any style control flips it to Custom, and there's no state to
  drift. The changed-dot and click-to-reset (§4.4) work per control as usual.
- What the clock's schema uses that wallpapers' rarely do (all in
  `core/settings.js`): a **group** may have `collapsed`, `when(config)` and a
  `summary(config)` hint for its title; a `multi` may be `empty`; a select's
  options may carry a third item, the font to show them in; and a control may
  be `derived`, with no default of its own. The look menu is an ordinary
  `select` with `get` and `set` accessors, so it needed no control type of
  its own.
- A *Put the clock back* link inside the section (two clicks, like Reset), so
  resetting a wallpaper never touches the clock and vice versa.
- Nothing here appears in a wallpaper's own schema. The smoke test that
  drives every wallpaper's panel also drives this one.

#### Settings

Keys are flat, like wallpapers'. Defaults are inert: with `enabled: false`
nothing else matters, and nothing is drawn.

**Main block**

| Key | Control | Default | Notes |
|---|---|---|---|
| `enabled` | toggle | `false` | |
| `preset` | select | *derived* | *Look*; not stored (above) |
| `style` | select | `digital` | how the time is written: see *Time styles* |
| `date` | select | `medium` | `none`, `weekday` (*Wednesday*), `short` (*Oct 28*), `medium` (*Wed, Oct 28*), `long` (*Wednesday, October 28*), `numeric` (*10/28/2026*, by locale), `iso` (*2026-10-28*) |
| `motion` | select | `static` | `static`, `drift`, `bounce`, `teleport`, `follow`; see *Position and motion* |
| `size` | range | `7` | % of the short side (CSS `vmin`), 2–30, step 0.5. Scales with the screen, so the same setting suits a phone and a desktop |
| `colorMode` | select | `solid` | `solid`, `adaptive`, `gradient`, `daylight`, `drift` (hue), `invert`; see *Colour* |
| `color` | color | `#ffffff` | shown for `solid` and `gradient` (where it starts) |

**🕰️ Format**

| Key | Control | Default | Notes |
|---|---|---|---|
| `hour12` | select | `auto` | `auto` (the browser's locale), `12`, `24` |
| `seconds` | toggle | `false` | on battery saver the seconds hide themselves (see *Cost*) |
| `meridiem` | select | `upper` | `PM`, `pm`, `P`, none; only for `digital`, and not with 24-hour |
| `pad` | toggle | `false` | leading zero on the hour (`digital`) |
| `blink` | toggle | `false` | the colon blinks (`digital`, `roman`); never with reduced motion or on battery saver |
| `extras` | multi | `[]` | chips appended to the date line, joined with ` · `: `zone` (*EST*), `offset` (*UTC−5*), `week` (*W44*), `dayOfYear` (*Day 301*), `quarter` (*Q4*), `daysLeft` (*64 days left*), `moon` (a phase emoji, from the date alone), `epoch` (the Unix time, for the nerds) |
| `dateCase` | select | `normal` | `normal`, `upper`, `lower` |
| `zone` | select | `local` | `local`, or any IANA zone from `Intl.supportedValuesOf('timeZone')`. Where that is missing, a short list of common zones |

Month and weekday names follow the browser's language. *Words*, *Roman* and
the extras' English abbreviations don't, and the panel says so.

**🌍 Second clock** (all `when: secondOn`, which is ticked first)

| Key | Control | Default | Notes |
|---|---|---|---|
| `secondOn` | toggle | `false` | "Add a second clock" |
| `secondZone` | select | `UTC` | same list as `zone` |
| `secondLabel` | select | `auto` | `auto` (the city from the zone id, *New York*; *UTC* for UTC), `offset` (*UTC+9*), `none` |
| `secondScale` | range | `0.5` | 0.3–1, step 0.05, × the main clock's size |
| `secondPlace` | select | `below` | `below` or `beside` the main clock; it always travels with it |
| `secondDay` | toggle | `true` | adds *tomorrow* or *yesterday* when its date differs from the main clock's, and *+2 days* or *−2 days* for the one pair of zones (+14 and −11) that can be two days apart |

It is always digital, whatever the main style (a second *Roman* clock is not
useful), and follows the main clock's 12/24-hour setting. No seconds, and at
78% of the main clock's opacity, so it reads as secondary. With *beside* it
sits next to the time and date together. A *world clock* with many zones is
§10.3; this is only a second zone.

**🎨 Style**

| Key | Control | Default | Notes |
|---|---|---|---|
| `font` | select | `system` | see *Fonts*; the menu shows each option in its own face |
| `fontCustom` | text | `""` | `when: font = 'custom'`: a font the user has installed. Taken as a family name only: anything but letters, digits, spaces, hyphens and dots is dropped, 60 characters at most |
| `weight` | range | `300` | 100–900, step 100; the browser picks the nearest the font has |
| `spacing` | range | `0` | letter spacing, −0.05 to 0.3 em, step 0.01 |
| `opacity` | range | `0.9` | 0.2–1, step 0.05, shown as % |
| `color2` | color | `#7dd3fc` | `when: gradient` |
| `lightColor`, `darkColor` | color | `#ffffff`, `#111111` | `when: colorMode ∈ {adaptive, invert}`: the two colours Adaptive chooses between (and Invert, on Low) |
| `effect` | select | `soft` | `none`, `soft` shadow, `hard` shadow, `long` shadow (a stacked 45° tail), `glow` (the text colour, blurred), `neon` (glow + a thin bright core) |
| `effectColor` | color | `#000000` | `when: effect ∈ {soft, hard, long}`; glow and neon use the text colour |
| `effectSize` | range | `3` | 0–10, step 0.5, × 0.012 em, so it scales with the clock |
| `outline` | range | `0` | stroke width, 0–6, step 0.5, × 0.03 em |
| `outlineColor` | color | `#000000` | `when: outline > 0` |
| `plate` | select | `none` | a backing shape for busy wallpapers: `none`, `tint` (translucent), `glass` (frosted blur), `line` (an outline only) |
| `plateColor`, `plateOpacity` | color, range | `#000000`, `0.35` | the colour with any plate, the opacity for `tint` and `glass`; 0–0.8, step 0.05 |

**🧭 Position** (`when` is the mode that uses each control)

| Key | Control | Default | Used by | Notes |
|---|---|---|---|---|
| `anchor` | select | `bottom-left` | static | the nine places, plus `custom` |
| `x`, `y` | range | `0.08`, `0.92` | static, `custom` | *Across* and *Down*: where the clock's centre sits, as fractions of the screen, 0–1, step 0.01. Dragging (below) sets them too |
| `margin` | range | `4` | static | % of the short side, 0–20, step 1 |
| `speed` | range | `1` | drift, bounce, follow | 0.2–3, step 0.1, × |
| `path` | select | `wander` | drift | `wander`, `orbit`, `figure8` |
| `bounceHue` | toggle | `false` | bounce | a new hue on every wall hit |
| `bounceFlash` | toggle | `true` | bounce | a brief pulse when it hits a corner exactly |
| `teleportEvery` | select | `minute` | teleport | `10`, `30`, `60`, `300`, `900` seconds, or `minute` (the instant the minute changes) |
| `teleportFade` | select | `fade` | teleport | `fade` or `instant` |

**⚙️ Advanced**

| Key | Control | Default | Notes |
|---|---|---|---|
| `align` | select | `auto` | text alignment of the lines: `auto` (follows the anchor), `left`, `center`, `right` |
| `shy` | toggle | `false` | fade to 15% while the pointer is within 1.5 clock-heights; touch ignores it |
| `nightMode` | select | `off` | `off`, `dim` (to 30%), `hide`, between `nightFrom` and `nightTo` |
| `nightFrom`, `nightTo` | text | `22:00`, `06:00` | `HH:MM`, 24-hour, in the main clock's zone; a bad value falls back to the default |
| `hideOn` | multi | `[]` | wallpapers to stay hidden over (options come from the catalog) |

#### Time styles

All of them come from the time in the chosen zone. None needs a location.

| `style` | Looks like | Notes |
|---|---|---|
| `digital` | `10:42 PM` | `Intl.DateTimeFormat`, so locale, 12/24 and DST are right for free; tabular figures, so the width doesn't jitter as digits change |
| `words` | *quarter to eleven* | five-minute steps, "noon" and "midnight", English only. Updates every 5 min |
| `roman` | `XXII:XLII` | follows 12/24. A zero is `N` (*nulla*, the medieval way), so midnight is `XII:N` in 12-hour and `N:N` in 24 |
| `binary` | a grid of lamps | BCD, one column per digit (H tens and units, M tens and units, with seconds if on), the classic binary clock. Drawn as dots in the clock's colour, so the font doesn't matter |
| `hex` | `7F3A` | the day as a 16-bit number (one tick is 1.32 s). A hexadecimal clock, in the old sense. Zone-aware. Redraws on its own tick |
| `beats` | `@812` | Swatch Internet Time: 1000 .beats a day, from UTC+1, with no zones. It ignores `zone`, and the panel says so; centibeats (`@812.34`) with seconds on |

Every style also feeds the date line and extras; only the time line changes.

#### Fonts

A curated list of **system stacks**. Each lists a face for macOS and iOS,
Windows, Android and Linux in turn, so every option draws something sensible
on every host, and the last entry is a generic family. Nothing is bundled.

| `font` | Stack, roughly | Feel |
|---|---|---|
| `system` | `ui-sans-serif`, SF Pro, Segoe UI, Roboto | clean |
| `rounded` | `ui-rounded`, SF Rounded, then the system sans | friendly |
| `serif` | `ui-serif`, Iowan Old Style, Georgia, Cambria | editorial |
| `didone` | Didot, Bodoni 72, then the serif stack | fashion |
| `slab` | Rockwell, Georgia, then the serif stack | newsprint |
| `condensed` | Arial Narrow, Avenir Next Condensed, Roboto Condensed | tall |
| `humanist` | Optima, Candara, Gill Sans, Trebuchet MS | calm |
| `mono` | `ui-monospace`, SF Mono, Menlo, Consolas, Roboto Mono | terminal |
| `typewriter` | American Typewriter, Courier New | warm |
| `hand` | Bradley Hand, Segoe Print, Comic Sans MS, `cursive` | casual |
| `custom` | the family in `fontCustom`, then the system stack | the user's own |

A stack that no installed font can satisfy falls through to the last
entry. Weight 200 on a font with one weight is simply the regular weight, and
the panel's menu shows each option in its own face, so what you see is what
you'll get on that device. `fontCustom` is a name typed on this device, never
shipped.

#### Colour

| `colorMode` | Behaviour |
|---|---|
| `solid` | `color` |
| `gradient` | `color` to `color2`, 135°, through `background-clip: text` (shadow and outline are drawn by a `drop-shadow` on the wrapper instead of `text-shadow`, because a shadow under transparent text shows through it) |
| `adaptive` | `lightColor` over dark scenes, `darkColor` over light ones: see below |
| `daylight` | follows the clock, with no location: amber at dawn, white by day, orange-rose at dusk, a dim blue at night, blended between them, recomputed once a minute |
| `drift` | one slow turn round the hue wheel every 10 minutes, at a fixed saturation and lightness chosen to stay readable |
| `invert` | `mix-blend-mode: difference`: the text is the negative of whatever is behind it, with no sampling. Striking, poor on mid-grey. A Medium-tier effect (see *Cost*) |

**Adaptive** needs to know how bright the wallpaper is *where the clock is*.
The player can't read the stage's pixels (its frame can be cross-origin, §4.1),
so the stage does the measuring:

- The player posts `sample { x, y, w, h }` (fractions of the screen: the
  clock's box) to the stage every 2 s while the mode is `adaptive`, the clock
  is shown and the page is visible, and once straight after `ready`, after a
  wallpaper switch and after a teleport. The stage ignores asks less than
  500 ms apart.
- The stage draws its visible canvases (and any same-origin `<img>` or
  `<video>`) that cover at least half the screen, in z-order, into an 8×8
  offscreen canvas, that rectangle only, reads those 64 pixels, and replies
  `luma { value }`: the mean relative luminance (WCAG formula), 0 to 1. It
  is the core's only readback, and it is tiny and slow. §4.8 bans a
  *per-frame* `getImageData`; this is 64 pixels every 2 s.
- A tainted canvas (a cross-origin photo or video) throws; the stage catches
  it and replies `luma { value: null }`. The clock then keeps its last colour,
  or `lightColor` with the soft shadow forced on if it has none, and never
  errors.
- **Hysteresis:** switch to `darkColor` above 0.62 and to `lightColor` below
  0.45, so a wallpaper hovering near 0.5 doesn't flicker (the first reading
  splits at 0.5). The colour eases over 800 ms (a CSS transition, so no
  per-frame work).
- The decision is a pure function (`WP.clockface.pick(previous, luma)`), so
  Node tests it. Moving modes sample the box where the clock *is* now, so it
  re-evaluates as it crosses a bright and a dark patch.
- A strong shadow or outline is the other way to stay readable on a busy
  wallpaper; the *Neon* and *Frosted* looks use them.

#### Position and motion

The overlay lives in the player, whose `requestAnimationFrame` isn't the
stage's, so the stage's pacer doesn't throttle it, and a frame loop there
would cost a main-thread frame every time. So **nothing moves by frames**:
movement is applied with `transform` only, never `left` or `top`, and it runs
as Web Animations on the compositor. A bounce is a straight line between two
wall hits, so each leg is one animation (`C.bounceLeg`, pure, finds the next
wall exactly); a drift is twenty seconds of its path sampled once a second as
keyframes. The page does nothing between legs: JS runs at a wall hit or every
twenty seconds. Only Follow needs frames, while it catches up with a mouse,
at the tier's fps cap with the 100 ms `dt` clamp, and it stops asking once it
has arrived. The clock stays inside the screen minus `insets` (on Android,
the 48 px gesture bar); when a text change moves the bounds, a running leg
carries on from where it is, with the same heading.

- **Static.** A nine-place `anchor` and a `margin`. **While the panel is
  open you can drag the clock to where you want it**; it switches to
  `custom` and stores `x`, `y`. This is the only time the clock takes the
  pointer, and a touch drag works too (the panel's own page, where Android's
  swipes aren't an issue). No loop, and no frames.
- **Drift.** A slow wander across the whole screen. `wander` is two
  incommensurate sines (never quite repeats), `orbit` is a lazy ellipse round
  the centre (150 s), `figure8` a Lissajous 1:2 (140 s). About one screen
  width a minute at speed 1. The OLED-friendly choice: no pixel stays lit for
  long.
- **Bounce.** The classic: a straight line at a random angle (never within
  15° of an axis, so it doesn't crawl along a wall), reflecting off the edges
  of the safe area. `bounceHue` shifts the hue on each hit; `bounceFlash`
  pulses when it lands within 24 px of a corner. At speed 1 it covers 7.5%
  of the screen's short side a second.
- **Teleport.** It stays still, then jumps to somewhere else, on a timer
  or on the minute. The new spot is chosen from a 3×3 grid of cells **other
  than the last one**, with some jitter inside the cell, and never partly
  off-screen. `fade` takes it out in about 300 ms, moves it while invisible
  and brings it back; `instant` just moves it. Its seeding is
  `Math.random`, since it isn't a scene that must replay.
- **Follow.** A companion that eases after the pointer, parked off to its
  lower right so it's never under the cursor, and drifting back to its
  anchor when the pointer leaves the window. Mouse and pen only; with touch
  it stays at the anchor. Desktop browsers and the Chrome new tab are what
  it's for.
- **Shy** (Advanced, any mode): fades out while the pointer is within about
  1.5 clock-heights of it, and back after it leaves.
- **Reduced motion** (`prefers-reduced-motion`): drift, bounce and follow
  turn into Static at the anchor; teleport becomes *instant* with no fade;
  the colon stops blinking; colour transitions are immediate.
- **Hidden** (`document.hidden`, or the power policy's `pause`): all loops
  and animations stop and the clock stops redrawing; it catches up from
  `host.now()` on return, so it is never stale.

#### Cost

It's a small piece of DOM text, so it is nearly free, and every part of the
spec has a stated price:

- **Redraw** only when the text changes, from a `setTimeout` aligned to the
  next minute (or second, with seconds on, or the 1.32 s tick for `hex`).
  Nothing is drawn per frame. A static clock without seconds wakes the page
  once a minute.
- **Seconds wake the compositor** once a second, even over a wallpaper that
  is idle (`host.idleUntil`, §4.8). Not free on a phone. So on battery
  saver, or whenever the power policy's `ceiling` is Low, the clock hides
  its seconds, and drift, bounce and follow turn Static (teleport carries
  on). The panel says so only in the help under *Seconds*. Restored when the
  signal clears.
- **Glass and Invert are blends over a moving picture**: the compositor
  re-does them every frame the wallpaper draws. They are therefore effects
  with a Medium floor (§4.8): on Low, `glass` becomes `tint` and `invert`
  becomes the *adaptive* mode's two colours. `prefers-reduced-transparency`
  turns `glass` into `tint` as well, on any tier.
- **Layout** is measured once per text change and per resize, with tabular
  figures so a change of digit doesn't change the box.
- **Budget:** a bouncing clock with seconds and a second zone adds under 2%
  busy on Low and under 1% on Medium in `make bench` (`make bench-clock`:
  about +0.3% on both, at 4× slower CPU), and a static one without
  seconds adds nothing measurable, since the page is idle. (Moving the box from
  a frame loop cost about 3%, ten times the legs on the compositor.)
- **No effect on the stage:** the stage doesn't know the clock exists, except
  for the 64-pixel adaptive sample.

#### Edge cases

- A stored zone that `Intl` doesn't know (a typo, an old browser) goes back
  to the setting's default without a word (`sanitize`). It never throws.
- Daylight-saving gaps and repeats come from `Intl` and are tested on the
  actual transition instants.
- The two clocks' dates can differ (UTC against a zone fourteen hours
  ahead); `secondDay` says how.
- A huge `size` is clamped so the whole clock still fits the safe area, and
  shrinks to fit on a narrow phone, with the second clock stacked below.
- `?thumb=1` and the thumbnail run never show it; neither does a stage
  opened directly (`stage.html`), which has no player.
- Printing, copy and select do nothing: it isn't text anyone can select.
- With `enabled` false the overlay isn't in the DOM, and the sample message
  is never posted.

#### Tests

- **Unit** (`tools/tests/clockface.test.mjs`, Node, no browser, injected
  clock): every style at midnight, noon and the edges; dates and extras at
  the year's ends; zones across real DST transitions, two-day-apart zones and
  a zone `Intl` doesn't know; font names and tampered storage; the motion
  maths (never outside the box, the same path at any frame rate, never the
  same teleport cell twice running); adaptive hysteresis; the schema against
  the defaults, and each look against its own patch; and that no wallpaper
  declares `K`.
- **Smoke** (`tools/smoke/clock.mjs`, part of the player suite; `make
  smoke-clock` runs just it): off by default, with no scripts fetched and
  nothing stored; `?clock=` over the stored setting; the date rolling over;
  the second zone; `K`; the panel's section; every motion staying on screen;
  one element across wallpaper switches; reduced motion and pause; a tint
  for glass on Low; battery saver; one flip for a changed `luma`; night and
  `hideOn`; Android's bottom inset; dragging. It leaves
  `dist/smoke/clock-*.png` to look at. Headless Chrome reports reduced
  transparency, so the check turns that off to see glass on High.
- **Bench:** `make bench-clock` (a bouncing clock with seconds and a second
  zone, over the same wallpaper without it).
