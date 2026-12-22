### 10.32 Matrix: the film's code (`matrix`, owner request, 2026-11-11)

"The Matrix needs to look like the real thing from the movie." The old one
was the generic clone: a font's katakana falling down the screen in a
fading column. Research (a frame study of the 1999 title sequence, the
designer's interviews, and Rezmason's widely cited recreation) says the
film does something else, and this is built on it:

- **The symbols never fall.** They sit in fixed cells; a wave of light runs
  down each column (`MatrixLogic.stepColumn`), lighting the cell it passes,
  and the trail behind the head goes dark again as the head moves on (the
  film ends its strings by erasing from the top, which looks the same).
  Each string has its own pace (half to full speed), a wobble, and (Stalls)
  holds still now and then; some start in mid screen; a column past the
  density never rains. Strings in a column keep their order (a new one is
  never faster than the one ahead). A lit cell's light steps with the
  head's row, not its fraction, as the film's does.
- **The glyphs** (`MatrixLogic.KANA` etc.) are the ones in the title
  sequence: thirty half-width katakana, all mirrored (Simon Whiteley
  scanned them from Japanese cookbooks and flipped them on purpose), 日,
  the digits (2 5 9 mirrored, 3 and 6 upside down), one Z, and
  `* + : = . < > " | ¦ _`, drawn as strokes on a 10 × 14 grid (SVG paths
  in a Path2D), so they look the same on every device and need no font.
  Resurrections adds the rest of the half-width set. Kana are listed
  twice, so the code reads as kana with numerals between.
- **Looks** (`look`, key L): *The Matrix (1999)*, the operator screens and
  the first film's titles: crowded (cells 1.35 tall), a flat dim trail with
  no gradient, a blazing head on a share of the strings (Bright Heads,
  default 30%; the film has about one in five), symbols that hold and then
  change together on an 8 Hz clock, and a few cells (8%) that change every
  tick. *Reloaded / Revolutions*: the sequels' titles, a trail fading from
  bright to dark. *Resurrections (2021)*: the bigger alphabet, a cooler
  green, and cells either dim or blazing (nothing between).
- **Colour** (`colour`, key H; C is the player's): each look's own phosphor green (hue 140°,
  112°, 135°), or amber, blue, red, purple, cyan, white, or the rainbow
  (a hue per column). The trail's lightness ramps to 0.8 and never reaches
  white; the head is paler and a little yellower, with a bloom.
- **The intro** (`intro`): the code drips in from the top, the middle
  column first, the three-quarter column next, the rest over a few seconds
  and the edges last; off, it has been raining twelve seconds already.
  R starts it over.
- **Depth** (`depth`): a second grid behind, cells 0.62 the size, dimmer
  and softened (its atlas drawn through a third-size canvas and back).
- **Touch:** a tap starts bright-headed strings from that row in the seven
  columns round it.
- **Settings:** look, colour, symbol size (scaled with the screen, so 4K is
  as crowded as a laptop), density, speed, trail length, bright heads,
  symbol changes, stalls, intro, depth, glow, scanlines (a baked stripe
  pattern), fps (30; the film ran at 24), tap. configVersion 2.
- **Cost:** see §4.8. Each layer draws on its own canvas and only the cells
  whose light or symbol changed are redrawn; a head's bloom spills into
  the cells round it, so a head that moves on, or one next to a change,
  takes its 3 × 3 block with it. The atlas is one white mask per layer
  (every glyph at sixteen steps, the head row with its bloom, the head's
  core), tinted per hue through `source-in`. Smoke: code on frame one in
  fixed cells (a cell's glyph is the same a second later with the clock
  off), about 30 frames a second, L and H, a tap's splash, one layer on
  Low. Unit (`tools/tests/matrix.test.mjs`): the glyph set and its flips, the
  paths on the grid, the looks' ramps (flat, gradient, binary), the colour
  ramp, the intro order, the rain (speed, the trail, spacing, the density,
  the intro's hold, strings in order).
