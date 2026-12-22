### 10.43 Snow Globe (`snow-globe`, owner request, 2026-11-24; **built 2026-11-24**)

The owner, picking it from a list of ideas: "the snow globe … be creative.
be whimsical. make it configurable. make it fun. bonus if there are cats
involved. go above and beyond." Painted, not vector (the owner's
"realistic" is a painted, lit look): it borrows §10.41's method.

**The picture.** Night. A snow globe on its base on a windowsill (or the
mantelpiece, or a desk by the bookshelves), the window behind it with
frost in the corners of its panes, a garland along the top, heavy curtains,
the snow coming down outside over the hills and a village's lights. A
candle on one side of the globe; one of the owner's cats on the other.
Inside the water, on a turntable: a cottage in the firs, the village
church, skaters on a pond, the cats' cottage (cat ears on its roof, a cat
in the window, a cat snowman, a cat on a sled), or a Christmas tree with a
toy train going round it. *By the date* (the default) is the village
through Advent, the tree from Christmas Eve to Boxing Day, and the rest of
the year a different one each day.

**The method** (`globe-art.js`). Every part is an underpainting first:
shapes filled in their colour and lit (the candle warm from its side, the
window's moonlight cool from above, a shadow side away from both). Then
brushwork over it, broad to fine on a jittered grid, each stroke taking the
colour under its middle and running along the form (or a given direction:
level on the sill, along the fur on the cat) until that colour changes by
more than a tolerance or the shape ends (`SnowGlobeLogic.run`, unit-tested),
with a ridge of lighter paint down one side of the broad ones and the
canvas's weave over the room. It is a generator: the manager runs it six
milliseconds a frame (forty when making a thumbnail), so the first frame is
the underpainting and the strokes arrive over it, the globe's contents and
the cat first, the room and the night last. About 110,000 strokes at
1280×800. No pixel is read after the bake.

**The glass and the water.** What is seen through the water behind the
scene is the room behind the globe, upside down and magnified (a ball of
water is a strong lens), dark and soft, baked once. The scene is drawn into
its own canvas; on the screen it is clipped to the glass and then redrawn
five times in rings toward the rim, each a little smaller, so the scene
squeezes toward the edge as a water ball bends it (the `refraction`
effect, shed below Medium). Over it, baked: the rim's darkening, the window
caught in the curve, the candle's warm highlight and the warm glow the
water focuses low on the far side, a pin of light. The candle's flicker
lives on the glass and on the sill, where a bright spot of focused light
lies beside the base.

**The snow** (`makeSim`, `shake`, `step`). Flakes in globe units (radius
1), each suspended or settled, on the ground or on one of the scene's
things; settled and suspended always add up to the flakes there are (a
test checks the books after every kind of step). A shake stirs the water:
a slosh that dies in half a second and a few eddies (a Gaussian core each,
lasting several seconds); the flakes take the water's speed with drag and
sink at their own pace (big ones faster, glitter fluttering), and settle
where they meet the floor or a roof. Their sinking is scaled so that half
is down in a fraction of the *Settles in* time and the last within about
twice it at 10, 30 or 120 fps (late ones sink faster and faster). A shake
lifts as much of what lies as it is hard, the roofs first. Off the glass a
little and slowed by it, so the snow doesn't ride round the inside in a
ring. Lying snow shows as a whiter ground and as fresh snow on each thing
(a blanket on a roof's slope, a thicker edge along a gable, a mound on a
hat), as deep as has settled there. Settled glitter glints on the ground
and turns with the turntable.

**The turntable and the music box** (`musicBox`, `wind`, `musicStep`,
`notesDue`). A tap on the base winds it: the scene turns (*While it plays*,
*Slowly, always* or *Never*) and a carol plays for *One winding plays for*
seconds, slowing as the spring runs down, the turntable with it. Four
melodies in the public domain (Silent Night, Jingle Bells, Deck the Halls,
We Wish You a Merry Christmas), a different one each winding by default.
Each note sends a gold ♪ up from the base; with *Sound* on, each is also
plucked as a music box in WebAudio (four partials, a quick decay, an
octave up), after the first tap or click, as Wiki Pond's notes are. The
tune keeps time at any frame rate (a test counts its notes at 10 and 120
fps). The skaters skate and the train goes round only while it plays. The
wind-up key turns on the base's side.

**The cat** (`makeCat`, `catStep`). One of the nine named cats (Moofy,
Butters, Waffles, Ras The Destroyer, Ibbie, Maus, Turkey, Harry, Kitty
Toes) in its own coat, or a different one each day (the default), or none.
It sits beside the globe, about as tall as the globe and its base: a body
painted from overlapping shapes (haunch, torso, chest, the far fore leg),
the near fore leg on its own (it taps), a head with its ears, muzzle and
nose painted and its eyes and whiskers drawn live (wide while the snow
flies, slit or round, shut in a slow blink or asleep), and a tail of dabs
along a curve round its feet that swishes faster while it watches. Its
moods: sit (looking about), watch (eyes on moving snow, which catches its
eye whatever it was doing), groom, a slow blink, sleep (z's), tap (a paw to
the glass: a nudge that stirs the snow and rocks the globe), bat (a proper
swipe that shakes it), and purr (a tap on the cat is a stroke). *Mischief*
is how often it taps. When the snow has all settled and stayed still for
*After* minutes, the cat shakes it itself (*Who shakes it when it's still*:
the cat, the globe by itself on a timer, or nobody). On Christmas Eve and
Day it wears a Santa hat. B makes it swipe now.

**The hands.** A drag shakes it: every move stirs the water as hard as it
was quick and far, the globe follows the hand a little and rocks on its
base, and springs back. A tap on the base winds it; on the glass, a knock
(a little stir); on the cat, a stroke. The *Shake it* setting ignores
touch (a mouse still works), for Android's home screens.

**Keys.** S shake, W wind, B the cat swipes it, N the next scene (saved; all eleven).

**Cost.** A frame while things move: the snow layer (if snowing outside),
the candle's flame and glow, the globe (one blit of its scene and five ring
redraws, the glass, the base), the cat (four sprites and some dabs). The
scene's canvas is redrawn only while the snow is in the water or the
turntable turns. At rest the stage is asked for fourteen frames a second
(the candle, the snow outside, the cat), four while the cat is asleep and
nothing else moves, and none at all with no cat, no candle and no snow
outside. Bench (4× throttle, a phone): Low 6.7%, Medium 11.0%, High 18.8%;
after the rework (solids, lights, the tree), Low 12.2%, Medium 18.5%, High 24.3%.

**Tests.** Unit (`tools/tests/snow-globe.test.mjs`, 12): the layout at five screens,
both sides and three sizes; the books balance through shakes and steps,
inside the glass and above the floor; settling at 10, 30 and 120 fps;
snow on the roofs of every scene (eleven), the water turbulent after a
shake, which sheds the roofs first; more or fewer flakes; the music box's
three turnings, its slowing and its tunes in order at any frame rate; the
cat's moods, its swipe when it's its job and not otherwise, a stroke; thirty
simulated minutes at rest, frames still coming at the pace each state wants;
the solid turntable (a face's width by its cosine, front and back seen in turn,
a ball round whatever the turn, a body foreshortened end on, the train heading
where it runs, half a turn putting the deer behind); the ears' winding and the
tail round the cat; the scene and the cat by the date; a stroke's run.
Smoke: snow on frame one; the brushwork finishes; a drag shakes it (snow off
the ground, the globe rocks); it settles, the snow lies on the ground and
the roofs, and the stage paces itself at rest; a tap on the base plays and
turns it; a tap on the cat, a purr; B, a swipe; with no cat, candle or snow
outside, almost no frames; at rest, 4 to 14 frames a second, also as if the
page had been open twenty minutes; Christmas Eve, the tree and a carol
playing; N through every scene, each built; the lights and the little tree
twinkling at rest; on black, no cat or room, the corner black.

**Rework (owner, 2026-11-25).** Eleven asks, all done:
- *Just the globe, on black* (`background: black`): no room, cat or candle; the globe
  centred, the water's back dark with a warm glow low in it, a studio's soft boxes
  in the glass instead of a window, and (*Its reflection*) the globe and base
  mirrored faintly in the black, fading below.
- *A real turntable, not 2D warping* (`globe-models.js`). Each kind is built once
  as solids in its own frame: a house is its four walls (gable ends as pentagons)
  and two roof slopes, each a painted, brushed texture laid on its face by an
  affine transform (exact for a flat face without perspective), shaded by how the
  face meets the light, faces that look away left out; boxes alike; ellipsoids are
  a painted ball sprite taken through the 2×2 matrix of the ellipse the solid is
  seen as (`ellipseOf`, the symmetric root, so the ball's light doesn't turn);
  limbs and tapered strokes; flat cut-outs that show their edge; cylinders that
  narrow, banded; cones in segments; a dome cut at the floor. Symmetrical things (a
  fir, a lamp) stay painted sprites, with snow clumps and baubles that go round
  them. `view`/`at`/`facing`/`world` (unit-tested) turn and stand each point; parts
  are sorted by depth, things by theirs, so the deer passes behind the cottage. The
  floor's top is painted from above and laid down squashed and turned, so paths,
  the pond, the track and the sea go round with what stands on them; its light
  stays where the candle is. Movers (the train, the skaters, the sled, the slider)
  head along their own length. The refraction stays a lens over it all.
- *Six new scenes*, in the rotation: **the lighthouse on the rocks** (a banded tower,
  gallery, lantern; its beam sweeps round on its own and flashes when it points at
  us; a keeper's hut, rocks in the sea), **the gingerbread house** (iced walls and
  roof, gumdrops on the ridge, candy canes, gingerbread men, lollipops, a gumdrop
  path), **polar bears on the ice** (a bear and two cubs, ice blocks, a fishing hole
  on a floe), **the carousel** (a striped canopy with lights, horses that rise and
  fall as it plays, a cobbled ring), **the penguins' igloo** (an igloo whose block
  joints turn with it, penguins, one sliding round on its belly), **the cabin and
  the moose** (logs, a stone chimney smoking, a woodpile, a moose). Smoke rises from
  the cottage, hut, gingerbread house and cabin (and the train's while it runs).
  *By the date*: Christmas Eve to Boxing Day the tree; 1 to 23 December a different
  Christmas one each day (`ADVENT`: village, gingerbread, carousel, cabin); the rest
  of the year a different one each day (`YEAR`, ten).
- *The hole in the cat's head*: the head is one `Path2D` filled nonzero, and the two
  ears were traced in mirror order, so one wound against the head's ellipse and
  cancelled it where they overlap (a transparent patch). Every piece now winds
  counter-clockwise (`area` checks, a test shows the two traced ears disagreed).
- *The tail like beads, under the cat*: it was 27 alternately coloured dabs along a
  curve drawn before the body and dipping below the floor line, so it seemed to pass
  under a hovering cat. Now one smooth tapered stroke (`tailLine`, unit-tested): out
  from behind the haunch (that part drawn behind the body), down round its back and
  along the floor in front of the paws (drawn after the body and the near leg), the
  tip curling; a painted coat of short strokes in its colours and stripes.
- *Christmas lights* (`windowLights`: warm, many colours, icy blue, gold): a string
  through the garland and down both sides of the frame in swags (along the mantel's
  garland on the mantel), its wire painted, each bulb a dot and a baked glow; also
  seen through the water, upside down and out of focus as the room is. *The lights*:
  steady, twinkle, chase or fade.
- *Books*: each shelf a recess with its board; books of their own width, height and
  leather, rounded at the spine, banded and titled in gold (drawn crisp after the
  brush), some leaning, stacks lying flat, a bookend, a little brass globe, a china
  cat. By the bookshelves the window is narrower, so they have the wall.
- *It froze after a while until the mouse moved*: `pace()` passed
  `performance.now() + ms` to `host.idleUntil`, which takes a duration, so each rest
  lasted as long as the page had been open. `restWait` now gives a wait; a unit test
  runs thirty simulated minutes at rest; the smoke check wants frames at rest, also
  as if the page had been open twenty minutes; `wp.test` fails any wallpaper that
  passes a clock reading to idleUntil.
- *The key, revolving*: it turns about its own (level) axis: each wing of its bow
  foreshortens with the cosine of the turn, shows only its edge at a quarter turn,
  the near wing passes in front of the stem and the far behind, and it glints face on.
- *A little lit tree* (`deskTree`: in December, always, no; *Its size*, *Its lights*,
  *On top*: a star, a bow, a golden cat): on the candle's side, further back, painted
  bough by bough on a dark skirt, tinsel, baubles; its lights in a spiral (the far
  side hidden), the topper glowing.
- *Snow and glitter*: flakes soft, six-armed stars that turn, or clumps; near the
  glass bigger and out of focus, far smaller and dimmer; glitter as hexagonal and
  square sequins that tumble (squashed as they turn edge on) and flash face on. The
  water stays turbulent after a shake: the curl of a drifting field of sines
  (divergence-free, so it stirs without gathering), dying over a fifth of the
  settling time, on top of the eddies; a hard shake mixes the snow through the water.

**Overhaul (owner, 2026-12-10; `configVersion: 2`).** Full visual, scene, cat and optical overhaul:
- *Twelve living 3D dioramas* with sculpted terrain, elevation (`y`), interior dome sky atmosphere, live animations and direct tap-inside-globe reactions: **Alpine Viaduct Express** (`viaduct`, circular stone viaduct & tunnel with glowing 3-car steam train and frozen river), **Sleepy Dragon's Tower** (`dragon`, ruined castle crag, gold hoard, breathing curled emerald dragon that wakes and puffs sparks when shaken/tapped), **Wizard's Observatory** (`observatory`, crooked spire with stained glass, snowy owl, spinning brass celestial orrery and inlaid astrolabe courtyard), **Winter Onsen Pagoda** (`onsen`, 3-tier pagoda, steaming turquoise hot spring, soaking snow monkeys with head towels, plum blossoms, rising sky-lanterns), **Stormy Glass Sea** (`ship`, pitching tall-masted galleon, lighthouse beacon, cresting whale fluke), **Enchanted Fairy Hollow** (`hollow`, gnarled oak with glowing round doorway, red toadstools, hanging acorn lanterns), **Victorian Moon Rocket** (`moon`, Jules Verne brass-crimson rocket, space-cat in bubble helmet, orbiting ringed planets), **Grand Winter Market** (`market`, gilded carousel, glowing market stalls, skaters, bobbing hot-air balloon), **Storybook Cat Bakery** (`catbakery`, striped bakery awning, sleeping roof cat, fish streetlamps, sledding cat), **Hillside Alpine Village** (`village`), **Gingerbread Confection** (`gingerbread`, spinning peppermint windmill), and **Christmas Eve Tree** (`tree`). Legacy scene IDs map smoothly in `sceneFor()`.
- *Scene-matched particles (`flakes: 'auto'`)* adding cherry petals, stardust & crescent moons, warm embers, and bioluminescent fireflies, plus circular drag vortex swirling (`swirl`) and warm amber glow on snowflakes passing lit windows.
- *Redesigned anatomical cats*: smooth S-curve seated silhouette, cozy loaf (`loaf`), and curled donut nap (`curl`), two-jointed curved paw reach, painterly shaded eyes with dual catchlights, live pose-matched ground shadow, personality weights for all nine cats, and **`peek`** (`P` key): the cat slips off the sill and peers magnified and softly lens-distorted through the back of the water sphere (with Moofy's Cheshire grin).
- *Optical realism & staging*: closer hero framing, four lighting moods (`night`, `sunset`, `twilight`, `blizzard`), steaming stoneware cocoa mug & pine sprigs (`props`), trapped sloshing/splitting crown air bubble (`airBubble`), animated curved optical caustic on the sill, collar uplighting (`uplight`), recessed live brass music-box movement window with turning pinned drum, glinting comb teeth and engraved scene nameplate (`musicWindow`), 3D mouse/tilt parallax (`parallax`), and eight melodies (`waltz`, `lantern`, `voyager`, `minuet` alongside the four carols) plus winding ratchet clicks and glass tap harmonics. Bench (4× throttle): Low 21.1%, Medium 29.0%, High 53.0%.

**Not verified:** on a real phone; the sound (headless Chrome is muted);
whether the cat's tap reads as touching the glass at every size (it is
aimed, not measured).
