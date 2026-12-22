### 10.48 Lone Tree (`lone-tree`, owner request, 2026-12-02; **built 2026-12-02**)

Night (the blue hour sliding into it) in a snowy, hilly evergreen forest,
and one fir in a small clearing on the middle slope very brightly lit with
Christmas lights. The light is the subject, and it is what makes it real:
a warm pool on the snow falling off into blue shadow, the near sides of the
neighbouring firs catching it, snow glinting in the pool, flakes sparkling
as they fall through it, a haze round the tree and its glow on the low
cloud. A single line of footprints comes in over the slope, leads up to the
tree and stops there. Someone decorated it; you never see who.

It is photographed: the lens is focused on the tree, on the foreground, or
breathes between them, and a tap focuses where it lands. It borrows Bokeh
Christmas's lens (`BokehOptics`, §10.47.1) and Christmas Village's way of
painting (§10.41): painted and lit, never flat fills.

#### 10.48.1 The world (`lone-logic.js`)

- **In metres.** The camera stands on a rise 3.4 m up and looks level. The
  ground falls from a bank under the camera into a hollow, then the middle
  slope rises at about 1 in 5 to its crest 72 m away, rolling a little side
  to side (`ground`). Beyond the crest, four far ridges (180 m to 2.2 km)
  are silhouettes with their own haze.
- **The camera is fitted to the screen** (`camera`). The tree (6.6 m tall,
  38 m away) stands with its foot at 64% of the usable height (60% upright)
  and its top 36% of it above (27% upright), 57% across (centred upright).
  The usable height is above `host.insets.bottom`. The projection's focal
  length in pixels gives an equivalent lens (a full-frame diagonal mapped to
  the screen's: about 47 mm on a laptop, 56 mm on a phone), so the blur is
  the blur a real lens of that length would give.
- **The forest** (`layout`, seeded: the same seed is the same hillside; N
  makes another and keeps it in `host.storage`):
  - firs thick toward the crest and out at the sides;
  - an open meadow in front of the tree, none in its clearing;
  - four neighbours at the clearing's edge to catch its light;
  - one big fir at each side of the frame, nearer, that we half see.
- **The footprints.** One line, at an even 0.74 m stride by arc length,
  alternating left and right, in over the slope from the left, winding up
  to the tree. A trampled ring goes round its foot.
- **The bulbs.** Two garlands wound up the cone and a scatter, about 150 on
  a laptop. The far side of the tree is dimmed (seen through the boughs),
  and the star is on top. Their light-up order runs from the foot of each
  garland to its top, with the star last.
- **The light** falls off as a soft inverse square (`warmAt`): about half at
  5 m, 4% at 20 m, gone by 31 m. It lights each surface by its distance from
  the tree and by which way it faces.

#### 10.48.2 The painting (`lone-art.js`)

Four depth layers, each painted once per layout:

| Layer | Depth its blur is worked from | What's in it |
|---|---|---|
| far | 600 m | the sky (gradient, stars, the moon in its phase, strands of low cloud, the blue hour's amber band, never rose), four ridges with firs in ranks and glades |
| mid | the tree, 38 m | the slope in strips by depth (so its rolls and its haze come out of the geometry), soft drifts, shadows, the footprints, every fir far to near with the tree among them |
| near | 14 m | a snowy bank across the foot of the picture rising into the corners, dry stalks and seed heads, the big firs at the sides |
| fore | 1 m | one fir bough in front of the lens, from the top corner away from the tree and mostly out of frame: twigs, sprays of needles, pads of snow lit from above and blue underneath, a cool rim along their tops and a faint warm one toward the tree |

- **Two plates per layer**, as Christmas Village's patches:
  - `amb`, lit by the sky and the moon: cool;
  - `warm`, lit by the tree alone, black where its light doesn't reach,
    cropped to the box its light reaches.

  Every shape is filled into both at once, each fir on its own pair of
  canvases so its light falls on it alone: moonlight from the moon's side,
  and the tree's light on the side toward the tree, falling off across it.
  The hero tree is lit from within: its boughs glow round each bulb, the
  snow on them most.
- **A fir** (`firShapes`, `paintFir`) is painted tier by tier, bottom to
  top, so each skirt hangs over the tier below it:
  - its cast shadow on the tier below;
  - the tier itself, light on its upper boughs falling to dark under its
    ragged edge, where the boughs hang at their own lengths;
  - needle tufts at the bough tips;
  - snow loaded along the upper edges in broken pads, bright on top and
    blue underneath, with clumps hanging from the edge.

  Then comes moonlight from one side and the tree's light from the other.
  A supervisor's review found the first build's firs flat dark cut-outs
  with white stripes and hard scalloped tiers, the look the owner rejected
  as 8-bit.
- **Shadows on the snow:** each fir's from the moon (thrown toward us,
  away from the moon), and those of the firs near the tree from its light
  (thrown straight away from it). They are drawn at a seventh of the size
  and laid on scaled up, so their edges are soft.
- **Brushwork** (`brush`, a generator): four passes, broad to fine, on a
  jittered grid. Each stroke takes the colour under its middle and runs
  along the form until the colour under it (the two plates added, as the
  eye sees them lit) changes (`LoneLogic.run`). It is painted into both
  plates with the same geometry, so the warm light has the same brushwork
  as what it lights. The silhouettes are kept.
- **Frame one is the lit underpainting.** The tree's layer is brushed
  first, about 300/fps ms a frame (80 ms in a thumbnail), so the strokes
  arrive over a few seconds.
- **The lights' colour.** The warm plate is baked in white light and
  multiplied by the palette's pool colour (`POOL`): warm white casts amber,
  classic a warm white, vintage a deeper amber, ice a cold blue. It is
  multiplied over black and cut back to the plate's own alpha; multiplying
  a soft edge over nothing would brighten it to the tint, a halo round
  every blurred shape (found on the first build: the boughs blurred into
  orange smears).
- **Blur steps, baked.** Each layer is blurred once (and again when its
  brushwork finishes, or the aperture changes) at four steps (three on
  Low): 0, 12%, 38% and 100% of the most blur any focus from the boughs to
  infinity can give it at this aperture.
  - The blur is `ctx.filter` where the browser has it, else shrinking and
    growing again (WebKit), and only while baking.
  - Each step is stored small (a blurred picture needs few pixels).
  - Opaque layers are filled to the edge, so they don't darken there.
- **Looks** (`LOOKS`): night (the default), the blue hour and a grey snowy
  day, each a palette for the same painting. Haze grows with depth, by the
  look's visibility (900 m at night, 280 m on a snowy day).

#### 10.48.3 A frame (`lone-tree.js`)

- **Composited only when something moves it.** While the focus, the light's
  level and the page scroll hold still, the layers stay composited:
  - `back` holds far, mid and near, the haze round the tree, its glow on the
    cloud, a vignette and the grain;
  - `front` holds the boughs.

  Each layer is drawn at the blur its depth needs at the focus (`cocR`),
  cross-faded between the two baked steps either side. For a layer with
  holes the blend is exact, (1 − t)·A + t·B added in a scratch canvas. Its
  warm plate is added at the light's level (drawn twice past 1).
- **A frame** is a blit of `back`, the glints, the bulbs, the snow behind
  the boughs, `front`, then the snow in front of them. Bulbs, glints and
  flakes are composited with `'screen'`: piled-up discs bloom toward white
  rather than clip. The baker's `halo` (0.6) gives each disc its glow past
  the edge.
- **Boughs out of focus are a veil, not a stain.** In front of the lens the
  lens looks past their needles, so as the bough defocuses its layer thins,
  down to 40% at the most blur. With the bough mostly out of frame, at the
  tree's focus it is nearly invisible but for its lit snow and rim. A
  review found the first build's blurred boughs read as dirt on the glass.
- **The bulbs** are `BokehOptics` discs sized by their real circle of
  confusion over a core, with a glow sprite that fades out as they go out
  of focus, and the star's six-point flare.
  - They go through the controller (steady, gentle twinkle, slow fade,
    chasing, sparkle) and a filament that warms in a tenth of a second and
    cools in a quarter.
  - Where the defocused tree's discs pile up, each is dimmed by how many it
    overlaps, so the cluster doesn't clip to a white blot.
- **The snow:** 84% of the flakes are log-uniform from 3 to 70 m (small),
  16% from 0.5 to 3 m. Each is a disc of its real blur.
  - The same light over a bigger disc is dimmer, as (2·size/r)^1.3.
  - Out in the cool shadow a big disc is barely there (a further 0.4×).
  - Near the tree in the world, or between us and it (backlit), a flake
    takes the lights' colour and glows; its warm part never falls below
    14% however big the disc. So the big discs are the warm ones by the
    tree.
  - A review found the first build's many big, flat grey discs read as soap
    bubbles.
  - Wind pushes it in gusts; Android's pages pan it by its depth.
- **Glints** (effect `glints`, Medium and up): points of snow in the pool
  flashing in turn, at the slope's blur.
- **The camera's pan** follows `onScroll`: 0.4% of the width for the far
  layer, 1.2% for the slope, 3% for the bank and 7% for the boughs.

#### 10.48.4 Focus

- **Focus** (a setting, R to cycle):
  - *On the tree* (the default): the boughs, 1 m away, are soft dark shapes
    about 38 px across with bright rims, and the nearest flakes are big
    warm discs.
  - *On the foreground*: the boughs are sharp, and the tree is a glowing
    cluster of discs about 30 px across.
  - *Breathing*: racks slowly between them, dwelling a set number of
    minutes on each, each rack taking 12% of the cycle.
- **Aperture** scales the f-number (f/1.0 at 1; 0 is everything sharp).
  **Bokeh shape**: round, six or eight blades, snowflake, star, little tree
  (`BokehOptics.SHAPES`).
- **A tap focuses where it lands**, as a phone camera does, with a yellow
  focus square that shrinks and fades. `depthAt` says what is under the
  finger:
  - the boughs or the bank, from small alpha maps;
  - the tree, from its cone;
  - the slope, its ground depth;
  - else the hills.

  The focus racks there in log distance (a time constant of 0.32 s; mode
  changes 0.9 s), holds for 45 s, then goes back.

#### 10.48.5 The hours and the days (`host.now()`)

- **Time** (`sky`):
  - *By the clock*, the default: a grey snowy day 08:45 to 15:30, the blue
    hour 15:30 to 17:15 (and 07:00 to 08:45), night otherwise. A new hour's
    look is painted in the background and faded in over 6 s.
  - Or pinned: always the blue hour, always night, or always a snowy day.
- **Daytime.** I chose the grey snowy afternoon (option one): low contrast,
  falling snow, a heavy haze, and the tree glowing softly (its light on the
  snow at 30%, its bulbs at 55%). Owners who want night always can choose
  *Always night*.
- **The lights come on at dusk.** The first time it is seen in the evening's
  blue hour each day (kept as `wp:lone-tree:lit`), the bulbs come on one by
  one from the foot of each garland to the top over 24 s, the star last.
  The pool on the snow and the glow on the neighbours come up with them.
  U plays it again.
- **Christmas Eve** (from 17:00) and **Christmas Day** (*Christmas Eve*
  setting):
  - the star burns 1.6× brighter with a flare twice the size, and the light
    is 8% brighter;
  - a sleigh's two runner tracks and the reindeer's hoofprints appear in
    the snow beside the clearing, in a curve that begins and ends in the
    middle of the snow: someone landed;
  - on the Day, presents under the tree, lit by its bulbs (no pink paper).
- **The moon** is painted in its real phase (`moonPhase`, from a known new
  moon), faint, high on the tree's side.

#### 10.48.6 Animals (`lone-animals.js`)

The owner: "would be great but ONLY if we can make them seamless (and they
would need to be realistic, this will require thought)". Two were built and
kept, and a bear joined them later; squirrels were not.

- **A deer and a fox.** Each is a skeleton in metres seen from the side, at
  the scene's scale: about 55 px tall on a laptop for the deer, 25 px for
  the fox.
  - The deer: a long head tapering to a dark nose, an eye, large pointed
    ears out and up in a V with a pale inside (the first build's two
    ellipses made a heart, a mouse's ears), and a thick neck that runs into
    the chest and withers. The coat is darker along the back, pale on the
    belly, with a throat patch and a pale band at the muzzle. It has a white
    rump, and a tail that flicks up as a white flag now and then (more when
    alert). Its knees and hocks show as joints above thin cannons.
  - The fox: black-backed ears, a white cheek and lower jaw, a paler
    muzzle, a white chest, black stockings, a darker back, and a full brush
    darkening toward its white tip.
  - The rims are brushed edges: two passes a little apart.
  - The legs are two-bone IK, the deer's knees forward and hocks back,
    tapering from forearm and gaskin to cannon and pastern.
  - Each is painted with a texture of coat dabs, a cool rim along its back
    from the moon, and a warm rim on the side toward the tree, as strong as
    the tree's light is where it stands.
- **Gaits.**
  - The deer walks in four beats, a lateral sequence, with its head carried
    low.
  - The fox trots in diagonal pairs, its brush level and swaying, in black
    stockings.
  - A foot bearing weight stays where it was put: the body and the gait's
    phase advance together. A unit test holds it under 4 mm at 10, 30 and
    120 fps.
- **Behaviour.** A careful walk, then a stop with the stride dying away.
  Then alert: head high, ears turning to sounds. Then down to browse (the
  deer) or to sniff (the fox), nose working in the snow, head up again, and
  on. After two or three stops it walks out.
- **Seamless.**
  - Each is made beyond one edge of the picture and is gone only beyond the
    other.
  - It walks a fixed path, the deer at 46 m (behind the tree) and the fox at
    30 m (in front of it).
  - It is cut by a mask baked with the painting of everything nearer than
    that path (the firs, the tree, the bank, the big side firs), so it
    passes behind trees.
  - It is drawn at its own depth's blur.
  - One at a time, never two on the slope together (no pairing was
    designed); never in a thumbnail or under reduced motion.
- **How often** (*Animals*, owner request 2026-12-03: "can we quadruple the
  max frequency of the animals?"; `LoneAnimals.nextVisit`):
  - *Often*, the default: the first after 15 to 37.5 s, then one every 50 s
    to 2 minutes after the last has gone. Four times *Rarely*.
  - *Rarely*: the old rate, the first after 1 to 2.5 minutes, then one every
    3.3 to 8 minutes.
  - *Off*: none.
  - Which (`pickKind`): a bear one visit in five; else a deer (62%) or a fox.
- **Footprints** are left where each foot comes down and fill with snow
  over 300/(0.5 + snow) seconds (5 minutes at the default snow).
- **A young black bear** (owner request 2026-12-03: "a small black bear
  would make an awesome addition"). A yearling American black bear, about
  0.62 m at the back and 1.3 m nose to rump, so about 30 px tall on a
  laptop: smaller than the deer.
  - *The silhouette.* A heavy, rounded body on thick columnar legs. The
    back is level, with barely a rise at the shoulders (a black bear has no
    grizzly's hump), and the rump stands as high. The neck is short and
    thick and the head carried low. The face is straight from brow to nose,
    with a tan muzzle, a dark nose, round ears set back on a round skull and
    full cheeks. The tail is a stub barely showing in the fur, and the belly
    and haunch are shaggy.
  - *The paint.* Painted like the deer and fox: brushed rims, the coat's
    dabs, a cool moon rim along the back and a warm rim on the tree's side.
    The coat is black, so its form comes from the rims and from a faint sheen
    where the fur rounds over the shoulder and haunch, brown where the
    tree's light falls. In the pool, a catchlight in the eye.
  - *Plantigrade.* The hind legs end in a sole (ankle, heel, toe) that goes
    down flat and peels off heel first. The forepaw flips back in the swing,
    the way a bear's does. Knees bend forward, elbows back.
  - *The amble.* A four-beat walk close to a pace: each hind foot is followed
    0.13 of a stride later by the fore on its side. The body rolls with it,
    the near hip and shoulder rising as the near feet take the weight, the
    rump swaying up and down.
  - *Its feet never slide, even stopping* (`bearFeet`). Each toe is pinned
    in the world from the moment it lands until it lifts, then swings from
    there to its next place. Slowing down slows the gait's phase rather than
    shortening the step. So a stop or a stand moves no planted foot, which
    the deer's and fox's dying stride can't promise.
  - *Behaviour.*
    - Stops to sniff the air, nose up and working in quick bouts.
    - Snuffles the snow, nose down and moving along it.
    - Two or three stops, then out.
    - On 40% of visits it keeps a stop for the tree. Within 1.2 m of it, it
      stops and rises on its hind legs to look at the lights for 2.6 to 4.4 s:
      the body turns up 1.2 rad about the hips, which rise as the hind legs
      straighten, the soles go flat, the forepaws hang limp in front of the
      chest, and the head comes level, nose working. Then it drops back onto
      the forefeet exactly where they were, sniffs, and ambles on.
  - *Its path* is 34 m, 4 m in front of the tree and through its pool, with
    a mask of its own. It is the brightest-lit of the three, and passes in
    front of the tree's lowest boughs.
  - *Its prints* are a bear's: a broad pad and five toes in a nearly
    straight row ahead of it, the hind print long (heel to toe), the fore
    short and wide. At 34 m they are a few pixels, a dash with a tick of
    toes.
  - *The season.* In deep winter a black bear dens, and a yearling would be
    in its mother's den. This is the wallpaper's licence, the same as a fir
    lit in the woods: a young bear woken in a mild spell, drawn by the
    light. It is kept rare, one visit in five.
  - *Not done.* The pigeon-toed forepaws hardly show in a side view, so
    they aren't drawn; the rolling shows in the rump and the legs' roots,
    not in a side-to-side sway.
- **Squirrels: left out.** At the slope's distances one would be four to
  eight pixels; on the bank it would be a blurred speck at the tree's
  focus. Neither meets the bar, so there are none.

#### 10.48.7 Settings, keys, cost, tests

- **Settings:**
  - the tree: lights, twinkle, brightness;
  - the lens: focus, breathing minutes, aperture, bokeh shape, grain;
  - the night: time, snow, wind, moon, animals (often, rarely, off),
    Christmas Eve, touch.
  - *Animals* was an on/off toggle until 2026-12-03. The settings have no
    migrations (§4.1: a new `configVersion` drops every saved override), so
    `configVersion` stays 1. A saved `animals: true` (never saved, as it was
    the default) or `false` is read by `LoneAnimals.mode` as *Often* or
    *Off*, and saved back as the new value on start.
- **Keys:** R the focus (F is fullscreen), A the bokeh shape, L the lights,
  P the twinkle, N another hillside, U light it up again.
- **Cost** (§4.8):
  - Steady state is two blits and a few hundred sprites. Composites happen
    only during racks, the light-up, a scroll, or a bake's progress.
  - The painting is capped at 0.8, 1.4 or 2.6 megapixels by tier.
  - Snow and its spawn rate scale with density; glints are shed below
    Medium.
  - With no snow, steady lights and no visitor, it sends no frames.
  - Bench at 4× throttle on a phone: 7.6% busy on Low, 16.3% on Medium,
    22.3% on High.
  - A visitor costs about what the deer always did. Benched on 2026-12-03
    with a bear walking mid-view: 13.7% on Low, 23.9% on Medium, 36.9% on
    High. With a deer: 13.7%, 22.5% and 36.6%. With none, in the same run:
    10.4%, 16.7% and 26.1%. With *Often* one is on the slope about 40% of the time.
- **Unit tests** (`tools/tests/lone-tree.test.mjs`, 23):
  - colour: no pink anywhere, and the pool's colour;
  - the camera on five screens (in frame, above the inset, its focal
    length), and the projection's inverses;
  - the lens: sharp at the focus, the boughs and the tree blurred in turn,
    aperture 0 sharp; blur steps covering every focus, and the step mix;
  - the log rack at any frame rate, and breathing;
  - the forest: deterministic, the clearing, neighbours, the footprints'
    line (in from the side, alternating, an even stride, stopping at the
    tree), the bulbs on the cone with the star last;
  - light: falloff, the light-up, patterns in range, the filament;
  - the hours, the evening's dusk, Christmas, the moon's phase (an
    almanac's new and full moons), and a brush stroke's run;
  - IK keeps bone lengths and bends the right way; no sliding feet at 10,
    30 and 120 fps; four beats and diagonal pairs; a whole visit at 10 and
    60 fps (in from out of view, never a jump, stops, head up and down to
    the snow, out the far side out of view, prints all the way), for all
    three;
  - often four times rare, at both ends of each range, rare the old rate,
    off never, and a bear about one visit in five and the rarest;
  - the old on/off carried over, and the defaults and panel agreeing on the
    choice;
  - the bear's amble (four beats, lateral pairs, smaller than the deer) and
    its soles (flat in mid-stance, heel up first late in it);
  - the bear's four planted feet holding still under 4 mm through a stop, a
    stand by the tree and the walk on, at 10, 30 and 120 fps;
  - the bear standing (head up, forepaws off the snow, flat soles, bones
    their lengths) and coming down.
- **Smoke** (`tools/smoke/checks/lone-tree.mjs`):
  - a lit painting on frame one, and the brushwork finishes;
  - the pool warmer and brighter than the snow in shadow;
  - a tap on the bank racks the focus there and blurs the tree, and a tap on
    the tree brings it back;
  - R racks to the foreground (the tree's discs big) and is saved;
    aperture 0 is all sharp;
  - at dusk the light-up runs part way and keeps going, is remembered, and
    the next visit that day finds the lights on;
  - Christmas Eve, and not with it switched off;
  - a saved `animals: false` comes through as *Off*, and is saved so;
  - a deer, a fox and a bear are each made out of view, first seen across an
    edge, leave prints of their own and leave the far side. The bear,
    brought to the tree, stands and comes down. None come with animals off;
  - density thins the snow gradually;
  - still and steady on Low it sends no frames, and twinkling it does.

**Not done:** the falling snow doesn't settle; the boughs don't move in
the wind; the slope is one depth for its blur (a fir at 60 m blurs as one at
38 m); the animals are side views only, so they never turn toward or away
from us.
