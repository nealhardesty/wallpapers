### 10.26 Orrery (`orrery`, from §10.5, November 2026)

The solar system as it is right now (from `host.now()`), or in time-lapse,
computed in code with no network: Standish's Keplerian elements (JPL;
Table 1 for 1800–2050, Tables 2a/2b outside it), Kepler's equation by
Newton, the Moon from a short Meeus series, Jupiter's four on circular
orbits, the IAU zodiac and the seasons (`OrreryMath`,
`tools/tests/orrery.test.mjs`).

**As built (November 2026):**

- **Files:** `orrery-math.js` (the sky), `orrery-art.js` (every baked sprite
  and layer: shaded planets lit from +x and turned to the Sun, the corona and
  its streamers, ivory and brass balls, toothed gear wheels in three metals,
  the starfield with its Milky Way, parchment and night paper, the study and
  the walnut plinth), `orrery-looks.js` (the three looks), `orrery.js` (the
  manager: time, the scale, the camera, the scene, cards, keys, idling).
- **Geometry:** positions are J2000 heliocentric AU. A radial scale maps
  them to plane units and leaves every direction alone, so an opposition is
  a straight line through the Sun at any scale: `compressed` (r ∝ a^0.45,
  all eight fit), `true` (linear; the inner planets disappear into the
  Sun's glare, which is the point), `inner` (r^0.6 out to 3.35 AU, Mercury
  to the belt). Brass adds a hub offset so the gear train has room. The
  planets' sizes are exaggerated (∝ radius^0.38 × `planetSize`). Pluto
  (`showPluto`) is off by default and never at the inner scale; JPL's page has
  dropped it, so its elements come from an earlier edition.
- **Camera:** `top` (ecliptic north up, the equinox to the right) or
  `tilted`: perspective from 25° above the plane (50° on a tall screen),
  drifting 1.2°/s with `drift`, dragged by hand (azimuth and elevation,
  8°–90°), nudged by Android's home-screen scroll. Both fit the outermost
  ring to the safe area's short side, above `host.insets.bottom` (and the
  brass plinth). Flat things lying on the plane (ring lettering, gears) are
  drawn through the local affine of the projection, so they lie down in the
  tilted view and turn upright where they'd read upside down.
- **The looks** (`look`, key L): *space*: stars, a baked corona with two
  counter-turning streamer sprites, planets with night sides and polar-view
  bands, Saturn's and Uranus's rings in their real orientation (from the IAU
  poles, split behind and in front of the ball), halos (`glow`), comet-like
  trails, the belt. *brass*: an engraved brass zodiac ring with glyphs and
  degree ticks, a brass Sun on its pillar, four concentric wheels (bronze,
  brass, steel) each turning with its planet's arm and three pinions meshing
  the other way, arms from the hub at stepped heights with posts up to ivory
  balls, counterweights, the Moon on its own small arm, wire rings, a walnut
  plinth. *chart*: ink on parchment or night (`chartPalette`), a ruled
  border, a glyph legend where there's room, 1° ticks, the constellations
  lettered round the ring, ♈︎ at the J2000 equinox, planets as half-hatched
  circles with their glyphs and a red R when retrograde, the Moon in its
  phase, and lines of sight from the Earth to each planet and on to where it
  sits on the ring. The legend is drawn with the overlay, so it follows the
  ring, and says "From above the ecliptic" only from above. In the
  compressed and inner scales a line of sight bends at the planet: the
  radial scale keeps every direction from the Sun true, but it can't keep
  the Earth, the planet and the sky point in line too (only `true` can), so
  the solid line runs Earth → planet and the dotted one planet → its true
  place on the ring.
- **The zodiac** (`zodiac`): the thirteen IAU constellations the ecliptic
  crosses (Ophiuchus included), or the twelve equal tropical signs, whose
  boundaries are drawn 1.397°/century back from the J2000 frame. Cards name
  the constellation, and the sign too when signs are chosen.
- **The belt:** a seeded pool of 1500 main-belt rocks (Kirkwood gaps
  empty, each at its own Kepler rate, a little eccentric and inclined) and
  340 Trojans librating round Jupiter's L4 and L5; drawn count = pool ×
  density, eased in and out, half again as bright at the inner scale, where
  it's spread over the screen. With `belt` shed (Low) a faint band (a
  stipple on the chart) stands in.
- **Time** (`speed`, keys `=`/`+`, `-`, `0`): live, 1 h, 1 day, 1 week,
  1 month or 1 year a second, from the date on screen; `0` goes back to now
  and live. A toast names the speed and date. Clamped to 1000–2999 (within
  the long table's span, in four-digit years); at the end it holds, with a
  toast. The readout: "1 day/s · 12 Mar 2031 · March equinox in 8 days"
  (named by month, not season, since spring in the north is autumn in the
  south; · approximate outside 1800–2050), the Moon's phase
  (drawn) and constellation, and which planets are retrograde.
- **Cards:** tap a planet, the Moon, one of Jupiter's four (on a tight
  radius, checked before Jupiter's own) or the Sun: distance from the Sun and
  the Earth in AU and light-minutes, the constellation it's in from here,
  its elongation (evening or morning sky, or too near the Sun), retrograde
  or not, its year; Jupiter's moons and the Moon have their own. A tap on
  empty space closes it; `touch` off ignores taps and drags.
- **The galactic compass (owner request, November 2026):** `galaxyCompass`
  puts a globe in a corner of the safe area (`bottom-right` by default, or
  `off`) whose needle points at Sagittarius A* (RA 266.417°, Dec −29.008°,
  J2000; ecliptic longitude 266.84°, 5.6° south). The direction goes
  through the camera's rotation alone (`orient()`, no perspective): from
  above, longitude λ is at screen angle −λ; tilted, it turns with drags and
  drift, and the far half of the globe's ecliptic circle is dashed (ticks
  every 30°, longer at 0°, show it turning: a bare circle turning about its
  own axis looks still; owner report 2026-11-06), the
  needle dimmer when it points away. Deep space: dark glass; brass: a ringed
  globe on a stand on the plinth, its name engraved there (GALACTIC CORE;
  elsewhere "Galactic Core", the owner's name for it); the chart: a
  paper disc with hatching and degree ticks. It keeps below the readout
  (top left), above the plinth and clear of the chart's legend. A tap gives
  its card: the black hole, 26,700 light-years, its constellation and
  elongation from the Sun. Smoke checks every look × corner.
- **The Milky Way** (`milkyWay`, deep space only): off draws the starfield
  without its band (the stars spread evenly instead).
- **Keys:** `=` `+` faster, `-` slower, `0` now, `L` look, `S` scale, `V`
  top or tilted.
- **Cost:** live and still, one frame a minute (the readout's clock), or
  ~4 fps of corona and belt shimmer in deep space unless motion is reduced,
  the device is on battery (the power policy's reasons) or the effects are
  shed; every look draws from a cached background and a cached plane; a
  drag from above (which turns nothing) asks for no frames. Bench (phone,
  4× throttle): 0.9% Low, 5.3% Medium, 8.4% High (⚡). Smoke: every look and scale draws; Mars at the 2025-01-16 opposition
  on the Earth's ray from the Sun at every scale and view; `=`, `-`, `0` and
  the toast; far dates clamped, flagged and finite; cards; drag; a phone
  and a taskbar inset; the idle and running frame rates.
