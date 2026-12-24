// The player suite: index.html, its keys, storage, tiers and panel.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from '../chrome.mjs';
import { clockChecks } from './clock.mjs';
import {
    LIVE, WEB, SHOTS, cdp, current, record, evaluate, inStage, waitFor, fresh, DRAWN, press, checker, shoot,
} from './harness.mjs';

const PANEL_OPEN = `(() => { const p = document.getElementById('panel'); return !!p && !p.hidden; })()`;

export async function playerSuite(catalog) {
    const { check, failed } = checker();
    const playerReady = () => waitFor(() => evaluate('WP.player?.stage?.ready && WP.player.stage.id'));

    await check('first run shows the Seasonal wallpaper', async () => {
        await fresh(`${WEB}/index.html`);
        const shown = await playerReady();
        const expected = await evaluate('WP.seasonalFor(new Date())');
        return shown === expected && await evaluate('WP.player.choice') === 'seasonal';
    });

    await check('?w=rain shows rain and persists nothing', async () => {
        await fresh(`${WEB}/index.html?w=rain`);
        return await playerReady() === 'rain' && await evaluate("localStorage.getItem('wp:current')") === null;
    });

    await check('?insets= reaches the stage; host=windows is a kind', async () => {
        await fresh(`${WEB}/index.html?w=harvest&host=windows&insets=0,0,48,0`);
        if (await playerReady() !== 'harvest') return record('harvest not shown');
        const got = await inStage('JSON.stringify({ kind: WP.host.kind, insets: WP.host.insets })');
        const { kind, insets } = JSON.parse(got);
        if (kind !== 'windows' || insets.bottom !== 48 || insets.top || insets.left || insets.right) return record(`stage got ${got}`);
        await fresh(`${WEB}/index.html?w=harvest`);
        await playerReady();
        const plain = JSON.parse(await inStage('JSON.stringify(WP.host.insets)'));
        return plain.bottom === 0 || record(`no ?insets=, yet bottom ${plain.bottom}`);
    });

    await check('?display= keeps two monitors\' choices apart', async () => {
        // Only the first load clears storage; the rest navigate straight on,
        // so what the second and third read was written by show().
        const open = async display => {
            await cdp.send('Page.navigate', { url: `${WEB}/index.html?display=${display}&host=windows` });
            return playerReady();
        };
        await fresh(`${WEB}/index.html?display=m-aaaaaa&host=windows`);
        await playerReady();
        await evaluate("WP.player.show('snow', { persist: true })");
        await open('m-bbbbbb');
        await evaluate("WP.player.show('rain', { persist: true })");
        await open('m-aaaaaa');
        const again = await waitFor(async () => await evaluate('WP.player.choice') === 'snow' && 'snow');
        const got = await evaluate("JSON.stringify([localStorage.getItem('wp:current@m-aaaaaa'), localStorage.getItem('wp:current@m-bbbbbb'), localStorage.getItem('wp:current')])");
        if (again !== 'snow' || got !== JSON.stringify(['"snow"', '"rain"', null])) return record(`reopened ${again}, storage ${got}`);
        await evaluate("localStorage.setItem('wp:current', JSON.stringify('leaves'))");
        await open('m-cccccc');
        const inherited = await evaluate('WP.player.choice');
        return inherited === 'leaves' || record(`a new display showed ${inherited}, not the shared leaves`);
    });

    await check('a renamed wallpaper keeps its place: Painted Village\'s choice and settings open as Christmas Village, and ?w= by the old id too', async () => {
        await fresh(`${WEB}/index.html?display=m-aaaaaa&host=windows`, { 'wp:hinted': true, 'wp:current@m-aaaaaa': 'painted-village',
            'wp:painted-village': { configVersion: 1, sky: 'night' }, 'wp:christmas-village': { configVersion: 1, sky: 'day', scale: 1.3 } });
        if (await playerReady() !== 'christmas-village') return record(`showed ${await evaluate('WP.player.stage.id')}`);
        const sky = await waitFor(() => inStage('WP.stage?.manager?.config?.sky'));
        const kept = await evaluate("JSON.stringify(Object.keys(localStorage).filter(k => !k.startsWith('wp:perf:')).sort().map(k => [k, JSON.parse(localStorage.getItem(k))]))");
        const want = JSON.stringify([['wp:christmas-village', { configVersion: 2, sky: 'night' }], ['wp:current@m-aaaaaa', 'christmas-village'], ['wp:hinted', true]]);
        if (sky !== 'night' || kept !== want) return record(`sky ${sky}, storage ${kept}`);
        await fresh(`${WEB}/index.html?w=painted-village`);
        return await playerReady() === 'christmas-village' || record(`?w=painted-village showed ${await evaluate('WP.player.stage.id')}`);
    });

    await check('] switches, persists and drops ?w= from the URL', async () => {
        // Its own start, not whatever page the checks before it left.
        await fresh(`${WEB}/index.html?w=rain`);
        if (await playerReady() !== 'rain') return record('rain not shown');
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ']', text: ']' });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ']' });
        const shown = await waitFor(async () => { const id = await evaluate('WP.player.stage.ready && WP.player.stage.id'); return id && id !== 'rain' && id; });
        const saved = await evaluate("JSON.parse(localStorage.getItem('wp:current'))");
        return shown && saved === shown && !(await evaluate('location.search')).includes('w=');
    });

    await check('a full cycle leaves one stage and nothing leaked', async () => {
        current.network = true;   // the cycle passes through Bing
        await fresh(`${WEB}/index.html?w=blank`);
        await playerReady();
        const count = catalog.filter(e => !e.pseudo && !e.disabled).length + 1;
        for (let i = 0; i < count; i++) {
            await evaluate('WP.player.cycle(1)');
            await waitFor(() => evaluate('WP.player.stage.ready'), 6000);
        }
        await sleep(900);
        const frames = await evaluate("document.querySelectorAll('iframe').length");
        const canvases = await evaluate("document.querySelectorAll('canvas').length");
        if (frames !== 1) record(`${frames} stage iframes after the fades`);
        if (canvases) record(`${canvases} canvases in the player page`);
        return frames === 1 && !canvases;
    });

    await check('?panel=open opens the panel; Esc closes it; , and c open it', async () => {
        await fresh(`${WEB}/index.html?w=rain&panel=open`);
        await playerReady();
        if (!await waitFor(() => evaluate(PANEL_OPEN), 3000)) return record('panel not open on load');
        await press('Escape');
        if (await evaluate(PANEL_OPEN)) record('Esc did not close the panel');
        await press(',');
        if (!await evaluate(PANEL_OPEN)) record(', did not reopen the panel');
        await press('Escape');
        await press('c');
        if (!await evaluate(PANEL_OPEN)) record('c did not open the panel');
        return true;
    });

    await check('the gallery: the header opens it, typing searches, chips filter, arrows move, Enter picks and Esc steps back', async () => {
        await fresh(`${WEB}/index.html?w=rain&panel=open`, { 'wp:hinted': true });
        await playerReady();
        if (!await waitFor(() => evaluate(PANEL_OPEN), 3000)) return record('panel not open');
        const state = () => evaluate(`({ browsing: WP.panel.browsing, query: document.querySelector('#panel .gallery-search').value,
            focus: document.activeElement.dataset.id || null, shown: [...document.querySelectorAll('#panel .picker .tile:not([hidden])')].map(t => t.dataset.id),
            choice: WP.player.choice, open: ${PANEL_OPEN} })`);
        await evaluate(`document.querySelector('#panel .switcher').click()`);
        await sleep(200);
        let s = await state();
        if (!s.browsing || s.focus !== 'rain') record(`the header didn't open the gallery on Rain: ${JSON.stringify({ browsing: s.browsing, focus: s.focus })}`);
        if (s.shown.length !== catalog.filter(e => !e.pseudo && !e.disabled).length + 1) record(`${s.shown.length} tiles in the gallery`);
        await press('ArrowRight');
        if ((await state()).focus !== s.shown[s.shown.indexOf('rain') + 1]) record('→ did not move to the next tile');
        for (const c of 'koi') await press(c);
        s = await state();
        if (s.query !== 'koi' || s.shown.join() !== 'koi-pond') record(`typing "koi" left ${JSON.stringify(s)}`);
        await press('Escape');
        s = await state();
        if (!s.browsing || s.query) record('Esc in a search should clear it first');
        await evaluate(`document.querySelector('#panel [data-filter=live]').click()`);
        s = await state();
        if (!s.shown.length || s.shown.some(id => !catalog.find(e => e.id === id)?.network)) record(`Live data shows ${s.shown}`);
        await evaluate(`document.querySelector('#panel [data-filter=all]').click()`);
        for (const c of 'fireplace') await press(c);
        await press('Enter');
        s = await state();
        if (s.choice !== 'fireplace' || s.browsing || !s.open) record(`Enter in the search: ${JSON.stringify({ choice: s.choice, browsing: s.browsing, open: s.open })}`);
        await evaluate(`document.querySelector('#panel .switcher').click()`);
        await press('Escape');
        s = await state();
        if (s.browsing || !s.open) record('Esc in the gallery should go back to the settings, not close');
        await press('Escape');
        if (await evaluate(PANEL_OPEN)) record('a second Esc should close the panel');
        return true;
    });

    await check('Android behind the launcher: a corner hold opens nothing (the settings screen still has its panel)', async () => {
        const hold = corner => inStage(`(() => { const x = ${corner === 'tr' ? 'innerWidth - 10' : '10'}, y = 10;
            window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', clientX: x, clientY: y, bubbles: true })); })()`);
        await fresh(`${WEB}/index.html?w=rain&host=android`);
        await playerReady();
        await hold('tr');
        await hold('tl');
        await sleep(900);
        if (await evaluate(PANEL_OPEN)) record('a hold in the top right opened the panel on the live wallpaper');
        if (await evaluate(`!!document.fullscreenElement`)) record('a hold in the top left went fullscreen on the live wallpaper');
        if (await evaluate(`document.getElementById('toast').classList.contains('show')`)) record('the live wallpaper showed the first-run hint');
        await fresh(`${WEB}/index.html?w=rain`, { 'wp:hinted': true });
        await playerReady();
        await hold('tr');
        if (!await waitFor(() => evaluate(PANEL_OPEN), 2000)) record('a hold in the top right no longer opens the panel in a browser');
        return true;
    });

    // The owner's iPad (2026-12): a short hold showed nothing, and a long one
    // opened the panel and closed it again at once. iOS sends a click after
    // the finger lifts, and it landed on the freshly opened panel's ×, which
    // sits inside the hot corner. Real touches through the player, then the
    // click iOS adds, aimed at the × on purpose.
    await check('a corner hold on touch: a tap does nothing, a hold opens, a long hold stays open', async () => {
        await fresh(`${WEB}/index.html?w=rain`, { 'wp:hinted': true });
        await playerReady();
        const p = await evaluate(`(() => { WP.panel.open(); const r = document.querySelector('#panel .panel-close').getBoundingClientRect(); WP.panel.close(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
        await waitFor(async () => !await evaluate(PANEL_OPEN), 1000);
        const touch = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [p] });
        const click = async () => {
            for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
        };
        const ring = `(() => { const r = document.getElementById('hold'); return !!r && r.classList.contains('show'); })()`;
        // A tap, with its click: nothing opens, and the ring goes away.
        await touch('touchStart');
        await sleep(150);
        await touch('touchEnd');
        await click();
        await sleep(800);
        if (await evaluate(PANEL_OPEN)) record('a short tap in the corner opened the panel');
        if (await evaluate(ring)) record('the hold ring stayed up after a tap');
        // A hold: the ring shows while it fills, and the panel opens in under a second.
        const started = Date.now();
        await touch('touchStart');
        await sleep(250);
        if (!await evaluate(ring)) record('no ring while holding the corner');
        await shoot('player-corner-hold');
        const opened = await waitFor(() => evaluate(PANEL_OPEN), 1500);
        const took = Date.now() - started;
        if (!opened) { await touch('touchEnd'); return record('holding the top right never opened the panel'); }
        if (took > 1000) record(`the hold took ${took} ms to open the panel`);
        // Hold on well past it, let go, and take iOS's click on the ×: still open.
        await sleep(1200);
        await touch('touchEnd');
        await click();
        await sleep(700);
        if (!await evaluate(PANEL_OPEN)) record('a long hold opened the panel, and letting go closed it');
        if (await evaluate(ring)) record('the hold ring stayed up after the panel opened');
        // Only that gesture is swallowed: a real click on the × afterwards closes it.
        await sleep(400);
        await click();
        if (!await waitFor(async () => !await evaluate(PANEL_OPEN), 1500)) record('a later click on the × no longer closes the panel');
        return true;
    });

    // Every wallpaper, through the real panel: its controls render, and a
    // change reaches storage and then the running wallpaper.
    for (const entry of catalog.filter(e => !e.pseudo && !e.disabled && e.id !== 'blank')) {
        await check(`panel round-trip: ${entry.id}`, async () => {
            current.network = !!entry.network;
            await fresh(`${WEB}/index.html?w=${entry.id}&panel=open`);
            await playerReady();
            await waitFor(() => evaluate(`document.querySelectorAll('#panel .settings .setting').length`), 4000);
            const rendered = await evaluate(`document.querySelectorAll('#panel .settings .setting').length`);
            const expected = await evaluate(`WP.schemaOf('${entry.id}').filter(c => c.key).length`);
            if (rendered !== expected) record(`${rendered} controls rendered; the schema has ${expected}`);
            // Change the first slider (or select) the way a person would.
            const changed = await evaluate(`(() => {
                const row = document.querySelector('#panel .settings .setting-range') || document.querySelector('#panel .settings .setting-select');
                const input = row.querySelector('input, select');
                if (input.type === 'range') {
                    const min = +input.min, max = +input.max, step = +input.step;
                    let v = Math.round((min + (max - min) * 0.37) / step) * step + min % step;
                    v = +(Math.min(max, Math.max(min, v))).toFixed(6);
                    if (+input.value === v) v = +(Math.min(max, v + step)).toFixed(6);
                    input.value = v;
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                } else {
                    input.selectedIndex = (input.selectedIndex + 1) % input.options.length;
                    input.dispatchEvent(new Event('change', { bubbles: true }));
                }
                const key = row.dataset.key;
                return { key, stored: (JSON.parse(localStorage.getItem('wp:${entry.id}')) || {})[key] };
            })()`);
            if (changed.stored === undefined) return record(`${changed.key} wasn't saved`);
            const live = await waitFor(async () => {
                const value = await inStage(`WP.stage.ready && JSON.stringify(WP.stage.manager.config['${changed.key}'])`).catch(() => null);
                return value === JSON.stringify(changed.stored) && value;
            }, 5000);
            if (!live) record(`${changed.key} never reached the running wallpaper`);
            return true;
        });
    }

    await check('Reset takes two clicks and clears the overrides', async () => {
        await fresh(`${WEB}/index.html?w=rain&panel=open`);
        await playerReady();
        await waitFor(() => evaluate(PANEL_OPEN), 3000);
        await waitFor(() => evaluate(`!!document.querySelector('#panel .settings input[type=range]')`), 4000);
        await evaluate(`(() => { const i = document.querySelector('#panel .settings input[type=range]'); i.value = i.min; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        if (!await evaluate(`!!localStorage.getItem('wp:rain')`)) return record('no override to reset');
        const reset = `[...document.querySelectorAll('#panel .action')].find(b => b.textContent.startsWith('Reset')).click()`;
        await evaluate(reset);
        if (!await evaluate(`!!localStorage.getItem('wp:rain')`)) record('one click reset without confirming');
        await evaluate(reset);
        if (await evaluate(`!!localStorage.getItem('wp:rain')`)) record('overrides still stored after confirming');
        return true;
    });

    await check('? lists the wallpaper’s own keys; Quest’s N reaches Quest', async () => {
        await fresh(`${WEB}/index.html?w=quest`);
        await playerReady();
        await press('?');
        const help = await evaluate(`(() => { const h = document.querySelector('.help'); return h && !h.hidden && h.textContent; })()`);
        if (!help || !help.includes('New quest')) record('key help missing or without Quest’s keys');
        await press('Escape');
        const before = await inStage('WP.stage.manager.questNumber');
        await press('n');
        const toast = await waitFor(() => evaluate(`document.getElementById('toast').classList.contains('show') && document.getElementById('toast').textContent`), 2000);
        const after = await inStage('WP.stage.manager.questNumber');
        if (!toast?.includes('new quest')) record(`no toast for N (got ${JSON.stringify(toast)})`);
        if (!(after > before)) record('N did not start a new quest');
        return true;
    });

    await check('advent’s arrow keys time-travel, with the date as a toast', async () => {
        await fresh(`${WEB}/index.html?w=advent`);
        await playerReady();
        const before = await inStage('WP.stage.manager.dayOffset');
        await press('ArrowRight');
        const toast = await waitFor(() => evaluate(`document.getElementById('toast').classList.contains('show') && document.getElementById('toast').textContent`), 2000);
        if (await inStage('WP.stage.manager.dayOffset') !== before + 1) record('→ did not move a day forward');
        if (!toast || !/\d/.test(toast)) record(`no date toast (got ${JSON.stringify(toast)})`);
        return true;
    });

    await check('?date= reaches the stage\'s clock, and advent opens that day without keeping score', async () => {
        await fresh(`${WEB}/index.html?w=advent&date=2026-12-24T18:30`);
        await playerReady();
        const now = await inStage('(d => [d.getMonth(), d.getDate(), d.getHours()])(WP.host.now())');
        if (JSON.stringify(now) !== '[11,24,18]') record(`host.now() is ${JSON.stringify(now)}, not 24 Dec 18:xx`);
        if (await inStage('WP.stage.manager.now().getDate()') !== 24) record('advent isn\'t on the 24th');
        if (await evaluate(`localStorage.getItem('wp:advent:adventLastSeen')`)) record('time travel saved adventLastSeen');
        return true;
    });

    // Fixtures only: live, CelesTrak and the geocoder are real (and CelesTrak
    // shouldn't be asked on every run).
    if (!LIVE) {
        await check('satellites: elements fetched once, then cached for 12 h', async () => {
            current.network = true;
            await fresh(`${WEB}/stage.html?w=satellites`);
            const live = await waitFor(() => evaluate("WP.stage.ready && WP.stage.manager.source === 'live'"));
            if (!live) record(`never used the fixture's elements (source: ${await evaluate('WP.stage.manager?.source')})`);
            if (!await evaluate("WP.stage.manager.sats.some(s => s.label === 'FIXTURE STATION')")) record('fixture station missing');
            await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=satellites` });
            await waitFor(() => evaluate('WP.stage.ready'));
            await sleep(800);
            const source = await evaluate('WP.stage.manager.source');
            const asked = current.requests.filter(url => url.startsWith('https://celestrak.org/')).length;
            if (asked !== 1) record(`asked CelesTrak ${asked} times; once is the limit`);
            if (source !== 'cache') record(`second start used ${source}, not the cache`);
            return true;
        });

        await check('satellites: offline and with nothing cached, sample orbits, labelled', async () => {
            current.offline = true;
            await fresh(`${WEB}/stage.html?w=satellites`);
            await waitFor(() => evaluate('WP.stage.ready'));
            await sleep(1500);
            const state = await evaluate('({ source: WP.stage.manager.source, status: WP.stage.manager.status.text, sats: WP.stage.manager.sats.length })');
            if (state.source !== 'sample' || !state.sats) record(`offline it shows ${state.sats} from ${state.source}`);
            if (!state.status.includes('Sample orbits')) record(`not labelled as a sample: ${state.status}`);
            if (await evaluate(DRAWN) < 2) record('nothing drawn offline');
            return true;
        });

        await check('location: a typed place, geocoded once and rounded, reaches the stage', async () => {
            current.network = true;
            await fresh(`${WEB}/index.html?w=satellites&panel=open`);
            await playerReady();
            if (await evaluate("document.querySelector('iframe').allow") !== 'geolocation') record('the stage iframe may not ask for geolocation');
            if (!await waitFor(() => evaluate("!!document.querySelector('#panel .location-input')"), 4000)) return record('no location controls');
            await evaluate(`(() => {
                document.querySelector('#panel .location-input').value = 'Testville';
                document.querySelector('#panel .location-find').requestSubmit();
            })()`);
            const chip = await waitFor(() => evaluate("document.querySelector('#panel .location-results .chip')?.textContent"), 4000);
            if (chip !== 'Testville, Fixture County, Exampleland') return record(`results: ${chip}`);
            await evaluate("document.querySelector('#panel .location-results .chip').click()");
            const saved = await evaluate("JSON.parse(localStorage.getItem('wp:location'))");
            if (JSON.stringify(saved) !== JSON.stringify({ lat: 12.3, lon: -56.8, label: 'Testville, Exampleland', source: 'typed' })) record(`saved ${JSON.stringify(saved)}`);
            const label = await waitFor(() => inStage("WP.stage.ready && WP.stage.manager.place?.label"), 6000);
            if (label !== 'Testville, Exampleland') record(`the stage has ${label}`);
            if (await inStage('WP.stage.manager.observer.lat') !== 12.3) record('the sky isn\'t over the place');
            const asked = current.requests.filter(url => url.startsWith('https://geocoding-api.open-meteo.com/')).length;
            if (asked !== 1) record(`asked the geocoder ${asked} times`);
            await fresh(`${WEB}/index.html?w=rain`);
            await playerReady();
            if (await evaluate("document.querySelector('iframe').allow")) record('rain was allowed geolocation');
            return true;
        });

    }
    await check('the corner gear appears when the pointer comes near', async () => {
        await fresh(`${WEB}/index.html?w=rain`);
        await playerReady();
        const width = await evaluate('innerWidth');
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200, y: 300 });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: width - 20, y: 20 });
        const shown = await waitFor(() => evaluate(`document.getElementById('gear').classList.contains('show')`), 2000);
        if (!shown) record('gear did not appear');
        return true;
    });

    await check('the Mac app: no gear on the desktop, where nothing can click it, but one in its settings window', async () => {
        const near = async query => {
            await fresh(`${WEB}/index.html?w=rain&host=mac${query}`);
            await playerReady();
            await evaluate('WP.panel.close()');
            await sleep(400);
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200, y: 300 });
            await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: await evaluate('innerWidth') - 20, y: 20 });
            return !!await waitFor(() => evaluate(`document.getElementById('gear').classList.contains('show')`), 1500);
        };
        if (await near('')) record('the desktop shows the gear');
        if (!await near('&panel=open')) record('no gear in the settings window');
        return true;
    });

    await check('?tier=low halves the pixel ratio, not the layout, and caps the frame rate', async () => {
        await fresh(`${WEB}/index.html?w=starfield&tier=low`);
        await playerReady();
        const cover = await evaluate("document.querySelector('iframe').getBoundingClientRect().width / innerWidth");
        const layout = await inStage('innerWidth') / await evaluate('innerWidth');
        const ratio = await inStage('devicePixelRatio') / Math.min(1, await evaluate('devicePixelRatio'));
        // starfield is motion: 'slow', so Low caps it at 10 fps.
        const before = await inStage('WP.host.frames.count');
        await sleep(2000);
        const fps = (await inStage('WP.host.frames.count') - before) / 2;
        if (Math.abs(cover - 1) > 0.01) record(`stage covers ${cover.toFixed(2)} of the width`);
        if (Math.abs(layout - 1) > 0.01) record(`stage laid out at ${layout.toFixed(2)} of the width; expected all of it`);
        if (Math.abs(ratio - 0.5) > 0.01) record(`stage pixel ratio is ${ratio.toFixed(2)} of Low's cap; expected 0.5`);
        if (fps > 13 || fps < 5) record(`ran at ${fps} fps; expected about 10 (slow motion on Low)`);
        return true;
    });

    await check('pause stops frames; resume restarts them', async () => {
        await fresh(`${WEB}/index.html?w=rain`);
        await playerReady();
        await sleep(300);
        await inStage('WP.stage.pause()');
        const paused = await inStage('WP.host.frames.count');
        await sleep(600);
        const still = await inStage('WP.host.frames.count');
        await inStage('WP.stage.resume()');
        await sleep(600);
        const resumed = await inStage('WP.host.frames.count');
        if (still !== paused) record(`${still - paused} frames while paused`);
        if (resumed <= still) record('no frames after resume');
        return true;
    });

    await check('Import takes the old homepage\'s settings: changes only, links left behind', async () => {
        // As the README's console snippet saves it: raw localStorage strings.
        const dump = join(SHOTS, 'homepage-wallpapers.json');
        writeFileSync(dump, JSON.stringify({ app: 'homepage', localStorage: {
            wallpaperPreference: 'fishtank',
            fishtankConfig: JSON.stringify({ configVersion: 1, population: 'community', fishCount: 40, quality: 'auto', statusBarHeight: 36 }),
            snowConfig: JSON.stringify({ maxSnowflakes: 100, treeCount: 10 }),
            customLinks: '[]',
        } }));
        await fresh(`${WEB}/index.html?w=rain&panel=open`);
        await playerReady();
        await waitFor(() => evaluate(PANEL_OPEN));
        const { root } = await cdp.send('DOM.getDocument');
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '.panel input[type=file]' });
        await cdp.send('DOM.setFileInputFiles', { nodeId, files: [dump] });
        // The import reloads the page, which then shows fishtank and says what came over.
        const said = await waitFor(() => evaluate("document.getElementById('toast').textContent.includes('old homepage') && document.getElementById('toast').textContent"));
        const saved = await evaluate("({ current: JSON.parse(localStorage.getItem('wp:current')), fishtank: JSON.parse(localStorage.getItem('wp:fishtank')), snow: localStorage.getItem('wp:snow'), keys: Object.keys(localStorage) })");
        if (!said) record('no import summary');
        else if (!/1 changed setting, for Fish Tank\. Your wallpaper, Fish Tank, is back\..*links stayed behind/.test(said)) record(`summary: ${said}`);
        if (saved.current !== 'fishtank') record(`wallpaper is ${saved.current}`);
        if (saved.fishtank?.fishCount !== 40) record(`fishtank saved ${JSON.stringify(saved.fishtank)}`);
        if (saved.snow !== null) record('untouched homepage defaults were imported');
        if (saved.keys.some(key => !key.startsWith('wp:'))) record(`stray keys: ${saved.keys}`);
        return true;
    });

    await check('Auto steps down from slow frames, and renders fewer pixels', async () => {
        await fresh(`${WEB}/index.html?w=rain&hud=1`);
        await playerReady();
        // 20 ms of work every frame: over half of any frame interval.
        await inStage('requestAnimationFrame(function spin() { const t = performance.now(); while (performance.now() - t < 20); requestAnimationFrame(spin); })');
        const stepped = await waitFor(() => inStage("WP.host.quality.label !== 'High' && WP.host.quality.label"), 4000);
        if (!stepped) return record('still on High after 4 s of slow frames');
        const deeper = await waitFor(() => inStage("WP.host.quality.renderScale < 1 && WP.host.quality.renderScale"), 12000);
        await sleep(300);
        const ratio = await inStage(`devicePixelRatio / Math.min(${await evaluate('devicePixelRatio')}, WP.host.quality.dpr)`);
        if (!deeper) record('never reached a smaller render scale');
        else if (Math.abs(ratio - deeper) > 0.03) record(`stage pixel ratio is ${ratio.toFixed(2)} of its cap; its quality says ${deeper}`);
        if (!await inStage("localStorage.getItem('wp:perf:rain')")) record('settled rung not remembered');
        const hud = await waitFor(() => evaluate("document.querySelector('.hud')?.textContent"));
        if (!/fps · .* ms · rung \d+\/\d+/.test(hud || '')) record(`hud says: ${hud}`);
        return true;
    });

    await check('idleUntil stops frames until input wakes them', async () => {
        await fresh(`${WEB}/index.html?w=rain`);
        await playerReady();
        await inStage('WP.host.idleUntil()');
        await sleep(200);
        const idle = await inStage('WP.host.frames.count');
        await sleep(600);
        const still = await inStage('WP.host.frames.count');
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 300, y: 300 });
        await sleep(400);
        const woken = await inStage('WP.host.frames.count');
        if (still !== idle) record(`${still - idle} frames while idle`);
        if (woken <= still) record('input did not wake it');
        return true;
    });


    await clockChecks(check, playerReady);

    return failed();
}
