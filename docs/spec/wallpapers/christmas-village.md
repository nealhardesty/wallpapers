### 10.40 Christmas Village, the first (`christmas-village`, 2026-11-19; **retired 2026-12-03**)

The first Christmas Village was flat: a New England town painted at
daylight colour in an oblique view, without perspective, and washed one
colour for the hour. Its successor, Painted Village (§10.41), painted the
same town from the same hill with real light. The owner, 2026-12-03:
"delete the 'Christmas Village' and RENAME painted village to Christmas
village in entirety". So the flat village and everything that was only
its own (its manager, scene, actors, art and buildings, its settings,
tests, smoke checks and thumbnail) were deleted, and the painted one took
its name, its id, its folder and its place in December's rotation (§4.2).
What the painted one used of it (the calendar, the windows' hours and the
skaters' steering) was folded into its `village-logic.js`, and is
described in §10.41. Stored choices and settings move over by themselves
(§4.2, "Renamed wallpapers"). The flat village is in the history (last
at commit `9957528`) and nowhere else.

### 10.41 Christmas Village (`christmas-village`, formerly Painted Village, `painted-village`; owner request, 2026-11-19; **built 2026-11-19**, renamed 2026-12-03)

Named Painted Village until 2026-12-03, when the first Christmas Village
(§10.40) was retired and this one took its name, id and folder; its files
went from `painted-*.js` to `village-*.js`, its globals from `Painted*` to
`Village*`. Below, "the first village" is §10.40's.

The owner, on the first Christmas Village (§10.40): "a good start… I like
the motif. But it's lacking something. I ask for realistic, I get 8bit."
The references: a luminist
Christmas village at dusk (a stone bridge, cottages with every window lit,
a frozen stream, skaters, a church in the haze), a church service in the
snow, a tree under moonlight, Norman Rockwell's *Stockbridge Main Street at
Christmas* (1967: a New England main street at dusk as one long panorama),
and a storybook snowy town with animal neighbours. "Realism with whimsy…
be creative. be realistic."

The references were studied, never copied: no painting is traced, no
artist's name or trademark appears in the product, and the town is still
Evergreen Hollow, which is nowhere. Everything is drawn in code.

A spike came first (one still picture, kept until the wallpaper replaced
it), and four questions went to the owner. The answers: **a second
wallpaper for now** (§10.40 stayed as it was, beside this one, until
2026-12-03); **New England** buildings (clapboard, a white meetinghouse, a covered bridge, a
general store); **no particular year** (sleighs and gas lamps, no cars);
**Live** by default, with **Dusk**, the paintings' hour, one choice away.

The first build (2026-11-19) took the references at their word and stood
in the street: a store, a bridge and one house, large. The owner, on
seeing it: "the aesthetic is much better. But what happened to the
original scene? I thought we would still have skaters, and a perspective
of the town including the full town, a town square, the skating rink, the
mountain house, the Christmas tree lot… basically, the original, in the
new painting style." So the picture was laid out again (2026-11-20) as
the first village's: **the whole town from the hill above the pond**, with every
part of it, painted and lit by this section's method. What was asked for
was a new look, not a smaller scene. The street-level arrangement is in
the history (commit `9d830da`) and nowhere else.

The owner's third round, the same day, nine points: the sledding hill
"should be a hill not a set of grooves", and the sledders "need more
momentum at the end"; "not sure where the ice skaters are? is it the time
of day?" (it was: three in the morning); the train should "look more like
a train than an orbiting set of boxes"; "more buildings. much more
configurable"; the cabin "needs to look more integrated into the hillside.
A trail up to it would be good"; "bears and deer in the forest.
squirrels"; "the callout text just doesn't fit, drop it"; the sign "can be
smaller"; "more cats. configurable, but start with 3 extra in addition to
the store cat". All nine are in what follows. "Callout text" was read as
the toasts (the days to Christmas, the clock striking, sleigh bells, the
snowman's remark): the *Callouts* setting and everything it switched are
gone. A key press still answers with a word, as in every wallpaper, and
the carollers' notes and a sleeping cat's z are drawn in the picture.

#### 10.41.1 Why the first village read as clip art, and what this does instead

| | The first village (§10.40) | What the paintings do | This one |
|---|---|---|---|
| Where we stand | A hill above the pond, drawn without perspective: a house is 60 px tall wherever it stands | Many stand in the street; the village views stand on a hill | The same hill, and the same town, in true perspective: an eye 26 m up, a world in metres, skaters twice the size of the villagers on the green, the glow behind the mountain |
| Light | The picture is painted in daylight and washed one colour for the hour; windows are yellow rectangles | Light is the subject: every window and lamp lights the snow in front of it | Each stroke is lit by the sky, by a key light and by every lamp near it, by distance and facing |
| Colour | One cold blue | Warm against cool | The sky's light is cool, the lamps' warm; snow has no colour of its own, so it takes both |
| Edges | Every edge is a vector's | Brushwork: edges are lost and found | About 300,000 strokes, broad to fine, each stopping where the colour under it changes |
| Air | None | Everything far dissolves into the colour of the light | Haze by depth, warmer toward the glow |
| Repetition | The same fir stamped in rows | Nothing twice | Every tree grown from its own seed |

#### 10.41.2 The method: painted light (`village-plates.js`, `village-bake.js`)

A fixed camera makes this affordable: everything expensive happens once
per layout, and a frame is one blit and the cast. Plain 2D canvas, no
WebGL, no pixel read after the bake.

1. **The underpainting** (`Plates`, tens of ms). Every shape is filled
   into several plates at once: its local colour in flat daylight; how it
   **stands** (the row of its foot, kept with most of its precision far
   away; one of eight kinds of surface: ground, snow lying on something,
   a wall facing us, a wall facing left or right, a roof slope facing
   left or right, lit from within; extra air in front of it); how it is
   **brushed** (direction or "follow the ground", the finest stroke
   wanted, the material); what is still showing of the glass and of the
   sky; the ground's humps; and each standing thing's shadow for the two
   key lights. Whatever stands is drawn through `Plates.solid`, which
   draws it again as a silhouette for its shadows, for the bands (below)
   and for the ice. What lies on the ground is no silhouette.
   - The eight kinds are spaced (0, 37, 83, 127, 167, 199, 229, 255) so
     that an antialiased edge between two of them is seldom a third; the
     bake gives any pixel that is not a kind a neighbour's values.
2. **The strokes** (`bake`, a generator). Six passes, 30 px wide down to
   1.4 (× the picture's height / 900 × *Brushwork*), on a jittered grid:
   the last is for windows, shutters and figures, which from the hill are
   a few pixels each. A
   place takes no stroke finer than it asks for. A stroke runs along its
   direction until the colour under it has changed by more than 54 in 765
   or the kind of surface is another (`VillageLogic.run`, unit-tested), so
   silhouettes hold and everything else is loose. Each carries a fixed
   jitter of value and warmth by material, and a ridge: a lighter line
   down one side, a darker down the other.
3. **What a stroke is painted into.** Not one picture: plates.
   - `paint`, full size: its local colour × (1 − the air in front of it).
   - `S`, `A`, `B`, half size, greys: how much it takes of the sky's
     light, of the low light from behind the mountain (the afterglow, and
     after it the moon) and of the day's sun over our left shoulder.
     Shadows are in `A` and `B`; frost lets `A` through; the ground's
     normal comes from the humps.
   - `hz`, half size: the air in front of it. `skym`: whether it is sky.
   - a **patch** per group of lights (a lamp; a floor of a house's
     windows; the grand tree; the fire): the light it takes from that
     group, in the light's colour, on a canvas the size of the group's
     reach (at most 18 m, falling to nothing there). Broad and middle
     passes only: light is soft, and painted in strokes a pool keeps a
     brushed edge. A soft knee keeps the hottest of a pool its own colour.
     Glass joins its own group's patch as light of its own, and the glow
     off it (the glass, spread at three sizes by scaling down and up: no
     `ctx.filter`, which WebKit lacks) is a sprite per group.
   - **Every stroke owns its place in every plate.** The first build kept
     the haze and the sky's mask exact to the pixel while strokes spilled
     over silhouettes: a far ridge got a dark fringe (thinned paint under
     the sky's light) and a bright one (sky paint under the ridge's light
     and haze). Painting `hz`, `skym` and black into `S`/`A`/`B` under sky
     strokes with the same stroke ended it.
   - **A patch is painted, not added.** The first build drew patch strokes
     with `lighter`: overlapping strokes summed to white, every pool
     clipped, and no amount of turning the lamps down helped. The smoke
     check for a lamp's pool found it (the snow was 255 with the lamp lit
     or out).
4. **A light step** (`Painting.step`), when the hour's colour has moved 3
   in 255 or a group has changed. Light is kept at **half strength**, so
   that it can pass 1:
   `light = S × sky/2 + A × key/2 + B × sun/2` (each a fill, a `multiply`
   and a `lighter`), then each lit group's patch **screened** on at its
   level × the hour's exposure (screened, so that where several pools
   meet the snow keeps some colour), then the sky itself (it is its own
   light: gradient, afterglow, stars, moon, clouds, northern lights,
   drawn at half strength and multiplied by `skym`), then a vignette.
   `lit = paint × light` (`multiply`), `+ lit` (`lighter`: the doubling),
   `+ haze colour × hz` (warmer toward the glow), then the ice, the glow
   sprites and the bulbs. About a dozen blends, most at half size. A
   window going on or off redoes only its patch's rectangle; the sky's
   drift redoes only the sky, every 5 s.
5. **The ice** (effect `reflections`): the lit sky mirrored about the
   horizon, then each standing thing by the pond mirrored about its own
   foot through its silhouette, the lot run down by scaling to a seventh
   of the height and back, kept to a mask painted with the ice's own
   strokes (bare ice shows it, blown snow does not), and laid over the
   lit ice at two thirds. It is the step's last blend, so the ice shows
   the bulbs on the grand tree too.
6. **A frame**: one blit of `lit`, then the cast, smoke, a few bulbs
   brighter, the falling snow.
7. **Who walks behind what.** The depths in `VillageLogic.BANDS` (1.17,
   1.79, 2.12, 2.44, 2.95, 3.45: the firs in the corners, the pond's
   bank, the grand tree, the street's lamps and the bridge, the front
   row, the back rows) cut the picture into "everything nearer than
   this": a half-size mask each, from the silhouettes. After an actor is
   drawn, the lit picture is put back over them through the mask of the
   last band not beyond them. So the horse and sleigh go into the covered
   bridge and come out, and nobody walks in front of the tree they are
   behind. The rule that makes it work is the layout's: what stands by a
   lane stands just nearer than a band (unit-tested for the lamps, the
   doors, the bridge and the rink). Lettering too small for a brush
   (the town's sign, the store's, the barn's, the cocoa hut's) is the
   signwriter's: laid over the finished strokes (`Plates.letter`), unless
   something stands in front of it.
8. **Moving light** (effect `moving-lights`): the carollers' lantern, the
   sleigh's lamp, the toy train's headlamp, the bonfire's flicker. A
   rectangle of `paint`, multiplied by a pool sprite, cut to an ellipse,
   added to the frame.
9. **The cast** is drawn in metres, a dozen dabs each, and lit a few
   times a second by `Painting.lightAt`: the sky, the keys and whichever
   lamps are near and lit, with a brighter edge on the coat toward the
   stronger side. Footprints and skate marks are dabs into `paint` itself
   (`darken`, `lighten`: a print is never darker than a print), so they
   stay, and take the light.
10. **The day** is `VillageLogic.light(sun's altitude, moonlight)`: six
    keyframes from night to noon for the sky's five stops, the three
    lights, the two haze colours, the glow, the clouds, the ice, the
    smoke, the vignette, and how much a lamp counts (1.25 at night, 0.08
    at noon). Continuous (unit-tested), and within what the plates hold.
    The two key directions are fixed: painter's licence instead of a
    shadow that sweeps.

**The bake is shown.** It runs in slices of 35% of a frame (5 to 14 ms).
On a first load the manager runs it as far as a lit underpainting before
the first frame, then the picture paints itself, broad strokes first, a
light step every 170 ms. A change of layout paints a new picture in the
background and the old one stays up until the new one has its three
broad passes. `P` paints it again.

**A resize** (the owner, 2026-11-29: "when resizing, or making it
fullscreen, the animations appear all in the wrong place"). The old
picture was blitted stretched to the new window while the cast, the sky,
the smoke and the snow were drawn by the new window's size against the
old camera, so for the seconds before the new painting was up nothing
stood where the picture showed it. Now `W`, `H` and `bottom` are the
painting on show's, set only when it goes up (`show`), and everything
drawn over it, taps included, works in them; the window's own size is
`view`. Until the new painting is up, the old one and all that moves on
it are scaled together to **cover** the window (`fit`: one scale, its
foot on the window's foot, the sky or the sides cropped), so nothing is
stretched or out of place. A window being dragged sends a resize a
frame: the new painting starts 250 ms after the last one, so a drag is
one bake (smoke-checked).

#### 10.41.3 The picture (`village-logic.js`, `village-art.js`, `village-buildings.js`)

- **The camera** (`VillageLogic.camera`): the eye 26 m up on the hill
  above the pond, looking level; the horizon at 34% (a setting); depth
  `z` 1 at the bottom of the usable picture (above the host's inset),
  about 48 m to the unit on a 16:9 screen. A screen narrower than 16:9
  stands higher, so the same town fits. It is the first village's
  viewpoint with one difference: true perspective, so the pond at our feet is large and
  the back rows small, and a roof shows more of itself the nearer it is.
- **The town, in rows** (depths in brackets): the firs we look down
  between, lit, in the bottom corners (1.1); the pond and its rink (1.2
  to 1.75) with the bonfire, a bench and the cocoa hut on its banks; the
  green, with the grand tree and the toy train's track round it, the
  bandstand, the snowman and the town's sign (2.0 to 2.3); the street
  (2.5), from the west edge past the farm's gate and through the covered
  bridge over the brook that leaves the pond; **Main Street** (2.75): the
  barn, a shop, the general store, the inn, the green open to the
  meetinghouse, two more shops, the bridge, and a fourth shop beyond it;
  the mill on the brook above the bridge (3.0); the meetinghouse (3.5),
  its steeple against the woods; the schoolhouse up the alley between the
  store and the inn (3.75); **three rows of houses** up the hill (3.7 to
  3.95, 5.0 to 5.3, 5.9 to 6.0), the last under the eaves of the woods;
  the tree farm in rows up the left, behind its fence, and the sledding
  hill in front of it; then the woods in ranks with two glades in them,
  the mountain, and the log lodge in its clearing on the mountain's
  shoulder with a trail winding down to the top of the town.
- **Three arrangements** (`VillageLogic.layout`, unit-tested on eight
  screens):
  - *wide*: all of the above: 36 places for a house, four shops, the
    store, the inn, the school, the mill, the meetinghouse, the barn;
  - *panorama* (wider than 2.15:1): the same, and the street carries on
    out both sides (two more places for a shop, more houses in every row,
    more lamps), as far as there is room to see them;
  - *upright* (narrower than 0.9:1): the pond across the bottom, the
    grand tree over it between the store and a shop, the meetinghouse up
    the middle, two more shops and the school behind, ten houses up the
    right of the valley, the farm and its barn climbing the left, the
    cabin large on the mountain with its trail. No bridge, mill, inn,
    bandstand, sign or sledding hill: there is no room.
- **What is built is the owner's to say** (all settings, all baked, so
  each repaints):
  - *Houses*: at most so many, 0 to 48 (40 by default: every place on a
    16:9 screen). The ones furthest up the hill go first. Shops and the
    inn are not counted.
  - *Kinds of House* (chips): colonial, cape, saltbox, farmhouse (a
    porch across its front), cottage (three bays and one dormer). A place
    keeps the kind it was planned with if that kind is allowed, and takes
    another allowed one if not. None chosen is all five.
  - *Houses' Paint*: a mixture (eight schemes), white clapboard, bright,
    or brick. Nothing in the town is pink (the owner: "Pink is an off
    color in general"): bright's rose is a pumpkin now, the sweet shop is
    peppermint (mint walls, a red and white awning), and no parcel under
    the grand tree is magenta.
  - *Shops* (chips): bakery, toys, books, sweets, post office, tea room.
    They open in the street's order, on the places kept for them (four on
    a 16:9 screen, six on a panorama, three on a phone); a place with no
    shop gets a house, and the one by the green its picket fence.
  - *General Store*, *Inn*, *Meetinghouse*, *Schoolhouse*, *Mill*,
    *Covered Bridge*, *Bandstand*, *Tree Farm*, *Mountain Lodge*,
    *Mountain Trail*: a switch each. Where the store, the inn or the
    school is switched off, a house stands.
  - *Town Name* and *Town Sign*: the sign says what the owner types, in
    capitals, on one line or two as evenly as the words allow, the
    lettering sized to the longest; no name, no sign. (The sign is about
    half the size it was: the owner, "can be smaller".)
- **Every tree is an evergreen.** There were frosted maples among the
  houses, bare twigs under a lilac frost, and in any light warmer than
  noon they read pink (the owner: "there are some pink trees, they really
  should be evergreens instead"). Each is a fir now, where it stood
  (unit-tested).
- **No tree grows through a wall** (`finish`): the firs are
  planted from lists, and any that would stand in a building is left out,
  so a place can change what it holds without the lists knowing.
- **The sledding hill** (`VillageLogic.knollAt`, `sledHill`). The first
  was a ramp seen from the side, 5 m high over 40: from 26 m up it was a
  flat band with grooves across it (the owner: "a hill not a set of
  grooves"). It is a round knoll now, 8.5 m high, 54 m across and 28 m
  deep, in front of the tree farm:
  - drawn as 32 × 16 facets, far to near, so that its brow covers what is
    behind it (the farm's fence, the street) and the back of it is
    covered by its front;
  - each facet is one of the three kinds of sloping surface by which way
    it faces, so the day's sun lights its left and leaves its right in
    shade; its local colour is a little lighter or bluer by the same
    slope; and its strokes run down its own fall line, which is most of
    what makes it read as round;
  - the runs the sleds have worn go down the slope and 13 m out over the
    flat, on the headings the sleds take; firs stand on its far shoulder,
    drawn with the row of facets they stand on so the brow hides their
    feet;
  - it casts no shadow by the standing things' rule (a mirrored copy of
    the silhouette would shade its own face): two soft shadows are laid
    by hand (`Plates.shade`), in front of it for the afterglow and to its
    right for the day;
  - it is one standing thing between two bands, so whoever is on the
    street behind it is hidden by it and nobody on it is.
- **Openings in the woods** (`forest`). The woods are eleven ranks of
  firs, each rank a dark band with trees along its top, painted far to
  near. An opening (the cabin's clearing, each step of the trail, a
  glade) is painted after the band of the first rank whose line is below
  it and before that rank's trees; of the trees in front, one that would
  hide more than the opening's lower edge is not planted. So the ranks in
  front still overlap its edge, and it reads as a gap in the trees, not a
  patch laid over them.
  - **The cabin** (the owner: "more integrated into the hillside") is
    drawn with its clearing at that moment, not on top of the finished
    woods: firs behind it and at its shoulders, the ranks below it
    overlapping the clearing's foot, snow drifted up the wall, a lamp by
    the door, and the same air in front of it as the woods round it. It
    has **two floors** (the owner's fourth round: "a double story, with a
    deck and a hot-tub"). It was a box as tall as it was wide, which for
    a house that size read wrong (the owner, 2026-11-29: "a bit big or at
    least seems off in dimensions… more like an actual mansion (wider I
    think)"). It is a **lodge** now, about two and a half times as wide
    as it is tall and a third lower than it was: a middle block under a
    steep gable with a **great window** of three tall lights and a
    triangle of glass up into the gable, a porch over the door with a
    lantern each side; a **wing** each side, two floors of six windows,
    a snowy roof hipped at its outer end, a dormer and a stone chimney
    (both smoke); 21 lit windows in all. Its clearing and its opening in
    the woods are wider to match, and on a phone it stands a little
    further left (`fx` 0.70) so that the whole of it is on the screen
    (unit-tested on every screen). It was still drawn too big for where
    it stands (the owner, 2026-11-30: "still looks too large and out of
    place"): far up the mountain behind the whole town, it was wider than
    the nearest houses. Its scale is now 2.1 design px a unit, half what
    it was, so it reaches 31 design px left of its door and 44 right and
    reads as a big house a long way off, a little bigger than one of the
    far row's houses; its clearing and opening shrank with it. A **deck** out over the slope on posts beyond the right wing, split logs
    stacked under it, a rail with a gap in front of the **hot tub**: a
    cedar tub, its water lit turquoise after dark (its own group of
    lights, with a lantern on the corner post), steam coming off it.
  - **The trail** runs from the cabin's door to a place on the ground at
    the top of the town (`L.trail`, a node at the woods' edge), swinging
    from side to side as it climbs; a lantern on a post every seventh
    step (one group of lights, on after dusk); from its foot a lane goes
    down between the houses and through the gap in Main Street.
  - **Two glades**, one for the deer and one for the bears, each uneven
    at its edges, with a young fir or two and a fallen trunk in it.
- **Far things have no foot on the ground we can see**, so each is given
  the row of a depth that puts the right air in front of it (`farFoot`):
  the mountain about two thirds dissolved, the woods a half, the cabin
  less. The mountain's faces are two kinds of surface, so the day's sun
  lights the ones that look left and the afterglow leaves it a
  silhouette.
- **Buildings** are boxes in the world in true perspective: a front
  square on and the side that faces the middle of the picture running
  back, clapboards as rows that vary, windows with glazing bars, shutters,
  wreaths, candles, curtains, a tree in one, a cat in another, snow on
  every sill, a lip of snow and icicles on every eave, drifts against the
  walls, a chimney that smokes. The store has a porch with barrels and a
  sled, and two windows full of things; a shop two windows of its own
  goods and a glazed door under a striped awning, its name on a board;
  the schoolhouse tall windows and a bell under a little roof on its
  ridge; the mill stone below and boards above, a loft door and a hoist,
  and a wheel pit of black water at its corner (the wheel is the cast's);
  the barn a gambrel roof and its doors open on the light inside; the
  cocoa hut a hatch, a counter and a striped awning; the bandstand eight
  posts, garlands and a lantern. A house up the hill (deeper than 4.6)
  lights the snow with one light a floor, not one a window: twice the
  houses for the same number of lights to bake.
- **Things seen from a hill are small**, so what must read is drawn
  larger than life: lamps (1.5 ×), the snowman (1.5 ×), the bonfire
  (2.4 ×), cats (1.9 ×, and *Cat Size*), squirrels (2.1 ×), the toy train
  (an engine 2.9 m long: one to ride on). The animals in the glades are
  at a storybook's scale, not the woods' (a bear is a third as tall as a
  fir): at the woods' own scale they would be three pixels. They were
  half as large again at first, and the owner found the bears
  "gargantuan"; the deer went down with them, to stay the bears' size.
- **Lanes** (`L.nodes`, `L.edges`): where people walk, as a small graph
  with doors (each a building's: a house left out by *Houses* has none),
  exits off the edges, a way out of the picture that is not off its edge
  (the top of the trail), and places to linger (the fire, the tree, the
  bandstand, the cocoa hut, the farm). Trodden snow is painted along
  them, and the street is packed by runners.
- **Every part has its switch**, and with everything off it is still a
  painted valley (smoke-checked).

#### 10.41.4 What moves, and the whimsy (`village-cast.js`)

- **Skaters** (`VillageLogic.skate` on a rink in metres: each steers in
  the rink's own flattened space, curving round the middle at the
  distance out it wants and turning in, hard, before the edge;
  unit-tested: nobody leaves the ice, whichever way they lap, and
  everybody gets round), with the ice showing them; a tap makes one jump, or sit down suddenly.
- **Villagers** on the lanes, door to door or through, some with a dog on
  a lead, lingering at the fire, the tree, the bandstand and the cocoa
  hut. Whoever lingers at the **tree farm** leaves dragging a tree home.
- **Night Life** (a setting; the owner, looking at an empty rink at three
  in the morning: "not sure where the ice skaters are?"). *The town
  sleeps*: nobody skates from 23:20 to 08:30 and almost nobody walks, as
  it was. *A few night owls* (the default): a third of the skaters,
  villagers and sledders stay out all night, and the fire burns for them.
  *Always busy*: the hour makes no difference. The windows keep their own
  hours whichever it is.
- **Sledders** on the hill (`VillageLogic.sled`, unit-tested): each waits
  a moment on the brow, rides down on a heading of their own (the slope
  pulls, the snow holds a little, the air more the faster), is quickest
  at the foot at about 6 m/s, and **glides 12 to 14 m over the flat**
  before stopping (the owner: "more momentum at the end"; it was a metre
  and a half), sits a moment, then trudges back up pulling the sled. The
  sled and its rider lean with the slope on the screen, and throw a
  little snow at speed. Every heading stops short of the fire, the pond
  and the lanes (unit-tested).
- **The lamplighter.** At dusk he walks the town with a pole and each
  lamp comes on as he reaches it, its pool with it (`L` sends him round).
  The windows come on a floor at a time by each household's hours
  (`VillageLogic.windowHabits` and `windowLit`, unit-tested: each
  household has its own dusk, how dark before the light goes on; a
  bedtime from 21:36 to 01:12, one in eight a night owl; and a rising
  from 05:24 to 07:12, lit again before dawn; on Christmas Eve everybody
  stays up two and a half hours later); the store, the shops, the school, the
  barn and the cocoa hut shut at nine; the meetinghouse is lit of an
  evening and late on Christmas Eve.
- **Carollers** with a lantern that lights the snow as they go; the house
  they sing to lights every floor (`H`).
- **A horse and sleigh** along the street and through the covered bridge,
  lamp lit (`B`). The rabbits sit up.
- **The toy train** (the owner: "more like a train than an orbiting set
  of boxes"). It was four rectangles on a circle. It is an engine (a
  boiler with a brass band and dome, a stack, a red cab with a light in
  it, a pilot, red wheels, a headlamp that lights the snow ahead), a
  tender of coal, a boxcar, a truck of parcels and a caboose with lit
  windows, a lookout and a red tail lamp: each a set of boxes standing on
  the track at its own heading, so we see a top, a side and an end and
  they swing round as it turns. It runs on a track painted round the
  tree (sleepers and two rails), puffs steam, and goes behind the tree.
  *Train Speed* is a setting; at 0 it stands and makes no steam.
- **The mill wheel** turns: rim, eight spokes, sixteen paddles, and water
  coming off the side going down.
- **The bonfire**: flames that lean with the wind, sparks, its light
  going up and down on the snow. It is on the shore by the pond's corner,
  four metres or more from the bank (unit-tested): it was first put
  where the bank looked to be, which was two metres out on the ice (the
  owner: "it looks weird being on the lake").
- **Cats** (the owner: "more cats. configurable, but start with 3 extra
  in addition to the store cat"). *More Cats*, 0 to 12, 3 by default,
  each in its own coat (ginger, a tuxedo with a white bib, cream, tortie,
  white). A cat has a place (a doorstep, the fire, the foot of the grand
  tree, the bandstand, the cocoa hut), sits beside it, curls up asleep,
  and now and then walks the lanes to another with its tail up. The
  store's cat stays on her porch. A tap gets a heart.
- **Squirrels**, 0 to 8, 3 by default, on the rail fence in the corner:
  sat up on a post with the tail along the back, a run along the rail to
  another post, and now and then down, across the snow in bounds, and up
  the nearest lit fir, and back. A tap sends one off.
- **Deer in a glade** in the woods, four, one small: grazing and looking
  up. A tap sends them into the trees; they come back when it is quiet.
  (Three still come to the green before anyone is up.)
- **Bears.** So many times an hour (12 by default; `G` calls them) a
  bear and one or two cubs come out of the trees on one side of the
  other glade, amble across, and go in on the other. She stops twice, to
  put her nose down or to rear up and look; the cubs lag and catch up in
  a scamper. A tap makes her stand.
- **Somebody on the trail.** After dark, now and then, a lantern climbs
  the trail to the cabin in about 80 seconds; when it gets in, the
  cabin's windows come on. Of a morning somebody comes down.
- **Other neighbours:** a cardinal on the rail fence, gone at night, off
  round the fir at a tap; two rabbits by the fence; a fox along the bank
  after midnight; mice with a lit window, a red door and a wisp of smoke
  at the foot of the fir in the corner.
- **The snowman** turns to watch whoever is nearest. A tap catches him
  and he looks straight ahead for a few seconds.
- **The sky:** the real sun and moon, the meetinghouse clock at the real
  time, stars, drifting cloud, northern lights (`A`), a certain sleigh
  across the moon after dark (`S`; far more often on Christmas Eve), a
  shooting star where the night sky is tapped.
- **Nothing is said.** The wallpaper raises no toast of its own
  (smoke-checked); a key press is still answered, by the player.
- **Decorations:** strings along the eaves, the bridge, the barn, the
  bandstand and the farm's fence, bulbs and a star on the grand tree and
  on the firs in the corners, in the chosen colours, a few twinkling;
  with *A little more each day*, houses decorate through December
  (`VillageLogic.season`, unit-tested: a quarter of the town on the 1st of
  December, a little more each day, all of it by Christmas Eve; also the
  days to Christmas, Christmas Eve and Day, and New Year).
- **Whoever is up in the woods has no place on the ground** (`far`): the
  deer, the bears and the walker on the trail are put where the painting
  put their glade or their trail, in pixels, lit as something at the
  woods' depth, and drawn before everyone else.

#### 10.41.5 Cost

- **A frame**, `make bench` (a phone's size, 4× slower CPU, 6 s from a
  cold start, so the bake is in the numbers): **8.6% busy on Low, 17.3% on
  Medium, 33.3% on High** (4.2, 12.0 and 18.6 before the third round: a
  frame went from about 1.0 ms to 2.7 at that throttle). Measured, per
  frame at High: the cast 1.9 ms (putting the lit picture back over
  whoever is behind something 0.6, at about 0.2 a time whatever its
  size; people 0.35; the train 0.2), smoke 0.4, the bulbs 0.15, the snow
  0.1. The train and the animals keep their colours between one working
  out of the light on them and the next (130 colours a frame were being
  worked out; 25 are). High is past the bench's line for three ⚡ (30%),
  so the gallery shows three.
- **The bake:** 325,000 strokes at 1600 × 900 in about 2 s of work,
  3.8 s as shown; 73,000 on a phone held upright in about a second. The picture's own size is the screen's up to 2.5, 1.4 or 0.8
  megapixels by tier, and it is blitted to whatever the canvas is: a
  change of render scale repaints nothing. High lays all six passes,
  Medium five, Low four, without the ridge or the canvas weave.
- **Memory:** two full-size canvases, seven at half size, a patch and a
  glow per group (about 140 groups and 270 lights on a 16:9 screen, each
  group the size of its reach, which from the hill is small), six masks
  at half size.
- **Effects, shed in this order:** `reflections`, `moving-lights`,
  `aurora`, all `medium`.
- **Lost canvases** (§10.22): the painting is opaque everywhere, so one
  transparent pixel at its foot, looked for every 2 s, means it is gone:
  it is painted again.

#### 10.41.6 Tests

- **Unit** (`tools/tests/christmas-village.test.mjs`, 12): the camera's round
  trips, the ground meeting the inset, and that we stand on a hill; the
  light with no jumps from midnight to noon, warm against cool at dusk,
  within what a plate holds; the layout on eight screens (the whole town
  there and in view, the green open between the pond and the store, the
  farm up the left, lanes that join every place, every door a
  building's, the rink on the ice above the gesture bar, the glades in
  the woods, the trail from the top of the town, no tree in a building
  and no two buildings in each other); every switch, the shops in order
  and a house where there is none, the kinds of house, the sign's name,
  and lamps, doors, the bridge, the rink and the hill on the right side
  of their bands; only evergreens, and the whole lodge on the screen; the hill's shape, and a sled on every heading: quickest
  near the foot, a glide of 9 to 20 m, stopped short of the fire and the
  pond; the plates' encodings; a stroke's run; the other looks' palettes
  and studs; the calendar, the windows' hours and the skaters' steering
  (from the first village's tests, with the code).
- **Stage** (`tools/smoke/checks/christmas-village.mjs`, 6): a picture by frame 12 that finishes
  painting, every part of the town in it, and **a lamp lit alone raises
  its patch of snow by more than 15%, warmer, with nothing painted
  again**; one bake for noon, dusk and night, the windows' hours,
  Christmas Eve, and who is out at three in the morning under each
  *Night Life*; the lamplighter in turn, carollers, the horse through
  the bridge, a sledder up, down and gliding on the hill's own surface,
  the hill hiding the street, the snowman, the sleigh waiting for dark;
  a train of five in order on its track, a cat walking from one place to
  another, squirrels within the fence and the firs, the deer fleeing and
  coming back, a bear and her cubs across the glade with two stops,
  somebody up the trail and the cabin lit, the mill wheel, and no toast;
  a phone's arrangement above the bar, the bare valley, a lost painting;
  a window dragged through three sizes: the old painting covering it at
  one scale with its foot on the window's, a tap on the grand tree
  landing on it meanwhile, then one new painting at the new size.

#### 10.41.7 What it is, what it is not, and what was not built

It is a painted picture with real light in it, that moves: closer to a
good gouache illustration lit like the references than to an oil
painting. It will not pass for one of them at arm's length: the strokes
are one kind of mark, the drawing is geometry, and figures have no faces.
From the hill a house is about 70 pixels tall on a 1600-pixel screen, so
it is dabs: a window is a touch of light, not a drawing of a window.

Hard-won, 2026-11-20:

- **A shape's corners must be fixed before it is filled.** `Plates.fill`
  runs the path once per plate, so a random number inside the path gives
  each plate a different shape. On the ground against the ground that is
  harmless; a rock on the mountain against the sky was sky in one plate
  and stone in another, and came out as a dark dot on the ridge.
- **The slope of the ground is read a few pixels each way**, and at the
  bottom edge of a dense picture (more than about 1.7 picture pixels to
  the design pixel: a phone at High) that was past the end of the array:
  black gaps between the strokes along the bottom. The read is kept off
  the edges.
- **A depth written as a number is a number of screens, not of metres.**
  The cast's small offsets in `z` were tuned at 17 m to the unit and
  were three times too large at 48: they are `cam.dz(metres)` now.
- **A hill seen from above is a silhouette or it is nothing.** A slope
  of one in eight, looked down on from 26 m, has no outline: only what
  stands up against what is behind it reads as a hill. Then its strokes
  must follow its fall line; a hill brushed level is a wall.
- **The woods had holes in them.** Two ranks whose lines wander apart
  leave bare ground between their dark bands: by day a pale streak, at
  dusk a row of glowing dots, because far ground is all air and the air
  is lit. The whole wood has a dark floor under it now.
- **What is drawn into the painting ignores what is in front of it.**
  Footprints on the street behind the hill were printed on the hill's
  face, and a sleigh's lamp lit it. Both ask first whether the hill
  stands between (`hidden`: the line from the eye, tried against it).
- **A trail through trees is not a line over them.** Painted on top of
  the finished woods it was a ribbon lying on the canopy. Painted in its
  turn among the ranks, with the trees in front left to overlap it, it
  is a gap.
- **The street is nearer than the houses on it, so we see less of it.**
  A house at the edge of a wide screen was in view and the lamp in front
  of it was not: lit, and walked to by the lamplighter, for nobody. CI's
  window is a little wider than a laptop's, and its lamp check found it
  (it read the snow by the first lamp, which was off the picture). A
  lamp is placed only where it will be seen, tested at every width from
  900 to 2,600.
- **Putting the picture back over someone costs by the time, not by the
  size**: about 0.2 ms each at the bench's throttle, for forty pixels or
  four thousand. A larger scratch canvas did not change it. So the train
  behind the tree is put back once, as one piece, not car by car.

Proposed and not built: the first village's families sawing a tree down (here they
carry one home); an owl; a sledding hill, a mill, an inn or a town sign
on a phone held upright (no room); the bake in a
worker (a worker cannot be started from `file://`, which is how several
hosts load the page, and the slices proved enough); a grey noon in heavy
snow. The other road, painted plates from an illustrator or an image
model relit in code, was not taken: the public-repo rule (`AGENTS.md`:
art drawn in code, a clear licence for anything else; §7.3), megabytes of
images where this is 260 KB of script, and a plate cannot be re-laid for
a phone, lose its church at a switch, or decorate a little more each day.

One village (2026-12-03, §10.40): this one took the first village's id,
name and place in December's rotation (§4.2), and the first village's
calendar and windows' hours came with it into `village-logic.js`.

#### 10.41.8 Four looks (`village-looks.js`, owner request, 2026-12-01)

The owner, after §10.45: "apply the additional styles (lego, 2 types of
storybook) to the painted village as options. do not break the current
painting style, but I want the additional 3 types added to it." So
*Drawn As* (with `V` for the next) offers Humbug Lane's four: **a
painting** (the default, and every stroke of it as it was), **toy
bricks**, **a storybook** and **a picture-book**. Humbug Lane's pens are
not reused: they draw a flat street shape by shape, and this is a picture
in perspective lit by arithmetic as the hour turns. What carries over is
the plates (§10.41.2): every look starts from the same underpainting, and
only the step that lays the strokes is another.

- **The same plates, finished another way.** The bake runs as far as its
  first lit picture (local colour, how each place stands, the light by
  kind of surface, the air, the masks, the ice), then a look makes `paint`
  and **its own share of every light plate** (`S`, `A`, `B`, `hz`, `skym`)
  in place of the brush's six passes. So the real sun and moon, the lamps,
  the windows, the ice and the masks the cast hides behind all work as
  they do for the painting, in every look: a lamp lit alone still raises
  its pool of snow, nothing painted again (smoke-checked in each).
- **The pools of light** have no strokes to be laid in: they are laid in
  squares of 3.5 design px where any patch reaches, then softened, so a
  pool is a pool and not a mosaic. The ice's mask is read off the plates.
- **Toy bricks.** A giant set, a stud 0.7 m: about 13 px at the pond, 6 in
  Main Street, never under 5 (`VillageLogic.studAt`, eight sizes a quarter
  apart). The ground is a **baseplate in perspective**: rows of studs, each
  row as deep as the ground there is foreshortened (`flatAt`), so a stud by
  the pond is a squat cylinder and one by the meetinghouse a sliver; the
  ice is smooth tiles with a seam and a gloss. What stands is built in
  half-courses at the size of its depth, far (small) to near (large), so a
  nearer brick laps a farther one's edge and silhouettes come out stepped:
  walls in staggered courses with a light top edge and a dark seam, roof
  slopes stepped, whatever lies flat studded, firs in round plates.
  Colours are a box of 22 (`BRICKS`; snow takes only the whites). Glass
  and lamps are smooth printed pieces: the underpainting's, put back
  through the emit plate. A brick is lit as one piece (one value in each
  light plate), and the figures have yellow faces.
- **Storybook.** Flat gouache: the underpainting's own colour, washed by
  two slow wanders of value and a tile of short brush streaks, pigment
  pooled in a soft darker rim inside every edge, the paper's tooth, and a
  **thin warm-brown line** that wanders a pixel or so off the shape (two
  wave fields move where each pixel of it lands) and lifts now and then.
  The light on whatever lies (the ground, the hill, snow on roofs) is
  blended only with its neighbours that also lie (`roundLight`): flat
  colour shows every facet the hill was drawn in, and the brush is not
  there to hide them, while a wall keeps its edge.
- **Picture-book.** A bold dark line, 1.3 to 3 design px by depth; 22 inks
  (`INKS`: snow, ice and frost only to the first six, paper to navy, so
  snow is never grey); the colour printed a pixel off the line; the air in
  four steps; the sky's, the key lights' and the sun's light softened then
  cut into bands, and each pool of lamplight into rings; the sky through a
  dot screen, its dots growing toward the horizon.
- **The line** (storybook, picture-book) is where one thing meets another,
  on the nearer one's side: full where something stands against what is
  behind it (a step in the row of the feet, or the sky), weaker where a
  material or a face changes, faint for a change of colour; fading with
  the air, so the far woods are not a scribble. Two faces that both lie
  (the hill's facets, a roof's two slopes) and a change of colour within
  one lying surface (the sled runs) are not lines: drawn, they were the
  "grooves" of §10.41's third round again. Only the near windows are
  drawn round: from the hill a window is a touch of light.
- **The cast takes the look** (`VillageCast.PENS`, `inked`): while
  someone is drawn, every shape filled is drawn round and every line laid
  over a wider one, in the look's ink. The painting has no pen.
- **Cost.** A look's bake is about 1.5 s at 1280 × 714 (the painting's is
  about 4), shown the same way: the first lit picture at once, then the
  look over it (the bricks go on a row at a time). A frame is the
  painting's, with the line round the cast a second stroke of each shape:
  bricks 11.1, 14.9, 29.9% busy on Low, Medium, High at 4× throttle;
  picture-book, the dearest, 11.5, 18.1, 38.2%. Within budget; the gallery
  keeps the painting's three ⚡ (`costs.js` is the default's).
- **Tests.** Unit: the setting's options are the four looks, the painting
  the default and *Brushwork* its alone; neither palette has a pink, and
  snow only ever takes a white or a blue; a stud never under 5 px, larger
  nearer, in eight sizes, and the ground flatter further. Stage: each look
  from the painting's plates (the same groups and masks), each its own
  picture and none the painting, a lamp's pool in each, the cast's pen and
  the bricks' faces, and `V` back round to the painting, saved.

Hard-won, 2026-12-01:

- **The bake's light plates keep a scale on their contexts.** Drawing a
  copy back through one put the town's windows, unhazed, into the top left
  quarter of the picture: black blocks in the woods. Reset the transform.
- **A brick's colour and light must be read at the pixel that qualified
  it.** It was read at the same point unrounded, and `place` floors: on a
  ridge, a pixel up is sky, and the brick was a white one lit by nothing.
- **A plate's pixel half covered by a brick is half sky**, and sky with no
  other light is dark: a dotted line along every ridge. The light plates'
  share of a brick is snapped to their own pixels; the sky's mask is
  sampled where the light plates were.
- **Glass is the emit plate, not the kind of surface.** An antialiased
  ridge pixel can blend to "lit from within" with a material that is not
  the sky.
