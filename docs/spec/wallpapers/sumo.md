### 10.35 Sumo Championship (`sumo`, owner pick, 2026-11-15)

From an idea list the owner shared ("two miniature sumo wrestlers attempt
to force each other out of a circular ring ... each has strength, balance,
agility and aggression ratings; a tournament bracket automatically
progresses, complete with promotions and demotions"). The first of three
sports wallpapers; the owner chose a different look for each (this one a
side-on woodblock print) and seasons that only advance while watched.

**In Japanese (owner, 2026-11-15: "actual Japanese style names, in
kanji/hiragana; make it Japanese themed").** Ring names are built as real
ones are (a word, sometimes の, an ending such as 山, 海, 龍, 錦), each
with its hiragana reading, a romanisation and an English meaning. The
first words are ones no stable would choose (団子 dumpling, 河馬 hippo,
昼寝 afternoon nap, 布団 futon), which keeps the fun and makes a clash
with a real wrestler's name unlikely; it cannot be ruled out, since no
list of real names is consulted. Stables are invented; the six
tournaments are named by season or month (初場所, 春場所, 夏場所,
七月場所, 秋場所, 十一月場所), never by a city. Ranks (横綱, 大関, 関脇,
小結, 前頭三枚目), days (初日, 中日, 千秋楽), techniques (寄り切り,
叩き込み, うっちゃり), the standings (星取表) and the news (新番付:
優勝, 昇進, 陥落, 引退, 新入幕) are the sport's own words. The title is
written downwards. `gloss` (on by default) puts readings in Roman letters
and meanings in small English under the Japanese. A device that cannot
write Japanese (`SumoArt.hasKanji`: two characters drawn once and
compared, the one pixel read in the wallpaper) gets Roman letters and
English instead: headless Chrome in CI is such a device.

- **The rules (`SumoLogic`, pure, seeded, unit-tested).**
  - *Wrestlers:* sixteen, each with strength, balance, agility, aggression
    and weight (0 to 1), an age and a peak. No first word is used twice on
    a sheet, and no whole name twice in two hundred.
  - *A bout:* two bodies on the ring's east-west line (the bales at ±1),
    stepped at 60 Hz. After the charge they move as a pair, pushed by the
    difference of their drives. Each has `poise`: thrusts, a fast retreat,
    standing on the straw and failed tricks spend it, and at zero he goes
    down. Every half second or so each picks a move by its worth just
    then: push, thrust, belt grip, pull, throw, sidestep, brace. The
    technique is named from how it ended (eleven of them: `yorikiri`
    frontal force-out, `hatakikomi` slap-down, `utchari` backward pivot
    throw at the edge ...). A sidestep at the charge is rare, and the
    weaker, nimbler man's trick. Bouts run 2 to 25 s, about 5 s typically;
    the top of the sheet beats the bottom about four times in five.
  - *A tournament:* fifteen days, a round robin (everyone meets everyone
    once), ordered so the top man meets his nearest rivals last and each
    day's best pair fights last. Most wins takes the cup, after a playoff
    if shared.
  - *The new sheet (`nextBasho`):* places move by wins over losses; two
    cups running make a Yokozuna, who is never demoted but retires after
    two losing tournaments; the old retire; with the lowest losing
    records that makes two leaving, and two rookies come up (one in four
    a prodigy). Ratings drift up before a wrestler's peak and down after.
- **The show (`SumoAnimationManager`).** Per bout: enter, salt, stomp
  (east then west), crouch, the bout, the referee's fan and a caption,
  leave. After a day: the standings, with each record as white and black
  discs. After the fifteenth: the cup and a prize, then the news of the
  new sheet. `ritual` off skips salt and stomps except in a day's last
  bout; `pace` scales the ritual. An upset (a Yokozuna beaten, or a man
  seven places lower winning) brings cushions down.
- **The look (`SumoArt`).** Flat colours in one dark line, an indigo wash
  at the top of the sheet, paper grain. The hall (banners with crests that
  mean nothing, the crowd, the hanging roof and its four tassels, the clay
  platform and its ring) is one canvas painted per size; each frame draws
  it, the referee and two jointed figures. Evening by `host.now()` (after
  six) or pinned. An upright phone hangs the banners across the top.
- **State:** the league is `host.storage` key `world` (plain data, saved
  after every bout; never in thumb mode). **Keys:** `N` to the finish, or
  on to the next thing; `B` the ranking sheet. A tap throws a cushion
  (`touch`). The panel's "Found a new league" starts again.
- **Tests.** Unit (`tools/tests/sumo.test.mjs`): names, the schedule, 1,500
  bouts all ending with a fitting technique, the better man usually but
  not always winning, thirty tournaments keeping a whole sheet, a saved
  league carrying on. Smoke: in the ring on frame one, a bout decided and
  saved and resumed by a new tab; the last day through the cup to the next
  tournament; a phone's layout and a tap.
- **Not built:** sound; the lower divisions (only two names a tournament
  cross the line); special prizes.
