### 10.60 Starship Patrol (`starship-patrol`, owner request)

A dedicated retro Macintosh tribute to *Star Trek: The Screen Saver*'s
**The Mission** (1992), following an original explorer cruiser (*USS Odyssey*,
`NX-407`) through six animated deep-space encounters bridged by dramatic
warp-streak jumps.

**Files.**
- `starship-logic.js`: pure deterministic voyage state machine
  (`StarshipLogic`, no DOM). Cycles smoothly through six encounters —
  *Strange New World*, *The Warning Buoy*, *Frontier Starbase*, *Nebula
  Anomaly*, *Border Standoff*, and *Transporter Orbit* — with 3D streaming
  starfields, warp transitions, supply pods, and interactive sensor scan pings.
- `starship-patrol-art.js`: procedural pixel/retro sci-fi artwork for the
  *USS Odyssey*, emerald cloaking cruisers, ringed gas giant and terra worlds,
  a 3D-projected tumbling geometric warning buoy, multi-tier orbital starbase,
  crystalline nebula entity, and optional retro bridge viewscreen bezel with
  blinking telemetry console LEDs.
- `starship-patrol.js`: manager (`StarshipPatrolAnimationManager`), tap-to-scan
  deflector beam via `host.gestures`, and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Settings and shortcuts.** Pin any single encounter or cycle all six,
adjust encounter duration and cruising speed, switch viewscreen chrome
(`Minimal stardate`, `Classic bridge bezel`, `Borderless deep space`), and
pick display style (`1992 Mac Vivid Color`, `Warm CRT Scanlines`, `Amber
Tactical Monitor`). Shortcuts: `N`/`Space` warp jump to next encounter, `S`
sweep sensor scan, `V` cycle viewscreen, `L` cycle display style.
