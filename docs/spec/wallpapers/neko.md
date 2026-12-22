### 10.24 Neko: the original cat, a family, yarn and hats (owner request)

The original desktop cat, chasing the pointer or minding its own business,
alone or as a household. (Flip Clock, §10.54, borrows its sprites and hats.)

- **Sprites.** `neko/sprites.js` (`NekoBitmaps`) holds oneko's 32 `neko`
  frames, 32×32, as base64 XBM pairs [ink, shape]. The art is Juan Gotoh's
  (*neko DA*), made into X11 bitmaps by Masayuki Koba (*xneko*) and reused
  by *oneko*; all three released it to the public domain. It was taken from
  Neco's `Sprites.swift` (CC0), which converted oneko-1.2.sakura.5's
  `bitmaps/neko/`. Only the neko set is here, not that tarball's BSD daemon and
  Sakura bitmaps. Frame names stay oneko's: `mati2` sit,
  `mati3` yawn, `jare2` wash, `kaki` scratch, `*togi` claw at a wall,
  `awake` startle, eight run directions, and nothing is mirrored. The sleep
  frames carry their own z's.
- **Coats** (13). `NekoSprites.paint` colours each frame once (ImageData,
  at bake time only): ink, fur, and a pattern on the fur. Tabby stripes,
  value-noise patches, or points on pixels furthest from the body's
  centroid, which finds ears, paws and tail in any pose (tuxedo's white
  points only below it). Fur just above an outline is shaded 14%. The
  specials:
  - ghost: translucent, shadowless, floating and bobbing;
  - neon: a glow baked with `shadowBlur`, pulsing and now and then buzzing;
  - rainbow: eight baked hue phases that flow while the cat is awake;
  - galaxy: nebula patches and stars;
  - gold: a diagonal sheen.

  Assorted deals `ASSORTED` in turn from an offset that moves each day, so
  the family is stable within a day and different the next.
- **Cats** (1–42, default 1). Each cat has its own state, goal, pace (±10%)
  and idle clock. Goals, in order:
  - yarn: the four cats nearest each ball, a current chaser counting as
    three lengths nearer, so the pack doesn't flicker; the rest watch or
    sleep on;
  - the pointer: a slot in rings of 6, 12, 18… around it;
  - its own plans.

  Overlapping cats ease apart every frame. A runner gives way five times
  more than a sitter, so a crowd flows round a sleeping cat.
- **Nobody about** (Wander, Wander After 30 s ±25% per cat). A rested cat
  either roams to a far spot, or hunts another cat (60%). A hunt stalks at
  0.55× speed beyond three lengths, then pounces at 1.3×. A tag startles
  the prey (awake, if it was napping), sends it fleeing, and the hunter
  swipes. The hunter keeps at it for 3–7 s, then washes as if it had meant
  to. Between adventures the cats run oneko's idle chain and nap.
- **Yarn** (Tap for Yarn; through `host.gestures`, so Android page swipes
  don't count). A tap tosses a ball, up to three at a time, in six colours.
  Swats knock it 3–7 lengths a second with drag, and it bounces off the
  edges, unravelling a wobbly thread behind it that fades over 12 s. Swat
  number 3–7 is the big one: toward the nearest edge, too fast to bounce,
  gone. Cats chasing it claw at the wall (oneko's togi, which they do any
  time what they want lies past the edge). Then they settle, and the one
  that hit it looks startled.
- **Hats** (`neko/hats.js`, `NekoHats`). Pixel art at the cats' scale,
  hand-placed on each frame's head (`anchors`: x, y, facing), mirrored
  facing left; the propeller spins while its cat runs.
  - 14 everyday hats: top hat, cap (blue, no logo), party, crown,
    propeller beanie, wizard, cowboy, chef, pirate, viking, bow, flower
    crown, halo, mortarboard.
  - 9 holiday hats, by `host.now()`:
    - New Year: Dec 31 – Jan 1
    - Valentine's: Feb 13–14
    - St Patrick's: Mar 16–17
    - Easter: Good Friday to Easter Monday (computed)
    - the Fourth: Jul 3–4
    - Halloween: Oct 24–31
    - Thanksgiving: Thursday and Friday (computed)
    - Christmas: Dec 10–26, santa hats and antlers in turn
  - Settings: holiday hats only (default), assorted (holiday hats on
    holidays), none, or any one hat. The panel's list of hats lives in
    `settings.js` (the panel doesn't load `hats.js`).
    `tools/tests/neko.test.mjs` keeps it, the coats and the anchors in step
    with the code.
- **Size.** 32–256 px in 16 px steps (default 64, 2×). The canvas is sized
  by `devicePixelRatio` and the art is snapped to device pixels, so 48 px
  on a 2× screen is exactly 3×. Distances scale with size, and everything
  stays above `host.insets.bottom`.
- **Timing.** Timers count in `time`, the ms the wallpaper has run. A
  pointer event is stamped on the next frame. With every cat asleep and
  nothing rolling, the stage idles until the next breath or the next cat
  due to set off, and that gap counts in full, not clamped to 100 ms.

Cost: 42 cats with two balls, update and draw, 0.3 ms a frame on a CPU
slowed 4×. Smoke (`neko`): 32 frames of 32 px art; with no pointer the
cat goes exploring; 42 cats reach the pointer without stacking; a tapped
ball is batted, knocked out and leaves the cats idle with a fading thread;
`?date=` brings witch hats on Halloween, santa and antlers on Christmas Eve,
none in June.

Hard-won:
- Base64 of a mostly empty frame is a long run of `A`s, which the audit's
  bare-hex rule reads as a key: `sleep2` carries an `audit-allow`.
- Every cat charging the ball buries it at the edge in a heap; four
  chasers and an audience reads as a game.
- Dark hats outlined in a light grey read as grey hats (the pilgrim hat
  looked like a padlock). Dark hats take a dark outline and a bright
  highlight.
- Values from a `vm` context have their own `Array`: tests copy them
  before `deepEqual`.
