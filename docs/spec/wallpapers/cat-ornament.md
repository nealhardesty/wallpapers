### 10.27 The Cat vs. the Ornament (`cat-ornament`, owner request, November 2026)

The first of four Christmas wallpapers the owner sketched (with §10.28 to
§10.30). A classic Christmas problem: a tree in a warm room, one ornament
hanging low, and the household's cats taking turns with it.

- **The cats** are the owner's own, by name (the owner asked for them in the
  public repo), each on one vector rig (`cat-ornament-cats.js`): a
  skeleton in cat units, blended between seven poses (sit, stand, crouch,
  loaf, curl, belly-up, rearing), the body a chest, a haunch and the hull
  between them under one outline; coats are clipped markings; the face is
  front-on, with eyes, lids and a mouth each wears its own way. The roster
  (`CatOrnamentLogic.ROSTER`): **Moofy** (black Maine Coon/Ragdoll, fluffy,
  lurks; a Cheshire grin that shines under the tree), **Butters** (chunky
  buff tabby; slow blinks with hearts), **Waffles** (white with Holstein
  patches, nosy), **Ras The Destroyer** (black tuxedo, the most trouble;
  swats the ornament while making eye contact), **Ibbie** (grey tabby,
  sleeps the most, likes the empty box), **Die Fleder Maus** (usually; else
  **Maus**: a black and brown tortie with the zoomies), **Turkey** (large,
  muscular grey mottled tabby; lounges belly-up; heavy, so his climbs always
  bring the tree down), **Harry** (70%; else **Indiana Jones** or
  **Friskies**: orange and white, playful; Indiana Jones knocks the
  ornament the wrong way and it rolls after him), and the blue Persian
  (**Kitty Toes**, **Cat Baloo** or **Poke Paws**, evenly; judges). Any
  name can be replaced in the panel (a comma list picks at random).
- **The director:** `inRoom` cats (1–5) from those enabled; one has the
  ornament for `turnMinutes`, then the next (key N). It approaches, lurks
  under the boughs (darkened, eyes and grin drawn again over the front
  tier) or sits and stares, pupils widening ("…still staring at the
  ornament", "This has been going on for some time"); then the roll
  (`escalate`, by its trouble and `mischief`): swats (B), the ornament off
  its hook (it bounces, rolls, gets chased, and after lying still for 40 s
  goes back up), a climb (T), or it gives up and grooms. The others pick by
  temperament (`idle`): sleep, loaf, lounge, the box, slow blinks, grooming,
  watching, a wander, the zoomies (Z).
- **The fall:** a climb rocks the tree (a spring); past 0.2 rad it falls as
  a rod about the corner of its stand, bouncing to rest at 1.42 rad. The
  ornaments fly off as it passes each one's angle, the star too, the
  pendulum unhooks; the lights flicker, and on landing go out. The culprit
  leaps clear and sits looking innocent ("…has no idea what happened
  here", "Ras The Destroyer regrets nothing", "Turkey only meant to sit on
  it"); sleepers startle; the Persian is unimpressed. After 9 s, a fade,
  "Some time later…", everything back, and the next cat's turn. Topple off
  (or reduced motion): the climber jumps down and the tree stays up.
- **The tree** (`tree`: cozy, grand (default), majestic; or charlie, below).
  `CatRoom.TREES` sets how wide it is for its height (0.6, 1, 1.2), how much
  taller it may be on a phone, and where it stands; on a phone it fills the
  width but never overflows it. Its tiers (6 + 1.4 × width/0.6h of them) are
  drawn from the bottom up, each skirt hanging over the tier below: a rounded
  cone with a fringe of drooping tips, lower in the middle, shaded like a
  cone lit from the window side, and darker where the tier above hangs over
  it. Each is needled with sprigs batched into four Path2Ds by brightness
  (one stroke each), with more sprigs hanging past its edge. The front sprite
  is everything below the lowest tier's top, feathered over 12u so no seam
  shows; bulbs near or below that line are drawn after it. The stand, and so
  the pivot it tips over on, scale with the height, not the width.
- **Its settings** (the owner: "serious configuration options for the tree").
  `treeHeight` (× 0.5–1.3, the top of the range touching the ceiling) and
  `treeWidth` (× 0.5–1.6) scale the layout; `fullness` scales the sprigs and
  fringe. Lights and ornaments go by area (about 70 lights on the cozy tree,
  near 180 on the grandest), and `lightCount` and `ornamentCount` (× 0–3)
  scale that, up to 560 lights and 110 ornaments, packed closer as they grow.
  `garland` is gold beads, silver tinsel (a wobbling ribbon in three strokes
  with glints) or none; `topper` a star, a red bow or nothing; `flocked` dabs
  snow along every tier's edge and face; `presents` 0–12 from a list of
  twelve places.
- **The Charlie Brown tree** (`tree: 'charlie'`, `CatRoom.charlie`): a
  spindly leaning sapling, five or six drooping branches with a few sprigs of
  needles each, one big red ball at the top bending it over, a blue blanket
  wrapped round its wooden cross, three bulbs at most and no topper. It
  answers in the same shape as the fir (sprites, hooks at the lowest branch's
  tips, the ball as its one ornament, an empty front layer), so the cats, the
  pendulum and the fall work unchanged.
- **The room** (`cat-ornament-room.js`): red damask walls, a wainscot, a
  window onto snowy roofs with snow falling (clipped to the panes), a cat's
  portrait, plank floor, braided rug, tree skirt, presents, an open box
  (THIS SIDE UP), a fire off to the side. Evening, day, or by the clock.
- **Touch:** a tap or drag shines a laser dot; the nearest cat that's awake
  (a sleeper less readily) chases and pounces, and the dot jumps away.
- **Holidays:** captions on Christmas Eve ("Everyone is being very good.
  Mostly.") and Day ("Merry Christmas from …").
- **Cost:** see §4.8. Bench (phone, 4× throttle): 14–18% Low, ~25–40% Medium
  (the grand tree 15.7% and 30.5%). Smoke: frame one has the cast and the
  lead at the ornament; B swings it; T brings the tree down (lights out,
  ornaments loose, the culprit innocent) and the reset puts it back for
  another cat; Topple off keeps it up; a tap's dot is chased. Unit: the
  roster and names (Harry's 70%, the Persian's evenly), the cast, the
  pendulum, the fall, the director's odds, idling by temperament, the
  holidays.
- **Seasonal:** December's list (§4.2).
