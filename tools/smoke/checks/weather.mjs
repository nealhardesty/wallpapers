// §10.2: every state draws a real sky and says what it is; the views,
// a phone, the night, a tap for a day's hours.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from '../../chrome.mjs';
import { WEATHER_PLACE } from '../fixtures.mjs';
import {
    WEB, SHOTS, cdp, current, record, evaluate, waitFor, fresh, DRAWN, AVERAGE, mouse, counts, bootStage,
    stageWith, press, shoot,
} from '../harness.mjs';

// Only against fixtures: these assert a made-up forecast and simulated
// outages, while the live run asks the real service.
export const localOnly = true;

export default [
    ['the fixture forecast: live, cached, every kind, no "updated" line', async () => {
        current.network = true;
        await fresh(`${WEB}/stage.html?w=weather`, { 'wp:location': WEATHER_PLACE });
        if (!await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.state === 'live'"))) return record(`never went live (${await evaluate('WP.stage.manager?.state')})`);
        const s = await counts("({ banner: m.banner, kinds: new Set(m.forecast.hours.map(h => WeatherData.kind(h.code))).size, cached: !!localStorage.getItem('wp:weather:forecast'), status: m.status })");
        if (s.banner) record(`a fresh forecast shows "${s.banner}"`);
        if (s.kinds !== 15) record(`${s.kinds} kinds in the fixture's hours, want all 15`);
        if (!s.cached) record('the forecast was not cached');
        // A snowy day's amount is its fresh snow (3.1 cm in the fixture), not its water.
        const snow = await counts(`(d => [m.fall(d, 'snow'), m.units()])(m.forecast.days.find(d => WeatherData.kind(d.code) === 'snow'))`);
        if (snow[0] !== (snow[1] === 'imperial' ? '1.2 in' : '3.1 cm')) record(`snow day: ${snow[0]} (${snow[1]})`);
        if (!s.status.startsWith('✓ The forecast for Fixtureville')) record(`panel status: ${s.status}`);
        if (await evaluate(DRAWN) < 2) record('nothing drawn');
        const asked = current.requests.filter(url => url.startsWith('https://api.open-meteo.com/'));
        if (asked.length !== 1 || !asked[0].includes('latitude=1.5&longitude=2.5')) record(`asked Open-Meteo ${asked.length}× (${asked[0]})`);
        return true;
    }],
    ['no place: the sample, labelled, and nothing asked', async () => {
        await fresh(`${WEB}/stage.html?w=weather`);
        await waitFor(() => evaluate('WP.stage.ready'));
        await sleep(600);
        const s = await counts('({ state: m.state, banner: m.banner, sample: !!m.forecast.sample, status: m.status })');
        if (s.state !== 'sample' || !s.sample || !s.banner.startsWith('Sample forecast · set a place')) record(`no place: ${JSON.stringify(s)}`);
        if (!s.status.includes('📍 Location')) record(`panel status: ${s.status}`);
        if (current.requests.some(url => url.startsWith('https://'))) record('asked the network without a place');
        if (await evaluate(DRAWN) < 2) record('nothing drawn');
        return true;
    }],
    ['offline, or a bad answer, with nothing cached: the sample, "Couldn\'t reach"', async () => {
        for (const how of ['offline', 'bad', '503']) {
            Object.assign(current, { network: how !== 'offline', offline: how === 'offline', forecast: how });
            await fresh(`${WEB}/stage.html?w=weather`, { 'wp:location': WEATHER_PLACE });
            if (!await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.state === 'error'"))) record(`${how}: state ${await evaluate('WP.stage.manager?.state')}`);
            const s = await counts('({ banner: m.banner, sample: !!m.forecast.sample })');
            if (!s.sample || !s.banner.startsWith('Couldn\'t reach Open-Meteo')) record(`${how}: ${JSON.stringify(s)}`);
            if (await evaluate(DRAWN) < 2) record(`${how}: nothing drawn`);
        }
        current.forecast = null;
        return true;
    }],
    ['an answer held back: the sample, dimmed, "Getting the forecast…"', async () => {
        Object.assign(current, { network: true, offline: false, forecast: 'hold' });
        await fresh(`${WEB}/stage.html?w=weather`, { 'wp:location': WEATHER_PLACE });
        await waitFor(() => evaluate('WP.stage.ready'));
        await sleep(800);
        const s = await counts('({ state: m.state, banner: m.banner, sample: !!m.forecast.sample, fetching: !!m.fetching, status: m.status })');
        if (s.state !== 'loading' || !s.sample || s.banner !== 'Getting the forecast…' || !s.fetching) record(`held back: ${JSON.stringify(s)}`);
        if (await evaluate(DRAWN) < 2) record('loading: nothing drawn');
        await shoot('weather-loading');
        current.forecast = null;
        return true;
    }],
    ['one good load, then offline: the cache, "updated 3 h ago · offline"', async () => {
        current.network = true;
        await fresh(`${WEB}/stage.html?w=weather`, { 'wp:location': WEATHER_PLACE });
        if (!await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.state === 'live'"))) return record('never went live');
        await evaluate(`(k => { const v = JSON.parse(localStorage.getItem(k)); v.forecast.fetchedAt -= 3 * 3600000; localStorage.setItem(k, JSON.stringify(v)); })('wp:weather:forecast')`);
        current.offline = true;
        await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=weather` });
        if (!await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.state === 'offline'"))) return record(`state ${await evaluate('WP.stage.manager?.state')}`);
        const s = await counts('({ banner: m.banner, sample: !!m.forecast.sample })');
        if (s.sample || s.banner !== 'updated 3 h ago · offline') record(`offline: ${JSON.stringify(s)}`);
        // A cache for somewhere else isn't shown.
        await evaluate(`localStorage.setItem('wp:location', JSON.stringify({ lat: -40.5, lon: 100.5, label: 'Elsewhere', source: 'typed' }))`);
        await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=weather` });
        await waitFor(() => evaluate('WP.stage.ready'));
        await sleep(400);
        if (!await evaluate('WP.stage.manager.forecast.sample')) record('showed another place\'s cached forecast');
        return true;
    }],
    ['V cycles days, hours and now, each drawn', async () => {
        await bootStage('w=weather');
        const seen = [await evaluate('WP.stage.manager.layout.view')];
        for (let i = 0; i < 3; i++) {
            await press('v');
            await sleep(300);
            seen.push(await evaluate('WP.stage.manager.layout.view'));
            if (await evaluate(DRAWN) < 2) record(`${seen.at(-1)}: nothing drawn`);
            if (!await evaluate('WP.stage.manager.scenes.length')) record(`${seen.at(-1)}: no scenes`);
        }
        if (seen.join() !== 'days,hours,now,days') record(`views went ${seen.join(' → ')}`);
        // A quality change that lands after stop() finds no canvas, and says nothing.
        const late = await evaluate(`(() => { const m = WP.stage.manager; m.stop(); try { m.onQuality(WP.host.quality); return 'ok'; } catch (e) { return String(e); } })()`);
        if (late !== 'ok') record(`onQuality after stop: ${late}`);
        return true;
    }],
    ['a phone with a gesture bar: cards wrap, nothing under the inset', async () => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
        for (const view of ['days', 'hours', 'now']) {
            await stageWith('weather', { configVersion: 1, view }, '&insets=0,0,48,0');
            await sleep(300);
            const l = await counts('({ rows: m.layout.rows, bottom: m.layout.bottom, box: m.layout.box, H: innerHeight, W: innerWidth })');
            if (view === 'days' && l.rows < 2) record(`5 cards in ${l.rows} row on a phone`);
            if (l.bottom > l.H - 48) record(`${view}: drawn down to ${l.bottom.toFixed(0)}, under the 48 px inset (${l.H})`);
            if (l.box.x < 0 || l.box.x + l.box.w > l.W) record(`${view}: wider than the screen`);
        }
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(SHOTS, 'weather-phone.png'), Buffer.from(data, 'base64'));
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        return true;
    }],
    ['?date= at night gives the night sky, at noon the day', async () => {
        const sky = {};
        for (const [name, time] of [['night', '23:30'], ['noon', '12:00']]) {
            await bootStage(`w=weather&date=2026-11-05T${time}`);
            await sleep(400);
            sky[name] = { phase: await evaluate('WP.stage.manager.skyState.phase'), colour: await evaluate(AVERAGE) };
        }
        const light = c => c[0] + c[1] + c[2];
        if (sky.night.phase !== 'night' || sky.noon.phase !== 'day') record(`phases: ${sky.night.phase} at night, ${sky.noon.phase} at noon`);
        if (!(light(sky.noon.colour) > light(sky.night.colour) * 2)) record(`noon ${sky.noon.colour} is not brighter than night ${sky.night.colour}`);
        return true;
    }],
    ['a tap on a day shows its hours; a tap outside goes back', async () => {
        await bootStage('w=weather');
        const card = await evaluate('WP.stage.manager.layout.hits[1]');
        await mouse('mousePressed', card.x + card.w / 2, card.y + card.h / 2);
        await mouse('mouseReleased', card.x + card.w / 2, card.y + card.h / 2);
        await sleep(200);
        const open = await counts('({ view: m.layout.view, date: m.selected?.date, hours: m.scenes.length })');
        if (open.view !== 'hours' || open.date !== card.date || !open.hours) record(`after a tap: ${JSON.stringify(open)}`);
        await mouse('mousePressed', 4, 4);
        await mouse('mouseReleased', 4, 4);
        await sleep(200);
        if (await evaluate('WP.stage.manager.layout.view') !== 'days') record('a tap outside did not go back');
        return true;
    }],
];
