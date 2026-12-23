### 10.30 A Very Small Christmas (`small-christmas`, owner request, November 2026)

The last of the owner's four Christmas wallpapers. A little pixel-art tree
near the bottom of a big dark screen, on a strip of snow, with presents
and a toy train parked on its oval of track. Retro, and cozy.

- **Pixels:** the canvas is the picture at its own resolution (about 320 ×
  200 on a laptop; a pixel is 3 CSS px or more, × `pixelSize`) and CSS
  scales it up pixelated. Drawn a pixel at a time into sprites; ordered
  (Bayer) dithering for the sky's fall toward the horizon and the snow's
  shading. A retro 12 frames a second (`fps`, 6–30).
- **The tree** (`SmallXmasArt.tree`; `treeSize` tiny, small, a bit bigger,
  big or huge, 20 to 84 pixels tall in three to seven tiers; `treeWidth` ×
  0.6–1.8; `lightCount` and `ornamentCount` × the bulbs and the ornament
  pixels): tiers widening downward, lit from the left with a checkered shade
  on the right, a dark edge under each tier, snow on its shoulders, a gold
  garland, pixel ornaments, a star whose arms reach out now and then, a red
  pot. Its bulbs blink: twinkle, chase, alternate, all together or steady
  (`lit()`, a pure function of time, so twinkle is drawn, not rolled), with
  a soft pixel of glow round each lit bulb in full colour. Or `treeStyle:
  'charlie'`, a Charlie Brown tree in pixels: a bent stick with four
  drooping branches and a needle or two, one red ball bowing the top, a
  blanket over the cross it stands in, two or three bulbs and no star.
- **The train:** an engine (wheels in two frames), a tender, a car with a
  present and a caboose with lit windows (`cars`, 0–3 behind the engine).
  Every couple of minutes it toots (smoke puffs from the stack) and goes
  round `laps` times on an oval kept as a table of distance along it, so the
  cars keep their spacing on the bends, easing out of and back into its spot
  behind the tree. Everything on the floor is drawn back to front by where
  it stands, so the train passes behind the tree and in front of the
  presents.
- **Moving house** (`moveMinutes`): the track packs itself away pixel by
  pixel, the tree hops along the floor to somewhere new (squashing a pixel
  as it lands, leaving footprints), the presents and then the train's cars
  hop after it in a line like ducklings, and the track lays itself down
  again round it.
- **The sky:** twinkling stars, a crescent moon, pixel snow, and now and
  then (`sleigh`: sometimes, Christmas Eve only, never) a sleigh and two
  reindeer, the leader's nose red, crossing with a trail of sparkles; on
  Christmas Eve night it comes every couple of minutes. On Christmas Day
  there are three more presents.
- **Palettes:** the full-colour night, or the night mapped by brightness
  onto four-shade screens: pocket (four greens), amber, or four greys (the
  bulbs then blink between the two brightest shades). Optional scanlines.
- **Touch:** tap the tree to jingle it (it shakes, the lights chase fast),
  the train to send it round (or toot), the floor to move the tree there.
  Keys T (train), M (move), L (jingle), S (the sleigh, whatever the setting).
- **Cost:** see §4.8. Bench (phone, 4× throttle): 4.6% Low, 5.3% Medium.
  Smoke: a small canvas, pixelated; about 12 frames a second, still 12 while
  the stage is woken every 10 ms; T once round and parked exactly where it
  was; M packs the track, hops, and lays it; a tap on the floor moves the
  tree there; S flies the sleigh; Christmas Day has six presents. Unit: the
  palettes (exactly four shades, sky darkest, snow lightest, lights still
  blink), the patterns, the oval (its length against Ramanujan's, the way
  round, wrapping), the hops and the new spot, the special days.
- **Seasonal:** December's list (§4.2).
