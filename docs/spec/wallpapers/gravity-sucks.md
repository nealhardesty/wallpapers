### 10.56 Gravity Sucks (`gravity-sucks`, owner request)

A single-player, self-playing gravitational space arena inspired by
*Space Pulls* (`spacepulls.io`), built with original code, high-detail
procedural pixel art baked at startup, and zero network or audio
dependencies. By default, multi-archetype NPCs pilot every planet in the
universe — including your own — while battles, gravitational slingshots,
cosmic events, and black-hole collapses unfold. Clicking, tapping or
dragging, or pressing WASD/Arrows hands control to you, expanding the
adaptive HUD into a full game interface (and surfacing Shield / Boost / Auto
buttons on phones and tablets); pressing `Esc`, tapping **Auto**, or going
idle returns control cleanly to autopilot with zero on-screen buttons.

**Files.**
- `gravity-logic.js`: pure, deterministic toroidal simulation (`GravityLogic`,
  no DOM, unit-tested in `tools/tests/gravity-sucks.test.mjs`). Includes
  configurable toroidal universe sizes (`compact` 6,500 u through `colossal`
  18,000 u, default `large` 13,200 u), spatial hash grid, 60 Hz
  velocity/gravity/slingshot integration, constant calm planet rotation,
  all seven evolution stages, outer-edge consumption, elimination downtime
  with camera follow on the killer, Boost and Asteroid Shield, all five
  cosmic events, Black Hole Universe Collapse, six toggleable NPC AI
  archetypes with four difficulty profiles, optional equal-mass starts,
  director camera scoring, and persistent records helpers.
- `gravity-art.js`: high-detail procedural pixel-art sprite baker and Canvas
  2D renderer (`GravityArt`). Uses precomputed spherical lookup tables and
  seamless equirectangular textures to lazily bake 32-frame `96×96` smooth
  spinning planets (4 surfaces × 6 palettes), `224×224` tilted split rings
  with planet-cast shadows, 24-frame `144×144` granulated plasma stars with
  solar prominence arches, 24-frame `160×160` turbulent magnetic-vortex
  neutron pulsars, faceted asteroids, scale-responsive Bayer-dithered
  parallax nebula & multi-depth starfield (smoothly zooming from intimate
  close-up planetary clouds at Dwarf size out to sweeping multi-band
  galactic vistas as you grow toward Star, Neutron, and Black Hole scale),
  sparkle and glow sprites, elimination camera shake & shockwaves, the
  vintage **COSMIC MAIL** postcard on elimination/collapse, and the adaptive
  HUD across four universe themes.
- `gravity-sucks.js`: manager (`GravitySucksAnimationManager`), fixed 60 Hz
  accumulator (clamped at 100 ms), intentional takeover controls (WASD/Arrows,
  mouse steering/boost/shield, touch finger-down steering via `host.gestures`,
  and multi-touch on-screen Shield / Boost / Auto buttons while playing),
  `host.storage` records (`wp:gravity-sucks:records`), and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Evolution, combat and elimination.** Planets evolve through seven stages:
Dwarf planet (`100` mass), Rocky planet (`500`, 1 orbiting moon), Terrestrial
planet (`2,500`, 2 orbiting moons), Giant planet (`10,000`, tilted 3D
planetary rings), Star (`50,000`), Neutron star (`150,000`, 1.15 s pulsar
shockwave reveal), and Black hole (`500,000`, triggers Universe Collapse).
Heavier planets consume lighter ones outside spawn protection on outer-edge
contact (6% of the smaller diameter at 100 mass scaling up to 16% at 500+);
equal masses pass through. When your planet is eaten, camera shake and a
multi-ring fiery/palette debris burst trigger a brief downtime (3.8 s manual,
2.8 s autopilot) tracking your killer while displaying a vintage **COSMIC
MAIL** postcard with your planet stamp, peak mass, rank, planets eaten, time
alive, and killer's name and stage (press `Space` or click after 0.7 s to
respawn early). Spending mass powers **Boost** (`−5%/s`, dropping edible
ember trail asteroids) and **Asteroid Shield** (`−10%`, ten orbiting ice
rocks that knock back rivals and shatter individually).

**Cosmic events and collapse.** Five universe-wide events cycle periodically
(or on demand with `E`): **Meteor shower** (fast high-value mint meteors),
**Golden comet** (`+2,500` mass bounty), **Wormholes** (linked spinning
galaxies with iris-collapse screen warp), **Supernova** (5 s charge then
radial blast + ember debris), and **Reverse gravity** (violet repulsion
zone). Reaching 500,000 mass (or pressing `B`) initiates a live **Universe
Collapse** that zooms out the camera, ramps singularity gravity until one
planet consumes everything, shows the collapse postcard, records the round,
and seeds the next universe.

**NPC AI and difficulty.** Six toggleable NPC archetypes (`aiTypes`):
*aggressive* hunters (lead targets, ambush boosts), *slingshotters* (angle
tangentially around giants to whip away), *opportunists* (scavenging
boost-trail embers and weakened targets), *learning* rookies (start clumsy
and sharpen their skill over time), *avoidant* dodgers (wide radar, eager
defensive shields and wormhole escapes), and *passive* grazers. Four
difficulty presets (*Chill*, *Normal*, *Spicy*, *Cosmic Chaos*) tune the
archetype mix, reaction cadence, and aggressiveness.

**Controls and shortcuts.**
- Keyboard: `WASD` / Arrows steer (taking over immediately), `Shift` boosts,
  `1` or `Space` deploys Asteroid Shield (or skips the respawn postcard),
  `Esc` returns to autopilot.
- Mouse: left-click engages manual control and boosts while held; moving the
  cursor steers; right-click deploys Asteroid Shield.
- Phone / tablet: zero buttons in autopilot; tapping or dragging anywhere
  (respecting Android launcher page swipes and 72 px corner holds) takes
  over immediately and surfaces translucent **Shield**, **Boost**, and
  **Auto** buttons (above `host.insets.bottom`) while finger-down anywhere
  on the canvas steers continuously.
- Catalog keys: `1`/`Space` Shield, `E` cosmic event, `B` black-hole collapse,
  `V` camera mode (Your planet / Leader / Director), `H` HUD mode (Adaptive /
  Minimal / Full / Hidden), `T` universe theme (Classic Indigo / Ember Nebula
  / Emerald Void / Retro CRT), `N` fresh universe.

**Performance.** Effects shed in order: `nebula` (medium), `glows` (medium);
planet count, asteroid pool, starfield, and gravity-well streams scale with
`quality.density` without resetting the universe. Measured with `node
tools/bench.mjs gravity-sucks` at 4× CPU throttle: **15.1% busy on Low**,
**24.6% on Medium**, **38.2% on High**.
