### 10.28 The Last Bulb on the Strand (`last-bulb`, owner request, November 2026)

The second of the owner's four Christmas wallpapers. A strand of old C9
bulbs hangs in shallow swags from brass cup hooks along a picture rail at
the top of the wall, every bulb pooling its colour on the wall below. The
last one, on the tail where the wire drops off the final hook, is loose.
Subtle on purpose: almost nothing moves, and when something does it's small.

- **The last bulb** (a script of `[power, seconds]` steps, `LastBulbLogic`):
  dark; every `tryEvery` minutes or so it makes contact twice, briefly
  (35–100 ms, about a third of a second apart, the second sometimes weaker)
  and then either holds and lights, or (`stubborn`, 35%) doesn't, now and
  then with a feeble third, and tries again within the minute. Lit, it
  stays about `staysLit` minutes, dipping for a moment now and then (it's
  still loose), and goes out with one last flutter.
- **The filament:** power doesn't switch the light; a tungsten filament
  heats in ~40 ms and cools in ~110 (an exact exponential per frame, so any
  frame rate gives the same curve), and its light goes as temperature^2.4.
  So a flick is a soft blink that never reaches full brightness, and a warm
  or cooling filament glows orange (an "ember" sprite over the dark bulb).
- **Christmas Eve** from 5 pm, and all Christmas Day (`christmasEve`, on by
  default): it lights first time, and stays lit. No outages either.
- **The whole strand goes out** (`outages`: rare ≈ every 25 min, sometimes
  ≈ 8): a stutter, then dark for a few seconds; then someone off screen
  twists the last bulb (it jiggles on its socket, the tail swings), and the
  strand flickers twice and comes back: with the last bulb, for once, on.
- **Drafts** (`draft`): a pulse that travels along the strand, swinging
  each bulb on its socket (a damped spring) and the tail like a pendulum.
  None come by themselves under reduced motion (D still sends one).
- **Touch:** tap a bulb to jiggle it; tap the last one and it may take
  (85%), or, lit, may work loose (40%) or just dip. During an outage, a tap
  on it is the twist.
- **The art** (`last-bulb-art.js`): painted ceramic or clear ribbed glass
  (the filament and its lead wires showing), a green socket, a brass base,
  a twisted-pair wire with its shadow, the end plug dangling past the last
  socket, and a kraft-paper tag tied to the last hook that says "jiggle".
  The wall is old plaster, knotty pine, brick or green striped wallpaper,
  painted at full light and multiplied by a light map (the room's ambient,
  `roomLight`, plus a pool of each bulb's colour), so a red bulb reddens
  cream plaster and barely shows on green paper.
- **Colours:** vintage (red, green, blue, orange, gold), warm white,
  red-green, blue-white, candy cane, all red, all blue, pastels, or the
  user's own; the last bulb takes its place in the pattern or a colour of
  its own (the one replacement from a different box). Its end, left or right.
- **The strand, every way (owner request, 2026-11-11: "more options…
  maybe a strand that wraps around the entire border… configurable is
  key"; configVersion 2).** The layout is now a path of cup hooks
  (`LastBulbLogic.layout`: corners, hooks every `hookEvery` bulbs along
  each run, the corners always; swags between hooks drooping by their
  horizontal span, so a vertical run hangs straight; a bulb every
  `spacing` widths along the wire, each with its fraction `u` along the
  strand for the draft's pulse; the lead-in bulbs off the screen dropped).
  Routes (`route`, key N): along the picture rail (`rows` 1–5 snakes it
  back and forth down the wall, dropping down one side then the other, the
  end always on the chosen side), round the whole border (up one side,
  along the rail, down the other, back along the bottom above
  `host.insets.bottom`), or an arch over a doorway (up, across, down, the
  end part-way down the far side). Hooks off the rail screw into a little
  plate on the wall. Bulbs (`shape`): C9, a round G40 globe, or a C6 at
  two thirds (the glass centre per shape, `centreOf`, so the light pools
  and taps land right); glass painted, clear or frosted (milky, the colour
  softened); `glow` scales the light's reach; a pine garland (`garland`)
  is drawn into the wall along every swag (sprigs of needles in two
  greens, a berry here and there), so the bulbs light it with the wall;
  two more walls, painted white and charcoal; the tag's text is a setting.
  **Twinkle bulbs** (`twinklers`, 0–6): the old bimetal blinkers, spread
  along the strand (`twinklers()`), each on its own slot clock (on a
  second or three, off a blink), its filament answering as the last
  bulb's does; each has the wall round it baked lit by everyone but
  itself, drawn over the lit wall by how dark it is, and a blink redraws
  only that rect (the corner mechanism, generalised to a list of rects);
  between blinks the stage idles as before.
- **Cost:** see §4.8. Bench (phone, 4× throttle): 0.4% Low, ~8.5% Medium.
  Smoke: frame one is lit with the last bulb dark; no frames while still;
  L gives exactly two flicks then light, redrawing only the corner; O puts
  the strand out and the twist brings it back with the last bulb on; a tap
  on it jiggles it; on Christmas Eve, even at 90% stubborn, it lights and
  isn't due to go out; round the border with two twinklers, bulbs by every
  edge and a blink that redraws only its rect. Unit: palettes, the attempt
  scripts (always two flicks), playback, the filament (frame-rate
  independent, heats faster than it cools, a flick is a soft blink), the
  layout (swags, the tail, mirroring; rows, the border, the arch, hooks as
  asked, no bulb under the tail), the twinklers, Christmas Eve's hours.
- **Seasonal:** December's list (§4.2).
