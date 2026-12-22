### 10.45 Humbug Lane (`humbug-lane`, owner request, 2026-11-30; **built 2026-11-30**)

A side-on stroll down a Victorian street at Christmas that never ends. The
owner: "the 'neverending' dicken's (london old school, but timeless)
street. Kind of like the endless scrolling of the roku app on its
screensaver… a constant passing by of the houses, shops, factories, etc of
a victorian era (but timeless) Christmas time street. Lots of christmas
decorations. fun. expansive, cute", in "3 different selectable styles":
the painting style of Christmas Village, the library and Torchlight ("very
soft, very lit. Blurred, but very trackable"); "Lego style" ("a giant lego
set panning by"); and, "a stretch", a well-cartooned studio style.

The owner's decisions:

- **One street, four skins.** A single generator says what stands where;
  a style only draws it: *painted*, *toy bricks*, *storybook* (hand-painted
  backgrounds) and *picture-book* (bold lines).
- **A flat side-on tracking shot, in layers**: "a front set and back set of
  buildings on another street, with decorated hills behind that, and
  perhaps even mountains in the distance (yes I know, not in london, but
  this is a fantasy anyways)".
- **Always snowy, dusk to night.** No clock, no calendar.
- **People, traffic, ambient life and taps**, all of them: "don't forget
  carolers, and lots of christmas decorations. trees lit up, and presents
  below. Taverns/pubs with merry people. lots of cheer". And "cats (lots)
  and dogs, perhaps even realistic'ish squirrels (and some racoon/trash
  pandas/rats every once in a while) that we can interact with".
- **Procedural, with rare set pieces.**
- **Close, mid and wide** as a setting, "with emphasis on mid shot".
- **Scenery moves left**; Android's home screens shift the layers; a drag
  pushes the street.
- The name: **Humbug Lane**, a wink at the source with no
  title and no character's name in it.

**A public repository** (`AGENTS.md`): the brick look uses no brand's name,
mark or figure (it is "Toy bricks" in the panel: bricks with studs on, and
a round-headed toy figure), and the cartoon looks copy no film's or
artist's characters or places. Every shop, tavern and works is invented
(`HumbugLogic.SHOPS`, `PUBS`, `WORKS`); nobody out of the book appears.
Everything is drawn in code.

#### 10.45.1 One street (`humbug-logic.js`)

Metres throughout. A lot's x runs right from its left edge and its y up
from the pavement.

- **`Street`** makes lots in order as they are needed and never changes
  one: terraces of two to five buildings, then a gap (an alley, a garden
  wall with firs behind it) or, every so often (*Places*), a set piece.
  The same seed is the same street; `trim` forgets what is well behind.
- **Buildings**: houses, shops, taverns, works. Two to four floors, in
  brick, stucco, stone, timber framing or painted boards, under one of
  six roofs (eaves with dormers, a gable, a jettied gable, a mansard, a
  parapet, a works' saw-tooth). Each has every window placed (and whether
  it is lit, curtained, has a candle, a wreath, a box of holly, a lit
  tree or a cat in it), its door, chimneys, what it is trimmed with
  (`trimmings`: garlands, strings of bulbs in one of four schemes, bows,
  a banner, a star, firs in tubs, parcels on the step, all by *Trimmings*),
  where a cat could sit (`perches`: sills, steps, eaves, barrels) and
  what light it throws on the snow (`lights`).
  - **Shops**, 31 sorts, each with its own goods in the window and two or
    three names, never the same twice running: baker, toys, books, sweets,
    poulterer (the prize bird hangs in it), chandler, clocks, hatter,
    grocer, apothecary (coloured bottles that glow), music, post office, tea
    rooms, pies, and those of §10.45.8.
  - **Taverns**: bow windows of small panes, a painted sign on a bracket,
    barrels at the door, nine names.
  - **Works**: tall, arched windows, a chimney stack, and what is made
    there in letters a storey high. One of the nine is a **counting
    house**, which keeps one candle in one window and no other light.
- **Set pieces**, never the same twice running: the **square** (a great
  fir of 11 or 12 m with a star, garlands and a heap of presents, four
  stalls, railings, carollers); the **church** (a tower with a clock
  that keeps the real time, a belfry, a spire, three stained windows);
  the **park** (a frozen pond with skaters, firs, a bench, a snowman);
  the **tree seller's lot**; and the places of §10.45.8.
- **The back street** is the same generator with `far`: houses and a
  shop now and then, no squares or alleys, and over the roofs a church's
  spire, a gasholder, a fair's wheel or a viaduct.
- **Hills** by stretches of 40 hill-metres (`hillTile`): cottages with
  their eaves strung, firs, a great lit tree, a chapel, a windmill with
  bulbs on its sails, a bonfire, a lane of lanterns. **Mountains**: two
  ranges from `mountY`. Both skylines are noise along a line, the same
  wherever they are asked from, so a stretch meets the next.
- **The frame** (`frame`): the picture shows 15, 24 or 40 m of height
  (close, mid, wide; a quarter more on an upright screen, where one
  house would otherwise fill it). Mid makes a 12 m house half the height.
  The street stands above `host.insets.bottom`. Six layers, each with a
  pace and a scale: mountains 0.045, hills 0.11, the back street 0.42
  (0.6 the size, its foot 4.4 m up), the front street 1, the ground 1,
  the front of the picture 1.3.

#### 10.45.2 Four pens (`humbug-pens.js`, `humbug-bricks.js`)

The art and the cast never touch a canvas. They ask a **pen** for shapes
in metres: `poly`, `rect`, `ell`, `line`, `text`, and for light: `glow`
(a halo in the air) and `pool` (lamplight on whatever is there). A style
is a pen class and a dozen numbers.

- **Light is the same for all four.** A colour is toned for the hour as
  it is filled (the hour's cool light, lifted toward plain daylight by a
  style's `bright`; the air's colour mixed in by the layer's distance);
  what is itself a light (`emit`) is not. When a sprite is finished its
  pools are drawn into a scratch canvas, kept to the sprite's own shape
  and laid on with `color-dodge`, which multiplies up what is there, so
  red brick under a lamp is still red.
- **Painted.** The shapes are the underpainting, softened by laying the
  picture over itself from half size. Then `brush`: four passes (22 to
  2.8 px at 900 px of height; three on Medium, two on Low). The sprite's
  pixels are read **once**; each stroke takes the colour under its
  middle, runs along the edge it is on (from the brightness either side)
  or nearly level where there is none, until the colour changes by 46 in
  765, and leaves a ridge. A broad stroke is laid only where the picture
  is plain for its whole width; fine ones go where it is not. Last, the
  paint is cut to the shape it was laid on, its edge a little lost, and
  lettering and halos go on over the paint. It is a generator: the
  manager runs it a few milliseconds a frame, so a lot is brushed while
  it is still off the edge of the picture.
- **Storybook.** Flat gouache with a little fall of tone, a thin warm
  line that wobbles (every corner strays 7 cm, every edge bows), and
  paper grain kept to the shape.
- **Picture-book.** A bold dark line, colour printed a little off it, 24
  inks (`INKS`: every toned colour goes to the nearest; snow only to the
  blues, so it is never grey), and every building leaning a few degrees
  its own way.
- **Toy bricks.** A filled shape is cut into courses and each course
  snapped to the studs (a stud 0.4 m, a brick 1.2 studs tall, thin
  shapes in plates a third of that; far layers use bigger bricks, never
  under 6 px a stud). A roof's slope comes out in steps, and every top
  that nothing of the same shape sits on has its studs. Glass, lettering
  and lights are smooth printed pieces; greenery is a row of round
  plates; whoever moves is a moulded piece with a shine, and people are
  little figures with a peg on their heads (`figure`).

#### 10.45.3 The art (`humbug-art.js`)

Said once, for every pen: walls by material, six roofs, windows (sash,
arched, round, dormer, stained, a shop's, a tavern's), doors (panelled,
arched with a fanlight, glazed, a works' double doors), snow lying in
lumps on every level edge, icicles, wreaths, garlands, strings of bulbs,
firs, presents, lanterns, lamps, barrels, bins, a snowman, a market
stall, and 63 things for a shop's window.

- **A lit window is a piece of a second sprite.** A lot is drawn twice:
  *dark* (every window unlit) and *lit*, through a clip of the windows
  only. A frame lays a lit window's rectangle of the second over the
  first, at the window's own fade, with a halo. So the wreath across a
  lit window is still across it, a window goes on or off without
  anything being drawn again, and the brush did both. The pen is reseeded
  at each window (`seed`), so a lit window sits exactly on its dark one
  whatever was drawn before it. The back street and the hills are drawn
  once, *static*: lit as the lot says, halos baked in.
- **Bulbs and chimneys are remembered** as they are drawn (`rec`), for
  the twinkle and the smoke.
- **The ground** is 12 m stretches: packed road with two ruts, the kerb,
  swept flags, footprints, and a pool for every lamp and every shop
  window near (`Street.lightsBetween`, `lampsBetween`). The kerb's lamps
  are sprites of their own, so whoever walks the pavement passes behind
  them; about one in six carries the street's name.

#### 10.45.4 Everybody (`humbug-cast.js`)

Drawn straight onto the frame through the same pen, a dozen shapes each,
larger than life (people 1.3 ×, animals 1.45 ×): the street is tall and
they are the point of it. The storybook's and the picture-book's lines
boil a little (the pen is reseeded five times a second).

- **People**, so many to the view: top hats and bowlers, bonnets and
  wide skirts, children with sleds, a constable with a lantern, the
  lamplighter with his pole, now and then an old gentleman in a green
  robe with a sack. They carry parcels, a goose in a basket, a fir over
  the shoulder. Whoever would stand still against the passing street
  comes in from the side they would cross from.
- **Carollers** under a lamp or by the square's tree, one with a lantern
  on a pole, notes going up.
- **Traffic** in two lanes: hansom cabs, carts of coal, firs or presents,
  the brewer's dray, a horse bus with its top deck full, a sleigh with
  bells, a chestnut barrow with its brazier lit.
- **Cats** (6 to a view by default, up to 16) on sills, steps, barrels
  and eaves, seven coats: they sit, wash, loaf, and walk to another seat.
  **Dogs** on leads and loose. **Squirrels** along the walls and eaves.
  A **raccoon** in an alley's bin, lid on his head; a **rat** along the
  foot of the wall now and then. **Robins** on the lamps.
- **Inside**: whoever is in a tavern's bow windows raises a mug; the
  church's clock keeps `host.now()`; skaters go round the park's pond.
- **Taps**: a window lights or goes out, and at one that comes on
  somebody waves; a door opens on the light inside (half the time a cat
  comes out); a cat gets a heart; a dog jumps and wags; a squirrel is
  off along the wall; the raccoon ducks; a robin flies up and comes
  back; the carollers sing out; the tavern cheers and its door opens;
  the church's bell swings and rings; the great tree sparkles; a walker
  waves; the sky gives a flurry. `M` does most of it at once, `B` rings
  the bells, `W` is a flurry, `L` the next look.
- **A drag** pushes the street along or back, and it eases into its
  stroll again. Never on Android, where a sideways swipe is the home
  screen's; there `onScroll` pans the layers by their paces.

#### 10.45.5 Cost

- **Everything is a sprite** made as it comes up to the edge of the
  picture and dropped behind it: a lot (two, with its lit windows), a
  back lot, a 40 m stretch of hill, 60 of mountain, 12 of ground, a lamp,
  12 of the front. A frame is about 40 blits far to near, the lit
  windows' pieces and halos, the cast, some smoke, a few bulbs and the
  snow. Nothing reads a pixel in a frame.
- **The sprites' size** is the screen's up to 3.2, 1.8 or 1.0 megapixels
  by tier; a change of render scale within that draws nothing again. A
  wider window shows more of the same street with nothing drawn again; a
  taller one changes the scale, so everything is drawn again at once
  (the underpainting first, so there is never a gap).
- **The brush** runs 35% of a frame, 4 to 10 ms.
- **Bench** 2026-11-30 (a phone's size, 4× slower CPU, 6 s from a cold
  start, so the first brushwork is in it): **10.8% busy on Low, 18.4% on
  Medium, 38.2% on High**. Past the line for three ⚡.
- Snow × density; walkers × (0.45 + 0.55 density); smoke's rate × density.

#### 10.45.6 Tests

- **Unit** (`tools/tests/humbug-lane.test.mjs`, 12): the frame on eight
  screens and three framings; the street the same for the same seed, without
  a gap for 4 km, with every kind of building and place; every setting that
  says what is built; every window, door and seat on its own building, the
  counting house's one candle; **every kind of lot drawn in every mode by a
  pen that only measures, inside its own sprite**; the ground, a lamp, the
  front and every shop's goods; skylines without a step; lamps the same
  however they are asked for; the halls, places and bookshops of §10.45.8; no
  paint, bulb or parcel that is pink (the owner, §10.41), in the tables or
  the colours the scripts mix for themselves.
- **Stage** (`tools/smoke/checks/humbug-lane.mjs`, 8): a street and its
  company on the first frames, the brush finishing, a metre a second with
  each layer at its own pace, and a street still there a kilometre on with
  what is behind forgotten; the four looks from the same lots, each its own
  picture; every tap (with the real mouse); every hall, place and sort of
  shop brought into view, drawn, peopled and tapped; a drag and its easing,
  Android's swipe and inset; a phone, close, wide by night, Low against High
  and a bare street with nobody on it; settings live; a resize.

#### 10.45.7 What it is not, and what was not built

The painted look is this wallpaper's own, not §10.41's plates: those need
a fixed camera and a picture lit by arithmetic as the hour turns. Here
the hour is fixed and everything passes, so light is painted in as a
sprite is drawn and the brush goes over it. It is softer and plainer than
Christmas Village: one kind of mark, no shadow cast by one thing on
another.

Hard-won, 2026-11-30:

- **A sprite's box is a promise.** A garden wall's firs spread 2 m past
  the lot they stand on and were cut off by its sprite; an alley's dark
  ran up past its top. The unit test that draws every lot with a
  measuring pen found five of these in one run.
- **Stretches must overlap.** Tiles of hill and ground laid edge to edge
  showed a hairline between them (a tile's last column is partly
  covered). Each overlaps the next by 2 px.
- **Anything that crosses a tile's edge is cut there.** The ground's
  soft patches of shade were, in a straight line: they are kept inside
  their own stretch.
- **A belfry is not a window.** It is drawn as one, and a tap on it
  toggled its light instead of ringing the bell.
- **Whatever is laid over a lot is the lot's size.** The clock's hands,
  the bell and the tavern's company were scaled as the cast is (1.45 ×)
  and stood a storey above where they belonged.
- **A carried fir turns the other way under a flipped y.** It was drawn
  across the walker like a pair of wings.
- **Few inks need the right inks.** With no greys among them, the
  picture-book's stone took the nearest green; with greys, far snow by
  night took grey. Snow goes only to the blues.
- **A new framing or tier must redraw.** Clearing `view` to ask for a new
  layout looked to `resize` like the first frame, and the old sprites were
  laid out at the new scale until they had passed.
- **Drawing it again must not people it again.** New sprites are new items: a
  repaint hands each lot's windows and its "peopled" on to the item that
  replaces it, and carollers belong to the lot or the lamp they stand by.
  (Four presses of `L` had taken eight cats to 44.)
- **A stretch left of the start has a negative number**, and the twinkle
  picks a bulb by it.
- **Settings arrive together** (Reset sends them all): the first one that
  matches must not return before the rest.
- Lots are kept 14 m behind the edge, past a home-screen pan's reach; a cab
  comes in from wholly outside the picture whichever way it faces; the bell
  swings by the clock, not the frame.

Not built: a chimney sweep; the day, or the real clock, or decorations that
grow through December (the owner chose a fixed dusk); a place in December's
Seasonal rotation (§4.2: not asked for); sound.

**Not verified** on a real phone or GPU, or in a real browser at speed;
the thumbnail and the screenshots are headless Chrome's. Each look was
judged by eye from those, at 1600 × 900 and at a phone's size.

#### 10.45.8 Twenty more places, and bookshops (`humbug-places.js`, owner request, 2026-12-01)

The owner: "build all 20… Also bookstores, lots of different bookstores (and
maybe a library)." Every name is invented; nothing out of the book.

- **Shops** (`kind: 'shop'`, new `SHOPS` types, each with its own goods in
  the window and a sign of its sort on a bracket, `HumbugArt.EXTRA`): a
  **toy theatre** (puppets bob on a little stage; a tap drops the curtain
  and it rises on another scene), a **glassblower** (the furnace breathes;
  a tap blows another bauble, up to seven), a **cheesemonger** (a ginger cat
  loafs on the wheels; a tap and she sits up crossly), a **printer and
  binder** (the press works; a tap sends a broadsheet fluttering into the
  street), **umbrellas** (a tap and every one in the window snaps open), a
  **pawnbroker** (three brass balls; a lamp that gutters, and flares at a
  tap), a **fishmonger** (a tap and a herring leaps), **lamps and lanterns**
  (a tap and they go dark, then come back one at a time), **songbirds**
  (they hop; a tap lets one out for a lap of the street).
- **Bookshops, of every sort** (`BOOKS`): the old general one and eight
  more: **rare books** (folios, an hourglass, a green reading lamp),
  **children's books** (picture books, a rocking horse, a kite), **maps and
  charts** (a globe on the bracket), **second-hand** (a trestle of penny
  books on the pavement), **ghost stories** (a raven on the sign, a candle
  that flickers, a crystal ball), **poetry**, a **stationer** (inkpots,
  quills, sealing wax) and **the sleeping cat** (books and tea; a cat on
  the stack, its tail going). A tap on any bookshop's window lets a book
  out: it flaps round a loop like a bird and goes home. A **Bookshops**
  setting (0 to 2) says what share of the shops sell books: about a quarter
  at 1, half at 2, none at 0.
- **Halls and stations** in the terrace, a house's place but grander (a
  **Halls and Stations** setting, 0 to 2; never two of a kind running):
  - the **music hall**: its name in lights, a canopy of bulbs that chase
    (faster after a tap), playbills, a queue in top hats and bonnets; a tap
    on the doors or the name opens them on the light and the queue cheers;
  - the **railway station**: a booking hall under a fan of glass with
    travellers in it, a clock that keeps the real time (the church's
    hands), a glazed train shed behind whose steam is the chimney smoke's;
    a tap on the hall and it whistles;
  - the **fire station**: two red doors, a bell in a turret, a dalmatian at
    the door; a tap opens the doors on the pump and the horses, and rings
    the bell;
  - the **ice works**: frost on the brick, a block swaying on the hoist; a
    tap sends it down the chute to the cart;
  - the **children's home**: every window lit, paper chains, cut-out
    snowflakes and faces at the glass, children at the railings who cannot
    keep still; a tap and they jump and wave;
  - the **public library**: steps, six columns, a pediment with its motto,
    a copper dome with a lantern and a star; tall windows of shelves, a
    green lamp and a ladder in each, readers turning pages; **two stone
    lions in red scarves and wreaths**, who yawn when tapped. A tap on a
    window lets a book out.
  - a **kiosk** the width of a door between terraces: chestnuts, muffins,
    potatoes, the seller warm in the hatch, a brazier smoking.
- **Places**, as rare as the square (`PLACES.front`): the **frozen canal**
  (the street crosses it on a humped bridge and we look down the cut:
  warehouses going away, narrowboats frozen in with their stovepipes
  going, a lit bridge at the vanishing point, skaters), the **covered
  market** (iron and glass, stalls of geese, holly, oranges, toys, sweets,
  lanterns and puddings, shoppers), the **almshouses** (little homes round
  a courtyard, a pump, the tree they share, old folk at their doors with
  lanterns), the **observatory** (a round tower, a lit clock, a copper dome
  whose telescope a tap turns, and a shooting star) and the **abbey's
  ruined arch** (open to the sky, tracery with candles in it, ivy, a
  churchyard, carollers in its shelter; a tap and they sing out).
- **Behind the roofs** (`PLACES.far`): a **gasholder** hung with rings of
  bulbs, a winter fair's **wheel** of lit gondolas, and a **viaduct** with
  a train of lit carriages, its engine smoking.
- **How it is said** (`humbug-places.js`): each place's art is registered
  with `HumbugArt.LOTS` and drawn by any pen, once, into the lot's sprite;
  `LIVE` and `LIVE_SHOP` draw what moves over it each frame; `POP` gives it
  its company; `tap` answers first (before the windows, which keep their
  own taps: a window that can go on or off still does); `FX` are effects
  that fly their own way (a book, a bird, a broadsheet, a shooting star).
- **Cost**: within the noise of the street without them (bench 2026-12-01:
  8.0, 20.6, 34.7% busy on Low, Medium, High at 4× throttle); what moves in a
  place is a few shapes, and only for the lots in sight.
