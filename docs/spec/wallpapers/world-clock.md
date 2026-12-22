### 10.3 World clock (owner)

Several timezones, plus the local one. (The clock overlay, §4.9, is a
different thing: one clock and at most one extra zone, drawn over any
wallpaper. Its zone list and `format` could feed this later.)

- **No network, and no location permission:** the local zone comes from
  `Intl.DateTimeFormat().resolvedOptions().timeZone`, and DST comes free
  from `Intl`.
- **Default zones are generic** (local, UTC, New York, London, Tokyo); the
  user edits the list in settings. Nothing personal ships as a default.
- **Look** (suggestion): analog faces, or a world map with the day/night
  terminator sweeping across it. The terminator comes from the sun's
  position, computed in code, with the cities as dots showing their times.
  The coastline would come from Natural Earth (public domain), simplified to
  under ~50 KB.
- **Cost:** redraws once a second, idle in between. Close to free, and a
  showcase for idle frames.

**As built (November 2026):** three views (`view`, key V). **The map**: the
world filling the width, centred on Here (its zone's listed city, else its offset's longitude),
Greenwich, the Pacific or any chosen city (key M), letterboxed into stars on
tall screens; on a phone the home's time is large in the sky above and the
labels sit in the sky on leader lines, leaving the map clear. Four looks
(key L): night lights, atlas (land coloured by latitude), blueprint (a dashed
terminator) and old paper (an engraved, hatched night). The night is a smooth
fade through civil, nautical and astronomical twilight (from the sun's
altitude on a 1° grid, scaled up) or the three bands as polygons; city lights
are a seeded speckle clustered round every listed city, clipped to the land,
each lit by its own sun's depth (past 4° with the bands, a smooth fade from
−2.5° to −10° with the soft night). Three cached layers, built when the map is
first drawn and let go while another view shows: the land (per resize and
look), the night (darkness, hatching, lights and terminator in one canvas,
once a minute) and the base (the background with the map band composed over
it for the centre); they're kept at a capped scale (at most the pixel ratio,
4096 px wide, and ~22 M pixels between them), so a 2560×1440 screen at 2×
holds about 140 MB of canvases instead of 580, and its first frame takes
~390 ms instead of ~690 (headless Chrome). The labels draw at full resolution.
The slow work runs outside the frames: the layers and the night on start,
resize and a settings change, and the minute's rebuild on a timer just past
the minute (a one-pixel read makes the deferred drawing happen there, not
in the next frame's `drawImage`). A frame a second that took 20–100 ms once
a minute read to Auto's governor as too heavy (its p90 over 2 s is just
those two frames), so it stepped down and crossfaded at full rate. The sun's glow sits at the subsolar point, the moon at the
sub-lunar point in its phase (`WorldClockMath.sublunar`, the low-precision
series: within a degree or so of the eclipse of 8 April 2024 in the tests).
Each city is a dot and a card (name, time, the weekday where it isn't home's,
offset, ☀/twilight/☾), laid out greedily round its dot, compact when space
runs out, keeping last time's spot. Tap a city and it's home for the session
(highlighted, the others' weekdays against it) and the map eases round to it;
tap it again to go back. **Faces**: a grid with the column count that gives
the biggest dials; each dial is that city's sky from the sun's altitude
there, with stars at night and a sun or moon at six; classic, modern or
minimal. **The board**: split flaps, a row per city, columns dropped on narrow
screens and re-laid out the second a city rolls into another day (the DAY column) or an offset widens; a digit steps through the digits between, a new board flips in from
blank. Cities are chips per region in the panel (`settingsScripts` loads
world-cities.js for it); custom zones are `Label=Area/City`, placed at a
listed city in that zone (else on the equator at their offset, as a ring),
with any bad one named in the panel's status. `?date=` with `Z` pins a moment
for the smoke checks (the June solstice, the March equinox). Bench (phone, 4×
throttle): 1.6% Low, 1.2% Medium, 1.1% High; the night's rebuild once a minute
is the p95.

**Shape, zoom and an atlas (owner request, November 2026):**
- `mapFit: 'stretch'` pulls the map to the safe area's height (a squeeze on
  screens wider than 2:1): no stars above and below, and no hero time.
- `zoom` (1–8×) makes the map `zoom` screens wide and puts `zoomOn` in the
  middle as far as the map's edges allow: `home` (the Centred-on place or a
  tapped city, at its latitude, `centerLat()`), or the subsolar or sublunar
  point (it follows them a minute at a time). Zoomed, the whole world at
  that scale is too big to cache, so the land and night layers are the
  screen's size, drawn for the view through `eachCopy()` (once per copy of
  the world on screen, so the antimeridian wraps) and redrawn when the view
  moves; the centre jumps instead of easing, Android's swipes don't pan it,
  and only the cities in view get cards. Line widths grow with √zoom.
- `borders` (1:50m land boundaries, disputed ones dashed) and `provinces`
  (1:10m first-level lines for the US, Canada, Japan, Australia, Germany,
  France's and Italy's and Spain's regions, Poland, Portugal, Austria,
  Switzerland, the Netherlands, Sweden, Norway, Czechia, and Britain's
  nations and English regions), clipped to the 1:110m land, are in the land
  layer. `placeLabels`: `largest` (each country's largest city) or `major`
  (and all over 3 million), from `world-atlas.js`: biggest first, right of
  the dot else left, skipping any that overlap or sit on a clock city;
  capitals bold; laid out again only when the view changes.
- `world-atlas.js` (~100 KB) is generated by `make world-atlas`
  (`tools/world-atlas.mjs`, Natural Earth v5.1.2, simplified to 0.05°).
  Smoke: `stretched, zoomed on home, the sun or the moon; borders, provinces
  and city names`.
