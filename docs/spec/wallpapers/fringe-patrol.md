### 10.61 Fringe Patrol (`fringe-patrol`, owner request)

A faithful retro Macintosh tribute to Ben Haller's 1991 *More After Dark*
arcade screensaver **Lunatic Fringe**, built as a self-playing deep-space
wallpaper by default (zero on-screen buttons in autopilot) with glossy
3D-shaded 256-color Mac graphics and instant takeover on touch, mouse, or
keyboard.

**Files.**
- `fringe-logic.js`: pure deterministic toroidal arcade simulation
  (`FringeLogic`, no DOM, unit-tested in `tools/tests/retro-mac.test.mjs`).
  Implements the open 3,200 × 3,200 toroidal sector, **Your Base** (spoked
  wheel station where hovering refuels, recharges Condition, and repairs
  systems with Spare Parts), **Enemy Base** (massive jagged asteroid fortress
  that spawns raiders and detonates in a shockwave), pushable cratered
  asteroids (*Rocko & Pebbles* accelerated by shots), authentic **Damage
  Control** (`Engines`, `Turn Jets`, `Guns`, `Scanner`, `Radar`), **Fuel
  Level**, **Spare Parts**, **Lives**, glossy 3D upgradable red/orange shots,
  five classic Bestiary enemies (**MultiBlaster**, **Puffer**, **Hammerhead**,
  **Slicer**, **Sludger**), glossy 3D **Yummies** (`+` Parts, Fuel, Repair,
  Invulnerability Shield, Double-Chevron Turbo, `2` Double Points), agile
  autopilot AI, and persistent high-score records (`wp:fringe-patrol:records`).
- `fringe-art.js`: glossy 1991 3D-shaded Mac sprite baker and renderer
  (`FringeArt`), including the authentic right-hand Macintosh sidebar HUD
  (square white-bordered tactical radar, 4-orb Condition, Green/Yellow/Red
  Fuel Level, 5×4 glossy Damage Control orb lights, blue Spare Parts meter,
  Lives, Shield/Turbo badges, Score & Level).
- `fringe-patrol.js`: manager (`FringePatrolAnimationManager`), fixed 60 Hz
  accumulator, clean autopilot default (zero buttons until playing), smart
  360° finger-follow touch steering with auto-fire (plus Classic 1991 Rotate
  + Thrust option), mouse follow/aim, and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Controls and shortcuts.**
- Touch (phones/tablets): zero buttons in autopilot; tap or press & hold
  anywhere (outside 72 px corner-hold zones on web, or via `host.gestures` on
  Android) to take over immediately, drag continuously to steer with
  auto-fire, and use compact translucent **Fire**, **Turbo**, **Hyper**, and
  **Auto** buttons while playing. Switch to **Classic 1991 Rotate + Thrust**
  in settings for virtual rotation/thrust controls.
- Desktop: `WASD`/Arrows steer (Smart 360° or Classic Rotate+Thrust), `Space`
  fires, `Shift` turbo, `E` shield/hyper-jump, `Esc` autopilot; left-click
  takes over and fires while following the cursor, right-click shields/jumps.
- Catalog keys: `E` shield/hyper-jump, `H` cycle HUD, `L` cycle display look,
  `N` fresh level 1 patrol.
