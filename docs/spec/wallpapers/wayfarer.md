### 10.38 Wayfarer (`wayfarer`, owner request, 2026-11-15)

The owner's brief: a never-ending walk through a fantasy world, "cozy more
than anything", in the style of a well-known online fantasy game (animated
cartoon, but semi-realistic), with day and night, "just wandering into
forests, lakes, mountain passes and lots of towns and fantasy cities"; and
for the whole batch, "be extra creative here. fun is the theme." The
description below is of the world as it stands after nine rounds of the
owner's requests and reports (2026-11-15 to 11-24). Code comments that say
"the eighth pass" mean the one of 2026-11-24 that redid the animals' legs,
the trees, the buildings and the light.

**It is our own world.** The *style* is what was asked for: chunky
proportions, big readable shapes, painted colour, soft stepped light. No
names, races, places, creatures, markings or designs come from that game or
any other, and nothing is real (§1). Every shape is modelled in code as
triangles: no asset files, no libraries, no network. "Wayfarer" is one
string in the catalog if the owner wants another name.

**The second wallpaper on WebGL**, and built the other way round from Ice
Patrol (§10.34). There the ground is a formula the shaders evaluate; here
the ground has a road, bridges, lakes and towns worked into it, which no
shader could evaluate cheaply. So JavaScript builds the land as triangles,
a square at a time, and the height the traveller walks on is the same
function call that made the vertices: the two cannot disagree. WebGL 1
shaders (unchanged on a WebGL 2 context), needing no extensions.

#### The world (`WayLogic.world(seed, options)`, pure, unit-tested)

- **The road** runs on in +z for ever and wanders in x (two noises, never
  steeper than about 50° off its line), so it cannot cross itself. Every
  360 m of it (`SLOT`) is a *leg*, with a *place* at its middle. Everything
  is a function of the seed and of where you ask: nothing is stored,
  nothing repeats, and the hashes take whole numbers of any size, so three
  million kilometres out is the same kind of world (a test walks there).
- **Nine countries:** meadow, forest, deep forest (`deepwood`), lake, pass,
  farm, moor, coast and grove (the enchanted one: giant mushrooms, teal
  trees with glowing motes, wisps). A country lasts two legs (`RUN`, 720 m,
  about seven minutes; one leg was gone almost as soon as it had begun). A
  round visits each allowed country once in a shuffled order, never the
  same in two stretches running. Each sets how the land lies (hills by the
  road, how high the valley's sides climb: 215 m in the pass), how wooded
  it is and with what, its grass, its small plants and its animals.
- **Where two countries meet**, `world.share(x, z)` says which one a point
  belongs to: a border that wanders forty metres either way with tongues of
  each into the other and a narrow edge where they mingle. Trees, plants
  and the ground's colour all ask it. (A coin weighted by distance made a
  salt-and-pepper of firs among mushrooms that read as the land not knowing
  what it is.) `world.air(z)` turns the mist, falling leaves, motes and
  fireflies from one country's to the next slowly, never at a step.
- **The country is a setting.** `biomePick` (`all`, `woods`, `open`,
  `shore`, `high` or `choose`) and `biomeChoice` (chips for the nine; none
  ticked is all). Two countries go by turns; one never ends. Grand cities
  need meadow or farmland and walled cities open country, so a road through
  the deep forest alone has villages and landmarks only. A change of
  country, towns or season takes effect at once: the land where the
  traveller stands is rebuilt (same seed, same road) and the walk, the
  company and the hour go on.
- **Places.** By a roll per leg and the *Towns and cities* setting: a
  walled city (never in the pass, the deep forest, by the lake or on the
  coast), a village (a hamlet in the pass), or the country's own landmark:
  standing stones (meadow), a castle on a mound (meadow, moor), an elder
  tree with a door or a ruined tower (both forests), a jetty and a fishing
  hut (lake), a cairn and a broken watchtower (pass), a windmill and barn
  (farm), a ruined abbey (moor), a lighthouse (coast), a fairy ring under a
  giant mushroom (grove). The road is the same road whatever is built
  along it.
  - *A village* lines its street raggedly: timber-framed houses built for
    their plots, no two alike (floor heights, roof pitch, jetties, gables
    end-on or side-on, a dormer, a stone ground floor, a lean, ivy, window
    boxes, a chimney), an inn and shops with hanging signs, barrels and
    planters by the doors, a plaza with a well and two stalls, a notice
    board, a chapel, a cart, a bench, bunting, lamp posts, people, and a
    cat on a garden wall. By the water it has a jetty and boats.
  - *A walled city* is an oval of wall (crenellated, a tower every third
    length, flags) the road runs through gate to gate, two double rows of
    tall houses either side of the high street with a lane between them, a
    square with a fountain and five stalls, a keep and a spire tall enough
    to be the skyline from the street, washing across the back lanes,
    guards at the gates.
  - *A grand city* takes about a quarter of the meadow and farm legs (one
    leg in nineteen overall; never two running, never straight after a
    pass or a forest): a curtain wall 284 m by 224 m with a tower at every
    joint, round and square by turns, a moat, and at each end a gatehouse
    (two drums, a gallery on corbels, the portcullis half up, banners) with
    a drawbridge on chains. Inside: the high street between houses of three
    and four storeys, three streets across and two lanes each side, a
    market square 46 m across (fountain, pillar, a ring of stalls, a roofed
    market hall), a guild quarter with a belfried hall, a cathedral, and on
    a 25 m rock the castle: an inner wall of towers, a gate at the head of
    a ramp on arches, a keep, a great tower whose spire tops out some 80 m
    over the road, a hall and a chapel. Outside each gate: shacks, stalls,
    carts and three times the traffic; before the near one, a windmill.
    It lies level from gate to gate (halfway between its neighbours'
    heights, the road doing its climbing outside). *It is seen coming*: the
    leg before it is never a town, the woods stand back from the road, the
    far squares carry its great buildings and a handful of lights
    (`beacons`) drawn as glows as far as the land is, and the traveller
    stops 215 m short for a first sight and again 34 m short of the gate.
- **The ground (`ground(x, z)`).** The road's own height (it climbs gently
  from one leg's middle to the next, and is level where a stream crosses),
  plus hills that begin a few metres from the road, plus the valley's sides
  rising with distance. A settlement stands on levelled ground, a castle on
  its mound. A stream runs level right across the land in a valley of its
  own, under a stone bridge at the road, which is what `surface()` stands
  the traveller on.
- **The sea and the lakes are where they can be seen.** The coast is one
  coast: the sea on the same hand all the way (by the seed) and at one
  level, the road 4.5 to 11.5 m above it and 11 to 20 m from the tideline.
  The land falls from the road's verge to the shore (level ground out to a
  brink hides whatever lies below it from a camera 2.5 m up; only a
  village's quay is a brink), the seaward side keeps one tree in ten, and
  rocks stand out of the sea. A headland closes it, and the road turns
  inland, only where the next leg is another country (`sea.open`). A lake
  is a long one, its near shore along the road for most of its leg, 4.6 m
  below it. When each coast leg had its own bay behind level ground, the
  sea was in 0% of the follow camera's pictures; now it is in 65% (81% on
  the open road), and a lake in 32% (42%) (`node tools/wayfarer/sight.mjs
  --water`, `WayLogic.waterSeen`, 3 km and three seeds, 2026-11-16; a
  sample counts when open water is 3% of the picture).
- **The deep forest:** trees half as big again and a third more of them,
  ferns, mushrooms, bushes and fallen logs under them, the thickest mist.
  Every 10 m a bough leans out from either side, turn about (`BOUGH`,
  scatter's `bough`: an old trunk 6 to 8 m from the road that arches to
  just past its middle, its leaves 7 to 9 m up), so the road is a tunnel
  with the light at its far end. Far squares carry the same boughs, so
  nothing appears as the walk arrives; they thin out with the border; none
  stand on a place, a camp, a bridge or a bank; in snow they are bare wood.
  In autumn more leaves drift down here than anywhere and lie on the ground
  (`litter`).
- **Seasons** turn along the road, one every eleven legs or so, or `season`
  fixes one: leaf and grass colours, blossom and apples, bare trees and
  snow on roofs and ground in winter, leaves or petals in the air. The pass
  is always cold: rain falls there as snow.

#### Squares, and how they are built

- **Squares (`WayModels.square`).** The near ground is 64 m squares at 2 m
  a cell (4 m on Low), each with everything rooted in it (`scatter`: trees
  on a jittered grid, with glades; small plants thick by the road; what the
  place put there; fences, lamps, milestones, shrines and resting places;
  who lives there) stamped into one list of triangles. Far ground is 256 m
  squares at 16 m, carrying only buildings (with the trimmings left off)
  and a third of the trees in a few triangles each, and giving way (a hole
  in the shader) where the near squares are. So a wood thickens as the walk
  reaches it: that is by design.
- A vertex is 24 bytes: position, normal with occlusion, colour (its fourth
  byte is `gloss`: metal, glass and eyes catch the light), and four bytes
  the shaders read (how far inside the road's edge, cobbles, furrows, snow;
  or sway, glow, flutter, phase). The sign of the occlusion byte is
  `course`: the shaders lay coursed stone, flags or lapped tiles there.
- Squares are built as the walk reaches them, all round the traveller and
  not only ahead, in steps of three things at a time (`squareSteps`, a
  generator), 3 ms a frame, and the drawn set changes only when a new one
  is whole. A square built twice is the same square to the byte (a unit
  test, at every detail and tier).
- **Positions from the camera.** A square's vertices are in its own metres
  from its own corner; the shaders are given that corner *from the camera*,
  worked out in doubles. Everyone who moves is stamped already relative to
  the camera.
- **Level of detail is where a thing stands**, so nothing pops as the eye
  moves. In the 3×3 squares about the traveller:
  - within 18 m of the road (9 m on Medium, never on Low; half that in the
    forest, and in the grove and the deep forest none, where trees stand
    thick) trees are the fine ones (`way-detail.js`: roots, boughs, foliage
    in clumps, ridged or marked bark), and wells, stalls, carts, fences,
    lamps, benches, bridges and boulders have fine models. On High a fine
    tree carries leaves standing out of its clumps (`WaySoup.leaves`), up
    to 1,600 triangles; on Medium, sprays.
  - further from the road, High's plain trees are `rich` (leaves, a fir's
    drooping fronds, a willow's curtain), with 60% of the leaves where the
    woods are thick.
  - on High, houses are `fine` by the road and `rich` elsewhere: timbers
    standing off the plaster, windows and doors set back in frames, roofs
    with thickness and a ridge, and by the road rafters' ends, corner
    blocks and little roofs over some of the doors. Medium's and Low's are
    plain. A grand city's back rows are the far squares' plain shapes.

  Every clump of leaf is lit as part of the whole crown (its normals bent
  toward the crown's: `blob`'s `crown`), free on every tier.

#### The picture (`way-gl.js`)

The renderer extends `shared/gl-renderer.js`, and its moving things are
stamped with `shared/mesh-soup.js` (both shared with Fresh Tracks).

- **The look.** Colour is painted on the vertices (grass by country and
  season, rock where it is steep, sand at the water, snow where it is cold,
  the fields of a farm, heather on the moor) and then worked over in the
  fragment shader with a small tileable texture of four noises: three tones
  laid with a loaded brush, strokes close by, heavier on leaves and turned
  down on whoever moves (it made faces blotchy). The road is a ragged-edged
  band of worn earth with ruts, cobbled in town. Light is a wrapped
  terminator pulled a fifth of the way into three steps (two fifths banded
  every curve into facets), warm sun and cool sky, a rim of sky on edges
  that turn away. Leaves are lit with a wider wrap and glow with the sun
  behind them; whoever moves is lit smoothly across a limb. Occlusion
  painted on the vertices (the foot of a wall, under the eaves, under a
  tree) darkens the sky's light there.
- **Shadows** (`shadows`, medium): one picture from the sun (or the big
  moon) of what stands within 110 m of the traveller on High and 50 m
  below it, depth packed into three bytes of an ordinary texture, four taps
  weighed by where between them the point falls. The box moves in whole
  texels, so shadows do not swim as the walk moves it.
- **Water**: the sky lying on it at a glance (with `mirror`, medium, the
  clouds and far ranges too), clear in the shallows, a line of foam at the
  shore, the sun's glitter, rings where rain lands.
- **The sky** is one function the fog shares: a sun that rises behind the
  traveller's right shoulder and sets ahead and to the left (so the
  evenings are walked into), heaped clouds, two far ranges of mountains
  (taller near the pass), stars and a river of them, and two moons that are
  lit balls. Mist lies in the low ground at dawn and dusk. "Day", as a
  fixed hour, is mid-morning: high enough to be day, low enough to light
  one side of a street and shade the other.
- **Night.** Windows glow (it is in the triangles: a far city's windows are
  lit too), lamp posts throw pools on the cobbles (the nearest four lights
  are real ones in the shaders; the rest are glows), the traveller carries
  a light, mushrooms and wisps shine in the grove, fireflies blink where
  there is cover.
- **Nothing fills the lens:** whatever comes within two paces of it thins
  out to nothing in the shader.

#### The traveller

- **The journey** (`journeyStep`, pure). The traveller walks (1.75 m/s at
  Pace 1, a little slower in town), stops a few seconds where there is
  something to look at (the lake, a city's gates ahead, a castle, a
  landmark), keeps right while somebody passes, and after dark leaves the
  road at the next resting place, sits by a fire for most of a minute and
  walks on. Linear in elapsed time: the same road at 10 fps as at 120.
- **They walk the way they face** (`j.face`, an angle from the road's line,
  turned at no more than 2.6 rad/s): to a fire in a straight line, back
  onto the road on a curve, and to the right-hand side for oncoming traffic
  (`options.keep`). Easing their place across the road instead made them
  slide sideways. `standing()` gives `travel` as well as `heading`.
- **Nine travellers** (`WayActors.LOOKS`): the hooded ranger (default),
  wizard, bard and knight; and
  - **the barbarian woman**: athletic, in a fur top, a ragged fur kilt over
    fur trunks and fur boots, bracers, a necklace of teeth, braids, blue
    warpaint (a toggle), an axe on her back and a spear to walk with. No
    cloak, hood or staff: after dark she holds up a burning brand. Clothed
    as a swimmer is; nothing more. **The barbarian man** is in a pelt and
    kilt with a sword and a long axe.
  - **The Evenfolk** are our own tall, long-eared people of the twilight
    woods: lilac-skinned, with eyes that hold a light and three pale stars
    along each cheekbone. **The druid** wears a laced bodice, leaf skirts,
    a small feather mantle and a helm of bark and bronze with a stag's
    antlers (a light at every tip and four fireflies about them at night),
    and **changes shape**: a bear, an owl-beast (our own: round, barred,
    upright, with tufts, lamp eyes and stubby wings) or a great black cat,
    each keeping her antlers, a collar of leaves and her glowing marks.
    `WayLogic.shiftStep` (pure, by the seed and elapsed time): Now and then
    is 80 to 230 s herself and 35 to 120 s changed, Often shorter, Never
    only at the key; the bear is likelier in forest and pass, the owl-beast
    in the grove, the cat at night. A change takes 1.7 s in a swirl of
    leaves and motes (reduced motion: a still ring of them) and never
    begins at a rest. The cats in the company bristle when the bear
    appears. **The elf ranger** (id `archer`; silver hair tied high, a
    short cape, a quiver, a recurve longbow) sights along an arrow at a
    view and lets down without loosing. `pose.aim` drives the draw; both
    arms are solved to their hands (`reach`), and the bow is modelled in 25
    steps of draw (`P.bow(q, arrow)`), its string two straight lines from
    the limbs to the fingers.
  - **the rogue**: dark leathers, a cowl and scarf, a dagger strapped to
    each thigh. `WayLogic.stealthStep` (pure): she goes unseen past the
    guards at a city's gate, into a town after dark and while somebody is
    coming up the road (and, on Often, for a stretch now and then); never
    at a rest, where she tosses a knife or puts a hand down to the first
    cat of the company (`ctx.pet`). Unseen she is drawn apart, see-through:
    an outline of the sky's light. She goes over a fence between the road
    and a fire (`WayLogic.vault`, only where `fenceAt` says there is one).
- **Figures.** `way-people.js` hangs a skeleton with rounded limbs on real
  joints, hands with fingers, a face whose eyes lie *in* it and blink, hair
  with weight, cloth with folds: 7,500 to 9,900 triangles a traveller. The
  same skeleton with a few plain models (`WayActors.person`, 600 to 830) is
  everybody else, but for the nearest four townsfolk on High and one on
  Medium within 9 m or so of the eye, and is the first four travellers on
  Low or far from the eye.

#### The company

46 kinds, up to twelve at once (`PARTY_MAX`; `STATIONS` and `HEARTH` hold a
place on the road and by the fire for each). *The company* is **Surprise
me** with *How many* (0 to 12, 3 by default: one of the named cats, then
one from each other kind by turns, by the world's seed), or **I will choose
them**, which shows a chip for everyone in five rows by kind (all the one
list, `companionChoice`, kept in the order ticked) and a line saying how
many walk ("14 ticked: the first 12 walk with you"). Whoever is ticked
walks; nobody ticked walks alone. `configVersion` 2 removed an older
`companion` key ("first companion") and per-kind modes, whose rules nobody
could guess from the panel.

- **The named cats** are the owner's own, from The Cat vs. the Ornament
  (§10.27) and Sky Island (§10.31), by the roster's names and coats (a
  unit test checks each against `CatOrnamentLogic.ROSTER`): **Moofy**
  (black and fluffy, with the white grin; lags and lurks), **Butters**
  (chunky buff tabby; at the heel, belly-up by the fire), **Waffles**
  (white with black patches; scouts ahead), **Ras The Destroyer** (a
  tuxedo; chases butterflies), **Ibbie** (grey tabby; rides), **Maus**
  (tortie, half her face brown; the zoomies), **Turkey** (big mottled grey;
  plods, belly-up at rest), **Harry** (orange and white; chases), **Kitty
  Toes** (a fluffy blue Persian with orange eyes; walks a little apart).
  And a stray tabby.
- Dogs: a brown dog, a long-eared hound, a sheepdog that weaves about
  behind, a terrier pup. Farm: a pack pony and a donkey (led), a goat, a
  pig, a lamb, a goose, a hen (rides), a duck with ducklings. Wild: a fox,
  a badger, an otter, a hedgehog (rides), a snow hare, a fawn, a bear cub,
  a red squirrel (rides), a moss-backed tortoise, a frog, a raven and a
  hawk overhead, an owl (asleep on a shoulder by day, flying at night).
  Stranger: a wisp, a paper-lantern spirit, a dragon whelp, a clockwork
  beetle, a brass automaton, a mushroom-folk child, a small cloud, a
  spellbook that flaps, a moon moth, a great snail with a lit window in its
  shell, a boulderling.
- `WayLogic.companionStep` (pure): each has a place about the traveller in
  the road's own terms, on the road's width and out of the middle of the
  picture; later ones go round earlier ones and everyone round the
  traveller and a low camera (`ctx.avoid`); they keep right while a cart
  passes; scouts run ahead and sit to wait; laggers sniff and catch up;
  chasers go after a butterfly that is drawn; fliers come down when the
  walk stops; by the fire each settles its own way; a deer near the road
  makes the dogs point and the timid hide behind the traveller's legs.
- **How a walker moves.** It keeps the walk's own velocity and closes the
  gap to its place on top of it, faces the way it has gone, takes a step or
  two back or aside without turning, faces down the road when the walk
  stops, and turns no faster than its size allows (`turnRate`: 1.7 rad/s
  for the pony and donkey, 2.6 for the middling, 4.5 for the small).
  Heading for a place that itself moves is what once made the pack animals
  spin whenever the traveller slowed.
- **A change shows on the road** (`partyChange`): whoever stays keeps
  walking, newcomers start 8 m and more back (3 m for the slow ones) and
  run up, and the rest turn back the way they came (`leavers`).
- **A four-legged rider** lies along the right shoulder, out past the hood
  (`pose.ride`), facing the way they walk, the outside paw over the front,
  the tail hanging; lying on the pack it hung off it lopsided.

#### Everybody else (`WayActors`, `WayCompanions`)

- Townsfolk stroll, stand at their stalls, talk, sit, hoe, fish and guard,
  and wave as you pass; children run rings; carts, riders and walkers come
  the other way; other travellers camp at night; across the sky go geese,
  and far off a dragon, an airship or a balloon. Fewer are about after dark
  and in the rain; guards stay. Townsfolk are drawn to 160 m on High, 55 m
  on Medium and 30 m on Low.
- **Giving way** (`WayLogic.giveWay`, pure): townsfolk step out to the side
  of the road and back, at a walking pace, turned the way they step, for
  the camera (6.2 m in front of it, 3 m behind), the traveller and one
  another; the seated stay put, and nobody goes more than 3.2 m off their
  place. Pushed straight away from a camera they read as sliding backwards.
- **Four feet.** All four-legged animals, companions, herds and wildlife
  alike, share one rig (`WayCompanions.quad`), birds another; plainer ones
  stand in further off (`WayActors.beast`, `bird`). Each foot is put down
  and the leg solved to it: `WayLogic.GAIT` says when each foot goes in a
  walk, trot, gallop, bound, hop, plod, waddle and scuttle; `gaitFoot`
  keeps a foot on the ground where it was put; `legSolve` is a two-bone
  solve with the joint on the side asked for (a fore leg's "knee" is its
  wrist, which folds the hoof back and up; the hind joint you see is the
  hock, which points back and brings the foot forward). `gaitMix`
  crossfades gaits by the Froude number (speed² over g × height), as real
  animals do whatever their size. Callers pass the speed they really go,
  and far beasts advance at the near rig's stride, so an animal keeps step
  as it changes model.
- A companion or roadside animal is 3,200 to 3,800 triangles, its `lite`
  build 1,300 to 1,700. Companions are `lite` beyond 16 m (6.5 m on
  Medium), on Low, from the seventh on, and, with more than six, from the
  fourth on.

#### Wildlife

*Who.* 41 kinds (`WayLogic.WILD`), each country its own (`WILDLIFE`;
`WILD_SHOW` for the big ones, `WILD_SMALL` for the small). Bears (one
scratches its back on a tree, one fishes at a lake's edge), stags,
squirrels up the trunks and out along the boughs, boar with piglets, fox
cubs, badgers, hares that box, pheasants, a kestrel hanging on the wind,
herons, swans with cygnets, otters, seals, crabs, wild ponies, ibex,
marmots, an eagle; in the grove moon-hares, white stags and mushlings that
glow or wander; butterflies and swallows by day, bats and glow-worms after
dark. The small ones: rabbits, field mice, chipmunks, toads, frogs that go
in with a plop, dragonflies, grouse, pikas, glow-mice. Towns have mice (and
rats, in cities) along the foot of the house fronts, four at most to a
wall, and sparrows in the street. The herds and flocks (sheep, cows, deer,
rabbits, goats, ducks, gulls, crows, wisps) are placed by `scatter`.

*Where.* `world.wildlife(cz)` gives up to 24 parties to each 64 m of road,
the same whenever it is asked: three tiers of eight places, each with a
`roll` of its tier plus a share. The setting lets out those under its level
(`WILD_LEVELS`: none 0, few 0.15, some 0.6, plenty 0.96, abundant 1.96,
teeming 2.96; × 0.55 to 1 by the tier's density), so turning it up adds
animals and moves none. Two of the first eight are for the country's big
animals: on the verge 7 to 12 m from the road, one each side, with a clear
line from the road forty metres back, holding their ground until the
traveller is within nine metres or so. Every kind has a distance it keeps
from the road's middle (`keep`: 6 m or more on the ground, 20 m for the
bear). None are placed in a town (but swallows and bats over the roofs), at
a landmark or a camp.

*What they do* (`wildStep`): graze and look up as the traveller nears; the
shy ones bound away (a heron, a pheasant and a grouse get up and fly); the
young follow the first of their party. Many parties with dry ground
opposite cross the road, once, while the traveller is 40 to 62 m short of
them, and only where the verge is open: no fence, dry wall, lamp or the
like for them to walk through (`VERGE`). Bears and wild ponies never cross.

*The setting* (`wildlife`, `abundant` by default: "there needs to be more
of them") takes effect at once and leaves the walk alone. It governs the
herds and flocks too (`WAY_WILD`: ×0, 0.6, 1, 1.5, 2, 2.6); `life` is folk
and traffic only.

*How they are drawn.* Within 13 m (8 m on Medium, never on Low, but for
those too small to have a far stand-in) as the companions' lite rig, beyond
it as `WayActors`' plain beasts and birds; the nearest 44, 26 or 14 by the
tier, × 1.5 at abundant and × 2 at teeming; they grow over the last of the
distance, so nobody appears at full size.

*Whether they are seen.* Wildlife spread evenly over the land was there and
not seen: 12% of samples at `some`. `make wayfarer-sight`
(`WayLogic.wildSeen`) walks each country behind the follow camera and every four
seconds counts the wild animals in the picture (on the screen, 12 px tall
or more at 1080p, nothing between). Share of samples with one, whole walk
and (on the open road), 3 km and three seeds, 2026-11-16, before abundant
and teeming existed:

| country | some | plenty |
|---|---|---|
| meadow | 55% (76%) | 61% (79%) |
| forest | 51% (64%) | 62% (75%) |
| deep forest | 40% (45%) | 51% (55%) |
| lake | 52% (59%) | 63% (70%) |
| pass | 60% (64%) | 72% (77%) |
| farm | 56% (77%) | 64% (83%) |
| moor | 70% (89%) | 78% (93%) |
| coast | 45% (52%) | 61% (67%) |
| grove | 65% (83%) | 75% (89%) |
| all | 49% (61%) | 59% (71%) |

The aim was 70% at `some` and 90% at `plenty` over the whole walk. It is
not met: towns are 21 to 39% of a walk, the deep forest's own boughs stand
in front of what is behind them, and the shore is far from the road. A unit
test holds the open-road figures a good way under these.

#### Cameras, hands and keys (`camera`, pure)

- *Follow* is on the road behind the traveller; *first* is their eyes;
  *drift* cuts every quarter minute between six shots (`SHOTS`: a crane, a
  meeting, a bird's view, a low one backing away, one they walk past, a
  high one), with a breath of dark at each cut. These sit on the road
  itself, where nothing is ever built or grows, or above the rooftops, so
  none needs to know what it might be inside. A drag turns the view and it
  eases back after four seconds; `onScroll` turns it with Android's pages.
  The page is `touch-action: none` while *Touch* is on, or a phone's
  browser takes the finger for a pan and cancels the drag.
- **Orbit** looks at the traveller from any bearing (0° behind them, 90° at
  their right hand, measured from the way the road is going) and any height
  from 2° in the grass to 90° overhead, 2.5 to 60 m out. A drag sets it
  directly (60% of a turn across the screen) and it **stays**; the wheel
  moves it in and out. *The orbit* is `fixed` or `turning` (a turn every
  75 s, the height swaying ±9°; it carries on from where a hand left it
  after 4 s; reduced motion holds). Where it is left goes into the settings
  (`orbitAzimuth`, `orbitElevation`, `orbitDistance`) 0.6 s after the hand
  is off it. That write must not come back as another tab's change: it once
  rebuilt the stage, so a drag seemed to switch the country (§4.1, §4.4;
  the smoke check drags five times in each mode in the player page).
  - It is the one camera that leaves the road, so it is the one that knows
    what it might be inside. `WayLogic.sightline` sweeps from the traveller
    toward the camera against the ground, the water and `world.solids`
    (every tree as drums, every house as a box, walls, towers, gates with
    the arch left open); it comes in at once to just short of the first
    thing met and goes out again at 7 m/s; the place itself is then checked
    (`inOpen`).
  - Leaves more than 3.4 m above the traveller's feet within 5 m of the
    line from the eye to them are dithered away (`uCut`, `uCutY`), so it
    looks down a well in the leaves instead of at a roof. Leaves only: the
    wood, the shadows and the animals stay.
- **Keys:** `V` camera, `T` time of day, `X` weather, `N` on to the next
  place (the walk jumps to just short of it, through the same dip), `G` the
  druid's or the rogue's craft now.
- `?place=grand` (or `city`, `village`, …) sets off just short of one.

#### Cost

The stage's governor (§4.8) times the page's callbacks and cannot see the
GPU, so, as Ice Patrol does, the wallpaper watches its own frames
(`WAY_GPU`). Late for 2.5 s, it gives up shadows, then pixels (render scale
0.75, 0.55, 0.4), and with the last two the fine models and the outer rings
of squares; it remembers the step under `host.storage` and starts one
better each time. A software renderer starts, and stays, at the last step.

- Tiers: near squares 7×7 (High) or 5×5; far 9×9, 7×7 (Medium) or 5×5
  (Low), with the fog drawn in to match; trees and plants × density, by a
  hash, so a thinned wood is the same wood; herds × (0.4 + 0.6 density);
  drops × density; `shadows` and `mirror` declared in the catalog.
- A lost context (`webglcontextlost`) is rebuilt and every square uploaded
  again.
- Reduced motion: no head bob and little sway. A whole first frame is built
  and drawn in `start()` (about 0.3 s on the machine it was built on).
- **Triangle targets:** High 800k (the owner: "ok to raise high"), Medium
  220k, Low 100k a frame, shadow pass included. `make wayfarer-budget`
  (seed 7; follow / a 40 m orbit), 2026-11-24, at the old default wildlife
  (`some`):

  | | forest road | deep forest | village | grand gate | grand square |
  |---|---|---|---|---|---|
  | High | 664k / 446k | 601k / 716k | 489k / 566k | 457k / 455k | 572k / 703k |
  | Medium | 264k / 205k | 209k / 248k | 197k / 211k | 183k / 172k | 206k / 243k |
  | Low | 103k / 75k | 77k / 92k | 89k / 85k | 94k / 82k | 89k / 100k |

  The `abundant` default then added up to 28k on High, 4k to 10k on Medium
  and 1k to 6k on Low. So Medium is over by a fifth on a forest road and a
  tenth in a far orbit of the deep forest and the grand square, and Low by
  a little on the forest road.
- **No WebGL:** the same walk as a flat picture on a 2D canvas: slices of
  the real ground in the country's colours, water where it lies, the road
  as a ribbon, the nearest trees and houses as cut-outs (windows lit at
  night), and the traveller as one cut-out in their own colours, without
  the company. Orbit is the follow camera there. It is what the smoke test
  times.

#### Tools and tests

- `make wayfarer-gait`: rows of frames of any kind at a walk, trot and
  gallop, with the feet's marks on the ground, and the cat on the shoulder.
  `make wayfarer-models`: every tree and four houses at each level of
  detail. Both pose the wallpaper's own triangles in Node and fill them
  with a small z-buffer (`tools/wayfarer/raster.mjs`): no browser, the same
  sheet every time. `make wayfarer-budget` and `make wayfarer-sight`: the
  tables above.
- **Unit** (`tools/tests/wayfarer.test.mjs`, 39): the road, the ground, the
  countries, places and what grows, at home and 3 × 10⁹ m out; the same
  seed is the same world, and no tree changes its mind at a border; hours
  of journey, at 10 to 120 fps, nobody sliding to a fire or for a cart;
  every camera in clear air for an hour; the sky and weather; squares and
  fine models within budget; everyone posed; the company (count, coats,
  room, changes, nobody spinning); the crafts; grand cities; the deep
  forest's roof; the bow; wildlife (where, crossing, the small ones, how
  often seen); the coast in the picture; four feet; giving way; the
  schema's options against the code's; and a source check (no pixel reads,
  clocks, timers or storage of its own; GLSL a WebGL 1 GPU will take).
- **Smoke** (`tools/smoke/checks/wayfarer.mjs`): on the road on frame one;
  the cameras, a drag and the keys; night, rain and snow; the orbit's drag,
  wheel, overhead, grass and a village; the company in the stage and in the
  panel; the druid and the rogue there and back; a grand city at its gate,
  in its square, on its drawbridge and from down the road at night; the
  country and the wildlife changed live; the player page dragged; the 2D
  fallback at the same pace on Low as on High; a phone held upright.

**Not verified.** Everything was built on a software renderer (headless
Chrome), where a frame takes a third of a second: frame rate, smoothness,
the shadow map's quality and the GPU watch's thresholds on a real GPU, a
phone, the Mac saver and the Windows host are untested here (see "Open
questions"; the owner has watched it on a real GPU, and several of the
reports above came from that). `make bench` was not run for it. It was
judged in stills and sheets of frames, never in motion at speed; nor is it
known whether a mouse at the foot of a wall reads at a phone's size.

**Not built:** steering by hand (the road is the point; `N` skips ahead);
pinch to zoom (no multi-touch in `host.gestures`: on a phone the distance
is the slider); people going indoors at dusk (fewer are simply about after
dark), or on the castle's ramp; houses you can see into; rivers that run to
the lake; surf, wet sand, a causeway, a harbour or a wreck on the coast;
sound.
