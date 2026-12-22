// What every smoke check stands on: the browser connection, the intercepted
// network, booting a stage or the player, input, probes and named checks.
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sleep } from '../chrome.mjs';
import { MOCK_ORIGIN } from '../jellyfin-mock.mjs';
import {
    BING_JSON, PIXEL, SATELLITE_JSON, GEOCODE_JSON, marineJson, weatherJson, wikiStream, WIKI_NEWS_JSON,
} from './fixtures.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
export const LIVE = process.env.SMOKE_URL?.replace(/\/$/, '') || null;
export const WEB = LIVE || pathToFileURL(join(ROOT, 'web')).href;
export const SHOTS = join(ROOT, 'dist/smoke');
export const READY_MS = 10000;

// ---- Page plumbing ----------------------------------------------------------

// Checks read `cdp` and `current` as live bindings; only this file assigns them.
export let cdp;
// Problems for the test in progress, whether it may use Bing's fixtures, and
// whether they come with CORS headers (the extension mustn't need them).
// `offline` fails the wallpapers' own hosts quietly (an offline device);
// `marine` picks Lighthouse's fixture; `forecast: 'bad'` makes Weather's not a
// forecast; `hold` keeps Wiki Pond's stream open;
// `jellyfin` is a fixture server (tools/jellyfin-mock.mjs) at jellyfin.invalid.
export let current;
export const begin = (network = false) => { current = { network, cors: true, problems: [], requests: [] }; };
begin();
// Every wallpaper's declared hosts, from the catalog once it's loaded.
let NETWORK_HOSTS = ['www.bing.com'];
export const setNetworkHosts = hosts => { NETWORK_HOSTS = hosts; };
const declared = url => NETWORK_HOSTS.some(host => url.startsWith(`https://${host}/`));
export const record = text => current.problems.push(text.split('\n')[0].slice(0, 160));
// Default execution context of each frame, so the player suite can reach into
// the stage iframe, which file:// makes cross-origin to the page.
const contexts = new Map();

// Drive this browser: every helper below talks to it.
export function listen(client) {
    cdp = client;
    cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: d }) => record(`exception: ${d.exception?.description || d.text}`));
    cdp.on('Runtime.consoleAPICalled', ({ type, args }) => type === 'error' && record(`console.error: ${args.map(a => a.value ?? a.description).join(' ')}`));
    // An offline device's failed requests are expected, not errors.
    // So are a fixture server's deliberate 503s.
    // A declared service failing (offline, a fixture 503, or on the live run the real service having a bad
    // moment, as celestrak.org does) is the wallpaper's offline case, which its checks cover; not a failure.
    // A refusal without CORS headers (celestrak.org turning a busy runner away) is logged against the page, not the
    // request, so the service's URL is read from the message.
    const outage = e => (e.source === 'network' && declared(e.url || '')) || declared(/Access to fetch at '([^']+)'/.exec(e.text || '')?.[1] || '');
    cdp.on('Log.entryAdded', ({ entry: e }) => e.level === 'error' && !((current.offline || current.forecast === '503') && (e.source === 'network' || declared(e.url || ''))) && !(LIVE && outage(e)) && record(`log: ${e.text} ${e.url || ''}`));
    cdp.on('Runtime.executionContextCreated', ({ context }) => {
        if (context.auxData?.isDefault) contexts.set(context.auxData.frameId, context.id);
    });
    cdp.on('Fetch.requestPaused', ({ requestId, request }) => {
        // A request can be gone before it's answered (the page moved on); that's fine.
        const reply = (method, params) => cdp.send(method, params).catch(() => {});
        const url = request.url;
        current.requests?.push(url);
        if (/^(file|data|blob|chrome-extension):/.test(url) || url === 'about:blank') return reply('Fetch.continueRequest', { requestId });
        if (LIVE && (url.startsWith(`${LIVE}/`) || declared(url))) return reply('Fetch.continueRequest', { requestId });
        if (current.offline && declared(url)) return reply('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
        // The browser asks the host's root for a favicon on its own.
        if (LIVE && new URL(url).pathname === '/favicon.ico') return reply('Fetch.fulfillRequest', { requestId, responseCode: 204 });
        const fulfil = (body, type) => reply('Fetch.fulfillRequest', {
            requestId, responseCode: 200, body: body.toString('base64'),
            responseHeaders: [{ name: 'Content-Type', value: type },
                ...(current.cors ? [{ name: 'Access-Control-Allow-Origin', value: '*' }] : [])],
        });
        if (current.network && url.startsWith('https://www.bing.com/HPImageArchive')) return fulfil(Buffer.from(JSON.stringify(BING_JSON)), 'application/json');
        if (current.network && url.startsWith('https://www.bing.com/th')) return fulfil(PIXEL, 'image/png');
        // Open-Meteo down (503), or slow (an answer held back: the first fetch stays on its way).
        if (current.network && current.forecast === '503' && url.startsWith('https://api.open-meteo.com/v1/forecast?')) return reply('Fetch.fulfillRequest', { requestId, responseCode: 503, body: '', responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }] });
        if (current.network && current.forecast === 'hold' && url.startsWith('https://api.open-meteo.com/v1/forecast?')) return;
        if (current.network && url.startsWith('https://api.open-meteo.com/v1/forecast?')) return fulfil(Buffer.from(JSON.stringify(weatherJson(current.forecast === 'bad'))), 'application/json');
        if (current.network && url.startsWith('https://marine-api.open-meteo.com/v1/marine?')) return fulfil(Buffer.from(JSON.stringify(marineJson(current.marine))), 'application/json');
        // `hold` leaves the stream hanging open, as a quiet live one would be.
        if (current.network && current.hold && url === 'https://stream.wikimedia.org/v2/stream/recentchange') return;
        if (current.network && url === 'https://stream.wikimedia.org/v2/stream/recentchange') return fulfil(Buffer.from(wikiStream()), 'text/event-stream; charset=utf-8');
        // The fixture's photo can arrive after its test has ended; only the
        // fixture names it, so it's never a wallpaper going online.
        if (url.startsWith('https://www.bing.com/th?id=smoke-fixture')) return fulfil(PIXEL, 'image/png');
        if (current.network && url.startsWith('https://celestrak.org/NORAD/elements/gp.php?')) return fulfil(Buffer.from(JSON.stringify(SATELLITE_JSON())), 'application/json');
        if (current.network && url.startsWith('https://geocoding-api.open-meteo.com/v1/search?')) return fulfil(Buffer.from(JSON.stringify(GEOCODE_JSON)), 'application/json');
        // Flip Clock's headlines: Wikipedia's featured feed, Hacker News's top stories.
        if (current.network && url.startsWith('https://api.wikimedia.org/feed/v1/wikipedia/en/featured/')) return fulfil(Buffer.from(JSON.stringify(WIKI_NEWS_JSON)), 'application/json');
        if (current.network && url === 'https://hacker-news.firebaseio.com/v0/topstories.json') return fulfil(Buffer.from(JSON.stringify([101, 102, 103])), 'application/json');
        if (current.network && url.startsWith('https://hacker-news.firebaseio.com/v0/item/')) {
            const id = Number(/item\/(\d+)\.json$/.exec(url)?.[1]);
            return fulfil(Buffer.from(JSON.stringify({ id, type: id === 102 ? 'job' : 'story', title: `Fixture story ${id}` })), 'application/json');
        }
        if (current.jellyfin && url.startsWith(`${MOCK_ORIGIN}/`)) {
            const answer = current.jellyfin.handle({ method: request.method, url, headers: request.headers, body: request.postData || '' });
            return reply('Fetch.fulfillRequest', {
                requestId, responseCode: answer.status, body: answer.body.toString('base64'),
                responseHeaders: [...Object.entries(answer.headers || {}).map(([name, value]) => ({ name, value })), { name: 'Content-Type', value: answer.type }, { name: 'Access-Control-Allow-Origin', value: '*' },
                    { name: 'Access-Control-Allow-Headers', value: 'authorization, content-type' }, { name: 'Access-Control-Allow-Methods', value: 'GET, POST, DELETE' }],
            });
        }
        // A deliberately offline check: requests fail, quietly.
        if (current.offline) return reply('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
        record(`network blocked: ${url}`);
        return reply('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    });
}

export async function evaluate(expression, contextId) {
    const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, ...(contextId ? { contextId } : {}) });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
}

export async function stageContext() {
    const { frameTree } = await cdp.send('Page.getFrameTree');
    const frames = (frameTree.childFrames || []).map(child => child.frame);
    // The newest stage is the last iframe in the document.
    for (const frame of frames.reverse()) if (contexts.has(frame.id)) return contexts.get(frame.id);
    return null;
}

export const inStage = async expression => evaluate(expression, await stageContext());

export async function waitFor(check, ms = READY_MS) {
    const started = Date.now();
    while (Date.now() - started < ms) {
        const value = await check().catch(() => null);
        if (value) return value;
        await sleep(100);
    }
    return null;
}

// Navigate with empty storage: clear it from a blank stage first. `stored`
// is any storage to start with instead, as { key: value }.
export async function fresh(url, stored = {}) {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=blank` });
    await waitFor(() => evaluate('WP.stage?.ready'));
    await evaluate(`localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(stored)})) localStorage.setItem(k, JSON.stringify(v))`);
    await cdp.send('Page.navigate', { url });
}

// A named check: passes if fn returns truthy and nothing was recorded.
export function checker() {
    let failed = 0;
    const check = async (name, fn) => {
        begin();
        let ok = false;
        try { ok = await fn(); } catch (error) { record(error.message); }
        if (!ok && !current.problems.length) record('check failed');
        if (current.problems.length) failed++;
        console.log(`  ${name.padEnd(52)} ${current.problems.length ? '✗' : '✓'}`);
        for (const problem of current.problems) console.log(`      ${problem}`);
    };
    return { check, failed: () => failed };
}

// ---- In-page probes -----------------------------------------------------------

// How much is drawn, across every canvas sampled at 96x96: distinct
// colour-and-alpha buckets, plus partial coverage, since a few white flakes
// on a transparent canvas are drawn even if they're all one colour. Fails
// only a fully clear canvas, or one painted a single flat colour.
export const DRAWN = `(() => {
    const size = 96;
    const probe = document.createElement('canvas');
    probe.width = probe.height = size;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    let best = 0;
    for (const canvas of document.querySelectorAll('canvas')) {
        if (!canvas.width || !canvas.height || !canvas.isConnected) continue;
        ctx.clearRect(0, 0, size, size);
        try { ctx.drawImage(canvas, 0, 0, size, size); } catch { continue; }
        const data = ctx.getImageData(0, 0, size, size).data, colours = new Set();
        let covered = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (!data[i + 3]) continue;
            covered++;
            colours.add((data[i] >> 4) << 12 | (data[i + 1] >> 4) << 8 | (data[i + 2] >> 4) << 4 | data[i + 3] >> 4);
        }
        const partial = covered > 0 && covered < size * size;
        best = Math.max(best, colours.size >= 2 ? colours.size : partial ? 2 : colours.size);
    }
    return best;
})()`;

// The average colour of the screen, as a 0-255 triple: tells palettes apart.
export const AVERAGE = `(() => {
    const probe = document.createElement('canvas');
    probe.width = probe.height = 16;
    const g = probe.getContext('2d', { willReadFrequently: true });
    g.drawImage(document.querySelector('canvas'), 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c];
    return sum.map(v => Math.round(v / 256));
})()`;

// ---- What the checks share ------------------------------------------------------

export const shoot = async name => {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
};

export const stageReady = () => waitFor(() => evaluate('WP.stage?.ready'));

export async function press(key) {
    const text = key.length === 1 ? key : undefined;
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text, ...(key.startsWith('Arrow') ? { code: key, windowsVirtualKeyCode: { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key] } : {}), ...(key === 'Escape' ? { windowsVirtualKeyCode: 27, code: 'Escape' } : {}) });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
    await sleep(150);
}

// Murmuration's and Lanterns': a plain mouse event.
export const mouse = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...(type === 'mouseMoved' ? { button: 'none' } : {}) });

// Girih's and Stained Glass's: a stage URL booted with these keys stored first.
export async function stageAt(url, settings) {
    await fresh(`${WEB}/stage.html?w=blank`);
    await waitFor(() => evaluate('WP.stage?.ready'));
    for (const [key, value] of Object.entries(settings)) await evaluate(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))})`);
    await cdp.send('Page.navigate', { url });
    await waitFor(() => evaluate('WP.stage?.ready'));
}
export const counts = expression => evaluate(`(m => (${expression}))(WP.stage.manager)`);

// Rainy Window's and Fireworks' helpers: a stage URL booted with storage; a quick drag.
export const bootWith = async (url, storage = {}) => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=blank` });
    await waitFor(() => evaluate('WP.stage?.ready'));
    await evaluate(`localStorage.clear(); for (const [k, v] of Object.entries(${JSON.stringify(storage)})) localStorage.setItem(k, JSON.stringify(v))`);
    await cdp.send('Page.navigate', { url });
    if (!await waitFor(() => evaluate('WP.stage?.ready'))) throw new Error(`${url} never got ready`);
};
export const dragLine = async points => {
    const [first, ...rest] = points;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: first[0], y: first[1], button: 'left', buttons: 1, clickCount: 1 });
    for (const [x, y] of rest) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
    const last = rest.at(-1) || first;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: last[0], y: last[1], button: 'left', buttons: 0, clickCount: 1 });
};
export const framesIn = async ms => {
    const before = await evaluate('WP.host.frames.count');
    await sleep(ms);
    return await evaluate('WP.host.frames.count') - before;
};

// A drag with the mouse, as a finger would: press, move along points, lift.
export async function drag(points, stepMs = 16) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: points[0][0], y: points[0][1], button: 'left', clickCount: 1 });
    for (const [x, y] of points) {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
        await sleep(stepMs);
    }
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: points.at(-1)[0], y: points.at(-1)[1], button: 'left', clickCount: 1 });
}

// Boot a stage with fresh storage, at a viewport if given, and wait for it.
export async function bootStage(query, viewport = null) {
    if (viewport) await cdp.send('Emulation.setDeviceMetricsOverride', { mobile: viewport.width < 600, ...viewport });
    else await cdp.send('Emulation.clearDeviceMetricsOverride');
    await fresh(`${WEB}/stage.html?${query}`);
    return waitFor(() => evaluate('WP.stage?.ready'));
}

// Frames per second the stage really ran, over `ms`.
export async function stageFps(ms = 3000) {
    const before = await evaluate('WP.host.frames.count');
    await sleep(ms);
    return (await evaluate('WP.host.frames.count') - before) / (ms / 1000);
}

// A stage with these settings stored, booted; true once it's ready.
export async function stageWith(id, settings, query = '') {
    await fresh(`${WEB}/stage.html?w=blank`);
    await waitFor(() => evaluate('WP.stage?.ready'));
    if (settings) await evaluate(`localStorage.setItem('wp:${id}', ${JSON.stringify(JSON.stringify(settings))})`);
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=${id}${query}` });
    return waitFor(() => evaluate('WP.stage?.ready'));
}

// A painted wallpaper dragged to another shape of window (SPEC §10.41's
// "A resize"): three sizes in quick succession, the last one kept. While the
// old painting is up it covers the window at one scale with its foot on the
// window's foot, and a tap where `point` (an expression of the manager, in
// the painting's CSS px) now shows reaches the painting there; once the
// window settles, exactly one new painting comes, at the window's size.
// `paintMs` is how long the first painting may take (the wallpaper's own
// boot check allows the same).
export async function resizeCheck(id, settings, query, point, paintMs = 30000) {
    if (!await stageWith(id, settings, query)) return record('not ready');
    if (!await waitFor(() => evaluate('WP.stage.manager.scene.done'), paintMs)) return record('the painting never finished');
    const was = await evaluate('(m => ({ W: m.W, H: m.H, bakes: m.bakes }))(WP.stage.manager)');
    for (const width of [1000, 1050, 1100]) { await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(40); }
    if (!await waitFor(() => evaluate('WP.stage.manager.view.W === 1100'), 3000)) { await cdp.send('Emulation.clearDeviceMetricsOverride'); return record('the resize never arrived'); }
    const between = await evaluate(`(m => { const [kx, ky, tx, ty] = m.fit(), cw = m.canvas.width, ch = m.canvas.height, [px, py] = (${point})(m);
        const x = (px * kx + tx) / (cw / m.view.W), y = (py * ky + ty) / (ch / m.view.H);
        let got = null; const tap = m.cast.tap; m.cast.tap = (a, b) => { got = [a, b]; return true; }; m.tapAt(x, y); m.cast.tap = tap;
        return { W: m.W, kx, ky, covers: m.W * kx >= cw - 1 && m.H * ky >= ch - 1, foot: Math.abs(ty + m.H * ky - ch), off: got ? Math.hypot(got[0] - px, got[1] - py) : 1e9, x: Math.round(x), y: Math.round(y) }; })(WP.stage.manager)`);
    if (between.W !== was.W || Math.abs(between.kx - between.ky) > 1e-9 || !between.covers || between.foot > 1) record(`the old painting while the new one comes: ${JSON.stringify(between)}`);
    if (!(between.off < 0.5)) record(`a tap at ${between.x}, ${between.y} reached the painting ${between.off.toFixed(1)} px from where it shows while the old painting covered the window`);
    if (!await waitFor(() => evaluate('WP.stage.manager.W === 1100'), 20000)) { await cdp.send('Emulation.clearDeviceMetricsOverride'); return record('the new painting never came'); }
    const after = await evaluate(`(m => { const f = m.fit(); return { W: m.W, H: m.H, camW: m.cam.W, bakes: m.bakes, fit: f.map(v => +v.toFixed(3)), cast: !!m.cast && m.cast.T === m.scene, flakes: (m.flakes || []).every(f => f.x < 1100 + 120) }; })(WP.stage.manager)`);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    if (after.bakes !== was.bakes + 1) record(`${after.bakes - was.bakes} paintings for one drag of the window`);
    if (after.camW !== 1100 || after.fit[2] !== 0 || after.fit[3] !== 0 || !after.cast || !after.flakes) record(`after the resize: ${JSON.stringify(after)}`);
    console.log(`    ${id}: ${was.W}×${was.H} to 1100×900 in one painting; the old one covered the window at ×${between.kx.toFixed(2)} meanwhile`);
    return true;
}
