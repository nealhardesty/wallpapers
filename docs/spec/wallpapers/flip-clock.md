### 10.54 Flip Clock (`flip-clock`, owner request)

A big split-flap desk clock, white on black: two cards, hours and minutes,
12-hour with a small AM/PM, the date on a line above. Owner: "the big theme
here is configurable. retro look by default. fun. whimsical options as
well." Used mostly as a desktop browser tab and the Mac screen saver.

**Decided (owner):** no alarms; countdown timers and a stopwatch, yes.
Weather and headlines are opt-in, off by default; Wikipedia first, Hacker News
as an option, a *skip grim stories* filter, and *hide at night* off by
default. Santa hat Dec 10–26 (Neko's window). Taps do nothing until *Tap
controls* is on. Android buzzes through the app (VIBRATE permission,
`WallpapersApp.vibrate`). Nothing is written in the corner: no data credits
and no sound hint on the clock; the sources are credited in THIRD_PARTY.md,
and the panel's status line says how sound starts.

**Files.** `flip-logic.js` (pure: the face, words and fuzzy time, Roman,
dates and their extras, sun times, the dimmer's night, burn-in orbit, chimes
and quiet hours, haptic patterns, timers and pomodoros, headline cleaning and
the grim filter, the weather line), `flip-art.js` (themes, the 5×7 pixel
font, cards (a weather icon or the moon on a card too), seven-segment digits
and fourteen-segment letters, VFD, LCD, Nixie, dot-matrix and CRT glyphs,
pixel weather icons, baked lines), `flip-sound.js` (`FlipNoise`, 33 seamless
loops baked at 32 kHz: colours of noise, rain, storm, water, wind, fans,
engines, crickets, campfire, a ticking clock, heartbeat, purr, vinyl,
binaural beats; `FlipSound`, Web Audio: noise beds with a tone control,
chimes, timer rings, card clacks), `flip-clock.js` (the manager). It loads
Weather's `weather-data.js` and Neko's sprites and hats.

**Faces.** Flip cards and a Solari board (one card per digit, riffling
through the digits between), seven-segment LED, VFD, LCD (a grey-green
glass, unlit segments ghosted), Nixie tubes (the hourly cathode roll),
dot matrix and CRT. Time as digits, words ("NINE FORTY-FIVE"), fuzzy
("ALMOST QUARTER TO TEN") or Roman. Seconds small beside, as a third card,
or a bar. Themes (classic, noir, paper, amber, green, red, ice, cyan,
nixie, lcd, solari, mustard; *auto* takes the face's own). Portrait stacks
the cards; landscape lines them up.

**Everything wears the face** (owner: "the theme to be the flip digits for
everything … AM/PM must absolutely always be the flip theme").
AM and PM are always the face's: on the card faces a little split-flap card
of their own, hanging left of the hours on the cards' baseline (the small
seconds hang right; the cards stay centred) that flips at noon and
midnight; on the glyph faces two of the face's own glyphs at the top left,
as on a bedside clock. The lines' font defaults to *The clock's own*
(`lineFont: 'face'`): every line is a row of small flaps, one a character
in the card font, upper case as a station board's, a weather icon or the
moon on a flap of its own, parts apart by a gap and a dot flap; on the
glyph faces the face's glyphs instead (an LCD's glass and a CRT's screen
behind them too). The segment faces spell letters in fourteen segments,
as alphanumeric LED and VFD displays did (`FlipArt.SEG14`); the time's
digits keep seven. Flaps flip in a wave from the left when a line
changes, and a new one flips in from blank; headlines arrive as the panel
says: *riffling* forward through the drum (`FLIP_DRUM`, the last 5–11
letters before each), *typed* one flap after another, *fading* as a
plain wave of flips (flaps don't fade), or just there. The
flaps' letters take the lines' brightness, the flaps stay solid. The tap
strip's buttons are cards on a card face, and New Year's Eve counts its
last ten seconds down on the clock's own cards, then HAPPY and the year.
The pixel font and the others stay as choices. Cost: a flap is a baked
card per character, size and colour (up to 900 kept); a small flap flips
by a veil, not the scratch canvas; a screen of riffling headlines is
about 5 ms a frame on a 4×-slowed phone, idle as before.

**Lines.** The date above, below, inline or as its own row of cards, in the
clock's own flaps by default (or the pixel font, or a typeface); extras: the
moon, ISO week, day of the year, a countdown to the next solstice, equinox or
holiday within 14 days. The weather line below (a pixel icon, now, high and
low, rain coming, sunrise or sunset, notes) from Open-Meteo once a place is
set (§10.1, §10.2). Headlines under it: Wikipedia's *In the news*
(`api.wikimedia.org` featured feed, today's in UTC or yesterday's), Hacker
News's top stories, or both in turn, cleaned, shortened at a word, grim ones
skipped (`FlipLogic.GRIM`), as a list or one at a time, revealed by riffle,
typing or a fade. Fetched every 30, 60, 120 or 240 minutes (60 by default);
the last ones saved in `host.storage`.

**Night and burn-in.** The dimmer: off, a schedule (22–7, with a fade),
sunset to sunrise (from the saved place), or always; styles plain, red,
amber, candle (a slow flicker) or outline (cards drawn as lines); a key or
the mouse wakes it for a while; *dim after idle*; things to hide at night
(seconds, the date, weather, news, the cat). Burn-in care: the clock
orbits a few pixels each minute (golden-angle steps), drifts slowly round
the screen if asked, caps the ink's brightness, and can wipe the screen
with an inverse sweep every hour.

**Sound and buzzes.** Noise off by default; one or two layers, volume,
tone, a sleep timer that fades out, quieter at night. Chimes on the hour,
half or quarter (bell, Westminster, ship's bells, cuckoo, beeps, a singing
bowl, a meow), counting the hours or not, silent in quiet hours. Web Audio
starts at the first click or key on the clock (browsers insist). Buzzes on
the hour, the minute or a timer's end, counting the hour if asked: the
Android app's `WallpapersApp.vibrate(json)`, else `navigator.vibrate` on a
touch screen after a touch.

**Timers.** T starts the default timer (shift: clear); W a stopwatch;
presets in the strip when *Tap controls* is on (tap the clock for it, tap
the cards to pause); pomodoros (25/5, 15 every fourth). Shown on the cards
or on a line; a finished one rings for a minute. A running timer survives
a reload; one that ran out over a minute ago is dropped.

**Whimsy.** Neko's cats now and then: a dash across, a wash, a scratch, a
perch on the cards, a nap at night, in the chosen coat (no neon or
rainbow), the Santa hat in season. Card clacks. A New Year countdown on
the cards and confetti.

**Pacing.** Nothing moves between flips, so the stage idles to the next
minute (`host.idleUntil`), or the next second with seconds, a blinking
colon or a timer showing (on the timer's own beat). About 1% busy on Low, in a
run that isn't in `bench/results.json`.

**Keys.** `S`, `H`, `L`, `T`, `W`, `N`, `D`, `M` and `R`.

**Tests.** `tools/tests/flip-clock.test.mjs` (the logic, every sound bakes
finite and seamless, the panel lists every sound, every letter and digit
in fourteen segments); smoke checks: a minute flips, AM turns to PM on its
card at noon, the date as flaps, an LED's AM/PM in its glyphs, pixel lines
make no flaps, the New Year countdown on the cards, the weather icon on a
flap, L through every face, the timer rings, the cat and its hat, the
night red and woken, both feeds against fixtures with the grim story
skipped, offline, and the noise starting on a click.
