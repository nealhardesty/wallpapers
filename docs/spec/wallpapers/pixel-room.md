### 10.9 Pixel Room (`pixel-room`, owner pick)

A cozy pixel-art room: a cat asleep on the bed, a mug steaming on the desk,
a plant, a lamp, and a window onto the real time of day.

- **Rendering:** the canvas is the art buffer, 320×180 (landscape) or
  180×320 (portrait), shown `pixelated` at the largest whole device-pixel
  scale that keeps 90% of the safe area, never stretched. The real ratio comes
  from a `min-resolution` search, since the stage lowers `devicePixelRatio`.
- **Art:** one fixed 32-colour palette of our own. Furniture is drawn in code
  from palette rectangles; sprites are rows of palette keys.
- **Light** is an old-games palette remap through a Bayer-dithered light map
  of four levels, rebuilt only when the light changes.
- **Life in the room:**
  - The window follows the hour, the season and the moon's phase, with rain
    at random over a city, a forest or the sea.
  - The desk lamp is on from half an hour before sunset to 23:30.
  - The cat runs a slow state machine: sleep, yawn, stretch, wash, the
    window, back to bed.
  - Steam curls from the mug; the plant sways; the record turns from 08:00 to
    23:30; a wall clock shows the real time.
- **Settings:** `layout` (auto, landscape, portrait), `cat` (colours),
  `room` (warm, cool, night owl), `view` (city, forest, sea), `weather`
  (clear, sometimes rain, always rain), `touch`.
- **Interactive:** a tap on the cat wakes it, on the lamp toggles it. Keys
  `L` and `P`.
- **Cost:** pixel animation reads best at 8–12 fps, so it ticks 10 times a
  second with `host.idleUntil` on every tier. 0.8% busy on all three.
