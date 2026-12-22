### 10.29 Frost on the Glass (`frost`, owner request, November 2026)

The third of the owner's four Christmas wallpapers. We're outside on a
cold night, looking in through a frosted window: behind the glass a warm
room out of focus, and a Christmas tree that's only a dark cone and the
soft discs of its lights.

- **The frost** (`FrostLogic.grow`) grows tip by tip. Seeds sit along every
  pane's edges, deeper toward the corners (the coldest glass), with fans
  of long stems from each corner; corners start at once, mid-edges later,
  over the first half of `growMinutes`. Each tip steps about a pixel and a
  half at a time with a little wander and drops side branches on both
  sides at ice's sixty degrees, each a share of what its parent has left,
  four generations down: fern frost. A coarse occupancy grid stops a tip
  where another stem's ice is as coarse as its own (a stem runs on through
  a neighbour's twigs, a twig stops at anything), which is what fills the
  glass without a tangle. Ice is laid a pixel or so at a time (a slow tip
  would otherwise stack dabs into bright balls), with a milky haze where
  it's dense and places for glints.
- **The light:** the frost is a mask over its own colour, a cold
  blue-white plus the room blurred and shone through, so it glows amber in
  front of the tree and stays cold in dark corners. Glints: light catching
  a facet now and then (`sparkle`, an effect shed on Low).
- **Doodles** (`doodles`, about every `doodleMinutes`): someone inside
  draws with a fingertip where there's frost to draw in: a heart, a star, a
  smiley, a cat's paw print, a tree, or NOEL, written left to right from
  inside and so backwards from out here. Christmas Eve and Day: trees,
  stars and hearts. A minute or two later new crystals grow back into the
  line.
- **The thaw** (`cycleMinutes`, 30; 0 never): the room's warmth clears each
  pane from the middle out over 40 s, and frost starts again from the
  corners.
- **Touch:** drag to draw in the frost; tap to breathe on the glass (a
  round clear patch, fogged for a few seconds). Both grow back.
- **The room** (`frost-art.js`): painted sharp at a quarter size and blurred
  up: warm walls, a lamp, the fire's glow off to one side, a sofa's back,
  the tree in tiers. The tree (configVersion 2, 2026-11-11): `treeStyle`
  a fir, a Charlie Brown tree (a bent sapling in lighter brown so it shows
  through the blur, five drooping branches with a few dabs of needles, a
  blanket round its foot, one big red disc for its ball and three bulbs,
  the lot of it) or none; `treeSize` and `treeWidth` scale it;
  `lightCount` (0–200) sets its bulbs before the screen's size scales them. Its lights wind round it in a spiral, the nearer ones
  bigger; each a bokeh disc, brighter at its rim, twinkling slowly
  (`twinkle`), with a star and a few far lamps. Warm, coloured, icy blue or
  candlelight; the tree left, middle or right; `blur` sizes the discs.
- **The window:** one, two, four or six panes (turned for portrait), the
  frame white, wood, green or red, moonlit, its bevels catching the room's
  light; snow drifted on the sill and on each glazing bar, glittering.
  Frame width (0–3×, the outer frame and sill together) and glazing bars
  (0–3×) scale independently; at 0 the glass runs to the screen's edges
  and the drifts go with what they sat on. Bevels are clipped to the wood,
  so they never spill onto the glass.
  Snow falls outside (`snow`), a few big soft flakes close by, and now and
  then a flake sticks to the glass as a six-armed crystal and fades.
- **Cost:** see §4.8. Bench (phone, 4× throttle): 8.3% Low, 16.7% Medium;
  a thaw or a doodle about 17–27% on Medium. Smoke: frost on frame one and
  growing; ten frames a second at most with no snow; D draws and the glass
  under the line is clear after; B fogs it; a drag clears a line and
  queues regrowth; T thaws and it starts again. Unit: panes by kind and
  orientation, seeds (on the edges, corners first and furthest), the grid's
  rules, growth (on the glass, sixty degree branches, four generations, no
  stacked dabs), every doodle traces and NOEL is mirrored, the festive days.
- **Seasonal:** December's list (§4.2).
