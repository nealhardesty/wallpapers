### 10.23 Fireplace: realistic wood (owner request, 2026-10-29)

The flames were good; the logs were cartoon pipes (rounded rectangles with
stripes and an end cap at each end). `fireplace-wood.js` (`FireplaceWood`,
geometry unit-tested in `tools/tests/fireplace.test.mjs`) replaces them:

- **Shape.** Each log is an outline sampled along its length: taper, bow,
  knots that swell one edge, and branch stubs. One cut in three is split
  (`half`: flat side up; `quarter`: a wedge, apex up), showing a band of
  fibrous split face. Species follow the flame palette: oak (furrowed),
  birch (papery, lenticels, peeling curls), pine (plates), driftwood
  (bleached, no bark).
- **One end.** Perspective shows only the end turned toward the screen's
  middle: growth rings around an off-centre pith (arcs around the apex for
  split wood), heartwood, drying checks, faint saw kerfs, the bark rim and
  char creeping in from it. The far end is a ragged back outline. Body and
  both ends wind the same way, so one `Path2D` unions them.
- **Alligator char.** Blocks laid out around the circumference (s) and
  projected, so they crowd toward the silhouette. The circumference is cut
  into bands with their own columns, so no crack runs the whole way round,
  and cracks across the grain are wider than those along it. A soft char map
  (5 px grid, `putImageData` at bake time only) masks the blocks and the glow,
  so the char's edge follows the burn, not the blocks.
- **Light from below.** Painted in daylight colours, then multiplied by a
  firelight grade (dark top, warm underside). Logs over another shade it
  (a bake-time `shadowBlur`). Contacts with other logs and the bed are found
  by sampling edges; they char deepest and glow hottest.
- **Breathing glow.** Each log's glow (a warm bloom, a thin hot core only on
  the hottest cracks, the underside's coal light, the flame-lit rim) is cut
  into feathered zones along its length whose weights sum to one, so zones
  pulsing apart never show a seam. Neighbouring zones read nearby noise, so a
  brightening rolls along a log. The rim follows the flame root behind it.
  Pops flash their zone.
- **Coal bed and iron.** A lumpy heap of chunks (live, char, ash), glowing in
  the gaps, in feathered tiles that breathe and burn harder under strong
  flame; settings Coal Bed (depth) and Ironwork (grate, andirons, none).
  Below the ground line is hearth stone, hiding the logs' buried undersides.

**More wood, and a fire that behaves (owner request, 2026-11-11: "the
logs need more options (like broken logs, half logs, sticks etc). The fire
itself could be more realistic"; research in the session's brief: how
wood is stacked and burns, buoyant-flame puffing, the blue at the base;
configVersion 2).**
- **Pieces** (`pieces`, a multi-select; `pickWood` filters the palette's
  mix): rounds, splits (halves and quarters), kindling sticks and twigs
  (thin, short, placed by the stack, one knot or none, no stubs), snapped
  ends (`torn`: the shown end's outline ragged at 0.3 and, instead of
  rings, splinters of pale wood fanning from the pith with torn fibres
  between), and punky wood (a species: rotten through, grey-brown, bleached
  bark, few rings). Logs laid across the stack (`endOn`) show nearly their
  whole end (`faceRx` 0.92 R).
- **Stacks** (`stack`, key W, since K is the player's; `FireplaceWood.stack`, pure and
  unit-tested): the heap (the old rows, kindling on top of a big one), a
  log cabin (long logs, logs laid across them end-on, long logs again), a
  teepee (leaning from both sides to an apex, twigs inside), top-down (big
  rounds under, splits, then sticks and twigs on top), a lean-to (splits
  leaning on one big log), a backlog (one great round at the back with two
  or three in front) or kindling alone. Every stack is a list of shapes,
  back to front, for `makeLog`.
- **The flame:** *Tongues* draws each sprite taller than wide, more while
  it is young and hot (a column) and less as it breaks up (0 is the old
  round, gassy fire); *Puffing* modulates every root's strength and the
  emission at the puffing rate of a buoyant flame (1.5/√D Hz for a hearth
  D metres across, about two a second here), each root a little off the
  others' beat, so tongues detach; *Blue at the roots* draws a blue sprite
  under each root where the gas burns clean before it soots, faint in a
  blaze and plainer as the fire dies down; *Heat haze* (`haze`, an effect
  on High) draws strips of the frame above the wood a pixel or two to one
  side, swaying with time and height, so the wall wobbles through the hot
  air.
- **The burn** (`burn: 'cycle'`, `burnMinutes`, key L): the fire's level
  (`fireLevel`) falls from 1 to 0.35 over the cycle (emission, flame life
  and every root follow it; the blue grows), then the topmost log burns
  through and drops into the heap with a burst of sparks and a flare of the
  roots under it, and a fresh log falls from above onto the stack, lands
  with sparks, steams from its ends for twenty-five seconds (white puffs,
  the smoke system with a `steam` flag and its own sprite) and chars as it
  catches (re-dressed and re-baked six times over seventy seconds, from
  bare wood to the Char setting), while the level climbs back over fifty
  seconds. The heap keeps at most three fresh logs; the oldest is buried.
  Steady fires (the default) stay at level 1.

Costs: a 60–70 ms bake per resize on a desktop, about 3.5 MP of layers at
10 logs; per frame, one blit per log plus about three per zone; the haze
about forty strip blits of the frame's width on High only. Bench before
the 2026-11-11 additions 4.7 / 9.0 / 18.7% busy.

Hard-won:
- `destination-in` scales by the fill's alpha. A mask fill that inherits a
  translucent `fillStyle` silently dims the whole layer (it took the warm
  glow to 5%). Set an opaque fill first.
- A dim yellow ember reads as olive. Dim must be deep red; only the hottest
  cracks get the orange-yellow core, and it doesn't accumulate.
- Two round knots side by side read as eyes. Knots are lenses along the
  grain, birch scars long bands around the trunk, one at a time.
