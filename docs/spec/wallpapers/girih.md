### 10.7 Girih (`girih`, owner pick)

Islamic geometric star patterns that slowly breathe from one form into
another.

- **Method:** Hankin's "polygons in contact". Start from a base tiling
  (square 4.4.4.4, hexagonal 6.6.6, 4.8.8, 3.12.12, 4.6.12). From the
  midpoint of every edge draw two rays at the contact angle θ, and stop
  each at the first crossing with a neighbour's ray. Partner rays meet on the
  vertex bisector at |MP| = ½·sin(α/2)/sin(θ+α/2); stars and vertex kites tile
  each polygon. Sweeping θ (`minAngle` to `maxAngle`, 22°–78° by default)
  morphs one tiling through a whole family of star patterns, and each base
  tiling has its own family.
- **Shared:** the geometry is `web/wallpapers/shared/girih-geometry.js`;
  Stained Glass's geometric design (§10.8) uses it too.
- **Animation:** θ eases between seeded targets, holds for `holdSeconds`,
  then moves on; every `tilingEvery` holds the base tiling crossfades to
  another (CSS opacity on a second canvas).
- **Interlace:** strands cross only at edge midpoints, where "the ray towards
  the next vertex goes over" makes the bands alternate over and under
  everywhere. Cells are filled from a palette: zellige, lapis, plaster, Iznik
  or night.
- **Truchet** is the other `style`: quarter-circle tiles flipping in slow
  diagonal waves.
- **Settings:** `style`, `baseTiling` (cycle, or one), `palette`, `scale`,
  `holdSeconds`, `morphSeconds`, `tilingEvery`, `interlace`, `bandWidth`,
  `medallions`, `minAngle`, `maxAngle`. Keys `N` and `T`.
- **Cost:** the pattern is redrawn only while θ moves; a hold produces idle
  frames. Patina and the slow sheen are compositor-blended overlays, and Low
  drops the sheen.
- **Test:** the generator is pure; unit tests check every tiling from 15° to
  85° for closed cells, no gaps and straight crossings.
