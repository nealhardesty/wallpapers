### 10.51 First Light (`first-light`, owner request, 2026-12-07; **built 2026-12-07**)

The real midnight rolling round the planet, as a slowly turning night-side
globe. On New Year's Eve the midnight line lights each time zone's cities in
champagne gold as it passes, from UTC+14 (Kiritimati, 10:00 UTC on 31
December) to UTC−12 (Baker Island, 12:00 UTC on 1 January): a New Year's
Eve that lasts a whole day. The rest of the year it keeps the same globe
quieter, each zone glowing softly at its own midnight, and counts down to
the next New Year.

**The globe.** An orthographic globe, D device px across (capped at 1100 on
High, 760 on Medium, 480 on Low), baked pixel by pixel into an `ImageData`:
- *Textures, once* (`FirstLightGlobe.build()`): World Clock's Natural Earth
  land as a mask; a painted albedo (biomes by latitude and a few boxes,
  brushed noise, a sea lighter toward the tropics) for the day side and a
  brush-noise layer for the night palette; the coast; the city lights, every
  Natural Earth populated place as a cluster of specks by its size, with
  roads as faint chains between near neighbours, kept to land, and a
  blurred copy at 512 × 256 for their glow; and the time zones (below).
- *Screen tables, per size and tilt* (`layout()`): for each disc pixel the
  point of the Earth under it as a unit vector in the camera's frame, its
  texture rows and coverage at the rim. Worked out a slice at a time inside
  the bake, so a tilt change never stalls a frame.
- *A bake* (`begin()`, `step(ms)`): each pixel is lit by the real sun and
  moon (WorldClockMath), day, a thin twilight band (gold nearest the day,
  blue beyond) and night; at night a painted palette of its own (slate land
  on an ink-blue sea, brighter under the moon, a small moon glint on the
  sea); lights cool silver for zones still waiting and gold for zones rung
  in, a warm wash on their land; limb darkening and a blue rim. Three
  pictures come out of one pass: the globe, the midnight line, and the zone
  striking now. A bake runs in slices of a few ms a frame and crossfades
  over the last; it is redone when the globe has turned half a pixel at the
  rim, when the striking zone changes, or every 20 s.
- *Looks* (V): **painted** (the above) and **enamel**, an heirloom globe:
  lapis seas, dark enamel land, gold coasts and a 15° graticule under a lamp
  from the upper left, the zones rung in gilded.
- Over it, per frame and cheap: the starfield and Milky Way (baked per
  size), the atmosphere's rim and an eclipse-thin ring of sunlight on the
  sun's side (sprites), the line's glow and halo (downscaled copies of the
  line picture, the `bloom` effect), the striking zone's glow, rings and
  rising sparks (pooled motes, baked sprites), glints over the cities
  already in the new year, labels, the corner and the card.

**The time zones.** `first-light-data.js` is generated from Natural Earth's
1:10m time zones (`make first-light-data`). Their shapes are right but
their offsets are a decade old, so each polygon's cells take the IANA zone
of the nearest anchor city inside it (World Clock's cities plus about 330
anchors in the generator), and the wallpaper asks `Intl` for that zone's
offset on the night in question; polygons without an anchor (the open sea,
Antarctica) keep Natural Earth's fixed offset. Zones that behave alike
from 2025 to 2032 are merged, except that two World Clock cities' zones
never merge with each other: whether zones agree depends on the tz data of
the machine that made the file, and CI's Node 22 split America/Edmonton
from America/Denver (Alberta's 2027), so a merged pair answered wrongly for
one of the two cities. 84 names (a zone's letter is base 64 then
punctuation, up to 90), 38 distinct offsets on 1 January 2027, including +13:45 (the Chathams in their summer), +10:30, +9:30, +8:45,
+5:45, +5:30, +4:30, +3:30, −3:30 and −9:30. A 1440 × 720 grid of a
quarter degree, run-length coded, 94 KB with the places. Every World Clock
city is checked to sit in a zone that keeps its New Year (unit test). For
the bake, each cell holds its offset in quarter hours and the least and
greatest among its neighbours, so the midnight line is "a cell that has
struck next to one that hasn't, within six hours of each other" (the date
line, 24 hours apart, never draws).

**Time** (`FirstLightLogic`, pure, unit-tested in
`tools/tests/first-light.test.mjs`): `newYearIn(zone, year)` is the moment a zone
reads 00:00 on 1 January (no zone changes its clocks that night; tested);
`strikes(year)` lists each distinct offset in order, +14 first and −12 last,
26 hours apart; `season(ms)` keeps the New Year from a day before the first
strike to half a day after the last (62 hours), else the ordinary year,
which counts to the next. Everything reads `host.now()`, so
`?date=2026-12-31T10:59:50Z` shows Kiritimati striking. **Preview** (D, or
the setting) plays the New Year sped up on any date, from a minute before
first light to an hour after the last zone and round again, at an hour every
6, 15 or 40 seconds.

**The camera** looks at the midnight meridian (15° west an hour) 14° ahead,
so the next zone to strike is near the front and the one just rung in still
in view. *Seen From* is auto (the camera's latitude follows where the people
are within about 30° of the meridian, weighted by the square root of each
city's size: south for New Zealand and Australia, north over Asia, Europe
and North America), or fixed north, level or south. A drag turns the globe;
six seconds after it lets go it eases back. `onScroll` pans it ±12°.

**The close view** (*View*, Z; owner request, 2026-12-08: "zoomed in"). The
globe much bigger than the screen (R = the larger of 1.04 × its width and
0.9 × its height, × *Size*, which zooms), its limb a curved horizon across
the top (17% down, 20% upright), as the Earth seen from low orbit; the
atmosphere is a thin blue band painted into the sky along it, so the rim
and dawn sprites aren't drawn. The camera looks at a place `{ lon, lat }`
from below it, low enough (the place's latitude less asin of its height
over the globe's centre) that the place sits centre stage, 60% down, its
horizon to the north. The place (`FirstLightLogic.follow`, pure, tested):
each zone's people, the middle of its cities weighed by the square root of
their sizes (latitude × 0.9, kept to 40°S–50°N; with none listed, its
offset's meridian). It lingers 45 s over the zone that has just struck,
glides to the next over 75 s (smootherstep; at most a quarter and a half
of the gap), then drifts west with the midnight from 5° east of the next
zone to right over it as it strikes, so it never jumps: across the whole
night the fastest is about 1.6° a second (São Paulo to St John's). In the
preview the times are real seconds, scaled. *Seen From* fixes the
latitude (north 22°, level 4°, south 26°S) instead of following the
people. Drag, scroll and tap work as on the globe; a drag lets go and
eases back after six seconds.

The bake covers only the screen below the horizon (`layout()` takes a
window as well as a disc: its corner and pixel size in globe radii), at
most 1 M pixels on High, 500 k on Medium, 200 k on Low, and with
`detail` it is drawn finer than the textures: the land from the 2048 ×
1024 mask, bilinear and sharpened to a pixel-wide edge (1:110m coasts,
so smooth curves rather than steps; the enamel's gold coast is that
edge); the brush noise and the day colours bilinear; every city speck
(117 k of them, kept from the lights' build) projected and splatted
where it falls, bilinear, with a glow of its own summed in 4 × 4 cells
and box-blurred twice (the texture's glow at a third), both dimmed as
pixels grow so Low looks the same; and the midnight line crisp along the
zone cells' own edges, each pixel's distance to an edge shared with a
zone across the midnight, about 1.6 px wide. A re-bake follows half a
pixel of turn or tilt; while the camera glides it bakes continuously,
crossfading. Labels show six cities a zone, larger; the countdown and
"Happy New Year" sit in the sky above the horizon; motes are 1.3× and only
cities on screen ring and spark. Benched at China's midnight 4.6% busy on
Low, 9.7% on Medium, 15.4% on High; mid-glide 7.7%, 11.4%, 20.9%; the
preview 8.1%, 13.6%, 26.1%.

**The celebration.** When a zone strikes: its land and lights flash gold
(rise in 1.2 s, fall over a couple of minutes to the afterglow), rings
spread from its biggest cities, sparks rise from them (× sparkle × density),
and "2027 / HAPPY NEW YEAR, AUCKLAND · WELLINGTON" is set over the globe.
The ten seconds before each zone count down large (the *Countdown*
setting). Zones already in the new year keep a warm glow and twinkle;
zones waiting stay cool silver.

**Words.** The corner: the next zone's cities and the time to their
midnight, and in the New Year how many zones and what share of the world's
people (a rough population table by offset, about 8.2 billion) are in it,
with a progress bar. A tap on a city (through `host.gestures`) shows a
card: its local time, date and offset, and "2027 in 59 m 36 s", "In 2027 ·
rang in 3 hours ago", or on an ordinary day its next midnight and the New
Year. Keys: N (the next zone's card), D (preview), P (a progress toast), L
(names), V (look), Z (the globe or the close view).

**Seasonal.** New Year's Eve and New Year's Day are First Light's, except
22:00 to midnight local, Bokeh Christmas's countdown, and midnight to 01:00,
Ice Lanterns relighting the lake (§4.2, `WP.NEW_YEAR`; §10.52).

**Cost.** Between bakes a frame is a handful of `drawImage`s; when nothing
moves (no flash, no sparks, no drag) it idles to the next second. Bakes are
sliced (≈ 4 ms a frame) and only follow the turn (half a pixel at the rim).
Benched at the busiest moment (China's midnight, `&date=2026-12-31T15:59:58Z`):
3.3% busy on Low, 5.4% on Medium, 10.3% on High at 4× throttle; an ordinary
day 0.3%, 0.3% and 1.0%.

**Not done:** no sound; the line runs on the zone grid at a quarter degree,
so a tiny island zone can look boxy; populations are by offset, not by the
grid; the polar day side is lit but not painted with care (it is rarely in
view at midnight).
