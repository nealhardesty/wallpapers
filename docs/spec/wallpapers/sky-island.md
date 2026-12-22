### 10.31 Sky Island (`sky-island`, owner request, 2026-11-11)

From the brainstorm's "The Last Floating Island" (a tiny island in an
enormous sky, one cottage, one resident), but the owner wanted **a small
town full of people**, in pixel art, randomised each load, with other
small towns floating by, pets everywhere (cats above all), wildlife,
forests, lakes, small mountains, waterfalls, and holiday and seasonal
touches. Decisions, from the Q&A: the real clock with overrides; the
owner's cats by name and temperament plus strays and dogs; a new island
every load with "keep this one"; every holiday set plus the owner's own
dates and a way to pin a season or holiday; visitors wave, birds cross, a
balloon ferries someone over; a light touch; a big island with sky all
round; local weather; ~20 folk with daily routines; and Seasonal gets it
as year-round filler.

**The second iteration (the same day).** The first was side-on, flat, and
too coarse (3 CSS px a pixel, a house 20 pixels tall in three colours),
had no underside to speak of and no ground below, and its passing
islands were scraps. The owner shared a reference picture (a 16-bit
fantasy village on a terraced floating island, seen from above and in
front, with a castle tower, a windmill, a red barn, cherry trees, a spring
that falls into a pond that falls into a lake that cascades off the edge
into a sea of cloud, banded rock trailing roots and crackling with cyan
magic, bits of rock in orbit, and other islands in the distance) and
asked for that, plus the far ground rolling slowly by below and small
islands that come and orbit ours. Decisions, from the second Q&A: an
elevated three-quarter view; a finer grid (2 CSS px a pixel) with every
sprite redrawn bigger, outlined and shaded in four or five tones; three
fixed tiers with random shapes; the deep banded underside with roots and
magic; the cloud sea with distant islands; a slow bob; passing islands as
whole islands; the ground below; the orbiters.

- **Pixels:** the canvas is the picture at its own resolution
  (`pixelSize` × round(min(width, height)/480 − 0.1): 2 on a laptop or a
  1080p monitor, 3 at 1440p, 4 at 4K, 1 on a phone) and CSS scales it up
  pixelated. Small sprites are rows of characters mapped to colours
  (`SkyIslandArt.rows`), facing left, flipped to face right: people 7×12
  (stand, walk, wave, sit, work, jump), cats 10×9 (the big ones a column
  longer, the fluffy ones with a soft edge: sit, sleep, walk, run, loaf,
  stretch, pounce), dogs, deer, goats, a fox, rabbits, ducks, birds,
  butterflies, an owl, the dragon. Buildings, trees, bushes, the castle
  tower, the windmill, clouds and rock fragments are drawn in code with
  an outline (`outline`) in a dark tint of the thing: a house is its
  front wall (plaster with timber framing, stone blocks, or the barn's red
  boards with white trim), a roof either gabled toward us or seen as its
  front slope with rows of tiles (or thatch), framed windows with four
  panes and a sill, an arched door with a step and a knob, a chimney, a
  shop sign, window boxes in the warm months, snow in winter; a tree is
  clumps of foliage each lit from its upper left in four tones (round,
  tall, birch, apple, cherry, pine, three sizes), bare with snow in
  winter.
- **The island from a seed** (`SkyIslandLogic.layout`, pure, in island
  pixels: x across, y down from the top tier's back line): **three tiers**,
  each a slab of ground with a visible top (its `back` and `front` edges
  by x, a flattened ellipse with a wobble) and a cliff face below its
  front edge down to its `foot`, where the next tier's ground begins; the
  top one small (the crag, the castle **tower** with its flag, usually a
  **windmill**, pines, the spring), the middle one wide (the **village**:
  two streets of houses round the **square** with its well, benches and
  stall, the **chapel** across from it), the bottom one the whole width
  (the **lake** with a pier and a sailboat, the **farm**: a red **barn**,
  fenced **fields** of wheat and cabbages or pumpkins, an orchard of apple
  and cherry trees, a farmhouse, sometimes a cottage by the lake and a
  **lighthouse** at the far tip). Below the lowest tier the **underside**
  tapers to a jagged point, deepest a little toward the water. **The
  water** runs down one side (`side`, `fallX`): the spring on top spills
  over its lip into a narrow **fall** down the first cliff, into the
  **pond** by the village (crossed by a footbridge where the front street
  passes), which spills into a second fall into the lake, which pours off
  the front edge in the **cascade**, wide, widening and thinning into mist
  below the underside. **Stairs** cut into each cliff join the tiers.
  Also: bushes, meadow flowers, lamps along the streets, props (barrels,
  crates, hay bales, flower beds, a signpost), **roots** trailing far below
  the underside, vines down the cliffs, cyan **cracks** low in the rock,
  crystals, **fragments** of rock in orbit, and the **cave** where a small
  green dragon mostly sleeps. The island has a name (Thistlehollow Isle,
  Pebblewick Rock…), shown in the panel with its seed. `seed` 0 (the
  default) draws a new island every load; **Keep this island** (a panel
  action, or `P`) pins the seed, and again lets it go; `N` rolls a new
  one. `islet: true` (passing islands under 200 px, and the orbiters) uses
  deeper tiers so a house still fits. The island shrinks to fit the screen's
  height when it must. The unit test lays out 120 seeds both ways and
  checks every tier's front is below its back and clear of the cliff
  above, the water chain lines up, every house stands on its street inside
  its tier and clear of the others, the pond and the lake, there's a
  chapel and a farm, the stairs join the tiers, fields and trees keep off
  the houses, every spot is reachable by straight legs (between tiers by
  the stairs, never wading the pond), and the same seed is the same island.
- **Getting about** (`SkyIslandLogic.route`, `tierAt`): everyone walks
  the streets. Every spot knows its tier; a walk goes up or down to the
  nearest street of its tier, along it, crossing between the village's
  streets only through a gap between houses (`gaps`), and between tiers
  by the stairs, then across to the target. The pier is a spot with its
  own legs (`then`): the manager's `walkTo` takes a walker out along the
  planks and, next time, back along them first (`retrace`). Dogs route the
  same way when their owner has changed tier.
- **The town's day** (`planFor`, by the hour from `host.now()`): everyone
  has a role and a home. The baker and the fisher are up at five; the
  fisher stands at the pier's end with a rod and now and then catches
  something (half the time the nearest cat runs out along the pier and
  makes off with it, and the fisher waves their arms); the farmer hoes the
  field; kids kick a ball between them in the meadow or the square, fly
  kites when the wind is up, and skate on the lake when it freezes; the
  mail carrier does the doors; a gardener waters; a roofer climbs a ladder
  and hammers on a roof; a merchant minds the stall; a fiddler plays in the
  square from four; walkers go up to the lookout by the tower, to the
  lakeside and the island's ends; strollers pair up on a bench at sunset;
  lunch is in the square; everyone's home by ten but the night watch, who
  patrols the streets with a lantern (a pool of light after dark).
  Umbrellas come out in the rain. A passing island gets a wave from most.
- **Cats** (`Cats`): the owner's roster (the same nine as §10.27, as
  pixels: Moofy black and fluffy with a white grin, Butters a chunky buff
  tabby, Waffles white with black splotches, Ras a tuxedo, Ibbie a grey
  tabby, Maus a tortie, Turkey a big grey tabby, Harry orange and white,
  Kitty Toes a fluffy blue Persian), each toggleable, plus `strays`. Each
  picks spots by temperament: sills, roofs, the pier, benches, the well,
  the footbridge's rail, the tower's platform, under trees, by lamps, next
  to a person. Ibbie sleeps on sills; Turkey loafs on the pier; Ras sits
  on a sill and knocks the flowerpot off it (it falls and breaks); Maus
  gets the zoomies (dashes about its tier for five seconds); Harry pounces
  at butterflies and birds; Moofy lurks under trees or near someone;
  Butters follows people; Waffles sits in the field; Kitty Toes judges
  from the castle's platform, the well or a roof. At night they take the
  sills. A tap on open ground calls the nearest cat over (up or down the
  stairs), with a meow (a heart, from Moofy). Hats on holidays.
- **Dogs** follow their owners about (down the stairs by the route), lie
  down when they sit, and now and then chase a cat on the same ground,
  which runs for a sill; the dog gives up and sits.
- **Wildlife** (`Wildlife`, × `wildlife` × density): small birds perch on
  roofs, the tower and trees, peck on the ground, and fly off when someone
  comes near; three circle the tower now and then; butterflies over the
  flowers on spring and summer afternoons; rabbits in the meadow that bolt
  from people; deer on the top that graze, wander and flee; goats along
  the crag; ducks on the lake (not when it's frozen); a fish that jumps now
  and then (and when the lake is tapped); a fox that trots the lower street
  at dusk; an owl in a pine at night, blinking; flocks of geese (spring and
  autumn) or small birds across the sky, and birds that fly over from a
  passing island; Halloween's bats round the tower and a ghost over the
  lake.
- **The sky:** the sun and moon from Harvest Valley's `HarvestSky.bodies`
  (the catalog loads `shared/harvest-sky.js` first); the colours
  (`SkyIslandLand.light`) ramp over the sun's altitude with a shared night
  and twilight and a day of the season's (summer's cornflower blue,
  spring's fresh, autumn's haze, winter's pale); a dithered gradient baked
  when the light has moved (every 6 s in twilight, else a minute); stars
  that twinkle; far clouds behind, a couple behind the upper tiers, a few
  in front of the underside, all drifting with the wind; `onScroll` pans
  them by depth. `sky` is live, a whole day in `cycleMinutes`, or pinned
  day, golden hour or night (via `HarvestSky.pinned`). The light of the
  hour is computed before the first bake, so frame one is right.
- **Below** (`cloudSea`, `ground`): a **sea of cloud** across the bottom
  of the screen in two tileable strips of billowing cumulus (the front
  bigger and brighter, both with gaps), rolling past at two speeds in
  front of and behind the island's tip (the cascade dissolves into it), the
  island's shadow on it, and a few far islands poking through, hazed. Under
  it, if `ground`, **the ground far below**: a patchwork of fields with
  hedges, woods, lakes, a winding river, roads and little towns of tiny
  roofs (snow in winter, autumn colours), washed with the horizon's colour
  in a baked haze thick at the top, rolling by slowest of all (the island
  is travelling); at night the towns' windows light. The island itself
  **bobs** (`bob`) four pixels over 25 s; the fragments, the roots and the
  clouds about the underside lag a little behind.
- **Under the island:** the strata are a dozen bands (soil, terracotta,
  rust, sand, ochre, moss, charcoal, slate…) with a wobble, lit on the left
  and dark on the right, outlined at the jagged edge; **roots** hang from
  the soil (three baked sway frames), vines from the cliffs; the **cyan
  magic** in the cracks low in the rock glows and pulses, crackles in
  flickering lines, and now and then throws an arc to a fragment passing
  in front; four to six **fragments** of banded rock (some with grass on
  top) orbit slowly, behind the island and then in front; the crystals
  glint at night; the cave's ember glows when its occupant is awake.
- **The night** is one wash over the island (`source-atop` on its
  scratch), then what shines: windows (by a per-day hash, fewer after
  23:00; a tap on a house switches its own; the tower's slits and the
  mill's window too), lamps, the magic, the crystals pulsing, the cave's
  ember, the lighthouse's beam, fireflies over the lake and the pond on
  summer nights, the watch's lantern, Christmas lights blinking, the
  towns far below.
- **Weather** (`weather`: whatever comes, fair, a shower, snow): a run of
  fair weather with showers now and then (more in spring and autumn, snow
  in winter), from a dark cloud that sits over the island, the rain
  falling only onto its highest ground at each x; a rainbow for a minute
  after; wind that comes and goes, bends the trees (on High), flies the
  kites, turns the mill and the flag, blows the leaves in autumn and the
  petals (cherry ones pink) in spring and leans the chimney smoke.
- **Seasons** (`seasonOf`, or pinned): the grass, the foliage (autumn
  trees each pick a colour; winter broadleaves are bare with snow on the
  branches; apples fruit in late summer and blossom in spring; cherries
  are pink in spring), window boxes in the warm months, snow on everything
  in winter (the roofs, the tower, the crag, the fields), the lake, the
  pond and the spring frozen (and the lake skated on) in January and
  February, chimney smoke in the cold months, the ground below in its
  season's colours too.
- **Holidays** (`holidayOf`, or pinned, with `decorations` off for a quiet
  one): Valentine's (hearts from the chimneys), St Patrick's (green
  bunting, shamrocks, a rainbow all day with a pot of gold at its end),
  Easter (the week before: eggs hidden among the flowers, which the kids
  find; bunny ears on the cats), the Fourth (bunting, fireworks after
  dark), Halloween (the week before: pumpkins at every door, lit at night;
  bats; a ghost; witch hats), Thanksgiving (the week: bunting, pumpkins
  by the stall), Christmas (all December to the 26th: lights along every
  eave, a tree in the square, wreaths, snowmen, Santa hats; a sleigh
  across the sky on the Eve; presents under the tree on the Day), New
  Year (the Eve from six, and the small hours: fireworks, party hats) and
  the owner's own **special dates** (`MM-DD Name`, one a line): a party,
  with a cake in the square, balloons on the lamps, confetti, everyone
  dancing there from five. Easter is computed; Thanksgiving is the fourth
  Thursday. Unit-tested for every one.
- **Visitors** (`Visitors`, about every `visitMinutes`): **a whole island
  of its own**, laid out from a seed by the same generator at 120 to 300 px
  wide (`SkyIslandLand.island`: terrain and every static sprite baked into
  one canvas; its falls, sails, flag, a few folk, a cat or two and its lit
  windows live), with its own name, drifting across far (small, behind
  ours, hazed) or near (big, below, between the layers of the cloud sea).
  Alongside, its folk wave and ours wave back, a few birds fly over, and
  (if `balloon`) a hot-air balloon may lift from it with a visitor (or a
  cat), land on our meadow, let them have a look round the square, the
  pier and the lookout for half a minute, and carry them home. **Orbiters**
  (`orbiters`, every ten minutes or so): a tiny island (100 to 120 px: a
  tower, a cottage, a tree or two, a person or two and a cat) rises from
  below and goes round ours two or three times on an ellipse about the
  underside, behind it (drawn before it, hazed) and then in front, its folk
  waving each time it comes round the front, and drifts off. `V`, `O` and
  `B` send one now.
- **Taps** (`touch`): a cat comes over; a person waves back (with a
  heart); the lake jumps a fish; a house at night switches its windows; the
  sky sends a bird off from there.
- **Panel:** a status line (the island's name, seed, population and cats,
  the season and holiday), **A new island** and **Keep this island** /
  **Let it go** (shown by the feed's `kept`), the seed as a number to
  type in or share; `bob`, `ground` and `orbiters` toggles. Keys: `N`
  new, `P` pin, `V` visitor, `O` orbiter, `B` balloon, `W` weather, `S`
  season, `H` holiday (each cycling, with a toast). `configVersion` 2.
- **Performance:** §4.8's row. Baking the statics into bands (split at the
  streets, so whoever walks a street is in front of its houses and behind
  the next street's) took the first version's Low tier from 50% to 17%;
  the second's bigger scratch (the underside, the tower's headroom), the
  cloud sea and the ground cost more per frame, so the roots are baked
  rather than drawn pixel by pixel, Low runs at 12 fps, and frames are
  paced on a steady timeline (the next due a frame after the last, never
  sooner) rather than from the rAF timestamp, which over-ran. Low 21%,
  Medium 38%.
- **Tests.** Unit (`tools/tests/sky-island.test.mjs`): the seeded random, the
  seasons, Easter and Thanksgiving, every holiday's run-up and day and the
  owner's dates, the names, 240 layouts' invariants and reproducibility,
  the routes (within a tier, between tiers by the stairs), the day's plan.
  Smoke: the cast on frame one (20 folk on more than one tier, 12 cats, 2
  dogs, animals), three tiers and three falls with four frames each, the
  terrain, the cloud sea and the ground baked, a pixelated canvas at about
  40 frames in 2 s, the same seed is the same island, `P` pins and unpins
  (and the storage shows it), a tap by the tower calls a cat up the stairs
  and it comes; `V` brings a whole island (three tiers, houses, three
  falls, residents), nobody waves until it's alongside and then both sides
  do; `O` brings an islet with a house; Halloween's pumpkins, Christmas
  Eve's lights, tree and lit windows with the cloud sea dark, Easter's
  eggs, a party on the owner's date with the folk in the square; Low bakes
  the trees and keeps fewer folk.
- **Seasonal:** every month's list (§4.2).

