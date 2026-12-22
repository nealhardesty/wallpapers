## 10. Ideas

Ideas that aren't built live here, numbered so they can be referred to.
They aren't commitments; one gets built when the owner picks it, and then
moves to a chapter of its own, keeping its number.

### 10.4 Map of where you are (owner)

Street, terrain or satellite, centred on the current position (§10.1).

- **Google Maps needs an API key and billing** for every web product
  (Maps JavaScript, Static Maps, Map Tiles), and its terms forbid caching
  tiles or drawing them outside Google's own SDK. That clashes with §1's
  no-keys rule. If the owner wants Google anyway, the user pastes their own
  referrer-restricted key into the wallpaper's settings. It's stored
  locally and never in the repo, which §1 allows.
- **Keyless options** (check each provider's current terms before use):
  - street: OpenFreeMap (vector, no key, no registration) or CARTO raster
    basemaps (attribution, non-commercial limits)
  - terrain: OpenTopoMap (CC BY-SA, fair use)
  - satellite: EOX Sentinel-2 cloudless (attribution; some years
    CC BY-NC-SA)
- **Rendering:** our own small raster-tile renderer on a 2D canvas, with no
  vendored map library. Tiles are cached in Cache Storage, which is both
  polite to the provider and works offline.
- **Animation:** a slow Ken Burns drift around the position, a pulsing
  location dot, and a day/night tint from the sun's position.

### 10.5 Smaller ideas

- Shuffle or playlist: rotate wallpapers every N minutes. (The Mac screen
  saver has a rotation of its own, §10.55; the player has none.)
- A **moon and sky**: tonight's real moon phase and the bright planets.
- A **lava lamp**: metaballs; cheap with idle-free slow motion.

### Shared by the designs of §10.6 to §10.20

The owner picked these fifteen on 2026-10-22. Their chapters assume:

- **Drawn in code**, Canvas 2D, following §4.8: static layers cached per
  resize, glows baked into sprites, pooled particles, and no per-frame
  pixel reads, `shadowBlur` or `ctx.filter`.
- **Time of day** comes from `host.now()`, never `new Date()`, so `?date=`
  can test it.
- **Network** wallpapers declare their host, cache their last good data in
  `host.storage`, show a real scene offline, and get made-up fixtures for
  the smoke run (no real places, names or users).
- **On Android** a launcher forwards taps and home-screen swipes to the
  wallpaper. `host.gestures` treats a fast horizontal swipe as a page
  change, and each interactive one has a setting to ignore touch.
