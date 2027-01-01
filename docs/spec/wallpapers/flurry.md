### 10.57 Flurry (`flurry`, owner request)

An authentic recreation of Calum Robinson's iconic **Mac OS X 10.2 Jaguar**
screensaver (2002), built with pure deterministic particle physics and a
WebGL additive-blending renderer (with automatic Canvas 2D fallback).

**Files.**
- `flurry-sim.js`: pure simulation (`FlurrySim`, no DOM, unit-tested in
  `tools/tests/retro-mac.test.mjs`). Implements the original Star + Sparks +
  Smoke architecture: a multi-harmonic central Star emits pooled Smoke puffs
  toward `N` orbiting Sparks; every Spark attracts every puff by inverse-square
  gravity, with an `8×` stronger pull from its own stream's Spark to produce
  Flurry's signature whipping aurora tendrils.
- `flurry-gl.js`: WebGL 1/2 renderer (`FlurryArt.GlFlurryRenderer`,
  `preserveDrawingBuffer: true`) that draws a frame-rate-independent dark
  persistence veil followed by a single additive (`GL_SRC_ALPHA, GL_ONE`)
  vertex batch of velocity-stretched smoke quads textured with a procedural
  64×64 `(1 − r²)²` radial puff. Falls back automatically to Canvas 2D if
  WebGL is unavailable.
- `flurry.js`: manager (`FlurryAnimationManager`), boot warmup (90 physics
  ticks + 22 persistence renders so frame 1 is already blooming), pointer/touch
  gravity attractor via `host.gestures`, and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Presets and configuration.** Includes **Classic** (5 streams, slow cyclic
Mac OS X Jaguar palette), **RGB**, **Water**, **Fire**, **Psychedelic**,
**Insane**, **Cycle presets**, and **Custom**, plus color mode overrides,
brightness, trail decay (`fade`), stream count, field speed, spark gravity,
stream spread (`incohesion`), ribbon thickness, and optional pointer/touch
gravity pull. Shortcuts: `P` next preset, `L` next color mode, `Space` outward
surge.
