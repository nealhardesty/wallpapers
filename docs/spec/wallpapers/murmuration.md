### 10.13 Murmuration (`murmuration`, owner pick)

Thousands of starlings at dusk over a marsh, swirling in one shape-shifting
cloud, and splitting when a falcon dives through.

- **Flocking:** the birds fly in 3D, each steering by its **seven nearest
  neighbours**, not a fixed radius, following the field study that found
  starlings track a fixed number of neighbours (Ballerini et al., PNAS 2008).
  This is what makes the flock hold together and ripple in waves. Neighbours
  are found on a counting-sort grid and re-searched every ~0.1 s, all in typed
  arrays.
- **Shape:** the flock is held in a turning, breathing flattened ellipsoid,
  which gives the ribbons and veils of real murmurations.
- **Falcon:** hover is the falcon (drag on touch), and a tap sends a wild one
  diving; left alone, one passes now and then. Birds flee it, and the alarm
  passes along the neighbour links as a wave.
- **Cycle:** the flock arrives, swirls for `minutes`, then funnels down into
  the reeds to roost (~40 s) while the sky darkens; after 12 s of night with
  no frames, a new evening starts with a new flock.
- **Drawing:** the dusk sky, marsh and reeds are cached. Birds are small dark
  marks with a wing flicker, all in four filled paths a frame.
- **Settings:** `birds` (3,000 on High, scaled by density), `skyPalette`
  (amber dusk, pink dusk, grey winter), `falcon` (pointer, auto, off),
  `minutes` (0.5–15), `touch`. Keys `D`, `R` and `N`.
- **Cost:** medium, for the flocking, not the drawing: 24.6% busy at High.
