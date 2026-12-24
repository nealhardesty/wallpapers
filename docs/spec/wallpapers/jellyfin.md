### 10.21 Jellyfin player (`jellyfin`, owner pick)

Your own Jellyfin server's videos playing behind everything: a playlist
shuffled by default, random picks from a library, or your favourites. They
play inside a frame of your choice, such as an old TV, a fireplace mantel or a
drive-in screen.

**What each host can reach** (spike 9.0, 2026-10-23, against Jellyfin 12.3.0
in Docker, `make jellyfin-dev`, with Chrome 155 and Android WebView 145 on an
Android 17 emulator; the Mac and iOS rows are later):

| Host | Server over http (localhost, LAN) | Server over https |
|---|---|---|
| `file://` (player and stage) | ✓ API and video, no prompt | ✓ (inferred) |
| `make serve` (https://localhost) | Not tested. By the same rules as Pages, without the prompt (localhost is already local): LAN by IP address | ✓ |
| Extension | ✓ API and video, **no host permission needed**, no prompt (localhost, and a server Chrome was told is on the LAN) | ✓ (inferred) |
| GitHub Pages | Blocked until Chrome's **local network** prompt is allowed; then ✓ for `localhost` and for LAN **IP addresses** (Chrome lets an IP-literal http request through as a mixed-content warning, unupgraded). An http *hostname* stays blocked | ✓ after the same prompt (a private address is still local; inferred, not tested) |
| Android WebView | Blocked three ways, all fixed in the app: mixed content (`MIXED_CONTENT_ALWAYS_ALLOW`, for the API), cleartext (a network security config), and Android 17's runtime **`ACCESS_LOCAL_NETWORK`** permission (without it requests hang, then time out). `<video>` from http stays blocked even then, so the app carries media itself (`MediaProxy`) | ✓ (inferred; the permission still applies to LAN addresses) |
| Mac app (`wp://app`, WKWebView) | Blocked by macOS's **Local Network** privacy until allowed; Connect asks for it (below) | ✓ |
| iOS (every browser is WebKit) and Safari | Blocked: WebKit has no local-network prompt and blocks any http server but localhost from an https page, IP address or not (owner report, 2026-12). The panel says so, and the frame shows the `blocked` idle state instead of `offline`. The fix is an https address (Tailscale Serve, a reverse proxy) | ✓ |

- **The Mac's Local Network privacy:** WebKit's networking helper connects on
  the app's behalf, so a refusal surfaces as a plain network error ("No
  answer"), indistinguishable from a server that's off, and a fetch raises no
  prompt. So Info.plist has `NSLocalNetworkUsageDescription`, and Connect
  (`asks: 'localNetwork'`) asks the app first (`LocalNetwork.swift`): it opens
  a TCP connection to the typed server from its own process, which raises
  macOS's question under Wallpapers' name and reports `localNetworkDenied` for
  certain; if refused, a dialog opens System Settings → Privacy & Security →
  Local Network. Only private, link-local, `.local` and single-label hosts are
  probed (this Mac and the internet aren't gated). CORS, ATS and the custom
  scheme were ruled out: the same page reaches this Mac's own LAN address
  fine. The screen saver gets the token through `saver-secrets.json` (0600;
  §10.55).
- **The server:** `Access-Control-Allow-Origin: *` on the API and media by
  default, preflights included, so `Authorization` headers work from any
  origin. Quick Connect is on by default; its code is six digits.
- **One token per DeviceId:** signing in again with the same DeviceId
  revokes that device's earlier token, and `POST /Sessions/Logout`
  revokes at once. The DeviceId is per install (the player and stage share
  storage, so they share it too).
- **Paths:** `/UserViews?userId=` and `/Items?userId=` (the older
  `/Users/{id}/Views` and `/Users/{id}/Items` still answer). The static
  stream and `Stream.vtt` answer without a token; the HLS playlist needs
  one, and `TranscodingUrl` already carries it as `ApiKey=`, so **media
  URLs are secrets** and are never logged.
- **Formats:** Chrome 155 plays the server's HLS natively (`canPlayType`
  says "maybe"), as does WebView 145, so there's no `hls.js`; a browser
  without it is offered a progressive MP4 transcode. Matroska with H.264 plays
  directly. `CodecProfile` conditions make the server transcode anything over
  the cap; 12.3 scales by width and ignores the height, so the width is the
  one that counts.
- **Subtitles:** `.en.sdh.srt` sidecars arrive with `IsHearingImpaired`;
  image tracks (DVD, PGS) arrive with `DeliveryMethod: "Encode"`, and
  asking for one puts `SubtitleMethod=Encode` in the transcode.
- **Autoplay:** muted autoplay works in the stage iframe on every host.
  Unmuted is refused without a gesture (`NotAllowedError`) except in the
  extension, which may play sound from the start. Android allows it once
  `mediaPlaybackRequiresUserGesture` is off, and the Windows app should with
  its autoplay argument (§10.25.9; not yet heard on a real PC).

**Signing in**
- **Server:** the user types its address (`http://…:8096` or an https
  reverse proxy). The player checks it with `GET /System/Info/Public`,
  shows the server's name and version, and refuses anything that doesn't
  answer like Jellyfin.
- **Quick Connect first:** `POST /QuickConnect/Initiate` returns a
  six-digit code. The panel shows it big, the user approves it from
  any signed-in Jellyfin app, and the wallpaper polls
  `GET /QuickConnect/Connect?secret=` and then calls
  `POST /Users/AuthenticateWithQuickConnect`. <!-- audit-allow: Jellyfin API path --> No password ever touches
  the wallpaper.
- **Fallback:** `POST /Users/AuthenticateByName` <!-- audit-allow: Jellyfin API path --> with a username and
  password. The password is sent once and never stored.
- **Every request** carries `Authorization: MediaBrowser Client="Wallpapers",
  Device="<host>", DeviceId="<random, per install>", Version="<manifest
  version>", Token="…"`. Media URLs can't send headers, so they put the token
  in `api_key=` instead.
- **The token** lives in `host.storage` (`wp:jellyfin:auth`). It isn't a
  setting but a catalog `secrets` key, so Export, Import and Reset never see
  it. **Sign out** calls `POST /Sessions/Logout` and forgets it. If the
  server says 401, the panel offers to sign in again; the wallpaper shows its
  idle screen.

**Choosing what plays (`source`)**
- `playlist` (the default): `/Items?IncludeItemTypes=Playlist&Recursive=true`
  fills the picker (`playlistId: ''` is the first), then
  `/Playlists/{id}/Items`.
- `library`, "for the adventurous": `/UserViews` lists the libraries, then
  `/Items?ParentId=&IncludeItemTypes=Movie,Episode,MusicVideo,Video&Recursive=true&SortBy=Random&Limit=50`,
  fetched again whenever the batch runs out. `libraryFilter` narrows it:
  everything, unwatched only, or family-friendly (PG and under).
- `favorites`: the user's favourite videos, across every library: in the same
  random batches, or with `inOrder` all of them by name (`SortBy=SeriesSortName,SortName`).
- **Order (`order`):** `shuffle` is the default; `inOrder` applies to
  playlists and favourites (libraries always shuffle). Shuffle uses a shuffle bag: each item plays once before
  any repeats, the bag is reshuffled each round, and the last item of one
  round never opens the next. The bag lives in `host.storage`, so a new
  tab carries on through the same round.
- **How much of each item (`segment`):**
  - `auto` (the default): `whole` on a computer, `clips` on Android.
  - `whole`: each item plays to the end.
  - `clips`: `clipMinutes` (1, 3 or 10) from a random point, skipping the
    first and last 5% (titles and credits).
  - `surf`: channel surfing, 20 to 40 s each with a "channel change" between
    them. This suits a wallpaper best, since a two-hour film isn't ambient.

**Playback**
- **Picking the stream:** `POST /Items/{id}/PlaybackInfo` with a device
  profile built from `canPlayType` at runtime.
  - Direct play (`/Videos/{id}/stream?static=true&MediaSourceId=…`) is
    used whenever the container and codecs fit **and** the source is
    within the tier's resolution cap.
  - Otherwise the server transcodes (`TranscodingUrl`) at the cap.
- **Resume** (`whole` only; a clip's place means nothing): the position per
  item is saved to `host.storage` every 10 s, on pause and on `stop()` (the
  newest 200), so every new tab carries on where the last one
  left off instead of restarting the film. Items under 2 minutes always
  start from 0.
- **One tab at a time:** a claim written to `host.storage`
  (`wp:jellyfin:claim`), which other tabs hear as a `storage` event, hands
  playback to the newest visible stage. The others pause, keep their
  last frame and release the decoder, so ten new tabs don't mean ten
  decoders and ten soundtracks.
  - Only a stage someone can see claims: `document.hidden` *or* the
    stage's own pause. On Android `document.hidden` is never true (the
    wallpaper and the settings screen are WebViews that stay "visible"
    behind other apps; visibility arrives as `WP.power({ hidden })`), so
    without the second check a hidden WebView reacting to a settings
    change took playback from the one on screen and kept it.
  - A tap on "Playing in another tab" takes playback back.
- **Audio (`startMuted`, on by default):** every start is muted, and a small
  🔇 shows for a few seconds. `m` toggles, as does a tap anywhere on the video
  (`tapForSound`, on by default; off, only a tap on the icon): a phone has no
  `m`, and the icon is gone after 4 s. Switching `startMuted` in the panel
  applies to what's playing. With `startMuted` off, the wallpaper tries to
  play with sound and falls back to muted if the browser's autoplay policy
  refuses (it will without a recent user gesture), then offers a "tap for
  sound" toast.
- **Reporting to Jellyfin** (`reportPlayback`, off by default; see Open
  questions): `POST /Sessions/Playing`, then `/Playing/Progress` and
  `/Playing/Stopped`.
- **Keys:** `Space` pause, `m` mute, `n`/`p` next and previous, `←`/`→`
  (or `j`/`l`, as on YouTube) 15 s back and on, with Shift a minute,
  `Home` back to the start (of the clip, for clips), `s` cycle subtitles,
  `i` show what's playing, `v` cycle the frame. `k` and `c` are the
  player's (the clock), so YouTube's `k` is `Space` here. Every key but
  Shift's minute presses the frame's own control for that action, so the
  frame answers a key the way it answers a tap (see *Controls*).

**Subtitles** (automatic, as asked)
- **Defaults:** `subtitleLanguage: 'eng'` (any ISO 639-2 code), and
  `subtitles: 'always'`. The other choices are `forced only` and `off`.
- **Picking a track,** from the media source's `MediaStreams` with
  `Type: 'Subtitle'`, in this order:
  1. a full (non-forced) track in the chosen language
  2. a forced track in that language
  3. one marked `IsDefault`
  4. none

  SDH or hearing-impaired tracks rank last within each step. Matching
  also accepts the 2-letter code and the display title, since `en`,
  `eng` and "English" all occur in real libraries.
- **Foreign-language audio:** when the audio isn't in the chosen
  language, `forced only` behaves like `always`.
- **Text formats** (SRT, ASS, VTT) come as WebVTT from
  `/Videos/{id}/{source}/Subtitles/{index}/0/Stream.vtt`, loaded as a
  `<track>` in `hidden` mode.
  - We draw the cues ourselves on the frame canvas, so they sit inside
    the TV's screen, above `host.insets.bottom`, in a style that suits
    the frame.
  - Cues redraw only on `cuechange`, so subtitles cost nothing in
    between.
- **Image formats** (PGS, VobSub) can't be drawn as text, so the server
  burns them in (`SubtitleMethod: Encode`). That forces a transcode, so
  `burnInImageSubs` (on) can be turned off to keep direct play.
- `s` cycles through the available tracks and remembers the choice per
  item.

**Frames** (`frame`)

Each frame is drawn in code, one file in `frames/`. Its static art goes on a
cached canvas built once per resize: the art with a transparent "screen" hole,
laid out around the real `<video>` element. Only small bits animate, on an
overlay canvas (`frameMotion`, off on Low). Every frame has a landscape and a
portrait layout, since a phone held upright gets a TV on a stand rather than a
tiny letterbox. The screen rect always keeps the video's aspect ratio; with no
frame, `fit` chooses contain or cover.

- **None:** the video full-bleed, contain or cover. The cheapest frame.
- **Old TV:** a 1970s wood-grain console.
  - Rabbit-ear antenna, two chunky dials (the channel dial clicks round on
    every change), a speaker grille, and a rounded CRT screen.
  - A static scanline overlay and a glass glare.
  - Between items, a burst of snow from a few pre-rendered noise tiles
    (never per-frame random pixels).
  - On pause, the classic collapse to a bright dot.
- **Big Old TV** (`big-tv`, owner idea): the Old TV's sibling, nearly all
  screen.
  - The video takes about 88% of a landscape viewport's width (less only
    where the height runs out first: about 81% at 16:9 with the controls
    along the bottom) and about 92% of an upright one's. A slim cabinet
    round the bezel, stubby legs, small rabbit ears that only just fit
    under the top edge, and the Old TV's room behind.
  - Very small controls in a thin strip: a channel knob and a volume
    knob (under 3% of the screen's width), three sliders, a red pilot
    light (dark on pause), a speaker grille and a brass badge with a star
    and no name.
  - Options, settings named `bigTv…`, shown only for this frame and read
    from `env.config`; a change repaints the art once.
    - `bigTvWood`: walnut (cathedral arches), oak (pores and ray flecks),
      mahogany (ribbon stripe), maple (curl and bird's eyes), ebony
      (brown streaks), or an enamel with no grain: avocado, tangerine,
      turquoise, cream.
    - `bigTvStyle`: `seventies` (square corners, rails with mitred
      uprights, knurled metal knobs, a slatted grille, straight legs) or
      `fifties` (a round-cornered shell, a rounder tube, brass trim,
      cream knobs with brass caps, gold grille cloth, splayed legs with
      brass feet).
    - `bigTvControls`: `side` or `below`. Upright it is always below.
    - `bigTvOrnament`: `plant`, `cat` (china, with a gold collar) or
      `none`, on a lace doily.
  - Upright, with room: the set stands on a matching stand (walnut under
    an enamel set) with a shelf of records over two doors. Any screen
    with enough wall over the set gets a sunburst clock, its hands on the
    overlay from `host.now()`, redrawn once a minute.
  - The tube is the Old TV's (`JellyfinFrames.crt`, exported by
    `frames/old-tv.js`: the wall, the glass, and the snow, power-off dot
    and rolling bar as `tube(turn)`). The overlay always draws the
    channel knob where the channel is now, since the art isn't repainted
    for a new item.
- **Mantel:** a cosy room at night, with the video on a framed screen
  above a fireplace.
  - A small fire burns below, drawn like the fireplace wallpaper's but
    much cheaper: a few baked flame sprites, flickering at 12 fps.
  - It throws warm light that pulses on the walls.
  - Stockings hang in December and a pumpkin sits there in October, from
    `host.now()`.
- **Drive-in:** a big screen under the stars, with car silhouettes and
  their tail lights at the bottom and a speaker post.
  - A projector beam with drifting dust motes.
  - The item's name on the marquee.
  - A slow car occasionally pulls in.
- **Cinema:** red velvet curtains that part at the start of each item and
  close between items, a row of seat silhouettes, and the exit signs'
  green glow.
- **Gallery:** an ornate gilt frame on a museum wall, under a picture
  light, with a brass plaque: "*Title* (Year). Moving pictures on canvas."
- **Ambilight:** the screen floats on a dark wall, and the video's colours
  spill onto the wall around it.
  - A 16×9 `drawImage` of the video, four times a second, scaled up as
    the glow. Smooth scaling blurs it for free.
  - No `getImageData` and no `ctx.filter`, so it stays within §4.8.
- **Camcorder:** a viewfinder.
  - `REC ●` blinking, a battery icon, a date stamp (`host.now()` thirty years
    back, in the 1990s orange), corner brackets, and an occasional zoom jitter.
- **VHS** (`vhs`, same file): a black CRT on a silver VCR whose display blinks
  12:00, a `PLAY ▶` on-screen display, and tracking noise when items change.
- **Porthole:** looking in through a submarine's brass viewing port, an
  oblong one (a round one would crop away half of a wide film), with bubbles
  drifting up past the glass and the odd fish.
- **Arcade:** a cabinet with the item's title lit on the marquee, side art
  and a joystick; `INSERT COIN` blinks between items.
- **Seasonal:** picks the frame by date: Mantel in winter, Drive-in in
  summer, else the Old TV.
- **Three for Christmas** (owner idea), sharing
  `frames/christmas-kit.js` (`JellyfinXmas`: strands of lights, fir,
  bows, holly, baubles, presents, a tree, the mantel's fire, a window on
  the snow). Their options are settings named `xmas…`, shown in the panel
  only while their frame is chosen, and reach a frame as `env.config`; a
  change to one repaints the art once.
  - **Christmas Lights** (`christmas-lights`): the video nearly full
    screen in a thin bezel, a string of lights hung round it. Options:
    big or mini bulbs, a fir garland along the top, bows and holly. An
    upright phone's spare room gets hanging baubles and a row of presents.
  - **Snowed In** (`snowed-in`): a den. A flat-panel TV on a low bookcase
    in front of a wide window, snow falling on pines and a lamp post
    outside; to one side a fireplace in a wood-panelled chimney breast
    (raised panels, a slate slip round the firebox, a stone hearth) with
    a garlanded mantel, stockings, a wreath and a cat on the rug; a tall
    bookcase and a small lit tree with presents on the other. Upright:
    the TV on the wall under the window, fire and tree below. Options:
    the snow (light, heavy, blizzard), the fire lit or not, the cat.
    Painted in gouache with Snow Globe's brushwork (`SnowGlobeArt.strokes`,
    so the frame loads `snow-globe/globe-logic.js` and `globe-art.js`):
    the room is laid in flat and lit (the fire's pool, moonlight round
    the window, the tree's glow, contact shadows) at about one pixel per
    CSS pixel (1500 px at most), then brushed in three widths. Where the
    form gives no direction the brush runs along the floor, down the
    panelling and across the plaster in a slow diagonal, never at random,
    which reads as stipple. The cat is Snow Globe's Harry curled asleep
    (its parts brushed finer on their own, a tail that wraps the front to
    the chin), drawn on a layer of its own so the room's light falls on
    it: firelight from the hearth side, or the dim blue with the fire
    out. Bulbs, fire, snow and the TV stay crisp.
  - **Christmas Tree** (`christmas-tree`): a floor-to-ceiling tree, and
    the video in an ornament shaped like a little red television hung on
    it. Presents heaped below with a teddy bear, milk and biscuits on a
    table, snow at the window. Options: the ornament's size (its screen
    is 30%, 42% or 58% of the tree's width), the topper (star, bow, none),
    the presents, the snow.
  - All three: light colours (every colour, warm white, blue and white,
    red-white-green) and pattern (twinkle, chase, slow fade, steady).
  - Cost: the overlay draws one baked glow per bulb, the flakes as small
    rects (clipped to the panes, less whatever stands in front of them)
    and the fire's baked tongues at 12 fps; one still picture on Low.

Frames are a registry (`JellyfinFrames.add`; the contract is at the top of
`jellyfin-frames.js`): `layout`, `paint`, `idle` and `cue`, and optionally
`tick`, `transition` and `flash`, so a new one is a single file. `JellyfinFrames` also has the helpers they
share (`seeded`, `hash`, `clamp01`, `bake`, `heat`). Colour
treatments that suit a frame (a touch of sepia for the old TV) are CSS
`filter` on the `<video>` element: GPU, not canvas. This is the one exception
to §4.8, because it can stop the video using a hardware overlay; it is the
effect `videoFilter`, off on Low.

**Energy**

Video is the most expensive thing this project will ever show, so the
default is to spend as little as possible.
- **Let the compositor do it.** The video stays a real `<video>` element,
  never drawn into a canvas every frame, so decoding stays in hardware
  and the browser can use an overlay plane. The frame canvas then idles
  (§4.8 idle frames) except for its few animated bits.
- **Cap the resolution on the server** by tier. Low asks for 480p, Medium
  for 720p, High for the source up to 1080p (`maxResolution` overrides
  it). Decoding cost scales with pixels. The server pays for the
  transcode, which a home server is for.
- **Power policy (§4.8):**
  - On battery: a 720p ceiling.
  - Battery saver or under 20%, and any time on battery on Android: **poster
    mode.** No video at all. The item's backdrop
    (`/Items/{id}/Images/Backdrop`, else its Primary) is shown in the same
    frame with a slow Ken Burns drift and its title, and moves on every 3
    minutes. `posterMode` can force it everywhere, or never.
- **Pause for real.** `onPause` pauses the video; `stop()` also
  clears `src` and calls `load()` so the decoder is freed. A hidden tab
  never decodes.
- **Catalog:** `cost: 'high'`, `effects: [['ambilight', 'medium'],
  ['videoFilter', 'medium'], ['frameMotion', 'medium']]`.
- **Android:** a video playing behind the home screen all day is the worst
  case for battery. There `segment: 'auto'` means clips, and poster mode on
  battery means full video only plays while charging.

**Network**
- **Catalog:** every other wallpaper's host is fixed and checked in three
  places (catalog, `URL_ALLOW`, `host_permissions`); here it is whatever the
  user types. `network: 'user'` declares "a single origin the user types". The
  tests accept it in place of a host list, and the audit still forbids any
  real server address in the repo, docs and fixtures.
- **Extension:** no host permission is needed, for the API or the video.
- **When the page can't reach the server,** the panel says why
  (`JellyfinLogic.blockedBecause`, `explain`): an
  http hostname or Safari from an https page, a local-network prompt or
  permission to allow, or simply no answer.
- **Offline or server down:** the frame's idle screen, never a blank one
  (the old TV shows a test card with "NO SIGNAL"). It reconnects after 5 s,
  doubling to 5 minutes.

**Settings** (defaults in brackets)
- `server`, `source` (playlist), `playlistId`, `libraryId`, `libraryFilter`
  (all), `order` (shuffle), `segment` (auto), `clipMinutes` (3)
- `startMuted` (on), `volume` (0.6), `tapForSound` (on)
- `subtitles` (always), `subtitleLanguage` (`eng`), `burnInImageSubs` (on)
- `frame` (Old TV), `fit`, `showTitle` (on), `showControls` (on), and the
  frames' own `bigTv…` and `xmas…` options (above)
- `maxResolution` (auto, 480, 720, 1080, 2160), `posterMode` (auto, always,
  never), `reportPlayback` (off)

**Controls** (`showControls`, on; `jellyfin-controls.js`)

Every frame carries play/pause, 15 s back, 15 s on, the one before, the
next and the sound, as part of its own art, so they belong to the scene
rather than sitting on it:

| Frame | Pause | −15 / +15 | Previous / next | Sound | The screen answers |
|---|---|---|---|---|---|
| None, Ambilight | ▶❚❚ | ◀◀ ▶▶ (15) | ⏮ ⏭ | 🔈 | a round badge |
| | *a translucent transport bar at the foot of the picture, shown while the pointer moves and for 3 s after; a first tap brings it, and only then do its buttons answer* | | | | |
| Old TV | POWER (its lamp lit while playing) | the FINE TUNING dial, turned left or right | the channel dial, left or right | SOUND / MUTED | green OSD capitals |
| Big Old TV | POWER (the pilot jewel) | the fine-tuning knob | the channel knob | SOUND | green OSD capitals |
| Camcorder | PLAY/STILL | REW / FF | SEARCH − / SEARCH + | MUTE | dot-matrix words |
| VHS | PLAY on the deck | REW / FF | CH ▼ / CH ▲ | the TV's chin button | VCR on-screen text |
| Arcade | the red button | the joystick, pushed left or right | the green button (CONTINUE?) / a coin slot | the yellow button | the pixel font |
| Cinema | the red stop tab, or either curtain (intermission) | the yellow stop tabs | the black stop tabs | the white tab | intertitles; the reel-change cue dot |
| Drive-in | the middle chrome push button | the outer push buttons | the TUNING knob (the needle moves; headlights flash) | the VOLUME knob | the badge |
| Mantel | the red key on a remote on the shelf (on the rug, in a row, upright) | ◀◀ / ▶▶ | CH − / CH + | MUTE | the badge; the remote's light winks |
| Porthole | the engine-order telegraph's STOP | HALF ASTERN / HALF AHEAD | FULL ASTERN / FULL AHEAD | the voice pipe | the order, repeated |
| Gallery | the gold key of an audio guide on its wall bracket (on the bench, upright) | ◀◀ / ▶▶ | ⏮ / ⏭ | 🔈 | the badge; the guide's green display |
| Christmas Lights | baubles with glyphs: above the picture (upright), or lowered from the top strand while the pointer moves | | | | the badge |
| Snowed In | baubles hung from the TV's bookcase (the shelf, upright) | | | | the badge |
| Christmas Tree | baubles beside the ornament (a row under it where the tree is narrow) | | | | the badge |

- **The contract** (header of `jellyfin-controls.js`): a frame's
  `layout()` returns `L.controls`, rects with an `action`, or `actions` and
  a `split` for a knob or a stick that goes two ways, and a `draw(ctx,
  state, env, control)`. It paints them at rest in the art. The overlay
  draws a control only while it's hovered or pressed, over its still self,
  so the art isn't repainted for a press; a control whose look follows
  playback (the POWER lamp, the radio's needle, the telegraph's lever, the
  baubles) is drawn by the frame's `tick` instead. `frame.flash` draws the
  answer in the frame's own style; without it, a round badge.
- **Hitting:** taps come through `host.gestures`, so a page swipe never
  presses anything. Every control's target is at least 44 px each way
  (each half of a split one 44 px wide), grown about its centre; a point
  inside a drawn rect wins, else the nearest centre among the grown
  zones. Controls are tried first, before `tapForSound` and the 🔇 badge;
  a tap that misses them still switches the sound as before. They answer
  only while signed in and playing (or showing a poster or loading).
- **Feedback:** hover (mouse only) lights a control and shows a tip with
  its key; a press animates for 420 ms and the screen answers for 1.1 s.
  Presses draw at the press rate; once both are done the overlay goes
  quiet again (on Low, no frames between presses).
- **Transcodes seek by starting again.** A transcode is a stream the
  server makes as it goes, so there is nothing ahead to seek into, and
  seeking back in it is unreliable. ±15 on a transcode asks for a new
  `PlaybackInfo` with `StartTimeTicks` at the new place and plays the new
  stream as the same item: no title card, no 'change' transition, no new
  report, the clip's end kept. Presses within 450 ms add up and ask once.
  The transcode's subtitles keep the film's times, shifted by the offset,
  as at a resume. Direct play just sets `currentTime`.
- **Hard-won facts:**
  - `k` and `c` are the player's own (`PLAYER_KEYS`, checked in
    `tools/tests/clockface.test.mjs`), so the YouTube trio is `j`, `Space`,
    `l`.
  - The 24 s smoke fixture ends a few seconds after +15 from its start:
    a check that waits after a forward skip sees the next item's change.
  - A frame that draws a control live must also skip it in `draw`, or a
    hover draws it twice.
- **Off** (`showControls: false`): `L.controls` is empty, the art is
  painted without them, and taps behave as before.
- **Tests:** `tools/tests/jellyfin-controls.test.mjs` (the hitting) and
  `jellyfin.test.mjs` (`jellyfin-logic.js`: addresses, subtitles, the bag,
  clips, the device profile). Smoke (`tools/smoke/checks/jellyfin.mjs`, with
  the mock server in `tools/jellyfin-mock.mjs`) taps every control on every
  frame with real mouse events and checks each action took, drives the keys,
  seeks a transcode (one `PlaybackInfo` with `StartTimeTicks` for two quick
  presses) and checks the overlay goes quiet after a press on Low.

**Privacy:** titles in the panel and on frames come from the user's own
server and stay on screen only, as `textContent`. Logs never include the
server address, token or titles. The smoke run's mock server uses
made-up titles such as "Test Pattern No. 3".

**The mock server** (fixtures at `jellyfin.invalid`; `make jellyfin-mock`)
keeps one token per DeviceId, as a real server does, so the smoke run signs
each fresh page in as its own device: with one shared device, the next page's
sign-in revoked the token of the page still running, and its last
PlaybackInfo came back 401 now and then on CI. A check that skips waits on
`m.playing` (set once the server has answered), not `m.item` (set the moment a
skip starts).
