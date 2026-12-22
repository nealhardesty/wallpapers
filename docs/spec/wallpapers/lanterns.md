### 10.14 Lantern Festival (`lanterns`, owner pick)

Paper sky lanterns rising from a lakeshore into the night, with their
reflections trembling on the water. Tap to release one.

- **Lanterns:** each one's position is a pure function of its age, so the sky
  is pre-seeded by age (the first frame is already full) and identical at any
  fps. It rises with drift and sway, shrinks with height, and fades into the
  stars at the top. Sprites are baked per tint at 14, 28 and 56 px; the flame
  is an additive glow flickering by alpha.
- **Lake:** a perspective lake under a cached far shore and hills. A
  reflection is the sprite stretched in three independently wobbling slices,
  which reads as ripples without any per-pixel work.
- **Flow:** a fixed pool of `count + 12`, recycling the furthest-flown.
  Releases come from watchers, boats and the far shore, `releases` a minute; a
  tap releases one from the shore under the pointer.
- **Settings:** `count` (70, scaled by density), `releases` (24), `colour`
  (warm paper, mixed), `reflections`, `touch`. Key `L` or `Space` releases one.
- **Cost:** low; `motion: 'slow'`. Low reflects every other lantern as one
  plain copy.
