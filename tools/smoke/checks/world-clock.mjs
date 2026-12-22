import { sleep } from '../../chrome.mjs';
import {
    WEB, cdp, record, evaluate, waitFor, fresh, DRAWN, mouse, counts, bootStage, stageFps, stageWith, press,
    shoot,
} from '../harness.mjs';

export default [
    ['V cycles the map, the faces and the board, each drawn', async () => {
        await bootStage('w=world-clock&date=2026-11-05T17:50');
        const seen = [await evaluate('WP.stage.manager.layout.view')];
        for (let i = 0; i < 3; i++) {
            await press('v');
            await sleep(1800);   // past the crossfade, and the board's flaps
            const view = await evaluate('WP.stage.manager.layout.view');
            seen.push(view);
            if (await evaluate(DRAWN) < 2) record(`${view}: nothing drawn`);
            if (i < 2) await shoot(`world-clock-${view}`);
        }
        if (seen.join() !== 'map,faces,board,map') record(`views went ${seen.join(' → ')}`);
        return true;
    }],
    ['stretched, zoomed on home, the sun or the moon; borders, provinces and city names', async () => {
        const at = '&date=2026-11-05T17:50';
        const view = () => evaluate(`(m => ({ ...m.layout, W: innerWidth, H: innerHeight, sun: m.sun, moon: m.moon, atlas: !!m.views.map.atlas }))(WP.stage.manager)`);
        await stageWith('world-clock', { configVersion: 1, mapFit: 'stretch' }, at);
        await sleep(400);
        let v = await view();
        if (Math.abs(v.top) > 0.5 || Math.abs(v.mapHeight - v.H) > 0.5) record(`stretched: the map is ${v.mapHeight} tall from ${v.top}, on a ${v.H} screen`);
        if (await evaluate(DRAWN) < 2) record('stretched: nothing drawn');
        await shoot('world-clock-stretched');
        for (const zoomOn of ['home', 'sun', 'moon']) {
            await stageWith('world-clock', { configVersion: 1, zoom: 3, zoomOn, mapStyle: 'atlas', borders: true, provinces: true, placeLabels: 'major' }, at);
            await sleep(500);
            v = await view();
            if (v.mapWidth !== v.W * 3) record(`${zoomOn}: zoom 3 gives a map ${v.mapWidth} wide`);
            if (v.top > 0.5 || v.top + v.mapHeight < v.H - 0.5) record(`${zoomOn}: zoomed, the map ${v.top}–${v.top + v.mapHeight} doesn't cover the screen`);
            const want = zoomOn === 'home' ? await evaluate('WP.stage.manager.centerLon()') : v[zoomOn].lon;
            if (Math.abs(((v.centre - want) % 360 + 540) % 360 - 180) > 0.01) record(`${zoomOn}: centred on ${v.centre}, not ${want}`);
            if (!v.atlas) record(`${zoomOn}: borders on, but none drawn`);
            if (!v.places.length) record(`${zoomOn}: no city names`);
            if (await evaluate(DRAWN) < 2) record(`${zoomOn}: nothing drawn`);
            await shoot(`world-clock-zoom-${zoomOn}`);
        }
        const names = async placeLabels => {
            await stageWith('world-clock', { configVersion: 1, placeLabels }, at);
            await sleep(300);
            return (await view()).places;
        };
        const off = await names('off'), largest = await names('largest'), major = await names('major');
        if (off.length || largest.length < 15 || major.length <= largest.length) record(`city names: ${off.length} off, ${largest.length} largest, ${major.length} major`);
        return true;
    }],
    ['every map look draws; L steps through them', async () => {
        for (const look of ['atlas', 'blueprint', 'paper']) {
            await stageWith('world-clock', { configVersion: 1, mapStyle: look }, '&date=2026-11-05T17:50');
            await sleep(400);
            if (await evaluate(DRAWN) < 2) record(`${look}: nothing drawn`);
            await shoot(`world-clock-${look}`);
        }
        await bootStage('w=world-clock');
        const looks = [];
        for (let i = 0; i < 4; i++) { await press('l'); looks.push(await evaluate('WP.stage.manager.config.mapStyle')); }
        if (looks.join() !== 'atlas,blueprint,paper,night-lights') record(`L went ${looks.join(' → ')}`);
        // Low: no twilight bands and no city lights, still a whole night.
        await bootStage('w=world-clock&tier=low&date=2026-11-05T17:50');
        await sleep(400);
        if (await counts(`m.fx('twilight') || m.fx('cityLights')`)) record('Low kept its effects');
        if (await evaluate(DRAWN) < 2) record('Low: nothing drawn');
        await shoot('world-clock-low');
        return true;
    }],
    ['the June solstice: the far north in daylight, the far south in night', async () => {
        // Without the city lights, the night layer is the darkness alone.
        await stageWith('world-clock', { configVersion: 1, cityLights: false }, '&date=2026-06-21T12:00:00Z');
        await sleep(300);
        // The darkness's alpha along the top and bottom rows of the map.
        const rows = await evaluate(`(() => {
                const c = WP.stage.manager.views.map.night, p = document.createElement('canvas');
                p.width = c.width; p.height = c.height;
                const g = p.getContext('2d', { willReadFrequently: true });
                g.drawImage(c, 0, 0);
                const row = y => { const d = g.getImageData(0, y, c.width, 1).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return s / c.width; };
                return { north: row(2), south: row(c.height - 3) };
            })()`);
        if (!(rows.north < 8)) record(`the far north is dark (alpha ${rows.north.toFixed(1)})`);
        if (!(rows.south > 120)) record(`the far south isn't dark (alpha ${rows.south.toFixed(1)})`);
        // And on screen: the top of the map brighter than its bottom.
        const lit = await evaluate(`(() => {
                const m = WP.stage.manager.views.map, c = document.querySelector('canvas'), d = WP.stage.manager.dpr;
                const p = document.createElement('canvas'); p.width = c.width; p.height = c.height;
                const g = p.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0);
                const at = y => { const px = g.getImageData(0, Math.round(y * d), c.width, 1).data; let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / c.width; };
                return { north: at(m.top + 2), south: at(m.top + m.mh - 3) };
            })()`);
        if (!(lit.north > lit.south * 1.5)) record(`on screen the north (${lit.north.toFixed(0)}) isn't lit against the south (${lit.south.toFixed(0)})`);
        return true;
    }],
    ['city lights only on the night side, each by its own sun', async () => {
        await stageWith('world-clock', { configVersion: 1 }, '&date=2026-11-05T22:50:00Z');
        await sleep(400);
        const lights = await counts(`(() => {
                const map = m.views.map, c = map.night, ms = map.ms, date = WP.host.now(), sun = WorldClockMath.subsolar(date);
                const p = document.createElement('canvas'); p.width = c.width; p.height = c.height;
                const g = p.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0);
                const data = g.getImageData(0, 0, c.width, c.height).data;
                const [r0] = map.look.night;
                const at = s => { const x = Math.floor((s.x + s.r / 2) * ms), y = Math.floor((s.y + s.r / 2) * ms); return x < 0 || y < 0 || x >= c.width || y >= c.height ? null : (y * c.width + x) * 4; };
                let day = 0, dayLit = 0, night = 0, nightLit = 0;
                // The cities' own bright specks (the large ones), well inside the day or the night.
                for (const s of map.specks || []) {
                    if (s.a < 0.9) continue;
                    const alt = WorldClockMath.sunAltitude(s.lat, s.lon, date, sun), o = at(s);
                    if (o === null) continue;
                    if (alt > 5) { day++; if (data[o + 3] > 0) dayLit++; }
                    if (alt < -20) { night++; if (data[o] > r0 + 60) nightLit++; }
                }
                return { day, dayLit, night, nightLit, specks: (map.specks || []).length };
            })()`);
        if (!lights.specks) record('no city lights at all');
        if (lights.day < 5 || lights.night < 5) record(`too few cities to judge: ${JSON.stringify(lights)}`);
        if (lights.dayLit) record(`${lights.dayLit} of ${lights.day} cities in daylight are lit`);
        if (lights.nightLit < lights.night * 0.8) record(`only ${lights.nightLit} of ${lights.night} cities deep in the night are lit`);
        return true;
    }],
    ['the March equinox: the night\'s edges are near-vertical', async () => {
        for (const twilight of ['sharp', 'soft']) {
            await stageWith('world-clock', { configVersion: 1, twilight, cityLights: false }, '&date=2026-03-20T14:46:00Z');
            await sleep(300);
            const edges = await evaluate(`(() => {
                    const c = WP.stage.manager.views.map.night, p = document.createElement('canvas');
                    p.width = c.width; p.height = c.height;
                    const g = p.getContext('2d', { willReadFrequently: true });
                    g.drawImage(c, 0, 0);
                    let top = 0;
                    const d = g.getImageData(0, Math.round(c.height / 2), c.width, 1).data;
                    for (let i = 3; i < d.length; i += 4) top = Math.max(top, d[i]);
                    // Where each row crosses into the night (west) and out of it (east).
                    return [60, 30, 0, -30, -60].map(lat => {
                        const y = Math.round((90 - lat) / 180 * c.height), row = g.getImageData(0, y, c.width, 1).data, cut = top * ${twilight === 'sharp' ? 0.2 : 0.5};
                        const cross = [];
                        for (let x = 1; x < c.width; x++) if ((row[x * 4 + 3] > cut) !== (row[x * 4 - 1] > cut)) cross.push(x / c.width);
                        return cross;
                    });
                })()`);
            if (edges.some(e => e.length !== 2)) { record(`${twilight}: edges per row ${edges.map(e => e.length).join()}`); continue; }
            for (const side of [0, 1]) {
                const xs = edges.map(e => e[side]), spread = Math.max(...xs) - Math.min(...xs);
                if (spread > (twilight === 'sharp' ? 0.006 : 0.03)) record(`${twilight}: the ${side ? 'eastern' : 'western'} edge leans (${(spread * 100).toFixed(1)}% of the width)`);
            }
            const width = edges[2][1] - edges[2][0];
            if (Math.abs(width - 0.5) > (twilight === 'sharp' ? 0.01 : 0.06)) record(`${twilight}: the night is ${(width * 100).toFixed(0)}% of the world`);
        }
        return true;
    }],
    ['a custom Fixture=Asia/Kathmandu shows UTC+5:45; a bad zone is in the panel\'s status', async () => {
        await stageWith('world-clock', { configVersion: 1, custom: 'Fixture=Asia/Kathmandu' });
        await sleep(300);
        const card = await counts(`m.layout.cards.find(c => c.text.startsWith('Fixture'))?.text`);
        if (!card || !card.includes('UTC+5:45')) record(`the Fixture card says ${card}`);
        for (const view of ['faces', 'board']) {
            await stageWith('world-clock', { configVersion: 1, view, custom: 'Fixture=Asia/Kathmandu' });
            await sleep(2500);
            const text = await counts(view === 'faces' ? `m.layout.faces.find(f => f.text.startsWith('Fixture'))?.text` : `m.layout.shown.find(r => r.startsWith('FIXTURE'))`);
            if (!text || !text.includes('5:45')) record(`${view}: the Fixture row says ${JSON.stringify(text)}`);
        }
        await fresh(`${WEB}/index.html?w=world-clock&panel=open`, { 'wp:world-clock': { configVersion: 1, custom: 'Fixture=Asia/Kathmandu, Nowhere=Mars/Olympus' } });
        const status = await waitFor(() => evaluate(`document.querySelector('#panel .setting-status[data-name=custom]:not([hidden])')?.textContent`), 6000);
        if (!status || !status.includes('Mars/Olympus')) record(`panel status: ${JSON.stringify(status)}`);
        return true;
    }],
    ['a phone with a gesture bar, a taskbar: everything above the inset', async () => {
        const phone = { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true };
        for (const [size, viewport] of [['phone', phone], ['desktop', null]]) {
            for (const view of ['map', 'faces', 'board']) {
                if (viewport) await cdp.send('Emulation.setDeviceMetricsOverride', viewport);
                else await cdp.send('Emulation.clearDeviceMetricsOverride');
                await stageWith('world-clock', { configVersion: 1, view, cities: ['local', 'utc', 'new-york', 'london', 'tokyo', 'sydney', 'kolkata', 'sao-paulo'] }, '&insets=0,0,48,0&date=2026-11-05T17:50');
                await sleep(view === 'board' ? 2500 : 400);
                const l = await counts('({ bottom: m.layout.bottom, H: innerHeight, W: innerWidth, cards: m.layout.cards, board: m.layout.board })');
                if (!(l.bottom > 0)) record(`${size} ${view}: nothing laid out`);
                if (l.bottom > l.H - 48) record(`${size} ${view}: drawn down to ${l.bottom.toFixed(0)}, under the 48 px inset (${l.H})`);
                for (const c of l.cards || []) if (c.x < 0 || c.x + c.w > l.W + 0.5 || c.y < 0) record(`${size}: ${c.id}'s label is off screen`);
                if (l.board && (l.board.x < 0 || l.board.x + l.board.w > l.W)) record(`${size}: the board is wider than the screen`);
                if (size === 'phone') await shoot(`world-clock-phone-${view}`);
            }
        }
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        return true;
    }],
    ['still, it idles: about a frame a second on every view', async () => {
        for (const view of ['map', 'faces', 'board']) {
            await stageWith('world-clock', { configVersion: 1, view, seconds: view === 'faces' });
            await sleep(view === 'board' ? 3000 : 1200);
            const fps = await stageFps(4000);
            if (fps > 1.6 || fps < 0.5) record(`${view}: ${fps.toFixed(2)} fps while still`);
        }
        return true;
    }],
    ['the board gains its DAY column when a city rolls over to tomorrow', async () => {
        // Seen from New York at 09:55, Tokyo is at 23:55 the same day: no DAY column.
        await cdp.send('Emulation.setTimezoneOverride', { timezoneId: 'America/New_York' });
        try {
            await stageWith('world-clock', { configVersion: 1, view: 'board' }, '&date=2026-11-05T14:55:00Z');
            await sleep(2500);
            const before = await counts('m.views.board.plan.columns.map(c => c.key).join()');
            if (before.includes('day')) record(`before midnight in Tokyo the board has ${before}`);
            // Ten minutes on: Tokyo is in tomorrow.
            await evaluate('(now => { WP.host.now = () => new Date(now().getTime() + 600000); })(WP.host.now); WP.stage.manager.wake()');
            if (!await waitFor(() => counts(`m.views.board.plan.columns.some(c => c.key === 'day') && m.layout.rows.some(r => r.startsWith('TOKYO') && r.includes('FRI'))`), 4000)) {
                record(`after Tokyo's midnight: ${JSON.stringify(await counts('({ columns: m.views.board.plan.columns.map(c => c.key), rows: m.layout.rows })'))}`);
            }
        } finally {
            await cdp.send('Emulation.setTimezoneOverride', { timezoneId: '' });
        }
        return true;
    }],
    ['a tap on a city makes it home, and the map recentres there; M steps the centre', async () => {
        await bootStage('w=world-clock&date=2026-11-05T17:50');
        await sleep(300);
        const card = await counts(`m.layout.cards.find(c => c.id === 'tokyo')`);
        if (!card) return record('no Tokyo card');
        await mouse('mousePressed', card.x + card.w / 2, card.y + card.h / 2);
        await mouse('mouseReleased', card.x + card.w / 2, card.y + card.h / 2);
        await waitFor(() => counts('Math.abs(m.views.map.centre - 139.69) < 0.1'), 4000);
        const after = await counts('({ home: m.home, centre: m.views.map.centre, highlighted: m.infos.find(i => i.home)?.id })');
        if (after.home !== 'tokyo' || after.highlighted !== 'tokyo' || Math.abs(after.centre - 139.69) > 0.1) record(`after a tap: ${JSON.stringify(after)}`);
        await shoot('world-clock-tokyo');
        await press('m');
        if (!await waitFor(() => counts(`m.config.center === 'greenwich' && !m.home && Math.abs(m.views.map.centre) < 0.1`), 4000)) record(`M: ${JSON.stringify(await counts('({ center: m.config.center, centre: m.views.map.centre })'))}`);
        return true;
    }],
];
