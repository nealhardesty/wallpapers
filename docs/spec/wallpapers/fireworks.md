### 10.17 Fireworks (`fireworks`, owner pick)

A fireworks show over a dark skyline and lake, automatic or by tap, with a
countdown and finale at midnight on New Year's.

- **Shells:** a launch trail, then a burst type: peony, chrysanthemum (with
  trails), willow (long drooping gold), ring, palm, crossette (splits
  again), strobe and crackle glitter.
- **Trails:** each particle keeps a short 30 Hz history, stroked with the
  others as a few batched `Path2D`s, rather than fading the whole screen each
  frame, so the background stays visible.
- **Smoke:** faint puffs left by earlier bursts that later bursts light up.
- **Modes** (`mode`; a tap launches a shell in all of them unless
  `tapToLaunch` is off):
  - `auto` (default): a show with rhythm, building, lulling and ending in a
    finale every `showMinutes`, then a short pause. `FireworksShow` is pure
    (run, phase, `newYear(date)`); lulls are capped so the sky is never empty
    for more than 8 s (unit-tested over 2-hour simulations).
  - `tap`: nothing until tapped.
  - `newyear`: tap mode all year, then an automatic countdown from 23:59:50
    on 31 December (local, from `host.now()`), the year written in stars at
    midnight, a 45 s finale and a show until 00:05.
- **Scene:** a cached skyline or hills over a lake that reflects each burst as
  a soft vertical smear.
- **Settings:** `mode`, `showMinutes`, `intensity` (scaled by density),
  `size`, `palette`, `burstTypes`, `scene`, `smoke`, `reflection`,
  `tapToLaunch`. Keys `Space` or `L`, and `G`.
- **Cost:** pooled particles, capped per tier; the finale is the budget case.
  Tap and New Year modes idle with an empty sky.
- **Seasonal** doesn't use it: New Year's belongs to First Light, with Bokeh
  Christmas's countdown before midnight and Ice Lanterns' hour after it
  (`WP.NEW_YEAR`).
