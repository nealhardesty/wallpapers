### 10.18 Lighthouse (`lighthouse`, owner pick)

A lighthouse on a headland at night. The beam sweeps over a heaving sea and
through the rain; ships' lights pass in the distance. The sea can follow a
real ocean's swell. (Icon 🌊: there's no lighthouse emoji.)

- **Beam:** it follows a real light **characteristic**, e.g. `Fl(2) 10s`
  (two flashes every ten seconds), one of ten, parsed into "on" intervals and
  a pure function of time (unit-tested at 10–144 fps with jitter). A rotating
  beam faces the viewer exactly at its flash peak, when the lantern flares and
  the night brightens. Rain and spray inside the wedge are drawn brighter (a
  cheap angle test).
- **Sea:** 22 perspective bands of 4 peaked wave trains at deep-water speed,
  with whitecaps where they peak and spray on the rocks. `sea` (calm to gale)
  also drives foam, rain, clouds scudding past the moon and, rarely, lightning.
- **Ships:** far-off navigation lights (white masthead, red or green side
  light depending on direction), sometimes a lit ferry.
- **Live swell** (`liveSwell`, off by default): Open-Meteo's marine API,
  keyless, CORS-enabled, `marine-api.open-meteo.com/v1/marine` with hourly
  `wave_height`, `wave_period` and `wave_direction`, for one of five generic
  open-ocean points (never §10.1's location). The two-day forecast is asked
  for hourly and cached, so a later hour can come from it offline; an hour
  more than 3 h away isn't used, and then the `sea` setting rules.
- **Moon:** its phase follows `host.now()`.
- **Settings:** `sea`, `liveSwell`, `oceanPoint`, `characteristic`, `beam`,
  `ships`, `rain`, `moon`, `side`. Keys `L` and `S`.
- **Cost:** low (4.8% busy at High); Low drops the spray and the glints.
