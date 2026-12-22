### 10.15 Rainy Window (`rainy-window`, owner pick)

A city at night seen through a fogged window, with drops running down the
glass. Window lights in the city follow the real hour; your finger draws
in the fog.

- **City:** a seeded skyline (downtown, harbour, hills), built into a sharp
  layer and a half-resolution blurred one (by downscale and upscale) once per
  resize; a switched window re-blurs only its patch. Lit windows follow
  `RainyCity.litShare(hour)`: 2,042 at 22:00 against 134 at 03:00 in the smoke
  run. Car headlights pass in the street below; an aircraft light blinks.
- **Fog:** a half-resolution mask decides where the glass is clear. The
  blurred city shows where it's fogged; the sharp city shows through the
  trails. Drops and fingers clear it, and it regrows in 7% steps timed by
  `fogReturn`.
- **Drops:** pooled. They grow, stall, run once heavy enough, merge by volume
  and shed beads. Each is an upside-down clipped copy of the sharp city with a
  baked rim, which looks like refraction.
- **Settings:** `rain` (drizzle to downpour), `dropSize`, `fog`, `fogReturn`,
  `fingerDrawing`, `city`, `palette` (sodium orange, neon, blue hour),
  `traffic`. Key `W`.
- **Cost:** Low drops the mask (no fog, just drops on a softened city) and
  scales the drops by its density.
- **Not built:** rain that follows §10.2's weather.
