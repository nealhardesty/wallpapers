### 10.1 Shared groundwork: a `location` capability

Weather, Satellites and Flip Clock need to know where the user is. (World
Clock needs only the timezone, which the browser knows without asking.)
Location is a host capability, like `network`:

- The catalog declares `needs: ['location']`. The panel's 📍 section
  (`core/location.js`, loaded only for wallpapers that need it) explains
  why, and offers a typed place as the alternative to granting permission.
  A wallpaper that only uses the place for extras (Flip Clock's weather and
  sunset dimmer) adds `locationOptional: '<what happens without one>'`: the
  section then starts closed and says that instead of the generic sky.
- **Sources:** a place the user typed, geocoded once with Open-Meteo's
  keyless geocoding API; or *Use my location*, which is Android's bridge when
  present, else the browser's Geolocation API (a permission prompt, secure
  contexts only: localhost, https, the extension). *Forget* clears it.
- **Coarse is enough.** Coordinates are rounded to 0.1° (~10 km) before
  they're stored or sent anywhere. They go only to the provider that needs
  them.
- **One shared key, `wp:location`.** It describes the device, so a later
  wallpaper reuses it without asking again, and it travels with Export. The
  player rebuilds the stage when the place changes.
- **Stage iframes:** geolocation is blocked in a cross-origin iframe unless
  it has `allow="geolocation"`, and on `file://` every stage is
  cross-origin. The player sets that attribute only for wallpapers that
  declare the need. The stage refreshes a browser fix only when permission
  is already granted; it never prompts.
- **Android:** `ACCESS_COARSE_LOCATION`, asked from the settings screen
  only. `locate()` returns the newest last-known fix (or one network fix on
  API 30+), so a live wallpaper, which isn't a foreground app, needs no
  background location. Built, not yet tried on a device.
