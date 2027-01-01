### 10.58 Sky Kitchen (`sky-kitchen`, owner request)

A faithful retro Macintosh tribute to *After Dark 2.0*'s 1990 **Flying
Toasters** rendered in crisp `64×64` 3/4 downward-left isometric procedural
pixel art, with optional expanded *Sky Kitchen* breakfast flyers.

**Files.**
- `kitchen-logic.js`: pure deterministic flight simulation (`SkyKitchenLogic`,
  no DOM). Matches the 1990 mechanics: clean parallel upper-right → lower-left
  diagonal lanes at three staggered crossing speeds (10 s, 16 s, 24 s),
  authentic 4-frame ping-pong wing flap sequence `[0, 1, 2, 3, 2, 1]` (~0.4 s
  full cycle), flat non-spinning toast, and optional multi-depth parallax.
- `kitchen-art.js`: crisp `64×64` 3/4 isometric procedural pixel-art baker
  (`SkyKitchenArt`). Renders the rounded olive-and-chrome toaster with dual
  glowing orange-lined bread slots, front push-down lever, cast wing shadow,
  and 4-frame feathered white wings (plus far wing peeking over the top-left
  ridge on upstrokes), alongside Bayer-dithered flat 3D isometric toast slices
  across five darkness shades, Baby Toasterettes, and optional isometric winged
  diner mugs, Belgian waffles, and croissants.
- `kitchen.js`: manager (`SkyKitchenAnimationManager`), `host.gestures` tap
  interaction (tap a toaster to pop a hot slice of toast & crumbs; tap open
  sky to launch a baby toaster), and catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Settings and shortcuts.** Defaults to authentic **Classic 1990** (winged
toasters & plain isometric toast on pure `#000000` black at uniform scale),
with switches for **Toasters Only** (no toast), **Sky Kitchen** (mugs,
croissants & waffles), **Baby Toasterettes**, **Full Brunch**, **Toast
darkness** (0.00 pale bread → 0.55 golden → 1.00 charred & smoking), toppings
(plain / butter / jam), sky backdrop, parallax toggle, flight direction,
speed, and sprite size.
Shortcuts: `V` next cast, `D` cycle toast darkness, `B` next backdrop,
`Space` pop toast wave.
