// Kotoba's rules (SPEC §10.46): the romaji a card shows, the decks and what
// they hold, the faces of a card, and which card comes next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIR = resolve(import.meta.dirname, '../../web/wallpapers/kotoba');
const source = name => readFileSync(join(DIR, name), 'utf8');
const L = new Function(`${source('kotoba-logic.js')}; return KotobaLogic;`)();
const D = new Function(`${source('kotoba-data.js')}; return KotobaData;`)();
const A = new Function('KotobaLogic', `${source('kotoba-art.js')}; return KotobaArt;`)(L);
for (const level of L.LEVELS) new Function('KotobaData', source(`data/${level}.js`))(D);
const WP = { defaults: (id, values) => { WP.config = values; } };
new Function('WP', source('defaults.js'))(WP);
const CONFIG = WP.config;

const KANA = /^[ぁ-ゖァ-ヺー]+$/;
const seeded = seed => () => ((seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296);

test('romaji: Hepburn, from the kana', () => {
    const pairs = {
        し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', を: 'o', ん: 'n', きゃ: 'kya', しゅ: 'shu', ちょ: 'cho', じゃ: 'ja', りょ: 'ryo',
        しんぶん: 'shinbun', きって: 'kitte', がっこう: 'gakkō', とうきょう: 'tōkyō', おおきい: 'ōkii', ちいさい: 'chiisai', せんせい: 'sensei',
        おねえさん: 'onēsan', おかあさん: 'okāsan', くうき: 'kūki', いっち: 'itchi', マッチ: 'matchi', ざっし: 'zasshi', きんようび: "kin'yōbi", ほんや: "hon'ya",
        こんや: "kon'ya", コーヒー: 'kōhī', ラーメン: 'rāmen', ファン: 'fan', ティッシュ: 'tisshu', チェック: 'chekku', ウィンク: 'winku', ヴァイオリン: 'vaiorin',
        ジェット: 'jetto', デュエット: 'dyuetto', モッツァレラ: 'mottsarera', じゅっぷん: 'juppun',
    };
    for (const [kana, roman] of Object.entries(pairs)) assert.equal(L.romaji(kana), roman, kana);
});

test('romaji: as written keeps every vowel; a verb keeps its last う', () => {
    assert.equal(L.romaji('とうきょう', { style: 'kana' }), 'toukyou');
    assert.equal(L.romaji('コーヒー', { style: 'kana' }), 'koohii');
    assert.equal(L.romaji('おもう'), 'omō');
    assert.equal(L.romaji('おもう', { verb: true }), 'omou');
    assert.equal(L.reading({ jp: '思う', kana: 'おもう', en: 'to think' }, 'hepburn'), 'omou');
    assert.equal(L.reading({ jp: '買う', kana: 'かう', en: 'to buy' }, 'hepburn'), 'kau');
});

test('sentences: particles read wa, e and o, and the markers never show', () => {
    assert.equal(L.romaji('えき_は どこ です_か'), 'eki wa doko desu ka');
    assert.equal(L.romaji('うみ_へ いきます'), 'umi e ikimasu');
    assert.equal(L.romaji('みず_を ください'), 'mizu o kudasai');
    assert.equal(L.romaji('すみません、 ちょっと いい です_か'), 'sumimasen, chotto ii desu ka');
    assert.equal(L.romaji('はは'), 'haha', 'は in a word is ha');
    assert.equal(L.display('えき_は どこ です_か'), 'えきは どこ ですか');
    assert.equal(L.display('えき_は どこ です_か', false), 'えきはどこですか');
    assert.deepEqual(L.tokens('えき_は どこ').map(t => [t.text, t.particle, t.gap]), [['えき', false, false], ['は', true, false], ['どこ', false, true]]);
});

test('the kana charts: 46, 25 and 33, the same sounds in both scripts', () => {
    assert.deepEqual([L.SETS.basic.length, L.SETS.voiced.length, L.SETS.combo.length], [46, 25, 33]);
    const sets = ['basic', 'voiced', 'combo', 'extended'];
    const hira = L.kanaCards('hiragana', sets, D.examples.hiragana), kata = L.kanaCards('katakana', sets, D.examples.katakana);
    assert.equal(hira.length, 104, 'no loanword sounds in hiragana');
    assert.equal(kata.length, 104 + L.SETS.extended.length);
    hira.forEach((card, i) => assert.equal(L.romaji(card.jp), L.romaji(kata[i].jp), card.jp));
    for (const card of [...hira, ...kata]) assert.match(L.romaji(card.jp), /^[a-z]+$/, card.jp);
    assert.equal(new Set(kata.map(card => card.jp)).size, kata.length);
});

test('kana examples: each is a chart kana, and its word holds it', () => {
    for (const script of ['hiragana', 'katakana']) {
        const chart = new Set(L.kanaCards(script, ['basic', 'voiced', 'combo', 'extended']).map(card => card.jp));
        for (const [kana, line] of Object.entries(D.examples[script])) {
            const [word, en] = line.split('|');
            assert.ok(chart.has(kana), `${kana} is not in the ${script} chart`);
            assert.ok(L.display(word, false).includes(kana), `${word} has no ${kana}`);
            assert.ok(L.isKana(word) && en, line);
        }
    }
    // Nearly every hiragana has one.
    assert.ok(L.kanaCards('hiragana', ['basic', 'voiced', 'combo'], D.examples.hiragana).filter(card => !card.example).length <= 2);
});

test('the hand-written decks: kana only, a meaning each, no card twice', () => {
    for (const name of ['basics', 'words', 'loanwords', 'phrases']) {
        const seen = new Set();
        for (const line of D[name]) {
            const parts = line.split('|');
            assert.equal(parts.length, 2, line);
            assert.ok(L.isKana(parts[0]) && parts[1].trim(), line);
            assert.ok(!seen.has(parts[0]), `${name}: ${parts[0]} twice`);
            seen.add(parts[0]);
            assert.match(L.romaji(parts[0]), /^[a-zāīūēō' .,?!~-]+$/, line);
        }
    }
    assert.ok(D.words.length >= 350 && D.loanwords.length >= 100 && D.phrases.length >= 90 && D.basics.length >= 60);
    assert.ok(D.loanwords.every(line => /^[ァ-ー]+\|/.test(line)), 'loanwords are katakana');
    assert.ok(D.phrases.every(line => line.includes(' ')), 'sentences have words parted');
});

test('the sign deck: kanji, a kana reading, a meaning and a sign that can be drawn', () => {
    const seen = new Set();
    for (const line of D.signs) {
        const [kanji, kana, en, sign] = line.split('|');
        assert.match(kanji, /[一-鿿]/, line);
        assert.match(kana, KANA, line);
        assert.ok(en && A.SIGNS[sign], line);
        assert.ok(!seen.has(kanji), `${kanji} twice`);
        seen.add(kanji);
    }
    assert.ok(D.signs.length >= 150);
    assert.deepEqual([...new Set(D.signs.map(line => line.split('|')[3]))].sort(), Object.keys(A.SIGNS).sort(), 'every sign style is used');
});

test('the JLPT decks: five levels, well formed, each word in one level, credited', () => {
    const seen = new Set();
    let words = 0, kanji = 0;
    for (const level of L.LEVELS) {
        const data = D.levels[level];
        assert.ok(data.words.length > 500 && data.kanji.length > 50, level);
        for (const line of data.words) {
            const parts = line.split('|');
            assert.ok(parts.length === 2 || parts.length === 3, line);
            assert.match(parts.length === 3 ? parts[1] : parts[0], KANA, line);
            assert.ok(parts.at(-1).length > 0 && parts.at(-1).length <= 80, line);
            const key = parts.slice(0, -1).join('|');
            assert.ok(!seen.has(key), `${key} in two levels`);
            seen.add(key);
        }
        for (const line of data.kanji) {
            const parts = line.split('|');
            assert.equal(parts.length, 4, line);
            assert.equal([...parts[0]].length, 1, line);
            assert.ok(parts[3] && (parts[1] || parts[2]), line);
            assert.ok(!seen.has(parts[0] + '|kanji'), `${parts[0]} in two levels`);
            seen.add(parts[0] + '|kanji');
        }
        words += data.words.length;
        kanji += data.kanji.length;
        assert.match(source(`data/${level}.js`), /CC BY-SA 4\.0/);
        assert.match(source(`data/${level}.js`), /Generated by `make kotoba-data`/);
    }
    assert.ok(words > 7000 && kanji > 2000, `${words} words, ${kanji} kanji`);
    // The easiest level is the everyday one.
    assert.ok(D.levels.n5.words.some(line => line.startsWith('食べる|たべる|')));
    assert.ok(D.levels.n5.kanji.some(line => line.startsWith('日|')));
});

test('decks: the defaults are the five hand-written ones, hiragana heaviest; 0 leaves a deck out', () => {
    const decks = L.buildDecks(CONFIG, D);
    assert.deepEqual(decks.map(deck => deck.id), ['hiragana', 'katakana', 'words', 'phrases', 'signs']);
    assert.equal(Math.max(...decks.map(deck => deck.weight)), decks[0].weight);
    assert.deepEqual(L.levelsWanted(CONFIG), [], 'no JLPT level by default');
    assert.equal(decks[0].cards.length, 104);
    assert.deepEqual(L.buildDecks({ ...CONFIG, hiragana: 0, katakana: 0, words: 0, phrases: 0, signs: 0 }, D), []);
    assert.equal(L.buildDecks({ ...CONFIG, kanaSets: ['basic'] }, D)[0].cards.length, 46);
    const some = L.buildDecks({ ...CONFIG, basics: true }, D).find(deck => deck.id === 'words').cards.length;
    assert.equal(some - decks[2].cards.length, D.basics.length);
    const wanted = { ...CONFIG, n4Kanji: 3, n2Words: 1 };
    assert.deepEqual(L.levelsWanted(wanted), ['n4', 'n2']);
    assert.deepEqual(L.buildDecks(wanted, D).slice(5).map(deck => [deck.id, deck.seal]), [['n4Kanji', 'N4'], ['n2Words', 'N2']]);
    // A level that has not loaded yet is simply not there.
    assert.equal(L.buildDecks(wanted, { ...D, levels: {} }).length, 5);
    // Every deck key is a setting.
    for (const deck of L.DECKS) assert.equal(typeof CONFIG[deck.key], 'number', deck.key);
});

test('faces: question, then answer; kanji give their reading on the way', () => {
    const roles = face => face.lines.map(line => line.role);
    const base = { direction: 'ja-en', reveal: 'steps', romaji: 'answer', style: 'hepburn', spaces: true, examples: true, readings: true, signArt: true };
    const kana = { kind: 'kana', jp: 'あ', example: { jp: 'あめ', en: 'rain' } };
    let faces = L.faces(kana, base);
    assert.deepEqual(faces.map(roles), [['main'], ['small', 'main', 'example']]);
    assert.equal(faces[1].lines[1].text, 'a');
    assert.equal(faces[1].lines[2].text, 'あめ  ame  ·  rain');
    assert.deepEqual(roles(L.faces(kana, { ...base, examples: false })[1]), ['small', 'main']);
    faces = L.faces(kana, { ...base, direction: 'en-ja' });
    assert.deepEqual([faces[0].lines[0].text, faces[1].lines[0].text], ['a', 'あ']);
    // A kana card's answer is its romaji, even with romaji off.
    assert.equal(L.faces(kana, { ...base, romaji: 'never' })[1].lines[1].text, 'a');

    const word = { kind: 'word', jp: 'コーヒー', kana: 'コーヒー', en: 'coffee' };
    assert.deepEqual(L.faces(word, base).map(roles), [['main'], ['small', 'romaji', 'main']]);
    assert.deepEqual(L.faces(word, { ...base, romaji: 'question' }).map(roles), [['main', 'romaji'], ['small', 'romaji', 'main']]);
    assert.deepEqual(L.faces(word, { ...base, romaji: 'never' }).map(roles), [['main'], ['small', 'main']]);
    assert.equal(L.faces(word, { ...base, style: 'kana' })[1].lines[1].text, 'koohii');

    const phrase = { kind: 'phrase', jp: 'えき_は どこ です_か', kana: 'えき_は どこ です_か', en: 'Where is the station?' };
    faces = L.faces(phrase, base);
    assert.equal(faces[0].lines[0].text, 'えきは どこ ですか');
    assert.equal(faces[0].lines[0].marked, phrase.jp, 'the particles can be coloured');
    assert.equal(L.faces(phrase, { ...base, spaces: false })[0].lines[0].text, 'えきはどこですか');

    const kanji = { kind: 'word', jp: '食べる', kana: 'たべる', en: 'to eat' };
    assert.deepEqual(L.faces(kanji, base).map(roles), [['main'], ['small', 'main', 'romaji'], ['small', 'kana', 'romaji', 'main']]);
    assert.equal(L.faces(kanji, { ...base, reveal: 'once' }).length, 2);
    assert.equal(L.faces(kanji, { ...base, direction: 'en-ja' })[0].lines[0].text, 'to eat');

    const sign = { kind: 'sign', jp: '出口', kana: 'でぐち', en: 'exit', sign: 'exit' };
    assert.equal(L.faces(sign, base)[0].sign, 'exit');
    assert.ok(!L.faces(sign, base)[1].sign, 'only the question is the sign');
    assert.ok(!L.faces(sign, { ...base, signArt: false })[0].sign);

    const one = { kind: 'kanji', jp: '食', on: ['ショク'], kun: ['く.う', 'た.べる'], en: 'eat, food' };
    faces = L.faces(one, base);
    assert.deepEqual(faces.map(roles), [['main'], ['small', 'main', 'readings', 'readings']]);
    assert.equal(faces[1].lines[3].text, '訓  く·う、た·べる');
    assert.deepEqual(roles(L.faces(one, { ...base, readings: false })[1]), ['small', 'main']);

    // Every card of every deck makes faces with something on each.
    const all = { ...CONFIG, basics: true, kanaSets: ['basic', 'voiced', 'combo', 'extended'] };
    for (const deck of L.DECKS) all[deck.key] = 1;
    for (const deck of L.buildDecks(all, D)) {
        for (const card of deck.cards) {
            for (const direction of ['ja-en', 'en-ja']) {
                const made = L.faces(card, { ...base, direction });
                assert.ok(made.length >= 2 && made.every(face => face.lines.length && face.lines.every(line => line.text)), `${deck.id}: ${card.jp}`);
            }
        }
    }
});

test('holds: a sentence gets longer than a kana, up to a limit', () => {
    const config = { questionSeconds: 6, answerSeconds: 5, lengthBonus: 0.15 };
    assert.deepEqual(L.holds({ jp: 'あ' }, 2, config), [6, 5]);
    const long = L.holds({ jp: 'えき_は どこ です_か' }, 2, config);
    assert.ok(long[0] > 6 && long[0] < 8 && long[1] > 5);
    assert.equal(L.holds({ jp: 'あ'.repeat(200) }, 3, config)[0], 14);
    assert.deepEqual(L.holds({ jp: 'あ'.repeat(200) }, 2, { ...config, lengthBonus: 0 }), [6, 5]);
});

test('the scheduler: shuffled like a pack, weighted by deck', () => {
    const decks = L.buildDecks(CONFIG, D);
    const s = L.scheduler({ decks, random: seeded(5) });
    const counts = {}, seen = { hiragana: [] };
    let last = null;
    for (let i = 0; i < 6000; i++) {
        const { card, deck } = s.next();
        counts[deck.id] = (counts[deck.id] || 0) + 1;
        if (deck.id === 'hiragana') seen.hiragana.push(card.jp);
        assert.notEqual(`${deck.id}:${card.jp}`, last, 'the same card twice running');
        last = `${deck.id}:${card.jp}`;
    }
    // 10 : 4 : 3 : 2 : 2 of 21.
    assert.ok(Math.abs(counts.hiragana / 6000 - 10 / 21) < 0.03, JSON.stringify(counts));
    assert.ok(Math.abs(counts.signs / 6000 - 2 / 21) < 0.02, JSON.stringify(counts));
    // Every hiragana once before any comes round again.
    assert.equal(new Set(seen.hiragana.slice(0, 104)).size, 104);
    assert.equal(new Set(seen.hiragana.slice(104, 208)).size, 104);
    assert.equal(L.scheduler({ decks: [], random: seeded(1) }).next(), null);
});

test('the scheduler: textbook order resumes where it stopped', () => {
    const decks = L.buildDecks({ ...CONFIG, katakana: 0, words: 0, phrases: 0, signs: 0 }, D);
    const progress = {};
    let s = L.scheduler({ decks, order: 'order', progress, random: seeded(2) });
    assert.deepEqual([s.next(), s.next(), s.next()].map(e => e.card.jp), ['あ', 'い', 'う']);
    assert.deepEqual(progress, { hiragana: 3 });
    s = L.scheduler({ decks, order: 'order', progress: JSON.parse(JSON.stringify(progress)), random: seeded(9) });
    const next = s.next();
    assert.deepEqual([next.card.jp, next.index, next.of], ['え', 3, 104]);
    // Round the end, and a position from a longer deck still lands inside.
    s = L.scheduler({ decks, order: 'order', progress: { hiragana: 103 }, random: seeded(9) });
    assert.deepEqual([s.next(), s.next()].map(e => e.card.jp), ['ぴょ', 'あ']);
    assert.ok(L.scheduler({ decks, order: 'order', progress: { hiragana: 5000 }, random: seeded(9) }).next().card);
});

test('the scheduler: a few at a time, each seen enough before the next comes in', () => {
    const decks = L.buildDecks({ ...CONFIG, katakana: 0, words: 0, phrases: 0, signs: 0 }, D);
    const progress = {};
    const s = L.scheduler({ decks, order: 'focus', focusSize: 5, focusRepeats: 3, progress, random: seeded(4) });
    const shown = [];
    for (let i = 0; i < 60; i++) shown.push(s.next());
    // The hand starts as the first five, and no card comes twice running.
    assert.deepEqual([...new Set(shown.slice(0, 5).map(e => e.card.jp))].sort(), ['あ', 'い', 'う', 'え', 'お']);
    shown.forEach((e, i) => assert.notEqual(e.card.jp, shown[i - 1]?.card.jp));
    // Three showings each and no more; the learned are counted, and the hand
    // is the five cards after them.
    const times = new Map();
    for (const e of shown) times.set(e.index, (times.get(e.index) || 0) + 1);
    assert.ok([...times.values()].every(count => count <= 3));
    assert.equal([...times.values()].filter(count => count === 3).length, progress.hiragana);
    assert.ok(progress.hiragana >= 16 && progress.hiragana <= 20, `${progress.hiragana} learned in 60 cards`);
    assert.equal(times.size, Math.max(...times.keys()) + 1, 'in deck order, none skipped');
    assert.ok(times.size <= progress.hiragana + 5, 'nothing from beyond the hand');
    // Picking up later starts from the cards after the ones learned.
    const again = L.scheduler({ decks, order: 'focus', focusSize: 5, focusRepeats: 3, progress: { hiragana: 10 }, random: seeded(4) });
    assert.ok('さしすせそ'.includes(again.next().card.jp));
    // A deck smaller than the hand just goes round.
    const tiny = [{ id: 't', weight: 1, cards: [{ jp: 'あ' }, { jp: 'い' }] }];
    const t = L.scheduler({ decks: tiny, order: 'focus', focusSize: 8, focusRepeats: 2, progress: {}, random: seeded(1) });
    assert.equal(new Set(Array.from({ length: 12 }, () => t.next().card.jp)).size, 2);
});

test('fonts: system stacks, and a typed name can only be a name', () => {
    assert.equal(L.cleanFontName('Klee One'), 'Klee One');
    assert.equal(L.cleanFontName('x"; } body { display: none } /*'), 'x body display none');
    assert.equal(L.cleanFontName('a'.repeat(200)).length, 60);
    assert.ok(L.jpFont({ jpFont: 'custom', jpFontCustom: 'Klee One' }).startsWith('"Klee One", '));
    assert.equal(L.jpFont({ jpFont: 'custom', jpFontCustom: '";' }), L.JP_FONTS.gothic[1]);
    assert.equal(L.jpFont({ jpFont: 'nothing' }), L.JP_FONTS.gothic[1]);
    assert.equal(new Set([0, 0.3, 0.6, 0.99].map(pick => L.jpFont({ jpFont: 'mix' }, pick))).size, 4);
    for (const [, stack] of [...Object.values(L.JP_FONTS), ...Object.values(L.LATIN_FONTS)]) assert.match(stack, /(serif|monospace)$/);
});

test('cheap by default: the rules take their dice, nothing costly runs per frame', () => {
    assert.ok(!/Math\.random|new Date|localStorage/.test(source('kotoba-logic.js')));
    const manager = source('kotoba.js');
    assert.ok(!/getImageData|putImageData|shadowBlur|\.filter\s*=|setInterval|setTimeout|new Date|localStorage/.test(manager));
    assert.ok(/idleUntil/.test(manager), 'a card that is not turning costs no frames');
    const art = source('kotoba-art.js');
    assert.equal(art.split('getImageData').length - 1, 1, 'only the one-off font check reads pixels');
    assert.ok(!/putImageData|\.filter\s*=/.test(art));
});
