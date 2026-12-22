## Open questions

New questions go here, each with a recommendation.

- **Wayfarer on real devices.** Like Ice Patrol it was built and tested on a
  software renderer only (headless Chrome, a third of a second a frame), so
  its frame rate, its shadows' quality on a real GPU and its cost on a phone
  are unmeasured. *Recommendation:* look at High on a desktop GPU and Medium
  on the phone before a release; record `make bench` and `make
  android-bench` there; if a phone struggles, the first lever is the near
  ring (5×5 to 3×3 squares) and the second is thinner trees.
- **Wayfarer in Seasonal?** It has every season in it and no month of its
  own. *Recommendation:* the owner's call; it isn't in `WP.SEASONS`.
- **Wayfarer's name and looks.** "Wayfarer", the ranger and a company of
  three by the seed are my choices. *Recommendation:* the owner may prefer
  another name (one string in the catalog) or another default traveller or
  company (three defaults).
- **Wayfarer's upgrades, unwatched.** The orbit's feel under a hand, every
  gait, the druid's change and the rogue's shimmer were judged from stills
  on a software renderer. Medium runs over its triangle target in a grand
  city's square from a far orbit, by a percent. *Recommendation:* watch each
  traveller and a party of six for a minute on a real GPU; if Medium
  struggles in a grand city, the lever is `sight` (how far off townsfolk are
  drawn) in `drawLife`.
- **Wayfarer's third pass, unwatched.** The owner's report that the
  countries "randomly switch" could not be reproduced here (software
  renderer, stills); the fix is to the three things the code showed could
  read that way (§10.38). One remains by design: far squares carry a third
  of the trees, so a wood thickens as the walk reaches it. Faces, the helm,
  the bow, the capes and the women's figures were judged from stills; the
  blink, the cape's swing and the fireflies have not been watched moving.
  *Recommendation:* walk a border between the deep forest and a meadow on a
  real GPU; if the land still seems to switch, note the place (`?seed=`,
  the distance in the HUD) and what changed.
- **The Evenfolk and the owl-beast** are names and designs of mine, as are
  the ids `archer` (the elf ranger; `ranger` was taken) and the key `G`
  (`F` is fullscreen). *Recommendation:* the owner's call.
- **Ice Patrol in Seasonal?** It would suit January to April beside Snow.
  *Recommendation:* the owner's call; it isn't in `WP.SEASONS` yet.
- **Fresh Tracks on real devices.** As Ice Patrol below, and heavier: a
  few hundred thousand triangles a frame on High (§10.39). *Recommendation:* try it
  on the owner's GPU first, then Medium on the phone; if Low is too dear
  there, thin the ground's far columns by tier.
- **Ice Patrol on real devices.** Built and tested on a software renderer
  only (headless Chrome), where a frame takes a second. *Recommendation:*
  check Medium on the phone and the Mac screen saver before a release, and
  record `make bench` and `make android-bench` numbers there.

- **Jellyfin: does playback report to the server?** Reporting updates
  "continue watching" and marks items played, which a wallpaper looping a
  playlist all day would scramble. *Recommendation:* off by default
  (`reportPlayback: false`); resume positions are kept locally.
- **Jellyfin: password sign-in at all?** Quick Connect means no password is
  ever typed into a wallpaper. *Recommendation:* keep the password form as
  a fallback for servers with Quick Connect turned off, never store the
  password, and say so beside the field.
- **Clock overlay on the Mac saver (§4.9):** `SaverSync` mirrors every `wp:`
  key, so a ticked `wp:clock` shows in the saver's web view as well, next to
  the saver's own native *Show a Clock*. They stay separate, as decided, but
  two clocks at once is unlikely to be what anyone wants. *Recommendation:*
  when the native clock is on, the saver loads the page with `?clock=off`
  (one parameter; the overlay's code is untouched), and the Mac menu says so.
- **Clock overlay: should it hide while a Jellyfin frame is playing?**
  Video wallpapers want the picture clean, and some frames (Camcorder, VHS)
  draw their own date stamp. *Recommendation:* no automatic rule; the
  `hideOn` list in Advanced covers it, and the user decides.
- **Clock overlay on Android's home screen:** the clock stays fixed while the
  home pages swipe (it doesn't follow `onScroll`). *Recommendation:* keep it
  fixed; a clock that slides with the pages looks like a widget that
  has come loose.
- **Windows: the same wallpaper on two monitors in *Different* mode** (§10.25.6).
  Only the choice is per monitor (`wp:current@<key>`); the wallpaper's own
  settings (`wp:<id>`) are shared. *Recommendation:* keep it shared: the
  panel and storage model stay unchanged, and wanting two differently-tuned
  Fish Tanks is rare. Revisit if it comes up.
- **Windows over Remote Desktop** (§10.25.9). RDP sends every changed pixel
  over the network. *Recommendation:* a new `remote` power signal, Low at
  15 fps; it still animates. The owner often works over RDP, so they'll see
  this first.
- **Windows: what counts as a covered monitor** (§10.25.9). *Recommendation:*
  97% of its work area under real windows (overlays ignored), paused after
  300 ms, resumed at once. Tune after the two-monitor pass (W6).
- **Windows: sound on the desktop** (§10.25.9). *Recommendation:* muted, with
  *Allow Sound* in the tray, off by default. Matters once Jellyfin arrives.
- **Windows: signing, now that Smart App Control is in play** (§10.25.13,
  found in W0.2). **Decided 2026-11-04 (§10.25.20): ship unsigned first, set
  up Azure Trusted Signing before telling anyone else; the wiring exists and
  signs once the six secrets are set.** Why it came up: the owner's PC enforces
  SAC, which blocks unsigned builds by hash with no override (2 of ~20 spike
  builds); a build that's refused gets a version bump and is rebuilt.
- **Windows: one ~52 MB self-contained exe, or require the .NET runtime?**
  (§10.25.13). **Decided: self-contained (2026-11-04):** nothing to install
  first, and the `.scr` copy just works. Size is the cost.
- **Jellyfin on GitHub Pages:** settled by spike 9.0. After Chrome's local
  network prompt, Pages reaches an https server, or an http one addressed
  by IP; only an http *hostname* stays blocked, and the panel says so.

