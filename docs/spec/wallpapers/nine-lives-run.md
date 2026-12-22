### 10.50 Nine Lives Run (`nine-lives-run`, owner request, 2026-12-03)

An endless, side-scrolling pixel platformer in the spirit of Pixel Quest
and Im-paw-sible Tower, as a wallpaper: a hero (a cat, unless you say
otherwise) strolls from the garden over the backyard fences and the
rooftops, through the park, the market and the town at night, out into
Pixel Quest's lands and round again, for ever. No story, no bosses, no
score to beat: a calm, ever-changing scenic run, calm enough to sit behind a
desktop. It plays itself; the owner can take over whenever they like.

It is our own game in the genre. Nothing from any particular game: no
plumbers, mushrooms that grow you, fire flowers, invincibility stars, green
pipes, question blocks, turtle shells, walking mushrooms, flagpoles or
castles with a princess, and no copied layouts, music or names. What you
bonk are yarn crates (gift boxes in December and the candy lands, urns in
the desert, coconut crates on the islands, pumpkins in Spooky Hollow);
what you collect are the hero's own treats; ways about are mouse holes,
laundry chutes, garden hoses, hollow logs and hot-air balloons; a stretch
ends with a nap on a cushion or a mat in a sunbeam.

The owner's decisions: worlds a mix of home and Quest's lands, flowing
endlessly with transitions; a leisurely stroll by default (pace setting),
a proper platformer's pace when someone steers; no story; the whole Quest
roster playable, cats by default, with the tower's moves; friends rare
(one every few minutes, five at most); whimsy and living-world moments;
day and night by the real hour and seasons by the calendar.

#### 10.50.1 The journey (`run-logic.js`)

- **Thirteen biomes, in order:** The Garden, Backyard Fences, Rooftops at
  Dusk, The Park, Market Street, The Town at Night (home), then Classic
  Meadows, Deep Woods, Sun-Baked Desert, Island Hopping, Winter Wonderland,
  Candy Kingdom and Spooky Hollow (Quest's world themes), and round to the
  garden. Each biome is two **stretches** of three chunks; a stretch ends in
  a nap. In December Winter Wonderland comes round three times a loop (after
  the rooftops and after the town too); in October Spooky Hollow twice.
  `route` holds the journey to one biome.
- **Each biome** has its own palette and ground (grass, fence panels, slate
  roofs, cobbles, sand, beach, snow, frosting), blocks (a dry-stone wall,
  wooden boxes, chimney stone, sandstone, ice, candy, mossy stone), ledges
  (planter shelves, fence planks, gutters, awnings, branches, docks, wafers),
  what lies in its gaps (a pond, a backyard with a kennel, a dark alley with
  eyes, a canal, a stream, a ravine, quicksand, the sea, icy water, a cocoa
  river, mist), three parallax strips (§10.50.5), critters, things the
  autoplay stops for, weather and a line or two the hero says on arriving.
- **Critters** (`FOES`; they walk, hop, fly, float, stand or pop up): Quest's
  monsters (slime, bat, bee, sock, goose, octo, boar, mushroom, acorn, spore
  puff, cactus, tumbleweed, sand shark, crab, snowman, penguin, gummy,
  cupcake, gingerbread, ghost, skeleton, pumpkin head, wisp), recoloured where
  they'd be pink, and our own: a garden snail, a beetle, a crow, a squirrel,
  a pigeon, a moth, a runaway shopping cart, a gull. A pounce from above
  squashes one flat with a treat; a cactus can't be pounced on.
- **Critters with their own way of moving** (owner request, 2026-12-08: more
  of them, all ours, themed by biome):
  - *shelled* (the snail, a hermit crab, a pill bug): pounced, it hides in its
    shell; touch the shell and it's kicked, sliding off at 124 px/s, bouncing
    off walls, over edges, bowling over every critter it meets (a treat
    more for each, up to eight, "x3!"); left alone seven seconds it walks on;
  - *a hopper* (a grasshopper) sits, then springs at you;
  - *wavy fliers* (a dragonfly, a paper plane) cross on a sine wave;
  - *peekers* (a mole in its burrow, a snapping flower in its pot, a seal in
    an ice hole, a jack-in-the-box in a gift box) come up for a while and
    sink for a while, never while someone stands right by the pot, so you
    can always step past; the flower and the jack can't be pounced;
  - *chargers* (a terrier, and the boar) walk until you're level and in
    front, wind up with a shiver and a "!", dash, stop at walls and edges,
    rest;
  - *throwers* (a squirrel with acorns, a snow kid with snowballs) face you
    and lob an arc that comes down about where you'll be;
  - *a dangler* (a spider on its thread) drops when you pass under, waits,
    climbs back.

  They come in gradually (`intro` 1 to 4 against the stretches travelled, on
  Hard three stretches sooner, on Easy one later; `foeFor` keeps to the ones
  introduced), never on Peaceful. Pounces chain into combos (a treat more
  each, up to five, "COMBO x3"); a bump knocks the hero back in a little arc,
  flashing, before the stars.
- **Power-ups** (from crates): a cardboard box worn as armour (takes one hit),
  a balloon (floaty jumps), catnip (zoomies: faster, afterimages), a laser
  pointer (a dash after the dot, swatting critters on the way), a treat
  magnet (treats drift to you) and a jingle bell (critters scatter, nothing
  hurts). The HUD shows the one in hand and its time.
- **Ways about** (warps the planner knows): a mouse hole through a wall too
  tall for the weakest jumper, a hollow log, a laundry chute down off a
  roof, a garden hose that squirts you over a pond, a hot-air balloon over a
  wide one. The pond and the balloon's lake always have stepping stones too.
- **Seasons and the sky:** `season(date)` is the tower's. December: snow on
  roofs and ground, Christmas lights along the houses' gables (twinkling,
  glowing after dark), wreaths, gift-box crates at home; October: pumpkins
  and jack-o'-lanterns on porches and in gardens, autumn trees; spring:
  blossom and tulips; November: falling leaves. `darkness(hour)` gives the
  sky by the real hour (night, dawn, day, golden hour, dusk); a biome's
  `mood` is the least darkness it shows (the rooftops are always at least
  dusk, the town and Spooky Hollow at least night). `sky: day | night`
  overrides the clock.

#### 10.50.2 The world and its proof

- **Tiles** (8 px; 24 rows, the view adds sky above): ground, blocks, one-way
  ledges, springs, crates (full and spent). The world is chunks side by side,
  each built in its own columns and placed (`place`) into the world's.
- **The generator** (`genChunk`, seeded) lays pieces left to right: flat
  runs (treats, a critter, something to stop for), steps of one or two tiles,
  gaps of two or three (with an arc of treats), ledges, rows of crates, little
  block staircases, a spring under a high ledge of treats, and the biome's
  way about. Chunks start and end flat at their entry and exit heights, so
  they join; a stretch's last chunk ends with a flat run and the nap.
- **Set pieces** (`SET_PIECES`, two per biome, named: The Vegetable Patch,
  The Hose and the Pond, The Long Fence, Up the Shed, Chimney Row, Down the
  Chute, The Duck Pond, The Bandstand, Awning Alley, The Fish Stall,
  Lamplight Lane, The Clock Steps, The Balloon Field, Buttercup Hill, The
  Hollow Log, Branch Walk, The Oasis, The Sandstone Steps, Hop Skip and a
  Boat, The Lighthouse Breeze, The Ice Steps, The Snowy Log, Gumdrop Hops,
  The Wafer Bridge, The Creaky Gate, The Old Oak), drawn as character maps,
  lifted to meet the ground (which then reaches the bottom); one a stretch.
- **Proof:** before anyone walks on it, every chunk is proved passable
  (`passable`: the planner, start to end, in a world of that chunk with flat
  ground either side) for every distinct move set among Quest's heroes
  (nineteen): the current hero's first, then one move set a step, well
  before the chunk comes into view. A failure builds it again from the next
  seed (plain ground after ten tries, never seen). The tests and the smoke
  test prove it again for every hero.

#### 10.50.3 Physics and the planner

- **Physics** (`stepBody`, fixed 60 Hz, sub-pixel positions): one body on
  the tile grid, with the tower's per-hero moves (`TowerLogic.moves`) and
  jumps half as high again (`JUMP_K`): the cat jumps high, the chonker hops,
  the Maine Coon jumps tallest, the frog leaps far, the robot hovers, the
  duck and the wizard flutter, the astronaut floats. Head bonks on crates,
  landing on one from a height pops it too; springs; one-way ledges; coyote
  time for a human only.
- **The classic feel** (owner request, 2026-12-08: "the smoothness and speed
  of the classic side-scrollers"; mechanics only, `FEEL`, in proportion to
  each hero's own walk speed `run` and gravity `g`): a walk speed and a run
  speed 1.64 times it, both reached by acceleration (1.43 `run`/s walking,
  2.14 running) and lost by a glide (1.95) when you let go; pushing the other
  way at speed is a skid (3.9, with dust). The jump is held: gravity is 0.45
  of the hero's while rising with jump held and 1.6 once you let go or start
  to fall, so a tap hops and a hold goes the hero's full height (`jumpV` is
  worked out from it), a running jump takes off 8% faster (so about 17%
  higher); falls cap at 150 px/s. In
  the air you steer a little (up to the speed you took off at) and brake
  harder than you speed up. A pounce bounces you off at 0.75 of a jump,
  higher if jump is held.
- **The planner** (`edgesFrom`, `search`): standing spots, each with how
  fast the hero passes it (a tier: standing, walking, running; `key(c, r, s)`;
  a spot's runway, the level ground behind it, says how fast it can be),
  and the moves between them: walks, walking off an edge, jumps in nine
  shapes (held for a tap, a while or all the way; steering all the way, not
  at all, or pulling back to land short; waiting first, straight up, back)
  and warps. Every jump and walk-off is simulated with the real physics at
  the tier's speed, and only counts if from a pixel and a half either side
  it still lands, and if, skidding from the landing, it stops on its feet:
  momentum carries you on. Jumps cost more than walking, so the stroll
  strolls. Moves are cached per chunk, per move set and per tier; the proofs
  search best-first toward the far side (about 1.7 ms each).

#### 10.50.4 The game and the autoplay (`run-game.js`)

- **Nine lives**; a fall or a bump costs one, cheerfully ("SPLASH!", "I
  MEANT TO DO THAT."), and the hero comes back blinking at the last safe
  spot. A hundred treats bring a life back. Out of lives: a nap, "NINE NEW
  LIVES!", and the trip begins again in the garden, friends kept.
- **Naps:** at the end of each stretch the hero curls up on the cushion (a
  mat in the open lands) in a sunbeam, friends curled round it, while a
  tally counts up the stretch's treats, crates, pounces and new friends;
  then strolls on. Anyone steering can wake it after a moment.
- **Friends:** one joins the trail every 150 to 300 seconds of journey
  (`friendFor` the hero's treats, as the tower picks them), five at most.
- **The autoplay** (`think`): plans to the farthest spot ahead, detouring to
  bonk a crate close by; follows the route with the same physics a human
  has, speeding up or slowing down (a skid if it must) to reach each takeoff
  at the speed the jump was planned at, backing up for a run-up when there's
  no room, holding jump as long as the jump wants; a landing that carries it
  past the plan looks for a jump from right there to the same spot, or
  skids to a stop and thinks again; it never stops to smell a flower where
  it would skid off. The journey's first chunk has the flat run-up behind it
  that every proof assumes. Before walking on, it runs the critters (and
  anything thrown) near it forward
  against what it means to do (`careful`, `foresee`) and pounces, hops over,
  waits for something moving to pass or backs off. At a stroll it stops for
  things: sniffs flowers (sometimes sneezes), naps in sunbeams, watches a
  butterfly (which circles its head), peers into a pond (a fish jumps),
  chases a leaf, looks at the moon at night. Human mistakes, by difficulty:
  now and then it looks at a cloud and strolls off an edge, or blunders into
  a critter. A watchdog replans if it stands still too long. Pace: stroll
  (half a walk), trot (a walk), dash (a run): the same physics, held to that
  top speed; steering, you walk, and run with Shift, X or the wind button.
- **Taking over:** arrows or WASD, Space or Up to jump (held longer, higher;
  let go to cut the jump short), Down into a mouse hole or a chute (a
  blinking arrow shows where), Shift or X to run, Esc to hand back; a tap
  jumps (a good, middling jump), a drag steers (up jumps, held up higher;
  down goes in) through `host.gestures`, so Android's page swipes never
  count ("Taps jump, drags steer" turns it off). Ten quiet seconds and the
  stroll resumes.
- **The on-screen controller** is Pixel Quest's shared `QuestTouch`
  (`shared/quest-touch.js`, `nine-touch.js` gives it this game's buttons):
  the pad walks (up jumps, down goes in), jump (held, higher: `QuestTouch`
  buttons may take a `release()`), run (tap on, tap off), a paw to hand back
  to the stroll, pause, settings; `touchControls` (off by default),
  `touchScale`, `touchPosition`, `touchSwap`, as Quest's. Pad presses never
  reach the page; at the bottom, the play area shrinks by the controller's
  measured height so the ground stays above it.
- **Difficulty** like Quest's: Peaceful (critters harmless), Easy, Normal,
  Hard (more critters, faster); `enemyDensity` 0 to 200%; game speed.

#### 10.50.5 The picture (`run-art.js`, `nine-lives-run.js`)

- Drawn at its own pixels and blown up by a whole number in one copy
  (`image-rendering: pixelated`). `zoom` is the pixel size, like Quest's
  room size: chunky (128 tall, 120 across: Pixel Quest's big pixels; owner
  request, 2026-12-08), cozy (the default; about 164 game px tall on a wide
  screen, 148 across a phone held upright), classic (208, 184) or roomy
  (256, 228). Drawn between the last two fixed steps (hero, critters and
  camera interpolated, never across a respawn or a warp), and the camera
  scrolls on whole pixels, so 30, 90 or 120 fps all glide. The camera is a
  critically damped spring that leads in the direction of travel.
  On a wide screen the world's foot is the bottom of the play area; held
  upright, the usual ground sits about 62% of the way down, with the sky,
  the strips, a flock going over, a kite and a hot-air balloon above and
  soil (stones, roots) below. The camera follows the hero up when it climbs
  above the top of a cozy view. Heroes, hats, friends
  and treats are composed by the tower's `TowerArt.Bank` from `QuestArt`;
  Quest's monsters as Quest bakes them; everything new is character maps
  traced with Quest's outline. Palettes are Quest's ten.
- **Parallax:** three strips a biome (far, middle, near; 480 px, repeating;
  houses with windows, skylines, mountains and a castle, a treeline and tall
  trunks, mesas and a pyramid, the sea with sails and a lighthouse, snowy
  peaks and cabins, candy mountains and lollipops, a haunted house and
  graves), plus the sky and drifting clouds; `onScroll` pans them. Between
  biomes the new scenery sweeps in from the right behind a ragged edge (the
  near strip first), the sky crossfades, and the terrain mixes column by
  column across the transition chunk.
- **Gaps** are proper gaps: behind the ground the far bank's soil (or a
  backyard, or an alley), and in front of the hero the water two tiles below
  the lower bank, with ripples, lily pads and the bank's edge; a block
  standing in a gap is a stepping stone in the biome's way (a mossy rock, a
  boat, an ice floe, a gumdrop, a sandstone pillar, a stump, a tombstone, a
  piling).
- **Trees** are crowns of shaded clusters lit from the upper left (apple
  trees, birches, pines with drooping tiers, palms, candy trees); clouds are
  three-toned; houses have porches, window boxes, curtains, a cat at a
  window and smoke from the chimneys; floating ledges are shelves held up by
  two balloons with a bow; the ground's edge has blades, flowers, pebbles,
  drifts, ripples or drips; and a foreground strip (tall grass, flowers,
  posts, reeds, ferns) slides by in front at a wide screen's foot.
- **The generator's pieces** include hills (dunes, snowy hills), little
  islands across water, two-tier terraces, and each biome leans on its own
  (fence-top gaps, chimney stacks, island hops, awnings to bounce on in the
  market, which its springs become).
- **The living world:** birds that take off as you pass, a cat on the garden
  fence that turns to watch you, butterflies, ducks
  and jumping fish, washing flapping on the lines, a mail carrier who walks
  by and says good morning, bats at dusk, fireflies at night, neighbours'
  windows lighting one by one as the sky darkens, lamps glowing, snow
  settling on the hero's hat (shaken off on landing), light rain under a
  grey sky, falling petals or leaves, sand, sprinkles, mist. All scaled by
  density.
- **Night, in depth:** the sky and each strip are darkened (each strip from
  a copy made once per step of darkness) and what glows on a strip (windows,
  lamps, Christmas lights) is drawn just after it, so nearer trees hide it;
  stars and the moon sit behind the strips; fireflies and a glint round the
  hero go in front.
- **HUD** (Hidden, Subtle by default, Full): lives, treats, the power-up and
  its time; Full adds the biome, the stretch, steps and the friends. The
  biome's name comes up as a banner on arriving.

#### 10.50.6 Settings, keys, cost, tests

- **Settings:** hero pool, look, hat, friends; pace, where (the journey or
  one biome), sky, seasonal dressing, weather, wildlife; difficulty, critter
  density, game speed; palette, pixel size (zoom), HUD, speech bubbles;
  keyboard, touch, the on-screen controller and its size, place and side.
- **Keys:** N a new journey, B on to the next biome now, H next hero, V next
  look, T next hat, P next palette.
- **Cost** (§4.8): 6.9% busy on Low, 6.2% on Medium, 9.6% on High at 4×
  throttle on a phone.
- **Unit tests** (`tools/tests/nine-lives-run.test.mjs`, 19): the classic
  feel (an eased start to walking and running speed, the glide, a skid
  stopping sooner, a tap against a held jump against a running one, the
  terminal velocity, a little air control); the stomp's bounce, higher held;
  the newer critters (a shell hidden, kicked, sliding, bowling a pigeon over
  in the game, walking on again; the hopper, a wavy flier, a peeker that
  won't come up beside you, the charger's wind-up and dash, an acorn lobbed,
  the spider's drop and climb); their gradual arrival by difficulty;
  generated chunks seeded and passable by every move set; every set piece
  square, reaching the ground and passable at three heights; the warps (the
  chonker takes the mouse hole); the moves; crates, the box, ledges and
  springs; critters turning, hopping, pounced and bumped; the journey's
  order, transitions, naps, set pieces and seasons; the sky by the hour and
  the moods; whole journeys by the autoplay (distance, biomes, naps, acts,
  few lives lost, every chunk proved); pace; taking over and the stroll's
  return; friends rare and capped; nine lives and the restart; Peaceful,
  density 0, the laser and the bell; B.
- **Smoke** (`tools/smoke/checks/nine-lives-run.mjs`): alive on frame one,
  strolling on for 150 s over chunks every hero can cross; a transition
  between biomes; a key takes over and the stroll resumes; the controller
  comes with its setting, a press moves the hero and the ground stays above
  it on a phone; a jump key held and let go; every newer critter drawn with
  its pot, shell or thread (`nine-lives-run-critters.png`); chunky bigger
  than cozy on a desktop and about 120 across a phone, the ground above the
  controller; a nap and its tally; friends rare and capped; December's
  lights, October's pumpkins, the sky at noon, dusk and night; Game Boy is
  green.

**Not done:** no sound; friends only follow; moving platforms (the boats
are scenery); the planner never drops down through a ledge.
