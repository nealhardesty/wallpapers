### 10.59 Fuzzball Alert (`fuzzball-alert`, owner request)

A dedicated retro Macintosh tribute to *Star Trek: The Screen Saver*'s
**Tribbles** (1992), reimagined with original plush procedural fuzzballs,
retro starship compartments, 2D pile physics, and golden transporter
beam-out sweeps.

**Files.**
- `fuzzball-logic.js`: pure deterministic simulation (`FuzzballLogic`, no
  DOM). Handles overhead air-duct chute drops, geometric fuzzball
  multiplication, visual purr ripples, spatial-hash circle-stacking physics
  above `host.insets.bottom`, and the `normal → alert → beaming` cycle that
  dematerializes the pile once it reaches `beamFill` while leaving three
  cheeky survivors to start the infestation over.
- `fuzzball-art.js`: offscreen plush fur sprite baker (radial tuft strands,
  mottled coats, optional peeking blink eyes) and cached retro starship
  bulkhead backdrops (`Grain Cargo Bay`, `Command Bridge`, `Transporter Room`,
  `Deep Space`) plus Red Alert strobe and golden transporter beam curtains.
- `fuzzball-alert.js`: manager (`FuzzballAlertAnimationManager`),
  `host.gestures` tap-to-pet/split and drag-to-toss physics, and catalog
  shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Settings and shortcuts.** Configurable fur palette (`Classic warm earth
tones`, `Cosmic pastels`, `1989 Mac monochrome`), multiplication speed,
fuzzball size, classic hidden vs. peeking eyes, visual purr ripples,
compartment room, and beam-out pile height. Shortcuts: `B` beam out now,
`D` open overhead grain chute, `P` next fur palette, `R` next compartment.
