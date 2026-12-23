### 10.6 Harmonograph (`harmonograph`, owner pick)

A pen on decaying pendulums draws a looping figure across a sheet of paper.
When it has run down, the sheet is signed in pencil, admired for
`holdSeconds`, and flies onto a two-sheet pile while a fresh one starts.

- **Maths:** three pendulums: x, y, and a rotary one turning the paper, each
  a decaying sine, `A sin(ft + p) e^(−dt)`, and each axis scaled to the
  figure's reach. Frequencies near small ratios (1:1, 2:3, 3:4, 1:2), detuned
  by about 0.5–1%, give the classic slowly rotating figures; the damping is
  chosen so a drawing takes `drawMinutes`.
- **Drawing:** a fixed grid of 16,008 points inked in 12-point strokes onto
  a persistent canvas, each stroke a pure function of the grid, so frame rate
  only sets how far the pen has got; unit tests compare 20 fps with jittery
  120 fps. Ink width and alpha follow pen speed, like real ink.
- **Paper:** a cached texture (fibre noise, deckled edge, a faint shadow).
- **First frame:** a sheet already part-drawn, at a seeded point in its run.
- **Settings:** `drawMinutes` (2–20), `palette` (sumi ink, blueprint, sepia,
  risograph two-colour, gold on black), `ratios` (classic, any), `penWidth`,
  `paper` (auto, cream, white, black), `keepPrevious`, `holdSeconds`. Key
  `N`: a new drawing.
- **Cost:** among the cheapest. The slide is the only full-screen motion. Low
  uses stride 2 and idles between strokes (~5 fps).
