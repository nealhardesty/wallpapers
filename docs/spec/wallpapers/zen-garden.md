### 10.11 Zen Garden (`zen-garden`, owner pick)

Raked sand seen from above. Drag to rake; the wind slowly smooths what you
draw; an unseen gardener tends it when you don't.

- **Sand:** three cached layers (the clean base, the garden, stones and
  light), copied by dirty rectangle.
- **Rake:** a stroke drags several parallel tines, `grooveSpacing` apart,
  smoothed with Catmull-Rom on the pointer path. Each tine lays clean sand
  under itself, then a groove and a ridge offset sideways, lit from the upper
  left, so the grooves read as depth; tines bend radially round stones.
- **Stones, moss, leaves:** up to seven stones (default four) with moss
  collars, placed from a seed. Now and then a maple leaf (autumn) or a petal
  (spring) drifts in and settles; `season` follows the date, or pins one, or
  is off.
- **Wind:** lays the base back over the sand at an alpha that leaves 5% of a
  groove after `fadeMinutes`, at most every 3 s: one full-screen draw every
  few seconds, not every frame.
- **Gardener:** after `gardenerDelay` without input, an invisible rake
  draws a classic pattern (straight rows, then concentric rings round each
  stone), one slow stroke at a time, so it's alive without touch.
- **First frame:** a fully raked garden, rows and rings.
- **Settings:** `stones`, `sand` (white gravel, dark slate, warm sand),
  `season`, `tines`, `grooveSpacing`, `fadeMinutes`, `gardener`,
  `gardenerDelay`, `touch` (rake, ignore). Keys `N` new stones, `R` rake, `E`
  smooth.
- **Android:** swipes between home screens don't rake (`host.gestures`).
- **Cost:** frames only for strokes and falling leaves; otherwise
  `idleUntil` the next gust, gardener stroke or leaf.
