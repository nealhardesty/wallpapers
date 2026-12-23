## 2. Inventory

`web/wallpapers/catalog.js` is the list of wallpapers, each one's files
included, and most have a chapter in `docs/spec/wallpapers/`. This one has
what the others would leave out: the wallpapers without a chapter, and
which wallpapers load each other's code.

### Wallpapers without a chapter

All but Blank and the last came from the private homepage (copied from one
commit into a fresh repo, 2026-10-22; §7.1) and were then moved onto elapsed
time, tiers (§4.8) and schemas (§4.4). Those marked *preset* have the
defaults the homepage's standalone page used, which won over its own.

| id | What it is, and what to know before changing it |
|---|---|
| `blank` | A plain dark background: no scripts, nothing to adjust |
| `snow` | Snow in linked parallax layers, with gusts, banks that build up at the bottom (stretched, not cleared, on a resize) and optional trees. The fir and the flakes are pixel art drawn in code (`SnowSprites`). *Preset:* a dense, treeless blizzard |
| `rain` | Three parallax layers of rain, puddles, splashes, ground mist and lightning |
| `leaves` | Autumn leaves on the wind, settling into a full-screen drift of up to 14,000 (`maxSettled`; lower tiers cap it). *Preset* |
| `fireflies` | Fireflies that flash, flock and can fall into step. It opens with its steady population already lit; it once sat black for about 5 s |
| `northern-lights` | The aurora as thin folded curtains seen in perspective, with substorms; bloom and the water's reflection are effects a tier can drop |
| `parallax-clouds` | Pixel clouds in layers; pans with Android's home screens |
| `mountains` | Layered ranges scrolling by; pans the same way |
| `starfield` | A flight through stars in real spectral colours, with the Milky Way; pans the same way |
| `halloween` | A graveyard or castle under the moon, its jack-o'-lanterns the only warm light. Everything static is baked. Interactive: a click lights or puts out a lantern. *Preset* |
| `fishtank` | A planted aquarium in depth-sorted layers. Fish are chains of spine points with a swimming wave, not sprites. Caustics are painted ten times a second into two textures and cross-faded, not per frame. Interactive: curious fish, and a click feeds them. *Preset* |
| `advent` | A calendar for every month, a door a day, each with a looping treat (`advent-treats.js`), themes and holidays. Follows `host.now()`; `?date=` and `?theme=`, and keys to travel. Interactive: a click replays a treat. *Preset* |
| `quest` | Pixel Quest: a self-playing 8-bit adventure in a generated world, in a small canvas scaled up. Art in `quest-art.js`, worlds in `quest-world.js`, the on-screen controller in `shared/quest-touch.js`. Interactive: play with keys, a click or the controller (off until asked for). *Preset* |
| `fractal-explorer` | An endless dive into one of ten escape-time fractals (added 2026-12-20). Rotated copies of the same spiral are nested a fixed number of doublings apart, so the zoom never ends and never runs out of precision. Each level is one tile, computed in a worker and faded in at the last quarter of a level; from `file://`, where Chrome can't start a worker, the same row generator runs in 12–15 ms slices of each frame. `density` caps the tile at 1152, 2048 or 3584 px |

### Shared code

Changing a file that others load can move them too: run their tests and
smoke checks as well (`node tools/smoke.mjs <id>…`).

| File | Belongs to | Used by |
|---|---|---|
| `shared/harvest-sky.js` (the real sun and moon) | – | harvest, christmas-village, torchlight, ice-lanterns, sky-island, reading-room |
| `shared/village-plates.js`, `shared/village-bake.js` (brush strokes lit by canvas arithmetic, §10.41) | – | christmas-village, torchlight, ice-lanterns, reading-room |
| `shared/painted-scene.js` (the painted managers' base classes, §10.41.2) | – | christmas-village, torchlight, ice-lanterns, reading-room |
| `shared/gl-renderer.js` (the WebGL base class: context, programs, buffers, camera, shadow map) | – | ice-patrol, ski-run, wayfarer |
| `shared/mesh-soup.js` (triangles stamped into one list; a matrix stack) | – | ski-run, wayfarer |
| `shared/snowfield.js` (the ground's noise and its light) | – | ice-patrol, ski-run |
| `village-logic.js` | christmas-village | torchlight, ice-lanterns, reading-room |
| `village-art.js` | christmas-village | torchlight, ice-lanterns |
| `shared/bokeh-optics.js` (the lens, §10.47.1) | – | bokeh-christmas, lone-tree |
| `lone-logic.js`, `lone-art.js`, `lone-animals.js` | lone-tree | aurora-cabin |
| `shared/quest-touch.js` (the on-screen controller) | – | quest, impawsible-tower, nine-lives-run |
| `quest-art.js` | quest | impawsible-tower, nine-lives-run |
| `tower-logic.js`, `tower-art.js` | impawsible-tower | nine-lives-run |
| `shared/girih-geometry.js` | – | girih, stained-glass |
| `core/clockface.js` (zones) | the clock overlay | world-clock, first-light |
| `world-land.js`, `world-atlas.js`, `world-cities.js`, `world-clock-math.js` | world-clock | first-light |
| `weather-data.js` | weather | flip-clock |
| `sprites.js`, `hats.js`, `neko.js` | neko | flip-clock |
| `globe-logic.js`, `globe-art.js` | snow-globe | jellyfin (the Snowed In frame) |
