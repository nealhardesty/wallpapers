### 10.47 Bokeh Christmas (`bokeh-christmas`, owner request, 2026-12-02; **built 2026-12-02**)

Christmas lights, bokeh only. Every light is a soft disc of colour on a dark
night, and it must be impossible to tell what the picture is. The trick
that makes it a photograph rather than a screensaver of circles: **there
really is a picture.** Each seed builds a hidden scene of strands in
metres, and it is photographed through a thin lens focused just past the
camera, so every bulb is the disc its distance makes it. The eye reads
real structure (rows, sagging curves, clusters, near and far, parallax as
the camera sways) and never the thing itself.

#### 10.47.1 The lens (`bokeh-optics.js`, shared)

Pure functions and one sprite baker, global `BokehOptics`, no DOM until a
Baker bakes. Written to be loaded by other wallpapers too (Lone Tree is
next): list `shared/bokeh-optics.js` first in a catalog entry's
`scripts`.

| Member | What it does |
|---|---|
| `focalPx(focal, W, H)` | px per unit of tan: a world point (X, Y, Z) lands `focalPx · X / Z` from the centre. A full-frame diagonal (43.2 mm) maps to the screen's diagonal, so a 50 mm lens frames like one on any shape of screen |
| `coc(d, lens)`, `cocPx(d, lens, W, H)` | The blur disc's diameter, `c = f²/N · |d − s| / (d (s − f))`, in metres on the sensor or px on screen. `lens = { focus: s, focal: f, fnumber: N }`, metres |
| `discRadius(d, lens, W, H, floor)` | The disc's radius in px, `hypot(c/2, floor)`: never below the floor, smoothly |
| `side(d, focus)` | −1 in front of the focus, +1 behind (which way the rim fringes) |
| `energy(r, rRef, exponent = 1.25, min = 0.05)` | Alpha for a disc of radius r: the same light over more area is dimmer; softened from 1/r², as a bright bulb clips in a real photo |
| `aperture(shape, { rotation, roundness, samples })` | The aperture's outline as unit points (farthest exactly 1): `round`, `hexagon` and `octagon` (blades, sides bowed by `roundness`), `snowflake`, `star`, `tree` (`SHAPES`) |
| `area(points)` | Shoelace area (a unit circle is π) |
| `catsEye(x, y, W, H, amount)` | Optical vignetting: `{ d, angle }`, the second circle's offset (a share of the radius, up to 0.6, growing as distance²·⁸ from the centre) and its direction, toward the centre; `eyeLevel(d)` the nearest of `EYE_STEPS` |
| `falloff(x, y, W, H, amount = 0.35)` | Natural vignetting: brightness by position, 1 at the centre |
| `bucket(r)`, `BUCKETS` | The baked radius for a disc (device px): ×1.18 steps from 6, capped at `BUCKET_MAX` |
| `fringe(hex, side)` | The rim colour: amber in front, teal behind (longitudinal chromatic aberration, which real lenses show magenta and green, warmed here: no pink) |
| `profile(bubble)`, `onionRings(amount)` | The disc's brightness from centre to rim as gradient stops (brighter rim with `bubble`, the "soap bubble"); faint alternating concentric ripples |
| `new Baker({ shape, rotation, roundness, bubble, onion, fringe, halo, make })` | Bakes a sprite once per (colour, size bucket, side, cat's-eye step, direction) and draws it. `halo` (0..1, default 0.5) is the glow past the edge; a sprite's `pad` grows with it, and `draw` allows for it. `draw(ctx, colour, x, y, r, alpha, side, eye)` in device px (composite with `'screen'`, a soft shoulder, as Bokeh Christmas does, or `'lighter'`); `sprite(...)` returns `{ s: { c, R, pad }, rot }`; a missing size is stood in for by the nearest baked one and queued, `pump(ms)` bakes from the queue within a budget, `clear()` drops all. Round discs bake one cat's eye and turn it to face the centre; shaped ones keep their blades upright and bake the cut in twelve directions. `make(w, h)` supplies canvases (a DOM canvas by default; the tests pass a stub) |

A sprite: every band of brightness follows the aperture's own outline,
built from fills of the outline at shrinking scales. A first version filled
a circular gradient and stroked the rim: on a hexagon that lit the corners
and not the sides, and drew a second hexagon inside, which read as the
facets of a cube (supervisor review, 2026-12-02). Now: the outline at full
with an edge softened over a pixel or two (more for the card cut-outs, a
star, a snowflake, a tree, whose edges are softer than blades'); dimmed
inward along the outline to an even heart (`profile`: the rim brightest,
the "soap bubble"); a band of fringe colour just inside the edge; onion
rings as faint circles (they come from the glass); halation, the outline
swelling past the edge, faint; and off axis the cat's-eye circle, its edge
soft so the lemon is smooth. A touch of warm white at the heart, so a red's
heart goes amber, not pink. No `shadowBlur`, `filter` or pixel reads.

#### 10.47.2 The picture (`bokeh-logic.js`)

**Scenes**, laid out by where things fall in the frame (`at(u, v, z)`: a
share across and up, z metres off), so they fit any aspect, with strands
built from catenaries (cosh), helices round cones (a tree's garland, the
far side dimmer through the boughs), spirals round posts (the back hidden),
lines, rings (a lumpy wreath), rectangles, icicle eaves, gables and net
lights over bushes:

| Kind | What's there |
|---|---|
| `porch` | An icicle eave, three posts wrapped, swags on the railing, a wreath, a window, neighbours' gables far off |
| `tree` | A tree so close only its middle is in the frame, two or three far trees, bushes in nets, gables |
| `street` | Festoons strung 2 m over our heads at eight depths, so they climb out of the top as they near; shop windows and planted trees either side |
| `window` | A window frame bigger than the view (only its edges show), a wreath in it, the houses and a tree outside |
| `houses` | Five or six gables and eaves at 9–34 m, a fence of swags in front, a tree |
| `mantel` | Garland swags across a mantel, three candles (they flicker whatever the pattern), a tree off to one side, cropped, a garland over a far doorway |

Often a strand passes right by the lens (0.2–0.4 m): a few huge, faint
discs in a corner. Big structures are cropped by the frame, never framed
whole: proofs showed a whole tree or a whole window reads at once, even
out of focus. For the same reason nothing is iconic: a wreath is a heap of
bulbs (`cluster`), far trees are clusters, porch posts are gone, outlines
have bulbs out (`keep`), and every bulb is a little off its line and its
depth, so no two discs of a strand quite match (the first proofs looked
stamped). Each scene names where the lens rests (`rest`): 2 m for the
porch, the street and the houses, so their lights, 11 to 70 m off, are
small bright discs; 1.2 m for the tree, 3 m looking out of the window, 1 m
at the mantel. One or two strands always pass right by the lens (a fifth to
a third of the rest distance): a few huge, dim discs. A scene is rebuilt at the spacing that gives the bulbs asked
for. Same seed, same place (a hash generator, whatever else ran).

**The controller:** the eight functions of the little box (`steady`,
`slow-fade`, `twinkle`, `chase` (sequential, four channels), `waves` (two
channels in turn), `glow` (slo-glo), `sparkle` (bursts of flashes),
`combination` (each of the seven for 18 s)) plus `random` (each strand its
own). A light's channel is its place on its strand. Every light then goes
through a **filament**: it warms in about a tenth of a second and cools in a
quarter (exact for any dt), and its light goes as heat²·², so nothing snaps.

**Palettes:** Classic C9 (in the order red, green, amber, blue, warm white along a strand, so red and blue are never neighbours, which would overlap as mauve), Warm white, Cool white, Vintage ceramic, Ice,
Candlelight, Evergreen & gold, Fire & ice, and up to five of your own.
Champagne is New Year's alone. A unit test checks no colour anywhere is
pink, rose or magenta.

#### 10.47.3 Focus, motion and the nights

- **At rest** a 50 mm f/0.7 (`blur` scales the f-number) is focused at the
  scene's `rest`, on nothing: the far lights are discs about 4 to 6% of the
  diagonal across, the strands passing the lens three or four times that,
  dim.
- **The floor.** No disc is ever smaller than 1.6% of the screen's diagonal.
  What keeps the picture hidden is mostly the scenes themselves: nothing
  iconic, everything cropped, jittered and gappy. An early porch with a
  clean wreath ring, a window frame and wrapped posts read plainly at the
  closest Almost; without them the peak is rows of dots.
- **Almost** (every `almostMinutes`, R for one now): the focus creeps out
  in log distance toward the scene's median depth over 14 s, hunts back and
  forth there for 4 s as an autofocus does, and backs off over 11 s; at its
  closest it reaches 77% of the way (`focusAt`), and the floor does the rest.
- **A tap** pulls the focus 60% of the way toward the light under the
  finger for six seconds.
- **Exposure.** Discs are drawn with `screen`: a soft shoulder, so where
  they pile up they bloom toward a warm white instead of clipping to a flat
  blot, as a photo's highlights roll off. Each bulb is also dimmed by how
  many discs its own covers at rest (`2.2 / (1 + 0.45 n)`). A disc's
  brightness falls as `(2.2 · floor / r)^0.9` (at least 0.12), so far discs
  are luminous and near ones dim. Faint grain lies over the whole frame (a
  baked tile, one fill).
- **The camera** is hand-held (`drift`): a slow sway of yaw, pitch and a
  breath of roll (the same shift for every disc) and a few centimetres of
  travel (parallax: near discs move more). A drag moves it (the median depth
  follows the finger) and springs back; Android's pages pan it 0.8 m.
- **Somewhere else** (every `sceneMinutes`, N): the discs swell and dim as
  if the focus slid far out, the place changes in the blur, and they come
  back.
- **In front:** snow (out of focus in front, so bigger, very faint and
  fringed warm, falling faster the nearer), rain on the glass (drops lit by the
  lights, sitting, now and then running down), or nothing.
- **The nights** (`festive`, `host.now()`): Christmas Eve from 17:00 and
  Christmas Day, a round aperture becomes a star; from 23:00 on Christmas
  Eve to 01:00 it is **Silent Night** (candlelight, a slow fade at half
  pace, half the sway); the last ten seconds of the year flash once a
  second, and the first ninety of the new one are champagne, with bubbles
  rising in front of the lens.
- **Background:** a deep blue going warm toward the foot (`warmth`), a
  vague dark shape of the place (a porch roof and posts, buildings either
  side, the room's wall round a window, a warm room with a shelf and the
  fire's glow), the lights' own haze, a vignette; all blurred, as nothing
  behind is in focus either. It is kept very dark, so there is black between
  the groups of lights.

#### 10.47.4 Settings, keys, cost, tests

Settings: colours, my colours, controller, pace, how many, brightness;
out of focus, aperture, Almost and how often, hand-held; the hidden picture
(or somewhere new each time) and how often it changes, in front and how
much, the night's warmth, holiday nights, touch; under Optics, blades
turned, colour fringe, onion rings, bright rim, cat's eye. **Keys:** N
somewhere else, P the next function, L the next colours, A the next
aperture, R Almost now.

**Cost** (§4.8): one canvas, a background blit, a sprite per bulb and a grain fill;
2.3% busy on Low, 3.6% on Medium, 7.5% on High at 4× throttle. Steady, on a
tripod and between pulls it sends no frames.

**Tests.** Unit (`tools/tests/bokeh-christmas.test.mjs`, 22, including every scene resting short of its lights with something passing by the lens): the circle of
confusion (zero at focus, its limit at infinity, scaling), the floor at any
focus, projection on three shapes of screen, fringe sides, energy, every
aperture outline (symmetry, bowed blades, turning), the cat's eye, profile
and rings, buckets, the baker's cache, stand-ins and queue (on a stub
canvas), no pink, custom colours, every scene kind deterministic with real
structure and in frame in landscape and portrait, catenaries sag, every
pattern in range, chase, waves, combination, random, the filament at any
frame rate, Almost's timing, and the nights. Smoke: lights on frame one from
a hidden porch; Almost at its closest shrinks the discs, never under the
floor, and backs off; R; a tap pulls the focus; a drag moves the nearest
light more than the farthest and springs back; P, L, A change and save; N
arrives somewhere else; density thins gradually; steady on a tripod sends
no frames and twinkling does; Christmas Eve at 23:30 is Silent Night in
stars (and not with holiday nights off); New Year counts down to champagne.

**Not done:** the scenes have no occlusion beyond a tree's and a post's far
side. Bokeh Christmas joined Seasonal's December rotation on 2026-12-03
(§4.2), placed so its turn falls on New Year's Eve.
