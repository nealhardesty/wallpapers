### 4.8 Performance tiers and power budget

Several wallpapers are expensive: fishtank, northern lights, halloween,
fireplace, and quest with a palette. On a laptop that costs fan noise; on a
phone it costs the battery, all day, behind the home screen. So performance
is a **core service**, not a per-wallpaper afterthought. Wallpapers describe
what they can shed, and the core decides how much to shed, from the user's
choice, measured frame cost and the device's power state.

#### The three tiers

A tier is a named **budget**, not a bag of ad-hoc flags. Every wallpaper reads
the same knobs:

| Knob | Low | Medium | High | What it buys |
|---|---|---|---|---|
| `fps` cap | 20 | 30 | display rate (60–120) | Fewer frames; the biggest single battery lever |
| `renderScale` | 0.5 | 0.75 | 1.0 | Canvas backing store vs CSS pixels; the browser or compositor upscales. Fill cost falls with the square of the scale |
| `dpr` cap | 1 | 1.5 | 2 | Stops 3× phone screens tripling the pixel count |
| `density` | 0.35 | 0.65 | 1.0 | Multiplier on particle and entity counts (snowflakes, fish, bats, leaves, stars) |
| `effects` | only `low` effects | up to `medium` | all | Named expensive features each wallpaper declares (bloom, depth blur, caustics, grain…) |
| slow-motion fps | 10 | 15 | 30 | Cap for wallpapers declared `motion: 'slow'` (northern lights, mountains, starfield, clouds, weather, orrery and others), which look the same at lower rates |

Low should look **intentionally calm**, not broken: fewer, larger flakes
beat many blurry ones. Each wallpaper's Low is reviewed by eye, and the
thumbnails (§4.7) are always shot at High.

#### Modes: Auto, Low, Medium, High

A global setting (`wp:performance`) holds the mode and the Battery-aware
switch, storing only what differs from Auto and on. `?tier=` pins a tier
for one page load. There is no per-wallpaper override: the
governor's per-wallpaper memory covers the need.

- **Low / Medium / High** pin the tier.
- **Auto** (the default) is a governor (`core/perf.js`) that moves along a
  fine-grained **ladder** between a floor (Low) and a ceiling (the host's
  default, lowered by power policy). It doesn't jump between the three
  presets. Rungs, from top to bottom:

  ```
  High → density 0.85 → renderScale 0.85 → shed effects one at a time
       → Medium → density 0.5 → renderScale 0.6 → shed effects
       → Low → fps 15 → fps 10
  ```

  - **What it measures:** for each frame, the time spent inside the
    wallpaper's frame callbacks (`performance.now()` around them).
    Late frames aren't counted: the callback cost proved enough.
  - **Budget:** the callback must stay under **50%** of the frame interval
    at the current fps. That leaves room for the compositor, and on
    Android for the surface copy.
  - **Step down:** when p90 is over budget for 2 s.
  - **Step up:** one rung, after 20 s with p90 under 25%. If a step up fails
    within 5 s, that rung is locked out for 5 minutes, so it never flaps.
  - **Memory:** the settled rung is remembered per wallpaper per device
    (`wp:perf:<id>`), so the next start begins there instead of at the top.
    No janky first second on every new tab.
  - **Rungs in code:** `WP.ladder(entry, policy)` makes them, each a full
    quality with a label ("High, fewer", "Medium, no bloom", "Low, 10 fps");
    `WP.Governor` steps along them; `WP.GOVERNOR` holds the thresholds. The
    memory is the label of the rung it settled on. Unit tests drive it with
    a fake clock.

#### Power policy: lowering the ceiling

Signals lower the ceiling Auto works under, and override a pinned tier when
they are stricter. "Battery-aware" can be switched off in the panel.

| Signal | Web source | Android source | Effect |
|---|---|---|---|
| Not visible | `visibilitychange` | `Engine.onVisibilityChanged(false)` | **Pause**: no frames, no timers |
| Battery saver on | — | `PowerManager.isPowerSaveMode()` + `ACTION_POWER_SAVE_MODE_CHANGED` | Ceiling Low, fps 15 |
| On battery, under 20% | `navigator.getBattery()` (Chrome on laptops) | `BatteryManager` sticky intent | Ceiling Low |
| On battery | same | same | Ceiling Medium |
| Charging | same | same | The user's choice stands |
| Thermal: moderate | — | `PowerManager.getCurrentThermalStatus()` + listener (API 29+; ignored on 26–28) | One tier lower |
| Thermal: severe and above | — | same | Low and 10 fps. At `critical`, pause and hold the last frame |
| Reduced motion | `prefers-reduced-motion` | `ANIMATOR_DURATION_SCALE == 0` | At most Low's 20 fps; what else calms down is the wallpaper's to do (`host.reducedMotion`) |
| Remote Desktop | — (the Windows app passes `WP.power({ remote })`) | — | Ceiling Low, no fps cap of its own; reason `remote desktop` |
| Wallpaper picker preview | — | `Engine.isPreview()` | High: it's brief and it's the sales pitch |

**Host defaults:**
- Desktop, standalone and extension: Auto, ceiling High, battery-aware.
- Android: Auto, **ceiling Medium at 30 fps**.

#### What the core does, and what wallpapers implement

The core (`core/perf.js` for the logic, `core/stage.js` and
`core/player.js` for the wiring), with no module changes:
- **Frame pacing.** The stage replaces `requestAnimationFrame` before any
  wallpaper code loads. It enforces the quality's fps cap (the slow cap
  for `motion: 'slow'`) by skipping display ticks, pauses when hidden or
  told to, times every frame into `host.frames`, and feeds the governor.
- **DPR cap and render scale.** It replaces the [Replaceable]
  `devicePixelRatio` with `min(real, dpr) × renderScale`, so modules that
  size their canvas by it draw fewer pixels at the same layout size, and the
  browser scales them up. (Laying the stage out at `renderScale` and scaling
  the iframe up was tried: it zoomed everything sized in CSS px, 2× on Low.)
  Modules that size by `innerWidth` already draw one pixel per CSS px, which
  on a phone is well under the native resolution. The Android app works the
  same way.
- **Plans.** `WP.planQuality` turns the mode, the power policy and the
  memory into the starting quality.
- **Power.** The player gathers the signals and posts the policy to the
  stage (`power` message); the stage re-plans.
- **Reports.** The stage posts `stats` once a second (fps, ms per frame,
  tier, rung, idle, power reasons) for the panel's readout and `?hud=1`.

What a wallpaper implements (all optional):
- **`host.quality`**: `{ tier, label, fps, renderScale, dpr, density,
  effects: [names] }`, set before the manager is built. `effects`
  is an array of the effect names that are on.
- **`onQuality(quality)`**: called on every change. Scale counts by
  `density` and toggle effects, trimming or adding gradually, never with
  a visible reset.
- **`host.idleUntil(ms)`**: no frames until `ms` from now (or until input,
  a resize or new settings if omitted). Compute deadlines from
  `performance.now()`, the clock it uses, not the rAF timestamp, which can
  trail it by tens of ms. Neko asleep, paused quest and advent between its
  own capped frames use it; Bing uses no frames at all.
- **`onScroll(x)`**: the Android home-screen position, 0 to 1. Nineteen
  wallpapers with depth layers (starfield, mountains, night-train, orrery…)
  pan them by it.
- **Catalog `effects`**, `[name, lowest tier that keeps it]`, most
  expensive first, the order the governor sheds them:

  ```js
  effects: [['depthBlur', 'medium'], ['caustics', 'medium']],
  ```

#### Techniques

- **Never** call `getImageData`/`putImageData` per frame.
  - Quest's palettes recolour through a proxy around its low-res context:
    fill and stroke colours go through the palette's lookup table, and
    each sprite, font atlas and room canvas is recoloured once, on first
    draw (it was ~65% of a frame).
  - Fishtank's caustics are 128² keyframes painted 10 times a second and
    cross-faded with `lighter`; the cross-fade is what makes 10 fps look
    smooth.
- **No live `shadowBlur` or `ctx.filter`.** Bake glows into sprites: a
  matrix head glow per colour (rainbow in 10° hue steps), advent's today
  glow, northern-lights' stars per tint. Depth-of-field blur is a
  half-resolution buffer over the blurred things' bounding box.
- **Never build a gradient per particle per frame.** Bake it per level or
  tint: fireplace's 660 coals draw from 40 glow sprites (7.8 → 1.9 ms).
- **Bloom** runs at 1/4 resolution on High, 1/8 on Medium, off on Low.
- **Static layers** (backgrounds, hills, branches, the board) are rendered
  once per resize or tier change. Advent goes further: every door at rest
  lives in one cached layer, repainted only when a door changes state.
- **Object pools** for particles; **spatial grids** for flocking
  (halloween's bats).
- **Time, not frames.** Frame rates run from 10 to 120 fps, so:
  - move by the rAF timestamp's elapsed time, clamping dt at **100 ms**
    (50 ms halves the speed of a 10 fps slow-motion tier);
  - legacy per-frame systems (wind, accumulation, games) run on a fixed
    60 Hz step from an accumulator, so every counter keeps its meaning;
  - rates and chances per frame become per elapsed time, and random
    jitter scales with the square root of the step;
  - trails are kept in seconds, not points.
- **Density** scales spawn rates as well as caps: on a phone most
  particle wallpapers are limited by their spawn rate. Extra things leave
  naturally (melt, fly off, finish their pass); new ones arrive from off
  screen. Nothing pops.
- **Effects fade** over about 1.5 s when the tier sheds or restores them.
- **Pixel art and small text** may floor their own ratio at 1 when that's
  cheap (quest is one upscaling copy; advent's day numbers became
  unreadable at 0.5).

#### Per wallpaper

What each wallpaper sheds and scales. Quoted busy figures are the main
thread's share on a phone at 4× CPU throttle (`make bench`), Low / Medium /
High; the measured ones are all in `bench/results.json`.

**Not in it yet** (2026-12): cat-ornament, last-bulb, frost,
small-christmas, sky-island, flip-clock, ice-patrol, sumo, pocket-hockey,
baseball, wayfarer and ski-run. A figure beside one of those comes from a
run that wasn't recorded, or there is none.

| Wallpaper | Effects (shed in this order) | Density and other tiering |
|---|---|---|
| fishtank | `depthBlur`, `caustics` (medium) | Whole roster stocked, `fishCount × density` swim, the rest fade out; motes. Low: distant fish sink into the water colour instead of blurring |
| northern-lights | `bloom`, `reflection` (medium) | Low draws the curtains straight onto the sky (no aurora buffer); blur 1/8 on Medium; stars × density, from baked sprites |
| halloween | `bloom` (medium), `grain` (high), `fogMid` (medium), `fogFar` (high) | Bats, wisps, candy, leaves × density; bats on a grid; the near fog bank is never shed; a lit jack-o'-lantern's carving glows near-white, black only when snuffed |
| fireplace | `haze` (high), `smoke` (medium) | Coal glows baked per heat level; each log, the coal bed and the grate baked once per resize, only their glow zones' alpha changing per frame (§10.23); sparks and coals × density; the heat haze (strips of the frame drawn back a pixel aside) on High only |
| quest | `crt` (high) | Palette proxy every tier; light map half size on Low; idles while paused; fixed 60 Hz steps (up to 20 catch-up) |
| impawsible-tower | — | Drawn at its own pixels (about 240 tall) and blown up in one copy; the room painted once per stage, recoloured once per palette; a frame is that blit and about a hundred small sprites; hazards and particles capped by density; fixed 60 Hz steps (up to 24 catch-up); between stages, the house baked once with its lit windows as small canvases. 4.2% busy on Low, 5.2% on Medium, 9.1% on High at 4× throttle (§10.49) |
| advent | — | Doors-at-rest layer, baked glow; treat refreshes, particles and confetti × density; idles between its own capped frames (never fully still: today's treat plays) |
| leaves | — | Drift capped at 6k (Medium) and 2k (Low), shallower banks of the same shape; falling × density |
| matrix | `depth`, `glow` (medium) | Every glyph at sixteen brightness steps and the bloomed head baked once as a white mask per layer and tinted per hue (the rainbow's twelve cost a few fills); each layer on its own canvas where only the cells whose light or symbol changed are redrawn (a flat 1999 trail is under a hundred cells a frame; a fading trail a couple of thousand), then two blits; paced at the fps setting (30) through idleUntil; columns × density; Low drops the back layer and the bloom |
| snow, rain, fireflies | — | Spawn rate and cap × density; fireflies' glow sprites 32/64/128 px by tier |
| cherry-blossoms | — | The still scene (sky, hills, tree) on a canvas of its own behind, painted per resize; the petals baked pre-rotated (three shapes × twelve turns × three flutter widths per colour), so each is an axis-aligned blit; the settled petals drawn once onto the ground's layer (washed with the ground's colour every 150 so the oldest fade); a frame clears the front canvas, blits the ground strip and draws each petal once; petals × density |
| starfield | — | Stars × density, joining at the far plane; `onScroll` |
| mountains, parallax-clouds | — | No density (the layers are the composition, and they cost ~1%); `onScroll` |
| neko | — | With every cat asleep and no yarn about, idles until the next breath or the next cat sets off |
| bing | — | No frames at all; CSS background |
| harmonograph | — | Sheet canvas (paper + ink) cached; frames copy only the touched rectangle; slides are the only full-screen frames; Low: stride 2, one stroke at a time, idles between; idles while a finished drawing is admired |
| pixel-room | — | ~320×180 buffer at a whole device-pixel scale; lit room rebuilt only when the light changes; 10 ticks/s on every tier via idleUntil |
| girih | `sheen` (medium) | Repaints only while θ moves; holds idle (no frames on Low); tilings crossfade by CSS opacity; Truchet redraws flipping tiles only |
| stained-glass | — | Glass and wall per resize, light per minute at 0.3–0.5× res; motes and shaft strips × density; idles when nothing moves |
| synthwave | `haze` (medium) | Low draws every other grid line; palm spacing and car rate × density; everything static baked; onScroll |
| zen-garden | — | Static layers; dirty-rectangle copies; idles between gardener strokes, gusts and leaves; leaf rate × density |
| koi-pond | `shadows`, `sparkles` (medium) | fishCount × density, fish diving away or rising in; quarter-resolution shadow buffer; pooled ripples, glints and petals |
| murmuration | — | Birds × density (3000/1950/1050), added from off screen or flown off the sides; typed-array flock, neighbour search amortised over ~0.1 s; four filled paths a frame; idles through the night |
| lanterns | `ripples` (medium) | Lanterns and release rate × density, fixed pool; baked sprites at 3 sizes, additive flicker; Low reflects every other lantern as one plain copy |
| rainy-window | `fog` (medium) | Sharp and blurred city once per resize; a window switch re-blurs a patch; mask and blur at half resolution; drops × density; Low: softened city, no mask |
| night-train | `reflection`, `softRain` (medium) | Tiles painted once as they scroll in; Low halves near detail; drops and flakes × density; idles at platforms (≈1 fps dry); onScroll |
| fireworks | `smoke` (medium) | Particle pool 2600 × density; trails in a few batched strokes; reflection from a half-size buffer; idles with an empty sky (tap, New Year); the finale is the budget case |
| lighthouse | `spray`, `glints` (medium) | Rain, ships, clouds, spray × density; sky, headland and beam sprite baked per resize; onScroll moves the camera |
| wiki-pond | — | Ripple pool 60 + 140 × density, 8/s × (0.4 + 0.6 × density); pond baked; listens in bursts on Android |
| satellites | — | Stars × density; sky and ground one layer every 30 s; positions once a second, interpolated; idle until the next second when nothing's up; onScroll |
| weather | — | Sky a quarter-size gradient on its own layer, painted only when it changes; the forecast one cached layer, rebuilt once a minute; clouds, rain, snow × density, pooled; with nothing moving in the sky, only the scenes' squares repaint; ≤ 20 fps through idleUntil, once a minute under reduced motion |
| world-clock | `cityLights`, `twilight` (medium) | Background, land and graticule per resize and look; the night once a minute (a 1° altitude grid scaled up, or polygons), lights masked into it; a composed base per centre; once a second, idle between; only recentring, flaps and crossfades take more frames; stars and city lights × density |
| orrery | `glow`, `belt` (medium) | Starfield, paper or study per resize and look; the plane (orbits, zodiac ring, a quiet belt band) cached per camera; sprites per size bucket (planets, gears); live and still it draws once a minute, with the corona and the belt shimmering at ~4 fps in deep space unless motion is reduced or the effects are shed; belt rocks × density, eased; time-lapse and drift at the slow-motion rate |
| cat-ornament | `firelight` (high) | Room, the fire's and the tree's glow and the standing tree (halos, ornaments, star) one layer; bulbs twinkle over it; a still cat is a cached picture (quantized, at most every 0.15 s); a calm room paced at 15 fps (30 on a fast display) via idleUntil; physics on a 60 Hz step |
| last-bulb | — | The wall (painted at full light, multiplied by a light map of every bulb's pool) baked lit, dark (the strand out) and, for the corner round the last bulb, lit by it too; bulbs, the tag and the plug are sprites (dark, lit with its bloom, ember); still, it sends no frames at all (idleUntil the next event); a flicker redraws only that corner; a draft swings the bulbs at 30 fps on a 60 Hz step |
| frost | `glints` (medium) | Three canvases: the room and frost (redrawn ten times a second at most, six on a slow tier), the frame (baked once) and the snow (every frame, only while it's snowing, else idleUntil the next tenth); the room's blur, the bokeh discs and the frost's backlit colour baked per resize; frost accumulates on a mask (new ice only) and is re-tinted through it when it changes; tips capped at 9,000 × density; a render-scale change keeps the frost, rescaled; snow × density |
| bokeh-christmas | `foreground` (medium) | One canvas: the background (the night's gradient, a vague dark shape of the place, the lights' haze, a vignette) baked per scene, size and palette, at a quarter size then blurred up once; a frame is one copy of it and a `drawImage` per lit bulb from sprites baked per colour, size bucket (×1.18 steps, capped at 164 device px and scaled up past it), fringe side and cat's-eye step (round discs one sprite turned to face the centre, shaped ones twelve directions), missing ones stood in for by the nearest baked size and baked from a queue 2 ms a frame; crowding dims bulbs whose discs pile up (worked out once per scene); bulbs × density, eased in and out over 1.5 s; snow, drops or bubbles × density, entering and leaving at the edges; discs composited with `screen` (a soft shoulder) and a baked grain tile filled over the frame; steady, on a tripod and between Almosts it sends no frames (idleUntil the next pull, scene or minute). 2.3% busy on Low, 3.6% on Medium, 7.5% on High at 4× throttle (§10.47) |
| lone-tree | `glints` (medium) | Four depth layers painted once per layout (underpainting on frame one, brushwork in slices of about 300/fps ms, the tree's layer first), at a size capped by tier (0.8, 1.4, 2.6 megapixels), each in an ambient and a warm plate baked at three or four blur steps stored small; composited into a back and a front canvas only when the focus, the light's level, the scroll or the bake moves; a frame is two blits, the glints, the bulbs (a `BokehOptics` disc each, a glow while sharp) and the snow (× density, spawn rate too), and a visitor's strip when one is about (its sprite, masked, blurred by shrinking); still, steady and with no snow it sends no frames. 7.6% busy on Low, 16.3% on Medium, 22.3% on High at 4× throttle; a visitor (on the slope about 40% of the time at the default *Often*) adds 3 to 11 points: 13.7%, 23.9%, 36.9% with a bear walking (§10.48) |
| aurora-cabin | — | Four depth layers painted once per layout in Lone Tree's plates (amb, warm, deco and a quarter-size aurora-light plate; underpainting on frame one, brushwork in slices of about 300/fps ms, land first), at a size capped by tier (0.8, 1.4, 2.6 megapixels); composited into three canvases only when a light's level or the scroll moves; a frame is three blits, the aurora (every frame: three ribbons of 110, 150 or 200 columns in WebGL, the rays per pixel, on a canvas 40%, 55% or 75% of the width × the DPR to 1.5, at least 300 px; without WebGL baked strips on a canvas 22%, 32% or 45% of the width) and its reflection, foreground glints, the window glows, bulbs, smoke puffs and snow (× density), and a visitor's masked sprite when one is about. 6.2% busy on Low, 10.9% on Medium, 21.0% on High at 4× throttle at night with the aurora up (§10.53) |
| small-christmas | — | The canvas is the picture's own pixels (a few hundred across), scaled up by CSS with `image-rendering: pixelated`, so a frame is tiny; 12 fps by default (a setting), idleUntil between frames, and a frame the stage sends early (a wake for input, settings or quality) waits for its time; sky, moon and snow floor one baked layer; every sprite baked per palette; scanlines a baked overlay canvas; snow × density |
| harvest | `mist`, `beams` (medium) | Land is one baked layer per resize; trees, leaves, apples, geese and clouds are baked sprites; the world is washed once per frame with the hour's light; leaves, apples, smoke, sparks and flocks × density; squirrels × (0.5 + 0.5 density) |
| christmas-village | `reflections`, `moving-lights`, `aurora` (medium) | The picture is brush strokes baked once per layout into plates (in slices of a third of a frame, shown as it goes); the hour is about a dozen canvas blends when its colour has moved, most at half size, and only a patch's rectangle when a window or lamp changes; a frame is one blit, the cast (a dozen dabs each, lit in JavaScript a few times a second, the lit picture put back over whoever is behind something), smoke sprites, a few bulbs and the snow as two paths. The picture's size is capped by tier (0.8, 1.4, 2.5 megapixels) and a change of render scale repaints nothing. 8.6% busy on Low, 17.3% on Medium, 33.3% on High at 4× throttle, the bake included; the other looks are baked from the same plates without a brush, and cost about the same a frame (bricks 11.1/14.9/29.9%, picture-book, the dearest, 11.5/18.1/38.2%: its line round the cast is a second stroke of every shape) (§10.41, §10.41.8) |
| torchlight | `moving-lights` (medium) | Christmas Village's plates and bake (§10.41), on a mountain: the picture baked once per layout, the hour a dozen blends; a frame is one blit and the cast. Every torch's light is done at once: a pool sprite each, screened into one half-size canvas the size of the torches' bounding box, the painting there multiplied by it and added to the frame (three blits however many torches); far skiers are a dab and a flame sprite. The torches × (0.55 + 0.45 density); the fireworks' spark pool 1800 × density + 200, their flash one quarter-size blit. The massif's cells are worked out once per layout. 5.2% busy on Low, 21.9% on Medium, 28.6% on High at 4× throttle, the bake included (§10.42) |
| snow-globe | `refraction`, `glints` (medium) | The room and the sky outside are painted once per layout (an underpainting, then brushwork in slices of 6 ms a frame, shown as it goes), capped by tier (0.8, 1.4, 2.5 megapixels); the scene's textures, terrain, ball sprites and three cat poses are painted and brushed once too; the scene inside is redrawn into its own canvas only when moving or dirty, squeezed toward the rim by five annular redraws (`refraction`), with a cached optical caustic, parallax reflection sprite, collar uplight, and trapped crown air bubble; flakes × density (700 at High), pooled, one sprite each (snow, stars, sequins, petals, moons, embers, fireflies), glitter flashing only with `glints`; at rest it asks for 1/14 s while anything flickers or animates, 250 ms while the cat sleeps, and 1.5 s with nothing (`restWait`, idleUntil). 21.1% busy on Low, 29.0% on Medium, 53.0% on High at 4× throttle, the bake included (§10.43) |
| reading-room | `shafts`, `dust` (medium) | Christmas Village's method throughout: the hall baked once per layout into its plates (in slices), the hour a dozen blends when the light has moved; the sun's patches and shafts are two half-size greys redrawn only when the sun has moved a fifth of a degree (every half a minute or so, live), soft by scaling down and up, cut by the bands' masks, and laid into the light step and over the lit picture by the step itself; a frame is one blit, the cast (cats, readers walking and seated and up on the galleries, the librarian, the owl, planes, flying books; a walker is a dozen strokes, its tones kept until the light on it changes), dust motes as squares, the weather outside clipped to the glass, a few bulbs; the ways about the hall worked out once (14 ms), a route only when someone sets off. Capped at 0.8, 1.4 and 2.5 megapixels; 4, 5 and 6 passes. 20.4% busy on Low, 43.1% on Medium, 54.8% on High at 4× throttle, the bake included (§10.44) |
| humbug-lane | — | Every lot, lamp and stretch of hill, mountain and ground is a sprite drawn once as it comes up to the edge of the picture (the painted look brushes each in slices of a third of a frame, its pixels read once) and dropped behind it; a lot has a second, lit sprite, and a lit window is its rectangle of that laid over the dark one, so a window changes with nothing drawn again; lamplight is painted into a sprite as it is made (the hour never turns); a frame is about 40 blits far to near, the lit windows and their halos, the cast (a dozen shapes each, straight onto the frame), smoke sprites, a few bulbs and the snow. Sprites are capped at 1.0, 1.8 and 3.2 megapixels of screen; 2, 3 and 4 brush passes. Snow × density, walkers × (0.45 + 0.55 density). 10.8% busy on Low, 18.4% on Medium, 38.2% on High at 4× throttle, the brushwork included (§10.45) |
| kotoba | — | Each face of a card is baked once when it is dealt; a turn moves bitmaps for under a second, and between turns the stage is idle. The timer line is a CSS transition |
| sky-island | — | The canvas is the picture's own pixels (2 CSS px each on a laptop or 1080p, 3 at 1440p, 4 at 4K, 1 on a phone), scaled up pixelated; the terrain (three tiers, their cliffs, the underside, the water) is one bake per season, the roots three sway frames, the sea of cloud two tileable strips and the ground one, rebaked with the light; everything that stands still (houses, trees, lamps, props, trimmings) is baked into one layer per street band, drawn in turn with whoever moves (trees are drawn live, swaying, only on High); the sky is a dithered bake redone as the light changes, the stars four baked twinkle frames; the night is one `source-atop` wash over the island's scratch, with the lit windows and lamps one glow layer redone only when the lit set changes; a passing island is one bake with a few live bits; 20 fps by default (a setting), 12 on Low, paced on a steady timeline through idleUntil; folk × (0.4 + 0.6 density), strays, wildlife, rain, snow, leaves, fireflies × density. Bench 2026-11-11 (v2): Low 21%, Medium 38%, High 46% |
| ice-patrol | `shadows`, `sparkle` (medium) | WebGL: one grid drawn nine times (96, 64 or 48 cells a side by density), heights and slopes from two noise textures; shadows ten marched steps on High, six on Medium, compiled out when shed (after fading); flakes × density, wrapped in the vertex shader; the cockpit frame painted per light step, the gauges at 15 Hz (8 on Low) on a strip of their own, each instrument only when its reading changes; the terrain scan a 144² map (80² on Low) scrolled by cells, four rows (two) rescanned a tick; lamp halos one sprite a colour; a few dozen height lookups a frame on the main thread. The GPU is watched by the wallpaper itself (late frames give up shadows, then render scale to 0.4), since the governor only times callbacks; software renderers start there. No WebGL: 34 ridgelines a frame in 2D |
| sumo | — | The hall is one cached canvas (rebuilt on resize, tier and at dusk); a frame draws it, three jointed figures and a few marks. The crowd's rows and the cushions thrown follow density |
| pocket-hockey | — | The canvas is the picture's own pixels (about 427 × 267 on a laptop, 206 × 458 on an upright phone; a pixel is 3 CSS px at 1280 × 800, in half steps below that), scaled up pixelated. The arena (ice, lines, boards, benches, a crowd of some thousands) is one bake a game; a working copy of it takes the skate marks and the resurfacer's stripes, so a frame is one blit of that, a dozen kept sprites, and lettering set once a line and kept. The round's other games are stepped 4 ms a frame. Hats, paper, spray, camera flashes and skate marks × density. Bench 2026-11-15 on a loaded machine (Snow beside it for scale: 20%, 24%, 60%): Low 14%, Medium 21%, High 44% |
| baseball | — | The canvas is the picture's own pixels (about 3 CSS px each on a laptop), scaled up pixelated; the park (sky, stands, crowd, turf, fence) is one bake per game, size and light, with the crowd on its feet a second; the scoreboard and all the captions are two more canvases redrawn only when their words change; a frame blits those and draws about thirty men of a dozen rectangles each. The crowd, fireworks, confetti and rain follow density |
| wayfarer | `shadows`, `mirror` (medium) | WebGL: the land as squares of triangles built on the main thread as the walk reaches them (in steps of a few things at a time, 3 ms of building a frame at most, so even a city's square never holds a frame up) and drawn in one call each. High: 7×7 near squares of 64 m inside 9×9 coarse 256 m squares, land drawn to 1040 m, shadows from a 2048² picture 110 m across. Medium: 5×5 inside 7×7, to 790 m, a fifth of the trees and a third of the small plants gone, shadows 1024² over 70 m. Low: 5×5 inside 5×5, to 530 m, half the trees and two thirds of the plants gone, the near ground 4 m to a cell instead of 2, a third fewer townsfolk, no shadows, no clouds in the water. Far squares carry houses with their trimmings left off and a third of the trees as four or ten triangles each. Everyone who moves and is in front of the camera is posed on the main thread into one buffer (2,000 to 12,000 triangles) and drawn in one call. The shadow picture holds only what stands on the ground in the squares its box touches, depth in three bytes, compiled out when shed (after fading). Fine scenery stands within 18 m of the road in the 3×3 squares about the traveller on High, 9 m on Medium, none on Low; fine houses on High only; the finest figures are the traveller and the nearest four townsfolk on High, one on Medium, none on Low; animals are the lite ones beyond 16 m, 6.5 m on Medium, always on Low; townsfolk are drawn to 160, 55 and 30 m (§10.38). Triangles a frame, shadow pass included, at 1280×800 (forest at night / city by day / lake): High 307k / 278k / 204k, Medium 143k / 198k / 115k, Low 103k / 101k / 57k (on a software renderer, before that finer scenery and figures; with them, 427k / 206k / 71k on an open road and 447k / 223k / 101k at worst in a grand city's square, and 445k / 216k / 77k in the deep forest from a far orbit in autumn, High / Medium / Low). The GPU is watched by the wallpaper itself (late frames give up shadows, then render scale to 0.4, then the outer rings of squares); software renderers start there. No WebGL: 30 slices of ground, the road and the nearest trees and houses as cut-outs, in 2D |
| ski-run | `shadows`, `sparkle` (medium) | WebGL with instancing: 61 chunks of ground mesh at four levels of detail, built one or two a frame as the run goes by; trees as instances of 15 models, sorted into batches and culled on the main thread each frame (a few thousand), their detail distances and far thinning × density; riders and the lift stamped into one soup; one shadow map (2048 High, 1024 Medium), compiled out when shed (after fading); spray and flakes × density. The ground's grid thins by tier (113, 69 or 49 columns); far riders are stamped from plainer parts; trees are re-batched every 2 to 4 frames. About 75, 230 and 420 thousand triangles a frame on Low, Medium and High in some 100 draw calls (§10.39). The GPU is watched by the wallpaper itself, as Ice Patrol's. No WebGL: some 550 strips of slope, the trees and the riders a frame in 2D |
| nine-lives-run | — | Drawn at its own pixels (chunky: 128 tall, 120 across a phone; cozy: about 164 tall, 148 across a phone held upright; classic and roomy smaller) and blown up in one copy; three parallax strips a biome (480 px, repeating) and each terrain chunk painted once, recoloured once per palette; a frame is a stretched sky strip, the strips, two or three chunk canvases and a few dozen sprites; critters, weather and particles scaled by an eased density; gap columns and crate lists worked out once per chunk; fixed 60 Hz steps (up to 20 catch-up), drawn interpolated between them; each new chunk proved one move set a step. 6.9% busy on Low, 6.2% on Medium, 9.6% on High at 4× throttle (§10.50) |
| first-light | `bloom` (medium) | Textures (albedo, lights and their glow, the zone grid and its neighbours) once; screen tables per size and tilt, worked out inside the bake; the globe, the midnight line and the striking zone baked per pixel into `ImageData` in slices of 4 ms a frame (7 while dragging or previewing), crossfaded, redone only after half a pixel of turn at the rim, a new striking zone or 20 s; the sky, rim, dawn ring and sprites per size; line glow and halo as downscaled copies; sparks pooled and × density × sparkle; idles to the next second when nothing moves. 3.3% busy on Low, 5.4% on Medium, 10.3% on High at China's midnight at 4× throttle. The close view bakes only the screen, at most 1 M / 500 k / 200 k px, with the specks splatted and their glow box-blurred per bake: 4.6%, 9.7%, 15.4%; the preview 8.1%, 13.6%, 26.1% (§10.51) |
| ice-lanterns | `reflections` (medium) | Christmas Village's plates and bake (§10.41): the lake baked once per layout, each lantern its own light group, so its pool on the snow comes and goes without a repaint. A frame is the blit, the sky's stars, the cast, and per lantern a baked glow sprite (its own silhouette), a halo and a flame sprite; reflections (flame streaks and mirrored skaters) only while the effect is on. Skaters × density × the evening's crowd; nearer lanterns mask the skaters behind them with silhouettes cut once per layout (redrawn only where a skater overlaps); scratches go into one canvas faded every few seconds, lit by the light plate. 7.4% busy on Low, 23.5% on Medium, 40.7% on High at 4× throttle (§10.52) |
| fractal-explorer | — | At 4× throttle it falls just short of the slow-motion rate on Medium and High (14 and 28 fps). 8.7% busy on Low, 32.3% on Medium, 55.0% on High |
| jellyfin | `ambilight`, `videoFilter`, `frameMotion` (medium) | The video is a `<video>` element; the frame's art is painted once per resize, and the overlay redraws only when something on it changes (§10.21). The server is asked for 480p, 720p or 1080p by tier. 1.2% busy on Low, 2.0% on Medium and High, against the mock server; decoding isn't counted |
| flip-clock | — | Cards, glyphs and lines baked per size and look; idle until the next minute (or second, with seconds or a timer showing), so a frame only when something flips; the noise is a baked loop per sound, played by Web Audio, never computed per frame |

#### In the panel

- A global **Performance** row: `Auto · Low · Medium · High`, a "Save
  power on battery" switch, and a live readout from the stage's stats,
  such as `⚡ Medium, fewer · 30 fps · 4.1 ms · rung 5/12 · on battery` (`idle`
  when no frames are asked for, `pinned` for a pinned tier).
- Each tile carries a cost badge (⚡ / ⚡⚡ / ⚡⚡⚡) from
  `web/wallpapers/costs.js`, which `make bench` writes from each
  wallpaper's High busy share (under 10%, under 30%, above). The
  catalog's hand-written `cost` stays as a design-time hint.
- `?hud=1` shows a small corner overlay with fps, frame ms, tier, rung and
  power state. It's for tuning; it's never on by default.

#### Measuring it

- **`make bench`:** headless Chrome driven over the DevTools protocol, with
  Node's built-in `WebSocket` and no deps.
  - Every wallpaper at every pinned tier in the real player, fresh
    settings, seed 7, 6 s each after a 1.5 s settle (`BENCH_SECONDS=`), at
    a phone viewport (412×915, dpr 2.625). `node tools/bench.mjs <ids>`
    re-measures a few and keeps the rest of `bench/results.json`. But
    `costs.js` is written from that file alone, so the ⚡ badges set by hand
    for wallpapers it lacks (cat-ornament, flip-clock, frost, last-bulb,
    sky-island, small-christmas) go: put them back, or bench those too.
    Jellyfin plays from the mock
    server, and Satellites runs with CelesTrak blocked.
  - 4× CPU throttling (`Emulation.setCPUThrottlingRate`).
  - Records p50/p95 callback ms (the stage keeps the last 240 frames in
    `host.frames.recent`), effective fps and main-thread busy %
    (`Performance.getMetrics` TaskDuration). Busy % covers the main thread
    only, not raster or GPU work, so pixel fill still deserves cutting
    where busy % is low.
  - Writes `bench/results.json` and `web/wallpapers/costs.js`, and prints
    a table; exits 1 over budget.
  - **Budgets:** at 4× throttle every wallpaper must stay under 25% busy on
    Low and under 50% on Medium. A miss is a bug.
  - Not in CI, because shared runners are too noisy; it's run before
    releases and after performance work.
- **`make android-bench`** (`tools/android-bench.mjs`): over `adb`, on
  the installed debug build set as the wallpaper.
  - It drives the live wallpaper's own WebView over the DevTools protocol
    (debug builds enable WebView debugging; `adb forward` to its
    `webview_devtools_remote_<pid>` socket), switching wallpaper and tier
    with `WP.player`, so the app has no test mode.
  - Per run: fps and ms from the page's stats, CPU share of the app plus
    its WebView renderer processes from `/proc/<pid>/stat`, and the app's
    drain from `dumpsys batterystats` after a reset, with the battery
    marked unplugged (`dumpsys battery unplug`, reset at the end). 60 s
    each by default; `ANDROID_BENCH_SECONDS=600` for ten minutes.
  - Writes `bench/android.json`, and puts the wallpaper back as it was. No
    run on a real phone has been recorded yet.
  - The real answer to "does Low actually save battery?" needs a real
    phone; emulator battery numbers are meaningless.

#### Android specifics

- **Render scale as in a browser.** The app leaves the surface alone.
  Shrinking it with `SurfaceHolder.setFixedSize`, and the virtual
  display's density with it, was tried: a VirtualDisplay's new density
  doesn't reach the WebView, so the page saw a quarter-size viewport.
- **Copy only new frames.** Under strategy 2 (`draw()` copy), the engine
  copies only when JS reports a new frame. With idle frames this means
  zero copies while static.
- **Power signals into JS.** The engine pushes them through
  `evaluateJavascript("WP.power({...})")`: battery, saver, thermal status,
  hidden, preview. The player merges them into its signals and posts the
  policy to the stage.
- **Frame pacing.** The page's own rAF pacing is enough under strategy 1:
  the system composites the Presentation's window only when it has a new
  frame.
