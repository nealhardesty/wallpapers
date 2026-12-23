### 10.36 Pocket Hockey (`pocket-hockey`, owner pick, 2026-11-15)

From an idea list the owner shared ("three-on-three hockey with
exaggerated skating physics, ricocheting pucks, and tiny goalies ...
players develop signature moves, and teams build statistics across a
season; occasionally a goalie scores an improbable goal"). One of three
sports wallpapers; the owner chose a different look for each (this one
top-down pixel art), a league that persists, and seasons that only advance
while watched. Nothing real is named: the towns are on no map, and the
ice resurfacer is "Old Smoothie".

- **The league (`HockeyLogic`, pure, seeded, unit-tested).** A league and a
  game are plain data that carry their own dice (`rng`), so a seed plays
  the same game and a stored one carries on exactly.
  - *Clubs:* eight, fixed (Mount Mitten Yetis, Port Pickle Walruses,
    Biscuit Falls Gravy Boats, Snowglobe City Narwhals, Cocoa Springs
    Marshmallows, Fort Flannel Lumberjacks, Noodle Harbour Honkers, Tin
    Whistle Teakettles), each with colours, a rink and a mascot. Seven
    players each: two lines of centre, wing and defender, and a goalie.
    Speed, shot, hands, checking and wits (0 to 1), an age and a peak; no
    surname twice in the league, so a caption can use it alone.
  - *A season:* fourteen rounds of four games (everyone twice, home and
    away); two points a win, one for losing after regulation; the top four
    play best-of-three semi-finals and a final for the Big Biscuit Tin.
    One game a round is watched (`featured`: the followed club's, or the
    best-placed pair's); the others are played unwatched by the same
    simulation, seeded from the league and the fixture.
  - *The summer (`nextSeason`):* best player, best goalie, most hits;
    ratings drift up to a player's peak and down after; up to two a club
    retire and a rookie takes each place (the low finishers get the better
    ones); now and then a trade; a new schedule.
- **A game.** The rink is 200 × 100 with rounded corners; nets behind goal
  lines at ±82. Stepped at 60 Hz.
  - *Physics:* a skater pushes toward a target with limited force, so he
    arcs and overshoots; bodies push apart, and a meant check (or a hard
    enough accident) knocks one down, as does charging a goalie. The puck
    slides, bounces off boards, posts, the outside of a net and bodies, is
    carried on a stick, and scores by crossing the line between the posts.
    A goalie is a small body who shuffles along the line from puck to net
    and, a few steps after seeing a shot, lunges to where it will cross:
    saves are geometry and reaction time, not a dice roll.
  - *Steering:* the side without the puck sends its nearest at the
    carrier, keeps one between him and the net and marks the rest in their
    passing lanes; the side with it has a trailer and men looking for the
    most open spot; a loose puck goes to whoever can meet it first (by
    where it will be). A carrier thinks a few times a second: shoot (by
    range, angle and lane), pass (by lane, room and what the receiver
    could do), or clear it off the boards.
  - *Signature moves:* eleven kinds by position (slapshot with a wind-up,
    wrist shot, spin, stickhandle, burst of speed, one-timer, saucer pass,
    body check, poke check, glove save, kick save), each changing what the
    player can do and each given its own name ("the Turbo Teacup"). About
    half the founders have one; the rest, and every rookie, grow one from
    goals, assists, hits and saves, by what they are good at, and it is
    polished with use (three levels).
  - *The clock:* three periods (45 s, 75 s or 2 min); lines change on the
    fly and at stoppages; a side one or two down late in the third pulls
    its goalie for a fourth skater; level after three is two-on-two
    overtime, then both nets empty until a goal (on shots after 90 s more,
    which the tests have not seen happen). A goalie holding the puck with
    the far net empty heaves it there, and it goes in about one game
    in a hundred.
  - Measured over 400 unwatched games at the normal length: 5.5 goals a
    game (1 to 15), 24 shots on goal, 13 knockdowns, one game in seven
    past regulation, the home side winning 54%, and the better-rated side
    seven in ten.
- **The show (`PocketHockeyAnimationManager`).** A card before the game,
  the game, a card between periods while the resurfacer does three laps
  and a pass up the middle, three stars after it, the table (or the
  series), and on. The other games' scores arrive in a corner and on the
  cards. A goal: a band across the ice, the lamp, the scorer's end of the
  crowd on its feet, flashes. A hat trick or a goalie's goal: hats. The
  final: the winners empty their bench and skate rings round the captain
  and the tin, the mascot beside him, paper falling; then the summer's
  news, and banners for past champions hang in the corner. Playoff beards
  grow by the game. The announcer has one over-excited line at a time.
- **The look (`HockeyArt`).** Everything is drawn in code at the picture's
  own resolution: a 5×7 font; the arena baked per game pixel by pixel from
  the rink's geometry (so an upright phone simply stands it on end, the
  benches down the left); figures rasterised from above into a small grid
  in sixteen directions and a few poses, outlined, and kept; the home side
  in its colours and the visitors in white.
- **State:** `host.storage` keys `league` (saved when founded and after
  every game) and `game` (the game in progress, every five seconds of
  play, at each goal and period, and on pause). A new league opens in the
  middle of a first period; a returning one resumes at the step it left.
  Never in thumb mode. The panel's "Found a new league" starts again, and
  a status line says where the season is.
- **Tests.** Unit (`tools/tests/pocket-hockey.test.mjs`, 12): the league and
  schedule; 72 games that end, plausibly, with every body and the puck
  inside the boards at every step; a strong side beating a weak one most
  times, not all; the same seed, and a game put through JSON mid-shift,
  ending identically; a stored league finishing its season identically;
  seven seasons rolling over whole; moves grown and polished; the goalie's
  goal; litter; the resurfacer's path. Smoke: mid-game on frame one, a
  goal called and saved and resumed by a new tab; the break, the
  resurfacer's stripe, the scores from elsewhere, the final horn, the
  table and the next game; the final, the tin and season two; the
  goalie's goal; a phone, and its taps.
- **Not built:** sound; penalties, icing and offside; ends swapped between
  periods; a coach; more than the one arena look; trading by merit.
