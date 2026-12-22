### 10.49 Im-paw-sible Tower (`impawsible-tower`, owner request, 2026-12-03; **built 2026-12-03**)

A whimsical single-screen climbing game in a giant house, seen as a cat
sees it, in the spirit of Pixel Quest (its heroes, hats, companions,
palettes and model of play). A villain has run off with the treats and
climbed to the top of something tall; the hero climbs after it, collecting
treats on the way; treats fill a bowl, and **a full bowl brings a friend**
(one of Quest's companions) to the trail behind, about one a room. At the top the villain flees with a gag
of its own and the next room begins. It plays itself; the owner takes over
whenever they like. It is our own game in the genre: no ape, no barrels, no
girders, no heights in metres; every room, hazard, character and line is
ours.

"Im-paw-sible Tower" is a working name: the id is the folder's and the
defaults' and schema's key; the menu's name is the catalog's `name`, the
game's own is `TowerLogic.TITLE`.

#### 10.49.1 The cast (`tower-logic.js`)

- **Heroes:** every Pixel Quest hero can play. The pool is a setting: Cats
  (default: `cat` in all its looks, `chonker`, `coon`), Everyone, or one
  hero, with its look and any of Quest's hats. One physics, tuned per hero
  (`MOVES`):
  - cat: jumps high, lands softly, drops a floor without seeing stars;
  - chonker: short hops, but body-checks small hazards aside;
  - Maine Coon: slower, the tallest jump, shrugs off one hit a stage;
  - frog leaps far (air speed); robot hovers at the top of a jump; duck
    flutters down (no fall stuns it); penguin and otter belly-slide down
    slopes; astronaut floats in low gravity; bunny is springy; the rest
    get a base set scaled by their Quest speed. A new Quest hero plays with
    no code here.
- **Treats** fit the hero: fish crackers, a tuna tin, a squeeze tube,
  salmon bites and a catnip mouse for the cats; Quest's fish for the
  penguin and otter, carrots for the bunny, bolts and batteries for the
  robot, hay and milk for the cow, bones for the dog, bread for the duck,
  bugs for the frog; Quest's icons where they exist. The treat that fills
  the bowl tends to bring a friend that likes it (a mouse pal for the catnip
  mouse, a calf for the hay, a drone for a bolt); any single Quest companion
  may come.
- **Villains** (one per game, in turn through those in season; or a fixed
  one, any month), each with its own sprite, hazards, taunts, intro and
  exit. Sixteen: the first seven, and nine more (owner, 2026-12-03: "we
  need more villains"), three of them seasonal by `host.now()`
  (`months`, `villainsFor`). A villain with a home room leads the way
  through it: when a game tours the house and its room wasn't drawn, it
  takes one of the four rooms' places six times in ten.

  | Villain | Throws | Exit |
  |---|---|---|
  | The Suspicious Trash Panda | rolling tin cans, banana peels, a trash-lid frisbee (out and back) | a fake moustache, and it tiptoes away |
  | Lord Vacuumort (a robot vacuum in a crown and cape) | dust bunnies; its hench-vac chases along a floor | LOW BATTERY: it beeps sadly off to its dock |
  | Count Crumbsworth (a mouse in a top hat and monocle) | big slow cheese wheels; crumbs (a sneeze) | drops the monocle, rolls off on a cheese wheel |
  | The Sock Goblin | balled socks that bounce; a stinky sock drifting by (a sneeze) | turns inside out into a plain sock and flops off |
  | A Very Rude Squirrel | fast bouncing acorns; shells (a slip) | blows a raspberry and leaps out |
  | The Magpie Marauder | shiny baubles that shatter into glitter, rolling bottle caps; it swoops along a floor | spots something shinier and flaps away |
  | The Dust Bunny King | big dust bunnies that split in two when they land | a draft blows him apart; the crown goes clink |
  | Captain Quackers (a rubber-duck pirate; home: the bathroom) | bath-bubble cannonballs that bounce; soap bars that skid you | springs a leak and sinks, squeaking |
  | The Toaster Tyrant (a crowned toaster; the kitchen) | toast popped out in hops; jam puddles (a slip) | pops itself up and out, leaving its spring |
  | Baron von Wobble (a jelly in a spiked helmet; the pantry) | jelly cubes that bounce higher each landing; jam | wobbles so hard he wobbles off the shelf: BLORP |
  | The Garden Gnome General (the greenhouse) | rolling flower pots that smash on the floor; watering-can drops (a slip) | freezes into a stone ornament, then tiptoes off |
  | Lord Grumbleton (a grumpy teapot; the living room) | steam rising from the floors (a sneeze); rolling sugar cubes that dissolve | whistles into a huff and steams away |
  | Madame Mothington (a moth in pearls; the attic) | big moths that loop the loop; falling dust clouds (a sneeze) | sees a lamp and forgets everything |
  | The Naughty Nutcracker (December only) | rolling walnuts, shells; his jaw clacks as he throws | marches off in a huff, clacking |
  | Sir Slush the Snowman (December and January) | snowballs that grow as they roll; drips | melts into a puddle: a carrot and two coals remain |
  | The Jack-o'-Lantern Jester (October only; the toy box) | bouncing candy corn; peas | cartwheels away in a jingle of bells |

- **Rooms**, climbing through the house in a game (four of ten, in house
  order): the kitchen (shelves, some tilted; a dripping tap and its
  slippery puddle; tea towels and drawer handles to climb), the pantry
  (giant cans and boxes; split peas rolling), the laundry (a washer and a
  spinning dryer, a clothesline, socks flung out, a laundry basket to
  bounce on), the bathroom (a bathtub heaped with bubbles that float up,
  rubber ducks, towels and a plug chain), the library (shelves of books to
  walk on, bookmark ribbons and a ladder, books toppling down), the living
  room (the fireplace, curtains and a sisal post, a cushion to bounce on, a
  tennis ball), the toy box (a toy castle, alphabet-block floors, a drum to
  bounce on, a wind-up mouse on patrol), the train layout (a painted
  backdrop, trestles with track, signal ladders, a toy train on a floor),
  the greenhouse (potting benches, vines and canes, a leaf to bounce on, a
  watering can's puddle, bees) and the attic (rafters, a moonlit round
  window, boxes, moths, creaky boards).
- **The Christmas tree** (December, `host.now()`; a setting can turn it
  off, and `room: 'tree'` climbs it any month): a game opens on it. The tree
  itself is the stage: gold tinsel garland hung in real swags across a
  narrowing cone as the floors (each swag a sag between anchors, walked as
  short pieces along its curve, with red beads and a row of bulbs hanging
  under it), tinsel to climb, tiers of boughs flaring to drooping
  snow-dusted tips, lit on one side, baubles in five colours with a
  highlight, fairy lights twinkling, ornaments that roll off the boughs and
  shatter into glitter on the floor, presents with ribbons and bows and a
  skirt at the foot, a fireplace with stockings beside it on a wide screen,
  and the villain and the sack beside a glowing star (its speech bubble
  stands aside so the star shows).
- **Seasonal dressing** (`season(date)`): pumpkins on the shelves, cobwebs
  and bats in October (bats at the windows too); snow at the windows, a
  string of lights along the top and a wreath in December (stockings on the
  living room's mantel); flowers in spring and summer, a pie in autumn,
  hearts early in February, snow at the windows in winter.

#### 10.49.2 Levels

- **Layout** (`layout`): floors about 42 px apart (8 px tiles) between the
  ground and a top floor with room for the villain. A screen 330 game px or
  wider holds two towers side by side (640 or wider, three), joined by
  bridges (a rolling pin, a clothesline, a curtain rod, a ruler of books)
  about halfway up and near the top; a phone held upright holds one tall
  tower. Each tower is drawn as a tall piece of furniture: posts and a top.
- **Handmade towers** (`RECIPES`, two per room, each named): floors as
  shelves in fractions of the tower's width, climbables wanted at a
  fraction, little ledges for good jumpers, springy spots. A tower with more
  floors than its recipe repeats the middle; the second tower mirrors.
- **The generator** (`genTower`, seeded): one to three shelves a floor with
  hops between, an opening each floor (alternating sides) for hazards to
  fall through, a climbable or two, a ledge now and then, tilts in the
  kitchen, a springy spot where the room has one.
- **Repair, then proof:** `repair` adds climbables until every shelf is
  reachable by the weakest climber (walks, climbs, hops a 12 px gap), which
  is all a level may ask; climbables are re-seated after shelves are split
  for springy spots. Shelves are repaired before bridges: a bridge has
  nothing under it to climb from, so repairing it first stretched it across
  the next tower's shelves, a long runway the hazards never stopped rolling
  down (the knight's endless kitchen, fixed 2026-12-04). A climbable may
  reach the lost shelf or anything it walks to (`weakGroup`): the tree's
  garland pieces are each 9 to 16 px, too short for tinsel 5 px in from
  both ends, so repair used to stretch one flat under the rest of its
  swag, a branch the hero paced along beneath the garland the planner
  thought it was on (34 of 96 generated trees). Garland takes tinsel 2 px
  in from its ends, since its pieces run on into each other. Then the planner proves it: the tests run every
  handmade tower at eight sizes and over 500 generated levels for every
  Quest hero.

#### 10.49.3 Physics, hazards and the planner

- **Physics** (`stepBody`): one body on one-way shelves (jump up through,
  drop down through), climbables, slopes, springy spots (a 74 px launch),
  walls at the room's edges; a fall longer than the hero's `safeFall` means
  stars for a second. Fixed 60 Hz steps.
- **Hazards** (`stepHazard`, deterministic, each with its own seeded
  number): roll (down slopes faster, off ends to the floor below, sometimes
  down a climbable, out through the mousehole at the bottom), bounce, drop
  (shatter, or rest a moment), fly (wobbling, swooping, or out and back),
  patrol (chasing the hero along its shelf), lie about (slip), rise
  (bubbles). Effects: a bonk costs a life; a slip slides; a sneeze stops
  you. Every hazard has a lifetime, so nothing bounces forever.
- **The planner** (`plan`): ports on shelves, edges for walking, climbing,
  jumping (straight up through a shelf, or across a gap, up or down), drops,
  walking off ends and bounces, each jump checked against the hero's own
  arc (`jumpArc`, simulated with `stepBody`, so hover and flutter count).
  A hop across a gap is followed along that arc (`landsFirst`): if it comes
  down on another shelf first (one overhead for a high jumper, the shelf
  beside a seam for a hop down), the edge goes there instead, with `aim`
  saying where to steer. Then every hop and bounce is tried in the physics
  itself (`tryHop`), taken off and steered the way the autoplay does, from
  both ends of the 1.5 px it may stop short or long of its spot: one that
  lands somewhere else goes there, one that lands two ways takes off from
  a spot a few pixels along where it doesn't, and one that comes back to
  where it started (a wizard's float that falls short) is dropped. Nothing
  leaves a springy spot but its bounces and a level step-off, and the
  step-off only where no shelf within the bounce would catch you on the
  way down. A third of the planned hops (two thirds of the astronaut's)
  used to land somewhere else; now all do, and the tests hold it above
  99% (a wizard, a duck and the robot among the heroes tried). The moves
  cost about 6 ms a level to build (50 at most), once, behind the title
  card. Dijkstra over the ports.

#### 10.49.4 The game and the autoplay (`tower-game.js`)

- **A game** is four rooms against one villain: a card (the villain, the
  sack, what it said), then each room (a banner with the level's name), a
  clear (the villain's exit, the sack bursting into confetti, a line), an
  intermission (4.4 s: the house at night, the villain climbing to the next
  room through its windows, §10.49.5), and at the end "THE
  TREATS ARE HOME!" with the whole trail. Nine lives (the Lives setting:
  3, 5 or 9); out of them, the villain gets away and the next one takes
  over.
- **Difficulty** (`DIFFICULTY`; owner, 2026-12-03: "some way to control the
  difficulty in config just like the zelda clone"). Five steps, each
  faster, busier and less forgiving than the last:

  | Difficulty | Hazards come (× the villain's pace) | Hazard speed | Hitbox slack | Lives | Autoplay misses a hazard | Autoplay looks ahead every | Measured (autoplay, 80 minutes each, all sixteen villains) |
  |---|---|---|---|---|---|---|---|
  | Peaceful | 0.6× | 0.85× | bonks are harmless (BOING) | setting | 2% | 3 steps | 98 rooms, no bonks |
  | Easy | 0.75× | 0.9× | 2.5 px may brush | setting | 3% | 3 steps | 78 rooms, 0.55 bonks a room, 1 game lost |
  | Normal (default) | 1× | 1× | 1 px | setting | 6% | 3 steps | 86 rooms, 0.8 bonks a room, 1 game lost |
  | Hard | 1.4× | 1.15× | none | setting | 8% | 4 steps | 87 rooms, 1.4 bonks a room, 3 games lost |
  | Im-paw-sible | 2.1× | 1.35× | −1.5 px (a near thing counts) | three at most | 16% | 6 steps | 59 rooms, 2.4 bonks a room, 44 games lost and 2 won |

  **Hazard density** (`hazardDensity`, 0 to 200%, as Quest's enemy density)
  multiplies how often the villain and the room throw, and raises the cap
  on hazards in play above 100%; at 0 the villain only taunts (the yarn
  still rolls by). Difficulty, density and lives are new keys or a new
  value, so saved settings carry over with no `configVersion` bump; Lives
  takes effect from the next game. Every level stays finishable on every
  setting: hazards never change the level, only the odds.
- **Friends are earned** (`FRIENDS`, `feed`; owner, 2026-12-03: "we gain
  kitten companions wayyy too fast"). Every treat scores 100 and goes in the
  bowl (the thin gold bar under the HUD); a full bowl brings a friend with
  "+1 FRIEND!" and confetti, any other treat says "+100". A level has six to
  eight treats and the autoplay eats most, so the default comes to about one
  friend a room. A room gives at most its share; a bowl that fills after
  that waits, full, for the next room. The trail stops at six (`CAP`): past
  it a treat only scores. Friends stay for the whole game; a new game starts
  with none. The setting *New friends*:

  | Setting | Treats to a friend | Most in one room | Measured (autoplay, per room) |
  |---|---|---|---|
  | Often | 3 | 3 | about 1.6 |
  | Now and then (default) | 6 | 2 | about 1.0 to 1.2 |
  | Rarely | 12 | 1 | about 0.5 |

  `friends` is a new key, so saved settings carry over with no
  `configVersion` bump (§4.1): an old save simply gets the default.
- **Power-ups:** a laser pointer (for six seconds the hero chases the red
  dot and swats whatever is in its path; L gives one any time) and catnip
  (zoomies: faster, a little higher, afterimages).
- **Distractions:** a ball of yarn rolls by now and then; the autoplay
  usually stops to bat at it, and a player steering gets ignored for a
  moment a third of the time.
- **The autoplay** (`think`, `safely`): plans to the villain, taking a treat
  or power-up when the detour is cheap, and replans when anything
  surprises it. Before each step it runs the nearby hazards forward on the
  fixed step against what it means to do (`danger`): if that's clear it
  goes; if not it hops at the right moment, waits, or backs off; on a
  climbable it can stop or go back down. It looks human: it hesitates and
  looks both ways before a climb, grooms when it's safe, stares up at the
  villain near the top, has near misses, misses a hazard now and then
  (`miss`, by difficulty) and gets bonked (pancaked, stars, a funny line,
  back up blinking). A watchdog replans if it stands still too long. Held
  back by hazards for ten seconds without finishing a step (a slow hero on
  a long shelf with toast streaming down it), it takes its chances for
  three ("NOW OR NEVER!"): it goes, hopping what it can. In the air it
  steers for a spot well onto the landing, not its very edge; a step
  across a seam where two shelves overlap counts as done once it's there;
  a climbable can be taken from a shelf level with its foot (at a seam the
  hero may still count as on the neighbour); and on a springy spot with
  nothing planned it plans mid-bounce and steers off. Coming down on a
  springy spot that a step ends on is arriving there, and the bounce it
  came down into is the one it steers.
  Sweeping every hero over every room at eight sizes and twelve seeds (240 s
  each), the rooms it failed to clear fell from 618 of 25,344 to 126
  (kitchen 64 to 5, the Christmas tree 104 to 58), and with the garland
  repair to 68 (the tree to none). With every hop tried in the physics
  and the springy spots fixed, 12, none of them loops: slow heroes losing
  their lives to a busy top shelf on Normal.
- **Taking over:** arrows or WASD move and climb, Space jumps, Esc gives it
  back, Enter pauses; a tap jumps and a drag steers and climbs
  (`host.gestures`, so Android's page swipes never count; "Taps jump, drags
  steer" turns touch off). After ten seconds without input the autoplay
  takes over again.
- **The on-screen controller** (owner, 2026-12-03: "touch controls for the
  im-paw-sible [tower] just like pixel quest"): Pixel Quest's own, shared as
  `shared/quest-touch.js` (`QuestTouch.create`), which both wallpapers load;
  Quest builds its pad and buttons from it unchanged. Same settings, names
  and defaults as Quest: `touchControls` (off), `touchScale`,
  `touchPosition` (bottom, middle or top corners), `touchSwap`. It comes and
  goes live from the panel (`applySettings`).
  - **The pad:** the whole 3×3 grid takes the pointer, with a dead zone and
    diagonals; sliding between directions changes direction without
    lifting, and pointer capture keeps a wandering thumb steering. Left and
    right walk; up climbs where there is something to climb (it never
    jumps); down climbs down or drops through a shelf.
  - **Buttons:** Jump (the big one); the paw hands the hero back to the
    autoplay at once (Esc's job, since touch has no Esc); pause and
    settings above, as in Quest. Any press takes over exactly as a key does,
    and unpauses.
  - **No conflicts:** the tower creates it with `isolate`, so a press on
    the pad never reaches the page: never a tap, a drag, or the stage's
    corner long-press. Buttons already stop their presses. With the
    controller off, taps and drags work as before.
  - **Layout:** at the bottom it sits above `host.insets.bottom` (Android's
    gesture bar), and the play area shrinks by its measured height, so the
    ground, the mouseholes and the hero stay above it over the floor. At
    the top the HUD moves down below it; at the middle sides nothing moves.
  - **Pause** (the button or Enter): nothing steps, the screen dims with
    PAUSED, and no frames come (`host.idleUntil()`) until something
    resumes.
- **High scores** per hero in `host.storage` (`best`), shown with the Full
  HUD. The HUD (lives, friends; with Full, the score, the best and the
  stage) is Subtle by default, or hidden.

#### 10.49.5 The picture (`tower-art.js`, `impawsible-tower.js`)

- Drawn at its own pixel size into a small canvas and blown up by a whole
  number in one copy (`image-rendering: pixelated`): about 190 game px
  across a phone held upright, about 240 game px tall on a wide screen.
- **Between stages: the house** (`paintHouse`, `drawIntermission`; owner,
  2026-12-03: "the 'house' for the cutscene animation is pretty boring...
  make it fancier"). The house at night from the garden, a storey for each
  room of the game:
  - **The house:** clapboard with corner boards and a band at each floor,
    stone at the foot; a steep slate roof with white eaves, a brick chimney,
    a dormer, a round attic window and a cat on the weather vane; a porch
    with posts, steps, a lamp and a red door with a cat flap and a mat;
    shuttered windows with sills and window boxes. A wide screen adds a
    turret to climb (a slim window a storey) and a greenhouse lean-to (also
    there whenever the game has the greenhouse).
  - **Windows dressed for their rooms:** checked curtains in the kitchen,
    shelves in the pantry, a porthole in the laundry, frosted glass in the
    bathroom, a bay window of books in the library, red curtains in the
    living room, a star in the toy box, track in the train layout, plants
    in the greenhouse, a Christmas tree for the tree.
  - **The garden:** stars and a moon with its glow, far hills, grass, a
    stone path, a picket fence with a gap for the gate, a mailbox, a tree
    with a swing and an owl.
  - **The story:** the rooms climbed are lit. The villain's shadow,
    seen only through windows, climbs from the room just cleared to the
    next (through the turret on a wide screen), each window lighting as it
    passes; then it leans out of the last one with the sack and gloats in a
    bubble. Before the last room it ends at the round attic window.
    Meanwhile a curtain twitches in a lit room below, and the hero and the
    friends wait on the porch, looking up.
  - **The season** (`host.now()`, as the stages): December, snow on the
    roof, the turret, the sills, the fence and the ground, lights along the
    eaves, a wreath on the door, a lit tree in the ground floor's windows, a
    bare tree with snow; January and February, snow without the lights;
    October, jack-o'-lanterns on the steps, a cobweb on the porch, a purple
    door, bats about the moon; spring and summer, flowers in the boxes;
    autumn, orange leaves on the tree and the lawn; February's hearts, a
    heart on the door.
  - **Cheap:** baked once per game, size, palette and season, each window
    twice (dark in the picture, lit as its own small canvas); a frame is the
    picture, the lit windows laid over it, and a few dozen small fills (stars,
    smoke, the lamp, the swing, the owl, the vane, lights or lanterns, the
    shadow, clipped to its windows).
  - **A phone held upright** gets taller storeys and bigger windows, so
    the house fills the screen under the moon.
- Hazards leave through a mousehole at each end of the ground (an arched
  trim, two eyes looking out, a little mat). The HUD sits on a small dark
  tab so its digits read on any wall.
- Heroes, hats and friends are composed from `QuestArt` exactly as Quest
  composes them; villains, hazards, treats, power-ups and the sack are new
  character maps in the same style, traced with Quest's outline. Text is
  Quest's 3×5 font.
- The room is painted once per stage (wall, windows with the season
  outside, big props, the towers' furniture, climbables, shelves, puddles,
  the dressing); a frame draws that, then what moves: window snow, lights,
  the star, the fire, drips, bats or butterflies, treats, hazards, the
  villain and sack, the friends, the hero, particles, bubbles, banner, HUD.
- **Palettes** are Quest's ten (Game Boy, CGA, ...): every baked canvas is
  recoloured once when it's made, and the frame's few fills go through the
  same map.

#### 10.49.6 Settings, keys, cost, tests

- **Settings:** the hero pool, look and hat; the villain (in turn or one),
  the rooms (up through the house, or one), handmade or generated levels,
  the December tree, seasonal dressing; difficulty, game speed,
  hazard density, lives, distractions, new friends; palette, HUD, speech
  bubbles; keyboard, touch
  and the on-screen controller (on, size, position, sides).
- **Keys:** N new game (the next villain), V next villain, H next hero,
  T next hat, R next room, P next palette, L a laser pointer now.
- **Cost** (§4.8): the stage is one baked canvas; a frame is that blit,
  about a hundred small sprites and one upscale. Particles and hazards are
  capped by density. Bench at 4× throttle on a phone (2026-12-03, with the
  sixteen villains): 4.2% busy on Low, 5.2% on Medium, 9.1% on High.
- **Unit tests** (`tools/tests/impawsible-tower.test.mjs`, 13): every handmade
  tower at eight sizes and generated levels in every room, finishable by
  every Quest hero; the layout's rules (ground, room for the villain,
  towers, every shelf reachable, climbables seated); the moves (jump
  heights from the planner's arc, the frog's reach, the robot's hover, the
  astronaut's float, the duck's soft landings, the penguin's slide); hazards
  rolling down floor by floor, splitting, shattering, bouncing; the
  autoplay clearing stages at phone and desktop sizes with every kind of
  hero; friends earned (the bowl, a room's share, the cap of six, about one
  a room by default over whole games, often > now and then > rarely);
  the villains (sixteen, each exit its own and drawn; every one throws
  each of its own hazards, which then move sensibly, and its hazards are
  what come in a minute of play; the seasonal three only in season, in
  June's, October's, December's and January's rotation, any month by the
  setting; Captain Quackers leads through the bathroom more than six times
  in ten; every villain's first room finishable and beaten by the
  autoplay); difficulty (each step faster, busier and less forgiving; a one-pixel
  brush counts on Im-paw-sible and not on Easy; lives from the setting and
  Im-paw-sible's three; nothing thrown at 0% density and over 1.4× as much
  at 200%; more bonks the harder it gets, and Im-paw-sible both cleared and
  lost); villains in turn; house order and the
  December tree; taking over and the autoplay's return; the chonker, the
  coon, Peaceful and the laser; and that the autoplay gets bonked, has near
  misses and gets distracted, but mostly gets there.
- **Smoke** (`tools/smoke/checks/impawsible-tower.mjs`): alive on frame one; the autoplay climbs every
  floor and clears the stage, on a level every hero can finish; fifteen
  minutes of autoplay come to about one friend a room, never more than two
  in one, the trail never past six; the on-screen controller (on and off
  live, the play area above it on a phone, the pad takes over and walks and
  is never also a tap, the jump button jumps once, pause stops the game and
  play resumes it, the autoplay back after ten quiet seconds, swapped
  sides, the middle sides on a desktop, nothing saved); Pixel Quest's own
  controller check (the shared file) passes on master's Quest and on this
  one alike; every villain's card, its hazards thrown and its exit drawn,
  nothing saved; between stages, the windows lit before, midway and at the
  end of the climb (more each time), the house in the picture, dressed for
  June (nothing), December (lights on the eaves) and October (lanterns,
  bats), and on a phone; an arrow takes over and the autoplay returns after ten
  quiet seconds; a tap takes over; N brings the next villain each time and
  nothing is saved; December's tree (garland, tinsel, the star, the
  lights); October's pumpkins and bats; a phone held upright (one tower,
  the ground above the gesture bar); Game Boy is green.

**Not done:** no sound; the friends don't help (they only follow); the
autoplay's forward look ignores hazards it hasn't met yet (a bauble about
to fall from the ceiling), which is half of why it sometimes gets bonked.
