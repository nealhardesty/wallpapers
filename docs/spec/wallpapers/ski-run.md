### 10.39 Fresh Tracks (`ski-run`, owner request, 2026-11-15)

The owner's brief: "the never ending downhill ski. front on, or follow
behind. never ending skiing/boarding downhill. Lots of fresh snow. lots of
realistic'ish trees. Small stunts, half pipes, those kind of things", in the
mood of a calm, cosy downhill game. Answers to our questions: every camera
(behind by default, in front, a high diorama, and a director that cuts at
jumps), a lead and one to three friends with gender and skis-or-board
selectable, other people on the mountain (strangers, a ski school, a
chairlift), smooth like Ice Patrol rather than faceted, denser trees, and
wipeouts now and then, harmless and comic, with a setting.

**It is our own mountain.** No resort, place, brand or person, and nothing
from any game but the mood. Everything is modelled in code.

**The third wallpaper on WebGL** (§10.34 was the first, §10.38 the second), hand-written WebGL
1 that runs unchanged on WebGL 2. It needs one extension, instancing
(`ANGLE_instanced_arrays`, or WebGL 2's own), which is what keeps trees in
their thousands cheap; without WebGL or without that, the 2D fallback runs.

- **The course (`SkiLogic.course`, pure, unit-tested).** z runs down the
  mountain, x across it. The run's centre is a function of z, so it winds
  but never doubles back, and `u = x - centre(z)` is how far across the run
  a thing is. It is stitched from sections picked by a seeded draw (never
  two alike in a row, never two narrow ones, never off the wide lake
  straight into a narrow place, never a hut and a lodge one after the
  other): groomed piste, powder, glade, half-pipe, park, rollers, frozen
  lake, cliff, gully, cat track, hut, grand lodge. Each has a
  length, a half-width, a grade, a drift and a wind; the grade, the drift
  and the width blend from the last section's over the first 40 to 110 m
  (in closed form, so elevation and centre are exact anywhere), and what a
  section builds (a pipe's walls, kickers, rollers, a cliff, pillows, a cat
  track's bank) is windowed to nothing at its ends. `height(x, z)` is the
  one ground: riders ski it and the mesh is sampled from it. The valley's
  sides rise to a crest and sink again before the land runs out (or fall
  away), so the mesh's far edge is never seen. Sections far behind are
  forgotten. Nothing depends on being near zero: a test starts a mountain
  3 × 10⁹ m out.
- **Trees** stand on a jittered 4.5 m grid, thick by the piste and thinning
  up the sides, in clumps and clearings from a noise field, never within
  2.6 m of anywhere a rider may go: the piste, a glade's four lanes, the
  way off a groomer through the woods and back, a lift's line, the hut.
  Beside a run they are small and grow with the gap they stand in, so no
  bough reaches a lane. Spruce, fir, pine, small ones plastered white,
  snags, boulders.
- **Riders (`worldStep`, pure).** Four lines abreast down the piste; the
  lead and each friend have one, and change now and then when well apart.
  A line is a middle and a swing: carved turns no harder than about a g, so
  wide ones are long, rounder the steeper the snow, and shaped as carved
  arcs are (a third harmonic on the sine: longer at the apex, quicker from
  edge to edge). In a glade the line is the slot's lane between the
  trees; in the pipe it is wall to wall, off the lip, a turn in the air and
  back down; in the gully up one bank and the other; on a cat track
  straight, in a tuck. Vertically they follow the snow until it falls away
  faster than a fall, then fly (real gravity) and land: kickers, rollers,
  pillows, the cliff and rails all come out of that. At take-off the air
  time is worked out and a trick that fits is picked (grab, spread eagle,
  shifty, 360, 360 grab, backflip, front flip, 720, cork 720); now and then,
  and only over open snow, it is marked to go wrong, and the landing is a
  tumble, a moment lying there, sitting up, shaking it off and getting up.
  Friends range ahead and behind on a rubber band, wait when the lead is
  down, and all pull up abreast at a hut for five seconds.
- **What moves them (owner, 2026-11-18: "the physics seem off").** Until
  then speed was a number eased towards a target, whatever was underfoot.
  Now a rider's speed along its path is the hill's: gravity down the snow
  actually under it (so up a kicker's ramp costs speed, a roller's back
  gives it, and nothing is made from nothing), less the snow's drag (more
  in powder than on ice) and the air's (less in a tuck). What a rider wants
  is still a pace for the section; all it can do about it is skate from a
  standstill (to about 8 m/s) and scrub with its edges, hardest coming
  across the hill and least in the fall line, and never more than 0.7 g
  (`GRIP`), to give way or to stop as well. So they are slowest down the
  mountain while crossing it and quickest at a turn's apex (it was the
  other way round), they lose speed across the flat lake, and a stop takes
  the room a stop takes. Speed is kept through the air and a landing keeps
  what was along the snow. A line moves across the piste as a body can
  (6 m/s² sideways, and room to stop), and the lean is taken from how hard
  the rider is really turning, so a dodge or a held key leans as a swing
  does. Legs take up 1.2 m/s of the snow falling away before a rider
  leaves it: before, riders skittered airborne over powder 44% of the
  time, unable to steer or slow; now 17%, and the pillows still throw
  them. A spin is going from the lip at near the rate it keeps (a little
  quicker in the middle, as a tuck does) and is round at 92% of the air;
  it used to start from nothing and be fastest at touchdown. In the pipe
  the wall takes speed back: pumped to 10.5 m/s across the flat, slowing
  up the transition by the height climbed, and what is left at the lip
  goes up (3.8 to 6.4 m/s); it used to cross at one speed and be thrown.
  A jump by hand is a crouch of a fifth of a second and 4 m/s of spring
  (it was 5.4 m/s at once). Knees fold over a crest and before a lip
  (`absorb`, `load`), and scrubbing throws spray. A tumble slides further
  where it is steep.
- **The grand lodge (owner, 2026-11-18: "a proper grand lodge, not just a
  hut; huts are cool too").** Its own kind of section, as often as a hut
  (about one in 25 sections each). The building is 27 m by 12 on a stone
  plinth, three floors, a great hall's gable of glass facing the piste,
  dormers, balconies, two chimneys that smoke, and a terrace of tables in
  front with a fire, a string of lamps, ski racks and thirteen people
  about it; lit from inside at night. It stands 24 m off the piste's edge
  on a level pad the ground is eased to (`height` again, so the mesh
  agrees), with no tree in it. The friends draw over to its side of the
  piste and pull up by the steps; whoever has arrived steps out of their
  skis (left standing in the snow), walks up to a table (7.5 s), sits
  over a mug for 16 s, and walks back. They are `afoot` for it: nothing
  else moves them, a tap does not jump. The director shows the whole
  lodge from out on the piste meanwhile; the camera behind stands on the
  piste side and looks at it. Without WebGL it is a flat front of timber,
  snow and glass. They pull in to berths 1.9 m apart dealt by where they
  are across the piste, and walk in lanes, order and seats set by where
  they stand, so no two on foot come within a metre while either walks.
- **How they hold themselves (owner, 2026-11-18, after the release: "the
  rider is always leaning into the wrong direction"; then "all of the
  fixes").** The owner was right: `figure` tipped the body out of every
  turn, and rolled the skis the wrong way against a side-slope (`rz` tips
  +x up; both signs were wrong from the first day, and no test looked).
  Fixed, tested, and then the rest of what the research asked for:
  - *Lean is the force the edges carry.* `force = v² × curvature + g sin α
    sin h` (gravity helps a turn above the fall line and fights it below),
    `tilt = atan2(force, g cos α)`, `press` in g. On a scripted line it is
    read 0.07 s ahead, so the body goes in as the turn begins and not
    after; a dodge or a hand on it adds what was not scripted.
  - *Skis on the snow, legs solved.* Each ski lies on the snow rolled onto
    its edge, the hips sit inside on the tilt's line, and each leg is
    two-bone inverse kinematics: the inside leg comes out short and the
    outside long because that is the geometry. The torso is more upright
    than the legs (55% of the tilt at 0.3 rad, 40% at 0.9), the head level.
  - *Skid.* `skid` is the skis' yaw from their travel: a per-rider steering
    angle (4 to 8° for the friends, 8 to 20° for strangers, by `skill`)
    plus `asin(scrub / edge force)`, tails out, mostly below the fall line
    (median 4.6°, 90th centile 10.7° for the lead on a groomer). Pulling
    up is a hockey stop: the skis come round to 70 to 84° from the fall
    line as speed falls and stay there. Spray is thrown by the skid, and
    the track widens from two lines to a smear with it.
  - *Chest, eyes, hands.* The chest (`face`) turns 64% as far as the skis
    in long turns and 15% in a glade's short ones; the eyes (`gaze`) go to
    where the line is in 0.6 s. Hands forward, poles back beside the skis,
    and a pole plant on the new inside at every edge change, its tip
    staying where it touched the snow.
  - *Boards.* A board is rolled onto its working edge with both boots
    strapped to it. Heel-side is sitting into a chair (hips 0.40 m up at
    0.6 rad, knees at 92°, chest forward of the line); toe-side has long
    legs and hips forward (0.72 m, 129°, back along the line). The weighted
    middle of hips, chest and head lies on the tilt's line either way. A
    regular rider's toes are to the right of travel. Stopped heel-side they
    sit; toe-side they kneel.
  - *No two turns alike.* A turn's length follows the hill and the speed
    (34% shorter above a grade of 0.3 than below 0.2) and wanders ±18% from
    turn to turn by `hash`, with a run of three or four short ones or one
    long one now and then; changed only at an edge change and eased.
  - *Deep snow.* `sink` draws the feet 0.19 to 0.21 m under powder at a
    turn's apex (0.03 m on a groomer) and lets them up 7 cm at each edge
    change; `y` stays on the surface.
  - *Landings.* A landing adds no speed unless the rider really fell on to
    steeper ground (a park landing gains under 0.05 m/s; it was 1.4), and
    none down a pipe. A tumble ends the right way up, eased on to its back.
  - *The camera behind* is anchored on the hips and takes 55% of the swing,
    so it moves half as hard sideways as the rider, and rolls into the turn
    by at most 3°.
  - `make ski-filmstrip` (`tools/ski-filmstrip.mjs`) puts a turn, stop,
    jump, pipe wall, powder or the lodge on one sheet: a row of frames from
    behind, in front, the side or above over plots of the rider's numbers.
    Every part above was checked on those sheets, since this machine cannot
    show it moving.
- **Room for each other.** Everything a rider must give way to (other
  riders' swings, a stopped stranger, the ski school as one, a creature) is
  a stretch across the piste; a rider threads the free stretch it is in or
  the nearest that will do, and holds back behind what is dead ahead. Coming
  up to a narrow place they go in line by the gaps between them. Nobody
  flies off the piste (the air only carries them down it), and no step ends
  with one rider inside another. A rider held up for 4 s by something
  that will not move slips by it; the tests require that never to happen
  (the last of four abreast setting off from a stop waits nearly that).
- **Others.** Strangers ski the open pistes more slowly and stop at the
  side rather than ski what is not for them; a ski school is an instructor
  and five children on the instructor's own tracks; chairs go round each
  lift (people on most of those going up); folk stand on the hut's terrace;
  a hare or a fox crosses well ahead; an eagle turns over the valley.
- **Chairlifts hang clear (owner, 2026-11-18: "occasionally it looks like
  the chairlift is embedded in the ground, or so low the rider would plow
  into it").** Towers stood every 52 m but never on a piste, and a lift
  crosses its run on a long diagonal, so a straight cable could span 300 to
  500 m while the ground rose under it: on six mountains 82 of 224 lifts
  had chairs into the snow somewhere, up to 21 m deep. Now `hang` checks
  every span (both cables, the width of a chair, every 2 m) for the lowest
  feet, 4 m under the cable: 2 m of room off the piste, 5.5 m over it,
  coming down to a little under the snow at a station's platform over its
  last 40 m. Short of that, a tower goes in under the low point if one may
  stand there, else at the piste's edge nearest it (never within 30 m of
  another), else the towers either side grow, half a metre at a time, up
  to 30 m. A lift that still cannot be hung is not built: 211 of the 224
  are, with as many towers as before (median 53 m apart).
- **By hand** (owner, 2026-11-18: "some manual control over the rider; it
  can be on rails, but some control would be great"). Still on its rails:
  the lead keeps its line and gives way as ever, and the hand only bends
  it. The logic takes `input` = { steer, tuck, brake, jump } (`HAND`):
  - *Carve:* `A`/`D`, ←/→ or a drag across move the lead's line across
    (within the piste, or 0.9 m within a lane), eased back four seconds
    after letting go.
  - *Tuck:* `W`, ↑ or a drag up. Straight running (swing to 0.35 m), a
    tuck, and a wish to go 45% faster: about 20 m/s on a groomer where
    it would cruise at 14.7.
  - *Brake:* `S`, ↓ or a drag down. A tap checks speed (to 60% of its
    pace); held for 1.2 s it is a full stop, a hockey stop with the skis
    across the hill, and there it stands while held (the friends wait,
    and nobody counts it as stuck). Let go and it sets off.
  - *Jump:* `J`, Space or a tap, where they may (not in a lane or a narrow
    place, nor on foot). Held, the crouch goes on up to 0.6 s more and the
    spring grows to 1.55 times: 0.8 s of air becomes 1.27. Shift+`J`
    still ends in a heap.
  - *The air is the hand's* when a hand has been on the lead in the last
    four seconds: no trick is picked for it. Steer spins it (7.5 rad/s),
    tuck flips it forward and brake back (6.3 rad/s), a held jump (or a
    tap) grabs. Let go, and it goes on round to the next whole turn and
    stops there (a half turn on a board, which rides away switch). What
    was already held when it left the snow does nothing up there until
    let go. Landed within 0.55 rad of a whole turn (0.6 for a flip) it
    is stomped and called out ("🤘 Backflip 360 grab"); short of that it
    goes down in a heap, or with wipeouts off lands "just about".
  - The first touch of a key or the screen says, once, what the hand can
    do. Nothing is saved. Held keys work as Ice Patrol's do (§10.34); a
    key forwarded by the player counts as held for 0.6 s.
- **Cameras (`cameraStep`, pure):** behind (6.3 m back, 2.5 up), in front
  (9.5 m down the lead's own line, looking back), on high (15 m to the side
  that falls away, 17 up), and the director: follows, cuts to a camera by
  the landing of any jump the lead is about to take, and every 8 to 26 s to
  the front, on high, or a camera left at the piste's edge. Reduced motion:
  no cuts, 0.6× speed, less sway.
- **The view (`SkiRenderer`).** The ground is 61 chunks of 32 m, each a grid
  of 113 columns (1 m apart on the piste, wider up the sides to 700 m; 69
  on Medium and 49 on Low, each a subset of the finest's, so the land is
  the same land) by 32, 16, 8 or 4 rows by distance (16, 8, 4, 4 on Low); every level shares its first and last
  rows, so there are no cracks. Per vertex: normal, how groomed, lake ice,
  how steep, how wooded; the shader adds drifts, ripples and grain from one
  noise texture, corduroy while a pixel is finer than its ridges, rock where
  it is steep, ice, sparkle, and a broad noise for spurs on the far sides.
  Trees are instances of 15 models (six kinds, three levels of detail)
  sorted into batches each frame on the CPU, culled to the view; snow lies
  on each bough by a per-vertex amount the shader breaks into clumps. Riders
  and the lift are posed from parts on a matrix stack and stamped into one
  soup a frame. Shadows are one map (2048 on High, 1024 on Medium) of 130 to
  170 m about the lead. Tracks are ribbons that multiply what is under
  them; spray, smoke, mist and lamp glows are sprites; falling snow is Ice
  Patrol's wrapped box. The sky has the sun, a moon, stars, cloud, two far
  ranges read from the noise and lit by where the sun is, and the valley's
  cloud below the horizon, which is also what distance fades to.
- **Night** is floodlit: the lead wears a head torch; masts every 48 m by groomed runs, the five nearest
  the lead lighting the snow, all of them glowing; the hut's windows too.
- **Cost, and its own watch on the GPU** as §10.34: late frames give up
  shadows, then render scale (0.75, 0.55, 0.4) and far trees; software
  renderers start at the last step. Tiers: tree detail distances and far
  thinning × density, spray and flakes × density, `shadows` and `sparkle`
  (medium). Counted in headless Chrome at 1280×800 (thumb mode, so no GPU
  watch) on a groomer, a glade and a park: Low 60 to 87 thousand triangles
  a frame, Medium 216 to 241, High 383 to 448, in 90 to 110 draw calls on
  every tier. Trees are sorted into their batches every second, third or
  fourth frame (High, Medium, Low), from where the camera was then, and
  drawn from an offset in between; riders more than 30 m off (18 below
  High) are stamped from plainer parts, a quarter of the triangles: posing
  them was most of a frame's main-thread time. `node tools/bench.mjs
  ski-run` on this machine (software GL, 4× throttle, phone viewport,
  2026-11-15): Low 20 fps, 4.8 ms a callback, 45% busy; Medium 27 fps,
  5.1 ms, 99%; High 10.5 fps, 7.9 ms, 99%. Busy there probably includes the software
  rasteriser (not measured apart): both budgets are missed, and the
  numbers mean little until it is run on a GPU, so `bench/results.json` was left alone.
- **No WebGL:** the same world as strips of the real slope from far to
  near in flat colour, trees as triangles, riders as blocks of their kit.
  It is what the smoke test times.

**Tests.** Unit (`tools/tests/ski-run.test.mjs`, 32; chairlifts clear of the
snow on six mountains; a hand on the lead (tuck, a stop, a held jump,
spins stomped and short, a flip with a grab, a board's 180, nothing from a
key held into the jump, five minutes of a restless hand on two mountains); the last thirteen are how
they hold themselves: into the turn and skis on a side-slope, lean against
the force rebuilt from positions and never late, legs and angulation, skid
and its sign, the stop, chest against skis, one pole plant an edge change,
landings, boards on both edges, turn lengths, deep snow, poles carried,
the lodge on six mountains, the camera, a tumble): the course always descends,
is continuous along and across, has every section kind, repeats from a
seed; sections, lifts, the section mix and steepness; 3 × 10⁹ m from home;
trees keep their distance; twenty minutes on each of three mountains with
nobody under the snow, off the piste, within 0.2 m of a trunk or 0.9 m of
anybody else, nobody stuck; jumps land, a sent jump (its crouch, and no
more spring than 4.6 m/s) and a botched one; the hill moves them (down the
mountain 5% quicker at an apex than across, never braking past `GRIP`,
slower off a lake than on to it, a spin 12 to 30% round a fifth of the way
through the air and done before the landing, across a pipe's flat 1.6
times the speed by its lip); the lodge (never beside a hut, a level pad
with no tree in it, the piste untouched, each rider to their own place at
the table and back, the director's shot with the whole party in it); the
same distance at 10, 30, 60 and 120 fps; friends, strangers, the school,
huts; by hand; every camera keeps the lead in the lens; the mesh is the
ground (to 2 cm at its vertices, 30 cm between them on the piste); models;
sky and weather; settings; a cheap-and-clean source check. Smoke: the
first frame; the 2D fallback in real time on Low and High, carved by hand,
a jump sent and one botched, `S` held to a stop, `J` held for a longer
jump and a spin by hand called out, friends 1 to 3, each camera; the lodge (run
on to it, three at the table, their skis in the snow, the director's shot
and the one from behind, and away again); night, snow, fog and the keys; a
phone.

**Not verified.** It has only ever run on a software renderer (headless
Chrome's SwiftShader), a third of a second to a second a frame: smoothness,
frame rate, the GPU watch's thresholds, the tiers' real cost on a phone,
the Mac saver and the Windows host are all unmeasured, and `make bench`
means nothing for it here. A lost context is handled in code and not
exercised. The look was judged from still frames only: that goes for the
2026-11-18 physics too, which was tuned by numbers (speeds and air by
section, before and after) and never watched in motion, for the walk
to the lodge's table, and for how the riders hold themselves, which was
judged on filmstrip sheets. Not seen on any sheet: riding switch, grabs
and spins on a board, a fall, the children, and short turns in a glade
(numbers only). In powder the poles ride nearly level over the snow. Hard
over, the poles still splay a little seen from behind. `bench` not run.

**Not built:** signposts with run names (the signs carry a grade colour
only); slalom gates; a groomer at work at night (one is parked by the hut);
a far-off avalanche; ski-school and stranger tricks; sound; a place in
Seasonal. (Old tracks from earlier skiers are in: three faint lines of
linked turns in ungroomed snow, drawn by the ground's shader.)
