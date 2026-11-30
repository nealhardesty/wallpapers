// Kotoba's rules, with no drawing and no dice of their own (SPEC §10.46):
// kana to romaji, the cards each deck holds, what each face of a card says,
// how long it stays, and which card comes next. Unit tested in
// tools/kotoba.test.mjs.
const KotobaLogic = (() => {
    // ---- Kana to romaji --------------------------------------------------------
    // Hepburn. Everything is derived from the kana, so a card's romaji can
    // never disagree with what it shows.

    const ROWS = {
        '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも',
        r: 'らりるれろ', g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ',
    };
    const MORA = { や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', を: 'o', ゐ: 'i', ゑ: 'e', ゔ: 'vu' };
    for (const [consonant, row] of Object.entries(ROWS)) [...row].forEach((kana, i) => { MORA[kana] = consonant + 'aiueo'[i]; });
    Object.assign(MORA, { し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu' });
    const SMALL_Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
    const SMALL_VOWEL = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
    // Loanword sounds that are not "consonant + small vowel" by rule.
    const PAIRS = {
        うぃ: 'wi', うぇ: 'we', うぉ: 'wo', てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du', てゅ: 'tyu', でゅ: 'dyu',
        ふゅ: 'fyu', ゔゅ: 'vyu', いぇ: 'ye', くぁ: 'kwa', ぐぁ: 'gwa',
    };
    const MACRON = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };
    const PARTICLE = { は: 'wa', へ: 'e', を: 'o' };
    const PUNCTUATION = { '。': '.', '、': ',', '？': '?', '！': '!', '・': ' ', '〜': '~' };

    // Katakana as hiragana (ー and punctuation pass through).
    const toHiragana = text => [...text].map(ch => {
        const code = ch.codePointAt(0);
        return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : ch;
    }).join('');
    const toKatakana = text => [...text].map(ch => {
        const code = ch.codePointAt(0);
        return code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : ch;
    }).join('');
    const isKana = text => /^[ぁ-ゖァ-ヺーー\s。、？！・〜_]+$/.test(text);

    // One word (no spaces) to romaji. `style` is 'hepburn' (long vowels
    // under a macron: ō) or 'kana' (as written: ou). `verb` keeps a final う
    // apart: おもう is omou, not omō.
    function word(text, { style = 'hepburn', verb = false } = {}) {
        const kana = [...toHiragana(text)];
        // Syllables: { text, vowel: true when it is a bare vowel kana, mark: ー }.
        const out = [];
        let double = false;
        for (let i = 0; i < kana.length; i++) {
            const ch = kana[i], next = kana[i + 1];
            if (ch === 'っ') { double = true; continue; }
            if (ch === 'ー') { out.push({ text: '', mark: true }); continue; }
            if (ch === 'ん') {
                const after = MORA[next] ?? '';
                out.push({ text: /^[aiueoy]/.test(after) ? "n'" : 'n' });
                continue;
            }
            let roman;
            if (PAIRS[ch + next]) { roman = PAIRS[ch + next]; i++; }
            else if (MORA[ch] && SMALL_Y[next] && MORA[ch].endsWith('i') && MORA[ch].length > 1) {
                const stem = MORA[ch].slice(0, -1);
                roman = stem + (/(sh|ch|j)$/.test(stem) ? '' : 'y') + SMALL_Y[next];
                i++;
            } else if (MORA[ch] && SMALL_VOWEL[next] && MORA[ch].length > 1) {
                // ふぁ fa, しぇ she, つぁ tsa, ゔぁ va: the consonant keeps, the vowel changes.
                roman = MORA[ch].slice(0, -1) + SMALL_VOWEL[next];
                i++;
            } else if (MORA[ch]) roman = MORA[ch];
            else if (SMALL_Y[ch]) roman = 'y' + SMALL_Y[ch];
            else if (SMALL_VOWEL[ch]) roman = SMALL_VOWEL[ch];
            else roman = PUNCTUATION[ch] ?? ch;
            if (double) {
                roman = (roman.startsWith('ch') ? 't' : /^[a-z]/.test(roman) && !/^[aiueo]/.test(roman) ? roman[0] : '') + roman;
                double = false;
            }
            out.push({ text: roman, vowel: 'あいうえお'.includes(ch) });
        }
        let result = '';
        out.forEach((syllable, i) => {
            const last = result.at(-1);
            if (syllable.mark) {
                if (!'aiueo'.includes(last)) return;
                result = style === 'hepburn' ? result.slice(0, -1) + MACRON[last] : result + last;
                return;
            }
            const v = syllable.text;
            const long = style === 'hepburn' && syllable.vowel && i > 0 && !(verb && i === out.length - 1)
                && ((v === last && v !== 'i') || (v === 'u' && last === 'o'));
            result = long ? result.slice(0, -1) + MACRON[last] : result + v;
        });
        return result;
    }

    // A word or a sentence. Words are parted by spaces; `_` joins a particle
    // to the word before it (えき_は), so は, へ and を read wa, e and o.
    function romaji(text, options = {}) {
        return tokens(text).map(token => token.particle && PARTICLE[token.text] ? PARTICLE[token.text] : word(token.text, options))
            .join(' ').replace(/ ([.,?!])/g, '$1').replace(/\s+/g, ' ').trim();
    }

    // The pieces of a marked sentence: { text, particle, gap } where gap is
    // true when a space comes before it on the card.
    function tokens(text) {
        const out = [];
        for (const [w, chunk] of text.trim().split(/\s+/).entries()) {
            chunk.split('_').forEach((piece, i) => {
                if (piece) out.push({ text: piece, particle: i > 0, gap: i === 0 && w > 0 });
            });
        }
        return out;
    }

    // What the card shows: the markers gone, spaces kept or not.
    const display = (text, spaces = true) => tokens(text).map(token => (token.gap && spaces ? ' ' : '') + token.text).join('');

    // ---- Kana charts -----------------------------------------------------------

    const SETS = {
        basic: [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'],
        voiced: [...'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'],
        combo: [...'きしちにひみりぎじびぴ'].flatMap(k => [...'ゃゅょ'].map(y => k + y)),
        // Sounds only loanwords have; katakana only.
        extended: ['ふぁ', 'ふぃ', 'ふぇ', 'ふぉ', 'てぃ', 'でぃ', 'でゅ', 'とぅ', 'うぃ', 'うぇ', 'うぉ', 'しぇ', 'じぇ', 'ちぇ', 'つぁ', 'ゔぁ', 'ゔ'],
    };

    // The cards of a kana deck. `examples` maps a kana to 'word|meaning'.
    function kanaCards(script, sets, examples = {}) {
        const cards = [];
        for (const set of ['basic', 'voiced', 'combo', 'extended']) {
            if (!sets.includes(set) || (set === 'extended' && script !== 'katakana')) continue;
            for (const hira of SETS[set]) {
                const jp = script === 'katakana' ? toKatakana(hira) : hira;
                const [w, en] = (examples[jp] || '').split('|');
                cards.push({ kind: 'kana', jp, en: '', example: w ? { jp: w, en } : null });
            }
        }
        return cards;
    }

    // ---- Decks -----------------------------------------------------------------

    const LEVELS = ['n5', 'n4', 'n3', 'n2', 'n1'];
    // Every deck, in the order a learner meets them: [id, the setting that
    // weights it, its name in Japanese and in English, its seal].
    const DECKS = [
        ['hiragana', 'hiragana', 'ひらがな', 'Hiragana', 'あ'],
        ['katakana', 'katakana', 'カタカナ', 'Katakana', 'ア'],
        ['words', 'words', 'ことば', 'Words', '語'],
        ['phrases', 'phrases', 'ぶん', 'Phrases', '文'],
        ['signs', 'signs', 'かんばん', 'Signs and menus', '札'],
        ...LEVELS.flatMap(level => [
            [`${level}Words`, `${level}Words`, `${level.toUpperCase()} ことば`, `JLPT ${level.toUpperCase()} words`, level.toUpperCase()],
            [`${level}Kanji`, `${level}Kanji`, `${level.toUpperCase()} かんじ`, `JLPT ${level.toUpperCase()} kanji`, level.toUpperCase()],
        ]),
    ].map(([id, key, jp, en, seal]) => ({ id, key, jp, en, seal }));

    // The JLPT levels a config has switched on: their data loads on demand.
    const levelsWanted = config => LEVELS.filter(level => config[`${level}Words`] > 0 || config[`${level}Kanji`] > 0);

    // 'jp|en' or 'jp|kana|en' lines to cards.
    const parse = (lines, kind, extra = {}) => lines.map(line => {
        const parts = line.split('|');
        const [jp, kana, en] = parts.length === 2 ? [parts[0], parts[0], parts[1]] : parts;
        return { kind, jp, kana, en, ...extra, ...(parts[3] ? { sign: parts[3] } : {}) };
    });

    // A kanji line: 'kanji|on readings|kun readings|meanings'.
    const parseKanji = lines => lines.map(line => {
        const [jp, on, kun, en] = line.split('|');
        return { kind: 'kanji', jp, on: on ? on.split(' ') : [], kun: kun ? kun.split(' ') : [], en };
    });

    // The decks a config asks for, each with its weight and cards.
    //   data: { examples: { hiragana, katakana }, basics, words, loanwords, phrases, signs, levels: { n5: { words, kanji } } }
    function buildDecks(config, data) {
        const sets = config.kanaSets || [];
        const cards = {
            hiragana: () => kanaCards('hiragana', sets, data.examples?.hiragana),
            katakana: () => kanaCards('katakana', sets, data.examples?.katakana),
            words: () => parse([...(config.basics ? data.basics || [] : []), ...(data.words || []), ...(data.loanwords || [])], 'word'),
            phrases: () => parse(data.phrases || [], 'phrase'),
            signs: () => parse(data.signs || [], 'sign'),
        };
        for (const level of LEVELS) {
            cards[`${level}Words`] = () => parse(data.levels?.[level]?.words || [], 'word');
            cards[`${level}Kanji`] = () => parseKanji(data.levels?.[level]?.kanji || []);
        }
        const decks = [];
        for (const deck of DECKS) {
            const weight = +config[deck.key] || 0;
            if (weight <= 0) continue;
            const list = cards[deck.id]();
            if (list.length) decks.push({ ...deck, weight, cards: list });
        }
        return decks;
    }

    // ---- What a card says --------------------------------------------------------

    const isVerb = card => /^to /.test(card.en || '');
    const reading = (card, style) => romaji(card.kana ?? card.jp, { style, verb: isVerb(card) });

    // Okurigana as KANJIDIC marks it (た.べる) reads better as た·べる.
    const readings = list => list.map(r => r.replace(/\./g, '·')).join('、');

    // The faces of a card, first to last. Each is { lines: [{ role, text }] }
    // plus `sign` on a face that should be drawn as the sign itself. Roles:
    // main (the big line), kana (a reading in kana), romaji, meaning, small
    // (the question, repeated small on the answer), example, readings.
    //   options: { direction: 'ja-en' | 'en-ja', reveal: 'steps' | 'once', romaji: 'answer' | 'question' | 'never',
    //              style, spaces, examples, readings, signArt }
    function faces(card, options) {
        const { direction = 'ja-en', reveal = 'steps', style = 'hepburn', spaces = true } = options;
        const show = options.romaji ?? 'answer';
        const jp = card.kind === 'phrase' || card.kind === 'word' ? display(card.jp, spaces) : card.jp;
        const marked = card.kind === 'phrase' ? card.jp : null;       // for colouring particles
        const main = (text, extra) => ({ role: 'main', text, ...extra });
        const roman = show === 'never' ? null : { role: 'romaji', text: reading(card, style) };

        if (card.kind === 'kana') {
            const sound = romaji(card.jp, { style });
            const example = options.examples !== false && card.example
                ? [{ role: 'example', text: `${display(card.example.jp)}  ${romaji(card.example.jp, { style })}  ·  ${card.example.en}` }] : [];
            return direction === 'en-ja'
                ? [{ lines: [main(sound, { latin: true })] }, { lines: [main(card.jp), { role: 'romaji', text: sound }, ...example] }]
                : [{ lines: [main(card.jp)] }, { lines: [{ role: 'small', text: card.jp }, main(sound, { latin: true }), ...example] }];
        }

        if (card.kind === 'kanji') {
            const detail = options.readings === false ? [] : [
                ...(card.on.length ? [{ role: 'readings', text: `音  ${readings(card.on)}` }] : []),
                ...(card.kun.length ? [{ role: 'readings', text: `訓  ${readings(card.kun)}` }] : []),
            ];
            return direction === 'en-ja'
                ? [{ lines: [main(card.en, { latin: true })] }, { lines: [main(card.jp), ...detail, { role: 'meaning', text: card.en }] }]
                : [{ lines: [main(card.jp)] }, { lines: [{ role: 'small', text: card.jp }, main(card.en, { latin: true }), ...detail] }];
        }

        // Words, phrases and signs. Something written in kanji has a kana
        // reading to show on the way to its meaning.
        const hasKanji = card.kana && card.kana !== card.jp;
        const kana = hasKanji ? [{ role: 'kana', text: card.kana }] : [];
        const sign = card.kind === 'sign' && options.signArt !== false ? card.sign || 'plate' : null;
        if (direction === 'en-ja') {
            return [
                { lines: [main(card.en, { latin: true })] },
                { lines: [main(jp, { marked }), ...kana, ...(roman ? [roman] : []), { role: 'meaning', text: card.en }] },
            ];
        }
        const question = { lines: [main(jp, { marked }), ...(show === 'question' && roman ? [roman] : [])], ...(sign ? { sign } : {}) };
        const answer = { lines: [{ role: 'small', text: jp, marked }, ...kana, ...(roman ? [roman] : []), main(card.en, { latin: true })] };
        if (reveal === 'steps' && hasKanji) {
            const step = { lines: [{ role: 'small', text: jp }, main(card.kana), ...(roman ? [roman] : [])] };
            return [question, step, answer];
        }
        return [question, answer];
    }

    // Seconds each face stays up. The question gets longer with the text
    // (`perChar` for each character past the fourth, 8 s at most).
    function holds(card, count, config) {
        const length = [...display(card.jp, false)].length;
        const bonus = Math.min(8, Math.max(0, length - 4) * (config.lengthBonus ?? 0));
        return Array.from({ length: count }, (_, i) => i === 0 ? config.questionSeconds + bonus : config.answerSeconds + (i === count - 1 ? bonus / 2 : 0));
    }

    // ---- Which card next -----------------------------------------------------------

    function shuffle(list, random) {
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
    }

    // The scheduler. `order` is:
    //   'shuffle': each deck dealt like a pack, every card once before any again;
    //   'order':   each deck front to back, resuming where it stopped;
    //   'focus':   a few cards at a time (`focusSize`), each shown `focusRepeats`
    //              times before the next one in the deck takes its place.
    // `progress` ({ deckId: position }) is kept by the caller between runs;
    // next() returns { card, deck, index, of } and updates it.
    function scheduler({ decks, order = 'shuffle', focusSize = 8, focusRepeats = 3, progress = {}, random }) {
        const state = new Map();
        let lastKey = null;
        const stateOf = deck => {
            if (!state.has(deck.id)) state.set(deck.id, { bag: [], active: null });
            return state.get(deck.id);
        };
        const position = deck => ((progress[deck.id] | 0) % deck.cards.length + deck.cards.length) % deck.cards.length;

        function pickDeck() {
            const total = decks.reduce((sum, deck) => sum + deck.weight, 0);
            let roll = random() * total;
            for (const deck of decks) if ((roll -= deck.weight) < 0) return deck;
            return decks.at(-1);
        }

        function pickIndex(deck) {
            const s = stateOf(deck), n = deck.cards.length;
            if (order === 'order') {
                const index = position(deck);
                progress[deck.id] = (index + 1) % n;
                return index;
            }
            if (order === 'focus') {
                const size = Math.min(focusSize, n);
                // The cards in play: the `size` before the position, each with its count.
                if (!s.active) s.active = Array.from({ length: size }, (_, i) => ({ index: (position(deck) + i) % n, seen: 0 }));
                let choices = s.active.filter(slot => `${deck.id}:${slot.index}` !== lastKey);
                if (!choices.length) choices = s.active;
                // The least seen go first, so a new card is met at once.
                const least = Math.min(...choices.map(slot => slot.seen));
                choices = choices.filter(slot => slot.seen === least);
                const slot = choices[Math.floor(random() * choices.length)];
                const index = slot.index;
                if (++slot.seen >= focusRepeats && n > size) {
                    // Learned for now: the next card in the deck takes its place.
                    const taken = new Set(s.active.map(a => a.index));
                    let nextIndex = (position(deck) + size) % n;
                    while (taken.has(nextIndex)) nextIndex = (nextIndex + 1) % n;
                    slot.index = nextIndex;
                    slot.seen = 0;
                    progress[deck.id] = (position(deck) + 1) % n;
                }
                return index;
            }
            if (!s.bag.length) {
                s.bag = shuffle(Array.from({ length: n }, (_, i) => i), random);
                // Not the card just shown, straight after a reshuffle.
                if (n > 1 && `${deck.id}:${s.bag.at(-1)}` === lastKey) s.bag.unshift(s.bag.pop());
            }
            return s.bag.pop();
        }

        return {
            progress,
            next() {
                if (!decks.length) return null;
                const deck = pickDeck();
                const index = pickIndex(deck);
                lastKey = `${deck.id}:${index}`;
                return { card: deck.cards[index], deck, index, of: deck.cards.length };
            },
        };
    }

    // ---- Fonts ---------------------------------------------------------------------
    // System fonts only (SPEC §7.3): each is a stack, and a device shows the
    // first one it has.

    const JP_FONTS = {
        gothic: ['Gothic', '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", "Noto Sans JP", sans-serif'],
        mincho: ['Mincho', '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", "MS PMincho", serif'],
        rounded: ['Rounded', '"Hiragino Maru Gothic ProN", "Tsukushi A Round Gothic", "Kosugi Maru", "M PLUS Rounded 1c", "Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", sans-serif'],
        textbook: ['Textbook', '"UD Digi Kyokasho N-R", "UD Digi Kyokasho NK-R", "YuKyokasho Yoko", "YuKyokasho", "Klee", "Klee One", "HGKyokashotai", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", serif'],
    };
    const LATIN_FONTS = {
        rounded: ['Rounded', 'ui-rounded, "SF Pro Rounded", "Hiragino Maru Gothic ProN", "Nunito", system-ui, sans-serif'],
        sans: ['Sans', 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif'],
        serif: ['Serif', 'ui-serif, "Iowan Old Style", Palatino, Georgia, "Times New Roman", serif'],
        mono: ['Typewriter', 'ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace'],
    };

    // A font name typed by the user, as a family name and nothing else.
    const cleanFontName = text => String(text ?? '').replace(/[^\p{L}\p{N} .\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60);

    // The Japanese stack for a config. 'mix' takes a different face each card (`pick` is 0..1).
    function jpFont(config, pick = 0) {
        const ids = Object.keys(JP_FONTS);
        if (config.jpFont === 'mix') return JP_FONTS[ids[Math.min(ids.length - 1, Math.floor(pick * ids.length))]][1];
        if (config.jpFont === 'custom') {
            const name = cleanFontName(config.jpFontCustom);
            return (name ? `"${name}", ` : '') + JP_FONTS.gothic[1];
        }
        return (JP_FONTS[config.jpFont] || JP_FONTS.gothic)[1];
    }
    const latinFont = config => (LATIN_FONTS[config.latinFont] || LATIN_FONTS.rounded)[1];

    return {
        romaji, word, tokens, display, toHiragana, toKatakana, isKana, SETS, kanaCards, LEVELS, DECKS, levelsWanted, parse, parseKanji,
        buildDecks, faces, holds, reading, isVerb, shuffle, scheduler, JP_FONTS, LATIN_FONTS, cleanFontName, jpFont, latinFont,
    };
})();
