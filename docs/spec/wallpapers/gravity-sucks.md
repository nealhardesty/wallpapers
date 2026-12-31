### 10.56 Gravity Sucks (`gravity-sucks`, owner request)

A single-player, self-playing gravitational space arena inspired by
*Space Pulls* (`spacepulls.io`), built with original code, procedural pixel
art baked at startup, and zero network or audio dependencies. By default,
multi-archetype NPCs pilot every planet in the universe — including your own —
while battles, gravitational slingshots, cosmic events, and black-hole
collapses unfold. Clicking, dragging, pressing WASD/Arrows, or tapping the
on-screen **Take Over** button on phones and tablets hands control to you,
expanding the adaptive HUD into a full game interface; pressing `Esc` or
going idle returns control smoothly to autopilot.

**Files.**
- `gravity-logic.js`: pure, deterministic toroidal simulation (`GravityLogic`,
  no DOM, unit-tested in `tools/tests/gravity-sucks.test.mjs`). Includes the
  spatial hash grid, 60 Hz velocity/gravity/slingshot integration, all seven
  evolution stages, consumption overlap scaling, Boost and Asteroid Shield,
  all five cosmic events, Black Hole Universe Collapse, six NPC AI
  archetypes with four difficulty profiles, director camera scoring, and
  persistent records helpers.
- `gravity-art.js`: procedural pixel-art sprite baker and Canvas 2D renderer
  (`GravityArt`). Lazily bakes Bayer-dithered parallax nebula patterns,
  sparkle sprites, radial glow sprites, 12-frame spinning 3D-shaded pixel
  planets (4 surfaces × 6 palettes), 3D split planetary rings, boiling plasma
  stars, spinning twin-ring pulsars, faceted asteroids, cosmic event sprites,
  VFX, and the adaptive HUD across four universe themes.
- `gravity-sucks.js`: manager (`GravitySucksAnimationManager`), fixed 60 Hz
  accumulator (clamped at 100 ms), intentional takeover controls (WASD/Arrows,
  mouse steering/boost/shield, touch finger-down steering via `host.gestures`,
  and multi-touch on-screen Take Over / Shield / Boost / Auto buttons),
  `host.storage` records (`wp:gravity-sucks:records`), and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Evolution and combat.** Planets live on a seamless `7200 × 7200` torus and
evolve through seven stages: Dwarf planet (`100` mass), Rocky planet (`500`,
1 orbiting moon), Terrestrial planet (`2,500`, 2 orbiting moons), Giant
planet (`10,000`, tilted 3D planetary rings), Star (`50,000`), Neutron star
(`150,000`, 1.15 s pulsar shockwave reveal), and Black hole (`500,000`,
triggers Universe Collapse). Heavier planets consume lighter ones outside
spawn protection once overlap reaches 25% of the smaller diameter at 100 mass
scaling up to 50% at 500+; equal masses pass through. Spending mass powers
**Boost** (`−5%/s`, dropping edible ember trail asteroids) and **Asteroid
Shield** (`−10%`, ten orbiting ice rocks that knock back rivals and shatter
individually).

**Cosmic events and collapse.** Five universe-wide events cycle periodically
(or on demand with `E`): **Meteor shower** (fast high-value mint meteors),
**Golden comet** (`+2,500` mass bounty), **Wormholes** (linked spinning
galaxies with iris-collapse screen warp), **Supernova** (5 s charge then
radial blast + ember debris), and **Reverse gravity** (violet repulsion
zone). Reaching 500,000 mass (or pressing `B`) initiates a live **Universe
Collapse** that zooms out the camera, ramps singularity gravity until one
planet consumes everything, records the round, and seeds the next universe.

**NPC AI and difficulty.** NPCs are drawn from six archetypes: *aggressive*
hunters (lead targets, ambush boosts), *slingshotters* (angle tangentially
around giants to whip away), *passive* grazers, *avoidant* dodgers (wide
radar, eager defensive shields and wormhole escapes), *learning* rookies
(start clumsy and sharpen their skill over time), and *opportunists*
(scavenging boost-trail embers and weakened targets). Four difficulty presets
(*Chill*, *Normal*, *Spicy*, *Cosmic Chaos*) tune the archetype mix, reaction
cadence, and ability usage.

**Controls and shortcuts.**
- Keyboard: `WASD` / Arrows steer (taking over immediately), `Shift` boosts,
  `1` or `Space` deploys Asteroid Shield, `Esc` returns to autopilot.
- Mouse: left-click engages manual control and boosts while held; moving the
  cursor steers; right-click deploys Asteroid Shield.
- Phone / tablet: automatic translucent **Take Over** button (above
  `host.insets.bottom`, clear of corner holds) expands into multi-touch
  **Shield**, **Boost**, and **Auto** buttons while finger-down anywhere on
  the canvas steers smoothly.
- Catalog keys: `1`/`Space` Shield, `E` cosmic event, `B` black-hole collapse,
  `V` camera mode (Your planet / Leader / Director), `H` HUD mode (Adaptive /
  Minimal / Full / Hidden), `T` universe theme (Classic Indigo / Ember Nebula
  / Emerald Void / Retro CRT), `N` fresh universe.

**Performance.** Effects shed in order: `nebula` (medium), `glows` (medium);
planet count, asteroid pool, starfield, and gravity-well streams scale with
`quality.density` without resetting the universe. Measured with `node
tools/bench.mjs gravity-sucks` at 4× CPU throttle: **12.7% busy on Low**,
**24.1% on Medium**, **31.0% on High** (59.8 fps).
