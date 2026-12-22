### 10.44 The Reading Room (`reading-room`, owner request, 2026-11-24; **built 2026-11-24**)

The owner, picking three of ten ideas: "the reading room. make it grand,
massive university library style. be creative. be whimsical. make it
configurable. make it fun. bonus if there are cats involved. go above and
beyond." It was one of five meant to use Christmas Village's technique ("I
love that styling"), and it does: the same plates, the same bake, the same
light arithmetic, with two small hooks added to the bake for light of its
own. The hall is invented (nowhere real, no institution's name); every
shape is drawn in code.

**The hall** (`ReadingLogic.ROOM`, metres): 24 m between the bookcases'
faces, nine bays of 9 m, the north wall at 84 m. Three tiers of bookcases
(0 to 5.35 m, 6 to 10.9 m, 11.5 to 16.4 m), each with a gallery in front of
the next (`ROOM.gal`): the first at 6 m, standing out 1.5 m; the second at
11.5 m, the grand one, as deep, its fascia thicker with a second gilt band
and deeper brackets under it; the third at 17 m, standing out a metre, with
a low case on it. Every gallery has an iron rail with a gilt handrail and
carved walnut brackets under its front every metre and a half. Twin-light
windows in every bay above the top gallery (18.5 to 22.8 m), a cornice at
23.2 m, and a coffered half-elliptical vault 7.6 m high with a gilt rib over
every pier and a round skylight in the crown of every bay. At the far end,
the door, the great clock (the real time; it strikes the hour) between the
first two galleries, a whole wall of books above it, and the great window
(18.3 to 29.6 m) with its tracery and rose. Tables in two rows down the
hall, one to a bay but the last, three banker's lamps each (green glass by
default), three chairs a side; a runner down the middle aisle; the
fireplace in the left wall of the second bay with two wingbacks, a rug and
the founder over the mantel (a cat in a gown and mortarboard); marble busts
(one or two with a student's scarf or cat's ears) and globes on pedestals at
the piers; the card catalogue and the librarian's desk ("Silence, please")
at our end; five rolling ladders; a chandelier in every bay. In December, a
tree in the last bay, garlands of lights along the first gallery's rails,
wreaths on the clock and the door, stockings on the mantel.

**The spine** (owner, 2026-11-25: "the center needs something. Maybe just
a row of bookshelves down the center"). A low bookcase (1.3 m) either side
of the runner in bays 0 to 7 (`ReadingLogic.SPINE`, 1.65 to 2.15 m out), its
books toward the middle aisle, so from where we stand the two rows are two
lines of spines converging on the far door, the runner between them; a gap
at every pier to cross by; the first starts a little way into its bay, so
the runner keeps the foreground (a phone held upright would otherwise see
mostly the nearest case's top). On each, an oak top, a brass plate on the
end toward us, two banker's lamps (lit like the tables', a group each, and
by the librarian on her round), and between them a stack of books, an
hourglass, a fern, a little bust in spectacles or a brass telescope; the
lamp cat sleeps on one. In the middle aisle, at the piers: a lectern with
the great dictionary (tap it: the day's word, by `host.now()`), the big
globe, an armillary sphere (tap: where the real sun stands) and a glass
case of the library's treasures. Cases running across the hall were tried
first: from a 4 m eye low cases stack up the picture into one tower and the
runner's lead line is lost; along it, they read as a row. Tables moved out
0.3 m (5.5 m from the middle) and the desk 0.45 m toward the wall to make
the aisles: the middle one (between the spine), the inner (3.1 m, between
the spine and the tables) and the outer (7.9 m, between the tables and the
busts).

**Where we stand.** The eye 4 m up at the south end, looking level down the
middle, the horizon at 38.5% of the height (47% on a phone held upright;
lowered from 43% for the taller hall, so the vault still shows): one-point perspective, the vault converging overhead and the floor
below. The camera keeps Christmas Village's depth (`z`, 1 at the bottom of the
picture, `zm` metres to the unit) so Plates and the bake take it unchanged;
a point in metres is `cam.p(x, y, D)`. A narrower screen sees wider; a phone
held upright puts its horizon at half height.

**The sun is a vector, and the windows are polygons.** `sunDir(date)` is
HarvestSky's astronomy (latitude 40°, solar noon 12:15) as a direction in
the hall's axes (x east, y up, z north, so we look north). Glass: 36
clerestory lights, 9 skylights, the great north window and, behind us, a
paned south wall of 35 lights (to 25.4 m) that is never seen but whose light comes in
over our shoulder. For each pane the sun shines through, `beams(s)` sends
its corners down along the light to the floor (clipped to the hall, the
floor under the galleries in their shade) and across to the bookcases
opposite (or the north wall), so the mullions are bars of shadow in every
patch. In winter the clerestory's light lands high on the far bookcases and
the south wall's panes swing across the floor from the left (morning) to the
right (afternoon); in summer the skylights' and clerestory's land on the
floor too. Measured: on 10 December the floor patches' mean x is −7.1 m at
9:30, 0 at 12:15, +7.1 m at 15:00.

**The light.** Christmas Village's terms, read for a room: `S` is the
daylight from everywhere, `A` the great window's light from the far end
(DIR_A comes from there), `B` the clerestory's from up on the left; the
air's thickness is 26 depth units, not 12 (a room's haze, not a valley's:
the bake's new `air` option). `ReadingLogic.roomLight` gives the room's own
colours by the sun's altitude over Christmas Village's sky (which shows in
the glass), with moonlight. Lamps, chandeliers, the desk lamp, the fire and
the tree are groups with patches, so each goes on and off by itself. Two
hooks in `Painting.step`, both optional (Christmas Village passes neither, and
its output is unchanged: 326,843 strokes, as before):
- `fx.light(T, c, t, l)`, after the lamps' patches and before the sky: the
  Reading Room adds its sun plate (a half-size grey of every patch,
  soft-edged by scaling down and up, each patch cut by the band mask of
  whatever stands nearer than it lies) × the sun's colour.
- `fx.after(T, g, l)`, over the lit picture before the bulbs: the shafts in
  the air, each the hull of its pane (or of where its light crosses 2.2 m in
  front of the eye) and of where it lands, brightest at the glass, screened
  on.
The sun plate and the shafts are redrawn only when the sun has moved a fifth
of a degree; dust motes are points inside the shafts' outlines, glinting.
At night the moon does the same, cold and faint.

**The cast** (`reading-cast.js`), each lit as the painting is, golden in a
patch of sun, and put back behind whatever stands nearer:
- Cats, each with a name (Footnote, Marginalia, Quarto, Ibid, Vellum,
  Dewey, Colophon, Errata, Folio, Octavo, Codex, Index) and a habit
  (`ReadingLogic.ROLES`): asleep in the sun, getting up and moving to the
  nearest sunny place as the patches move (`sunSpots`: inside a patch, in an
  aisle, never under a table; two cats never share one), by the fire or a
  lamp after dark; on the first gallery's rail with a book she pushes off
  (it falls, lands in a puff of dust, lies there, and floats back up to her
  in sparkles; she does it again); riding a rolling ladder that rolls along
  its rail by itself; a kitten on a table after a pen, and after a moth at
  the lamp at night; asleep on a case of the spine between its lamps (by a
  lit lamp after dark); walking the second gallery's rail; by the fire; on
  the desk; wanderers. They go by the same routes as people (`route`, as
  `stepToward`), and a cat's home (`hz`) is no longer overwritten by the
  haze colour when she is relit (it was, so wanderers went home to z = NaN).
  Coats in three values, tabbies'
  stripes, eyes shut or open (catching the lamplight at night). Every cat is
  where it would be on the first frame.
- Readers at the tables: reading, turning pages, writing, dozing (z's, and
  waking with a start); coming in from the door behind us to their seats and
  leaving again; fewer of an evening, and a few night owls after ten; a few
  already on their way in on frame one. Up on the galleries, one reader to
  a gallery (up to four, by the Readers setting), walking along the shelves,
  stopping to browse (turned to the books, an arm up for one), and on; the
  gallery's front hides their feet and its rail is drawn again over them.
- The librarian: behind her desk by day (it hides her below its top); at
  dusk she goes down the middle aisle with a taper on its pole and each
  table's lamps, and the spine's, come on as she comes level with them (without
  her they come on by themselves, the far end first); at night, rounds with
  a lantern whose pool goes with her.
- An owl on a chandelier who turns her head, hoots the hour and goes round
  under the vault at night; paper planes from the top gallery; books that
  fly home to their shelves by themselves (or, from a tap on a shelf, down
  to a table); a mouse from the card catalogue, and the nearest cat after
  it; the fire; the clock's "bong"; weather in the glass (snow, petals,
  swifts or leaves by the season, or rain).

**Walking** (owner, 2026-11-25: "the people walk really weird, it's like
they are ice skating"; "people walk through each other"). The root causes:
a walker was a profile figure flipped left or right whose legs swung on a
clock (a fixed rate whatever the speed), symmetrically about a hip that
moved on steadily, so the feet slid on the floor; it went at a constant
speed from a standstill, turned 90° at once at each corner, and was drawn
side on even walking straight toward or away from us; and nothing kept two
people apart. Now (`ReadingLogic`, pure and tested):
- `route(from, to, radius)`: the shortest way through a visibility graph of
  points in the aisles at every pier and the middle of every bay and round
  the corners of the desk, the catalogue, the fireside chairs and the
  curiosities, everything that stands on the floor kept as boxes
  (`obstacles`, `blocked`, `segClear`). Built once (14 ms), a route only
  when someone sets off, or when they have been put off it so that the
  straight line on cuts a corner.
- `walk(a, others, dt)`: the walker faces a way (`h`) and turns toward the
  next point at 4.2 rad/s at most, slowing right down to turn round; speeds
  up at 1.3 m/s² and slows to a stop at the end (v ≤ √(2·1.1·d)); keeps
  right of anyone coming the other way or standing in the way (the same
  choice from both sides, so they pass); falls in behind anyone going the
  same way more slowly; slides round anyone shoulder to shoulder; and
  never takes a step that brings them closer than their two radii (0.26 m
  each) to anyone, readers seated, walkers, the librarian or a cat on the
  floor. Held up, after a moment they step aside, or back.
- `gait(a, moved)`: each step plants a foot half a step ahead of the body,
  where it stays while the body goes over it, then swings through, lifted,
  to land half a step ahead again; the step's length (0.74 m at a brisk
  1.3 m/s, shorter when slower) is advanced by the distance walked, so step
  × cadence is the speed (about 1.7 steps a second at a walk), and
  perspective comes free, everything being in metres. A last little step
  brings the feet together when they stop. `pose` gives the feet, the
  body's rise over each step (2.4 cm) and how much of a walk it is.
- Drawn (`ReadingCast.drawWalker`) from the joints in metres through the
  camera: hip, knee (bent forward by as much as the leg is short of its
  reach) and foot, a shoe along the way they face; arms swinging against
  the legs; shoulders broad seen from in front or behind, narrow from the
  side; the far arm and leg in shadow; the face, or the back of the head,
  or the hair behind, as they face. Hidden below the top of a spine case
  that stands between us and them, or the librarian's desk.
- Cats' legs go by the distance walked too (a four-beat walk, each paw
  planted while the body goes over it).

**Settings** (`settings.js`): time (live, a whole day quickly, morning,
afternoon, dusk, night), season (live or pinned: the sun's path and what is
outside), sunbeams, shafts, sun brightness, dust, moonbeams; the weather
outside and clouds; the lamps (lit at dusk, always, never) and their glass
(green, amber, ruby, blue, milk), chandeliers, the fireplace and the fire,
rows of tables, the desk, brushwork; cats (0 to 12) and their size, readers,
the librarian, the owl, paper planes an hour, books flying home and how
often, the clock striking; Christmas decorations (December to Twelfth
Night, always, never) and the tree; taps on a touch screen. **Keys:** A a
cat stirs, P a paper plane, O the owl, L the librarian, B a book flies home,
M the time, R paint it again (C is the player's).

**Cost.** About 750,000 strokes at 1600×900 on High (Christmas Village has
325,000: books to the vault ask for fine strokes, so the large surfaces were
coarsened until only the near books, the tables and the rails take the
finest passes; the spine's books turn to a mottle of their colours soon,
seen as edgewise as they are), 6 to 7 s of bake on the build machine, in
slices. Bench: 20.4% busy on Low, 43.1% on Medium, 54.8% on High (4×
throttle, a phone's size; before the third tier and the spine, 16.2%, 31.1%
and 41.4%: the cast costs a frame what it did, 0.55 ms on the build
machine, and the rise is the bake and the light steps with 32 more lamps).

**Tests.** Unit (`tools/tests/reading-room.test.mjs`, 11): the camera against
Christmas Village's depth; the sun south at noon, east then west, 26.6° and
73.4° at the solstices; the windows; the beams left in the morning, right in
the afternoon, every patch inside the hall, the south wall's panes separate,
shafts in front of the eye; the light indoors; the layout and the tree in
December; a cat crossing the hall never walks through a table; the sunbeam
cat in the sun through a winter day (more than 85% of the time), left of the
hall in the morning and right in the afternoon, by the fire at night; a
walker's planted foot never moves, the steps add up to the way walked
(within 3%), turns are gradual and the feet come together on stopping; a
crowd for five minutes (people in to seats, up and out, across the hall, up
to 18 at once among the seated) never closer than their two radii, never in
the furniture, more than 120 arriving, nobody held up for 90 s, and
people passing each other going opposite ways.
Smoke: frame one alive; the floor in a patch of sun more than twice as
bright as with sunbeams off, and nothing painted again; a cat in the sun; a
tapped table's lamps; at dusk the lamps lit in turn as the librarian goes
(2, 4, 6, 8, 10 tables), the rail cat's book falls, lands and rises, the
clock strikes when tapped, the night lamplit; the spine (16 cases), three
galleries with readers on them, and a busy hall watched for 7 s: nobody
through anybody, no planted foot sliding; a phone upright; the bare
hall; a lost painting painted again; a resize (the old painting covering
the window, a tap reaching the painting where it shows, one new painting
once the window settles).

**A resize** (2026-11-29) works as Christmas Village's (§10.41, *A resize*):
`W`, `H` and `bottom` are the painting on show's, the window's size is
`view`, and until the new painting is up the old one and the readers,
weather and motes on it cover the window together (`fit`), the new one
starting 250 ms after the last resize.

**Not verified** on a real phone or GPU, or in a real browser at speed; the
thumbnail and the screenshots are headless Chrome's.
