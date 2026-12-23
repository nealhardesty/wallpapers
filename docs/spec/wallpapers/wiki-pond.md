### 10.19 Wiki Pond (`wiki-pond`, owner pick)

Every edit to Wikipedia, live, as a ripple on a dark pond. The size of the
ring is the size of the change; its colour says who made it.

- **Inspiration:** Hatnote's *Listen to Wikipedia*. Nothing is copied; it has
  a line in `THIRD_PARTY.md` as an inspiration.
- **Data:** Wikimedia EventStreams over server-sent events,
  `https://stream.wikimedia.org/v2/stream/recentchange` (keyless, `*` CORS).
  Canary events are dropped, and the rest filtered to the wikis chosen in
  `wikis` (default English only, a few events a second; twelve are offered, or
  all of them, which is far busier, so ripples are capped at 8 a second). The
  server can't filter by wiki.
- **Mapping:** additions grow rings outwards, removals pull them inwards; ring
  size is log2(1 + |Δbytes|); colour tells registered users, bots, temporary
  accounts (`~` names) and anonymous ones (IP names) apart; a new article is a
  lotus that opens. Sound (off by default) is a pentatonic note per edit.
- **Titles:** off by default. These are other people's live edits, and
  vandalism happens; with `titles` on, a title fades briefly beside its
  ripple, plain text only.
- **Offline:** a quiet pond with occasional rain ripples and a small
  "waiting for edits" note. It reconnects after 1 s, backing off to 60 s while
  failing; a 45 s silence reopens the stream.
- **Power:** the stream closes on `stop()` and `onPause`. `listen: 'auto'`
  keeps it open on a computer and listens in bursts on Android (30 s on, 90 s
  off, the catch spread over the gap); `always` and `bursts` pin it. `cost:
  'medium'` for the radio, even though drawing is cheap.
- **Settings:** `wikis`, `bots` (show, hide), `titles`, `sound`, `listen`,
  `palette` (moonlit, koi, lotus, mono).
- **Smoke:** a synthetic SSE fixture with made-up titles and users, never a
  recording of the live stream.
