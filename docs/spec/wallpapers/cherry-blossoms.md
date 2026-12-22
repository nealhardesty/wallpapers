### 10.33 Cherry Blossoms, rebuilt (`cherry-blossoms`, owner request, 2026-11-11)

"Cherry blossoms totally doesn't work. Everything just glitches." The old
one was a sky gradient, eight random squiggles for branches and ovals
falling in straight lines, with a radial gradient made per petal per
frame and a colour string built by concatenation (an eight-digit colour
from the picker made it throw every frame). Rebuilt from nothing:

- **The tree** (`CherryLogic.tree`, from a seed): a bough reaches in from
  a top corner (`tree`: one bough, boughs from both corners, branches
  hanging in from the top, or none; `treeSide`), thick at the edge and
  tapering, bending down and out, throwing `branchCount` branches that
  throw twigs; every twig tip and many a joint carries a cluster of
  blossom (`blossoms` sets how thick). Drawn (`CherryArt.tree`) as filled
  outlines: the body, a shaded underside, a line of light along the top,
  lenticels on the thick limbs; the blossom as five-petalled flowers (a
  radial gradient per petal, yellow stamens, a deep centre) in the petal
  palette's tones, with buds. N grows another. (It does not sway: a
  rotated full-screen blit a frame cost more than everything else together
  on a phone, so the tree is still, and the petals do the moving.)
- **Petals** (`CherryLogic.makePetal`, `stepPetal`): most set off from the
  blossom clusters, the rest from above the screen. Each falls at its own
  terminal speed, is carried by the wind at its place (the breeze plus
  eddies, `windAt`), sways, tumbles (`rotationSpeed`) and flutters
  (`flutter`: turns on its long axis, drawn as cos of the turn, never
  edge-on, so it reads as a flake catching the light), nearer ones bigger,
  faster and drawn last. Three shapes (the notched cherry petal, a round
  one, a long one) in each colour, baked once (`CherryArt.petals`) at
  twelve turns and three flutter widths each, so a petal in flight is an
  axis-aligned blit from the atlas: a rotated drawImage per petal cost ten
  times as much. On the grass or the path a
  petal lands and lies flat, drawn once onto a pile layer and forgotten;
  every 150 the pile is washed with the ground's colour, so the oldest
  fade into it. On water it floats off with the wind, bobbing, drifting
  nearer, with a ripple where it landed. `fadeEnabled` fades them out
  above the ground instead.
- **Wind** (`makeWind`, `stepWind`): a breeze from one side that wanders,
  and gusts on top, `gusts` a minute, each rising, blowing and dying away
  over `gustLength` seconds and sometimes turning the wind round; a gust
  usually shakes a flurry of petals loose from the blossom. G calls one.
- **The sky** (`sky`): day, dusk, night (stars, a moon with its halo) or
  by the clock (`skyAt`: night till five, dawn, day, dusk from five,
  night from half past nine, blended, rebuilt as the hour's colours move
  on), with a sun's glow or the moon, and far hills in mist (three
  ridges, sums of slow waves with a little noise, each paler and higher
  than the one before). S moves the sky on.
- **The ground** (`ground`): grass (a green bank with blades at the lip),
  a path (packed earth with stones and a grassy verge), water (the sky's
  colour deepened, streaks of light), or none (petals fall out of the
  bottom). Above `host.insets.bottom`. W moves it on.
- **Touch:** tap the bough to shake it (a flurry from the clusters
  nearest the tap), tap the air for a puff of wind from that side, drag
  to push the air along (the wind follows the finger).
- **Cost:** see §4.8. Two canvases: the still scene (sky, hills, tree)
  behind, painted per resize and never copied again, and the moving one in
  front, cleared each frame for the ground strip (with the pile on it),
  the ripples and one axis-aligned blit per petal; petals × density. A
  resize keeps the petals in the air. Smoke: a bough
  and petals on frame one, landing on the grass, a gust when called, a
  tap's flurry, S and N, afloat on water at night. Unit
  (`tools/tests/cherry-blossoms.test.mjs`): noise, the tree (the corner, the
  taper, the generations, blossom on every twig, depth order, the same
  tree from the same seed, the other styles), the wind (gusts about as
  often as asked, never nothing between), a petal's fall and landing, the
  water, the fade, the sky by the hour with no jumps.
- configVersion 2: `windChance`, `windDuration` and `showBranches` became
  `gusts`, `gustLength` and `tree` (legacy GONE).
