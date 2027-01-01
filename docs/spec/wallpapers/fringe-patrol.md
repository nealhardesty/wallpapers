### 10.61 Fringe Patrol (`fringe-patrol`, owner request)

A faithful retro Macintosh tribute to Ben Haller's 1991 *More After Dark*
arcade screensaver **Lunatic Fringe**, built as a self-playing deep-space
wallpaper by default (zero on-screen buttons in autopilot) with instant
takeover on touch, mouse, or keyboard.

**Files.**
- `fringe-logic.js`: pure deterministic toroidal arcade simulation
  (`FringeLogic`, no DOM, unit-tested in `tools/tests/retro-mac.test.mjs`).
  Implements the open 3,000 × 3,000 toroidal sector, authentic **5-system ship
  damage model** (Shields, Weapons, Thrusters, Radar, Hull — damaged weapons
  sputter, damaged thrusters slow acceleration, damaged radar flickers), seven
  whimsical alien species (**Cosmic Chicken** dropping explosive eggs,
  inflating **Puffer**, charging **HammerHead**, 4-way **MultiBlaster**,
  **Seeker Eye**, **Mine Layer**, and wave-boss **Mothership**), six
  collectible power-up pods (Spread, Rapid, Hyper Laser, Invulnerability
  Shield, Turbo Thrusters, System Repair), skilled autopilot AI, and
  persistent high-score records (`wp:fringe-patrol:records`).
- `fringe-art.js`: retro 1991 Mac arcade Canvas 2D renderer (`FringeArt`) with
  parallax starfield, ship & enemy animations, touch steering reticle, corner
  sector radar, adaptive 5-system status HUD, and optional CRT / Green
  Phosphor display looks.
- `fringe-patrol.js`: manager (`FringePatrolAnimationManager`), fixed 60 Hz
  accumulator, clean autopilot default (zero buttons until playing), smart
  360° finger-follow touch steering with auto-fire (plus optional Classic 1991
  Rotate + Thrust mode with virtual buttons when playing), mouse follow/aim,
  and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Controls and shortcuts.**
- Touch (phones/tablets): zero buttons in autopilot; tap or press & hold
  anywhere (outside 72 px corner-hold zones on web, or via `host.gestures` on
  Android) to take over immediately, drag continuously to steer with
  auto-fire, and use compact translucent **Fire**, **Turbo**, **Hyper**, and
  **Auto** buttons while playing. Switch to **Classic 1991 Rotate + Thrust**
  in settings for virtual rotation/thrust controls.
- Desktop: `WASD`/Arrows steer (Smart 360° or Classic Rotate+Thrust), `Space`
  fires, `Shift` turbo, `E` hyper-jump, `Esc` autopilot; left-click takes over
  and fires while following the cursor, right-click hyper-jumps.
- Catalog keys: `E` hyper-jump, `H` cycle HUD, `L` cycle display look, `N`
  fresh wave 1 patrol.
