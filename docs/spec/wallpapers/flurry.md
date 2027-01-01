### 10.57 Flurry (`flurry`, owner request)

A faithful JavaScript + WebGL port of Calum Robinson's iconic **Mac OS X 10.2
Jaguar** screensaver (`calumr/flurry`, 2001–2002, BSD 3-Clause License;
credited in `THIRD_PARTY.md`).

**Files.**
- `flurry-sim.js`: pure deterministic multi-Flurry physics port (`FlurrySim`,
  no DOM, unit-tested in `tools/tests/retro-mac.test.mjs`). Ports `Star.c`,
  `Spark.c`, `Smoke.c`, `Gl_saver.h`, and `FlurryUtils.m` with Calum's exact
  constants (`seraphDistance = 2000`, `fieldRange = 1000`, `gravity = 1500000`,
  `streamBias = 7.0`, `streamSpeed = 450`, `incohesion = 0.07`,
  `streamSize = 25000`, `drag = 0.9965^(dt*85)`).
- `flurry-gl.js`: WebGL 1/2 renderer (`FlurryArt.GlFlurryRenderer`,
  `preserveDrawingBuffer: true`) porting `Texture.c`'s exact 8×8 animated
  speckled 256×256 cosine smoke atlas (`SpeckleTexture` + 2× `SmoothTexture`,
  cycling `animFrame` 0..63 per frame), `GL_LUMINANCE_ALPHA` modulation with
  `GL_SRC_ALPHA, GL_ONE` additive blending, `Smoke.c`'s tapered stretched
  filament quad geometry, and `FlurryView.m`'s dark persistence veil. Falls
  back automatically to Canvas 2D if WebGL is unavailable.
- `flurry.js`: manager (`FlurryAnimationManager`), boot warmup (80 ticks + 24
  persistence renders so frame 1 is already blooming), pointer/touch gravity
  attractor via `host.gestures`, and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Presets and configuration.** Includes Calum's authentic multi-Flurry presets
— **Classic** (5 streams, `tiedye`), **RGB** (3 independent 3-stream Flurries
in red/green/blue), **Water** (9 single-stream blue Flurries), **Fire**,
**Big Flurry** (12 streams, `slowCyclic`), **Psychedelic** (10 rainbow
streams), **Insane**, **Cycle presets**, and **Custom** — plus color mode
overrides, brightness, trail decay, stream count, field speed, spark gravity,
stream spread, ribbon thickness, and pointer/touch gravity pull. Shortcuts:
`P` next preset, `L` next color mode, `Space` outward surge.
