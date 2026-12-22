### 10.22 Harvest Valley (`harvest`, owner pick)

A calm, cosy, whimsical autumn background for Thanksgiving: a mash-up of a
harvest village, the harvest moon, geese, an apple orchard and a pumpkin
patch. Ambient first, a little interactive. **Everything has a switch**:
no village, no orchard, no day (only the moon), and so on.

- **Sky (`harvest-sky.js`, pure):** the sun's declination from the day of
  the year at a middling latitude (40°N, not a place), hour angles from
  `host.now()`: the real sunrise and sunset for the date, rising left and
  setting right, a low November sun. The moon is the mean synodic month
  from a known new moon (good to about a day): its phase, where it rides
  (it transits later by 50 minutes a day of age; its declination is
  opposite the sun's at full, so the winter full moon is high), its bright
  limb towards the sun, and its name (Harvest, Hunter's, Beaver… by the
  month; the Harvest Moon is the full moon nearest the equinox). Sky
  colours, the wash over the land, cloud tones, stars and "how dark" are
  all ramps over the sun's altitude, continuous (a unit test checks there's
  no jump), with moonlight lifting a dark night.
- **Time of day:** live; a whole day in 1–30 minutes (time-lapse from now);
  or pinned to day, golden hour or night. A pinned night scans the dark hours
  for the moment the moon is highest, so "just the moon" has a moon whenever
  one can be had. The moon's phase can be pinned too (full, gibbous, half,
  crescent).
- **Scene:** five ranges of hills, each lower, warmer and less grey than the
  one behind (the farthest a pale lavender-grey with only a rumour of rust),
  forested in dabs of autumn colour; a quilt of farmland bands; a village (church, cottages with chimneys, window boxes,
  pumpkins, an autumn wreath on every door and a pie on a sill, a barn, a windmill whose sails turn with
  the wind), bunting that spells *GIVE THANKS* in Thanksgiving week (the
  four days either side of the fourth Thursday of November) and lights every
  window on the day; a road with lamp posts; corn, shocks and bales; the
  pumpkin patch with its sign (*Most Sincere Pumpkin Patch*); three rows of
  apple trees in perspective, kept off the road, the corn and the patch.
  The meadow, corn and patch start below the village's lowest doorstep
  (never across a building); the horizon defaults to 55% of the height and
  goes to 70%, the rows of trees thinning to fit below the fields.
- **Cast:** geese drawn properly, as small Canada geese (a long level neck, black
  with a white chinstrap, a brown body with a cream belly and a white rump
  patch, black flight feathers, a wing of arm and hand with fingered primaries, a darker far wing;
  the downstroke a full sweep, the upstroke with the wrist folded; a
  near-silhouette against the low sun) in flocks of up to 100: mostly a V
  with unequal arms, sometimes a slanting line or a ragged cluster, each on
  its own curving, banking, climbing and sinking path, the wingbeat rippling
  down the formation a beat behind each goose ahead, spaced a body-length
  and more apart so they read as birds, swaying in their places, far flocks
  small and pale; several flocks can be crossing at once (a second often
  follows the first, up to a cap of 4 + flocks-per-hour/15), a flock of six or
  more often has one to three stragglers well behind it, wingbeat a little
  quicker and never quite catching up, and a lone goose crosses now and then; the lead goose drops to the back (offsets ease, so it
  glides round the outside), and the flock glides now and then, the glide
  starting at the leader and running back down each arm. **Each goose is its
  own bird** (`irregularity`, 0..2, default 1; 0 is a drilled V): its own
  wingbeat rate, a few percent either side of the flock's, phase-coupled to
  a beat behind the goose ahead with a strength that comes and goes, so the
  ripple drifts out of step and locks back in (the coupling reads the phases
  at the start of the step, or at 10 fps it lags a third of a beat); short solo
  glides, then a quicker beat to catch up; its place held on a soft,
  overshooting spring with a slow random-walk wander, and its own pitch as it
  rises and sinks in it; the V breathing open and drawn in; jinks that the
  geese behind take up a moment later, smaller each time; gusts jostling the
  tips of the arms most; neighbours overtaking one another, swinging wide to
  pass; a ragged flock pulling itself into a V, the furthest forward leading;
  and **whiffling**: now and then a goose rolls belly-up and side-slips to shed
  height, then rights itself, and sometimes the ones behind follow (`R` sets
  one off). `fit` keeps room for all of it (the widest breath and the most
  straying allowed, `slack`, both fixed when the flock spawns), so no goose
  ever dips behind the hills; squirrels who
  gather fallen apples and acorns in both paws and carry them off the nearest
  edge of the screen (never appearing or vanishing in place: they walk out,
  and walk back in from an edge a few seconds later; some acorns are eaten
  on the spot), and who bolt for an edge if the pointer is fast and near; turkeys that stroll, peck, fan their tails
  (more in Thanksgiving week) and avoid the pointer; cats (§ below); a
  pumpkin-headed scarecrow with a crow that flies off and comes back; and
  fall-colour leaves, apples that tumble, bounce, roll and fade.
- **Cats (owner request):** each one random: coat (ginger, grey, black,
  tuxedo, cream, calico, brown), size, laziness (55–95% of its time asleep),
  and perch (a roof, a hay bale, a porch step, the pumpkin patch, the grass
  under a tree, the warm side of the bonfire after dark). Roof and bale cats
  stay put; the others may stretch and amble to somewhere better now and
  then. They sleep (breathing, drifting z's), loaf, sit, wash a paw, stretch,
  and watch squirrels with great interest, doing nothing about them.
- **The chase (owner request, November 2026):** `catChases` times an hour
  on average (default 10, up to 120 because in real life cats are always at
  it; never in the first 45 s, or the first half-interval if that's
  shorter; 0 turns it off; `S` sets one off),
  the nearest cat not on a roof (one already watching counts double) goes
  after a squirrel in plain view: it crouches low with its tail lashing
  (longer if it was asleep), wiggles, then gallops (bounding, tail
  streaming) a little slower than the squirrel, which drops what it carries
  and flees off the far edge. The cat follows it off the screen, stays out
  8–22 s, strolls back in from the same side to the nearest patch of ground,
  and naps for 2½–6 minutes. One chase at a time; a resize leaves a chase
  alone. Smoke: `a cat chases a squirrel off the screen, comes back, and naps`.
- **The Great Pumpkin:** on a dark night, at random (and always on `G`), the
  most sincere pumpkin wakes (its carving lights), lifts on swirling sparks,
  and climbs over the valley for 28 s until it's a star; the scarecrow turns
  to look; the patch grows a new one later. Says so in a toast, with callouts
  on. `G` by day says it's far too bright.
- **After dark:** windows and lamps glow (a few windows stay dark), a
  bonfire with sparks and people round it, stars and a faint galaxy, a
  shooting star every 25–75 s, the moon's halo.
- **Sky details:** clouds are hundreds of soft blobs heaped into domes on a
  flat, softly fading base and shaded underneath and lit on top (cumulus,
  long low stratus, high cirrus), padded so nothing is cropped and placed
  wholly inside the sky; valley mist lies on the land only, thickest at dawn
  and dusk; the moon's seas are soft patches that run together.
- **Light and depth:** everything is drawn at full daylight colour and washed
  with the hour's light (a horizon haze, then the hour's tint, by
  `source-atop` so only what's drawn is touched). There are two offscreen
  layers. The *land* (hills, fields, village, mist, smoke, bunting, mill) is
  washed first, and only then the things that glow on it (lit windows, lamp
  heads and halos, the bonfire, its sparks and the people round it) are put
  on at full brightness. In front of that is a *fore* layer of everything
  that stands on the ground (trees, apples, animals, the scarecrow, the
  pumpkin, leaves), sorted far to near and washed the same way, so a tree in
  front of a lit window hides it and nothing glows through anything. The sky,
  geese, sunbeams and the Great Pumpkin's glow are on the main canvas around
  them. Clipping is a bug: village trees are planted clear of every building,
  the mill and the road, and drawn in the same depth order as the houses;
  lamp posts and the fire's ring are drawn after the road; a flock's band is
  fitted so its lowest goose, tilt and sway included, stays above the
  highest ridge (a huge flock is flattened to fit); and the front row of
  trees is cut down when a high horizon leaves little room below the
  fields.
- **Autumn colours (owner request):** seven presets (mixed, golden, crimson,
  russet, ember, burgundy, early autumn) or a custom palette of up to eight
  colours, which colours the trees, the leaves, the forested hills and the
  litter on the grass.
- **Settings:** time of day, minutes per day, sun, moon, phase, size, stars,
  clouds, geese (flocks per hour, flock size), the village and each part of
  it, fields, scarecrow, patch, Great Pumpkin, orchard (trees, size, apple
  fall, squirrels, turkeys), cats, squirrel chases, leaves, autumn colours, wind, mist,
  sunbeams, callouts, tap to shake, and (Advanced) the horizon.
- **Callouts:** `host.toast` for the holiday, a notable full moon (once a
  day), the Great Pumpkin, and the keys: `G` wait for the Great Pumpkin, `H`
  call the geese, `W` a gust, `S` a cat goes after a squirrel, `M` what the moon's doing (name, how much is lit,
  sunrise and sunset). Off with the Callouts setting.
- **Input:** a tap shakes the nearest apple tree (apples and leaves fall),
  scares the crow off the scarecrow, or calls a flock from the empty sky.
  Touch can be switched off.
- **Cost:** medium by design, low in practice (4.4% busy on Low, 13% on High
  at 4× throttle). Effects `mist` and `beams` shed on Low. Leaves, apples,
  smoke, sparks and flocks scale with `density`.
- **Why seasonal November:** the fish tank was a placeholder there.
- **The Mac saver's "stroke" (owner report, 2026-11-11):** now and then
  the saver showed "just lines and a spinning windmill with nothing else in
  the right place". Everything that survived is drawn live from vectors
  (the mill, the bunting, the lamp heads, the animals); everything that
  vanished is a baked canvas (the land, the tree, leaf and apple sprites,
  the moon, the geese) or had been placed by a reflow. That is what a
  WebKit view does when its GPU process dies or its canvas surfaces are
  purged (the saver's window is "not visible" to the host, so its page is
  a candidate): every canvas goes blank at once, and nothing in the page is
  told, except through `contextlost`/`contextrestored` on the visible
  canvas where WebKit supports them. Two guards: the `contextrestored`
  event rebakes everything, and every four seconds a probe reads one pixel
  of the land where it is always opaque (below the horizon, and the bottom
  row); both transparent means the bakes are gone, and `recover()` lays
  out again (`resize()`, which keeps the cast in place, resets the moon
  and tone caches, and the smoke test's drill wipes every layer and sees
  it come back within four seconds). The second guard: a web view whose
  frame is not set yet reports a 0 × 0 window; the first layout then
  scaled every sprite by nothing and the next `resize()` reflowed the
  cast by infinity, which is also "nothing in the right place". A window
  under 16 px now gets no layout, no frame and no seed until a real size
  comes, when it is laid out and seeded as on a first start.
