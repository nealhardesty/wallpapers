### 10.53 Aurora Cabin (`aurora-cabin`, owner request, 2026-12-07; **built 2026-12-07**)

A lone log cabin in deep snow under a faint, slowly drifting aurora in
pale green. Smoke curls from the stone chimney, the windows are warm and their
light lies in pools on the snow, and now and then reindeer cross by the
frozen lake. Owner: "realism (with the appropriate painterly
style) is key here. Reindeer, squirrels, fox, racoons are all fair game as
well. The cabin should be realistic. The forest should be realistic.
Christmas decorations should be configurable."
Owner, on review (2026-12-08): the aurora "looks like green lightning",
make it subtle and realistic; the day's snow is hard to see; the far
mountains are boring; some birch twigs float free of the tree. All four
fixed (below).
Owner, on review (2026-12-08, second pass): "be more accurate to a real
aurora. Do your research. It's better now, but still seems too jerky and
not fluid." The jerk was two bugs, and the aurora is now drawn every frame
as ribbons from what real-time footage and the literature say (§10.53.7).

**Rules it keeps.** Realistic means painted and lit, never flat vector
(Lone Tree's plates and brush, §10.48.2). No pink or magenta anywhere: the
aurora's lower border is a pale grey-green, never the nitrogen pink (and
no red fringe either), and its top fades through a cooler teal to nothing
(the faintest violet-blue at the top only on strong nights); the string-light palettes have no rose; the wreath's bow and
the presents are deep red, green, gold, blue and white. The unit tests scan
every colour in `cabin-art.js`, the palettes and the aurora's profile, and
the smoke check reads the aurora's pixels. Animals only if seamless (see
below).

**Files.** `cabin-logic.js` (pure: camera, ground, cabin frame, openings,
the windows' pools, layout, decorations, the aurora, smoke), `cabin-art.js`
(the painting), `cabin-animals.js` (the visitors, on Lone Tree's
`lone-animals.js`), `cabin-aurora.js` (the aurora's WebGL ribbons),
`aurora-cabin.js` (the manager). It loads Lone Tree's
`lone-logic.js`, `lone-art.js` and `lone-animals.js` and uses their brush,
plates, `paintFir`, `farFir`, `moonDisc`, glows and animal rigs; Lone Tree
exports those (`makeLayer`, `both`, `firShapes`, `paintFir`, `farFir`,
`moonDisc`) with no change to its behaviour, and its animals take two
optional fields (`a.like`, a rig to borrow, and `a.K`, its proportions,
with `K.scale` in the bear's pose) that Lone Tree never sets.

#### 10.53.1 The scene

- **Camera.** 3.4 m up (a rise in front of the cabin, so the lake reads),
  looking north. The cabin (8.2 × 6 m, 26 m out, turned 0.38 rad so its left
  gable faces the lake) takes about a third of a landscape screen's width at
  64% across; on a portrait screen 62% of the width, centred. Its front
  corner's foot sits at 75% of the usable height, above `host.insets.bottom`.
- **Land, far to near.** Two far ranges of snow-covered peaks (each
  modelled from a ridged-noise height field stretched downslope, painted at
  half size: gullies and spurs from the crests, faces toward the moon lit,
  the spurs with a lit edge on the moon's side and a crease on the other,
  crests catching the light; above a ragged treeline, rock in the scoured
  gullies and in broken bands across the steep faces, snowfields smooth and
  bright in the high basins; below it, spruce forest in stands, the trees
  taller than wide with snow between, climbing higher on the spurs, the
  gullies left bare as avalanche paths, thinning upward to clumps; the
  nearer range less hazy than the far one, the feet lost in the air between
  them; the aurora's light on the upper slopes); wooded hills behind the
  cabin (ranks of `farFir`); the open ridge across the left at 110 m
  (`crestPx`), wind-scoured with rocks and a cornice, spruce along its foot
  thinning upward in clumps (lit on the moon's side, snow on their boughs)
  so its crest stays open; the frozen lake to the left (dark ice at alpha 0.66 to 0.82 that
  lets the sky and the aurora's reflection through, snow drifted across it);
  the spruce woods behind and right of the cabin, sparse firs on the lake's
  shore, five close ones, three birches (the white trunk, then a leader on
  up to the tip, every branch from the trunk's edge or a joint of the
  leader and every twig from its branch, so none floats); the meadow in depth strips (the
  knoll, the rolls and the haze from the geometry), drifts lit on the moon's
  side; the trodden path from the steps; a near drift with a wind-carved
  cornice (a lit lip over a blue hollow, its face in soft shade with
  sastrugi, each ripple lit along its crest with a blue lee), dry stalks and
  willow twigs; glints that sparkle now and then in the near snow.
- **The roof's snow** is a thick load (0.55 m) rounded over the eaves and
  rakes, with soft swells, brushwork down the fall line, wind-scoured
  patches near the ridge with the shakes showing, and shading toward the
  ridge; it takes a little of the aurora's light, not enough to go mint.
- **The cabin.** Round logs in courses (lit along the top, shaded below,
  checks, snow lodged on them) over pale chinking, on a fieldstone footing;
  saddle-notched corners with the logs' round ends interleaved, pale with
  rings; a steep roof (pitch 0.86) under a soft, heavy load of snow, its
  edge rounded over the eaves; a full-width cat-slide porch roof, posts,
  balustered rail with snow on it, two steps, snow drifted against the porch;
  icicles along the eaves and the rakes; a fieldstone chimney up the lake
  gable (hearth and stack, a shoulder and a cap with snow, a clay flue standing
  out of the cap's snow: the smoke and the sparks leave from its mouth, not the
  chimney's face); three mullioned
  windows (3×2 and 2×2 panes) with trim, curtains tied back, snowy sills; a
  plank door; the woodpile under a lean-to past the right corner, split ends
  to us.
- **Pools.** A lamp 1.6 m inside each window, 2.55 m up; rays through each
  pane (muntins between) are marched to the surface (`windowPool`: the porch
  floor under the porch, else the snow) and drawn small, blurred once, into
  the warm plate, so the light lies in pane-shaped patches with the bars'
  shadows between. Where a warm light falls the cold light is drowned out:
  each warm plate has a cut (white less the plate × a cold colour) that is
  multiplied over the land before the light is added, so lamplit snow is
  gold, not a pale mix of gold and blue (the deco plate too, for warm white
  and gold lights).

#### 10.53.2 Plates and frame

- **Plates** (`cabin-art.js`, Lone Tree's method): `amb` (the sky's and the
  moon's light), `warm` (the lamps: the glass, the pools, the cabin's light on
  near things), `deco` (string lights, the lit spruce, the lantern) and a
  quarter-size `sky` plate (how much of the aurora's light falls on a
  surface: snow facing the sky most). Nearer shapes are black in the light
  plates; the light plates fade to nothing 70 px inside their box; bare ice has no light
  plates, so it stays see-through. The layers (sky, hills, land, near) are
  brushed after the underpainting, land first, with more colour jitter than
  Lone Tree's (0.11), then the canvas's weave is worked in once (soft-light
  grain, its alpha restored); the day's grey sky is not brushed (it is only
  noise brushed).
- **Composite** into three canvases (sky, land, near) only when the lamps',
  the decorations' or the aurora's level or the scroll moves: amb, then the
  warm plate × the lamps' level, the deco plate × its level and the sky plate
  tinted green × the aurora's activity, added.
- **A frame:** the sky; the aurora (drawn every frame at the frame's own
  time, in WebGL onto a canvas 40% to 75% of the screen's width, added)
  and its reflection in the ice (flipped about the horizon, clipped below
  the lake's top, half strength); the land; reindeer and their prints; the
  windows' glow, flickering with the fire; the candles, the lantern, the
  bulbs (Lone Tree's twinkle patterns and filament lag), sparks; the smoke
  (puffs in three tones, warmer near the flue with the fire lit, catching the
  aurora higher up); the near visitors and their prints; the near drift;
  the snow (by day a little more of it, bigger flakes with an opaque white
  core and a faint grey rim, drawn a touch long as falling flakes look, so
  they read on the bright sky and the bright snow alike; the nearest are big
  soft discs out of focus).
- **The aurora** (`cabin-logic.js`, `cabin-aurora.js`), as real-time
  footage of a display looks, not neon and not time-lapse. Each night (noon
  to noon) has its own strength from the date (quiet, lively, strong, a
  storm; a Kp-like index for the report), × an hour curve that peaks before
  midnight, × a slow swell over minutes, + now and then a substorm's
  brightening (a few minutes, eased in and out), + a surge from a tap or A
  (it comes up over about a second, never in a frame). Three curtains, far
  to near, low over the far peaks, each a continuous ribbon whose shape is a
  smooth function of two small clocks: t (seconds) and m, a motion clock
  advanced by `auroraPace(act)` × dt (0.35 quiet, about 1.1 at act 1, at
  most about 1.5; eased over 1.5 s). Every pattern is a smooth noise
  translated along the curtain by m and morphed slowly by t; the activity
  only scales amplitudes, never a rate. Along each curtain: folds and the
  hem's festoons travel at 0.6–1.3% of the display's width per motion
  second; brightenings run along it at 2.7–6.2%/s (so on an active night
  a wave crosses the screen in 15–30 s, on a quiet one it creeps); two sets
  of fine rays slide along it, 50–80 across the display, one with the
  waves at 0.9–2%/s and a finer one the other way at 0.6 the speed (rays
  pass one another), changing at a point at about 1 Hz at most; each
  curtain breathes over 24–54 s. A fold turned edge-on is brighter (its
  columns crowd: at most 1.8×), where folds double back the sheets add.
  Rays set how high it reaches; the hem is sharp and the brightest part,
  ruffled a little with the rays, with a faint glow thrown down into the
  dark sky under it. Colour from the hem up (`auroraProfile`, as a 256 × 8
  texture): a pale grey-green near the hem (≈557.7 nm as a camera sees a
  faint display), fading through a cooler teal over a tall height, the
  faintest violet-blue at the very top only on strong nights; never pink,
  never red. Brightness saturates (a quiet glow most of the time; a storm
  or a surge is brighter but never blazes), it is added over the sky so the
  stars show through, and nothing flickers or flashes (real flickering, at
  ~10 Hz in breakups, is left out: it read as "green lightning").
  **Drawing:** each frame, 110, 150 or 200 columns a curtain by tier from
  `curtainAt` (x, hem, top, brightness, reach), three rows a column (the
  under-glow, the hem, the top, leaning a little toward the zenith), as
  one triangle list a curtain in WebGL 1 (`CabinAurora.Renderer`, additive,
  sub-pixel, no extensions); the fragment shader adds the rays per pixel
  (a sine-free hash periodic in 289, so the offsets wrap without a seam)
  and the colour; the canvas (40%, 55%, 75% of the width × the DPR to 1.5,
  × 0.6 on a software renderer, never under 300 px) is copied into the
  aurora's 2D canvas, which the frame draws and mirrors in the ice. A lost
  context, or none, draws the same ribbons in 2D: a baked strip a column
  with its alpha from `CabinLogic.rays`, a veil every five, the under-glow
  every three, on a canvas 22%, 32% or 45% of the width. A narrow
  (portrait) screen sees the middle of the display rather than all of it
  squeezed in. Faint at the blue hour, none by day. Its light on the snow
  is a desaturated green.

#### 10.53.3 Time, decorations, interaction

- **Time** follows `host.now()` via Lone Tree's `lookAt`: a grey snowy day,
  the blue hour, night. The lamps come on at dusk the first time it's seen
  that day (`wp:aurora-cabin:lit`), then the string lights bulb by bulb. By
  day the lamps glow faintly (someone's home). The moon in its phase.
  Christmas Eve (from five): a candle in every window, even with decorations
  off, and a brighter star; Christmas Day: presents on the porch and a
  runner's tracks and hoofprints across the roof.
- **Decorations:** a level (`season` by default: festive from December 1 to
  Twelfth Night, else none; `none`; `simple`: wreath, lantern, candles;
  `festive`: everything; `custom`: the seven toggles, wreath, eaves lights,
  porch-rail lights, a lit spruce, window candles, a lantern, a sled). Light
  colours warm white, classic, gold or ice; Lone Tree's twinkle patterns.
- **Taps** (`host.gestures`; a touch setting): the chimney puts another log on
  (a billow of smoke, sparks); the lit spruce steps its twinkle; the cabin
  puts its lamps out or lights them; the sky surges the aurora there.
- **Keys:** A surge, R reindeer, S a flurry, L the lamps, D decorations
  (none, simple, festive), N paint it again (a new seed, kept in
  `host.storage`), I tonight's aurora and the moon.

#### 10.53.4 Visitors

All four made the bar (judged in the scene, lit by it):

- **Reindeer**, a herd of three to six, crossing by the frozen lake at
  40 m (about 55 px tall on a laptop: the ridge at 110 m made them 20 px), the leader with the biggest antlers, followers keeping a
  body length or more and stopping when it stops; they dig for lichen.
- **A red fox** across the meadow at 18.5 m, mousing: it listens, crouches,
  leaps 0.6 to 1.1 m and dives nose first into the snow, pulls out, shakes.
- **A raccoon** after dark at 22.6 m, just in front of the porch: it ambles
  to a front window and stands up to look in (Lone Tree's bear plan, scaled),
  its eyes catching the lamplight.
- **A red squirrel** by day and at dusk at 17.5 m, bounding in fours, sitting up
  with its tail curled up its back.

Each comes in from beyond an edge and goes out the far side, on Lone Tree's
IK gaits (no sliding feet at 10 to 120 fps), lit by the scene (the sky's
light, the windows' and the lantern's nearby, the aurora from above, a cool
rim, the aurora's kept faint), masked per path by everything nearer (filled
into each path's mask as it is painted: the cabin, birches and firs in front
of the lake, the lit spruce, the porch posts and rail), leaving prints that fill in with the snow. Often, rarely or
off.

#### 10.53.5 Not in the seasonal rotation

December's list has nine entries and is taken in turn by day
(`list[(day - 1) % n]`), with Advent on the 1st, the village on Christmas
Eve, Lone Tree on Christmas Day and Bokeh on New Year's Eve. With ten, the
1st and the 31st fall on the same index (30 % 10 = 0), so Advent and Bokeh
can't both keep their days. Aurora Cabin fits cleanly at eleven (when
another December wallpaper comes along); until then it isn't in the list.

#### 10.53.6 Cost and tests

- **Cost:** see §4.8's table: at 4× throttle on the phone profile, 6.2% busy
  on Low, 10.9% on Medium, 21.0% on High at night with the aurora up
  (`&date=…T22:30`; before the every-frame aurora 7.8%, 12.7%, 16.7%: the
  WebGL ribbons cost less on the main thread than the old 12 Hz 2D strips
  did, and High pays for drawing them 60 times a second; by day 6.1%, 6.7%,
  15.2%). Painting is capped by tier (0.8, 1.4, 2.6 megapixels); the aurora
  as above; flakes and smoke × density.
- **Unit tests** (`tools/tests/aurora-cabin.test.mjs`, 11): no pink anywhere; the
  camera on four screens; the cabin's frame inverts; the pools lie on the
  surface in front of their walls; the layout (deterministic, nothing on the
  ice or in the yard, sorted); decorations by season, level and toggle; one
  aurora a night, a mix over a season, a peak before midnight; the curtains;
  the curtains move continuously (a frame's change of time and activity
  moves folds under 0.0015 of the width, the sheet under 0.01; rays change
  under 6/s at a point at the fastest pace; speeds within what real rays and
  waves look like from this far, never frozen); the smoke at 10 and 120 fps. `tools/tests/aurora-cabin-animals.test.mjs` (11):
  coats without pink, hours and rates, whole visits at 10 and 60 fps, the
  herd's spacing, no sliding feet, the raccoon's stand, the fox's pounce, the
  squirrel's fours.
- **Smoke** (`node tools/smoke.mjs aurora-cabin`): the windows warmer than the
  snow at night and the snow cool; the aurora's lit pixels green, none pink;
  the aurora's canvas over 40 frames, in WebGL and in the 2D fallback:
  every frame changed, none by more than 3× the median change per
  millisecond (the old 12 Hz redraw left most frames unchanged); a tap on
  the cabin puts the lamps out and L lights them; A surges; no
  decorations means no bulbs, custom with only the spruce its bulbs alone,
  none in March; the light-up at dusk, remembered; Christmas Eve's candles;
  each visitor in at an edge, never popping in, its path masked, prints, out
  the far side; none with animals off.

**Not done:** no sound; the ridge's woods and the cabin's back are fixed for
a seed (N repaints); smoke doesn't cast shadows on the roof; no pulsating
aurora (the dim patches that blink every 6–10 s after midnight) and no
corona overhead (the camera looks north at a display far off).

#### 10.53.7 The aurora: research and the jerk (2026-12-08)

**Why it was jerky** (measured with a 60 fps capture of the sky at
1280 × 800, every draw sampled, 8 × 8 box-averaged luminance):

1. `curtainAt` multiplied noise rates by an activity factor and by the
   epoch's seconds (`t * 0.012 * k`, `k = 0.6 + 0.4 · min(1, act)`, t ≈
   1.8 × 10⁹). The activity moves a little every frame (its swell), so the
   noise's argument jumped by hundreds of cells per redraw: at act 0.56 a
   1/60 s step moved the folds 0.011 of the width with act moving and
   0.00001 with it held, a thousand times as much; the rays' brightness 100
   times. Every redraw re-scrambled the folds and rays: random twitching,
   not motion. (At act ≥ 1, storms, it froze instead.)
2. The aurora was redrawn at most 12 times a second: 20% of 60 Hz frames
   changed (the rest identical), frame-to-frame change CV 2.09, the
   biggest step 9× the mean.

After (the same capture): every frame changes, CV 0.07, the biggest step
1.2× the mean; the second difference over the first 0.91 (a lively night)
and 0.68 (a storm) against 1.93 before (√3 is pure noise). A space-time
slice of one row shows the old as horizontal bands every five frames and
the new as smooth diagonal streaks, rays crossing both ways on a storm.

**What real aurora does, and the numbers it drove** (sources in PR #132):

- *Time-lapse lies.* Most aurora footage is 50–250× faster than life (Phil
  Hart, comparing real-time video with Moltke's 1899–1901 paintings); the
  real thing is often a slow glow, and an active display "dramatically
  fast… every second" (Babak Tafreshi, TWAN); strong displays need 25 fps
  (Thierry Legault). So: real-time speeds, slow when quiet, a clear
  difference when active, nothing time-lapse-fast.
- *Speeds along the arc.* Rays drift east or west at up to ~8–13 km/s
  (rocket and camera studies), structures along an arc at several km/s
  near midnight, whole arcs a few hundred m/s; folds 0–5 km/s, small curls
  to 22 km/s. Seen from a few hundred km, 5–13 km/s is ≈ 1–2.5°/s, 1–3% of
  a wide view per second: the rays' 0.9–2%/s × pace; brightenings faster.
- *Rays.* Field-aligned, down to ~5 km wide, ~15 km apart (fifty to eighty
  across a wide view at that distance), they "merge and split
  continuously", sometimes pass one another (Hallinan, UAF Geophysical
  Institute); a sharp lower border, 100+ km tall, fading upward.
- *Brightness changes smoothly.* Oxygen's 557.7 nm line glows ~0.7 s after
  it is struck, so rays brighten and fade over tenths of a second; an arc
  brightening takes ~2 s. Hence nothing faster than ~1 Hz at a point, and
  no per-frame noise. Flickering (7–13 Hz) and pulsating patches (6–10 s,
  2–20 s) exist but are left out (above).
- *Colour by height.* Green 557.7 nm peaks ~100–150 km (mean ~115 km), red
  630 nm only above ~150–200 km (its 110 s lifetime is quenched lower);
  dim aurora looks nearly colourless to the eye. Kept: a pale green hem,
  teal above, no red, no pink lower hem (the owner's rule over physics).
