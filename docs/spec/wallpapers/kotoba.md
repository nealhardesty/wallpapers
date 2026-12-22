### 10.46 Kotoba (`kotoba`, owner request, 2026-11-30; **built 2026-11-30**)

Japanese flashcards as a wallpaper (言葉, "words"): a card shows its
question, turns over to its answer, and the next is dealt. The owner is
learning to read: hiragana above all, then katakana, kana words and
sentences, the kanji of signs and menus, and the JLPT levels for later.
**Passive by design** (owner: "passive for now, no need for grading"): no
scoring, no audio ("maybe someday"). Nothing in it stops either being added.

**Decks.** Each has a mix setting from 0 to 10: 0 leaves it out, and the
numbers are the odds a card comes from that deck (10 against 2 is five times
as often). Defaults in brackets.

| Deck | What it holds |
|---|---|
| `hiragana` (10), `katakana` (4) | The chart, by `kanaSets`: the 46, the 25 voiced, the 33 combined (きゃ), and for katakana 17 loanword sounds (ファ, ティ). Most carry an example word (あ: あめ, rain) |
| `words` (3) | About 380 everyday words in hiragana and 120 loanwords in katakana, past the first lessons; `basics` adds 80 first words |
| `phrases` (2) | About 100 short sentences in kana, a traveller's and a first textbook's |
| `signs` (2) | 170 kanji words from exits, stations, roads, shop doors, price tags, menus and calendars |
| `n5Words` … `n1Kanji` (0) | Ten decks, words and kanji for each JLPT level: about 7,700 words and 2,200 kanji. Off by default |

**Where the cards come from.**
- The first five decks are written by hand in `kotoba-data.js`, as
  `'japanese|english'` lines (`'kanji|kana|english|sign'` for signs). In a
  sentence a space parts words and `_` joins a particle to its word
  (`えき_は どこ です_か`).
- **No romaji is stored anywhere.** `KotobaLogic.romaji` derives it from the
  kana (Hepburn), so a card's romaji can't disagree with what it shows. は,
  へ and を read wa, e and o only where `_` marks them as particles. Long
  vowels go under a macron (`hepburn`: tōkyō) or stay as written (`kana`:
  toukyou). A verb (its English starts "to ") keeps a final う apart: おもう
  is omou. Known limit: a long vowel that spans two kanji of one word
  (場合, baai) is still written with a macron; "as written" avoids it.
- The JLPT decks are **generated** by `make kotoba-data`
  (`tools/kotoba-data.mjs`) into `data/n5.js` … `n1.js` from pinned commits
  of two open lists (THIRD_PARTY.md): they are data under **CC BY-SA 4.0**,
  not MIT, and say so in their headers. There has been no official JLPT
  list since 2010, so the levels are those lists' estimates. Kanji are in
  order of frequency.
- **A level's file loads only when one of its two decks is above 0**: the
  manager appends the script itself (about 420 KB for all five, none by
  default). Until it arrives, and with every deck at 0, a card says so
  rather than leaving a blank wall.

**A card's faces** (`KotobaLogic.faces`, pure): the question, then the
answer. Something written in kanji gives its kana reading first, then its
meaning (`reveal: 'steps'`; `'once'` shows both together). `direction` can
put the English or romaji first, or mix both ways. `romaji` shows with the
answer, with the question too, or never; a kana card's answer *is* its
romaji, so it always shows there. Sentences colour their particles
(`particles`) and keep spaces between words (`spaces`). A single kanji's
answer lists its on (音) and kun (訓) readings.

**Time.** `questionSeconds` and `answerSeconds`, plus `lengthBonus` seconds
for each character past the fourth (8 s at most), so a sentence stays up
longer than a kana.

**Order.** `shuffle` deals each deck like a pack: every card once before any
again. `order` goes front to back. `focus` keeps a small hand (`focusSize`)
going round, the least seen first, and swaps a card for the next in the deck
once it has been shown `focusRepeats` times. The last two keep each deck's
position in `host.storage` (`progress`); shuffle saves nothing.

**Look.** Four themes (washi paper, indigo night, blackboard, sumi ink), a
traditional pattern behind (seigaiha, asanoha, shippō), an accent colour,
and the deck's seal in the card's corner. **The sign deck's questions are
drawn as the sign itself** (`signArt`): a green exit plate, a station name
board, the red stop triangle, a blue road sign, hazard stripes, a
red-bordered prohibition, a hung wooden shop board, a metal door plate, a
price tag, a wooden menu slat written top to bottom, a calendar page, an
enamel plate. Each sign in the data names its painter (`KotobaArt.SIGNS`).

**Fonts.** System stacks only (§7.3): gothic, mincho, rounded, and
*textbook* (the kyōkasho faces, with the handwritten shapes of き, さ and り
a learner should know), a different one each card (`mix`, to practise
recognising the same kana in every face), or a typed family name, sanitised
as the clock's is. English and romaji have their own stack and weight. A
device with no Japanese font gets a toast saying so.

**Cost.** Every face is baked to its own canvas when the card is dealt. A
turn moves those bitmaps for under a second; between turns nothing is drawn
and the stage sends no frames (`host.idleUntil`). The timer line under the
card is one element shrunk by a CSS transition. Under 1% busy on every tier
of `make bench`. Not `motion: 'slow'`: a flip at 10 fps would stutter, and
it idles anyway.

**Keys:** N or Space turns the card now or deals the next, B goes back one,
H holds a card, R cycles romaji. A tap does what N does (`tapToFlip`).

**Tests.** Unit (`tools/tests/kotoba.test.mjs`, 16): the romaji table, particles,
the charts, every hand-written and generated line well formed, every sign
drawable, faces for every card of every deck both ways, the three orders,
font names. Smoke: no frames while a card holds; it turns and the next is
dealt; N, B and R; a level loads only when switched on; textbook order
resumes after a reload; the card fits a phone above the gesture bar and a
tap turns it.

**Ideas for later:** audio (the browser's own Japanese voice), grading
(missed cards come back sooner), stroke order, kanji with furigana in the
sentences, a user's own deck pasted into the panel.


#### 10.45.8 Twenty more places, and bookshops (`humbug-places.js`, owner request, 2026-12-01)

The owner, from a list of twenty proposed: "build all 20… Also bookstores,
lots of different bookstores (and maybe a library). Be creative and fun!
go above and beyond." Every name is invented; nothing out of the book.

- **Shops** (`kind: 'shop'`, new `SHOPS` types, each with its own goods in
  the window and a sign of its sort on a bracket, `HumbugArt.EXTRA`): a
  **toy theatre** (puppets bob on a little stage; a tap drops the curtain
  and it rises on another scene), a **glassblower** (the furnace breathes;
  a tap blows another bauble, up to seven), a **cheesemonger** (a ginger cat
  loafs on the wheels; a tap and she sits up crossly), a **printer and
  binder** (the press works; a tap sends a broadsheet fluttering into the
  street), **umbrellas** (a tap and every one in the window snaps open), a
  **pawnbroker** (three brass balls; a lamp that gutters, and flares at a
  tap), a **fishmonger** (a tap and a herring leaps), **lamps and lanterns**
  (a tap and they go dark, then come back one at a time), **songbirds**
  (they hop; a tap lets one out for a lap of the street).
- **Bookshops, of every sort** (`BOOKS`): the old general one and eight
  more: **rare books** (folios, an hourglass, a green reading lamp),
  **children's books** (picture books, a rocking horse, a kite), **maps and
  charts** (a globe on the bracket), **second-hand** (a trestle of penny
  books on the pavement), **ghost stories** (a raven on the sign, a candle
  that flickers, a crystal ball), **poetry**, a **stationer** (inkpots,
  quills, sealing wax) and **the sleeping cat** (books and tea; a cat on
  the stack, its tail going). A tap on any bookshop's window lets a book
  out: it flaps round a loop like a bird and goes home. A **Bookshops**
  setting (0 to 2) says what share of the shops sell books: about a quarter
  at 1, half at 2, none at 0.
- **Halls and stations** in the terrace, a house's place but grander (a
  **Halls and Stations** setting, 0 to 2; never two of a kind running):
  - the **music hall**: its name in lights, a canopy of bulbs that chase
    (faster after a tap), playbills, a queue in top hats and bonnets; a tap
    on the doors or the name opens them on the light and the queue cheers;
  - the **railway station**: a booking hall under a fan of glass with
    travellers in it, a clock that keeps the real time (the church's
    hands), a glazed train shed behind whose steam is the chimney smoke's;
    a tap on the hall and it whistles;
  - the **fire station**: two red doors, a bell in a turret, a dalmatian at
    the door; a tap opens the doors on the pump and the horses, and rings
    the bell;
  - the **ice works**: frost on the brick, a block swaying on the hoist; a
    tap sends it down the chute to the cart;
  - the **children's home**: every window lit, paper chains, cut-out
    snowflakes and faces at the glass, children at the railings who cannot
    keep still; a tap and they jump and wave;
  - the **public library**: steps, six columns, a pediment with its motto,
    a copper dome with a lantern and a star; tall windows of shelves, a
    green lamp and a ladder in each, readers turning pages; **two stone
    lions in red scarves and wreaths**, who yawn when tapped. A tap on a
    window lets a book out.
  - a **kiosk** the width of a door between terraces: chestnuts, muffins,
    potatoes, the seller warm in the hatch, a brazier smoking.
- **Places**, as rare as the square (`PLACES.front`): the **frozen canal**
  (the street crosses it on a humped bridge and we look down the cut:
  warehouses going away, narrowboats frozen in with their stovepipes
  going, a lit bridge at the vanishing point, skaters), the **covered
  market** (iron and glass, stalls of geese, holly, oranges, toys, sweets,
  lanterns and puddings, shoppers), the **almshouses** (little homes round
  a courtyard, a pump, the tree they share, old folk at their doors with
  lanterns), the **observatory** (a round tower, a lit clock, a copper dome
  whose telescope a tap turns, and a shooting star) and the **abbey's
  ruined arch** (open to the sky, tracery with candles in it, ivy, a
  churchyard, carollers in its shelter; a tap and they sing out).
- **Behind the roofs** (`PLACES.far`): a **gasholder** hung with rings of
  bulbs, a winter fair's **wheel** of lit gondolas, and a **viaduct** with
  a train of lit carriages, its engine smoking.
- **How it is said** (`humbug-places.js`): each place's art is registered
  with `HumbugArt.LOTS` and drawn by any pen, once, into the lot's sprite;
  `LIVE` and `LIVE_SHOP` draw what moves over it each frame; `POP` gives it
  its company; `tap` answers first (before the windows, which keep their
  own taps: a window that can go on or off still does); `FX` are effects
  that fly their own way (a book, a bird, a broadsheet, a shooting star).
  The street's random sequence changed with them, so seed 7 is another
  street: two of the stage checks' taps were made to find their window and
  their tavern for themselves.
- **Cost**: unchanged within the noise (bench 2026-12-01: 8.0, 20.6, 34.7%
  busy on Low, Medium, High at 4× throttle); what moves in a place is a
  few shapes, and only for the lots in sight.
- **Tests**: unit, every new kind drawn in every mode by the measuring pen
  inside its own sprite, every place in 12 km, every sort of bookshop at 2,
  the two settings, the library's lions, nothing pink; stage, every hall,
  place and sort of shop brought into view, drawn, peopled and tapped, and
  the music hall's doors with the real mouse.
