### 10.46 Kotoba (`kotoba`, owner request, 2026-11-30)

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

**Tests.** Unit (`tools/tests/kotoba.test.mjs`, 16): the romaji table,
particles, the charts, every hand-written and generated line well formed,
every sign drawable, faces for every card of every deck both ways, the three
orders, font names. Smoke: no frames while a card holds; it turns and the
next is dealt; N, B and R; a level loads only when switched on; textbook
order resumes after a reload; the card fits a phone above the gesture bar
and a tap turns it.

**Ideas for later:** audio (the browser's own Japanese voice), grading
(missed cards come back sooner), stroke order, kanji with furigana in the
sentences, a user's own deck pasted into the panel.
