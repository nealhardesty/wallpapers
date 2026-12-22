### 10.42 Torchlight Descent (`torchlight`, owner request, 2026-11-24; **built 2026-11-24**)

The owner, choosing from a list of ideas: "torchlight descent… be
creative. be whimsical. make it configurable. make it fun. bonus if there
are cats involved", in the style of §10.41 ("I love that styling"). The
idea as pitched: an alpine inn on a pass under starlight, alpenglow on the
peaks at dusk, and on New Year's Eve a snaking line of skiers with torches
winding down the mountain, each torch a moving light on the snow it passes.
That is a real alpine custom; the valley, the inn and its name are
invented, and everything is drawn in code.

#### 10.42.1 The picture (`torch-logic.js`, `torch-art.js`)

- **The camera** (`TorchLogic.camera`): the same shape as §10.41's, so its
  plates and bake take it unchanged, but lower: the eye 13 m up on a rise
  across the valley from the mountain, the horizon at 56% (a setting), so
  the mountain has the top half of the picture and the valley the bottom.
  A phone held upright stands at 17 m with the horizon six points lower.
- **The mountain is far**, so it is placed in pixels (`mountainOf`): a
  summit about three quarters of the way up the sky, a face whose width
  grows toward its foot, and for each height a depth (`faceZ`, 7.5 at the
  foot to 24 at the top) that sizes whoever is up there and, separately,
  how much air is in front of it. Its **skyline** is a massif's, not a
  cone's (`SKYLINE`, then four levels of midpoint displacement from a hash,
  rougher high up): long ridges up from either foot, a shoulder and a col on
  the left, the summit's pyramid, a notch and a gendarme on the right, a long
  shoulder down. The same in the tests as on screen.
- **The massif is painted cell by cell** (`massif` in `torch-art.js`; the
  owner, 2026-11-25: "make the mountains look more realistic… a real ski
  resort"). Cells of two plate pixels get a relief: the big flanks lean the
  way the skyline above them does (the skyline, blurred wider the deeper
  under it), and ribs and gullies fan out from the summit and wander as they
  come down (ridged value noise in coordinates radiating from the summit).
  Each cell faces left (lit, SIDEL), right (its own shade, SIDER) or square
  on by how the relief leans across it, so every rib has a lit side and a
  shaded one and the strokes laid over them follow the terrain. Then what it
  is: **rock** on the crests, where it is too steep to hold snow and in cliff
  bands that the couloirs cut through, more of it higher up; **snow** lit,
  square on or in shade, the high snow that faces the light frost to the
  plates (alpenglow at dusk, the moon at night); **forest** below a tree line
  that is lower in the bowl under the summit and higher up the ribs, with
  glades and avalanche paths down the gullies, flecked with snow; the
  **runs** groomed, brushed along the way they run, with faint corduroy low
  down; the lift's line cleared. The cells go into the plates in one go
  through the skyline as a clip (smoothed for the colour, nearest for the
  codes), and trees stand one by one along the forest's edges, in the glades
  and up to the tree line (about 1,200). The **far peaks** are the same
  method: their own crags, ribs from each summit, rock and frosted snow, the
  last of the forest low down, all blue with the air; cells hidden behind the
  mountain are not worked out. On the summit, a **cross**; under it the
  **summit station**, a long restaurant with a lit row of windows and a
  terrace, the lift's top station beside it. Below the tree line a run is
  lying snow, brighter than the forest's flanks, in the trees' shade along
  its edges, so the cuts read at a glance. Where the runs come out of the
  woods at the foot, lanes are cut through the ranks of trees at the woods'
  own depth and air (so they take the light the snow about them does),
  groomed down the middle, shaded along ragged edges, opening toward us; the
  torch run's follows the run-out across the meadow.
- **The resort's runs** (`runs`, unit-tested): the **torch run**, a broad
  corridor down the middle (`corridor`: a centre that bows a little left, a
  half-width that opens in the bowl and narrows into the trees); a **red**
  beside the lift to its station at the foot; a **blue** from the summit
  station along the left ridge and down the left flank, easing into the
  torch run's line low down to finish at the inn. Each is a dense line of
  points with its half-width, the room either side (metres, smoothed so a
  swing narrows smoothly where a run does) and how steep it is (smoothed).
- **The track** (`piste`, `track`, `at`): the torches' line, from the hut
  down five switchbacks (six upright) side to side *inside the corridor*,
  each turn rounded, then out of the woods at the foot and across the meadow
  on a smooth curve to the finish, as one line of points in pixels, each with
  its depth, its metres from the top (on the face a metre is `FACE_M`, 1.5,
  times the pixels a metre standing up to us would be: the face leans back)
  and the room either side. It only ever goes down the picture, has no
  jumps and never leaves its corridor (unit-tested on eight screens). The
  run-out is groomed, 16 m wide, with corduroy.
- **The valley** (`layout`, unit-tested): the inn at the foot of the run to
  the left, large; the finish in front of it to the right; chalets scattered
  up the valley (10 at most; none on the run, in the inn or in the figure);
  the chapel on its rise to the right; the snowcat's shed at the mountain's
  foot; the lift's station beside the run; the woods at the mountain's foot
  in ranks, open where the run and the lift come out of them; a road
  across; the Christmas tree beside the inn (in the season: from the end of
  November to Epiphany, so it is still up on New Year's morning), lamps from
  the finish to the inn's door, a split-rail fence and young firs across the
  near meadow, and the firs we look past in the corners.
- **The inn** (`inn`): a stone ground floor, two floors of dark timber with
  a balcony across each (carved balusters, snow along the rail), shutters
  with hearts cut in them and flower boxes under snow, a broad low gable
  deep in snow with icicles all along its eaves, a stone chimney smoking,
  the door under a lantern and a wreath, skis stood against the wall, its
  name (*Inn's Name*) on a board over the door in the signwriter's
  lettering, and the **parlour's big window**, where the cat sits. Each
  floor is its own group of lights; the inn keeps late hours, the floors
  above go to bed first, and on New Year's Eve and at Christmas nobody does.
- **A chalet**: stone below, timber above, the gable to us, a balcony, two
  floors of windows that keep their household's hours (`VillageLogic`).
  **The chapel**: white walls, a steep roof, a tower with an onion dome and
  a cross, arched windows lit of an evening (late on the holy nights and on
  New Year's Eve), a lantern by the door, and a clock face whose hands the
  manager draws at the real time.

#### 10.42.2 The descent (`TorchLogic.procession`, `stepProcession`; `torch-cast.js`)

- **They gather at the hut**, each lighting a torch as the one before sets
  off, so a cluster of fire grows at the top; then go down in one line,
  *Spacing* metres apart, the leader at a steady 3.4 m/s × *Pace*, **everyone
  in the leader's tracks**: the line is the track, so it snakes by the
  switchbacks, and nobody is offset from it except to sit down or to go round
  someone who has. Each skier has a speed of their own that eases toward
  their place in the line (never past it, never backwards), so nobody starts
  or stops dead; a hold eases the whole line to a stop and away again. The
  sideways offset (`off`, metres) is only ever in x on the screen, so it can
  never move anyone up the picture, and it eases too.
- **Tumbles**: now and then somebody sits down in the snow, skis every
  which way, torch held high, and slides toward the middle of the piste;
  those coming up behind swing round them on the other side; then they get
  up and catch up. Only where the track is steep: on a traverse or in a turn
  nobody falls. Unit-tested: everyone who falls gets up, on a steep stretch,
  and the descent still ends.
- **At the bottom** each peels off the run-out where it passes 10 m beyond
  their place in the figure (`planFinish`; the first down takes the first
  peel, so nobody crosses back behind the others) and glides there on a
  curve whose depths only fall (`glide`), slowing evenly to a stop on it, and
  plants the torch (`formation`: a heart by default, a ring, a star, a guard
  of honour down both sides of the run-out, or one of them by chance). A
  figure on the ground is foreshortened from here, so it is laid out 26 m
  wide and 60 deep to read (44 upright). They stand by their torches a while;
  then everyone walks in at the inn's door, and the torches burn down over
  three or four minutes.
- **What was wrong before** (the owner: "the skiers act all weird, jutting
  around, and skiing off into the woods, and sometimes skiing in circles and
  back up the mountain"), each now a unit test:
  - the line's weave was a sine offset *perpendicular to the track*, larger
    than the radius of the switchbacks' turns: the offset curve looped (in
    circles) and, on a traverse, its perpendicular is up and down the
    picture (back up the mountain); 369 steps of a descent climbed;
  - skiers by day swung 3 to 6 m perpendicular to a piste painted ±5 m
    across a traverse (off into the woods), and up to 17 px a step up;
  - the weave's size and flattening changed at once at the mountain's foot,
    a sitter jumped 3 m aside as they fell and back as they rose, the line
    stopped dead for a hold and started at full pace (jutting);
  - at the bottom they walked straight to places up to 30 m behind the
    run-out's end (back up the meadow), starting from the track's end, not
    where they were drawn (a jump);
  - on New Year's Eve the hold that spells the year fired again every 20 s
    after it ended, and some glided up the mountain to their digit.
- **Every torch lights the snow it passes** (effect `moving-lights`): a
  pool sprite for each, round on the face (which stands up to us) and
  flattened on the meadow, **screened** (not added: §10.41's lesson) into
  one half-size canvas the size of all the torches' bounding box; the
  painting there is multiplied by it and the lot added to the frame. Three
  blits however many torches. The flames are a baked sprite drawn last,
  over everything, flickering.
- **When**: *Descents* — one after another after dark, *Minutes Between*
  apart (the default); on the hour after dark; once at nightfall; only on
  New Year's Eve; or only when asked (a tap on the hut or the mountain, or
  `D`). On a first load after dark one is already halfway down
  ("look alive on the first frame").
- **New Year's Eve** (`calendar`, `grandDue`): the grand descent (half as
  many again as *Torches*, 48 at least, close enough together that the last
  has left the hut by then) sets off at 23:44 and eases to a stop when its
  leader reaches the bottom of the year's figure, in the open bowl under the
  summit (`L.year`), where each skier glides to a place on the strokes of the
  new year's four digits (`yearFigure`; `assignFigure` matches them by
  height, across in bands, nobody's place above where they stopped) and holds
  there until two and a half minutes past midnight, once; then each rejoins
  the track below their place (`rejoin`) and the line goes on down. It will not wait for an ordinary descent to finish: it
  takes over. Arriving after it set off, it is already on the mountain, and
  spelling if it is time. `Y` spells the year at any time.
- **Fireworks**: at midnight on New Year's Eve for a quarter of an hour,
  with a finale; after every descent too, or now and then, or never (a
  setting); a tap on the night sky always sends one up. Peonies, willows,
  rings, crackle and palms; each burst lights the snow with a quarter-size
  blit of the painting in its colour.

#### 10.42.3 The cats, and the rest of the company

- **The cat in the window**: the inn's own, a tuxedo, on the sill of the
  parlour's big window, a shape against the lamplight (lit by the sky when
  the window is dark): sitting, washing, looking round, lying down.
- **The cat in the rucksack**: she rides down at the head of the line in
  the guide's pack, ears up, with a little lantern of her own, cool white
  like the moon among all the orange.
- **More cats** (0 to 6, 2 by default; *Cat Size*): each has a place (the
  step, the bench under the parlour window, the foot of the tree, a lamp),
  sits, curls up, washes, and now and then trots to another with its tail
  up. When the torches are planted they go and sit by them, because they
  are warm. A tap gets a heart.
- **The St Bernard**, barrel at his neck, lies by the inn's door; when the
  torches are planted he trots out to meet them, wagging, and back. A tap
  and he is up for a romp.
- **The snowcat** grooms the run-out by its headlamps, beacon turning,
  after dark when nobody is coming down, and goes back to its shed when the
  torches are lit (`G`). **The chairlift**'s chairs go round, somebody
  riding up now and then, by day and until the evening's descent sets off.
  **Skiers by day** come down any of the three runs in big turns, a few at a
  time (`lane`): the run's line and a swing across it that is only ever in x
  (so nobody climbs), as wide as their own *amp* but never wider than three
  quarters of the room there, and only where the run goes down the slope (on
  a traverse they hold their line); their skis point the way they go; they
  fade out at the lift's station or the finish.

#### 10.42.4 Settings, keys, cost, tests

- **Settings** (all in `settings.js`): the descent (*Descents*, *Minutes
  Between*, *Torches* 4 to 60, *Spacing*, *Pace*, *Tumbles*, *At the
  Bottom*, *Jackets*: everyone in their own or the ski school in red,
  *New Year's Eve*, *Fireworks*); cats and company (the window cat, the
  rucksack cat, *More Cats*, *Cat Size*, the St Bernard, the snowcat, the
  lift, skiers by day); the valley (the inn and its name, *Chalets*, the
  chapel, lamps, the Christmas tree and its lights, window candles, the
  wreath, lights on the near firs, lit windows); sky and weather (*Time of
  Day*: **Dusk by default**, the torches' hour, with Live, Night, Day and a
  whole day quickly; the moon and its phase, stars, clouds, snow, wind,
  smoke); advanced (*Horizon*, *Brushwork*, *Touch*). Dusk is the default,
  where §10.41's is Live, because by day there are no torches: Live is one
  choice away.
- **Keys**: `D` send them down, `Y` spell the new year, `R` fireworks, `G`
  the snowcat, `W` a flurry, `P` paint it again, `M` what is happening.
- **Cost** (`make bench`, a phone at 4× throttle, the bake included):
  5.2% busy on Low, 21.9% on Medium, 28.6% on High. The bake is §10.41's:
  about 460,000 strokes at 1280 × 800, shown as it paints. The massif's
  cells are worked out once per layout (some 150,000 at 1600 × 900, two
  noise lookups and a dozen more per cell), within the first slice.
- **Unit** (`tools/tests/torchlight.test.mjs`, 12): the camera's round trips and
  a phone's taller mountain; the layout on eight screens (the inn and the
  finish in view and above the inset, no chalet on the run or in the inn,
  every figure in the picture and clear of the inn with no two torches in
  one place, the inn just nearer than a band, every switch); the track
  (from the hut, five turns or more down the face, never back up the
  picture, no jump, metres that grow, ending at the finish; inside its
  corridor, with room to step aside); the procession (all lit, in order and
  spaced, each planted on their own place, all in, the same at 10 and 120
  fps, every tumble got up from and only where it is steep, a hold that
  eases to a stop and holds); **every skier of a whole descent watched on the
  screen at every step, as the cast draws them (`place`), on eight screens
  at 10 and 120 fps (and 30)**: nobody climbs the picture, goes back up the
  track, moves further in a step than anyone's pace, or leaves the piste's
  room; the finish (peels in order, every glide toward us, never speeding up,
  stopping on its place); the runs (from high up, down the picture only, no
  jumps, on the mountain, ending at the lift or the finish); skiers by day on
  every run at three paces and two frame rates (never climbing, on the
  piste, no jumps, turns under 1.2 rad a metre); the year (on the mountain,
  nobody climbs to a place, back onto the track below); the year's figure
  for four years; the calendar, the schedule's five modes and the fireworks'
  shells.
- **Stage** (`tools/smoke/checks/torchlight.mjs`, 5): a picture by frame 12 with torches
  already on the mountain at dusk, a finished painting, and the snow by the
  leading torch more than 12% brighter and warmer with the torches' light
  than without it, with nothing painted again; a whole descent fast-forwarded
  (gather, down, planted in the heart, in; somebody sat down), a tap on the
  hut to send it, taps on a cat and the dog, nothing saved; New Year's Eve
  at 23:59:56 (the grand descent spelling 2027, fireworks after midnight),
  and noon (skiers, no torches, no lights); a phone held upright above its
  gesture bar, and everything switched off still painting a valley; and a
  resize: the old painting covering the window with its foot on the
  window's foot, a tap on the hut reaching the hut, one new painting once
  the window settles.
- **A resize** (2026-11-29) works as Christmas Village's (§10.41, *A
  resize*): `W`, `H` and `bottom` are the painting on show's, the window's
  size is `view`, and until the new painting is up the old one and the
  torches, smoke and snow on it cover the window together (`fit`), the new
  one starting 250 ms after the last resize.
- **Not verified**: on a real phone; at a real midnight on New Year's Eve
  (it is tested at `?date=`).
