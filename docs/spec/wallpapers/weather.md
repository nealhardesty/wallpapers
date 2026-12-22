### 10.2 Weather forecast (owner)

A 5-day forecast, or today hour by hour, with small animations on each day
or hour.

- **Data:** Open-Meteo. No API key, CORS-enabled, free for non-commercial
  use, CC BY 4.0, attribution shown in a corner. One request covers hourly
  and daily data, plus sunrise and sunset for a time-of-day tint. Hosts:
  `api.open-meteo.com`, `geocoding-api.open-meteo.com`.
  - **The request** (owner's example, verified to work without a key; the
    coordinates here are a public landmark, Times Square):

    ```
    https://api.open-meteo.com/v1/forecast?latitude=40.758&longitude=-73.9855
      &current=temperature_2m,weather_code
      &hourly=temperature_2m,precipitation_probability,weather_code
      &daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code
      &temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch
      &timezone=America/New_York&forecast_days=3
    ```

    `weather_code` is the WMO code: 0 clear; 1–3 partly cloudy; 45/48
    fog; 51–67 drizzle and rain; 71–77 snow; 80–82 showers; 95–99
    thunderstorms. Each code maps to one small animated scene.
  - `forecast_days` goes up to 16, so 5 works for the five-day view. Use
    `timezone=auto` to follow the location. Pick the units from the locale.
  - Coordinates are rounded to about 0.1° before the request (§10.1). A real
    location never appears in this repo, in docs, tests or fixtures.
- **Look:** a row of day cards, or a 24-hour ribbon, each with a tiny looping
  scene: sun rays turning, clouds drifting, rain or snow falling, a
  lightning flicker. These reuse particle ideas from rain and snow, drawn in
  code. The background follows the current sky.
- **Cost:** refresh every 30–60 minutes, and idle frames (§4.8) between
  animation ticks. One of the cheapest wallpapers.
- **Offline:** shows the last forecast with "updated 3 h ago", never a
  blank screen.
- **Units:** follow the locale: °F in the US, °C elsewhere, as the old
  homepage did.

**As built** (`weather-data.js` has the rules; its times are the place's wall clock read as UTC, so compare them with `placeNow()`, not the device's clock): three views (`view`, key V): day cards (3–10, wrapping into up to three rows on a phone; tap one for its hours, tap outside to go back), a 24-hour ribbon (smooth temperature curve, rain-chance bars, night shading from `is_day`, sunrise and sunset markers, a scene every three hours) and Now (large, with a table of wind, humidity, UV, sunrise and sunset, and a strip of the next days). Fifteen scenes, one per kind, pure functions of time over baked sprites, with night versions. A snowy day's amount is its fresh snow (`snowfall_sum`, cm or in), not its water. The sky is the current hour's `sky()` phase and kind, crossfading over 2.5 s; over it an ambient layer (`ambient`: off, subtle, full) of soft clouds, rain, snow or hail, fog sheets, lightning, stars and the real moon phase. Cards: glass (darker over a bright sky so white text reads), solid or minimal. Always fetched in metric (10 days, so no setting needs a new request) and converted for display, so `U` switches units without the network (`auto`: imperial for the US, Liberia and Myanmar). Dawn and dusk are ±40 minutes round sunrise and sunset; with neither (polar day or night), `is_day` decides. Cached in `host.storage` with its place; a cache for another place isn't shown; an old cache's "now" comes from its hourly forecast. Refreshed every `refreshMinutes` while frames run (so never while hidden, and once on return), retried after 5 minutes on a failure, `R` at most once a minute. States: "Sample forecast · set a place in ⚙︎ settings", the sample dimmed with "Getting the forecast…", "updated 3 h ago · offline", "Couldn't reach Open-Meteo · sample forecast"; the panel's status line says the same at more length. "Weather data by Open-Meteo.com" in the bottom corner, always; the header line ("55° · Clear") sits on the same soft shade, in full white over a bright sky. Frames: 20 fps with rain, snow or lightning outside, 12 with only clouds drifting, 10 with only the scenes moving. Bench (phone, 4× throttle, the sample's clear first day): 2.7% Low, 3.9% Medium, 8.6% High (⚡); a cloudy sky is about 16% at High, rain or snow about 29%, so the catalog says `cost: 'medium'`.
