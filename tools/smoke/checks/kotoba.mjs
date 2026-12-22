// §10.46: a card that is not turning costs no frames; it turns to its
// answer and the next is dealt; a JLPT level loads only when switched on;
// textbook order remembers its place.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, counts, bootStage, stageWith, shoot } from '../harness.mjs';

export default [
    ['a card on the first frame, no frames while it holds; it turns over and the next is dealt; N, B and R', async () => {
        if (!await stageWith('kotoba', { configVersion: 1, questionSeconds: 3, answerSeconds: 2, lengthBonus: 0, turnSeconds: 0.4, reveal: 'once' }, '&seed=7')) return record('not ready');
        const first = await counts('({ state: m.state.name, face: m.current.face, faces: m.current.faces.length, levels: Object.keys(KotobaData.levels).length, ...m.stats })');
        if (first.state !== 'hold' || first.face !== 0 || first.faces !== 2 || first.cards !== 1 || first.levels !== 0) record(`the first frame: ${JSON.stringify(first)}`);
        await sleep(300);
        const a = await counts('m.stats.frames');
        await sleep(500);
        const b = await counts('m.stats.frames');
        if (b !== a) record(`${b - a} frames while the card held still`);
        if (!await waitFor(() => counts("m.current.face === 1 && m.state.name === 'hold'"), 4000)) return record('the card never turned over');
        const turned = await counts('m.stats');
        if (turned.turns !== 1 || turned.cards !== 1 || !(turned.frames > b + 3)) record(`the turn: ${JSON.stringify(turned)}`);
        await shoot('kotoba-answer');
        if (!await waitFor(() => counts("m.stats.cards === 2 && m.state.name === 'hold'"), 4000)) return record('no second card was dealt');
        const second = await counts('m.current.card.jp');
        await counts('m.next()');
        if (!await waitFor(() => counts("m.current.face === 1 && m.state.name === 'hold'"), 2000)) record('N did not turn the card over');
        await counts('m.next()');
        if (!await waitFor(() => counts("m.stats.cards === 3 && m.state.name === 'hold'"), 2000)) record('N did not deal the next card');
        await counts('m.back()');
        if (!await waitFor(() => counts("m.state.name === 'hold'"), 2000) || await counts('m.current.card.jp') !== second || await counts('m.current.face') !== 0) record('B did not bring the card before back, on its question');
        const toast = await counts('m.cycleRomaji()');
        const saved = await evaluate("JSON.parse(localStorage.getItem('wp:kotoba'))");
        if (!/question/.test(toast) || saved.romaji !== 'question') record(`R: ${toast}, saved ${JSON.stringify(saved)}`);
        if (await evaluate("localStorage.getItem('wp:kotoba:progress')") !== null) record('a shuffled deck saved a position');
        return true;
    }],
    ['a JLPT level loads when switched on; textbook order remembers its place; a sign is drawn as a sign', async () => {
        const kanji = { configVersion: 1, hiragana: 0, katakana: 0, words: 0, phrases: 0, signs: 0, n5Kanji: 5, order: 'order', questionSeconds: 1, answerSeconds: 1, lengthBonus: 0, turnSeconds: 0.2 };
        if (!await stageWith('kotoba', kanji, '&seed=7')) return record('not ready');
        if (!await waitFor(() => counts("m.current.deck.id === 'n5Kanji' && m.state.name === 'hold'"), 5000)) return record('the N5 kanji never arrived');
        const loaded = await counts('({ levels: Object.keys(KotobaData.levels), jp: m.current.card.jp, index: m.current.index, of: m.current.of })');
        if (loaded.levels.join() !== 'n5' || loaded.jp !== '日' || loaded.index !== 0 || loaded.of < 70) record(`the N5 deck: ${JSON.stringify(loaded)}`);
        if (!await waitFor(() => counts('m.current.index >= 2'), 8000)) return record('the deck did not move on');
        await shoot('kotoba-kanji');
        const at = await evaluate("JSON.parse(localStorage.getItem('wp:kotoba:progress')).n5Kanji");
        await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=kotoba` });
        if (!await waitFor(() => evaluate("WP.stage?.ready && WP.stage.manager.current.deck.id === 'n5Kanji'"), 5000)) return record('not ready on reload');
        const again = await counts('m.current.index');
        if (!(at >= 3) || again !== at) record(`textbook order: stopped with ${at} seen, resumed at card ${again}`);

        if (!await stageWith('kotoba', { configVersion: 1, hiragana: 0, katakana: 0, words: 0, phrases: 0, questionSeconds: 30 }, '&seed=7')) return record('not ready');
        const sign = await counts('({ sign: m.current.faces[0].sign, faces: m.current.faces.length, answer: !!m.current.faces.at(-1).sign })');
        if (!sign.sign || sign.faces !== 3 || sign.answer) record(`the sign card: ${JSON.stringify(sign)}`);
        await shoot('kotoba-sign');
        // Every deck switched off: a card that says so, not a blank wall.
        await counts('m.applySettings({ ...m.config, signs: 0 })');
        if (!await waitFor(() => counts("m.current.deck.id === 'none' && m.state.name === 'hold'"), 3000)) record('no notice with every deck off');
        return true;
    }],
    ['a phone held upright: the card fits above the gesture bar, and a tap turns it', async () => {
        const viewport = { width: 412, height: 915, deviceScaleFactor: 2.625 };
        try {
            if (!await bootStage('w=kotoba&host=android&seed=7', viewport)) return record('not ready on a phone');
            const g = await counts('({ x: m.current.x, y: m.current.y, w: m.card.w, h: m.card.h, inset: WP.host.insets.bottom, face: m.current.face })');
            if (g.x - g.w / 2 < 0 || g.x + g.w / 2 > 412 || g.y - g.h / 2 < 0 || g.y + g.h / 2 > 915 - g.inset || g.w < 300) record(`the card: ${JSON.stringify(g)}`);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 300 }] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            if (!await waitFor(() => counts("m.current.face === 1 && m.state.name === 'hold'"), 3000)) record('a tap did not turn the card');
            await shoot('kotoba-phone');
        } finally {
            await cdp.send('Emulation.clearDeviceMetricsOverride');
        }
        return true;
    }],
];
