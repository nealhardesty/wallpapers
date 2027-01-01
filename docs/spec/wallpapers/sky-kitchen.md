### 10.58 Sky Kitchen (`sky-kitchen`, owner request)

A retro Macintosh tribute to *After Dark*'s 1990 **Flying Toasters**,
rebranded and expanded into a whimsical sky-bound breakfast fleet rendered
in crisp pre-baked procedural pixel art.

**Files.**
- `kitchen-logic.js`: pure deterministic multi-layer parallax simulation
  (`SkyKitchenLogic`, no DOM). Manages near/mid/far depth flocks of winged
  chrome toasters, baby toasterettes, steaming winged coffee mugs, toast
  slices, golden croissants, and Belgian waffles, plus pooled crumbs, steam
  rings, and charred-toast smoke puffs.
- `kitchen-art.js`: procedural pixel-art sprite baker and Canvas 2D renderer
  (`SkyKitchenArt`). Pre-bakes 4-frame wing-flap cycles for adult toasters,
  baby toasterettes, and four diner-colored winged mugs, plus five toast
  darkness levels × three toppings (plain, melting butter, berry jam),
  croissants, and waffles.
- `kitchen.js`: manager (`SkyKitchenAnimationManager`), `host.gestures` tap
  interaction (tap a toaster to pop a hot slice of toast & crumbs, tap a mug
  for steam rings, tap open sky to launch a surprise baby toaster), and
  catalog shortcuts.
- `defaults.js`, `settings.js`, `thumb.webp`.

**Settings and shortcuts.** Configurable flock cast (`Sky Kitchen` expanded
default, `Purist` toasters & toast only, `Baby Toasterettes`, `Full Brunch`),
continuous **Toast darkness** slider (0.00 pale bread → 0.55 golden → 1.00
charred & smoking), toppings, flock size, sky backdrop (`Pure CRT black`,
`Starry night`, `Midnight indigo`), flight direction, speed, and sprite size.
Shortcuts: `V` next cast, `D` cycle toast darkness, `B` next backdrop,
`Space` pop toast wave.
