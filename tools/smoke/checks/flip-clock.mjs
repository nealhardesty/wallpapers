// SPEC §10.54: the minute flips on time, every face draws, the keys work,
// timers run and ring, the cat comes, and opt-in feeds stay off until asked.
import { sleep } from '../../chrome.mjs';
import { WEATHER_PLACE } from '../fixtures.mjs';
import {
    WEB, current, record, evaluate, waitFor, fresh, DRAWN, AVERAGE, mouse, counts, stageWith, press, shoot,
} from '../harness.mjs';

// Only against fixtures: these assert fixture headlines, an offline run, and
// no https request at all (the live page is itself https).
export const localOnly = true;

export default [
    ['a minute turns: the cards flip to the new time', async () => {
        await stageWith('flip-clock', { configVersion: 1 }, '&date=2026-12-16T21:47:58');
        await waitFor(() => counts("!!m.debugState().slots['main:0']"));   // ready can come before the first frame
        const before = await counts('m.debugState().slots');
        if (before['main:0'] !== '9' || before['main:1'] !== '47') record(`at 21:47 the cards read ${JSON.stringify(before)}`);
        await sleep(2600);
        const after = await counts('({ slots: m.debugState().slots, flipping: [...m.slots.values()].some(s => s.flip) })');
        if (after.slots['main:1'] !== '48') record(`after the minute the cards read ${JSON.stringify(after.slots)}`);
        if (await evaluate(DRAWN) < 2) record('nothing drawn');
        await shoot('flip-clock-flip');
        if (current.requests.some(url => url.startsWith('https://'))) record('asked the network with weather and news off');
        return true;
    }],
    ['everything wears the face: AM and PM a card that flips at noon, the date as flaps, glyphs on an LED, the New Year on the cards', async () => {
        const line = (slots, key) => Object.entries(slots).filter(([k]) => k.startsWith(`line:${key}:`)).sort((a, b) => a[0].split(':')[2] - b[0].split(':')[2]).map(([, v]) => v).join('');
        await stageWith('flip-clock', { configVersion: 1 }, '&date=2026-12-16T11:59:58');
        await waitFor(() => counts("!!m.debugState().slots.ampm"));
        let s = await counts('m.debugState().slots');
        if (s.ampm !== 'AM') record(`before noon AM/PM reads ${s.ampm}`);
        if (line(s, 'date') !== 'WEDNESDAY, DECEMBER 16') record(`the date's flaps read ${line(s, 'date')}`);
        await sleep(2600);
        s = await counts('m.debugState().slots');
        if (s.ampm !== 'PM') record(`after noon AM/PM reads ${s.ampm}`);
        await shoot('flip-clock-noon');
        await stageWith('flip-clock', { configVersion: 1, face: 'segment' }, '&date=2026-12-16T21:47:30');
        await waitFor(() => counts("!!m.debugState().slots['ampm:0']"));
        s = await counts('m.debugState().slots');
        if (s['ampm:0'] !== 'P' || s['ampm:1'] !== 'M' || s.ampm) record(`an LED's AM/PM: ${JSON.stringify(s)}`);
        await stageWith('flip-clock', { configVersion: 1, lineFont: 'pixel' }, '&date=2026-12-16T21:47:30');
        await waitFor(() => counts("!!m.debugState().slots['main:0']"));
        s = await counts('m.debugState().slots');
        if (Object.keys(s).some(k => k.startsWith('line:')) || s.ampm !== 'PM') record(`pixel lines, yet ${JSON.stringify(s)}`);
        await stageWith('flip-clock', { configVersion: 1 }, '&date=2026-12-31T23:59:54');
        await waitFor(() => counts("!!m.debugState().slots['main:0']"));
        s = await counts('m.debugState().slots');
        if (!/^[1-6]$/.test(s['main:0']) || s['main:1'] !== undefined) record(`the New Year countdown's cards: ${JSON.stringify(s)}`);
        return true;
    }],
    ['L steps through every face, each drawn; S adds seconds; H 24 hours', async () => {
        await stageWith('flip-clock', { configVersion: 1 }, '&date=2026-12-16T21:47:30');
        const faces = [];
        for (let i = 0; i < 9; i++) {
            await press('l');
            await sleep(500);
            const f = await counts('m.config.face');
            faces.push(f);
            if (await evaluate(DRAWN) < 2) record(`${f}: nothing drawn`);
            if (f === 'nixie') await shoot('flip-clock-nixie');
        }
        if (new Set(faces).size < 8) record(`faces went ${faces.join(' → ')}`);
        await press('s');
        await sleep(400);
        if (!await counts('m.config.seconds')) record('S did not turn seconds on');
        await press('h');
        await sleep(400);
        const s = await counts('m.debugState().slots');
        if (!Object.values(s).includes('21')) record(`24 hours: ${JSON.stringify(s)}`);
        return true;
    }],
    ['T runs a timer down and it rings; W a stopwatch counts up', async () => {
        await stageWith('flip-clock', { configVersion: 1, timerMinutes: 1, timerSound: 'off', haptics: [] }, '&date=2026-12-16T21:47:30');
        await press('t');
        await sleep(1300);
        const t = await counts('(d => ({ timer: d.timer, slots: d.slots }))(m.debugState())');
        if (!t.timer || t.timer.mode !== 'timer' || t.timer.left !== null) record(`timer: ${JSON.stringify(t.timer)}`);
        if (!Object.values(t.slots).includes('00') || !Object.values(t.slots).includes('59')) record(`a 1-minute timer shows ${JSON.stringify(t.slots)}`);
        await evaluate('(m => { m.timer.endAt = Date.now() - 5; m.host.idleUntil(0); })(WP.stage.manager)');
        await sleep(500);
        if (!await counts('m.debugState().ringing')) record('a finished timer did not ring');
        await shoot('flip-clock-ringing');
        await press('t');
        await sleep(300);
        if (await counts('m.debugState().ringing')) record('T did not stop the ringing');
        await press('w');
        await sleep(1300);
        const w = await counts('m.debugState().timer');
        if (!w || w.mode !== 'stopwatch') record(`stopwatch: ${JSON.stringify(w)}`);
        return true;
    }],
    ['M sends a cat across, in a Santa hat this week', async () => {
        await stageWith('flip-clock', { configVersion: 1 }, '&date=2026-12-16T21:47:30');
        await press('m');
        await sleep(900);
        const cat = await counts("({ cat: m.debugState().cat, hat: m.catLook.hatName })");
        if (!cat.cat) record('M brought no cat');
        if (cat.hat !== 'santa') record(`a ${cat.hat} hat on December 16`);
        await shoot('flip-clock-cat');
        await stageWith('flip-clock', { configVersion: 1, neko: false }, '&date=2026-12-16T21:47:30');
        await press('m');
        await sleep(500);
        if (await counts('m.debugState().cat')) record('a cat came with the cat off');
        return true;
    }],
    ['the dimmer: night red after ten, a key wakes it', async () => {
        await stageWith('flip-clock', { configVersion: 1, dimMode: 'schedule', dimStyle: 'red', dimFade: 0, wakeSeconds: 10 }, '&date=2026-12-16T23:30:00');
        await sleep(2500);
        const night = await counts('m.debugState().night');
        if (night < 0.9) record(`at 23:30 the night is ${night}`);
        const red = await evaluate(AVERAGE);
        if (!(red[0] > red[1] * 2)) record(`night red averages ${red}`);
        await shoot('flip-clock-night');
        await press('Shift');
        await sleep(2500);
        const woke = await counts('m.debugState().night');
        if (woke > 0.2) record(`a key left the night at ${woke}`);
        return true;
    }],
    ['weather and headlines: fetched once each, grim news skipped, both sources', async () => {
        current.network = true;
        await fresh(`${WEB}/stage.html?w=flip-clock&date=2026-12-16T21:47:30`, { 'wp:location': WEATHER_PLACE, 'wp:flip-clock': { configVersion: 1, weather: true, news: true, newsSource: 'both', newsCount: 4 } });
        if (!await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.weatherState === 'live' && WP.stage.manager.newsState === 'live'"))) return record(`feeds: ${JSON.stringify(await counts('m.debugState()'))}`);
        await sleep(600);
        const s = await counts('m.debugState().lines');
        const text = JSON.stringify(s);
        if (!s.some(l => l.key === 'weather' && typeof l.parts[0] === 'object' && /°$/.test(l.parts[1]))) record(`no weather line: ${text}`);
        const icon = await counts("m.debugState().slots['line:weather:0']");
        if (!/^\u0001i:[a-z-]+:[01]$/.test(icon || '')) record(`the weather icon isn't on a flap of its own: ${JSON.stringify(icon)}`);
        if (!text.includes('Astronomers name a comet after a fixture')) record(`no Wikipedia story: ${text}`);
        if (!text.includes('Fixture story 101') || text.includes('Fixture story 102')) record(`Hacker News stories: ${text}`);
        if (text.includes('Explosions')) record('a grim story got through');
        const asked = url => current.requests.filter(u => u.startsWith(url)).length;
        if (asked('https://api.open-meteo.com/') !== 1 || asked('https://api.wikimedia.org/') !== 1 || asked('https://hacker-news.firebaseio.com/v0/topstories') !== 1) record(`asked ${current.requests.filter(u => u.startsWith('https://')).join(' ')}`);
        await shoot('flip-clock-feeds');
        return true;
    }],
    ['offline: the clock still draws, and says so', async () => {
        Object.assign(current, { network: true, offline: true });
        await fresh(`${WEB}/stage.html?w=flip-clock&date=2026-12-16T21:47:30`, { 'wp:location': WEATHER_PLACE, 'wp:flip-clock': { configVersion: 1, weather: true, news: true } });
        await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.newsState === 'error'"));
        const s = await counts('({ status: m.status, slots: m.debugState().slots })');
        if (s.slots['main:1'] !== '47') record(`offline cards: ${JSON.stringify(s.slots)}`);
        if (!s.status.includes('couldn’t reach')) record(`offline status: ${s.status}`);
        if (await evaluate(DRAWN) < 2) record('nothing drawn');
        return true;
    }],
    ['a click starts the noise, which plays the chosen sound', async () => {
        await stageWith('flip-clock', { configVersion: 1, noiseOn: true, noise: 'rain' }, '&date=2026-12-16T21:47:30');
        await mouse('mousePressed', 300, 300);
        await mouse('mouseReleased', 300, 300);
        await sleep(1500);
        const s = await counts('({ log: m.sound.log.slice(), running: m.sound.running })');
        if (!s.log.some(e => /noise.*rain/.test(e))) record(`sound log: ${JSON.stringify(s.log)}`);
        return true;
    }],
];
