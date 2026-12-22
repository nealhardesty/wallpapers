### 10.34 Ice Patrol (`ice-patrol`, owner request, 2026-11-14)

The owner's brief: a never-ending flight over an ice planet, from the
pilot's seat of a snow speeder, the cockpit in view; hills, mountains and
plains of snow; realism, not pixel art; falling snow on and off; night and
day; a realistic cockpit with a realistic flight radar. The reference was a
"night drive over an ice world" ambience video.

**It is our own ice world.** No film's names, craft, props, lettering or
panel layouts: the speeder, its panel and the planet (a low sun, two moons)
are drawn from nothing but the brief, so the repo's "art drawn in code,
nothing that isn't ours" rule (§1) holds. The cockpit (below) takes only
the general shape the owner asked for: two struts over the pilot's head, a
console with swept wings. Every instrument, label and mark on it is ours. The catalog name is one string if the owner wants
another.

**The first wallpaper on WebGL.** Lit, shadowed snow to the horizon is a
GPU's work: on a 2D canvas it would be `putImageData` every frame, which
§4.8 forbids, or a few hundred flat polygons, which isn't realism. WebGL 1
shaders (they run unchanged on a WebGL 2 context), no extensions, no
libraries. Where there is no WebGL at all the same flight is drawn as
ridgelines on a 2D canvas (below).

- **The world (`IceLogic`, pure, unit-tested).** Two tileable 512² noise
  fields baked at start-up (about 100 ms): `a`, soft fractal noise, and
  `b`, ridged and domain-warped. The terrain is six looks at them, each at
  its own scale and turned its own way so the tiles never line up: a biome
  map (26 km a tile) that says plain, hills or mountains; mountain chains
  (9 km, up to 1150 m) with gullies and spurs (2.3 km); hills; rolls;
  drifts. `terrain.height(x, z)` is that formula in JavaScript, for the
  autopilot, the wingmen, the beacons and the radar.
- **The same formula in the shaders.** The fields go up as textures (height
  in 16 bits across two bytes, slopes beside it; the ridged field's slopes
  in a 16-bit texture of their own, because eight bits shade a sun-grazed
  mountainside in steps), every mip averaged from the floats. The vertex
  shader reads heights; the fragment shader reads slopes, so the light on a
  far mountain keeps its creases however coarse the grid under it. The
  shader's constants are written from `IceLogic.SHAPE`, and a unit test
  checks they are.
- **The ground's grid.** Nine square grids centred on the pilot, each twice
  as coarse as the one inside it (3 m between vertices underfoot, 768 m at
  the rim, 24 to 37 km out by tier), one vertex buffer drawn nine times.
  Towards its rim each grid's odd vertices slide onto their even neighbours
  and its texture reads blur one mip, so it meets the next grid exactly;
  the coarser grid discards what the finer one covers.
- **Camera-relative everything.** World coordinates only exist in
  JavaScript doubles. The shaders get positions from the camera and, for
  each layer, where the camera sits in its tile, so an endless flight
  never runs out of float precision (a test flies 3 × 10⁹ m from home).
- **Snow that looks like snow.** Sunlight plus blue sky fill (shadows on
  snow are blue), the bright horizon lighting the slopes that face it, a
  sheen off the crust, single crystals glittering close by, wind-carved
  ridges along the prevailing wind, blue ice where the flats are scoured,
  rock where it is too steep for snow to hold. Shadows are marched through
  a blurred copy of the big shapes (ten steps on High, six on Medium, none
  on Low); cloud shadows cross the plains. Small tiles repeat, and from
  afar that shows as a lattice, so the fine layers fade with distance.
- **The sky** is one function the fog shares, so the land fades into the
  sky it is under: a low polar sun (34° at most: long shadows all day),
  dawn and dusk bands, clouds, about 5,000 stars and a galaxy's band, two
  moons that are lit balls (their phase is whatever the sun makes it), an
  aurora, and in ice-crystal air a 22° halo with sun dogs.
- **Weather** (`weatherStep`): fronts come and go on their own, or the
  panel fixes clear, flurries, snow or blizzard. Snow thickens the air
  (26 km of view down to 420 m), greys the sky, takes the sun, and fills a
  64 m box about the pilot with up to 9,000 flakes, each drawn as the
  streak it travels while the eye's shutter is open; the box wraps, so it
  costs no CPU. At speed they pour out of a point ahead.
- **Night.** The big moon is the lamp (and casts the shadows); the landing
  lamps throw a pool on the snow ahead and light the flakes; far beacons
  blink red and stations show a row of windows.
- **The flight** (`flightStep`, pure): a slow wander, bent away from
  anything it couldn't comfortably climb, and by turns drawn to the
  mountains and out over the plain. It holds its clearance over what it is
  about to cross, climbs smartly and sinks gently, and banks into its
  turns. Sub-stepped at 1/60 s from elapsed time: the same ground at 10
  fps as at 120.
- **Wingmen** (0 to 3) hold slots off a heading that trails ours, so they
  swing wide in a turn, and each rides its own ground. Engines glow; nav
  lights and a strobe after dark.
- **The air** (`IceLogic.bob`, 2026-11-15, owner: "tone it down when
  there's no wind ... mute it completely for level flight"). What moves the
  view and the airframe apart from flying: in still air a slow float (a
  thirtieth of a degree, a breath every nine seconds; it was a twelfth of a
  degree of jitter), in wind a buffet that grows with the snow and comes in
  gusts (a quarter of a degree in a blizzard). `turbulence` (0 to 2, 1 by
  default) scales all of it, and at 0 the flight is dead level in any
  weather; banking and terrain-following are flight, and stay. A function
  of the time alone, so it is the same at any frame rate; reduced motion
  is 0.
- **The cockpit** (`IceCockpit`, 2D, over the view; rebuilt 2026-11-15,
  owner: "two columns ... you don't see a root as it's swept back behind
  you ... the controls are spread over a trapezoid half, also swept back
  ... buttons, additional gauges and switches that don't necessarily
  contribute (but perhaps sometimes switch)"). A two-seat skimmer's front
  seat, of our own detailing: dark, flat-panelled, angular.
  - *Canopy:* two heavy struts stand on the dash and lean in over the
    pilot's head, wider as they come back, and leave the picture at the
    top: no roof, no root. Three long faces each (one catches the day),
    jointed and riveted, a ribbed hose clipped along the shadowed face, a
    hydraulic ram bracing each off the sill. Rime in the corners of the
    glass always, more when it snows; a low sun finds the scratches; by
    night the instruments stand faintly in the windscreen.
  - *Console:* a hooded centre console with a brow (heading tape, two
    warning lamps, two bays of fat rockers), and wings that fall away to
    both sides under louvred walls, their panels sheared as panels angled
    to the pilot are. The yoke's two grips rise either side of the centre
    screen, on a canvas of their own moved by CSS: over with the turn,
    back with the climb, further with a hand on the stick. No hands: they
    did not look good enough.
  - *Three canvases:* the frame (repainted when the light outside moves a
    step, frost creeps a notch or a low sun arrives), the grips, and the
    gauges: fifteen times a second (eight on Low), **each instrument only
    when what it shows has changed** (`region`: a signature per
    instrument). Lamp halos are one sprite a colour; night's glow on the
    metal is baked into the frame.
  - **Terrain scan** (`scanCell`; it was a sweeping radar until the owner
    said "in the technology of this world, we wouldn't need the sweep, just
    a static scan of the terrain"). The centre screen shows the real ground
    all round the craft at once: relief lit from the north-west, elevation
    bands and a contour every fiftieth of the range, and whatever stands
    above our own height in a warning ink (amber, then red). The map is an
    offscreen canvas, a pixel a cell (144 a side, 80 on Low), north-up; it
    scrolls by whole cells as the craft moves and only the cells that came
    into view are scanned, plus four rows a tick (two on Low) so the
    warning ink keeps up. The screen turns it nose-up and slides it under
    the craft, so it moves smoothly between. Range rings, a nose line, a
    riding N, the craft in white; wingmen as carets, beacons and stations
    as red blips with the nearest named. `R` rescans at the new range.
  - **Attitude ball**, **heading tape**, and a **terrain-following scope**:
    the ground the autopilot is about to cross, side on, with PULL UP when
    it is working hard. A throttle ladder beside the scan.
  - On wide screens, the wings: airspeed, caution lamps (AP, LAMP, HEAT,
    ICE, TERR, WIND), the hour and the cold, and height and climb bars.
    All of it reads the world.
  - **The rest keeps house** (`IceLogic.greebles`: the time, a seed and the
    flight's state in; no memory). Seventeen switches: six follow the craft
    (autopilot, lamps, de-ice, panel lights, heater, boost: take the stick
    and AP drops; night throws PNL), eleven are thrown now and then, each
    on its own period (one somewhere every twenty seconds or so), and a
    rocker's window lights as it goes over. Twelve lamps steady, dark,
    blinking or flickering. The engine-load needle follows throttle and
    climb and never quite rests; three ladders creep over minutes (the
    cells' heat rises with the load). WARN blinks in rough air (snow over
    0.8) or a bank past 0.5 rad, and clears; MAN is a hand on the stick. On
    Low and under reduced motion the lamps hold, the needle rests and a
    switch is thrown an eighth as often.
- **Views:** canopy and panel, panel only, or none. `onScroll` turns the
  head with Android's pages. The panel has three sizes (`panelSize`: full,
  small ×0.68, extra small ×0.48): everything on it is drawn in shares of
  its height, so a smaller one is the same console lower down under more
  glass, the struts standing out on its sills. The wings' instruments
  appear where the screen is wide enough; spare wing is vented plate. An
  upright phone gets the centre console alone, its speed in the scan's
  corner.
  - The old cockpit (padded coaming, roof bow, round sweeping radar) is
    gone, not kept as a style: it shared no drawing code with this one.
- **By hand** (2026-11-15; `IceLogic.pilotStep`, `PILOT`). `W A S D` or the
  arrows turn (0.42 rad/s, banking to 0.85 rad), climb and dive; `Q`/`E`
  are the throttle (×0.45 to ×2.2, to 220 m/s at most: the dial's end); a
  drag is a stick centred where it began (setting `touch`). The hand
  never holds the height: it moves the *clearance the autopilot keeps*
  (8 to 420 m above the snow), so the look-ahead climb and the hard floor
  still apply, and **it cannot reach the ground**. When the ground ahead
  wants more than 0.6 s of full climb, the steering blends back to the
  autopilot's turn for lower ground (wholly, at 1.5 s). Five seconds
  with no key or finger down and the autopilot has it: the turn eases to
  its wander, the height sinks to the setting, the throttle returns to
  cruise. The scope reads `TF MAN` meanwhile. Nothing is saved.
  - Held keys need a key-up, which declared keys (§4.5) don't carry. With
    focus in the stage, the manager's own `keydown`/`keyup` hold a key
    (dropped on blur). A press forwarded by the player arrives only
    through the catalog (`nudge`): it counts for 0.6 s, longer than a
    keyboard's repeat delay, so a held key stays held either way.
  - `Ctrl` and `Shift` are not used: Ctrl+W closes the tab.
- **Keys:** flying as above; `X` weather (it was `W` in 0.18.0), `T`
  time of day, `V` view, `R` radar range.

**Cost, and a second governor.** The main thread steers (a few dozen
height lookups a frame), rescans a few rows of the terrain map (about
1,700 lookups a tick; a whole map, 62,000, only at the start and on `R`)
and repaints the instruments that changed.
The GPU does the rest, and the stage's governor (§4.8) can't see it: it
times the page's own callbacks. So the wallpaper watches its own frames:
when they arrive late for 2.5 s it gives up its shadows, then pixels
(render scale 0.75, 0.55, 0.4 of the tier's), remembers the step under
`host.storage` and tries one better each start. A software renderer
(SwiftShader, llvmpipe: a VM, headless Chrome) starts at the lightest step.

- Tiers: grid 96/64/48 cells a side, flakes × density, `shadows` and
  `sparkle` (medium) declared in the catalog; shadows are compiled out of
  the shader when shed, after fading.
- A lost context (`webglcontextlost`) is rebuilt; the cockpit repaints
  (a GPU restart blanks 2D canvases too).
- **No WebGL:** the flight, sky gradient and terrain as 34 ridgelines per
  frame on a 2D canvas, each a slice of the real `height`, under the same
  cockpit. Flat, but alive, and what the smoke test times.

**Tests.** Unit (`tools/tests/ice-patrol.test.mjs`): the fields tile and repeat
from a seed; the bytes decode to the floats; terrain is continuous with
both plains and mountains; the flight covers the same ground at 10, 30, 60
and 120 fps and never comes within 4 m of the snow at any speed, height or
frame rate; by hand, the stick turns, climbs and is given back at five
seconds, and fifteen minutes of diving flat out at whatever is there never
comes within 4 m either; the sun, the moons and the light by the hour; weather comes
and goes; the air's bob (nothing at 0, still air far below wind, linear in
the setting, the same at any frame rate); the scan's relief and contours;
the switches (repeatable from a seed, thrown now and then, held when calm,
wired to the craft); the schema's options match the code's.
Smoke: in the air on frame one with wingmen, lights, the scan's map whole
and centred on the craft, and live gauges; the 2D fallback at the same speed on Low as High, and flown there by
held keys and a forwarded press until let go; night
lights the lamps and the stars; a blizzard closes in and buffets the view,
and not at all with Turbulence at 0, taken live; the keys step and
save; a phone's panel fits above the gesture bar.

**Not built:** terrain as a height-field ray march (dearer per pixel,
and software renderers crawl); sound; spray off the snow behind the
wingmen; putting it in Seasonal's winter months (the owner's call).
