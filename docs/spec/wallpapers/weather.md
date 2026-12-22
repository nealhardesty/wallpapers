### 10.2 Weather forecast (owner)

The days ahead, today hour by hour, or the weather now, with a small
animation on each day or hour. The background follows the current sky.

- **Data:** Open-Meteo. No API key, CORS-enabled, free for non-commercial
  use, CC BY 4.0, so "Weather data by Open-Meteo.com" is always in the
  bottom corner. Hosts: `api.open-meteo.com`, `geocoding-api.open-meteo.com`.
  - One request covers current, hourly and daily data. It is always metric,
    for 10 days and with `timezone=auto`, so no setting needs a new request:
    `U` converts for display. `auto` units are imperial for the US, Liberia
    and Myanmar.
  - `weather_code` is the WMO code: 0 clear; 1–3 partly cloudy; 45/48
    fog; 51–67 drizzle and rain; 71–77 snow; 80–82 showers; 95–99
    thunderstorms. Each maps to one of fifteen scenes.
  - A snowy day's amount is its fresh snow (`snowfall_sum`, cm or in), not
    its water.
  - Coordinates are rounded to 0.1° before the request (§10.1). A real
    location never appears in this repo, in docs, tests or fixtures.
- **Times** (`weather-data.js` has the rules) are the place's wall clock read
  as UTC, so compare them with `placeNow()`, not the device's clock. Dawn and
  dusk are ±40 minutes round sunrise and sunset; with neither (polar day or
  night), `is_day` decides.
- **Views** (`view`, key `V`):
  - day cards: 3–10 (default 5), wrapping into up to three rows on a phone;
    tap one for its hours, tap outside to go back;
  - a 24-hour ribbon: a smooth temperature curve, rain-chance bars, night
    shading, sunrise and sunset markers, a scene every three hours;
  - Now: large, with a table of wind, humidity, UV, sunrise and sunset, and a
    strip of the next days.
- **Look:** the scenes are pure functions of time over baked sprites, with
  night versions. The sky is the current hour's phase and kind, crossfading
  over 2.5 s; over it an ambient layer (`ambient`: off, subtle, full) of soft
  clouds, rain, snow or hail, fog sheets, lightning, stars and the real moon
  phase. Cards are glass (darker over a bright sky so white text reads),
  solid or minimal. The header line ("55° · Clear") sits on a soft shade, in
  full white over a bright sky.
- **Refresh:** every `refreshMinutes` (15, 30 or 60; default 30) while
  frames run, so never while hidden, and once on return; retried 5 minutes
  after a failure; `R` at most once a minute.
- **Cache and offline:** the forecast is kept in `host.storage` with its
  place, and one for another place isn't shown; an old one's "now" comes from
  its hourly forecast. Never a blank screen: "Sample forecast · set a place
  in ⚙︎ settings", the sample dimmed with "Getting the forecast…", "updated
  3 h ago · offline", or "Couldn't reach Open-Meteo · sample forecast". The
  panel's status line says the same at more length.
- **Cost:** 20 fps with rain, snow or lightning outside, 12 with only clouds
  drifting, 10 with only the scenes moving. Bench (phone, 4× throttle, the
  sample's clear first day): 2.7% Low, 3.9% Medium, 8.6% High (⚡); a cloudy
  sky is about 16% at High, rain or snow about 29%, so the catalog says
  `cost: 'medium'`.
