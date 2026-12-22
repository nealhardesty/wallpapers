## Open questions

Only what still needs an answer from the owner, each with a recommendation.
Once answered, the decision moves to the chapter it belongs to. What needs
the owner's hands rather than an answer is in [history](history.md) (§9).

### Wallpapers

- **The WebGL wallpapers on real devices** (Ice Patrol §10.34, Wayfarer
  §10.38, Fresh Tracks §10.39). They were built and tested on a software
  renderer, judged mostly from stills, so frame rate, shadow quality, the
  feel of motion and the cost on a phone are unmeasured. *Recommendation:*
  look at High on a desktop GPU, then Medium on the phone and the Mac screen
  saver, and record `make bench` and `make android-bench` there. In
  Wayfarer, watch each traveller and a party of six for a minute: every
  gait, the druid's change, the rogue's shimmer, the blink, the cape's swing
  and the fireflies were only ever judged from stills. The levers if one
  struggles:
  - Wayfarer: the near ring (5×5 to 3×3 squares), then thinner trees; in a
    grand city, `sight` (how far off townsfolk are drawn) in `drawLife`,
    where Medium runs a percent over its triangle target from a far orbit.
  - Fresh Tracks, the heaviest (a few hundred thousand triangles a frame on
    High): thin the ground's far columns by tier.
- **Does Wayfarer's land still seem to switch?** The owner reported the
  countries "randomly switch"; it couldn't be reproduced here, and the fix
  is to the three things in the code that could read that way (§10.38). One
  remains by design: far squares carry a third of the trees, so a wood
  thickens as the walk reaches it. *Recommendation:* walk a border between
  the deep forest and a meadow on a real GPU; if it still switches, note the
  distance in the HUD and what changed.
- **Wayfarer and Ice Patrol in Seasonal?** Neither is in `WP.SEASONS`.
  Wayfarer has every season in it and no month of its own; Ice Patrol would
  suit January to April beside Snow. *Recommendation:* the owner's call.
- **Wayfarer's names and defaults** were chosen without the owner: the name
  itself, the Evenfolk, the owl-beast, the id `archer` for the elf ranger
  (`ranger` was taken), the ranger as default traveller, a company of three,
  and the key `G`. *Recommendation:* keep them unless the owner prefers
  others; each is one string or one default.

### Hosts

- **Two clocks on the Mac saver** (§4.9). `SaverSync` mirrors every `wp:`
  key, so a ticked `wp:clock` shows in the saver's web view next to the
  saver's own native *Show a Clock*. *Recommendation:* when the native clock
  is on, the saver loads the page with `?clock=off`, and the Mac menu says
  so.
- **Windows: sound on the desktop** (§10.25.9). Desktop and saver pages are
  always muted, Jellyfin included; only *Play in a Window* has sound. An
  *Allow Sound* item in the tray, off by default, was specified and isn't
  built. *Recommendation:* build it if anyone wants Jellyfin on the desktop
  to be heard.

### Built as recommended, never confirmed

These work as described. Say so if one should be otherwise.

- **Jellyfin doesn't report playback** to the server (`reportPlayback`, off
  by default): a wallpaper looping a playlist all day would scramble
  "continue watching". Resume positions are kept locally (§10.21).
- **Jellyfin keeps a password form** as the fallback for servers with Quick
  Connect off. The password is never stored (§10.21).
- **The clock overlay has no rule for video:** *Stay hidden over* (`hideOn`)
  covers a Jellyfin frame that should stay clean (§4.9).
- **The clock overlay stays put** while Android's home pages swipe; one that
  slid with them would look like a widget come loose (§4.9).
- **Windows, *Different* mode:** only the choice is per monitor; the same
  wallpaper on two monitors shares its settings (§10.25.6).
- **Windows: a monitor counts as covered** at 97% of its work area, paused
  after 300 ms and resumed at once (§10.25.9). Tune it after the
  two-monitor pass.
