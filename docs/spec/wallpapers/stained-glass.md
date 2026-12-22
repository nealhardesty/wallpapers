### 10.8 Stained Glass (`stained-glass`, owner pick)

A leaded glass window with light moving through it over the day, throwing
coloured shafts across the floor below: a dark stone wall above flagstones,
three lancets on wide screens and one on phones.

- **Glass:** a Voronoi diagram of a few hundred seeded sites (`cellCount`,
  220), built once per resize (simple half-plane clipping is fast enough at
  this size). Each cell is coloured by sampling a design at its centroid,
  then given a baked texture (streaks, seeds, uneven thickness). Lead came is
  a thick dark stroke with a highlight.
- **Designs:** `rose` (the default: sites with radial symmetry round a centre
  rosette), `abstract` (palette only), `landscape` (cells sample a simple
  scene of hills, sun and tree, and the lead follows its outlines) and
  `geometric` (Girih's own cells, from `shared/girih-geometry.js`, §10.7).
- **Light:** a seasonal sun model from `host.now()`, or a time of day pinned
  by `light`. By day it gives coloured shafts and a pool of window light on
  the floor; at night the glass goes dim and is lit by candles. The light
  layer is rebuilt once a minute at reduced resolution, clouds only change its
  opacity, and motes light up inside the shafts from a 40×40 light map.
- **Settings:** `design`, `palette` (cathedral, art nouveau, sea glass,
  sunset), `cellCount`, `light`, `shafts`, `dustMotes`, `clouds`. Key `N`.
- **Cost:** the window is one cached layer; `motion: 'slow'`.
