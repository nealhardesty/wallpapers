### 10.12 Koi Pond (`koi-pond`, owner pick)

Koi seen from above, gliding under lily pads. Petals or leaves land on the
water; a tap sends out ripples and draws the fish.

- **Koi:** each is a chain of 10 spine points with a bend limit that follows
  a steering target, with a travelling sine wave down the body. The body is a
  cached sprite of the straight fish drawn in slices along the spine, so the
  pattern (kohaku, sanke, showa, ogon, utsuri, asagi) bends with it. Shadows
  on the pond floor are drawn into a quarter-resolution buffer.
- **Pond:** a cached floor (stones, depth gradient), lily pads that bob and
  turn slightly, the odd flower, and a few pooled glints.
- **Ripples:** 48 pooled expanding rings, each a pale and a dark stroke, from
  taps, from fish touching the surface, and from falling petals.
- **Behaviour:** koi wander, school loosely, and hide under pads. A tap makes
  a ripple and the nearest turn towards it in about 0.9 s (smoke); a dragged
  finger makes them dart. With `feed` on, a few pellets float there and the
  koi rise to them.
- **Seasons** (`season`, auto by the date or any one): cherry petals in
  spring, leaves in autumn, nothing in summer, thin ice at the edges in winter.
- **Settings:** `fishCount` (9, scaled by density), `fishSize`, `swimSpeed`,
  `varieties`, `lilyPads`, `season`, `feed`, `touch` (ripple, ignore).
- **Cost:** a density change sends fish diving away or rising in. Low drops
  the shadows and sparkles.
