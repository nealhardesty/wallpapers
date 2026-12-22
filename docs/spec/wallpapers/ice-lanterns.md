### 10.52 Ice Lanterns on the Lake (`ice-lanterns`, owner request, 2026-12-07; **built 2026-12-07**)

The owner: "A frozen lake at night, scattered with candles set inside
hand-carved blocks of ice. Skaters glide between them and leave scratched
trails. At midnight the lanterns relight from the shore outward until the
whole lake glows. Impress me."

A painted nocturne, by §10.41's method: warm candlelight against cold blue,
never a flat vector, never pink. The lake is laid out in metres from the eye
(`x` across, `d` away), the picture by `IceLogic.camera` (an eye 4.5 m above
the ice, 5.2 m on a phone held upright).

#### 10.52.1 The lake (`ice-art.js`)

- **Far side:** two layers of hills, a spruce wall along the far shore with
  cabins (their windows a light group each, smoke), an island to the right.
- **The ice:** thin snow over most of it, blue in the moonlight; the far lake
  blown bare in long dark reaches; nearer, a few long reaches of black ice
  the wind swept bare, all lying its way and tapering at both ends, each
  feathered into the snow (a dusting, thinner, then the black) with a crack
  along it and a branch or two; drifts and wind streaks all one way; an
  apron of whiter snow along the bank. The ice mask (`spots.ice`) takes
  reflections.
- **The gloss** (`IceCast.buildGloss`, once the painting is done and every
  20 s as the moon moves): a sheen brightening toward the far shore, the
  moon's broken path down the ice, and the brighter stars glinting, all kept
  to the bare ice by the bake's mask and laid over the frame in one additive
  blit (with the `reflections` effect). The bare-ice grid the flame streaks
  use is read again from the finished mask then.
- **The rink:** an oval swept back to black and feathered at its edge, its
  snow banked round it; the **trail** a trodden path of packed snow out to
  the point, its snow thrown up in low ridges either side.
- **The point:** a wooded headland on the left with a log cabin (its
  windows lit, smoke; the `cabin` setting), the trail ending at its landing.
- **The bank:** snow, a lip down to the ice, gentle drifts, tufts of dry
  grass, and two or three spruces framing the edges (fewer and smaller on a
  phone), snow lying on their boughs.
- **The far shore** in three rows of spruce, the back one paler in the air;
  every spire with a paler moonlit flank and snow on its boughs; the hills
  behind forested in spires, paler toward their crests.

#### 10.52.2 The lanterns

`IceLogic.layout` puts them down: along the bank (where the wave starts; as
many as the bank's width allows), set down by hand rather than by rule:
uneven gaps, some up the bank and some out on the ice's lip, big and small,
now and then a small one beside a big one; pairs along the trail, a ring round the
rink, two at the cabin's landing, and the rest in clusters about the open
ice, spaced by distance and kept off the numerals' box. Whatever has no
room comes out on the open ice. Four kinds (`kinds`): a block with a window
cut, a dome frozen in a balloon, a tower of stacked rings, a bucket's
cylinder with an icicle crown; each painted in frost, with its own light
group, so its pool on the snow is baked once and comes and goes for free.
Each frame adds, per lantern, the glow from within (its own silhouette,
cut once), a halo in the frosty air, a small living flame and, with
reflections on, a streak on the ice.

- **The evening:** dark by day. A little after the real sunset the
  **lamplighter** (`lamplighter`) walks out from the bank with a taper
  (a greedy round, bank first, at walking pace) and stoops to each in
  turn; it comes up with a flare. They burn down one by one between about
  half past eleven and one (`burn: late`; New Year's Eve, after two), or
  all night (`dawn`).
- **Taps:** a lantern lights or goes out (a puff of smoke); open ice sends
  a skater out to it; a skater spins. Taps go through `host.gestures`.

#### 10.52.3 The skaters (`ice-cast.js`)

Bodies from `IceLogic.pose`: joints in metres, two-bone IK, the push leg
out to the side and the glide leg bent, the arm opposite the push swinging
forward and across; a walk with heels planted for the lamplighter and the
sled's puller. A foot past a straight leg's reach sinks the hips instead
of stretching the shin. Coats taper from shoulders to waist to a flared
hem, lighter at the shoulders; limbs have a soft edge so they sit in the
paint. Up close they are built in strokes: dabs a shade lighter and darker
across the coat, folds falling from the waist to the hem with light on
their ridges, a crease at the waist, light along the shoulders, a lit ridge
down each limb, and the moon down the flank away from the lanterns (all
tied to the joints, so nothing shimmers). Each is lit by the light plate where they stand and warmed on the
side the nearest lantern is on; mirrored in the ice (`reflections`);
drawn far to near with the lanterns and the bank's trees, a nearer
lantern's silhouette masking whoever is behind it. Modes: round the rink,
along the trail keeping right, wandering, or out to a tapped spot;
couples hand in hand (`couples`); now and then a sled (`sled`). Their
blades cut lines (`scratches`) into a canvas lit by the light plate, faded
slowly so they build over an evening. How many: `skaters` × density ×
`IceLogic.crowd` (some by day, the most toward midnight; New Year's Eve
stays up).

**How they move** (owner, 2026-12-08: "ice skating on Ice Lanterns is a
little jumpy and unnatural. The transitions of direction are jarring").
The cast only decides where each skater means to go and how fast; the
move is `IceLogic.glide`, pure and unit-tested, run in steps no longer
than 1/60 s cut from each frame's time (every frame moves them, so 120 Hz
doesn't stutter, and 10 fps draws the same arcs). Nothing is ever set,
only steered toward:

- **Heading:** steering asks for a turn rate (0.8 × the heading error, at
  most 1.1 rad/s and inside a 3 m turning circle at speed); the actual
  turn rate eases toward it (0.6 s), so the line has no kinks, a change of
  direction is a long arc and a turnaround a loop some 8 m wide. Slowing,
  the circle shrinks with them.
- **Speed:** pushes and glides. Below their pace they push, each stroke of
  the stride a pulse of acceleration in its first 0.6; over it they finish
  the stroke, bring the feet together and glide, ice and air draining a
  little (about 0.1 m/s²), harder only when they mean to slow (a coast in
  to a tapped spot, the hush). Now and then a long glide anyway. About two
  seconds of pushing to four of gliding at cruise.
- **Body:** the stride (`ph`) holds still on a glide, feet together; a
  forward lean while pushing, taller on the glide; the hips swing in over
  the blades into a turn (`roll`, tan = v·ω/g, to 0.35 rad); slowing to a
  stand, the skating pose eases into the standing one (`IceLogic.blend`).
- **Where to:** free skaters go from waypoint to waypoint on open ice,
  picking the next 6 m before arriving (and a new one toward the middle
  if the way ahead runs off the ice or the picture); rink skaters steer
  toward Village's lap heading rather than take it; the trail turns round
  in a wide loop 8 m from its end; those leaving keep the side they chose.
- **Room:** lanterns, other skaters and the bank add nudges to the way
  they want to go, each growing with nearness and passing on the side
  they are already turning toward, so a dodge never flips side; someone
  close ahead slows them a little.
- **Facing:** the body is turned in 3D to the heading, so with the heading
  smooth there is nothing to flip; the back of the head (hair, hat) grows
  in as they turn away instead of popping. A tap spins a skater's body
  one full turn (1.4 s, eased) while they keep their line. The
  lamplighter turns toward the next lantern at a walker's pace too.

#### 10.52.4 Midnight

`IceLogic.midnight(tm)`, `tm` seconds from midnight: a **hush** (75 s; the
lanterns gutter to about a seventh, the skaters coast to a stop, the stars
brighten), then a **wave** from the bank outward at 15 m/s relighting each
lantern as it reaches it (with a flare; burnt-out ones too), a soft warm
line running ahead across the ice; then (`midnight: year`) the coming
**year traced in candles**, laid out on the screen in a box in the middle
of the ice and put down where those pixels fall, so it reads upright from
the bank; they burn for an hour and a half. `midnightWhen`: New Year's Eve
(default), every night, or a demo every `demoMinutes`. N plays it now.

A wallpaper that comes up within three minutes after midnight still sees
the whole wave, from boot: Seasonal hands over from Bokeh Christmas's
countdown on the minute (§4.2: `WP.NEW_YEAR` gives Ice Lanterns midnight to 01:00
on 1 January, between Bokeh Christmas and First Light).

#### 10.52.5 No pink

The shared light (`VillageLogic.light`) has rose dusks. Every colour of it is
put through `IceLogic.unpink`: hues from violet to rose turn blue or amber.
Blue light added to amber light goes lilac, so with the sun low
(`IceLogic.duskK`, full from 7° below the horizon to 12° above, none in the
night or high day) it turns harder: the blues lean to the cyan side and the
ambers to the yellow, and what they add up to is grey. Measured on the
dusk render: no pixel in the violet-to-rose band (it was 1.6%, faint
lilac on the snow). The candle colour is amber.

The clothes keep out of it too (2026-12-08): no maroon (in moonlight it
reads plum), the reds rust and brick, the blue a steel blue that candlelight
greys rather than turns violet. The evening check's few rose pixels
(2 to 4 of 65 to 72 candlelit) come from the painting, not the skaters:
with every skater taken off they stay, on the snow under the right-hand
spruce where a lantern's pool meets the moonlit blue.

- **Keys:** N midnight now, L light (or put out) every lantern, S a skater,
  W a flurry, P paint it again, M what is happening on the lake.
- **Cost** (§4.8): 8.2% busy on Low, 26.6% on Medium, 41.4% on High at 4×
  throttle on a phone (2026-12-08, with the new skating; the old, on the
  same machine that day: 9.0%, 24.4%, 40.4%).
- **Unit tests** (`tools/tests/ice-lanterns.test.mjs`, 12): the camera's round
  trips; the layout on eight screens and three counts (all placed, in the
  picture, off the land, never on top of each other, seeded, the kinds and
  places); the lamplighter's round (every lantern once, bank first, at
  walking pace, walk and stoop); the evening (dark by day, lit as passed,
  burnt down late, later on New Year's Eve, never at dawn; the crowd); the
  hush, the wave and the numerals' timing, and each lantern's part in it;
  the calendar; the year in candles on every screen; the bodies' bone
  lengths, a blade always down, the arm swing, the walk's stride; leaning
  into a turn (hips toward it, blades where they were, bones whole) and a
  blend between poses; a simulated minute of skating against the worst
  steering (a waypoint anywhere every 4 s, random dodges, a hush): the
  heading never turns faster than the top rate or tighter than the
  circle, the turn rate never kinks, speed never jumps, glides start feet
  together and hold the stride, pushes and glides alternate, no flip
  between facing left and right within 1.5 s, a coast to a stand, a
  turnaround at least a circle wide; no hue comes out of `unpink` pink.
- **Smoke** (`tools/smoke/checks/ice-lanterns.mjs`): an evening lit on frame one, skaters out, one
  bake; the bright warm pixels candlelight with no rose among them;
  scratches; a tap puts a lantern out and lights it again, a tap on the ice
  sends someone; nothing saved. By day dark; at dusk the lamplighter lights
  them one by one. New Year's Eve's hush; just after midnight the wave
  (lanterns behind the front lit, ahead of it dim), then 2027 in candles and
  every lantern lit. A phone held upright.

**Not done:** a new lantern can't be placed by tap (it would need a repaint);
the skaters don't fall; no sound.
