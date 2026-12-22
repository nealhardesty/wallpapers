### 10.10 Synthwave (`synthwave`, owner pick)

The retro drive: a neon grid rushing towards a striped sun, wireframe
mountains, palms sliding past.

- **Grid:** the lines sit at fixed world positions, placed by 1/z, and the
  camera's distance advances by clamped elapsed time (`SynthwaveGrid`,
  unit-tested at 10–120 fps; the smoke run measures 3.00 units/s at 20 and
  60 fps). The haze is the grid redrawn into a quarter-size buffer and added
  back with `lighter`: glow without `shadowBlur`.
- **Sun:** a gradient disc with horizontal gaps, born a third of the way down
  and widening towards the horizon; cached, then clipped per frame.
- **Layers:** stars, scanlines and wireframe mountains (all cached), palm
  silhouettes with a neon rim on the road side, and a highway with the odd
  overtaking car.
- **Settings:** `palette` (outrun magenta, vaporwave pastel, ice blue,
  sunset orange), `speed`, `palms`, `mountains`, `road`, `scanlines`,
  `sunStripes`.
- **Cost:** low. Low draws every other grid line and drops the haze.
