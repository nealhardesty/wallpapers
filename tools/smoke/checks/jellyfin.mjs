// SPEC §9 Phase 9, against the fixture server (tools/jellyfin-mock.mjs).
import { sleep } from '../../chrome.mjs';
import { createMock, ITEMS, MOCK_ORIGIN, MOCK_USER, QUICK_CODE } from '../../jellyfin-mock.mjs';
import {
    WEB, cdp, current, record, evaluate, stageContext, inStage, waitFor, fresh, DRAWN, mouse, stageAt, counts,
    framesIn, stageReady, press, shoot,
} from '../harness.mjs';

// Jellyfin's: a fresh fixture server for this check, storage already signed
// in to it, and a panel button pressed.
const jellyfinServer = () => (current.jellyfin = createMock());
// Each sign-in is its own device, as each fresh page is (its DeviceId lives in
// the storage fresh() clears). With one device, the mock's sign-in revoked the
// token of the page still running while the next one was set up, and that
// page's next request (a PlaybackInfo on its way) came back 401.
let jellyfinDevices = 0;
function jellyfinSignedIn(mock, settings = {}) {
    const answer = mock.handle({ method: 'POST', url: `${MOCK_ORIGIN}/Users/AuthenticateByName`, body: JSON.stringify({ Username: MOCK_USER.name, Pw: MOCK_USER.password }),   // audit-allow: Jellyfin API path
        headers: { Authorization: `MediaBrowser Client="smoke", Device="smoke", DeviceId="smoke-setup-${++jellyfinDevices}", Version="1"` } });
    const { AccessToken, User } = JSON.parse(answer.body);
    mock.state.log.length = 0;
    return { 'wp:jellyfin': { configVersion: 1, server: MOCK_ORIGIN, ...settings }, 'wp:jellyfin:auth': { server: MOCK_ORIGIN, token: AccessToken, userId: User.Id, user: User.Name } };
}
const panelAction = name => evaluate(`(b => b ? (b.click(), true) : false)(document.querySelector('#panel .setting-action[data-name="${name}"]:not([hidden]) button'))`);

// Only against fixtures: the fixture server is plain http, which an https
// page (the live site) may not reach.
export const localOnly = true;

export default [
    ['fresh: the idle test card, and nothing asked of any server', async () => {
        jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin`);
        await stageReady();
        await sleep(500);
        const state = await counts('({ state: m.state, paints: m.paints })');
        if (state.state !== 'setup') record(`state ${state.state}`);
        if (state.paints !== 1) record(`art painted ${state.paints} times`);
        if (current.jellyfin.state.log.length) record(`${current.jellyfin.state.log.length} requests before any server was given`);
        if (await evaluate(DRAWN) < 12) record('test card barely drawn');
        return true;
    }],
    ['Quick Connect in the panel: sign in, list, pick, play with English subtitles', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/index.html?w=jellyfin&panel=open`, { 'wp:jellyfin': { configVersion: 1, order: 'inOrder' } });
        await waitFor(() => evaluate('WP.player?.stage?.ready'));
        if (!await waitFor(() => evaluate(`!!document.querySelector('#panel [data-key=server] input')`), 4000)) return record('no server field');
        await evaluate(`(i => { i.value = 'jellyfin.invalid:8096'; i.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('#panel [data-key=server] input'))`);
        if (!await panelAction('connect')) return record('no Connect button');
        if (!await waitFor(() => evaluate(`document.querySelector('#panel .setting-status[data-name=server]').textContent.includes('Fixture Server')`), 5000)) return record('never connected');
        if (!await panelAction('quick')) return record('no Quick Connect button');
        const code = await waitFor(() => evaluate(`document.querySelector('#panel .setting-code:not([hidden])')?.textContent`), 5000);
        if (code !== QUICK_CODE) record(`code shown: ${code}`);
        const playing = await waitFor(() => inStage(`WP.stage.manager.state === 'playing' && WP.stage.manager.video.currentTime > 0.3`), 15000);
        if (!playing) return record(`never played (state ${await inStage('WP.stage.manager.state')})`);
        const now = await inStage(`(m => ({ title: m.item.Name, src: m.video.src, sub: m.subtitle, muted: m.video.muted }))(WP.stage.manager)`);
        if (now.title !== 'Test Pattern No. 3') record(`in order, but first is ${now.title}`);
        if (!now.src.startsWith(`${MOCK_ORIGIN}/Videos/`) || !now.src.includes('api_key=')) record('not a direct-play URL with its token');
        if (now.sub?.index !== 3 || now.sub.burn) record(`subtitle track ${JSON.stringify(now.sub)}, not the full English one (3)`);
        if (!now.muted) record('started with sound');
        const cue = await waitFor(() => inStage('WP.stage.manager.cue'), 5000);
        if (!/fixture|Nothing real|stand by/i.test(cue || '')) record(`no English cue on screen (${JSON.stringify(cue)})`);
        const options = await evaluate(`[...document.querySelectorAll('#panel [data-key=playlistId] option')].map(o => o.textContent)`);
        if (!options.some(o => o.includes('Fixture Mix'))) record(`playlists offered: ${options.join(' | ')}`);
        if (!await evaluate(`!!localStorage.getItem('wp:jellyfin:auth')`)) record('no token kept');
        await evaluate(`window.exported = null; URL.createObjectURL = (real => blob => { blob.text().then(t => { window.exported = t; }); return real.call(URL, blob); })(URL.createObjectURL);
                [...document.querySelectorAll('#panel .action')].find(b => b.textContent === 'Export').click()`);
        const exported = await waitFor(() => evaluate('window.exported'), 3000);
        if (!exported) record('nothing exported');
        else if (exported.includes('wp:jellyfin:auth') || exported.includes('mocktoken')) record('the token went into the export');
        await shoot('jellyfin-playing');
        return true;
    }],
    ['password sign-in: sent once, never stored, the field cleared', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/index.html?w=jellyfin&panel=open`, { 'wp:jellyfin': { configVersion: 1, server: MOCK_ORIGIN } });
        await waitFor(() => evaluate('WP.player?.stage?.ready'));
        await waitFor(() => evaluate(`!!document.querySelector('#panel .setting-action[data-name=connect]')`), 4000);
        await panelAction('connect');
        if (!await waitFor(() => evaluate(`!document.querySelector('#panel .setting-input[data-name=password]').hidden`), 5000)) return record('no password field');
        await evaluate(`for (const [name, value] of [['username', ${JSON.stringify(MOCK_USER.name)}], ['password', ${JSON.stringify(MOCK_USER.password)}]])
                document.querySelector('#panel .setting-input[data-name=' + name + '] input').value = value`);
        await panelAction('password');
        if (!await waitFor(() => inStage(`WP.stage.manager.state === 'playing'`), 10000)) return record(`never played (${await evaluate(`document.querySelector('#panel .setting-status[data-name=account]').textContent`)})`);
        const stored = await evaluate('JSON.stringify(Object.entries(localStorage))');
        if (stored.includes(MOCK_USER.password)) record('the password is in storage');
        if (await evaluate(`document.querySelector('#panel .setting-input[data-name=password] input').value`)) record('the password field kept its text');
        const sent = mock.state.log.filter(r => r.body.includes(MOCK_USER.password)).length;
        if (sent !== 1) record(`the password was sent ${sent} times`);
        if (!await waitFor(() => evaluate(`!document.querySelector('#panel .setting-action[data-name=signout]').hidden`), 3000)) record('no Sign out');
        await panelAction('signout');
        if (!await waitFor(() => evaluate(`!localStorage.getItem('wp:jellyfin:auth')`), 3000)) record('token kept after signing out');
        if (!mock.state.log.some(r => r.path === '/Sessions/Logout')) record('the server wasn\'t told');
        if (await inStage('WP.stage.manager.state') !== 'setup') record('still playing after signing out');
        return true;
    }],
    ['pausing the stage pauses the video within 100 ms; stop() frees the decoder', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder' }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record('never played');
        const ms = await evaluate(`(async () => { const t = performance.now(); WP.stage.pause(); while (!WP.stage.manager.video.paused) await new Promise(r => setTimeout(r, 2)); return performance.now() - t; })()`);
        if (!(ms < 100)) record(`paused after ${ms.toFixed(0)} ms`);
        await evaluate('WP.stage.resume()');
        if (!await waitFor(() => counts('!m.video.paused'), 3000)) record('didn\'t resume');
        const freed = await evaluate(`(v => { WP.stage.manager.stop(); return { src: v.getAttribute('src'), network: v.networkState, attached: v.isConnected }; })(WP.stage.manager.video)`);
        // No source: NETWORK_EMPTY or NETWORK_NO_SOURCE, never idle or loading.
        if (freed.src || ![0, 3].includes(freed.network) || freed.attached) record(`after stop(): ${JSON.stringify(freed)}`);
        return true;
    }],
    ['a second stage takes over; the first goes quiet, keeping its picture', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/index.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off' }));
        if (!await waitFor(() => inStage(`WP.stage.manager.state === 'playing' && WP.stage.manager.video.currentTime > 0.2`), 10000)) return record('first never played');
        const first = await stageContext();
        await evaluate(`document.body.append(Object.assign(document.createElement('iframe'), { src: 'stage.html?w=jellyfin', style: 'position:fixed;right:0;bottom:0;width:320px;height:200px;border:0' }))`);
        await sleep(500);
        if (!await waitFor(() => inStage(`WP.stage.manager?.state === 'playing' && WP.stage.manager.video.currentTime > 0.2`), 10000)) return record('second never played');
        const quiet = await waitFor(() => evaluate(`(m => m.state === 'away' && { src: m.video?.getAttribute('src'), still: m.still.style.display })(WP.stage.manager)`, first), 3000);
        if (!quiet) return record(`first stage is ${await evaluate('WP.stage.manager.state', first)}`);
        if (quiet.src) record('first stage still has its video source');
        if (quiet.still !== 'block') record('first stage dropped its last picture');
        await shoot('jellyfin-two-tabs');
        return true;
    }],
    ['a paused stage never claims (Android: hidden but not document.hidden); a tap on "another tab" takes it back; a tap anywhere switches the sound', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off' }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record('never played');
        const key = 'wp:jellyfin:claim', other = JSON.stringify({ tab: 'elsewhere', at: Date.now() });
        // Another WebView takes over while this one is paused, then this one plays something (a settings change).
        await evaluate(`localStorage.setItem('${key}', '${other}'); WP.stage.manager.claimed({ key: '${key}', newValue: '${other}' }); WP.stage.pause(); WP.stage.manager.claim()`);
        if (await evaluate(`localStorage.getItem('${key}')`) !== other) record('a paused stage claimed playback');
        await evaluate('WP.stage.resume()');
        if (!await waitFor(() => counts(`m.state === 'playing' && JSON.parse(localStorage.getItem('${key}')).tab === m.tab`), 6000)) record(`resuming didn't take playback back: ${JSON.stringify(await counts(`({ state: m.state, t: m.video?.currentTime, paused: WP.stage.paused, claim: localStorage.getItem('${key}'), tab: m.tab })`))}`);
        // Away again, and a real tap takes it back.
        await evaluate(`WP.stage.manager.claimed({ key: '${key}', newValue: '${other}' })`);
        if (await counts('m.state') !== 'away') return record('didn\'t go away');
        await mouse('mousePressed', 400, 300); await mouse('mouseReleased', 400, 300); await sleep(150);
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 6000)) return record(`a tap on "another tab" left it ${await counts('m.state')}`);
        // A tap anywhere: sound on, then off.
        if (!await counts('m.video.muted')) record('didn\'t start muted');
        await mouse('mousePressed', 300, 500); await mouse('mouseReleased', 300, 500); await sleep(150);
        if (await counts('m.video.muted || m.video.paused')) record('a tap didn\'t turn the sound on');
        await sleep(400);
        await mouse('mousePressed', 300, 500); await mouse('mouseReleased', 300, 500); await sleep(150);
        if (!await counts('m.video.muted')) record('a second tap didn\'t turn it off');
        // Start muted, switched off in the panel, applies now.
        await counts(`m.applySettings({ ...m.config, startMuted: false })`);
        if (await counts('m.video.muted')) record('Start muted off left it muted');
        return true;
    }],
    ['every frame: landscape and portrait, the video\'s shape kept, art built once per resize', async () => {
        jellyfinServer();
        const frames = [];
        for (const [name, width, height, mobile] of [['landscape', 1280, 800, false], ['portrait', 412, 915, true]]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
            if (!frames.length) {
                await fresh(`${WEB}/stage.html?w=jellyfin&thumb=1`);
                await stageReady();
                frames.push(...await evaluate('JellyfinFrames.list().map(f => f.id)'));
            }
            for (const frame of frames) {
                await stageAt(`${WEB}/stage.html?w=jellyfin&thumb=1&host=${mobile ? 'android' : 'standalone'}`, { 'wp:jellyfin': { configVersion: 1, frame } });
                await sleep(300);
                const before = await counts('m.paints');
                await evaluate(`dispatchEvent(new Event('resize'))`);
                await sleep(200);
                const L = await counts(`({ ...m.layout.screen, paints: m.paints, bottom: innerHeight - WP.host.insets.bottom, vw: innerWidth })`);
                const where = `${frame} ${name}`;
                if (before !== 1 || L.paints !== 2) record(`${where}: painted ${before}, then ${L.paints} after one resize`);
                if (L.x < -0.5 || L.y < -0.5 || L.x + L.w > L.vw + 0.5 || (frame !== 'none' && L.y + L.h > L.bottom)) record(`${where}: screen outside the view`);
                if (frame !== 'none' && Math.abs(L.w / L.h - 16 / 9) > 0.01) record(`${where}: screen is ${(L.w / L.h).toFixed(3)}, not 16:9`);
                if (await evaluate(DRAWN) < 12) record(`${where}: barely drawn`);
                await shoot(`jellyfin-${frame}-${name}`);
            }
        }
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        return frames.length >= 2 || record(`only ${frames.length} frames`);
    }],
    ['every frame plays: the video in its screen, subtitles in its style', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin&thumb=1`);
        await stageReady();
        for (const frame of await evaluate('JellyfinFrames.list().map(f => f.id)')) {
            await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', frame }));
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.5 && !!m.cue`), 10000)) { record(`${frame}: never played with a cue`); continue; }
            const fit = await counts(`(r => { const s = m.layout.screen; return Math.max(Math.abs(r.x - s.x), Math.abs(r.y - s.y), Math.abs(r.width - s.w), Math.abs(r.height - s.h)); })(m.box.getBoundingClientRect())`);
            if (fit > 1) record(`${frame}: the video is ${fit.toFixed(1)} px off its screen`);
            await sleep(400);
            await shoot(`jellyfin-${frame}-playing`);
        }
        return true;
    }],
    // The Ambilight frame's promises: a few samples a second, the wall
    // takes the picture's colours, and Low never touches the video.
    ['Ambilight: at most 5 samples a second, the wall takes the video\'s colours, none at Low', async () => {
        const mock = jellyfinServer();
        const settings = { order: 'inOrder', frame: 'ambilight', subtitles: 'off', showTitle: false };
        // The wall to the left of the panel, from a real screenshot, as
        // its mean chroma (max - min channel): grey is near 0.
        const wall = async () => {
            const clip = await counts(`(L => ({ x: L.panel.x - L.spread * 0.45, y: L.panel.y + L.panel.h * 0.2, width: L.spread * 0.4, height: L.panel.h * 0.6, scale: 1 }))(m.layout)`);
            const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip });
            return evaluate(`new Promise(done => { const i = new Image(); i.onload = () => {
                    const c = document.createElement('canvas'); c.width = c.height = 8;
                    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, 8, 8);
                    const d = g.getImageData(0, 0, 8, 8).data; let sum = 0;
                    for (let k = 0; k < d.length; k += 4) sum += Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]);
                    done(sum / 64); }; i.src = 'data:image/png;base64,${data}'; })`);
        };
        const samples = () => evaluate(`JellyfinFrames.get('ambilight').stats.samples`);
        const result = {};
        for (const tier of ['medium', 'low']) {
            await fresh(`${WEB}/stage.html?w=jellyfin&tier=${tier}`, jellyfinSignedIn(mock, settings));
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.5`), 10000)) return record(`${tier}: never played`);
            await sleep(1500);
            const before = await samples();
            await sleep(3000);
            result[tier] = { samples: await samples() - before, total: await samples(), chroma: await wall() };
            if (tier === 'medium') await shoot('jellyfin-ambilight-glow');
        }
        const { medium, low } = result;
        if (medium.samples > 16) record(`${medium.samples} samples in 3 s at Medium`);
        if (medium.samples < 6) record(`only ${medium.samples} samples in 3 s at Medium`);
        if (low.total) record(`${low.total} samples at Low`);
        if (!(medium.chroma > low.chroma + 10)) record(`the wall isn't coloured: chroma ${medium.chroma.toFixed(1)} at Medium, ${low.chroma.toFixed(1)} at Low`);
        console.log(`    ambilight: ${medium.samples} samples in 3 s; wall chroma ${medium.chroma.toFixed(1)} at Medium, ${low.chroma.toFixed(1)} at Low`);
        return true;
    }],
    ['titled frames show the playing title, repainted once per item, not every frame', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin&thumb=1`);
        await stageReady();
        // The frames that write the title as text; the drive-in hangs its
        // letters one by one (the next check covers every titled frame).
        const titled = ['gallery', 'arcade'];
        const squash = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');
        for (const frame of titled) {
            await fresh(`${WEB}/stage.html?w=jellyfin&tier=high`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', frame }));   // a fixed tier: Auto's changes repaint too
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) { record(`${frame}: never played`); continue; }
            // From here on, note every word the art canvas draws.
            await counts(`(c => { window.artText = []; for (const k of ['fillText', 'strokeText']) { const real = c[k]; c[k] = function (text, ...rest) { window.artText.push(String(text)); return real.call(this, text, ...rest); }; } })(m.artCtx)`);
            const before = await counts('({ paints: m.paints, name: m.item.Name })');
            await counts('m.skip(1)');
            if (!await waitFor(() => counts(`m.state === 'playing' && m.item.Name !== ${JSON.stringify(before.name)} && m.video.currentTime > 0.2`), 8000)) { record(`${frame}: never moved on`); continue; }
            const after = await counts('({ paints: m.paints, name: m.item.Name })');
            if (!squash((await evaluate('window.artText')).join('')).includes(squash(after.name))) record(`${frame}: the art doesn't show "${after.name}"`);
            if (after.paints - before.paints !== 1) record(`${frame}: painted ${after.paints - before.paints} times for one new item`);
            await sleep(1500);
            if (await counts('m.paints') !== after.paints) record(`${frame}: repainted while the item played`);
            await shoot(`jellyfin-${frame}-titled`);
        }
        return titled.length > 0 || record('no titled frames');
    }],
    ['resume: a new tab carries on where the last left off, and keeps saving its place', async () => {
        const mock = jellyfinServer();
        const ids = ITEMS.map(item => item.Id), long = ITEMS.find(item => item.seconds >= 120).Id;
        // As a tab before this one left things: the bag one step before
        // the long film, and its place saved 15 s in.
        const stored = { ...jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', segment: 'whole' }),
            'wp:jellyfin:bag': { key: `o:${[...ids].sort().join(',')}`, order: ids, at: ids.indexOf(long) - 1 },
            'wp:jellyfin:positions': { [long]: 15 } };
        await fresh(`${WEB}/stage.html?w=jellyfin`, stored);
        if (!await waitFor(() => counts(`m.state === 'playing' && m.item.Id === ${JSON.stringify(long)} && m.video.currentTime > 14`), 10000)) {
            return record(`started at ${await counts('m.video?.currentTime')} on ${await counts('m.item?.Name')}`);
        }
        await sleep(11000);   // past one save
        const saved = await evaluate(`JSON.parse(localStorage.getItem('wp:jellyfin:positions'))[${JSON.stringify(long)}]`);
        if (!(saved >= 24)) record(`saved position ${saved}, not past 24 s`);
        return true;
    }],
    ['on Low only the video moves', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin&tier=low`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record('never played');
        if (await evaluate(`WP.host.quality.effects.includes('frameMotion')`)) record('frame motion on at Low');
        await sleep(4600);   // past the 🔇 badge's fade
        const before = await evaluate('WP.host.frames.count');
        const time = await counts('m.video.currentTime');
        await sleep(3000);
        const drawn = await evaluate('WP.host.frames.count') - before;
        if (drawn > 1) record(`${drawn} overlay frames in 3 s`);
        if (!(await counts('m.video.currentTime') > time + 1)) record('the video stood still');
        return true;
    }],
    ['titled frames: the marquee and plaque repaint with each title, and hold still on Low', async () => {
        const mock = jellyfinServer();
        for (const frame of ['drive-in', 'porthole']) {
            await fresh(`${WEB}/stage.html?w=jellyfin&tier=low`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', frame }));
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) { record(`${frame}: never played`); continue; }
            await counts(`(f => { const paint = f.paint; f.paint = (ctx, L, env) => { window.painted = env.title; return paint(ctx, L, env); }; })(m.frameDef)`);
            await counts('m.skip(1)');
            const title = await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2 && m.item.Name !== 'Test Pattern No. 3' && JellyfinLogic.titleOf(m.item)`), 8000);
            const painted = await evaluate('window.painted');
            if (!title || painted !== title) record(`${frame}: the art shows ${JSON.stringify(painted)}, not ${JSON.stringify(title)}`);
            await sleep(4600);   // past the 🔇 badge's fade
            const before = await evaluate('WP.host.frames.count');
            await sleep(2000);
            const drawn = await evaluate('WP.host.frames.count') - before;
            if (drawn > 1) record(`${frame}: ${drawn} overlay frames in 2 s on Low`);
        }
        return true;
    }],
    ['power: on battery at most 720p; battery saver shows posters, with no video at all', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/index.html?w=jellyfin&tier=high`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off' }));
        if (!await waitFor(() => inStage(`WP.stage.manager.state === 'playing'`), 10000)) return record('never played');
        const height = () => {
            const asked = mock.state.log.filter(r => r.path.endsWith('/PlaybackInfo')).at(-1);
            return Number(JSON.parse(asked.body).DeviceProfile.CodecProfiles[0].Conditions.find(c => c.Property === 'Height').Value);
        };
        if (height() !== 1080) record(`plugged in at High it asked for ${height()}p`);
        await evaluate(`WP.power({ battery: { charging: false, level: 0.6 } })`);
        await sleep(300);
        await inStage('WP.stage.manager.skip(1)');
        await waitFor(() => inStage(`WP.stage.manager.item.Name !== 'Test Pattern No. 3' && WP.stage.manager.state === 'playing'`), 8000);
        if (height() > 720) record(`on battery it asked for ${height()}p`);
        await evaluate(`WP.power({ battery: { charging: false, level: 0.6 }, saver: true })`);
        const poster = await waitFor(() => inStage(`WP.stage.manager.state === 'poster' && !document.querySelector('video') && (p => p.complete && p.naturalWidth > 0 && p.src)(WP.stage.manager.poster)`), 6000);
        if (!poster) record(`state ${await inStage('WP.stage.manager.state')}, video ${await inStage('!!document.querySelector("video")')}`);
        else if (!poster.includes('/Images/Backdrop')) record('poster isn\'t the backdrop');
        await sleep(1300);
        await shoot('jellyfin-poster');
        return true;
    }],
    ['keys: M for sound, S steps through subtitles and remembers, N moves on', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder' }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record('never played');
        await press('m');   // a real key press: sound needs a user gesture
        if (await counts('m.video.muted')) record('M left it muted');
        const subs = await counts('m.cycleSubtitles()');
        if (!await waitFor(() => counts(`m.state === 'playing' && m.subtitle?.index === 4`), 6000)) record(`S said ${subs}, track ${JSON.stringify(await counts('m.subtitle'))}`);
        if (JSON.stringify(await evaluate(`JSON.parse(localStorage.getItem('wp:jellyfin:subs'))`)) !== JSON.stringify({ [await counts('m.item.Id')]: 4 })) record('pick not remembered');
        const before = await counts('m.item.Name');
        await counts('m.skip(1)');
        if (!await waitFor(() => counts(`m.state === 'playing' && m.item.Name !== ${JSON.stringify(before)}`), 6000)) record('N didn\'t move on');
        if (await counts('m.video.muted')) record('sound didn\'t carry over to the next item');
        return true;
    }],
    ['cinema: the curtains part for the show, close on pause and between items', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, frame: 'cinema' }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record('never played');
        // The overlay's alpha just inside the left of the screen: velvet there means closed.
        const shut = () => counts(`(s => m.ctx.getImageData(Math.round((s.x + s.w * 0.12) * devicePixelRatio), Math.round((s.y + s.h * 0.6) * devicePixelRatio), 1, 1).data[3] > 230)(m.layout.screen)`);
        if (!await waitFor(async () => !await shut(), 3000)) record('curtains still closed once playing');
        await counts('m.togglePause()');
        if (!await waitFor(shut, 2000)) record('pause didn\'t close the curtains');
        await counts('m.togglePause()');
        // The curtains move in the wallpaper's own time, which a loaded machine
        // stretches; the wait ends as soon as they're open.
        if (!await waitFor(async () => !await shut(), 4000)) record('play didn\'t open them');
        await counts('m.skip(1)');
        if (!await waitFor(shut, 1500)) record('a change didn\'t close them');
        await shoot('jellyfin-cinema-closing');
        if (!await waitFor(async () => !await shut(), 3000)) record('they didn\'t reopen after the change');
        return true;
    }],
    ['Christmas frames: about 12 fps and still on Low; an option repaints once; the TV ornament in three sizes', async () => {
        const mock = jellyfinServer();
        for (const frame of ['christmas-lights', 'snowed-in', 'christmas-tree']) {
            for (const [tier, low, high] of [['medium', 10, 30], ['low', 0, 1]]) {
                await fresh(`${WEB}/stage.html?w=jellyfin&tier=${tier}&date=2026-12-24T20:00:00`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, frame }));
                if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record(`${frame} ${tier}: never played`);
                await sleep(4600);   // past the 🔇 badge's fade
                // Medium: what it draws (the stage also ticks for early wakes it lets pass); Low: any tick at all.
                const drawn = tier === 'low' ? await framesIn(2000) : await (async () => { const d = await counts('m.draws'); await sleep(2000); return await counts('m.draws') - d; })();
                if (drawn < low || drawn > high) record(`${frame} ${tier}: ${drawn} frames in 2 s`);
                if (tier === 'medium') await shoot(`jellyfin-${frame}-lit`);
            }
        }
        // Still on the tree: each option is one repaint, and the ornament's screen grows with its setting.
        const widths = [];
        for (const size of ['small', 'medium', 'large']) {
            const before = await counts('m.paints');
            await counts(`m.applySettings({ ...m.config, xmasTv: '${size}' })`);
            const after = await counts('({ paints: m.paints, w: m.layout.screen.w, ratio: m.layout.screen.w / m.layout.screen.h })');
            if (after.paints - before !== 1) record(`xmasTv ${size}: ${after.paints - before} repaints`);
            if (Math.abs(after.ratio - 16 / 9) > 0.01) record(`xmasTv ${size}: the screen is ${after.ratio.toFixed(3)}`);
            widths.push(after.w);
        }
        if (!(widths[0] < widths[1] && widths[1] < widths[2])) record(`the ornament's sizes: ${widths.map(v => v.toFixed(0)).join(', ')}`);
        const steady = await counts('m.paints');
        await counts(`m.applySettings({ ...m.config, volume: 0.5 })`);
        if (await counts('m.paints') !== steady) record('the volume repainted the room');
        return true;
    }],
    ['Big Old TV: mostly screen in every wood and style, tiny controls, an option repaints once, the volume doesn\'t', async () => {
        jellyfinServer();
        const woods = ['oak', 'mahogany', 'maple', 'ebony', 'avocado', 'tangerine', 'turquoise', 'cream', 'walnut'];
        for (const [name, width, height, mobile, least] of [['landscape', 1280, 800, false, 0.85], ['portrait', 412, 915, true, 0.88]]) {
            await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
            await stageAt(`${WEB}/stage.html?w=jellyfin&thumb=1&host=${mobile ? 'android' : 'standalone'}`, { 'wp:jellyfin': { configVersion: 1, frame: 'big-tv' } });
            await sleep(300);
            let n = 0;
            // Every step changes something, so every step is one repaint.
            for (const [style, controls] of [['fifties', 'side'], ['fifties', 'below'], ['seventies', 'below'], ['seventies', 'side']]) {
                for (const ornament of ['cat', 'none', 'plant']) {
                    const wood = woods[n++ % woods.length], where = `${name} ${style} ${controls} ${wood}`;
                    const before = await counts('m.paints');
                    await counts(`m.applySettings({ ...m.config, bigTvStyle: '${style}', bigTvControls: '${controls}', bigTvWood: '${wood}', bigTvOrnament: '${ornament}' })`);
                    const L = await counts(`(({ screen, cabinet, panel, dials, pilot, below }) => ({ screen, cabinet, panel, dials, pilot, below, paints: m.paints, vw: innerWidth, bottom: innerHeight - WP.host.insets.bottom }))(m.layout)`);
                    const { screen: s, cabinet: c, panel: p } = L;
                    if (L.paints - before !== 1) record(`${where}: ${L.paints - before} repaints`);
                    if (s.w / L.vw < least) record(`${where}: the screen is ${(100 * s.w / L.vw).toFixed(1)}% of the width`);
                    if (Math.abs(s.w / s.h - 16 / 9) > 0.01) record(`${where}: the screen is ${(s.w / s.h).toFixed(3)}`);
                    if (c.x < 0 || c.y < 0 || c.x + c.w > L.vw || c.y + c.h > L.bottom) record(`${where}: the cabinet leaves the view`);
                    if (s.x < c.x || s.y < c.y || s.x + s.w > c.x + c.w || s.y + s.h > c.y + c.h) record(`${where}: the screen leaves the cabinet`);
                    if (L.below !== (mobile || controls === 'below')) record(`${where}: the controls are ${L.below ? 'below' : 'at the side'}`);
                    if (L.below ? p.y < s.y + s.h : p.x < s.x + s.w) record(`${where}: the controls overlap the screen`);
                    for (const d of [...L.dials, L.pilot]) {
                        if (d.x - d.r < p.x || d.x + d.r > p.x + p.w || d.y - d.r < p.y || d.y + d.r > p.y + p.h) record(`${where}: a control is off its strip`);
                        if (d.r > s.w * 0.03) record(`${where}: a knob ${d.r.toFixed(0)} px across a ${s.w.toFixed(0)} px screen isn't small`);
                    }
                    if (await evaluate(DRAWN) < 12) record(`${where}: barely drawn`);
                }
            }
            const steady = await counts('m.paints');
            await counts(`m.applySettings({ ...m.config, volume: 0.5 })`);
            if (await counts('m.paints') !== steady) record(`${name}: the volume repainted the set`);
            await counts(`m.applySettings({ ...m.config, bigTvStyle: 'fifties', bigTvWood: 'turquoise', bigTvOrnament: 'cat' })`);
            await sleep(200);
            await shoot(`jellyfin-big-tv-fifties-${name}`);
        }
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        return true;
    }],
    ['Big Old TV: the knob follows the channel, snow between items, a dot on pause, and still on Low', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin&tier=low`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, frame: 'big-tv' }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record('never played');
        // The overlay's pixel in the middle of the screen: opaque while snow or the dark tube covers the video.
        const covered = () => counts(`(s => m.ctx.getImageData(Math.round((s.x + s.w / 2) * devicePixelRatio), Math.round((s.y + s.h * 0.3) * devicePixelRatio), 1, 1).data[3] > 200)(m.layout.screen)`);
        // Note the channel each overlay frame draws its knob at.
        await counts(`(f => { const tick = f.tick; window.knobs = []; f.tick = (ctx, t, L, env) => { window.knobs.push(env.channel); return tick(ctx, t, L, env); }; })(m.frameDef)`);
        if (await covered()) record('the screen is covered while playing');
        const paints = await counts('m.paints'), channel = await counts('m.channel');
        await counts('m.skip(1)');
        if (!await waitFor(covered, 3000)) record('no snow between items');
        if (!await waitFor(async () => !await covered() && await counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 8000)) record('the snow never cleared');
        if (await counts('m.channel') !== channel + 1 || (await evaluate('window.knobs')).at(-1) !== channel + 1) record('the knob didn\'t follow the channel');
        if (await counts('m.paints') !== paints) record('a new item repainted the set');
        await sleep(4600);   // past the 🔇 badge's fade
        const drawn = await framesIn(2000);
        if (drawn > 1) record(`${drawn} overlay frames in 2 s on Low`);
        await counts('m.togglePause()');
        await sleep(1300);
        if (!await covered()) record('pause left the picture up');
        await shoot('jellyfin-big-tv-off');
        await counts('m.togglePause()');
        if (!await waitFor(async () => !await covered(), 3000)) record('play didn\'t bring the picture back');
        return true;
    }],
    ['mantel: the fire flickers at about 12 fps, and holds still on Low', async () => {
        const mock = jellyfinServer();
        for (const [tier, low, high] of [['medium', 10, 30], ['low', 0, 1]]) {
            await fresh(`${WEB}/stage.html?w=jellyfin&tier=${tier}`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, frame: 'mantel' }));
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.2`), 10000)) return record(`${tier}: never played`);
            await sleep(4600);   // past the 🔇 badge's fade
            const drawn = await framesIn(2000);
            if (drawn < low || drawn > high) record(`${tier}: ${drawn} frames in 2 s`);
        }
        return true;
    }],
    // The playback controls (jellyfin-controls.js): every frame has all
    // six, and a real tap on each does what it says.
    ['every frame\'s controls: a tap pauses and plays, skips 15 s either way, the next and the one before, the sound', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin&thumb=1`);
        await stageReady();
        const tap = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); };
        for (const frame of await evaluate('JellyfinFrames.list().map(f => f.id)')) {
            await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, segment: 'whole', frame }));
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.3`), 10000)) { record(`${frame}: never played`); continue; }
            const at = await counts(`Object.fromEntries(JellyfinControls.ACTIONS.map(a => { const c = JellyfinControls.find(m.layout.controls, a); return [a, c && { ...JellyfinControls.point(c, a), id: c.id, overlay: !!c.overlay }]; }))`);
            const missing = Object.keys(at).filter(a => !at[a]);
            if (missing.length) { record(`${frame}: no control for ${missing.join(', ')}`); continue; }
            // Every control's point lands on that control's action (none hidden under another).
            const wrong = await counts(`JellyfinControls.ACTIONS.filter(a => { const c = JellyfinControls.find(m.layout.controls, a), p = JellyfinControls.point(c, a); return JellyfinControls.hit(m.layout.controls, p.x, p.y)?.action !== a; })`);
            if (wrong.length) record(`${frame}: tapping ${wrong.join(', ')} hits something else`);
            const press = async action => {
                const { x, y, overlay } = at[action];
                if (overlay) { await mouse('mouseMoved', x + 3, y); await sleep(120); }   // the bar shows for a pointer
                await tap(x, y);
            };
            const failed = what => record(`${frame}: ${what}`);
            let t = await counts('m.position()');
            await press('fwd');
            if (!await waitFor(() => counts(`m.position() > ${t + 10}`), 3000)) failed(`+15 went from ${t.toFixed(1)} to ${(await counts('m.position()')).toFixed(1)}`);
            t = await counts('m.position()');
            await press('back');
            if (!await waitFor(() => counts(`m.position() < ${t - 10}`), 3000)) failed(`−15 went from ${t.toFixed(1)} to ${(await counts('m.position()')).toFixed(1)}`);
            await press('play');
            if (!await waitFor(() => counts('m.userPaused && m.video.paused'), 2000)) failed('didn\'t pause');
            await press('play');
            if (!await waitFor(() => counts('!m.userPaused && !m.video.paused'), 2000)) failed('didn\'t play again');
            const muted = await counts('m.muted');
            await press('mute');
            if (!await waitFor(() => counts(`m.muted === ${!muted} && m.video.muted === ${!muted}`), 2000)) failed('the sound didn\'t switch');
            const name = await counts('m.item.Name');
            // m.item changes the moment a skip starts; m.playing only once the server has answered and the
            // new video is on its way, which is what going to it means.
            await press('next');
            if (!await waitFor(() => counts(`m.state === 'playing' && m.playing?.item.Name !== ${JSON.stringify(name)}`), 8000)) failed('didn\'t go to the next');
            await sleep(300);
            await press('prev');
            if (!await waitFor(() => counts(`m.state === 'playing' && m.playing?.item.Name === ${JSON.stringify(name)}`), 8000)) failed(`didn't go back: on ${await counts('m.playing?.item.Name')}`);
        }
        return true;
    }],
    ['keys: Space, ←/→ and J/L by 15 s, with Shift by a minute, Home, N, P and M', async () => {
        const mock = jellyfinServer();
        await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, segment: 'whole' }));
        if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.3`), 10000)) return record('never played');
        // Note what each key asks of the player.
        await counts(`(window.asked = [], ['seek', 'restart', 'skip', 'toggleMute', 'togglePause'].forEach(k => { const real = m[k].bind(m); m[k] = (...a) => (window.asked.push([k, ...a].join(' ')), real(...a)); }))`);
        const key = (name, shift = false) => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(name)}, shiftKey: ${shift}, bubbles: true }))`);
        const want = [[' ', false, 'togglePause'], [' ', false, 'togglePause'], ['ArrowRight', false, 'seek 15'], ['ArrowLeft', false, 'seek -15'], ['ArrowRight', true, 'seek 60'],
            ['ArrowLeft', true, 'seek -60'], ['l', false, 'seek 15'], ['j', false, 'seek -15'], ['L', false, 'seek 15'], ['Home', false, 'restart'], ['m', false, 'toggleMute'], ['m', false, 'toggleMute']];
        for (const [name, shift, asked] of want) {
            await evaluate('window.asked.length = 0');
            await key(name, shift);
            await sleep(80);
            const got = await evaluate('window.asked.join(", ")');
            if (got !== asked) record(`${shift ? 'Shift+' : ''}${name === ' ' ? 'Space' : name}: ${got || 'nothing'}, not ${asked}`);
        }
        // And the effects: Space really pauses; → really moves.
        await key(' ');
        if (!await waitFor(() => counts('m.userPaused && m.video.paused'), 1000)) record('Space didn\'t pause the video');
        await key(' ');
        await key('Home');
        await sleep(200);
        const t = await counts('m.position()');
        await key('ArrowRight');
        if (!await waitFor(() => counts(`m.position() > ${t + 10}`), 2000)) record(`→ moved from ${t.toFixed(1)} to ${(await counts('m.position()')).toFixed(1)}`);
        const name = await counts('m.item.Name');
        await key('n');
        if (!await waitFor(() => counts(`m.state === 'playing' && m.item.Name !== ${JSON.stringify(name)}`), 8000)) record('N didn\'t go on');
        await key('p');
        if (!await waitFor(() => counts(`m.state === 'playing' && m.item.Name === ${JSON.stringify(name)}`), 8000)) record('P didn\'t go back');
        return true;
    }],
    ['a transcode seeks: the server starts it again 15 s on, and presses close together ask once', async () => {
        const mock = jellyfinServer();
        const ids = ITEMS.map(item => item.Id), burned = ITEMS.find(item => item.streams.some(s => s.DeliveryMethod === 'Encode')).Id;
        await fresh(`${WEB}/stage.html?w=jellyfin`, { ...jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'always', subtitleLanguage: 'eng', segment: 'whole', showTitle: false }),
            'wp:jellyfin:bag': { key: `o:${[...ids].sort().join(',')}`, order: ids, at: ids.indexOf(burned) - 1 } });
        if (!await waitFor(() => counts(`m.state === 'playing' && m.item.Id === ${JSON.stringify(burned)} && m.playing.transcoded && m.video.currentTime > 1`), 12000)) {
            return record(`never transcoded: on ${await counts('m.item?.Name')}, transcoded ${await counts('m.playing?.transcoded')}`);
        }
        // The asks with a start time (each play asks first without one, and a preflight comes before each).
        const asks = () => mock.state.log.filter(r => r.method === 'POST' && r.path.endsWith('/PlaybackInfo')).map(r => JSON.parse(r.body || '{}')).filter(b => b.StartTimeTicks > 0);
        const before = asks().length, t = await counts('m.position()');
        await counts('m.act("fwd")');
        await sleep(150);
        await counts('m.act("fwd")');
        if (!await waitFor(async () => asks().length > before && await counts(`m.state === 'playing' && m.playing.offset > 0 && m.video.currentTime > 0.2`), 8000)) return record('never asked again');
        const sent = asks().slice(before);
        if (sent.length !== 1) record(`${sent.length} restarts for two presses`);
        const start = (sent[0]?.StartTimeTicks || 0) / 1e7;
        if (Math.abs(start - (t + 30)) > 2) record(`asked to start at ${start.toFixed(1)} s, not about ${(t + 30).toFixed(1)}`);
        const now = await counts('m.position()');
        if (!(now > t + 27 && now < t + 36)) record(`position ${now.toFixed(1)} after +30 from ${t.toFixed(1)}`);
        if (!await counts('m.playing.transcoded && m.playing.offset > 0')) record('the new stream isn\'t an offset transcode');
        return true;
    }],
    ['controls on Low: a press draws for a moment, then the overlay goes quiet; the setting hides them', async () => {
        const mock = jellyfinServer();
        for (const frame of ['old-tv', 'none', 'porthole', 'christmas-tree']) {
            await fresh(`${WEB}/stage.html?w=jellyfin&tier=low`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', showTitle: false, segment: 'whole', frame }));
            if (!await waitFor(() => counts(`m.state === 'playing' && m.video.currentTime > 0.3`), 10000)) { record(`${frame}: never played`); continue; }
            await sleep(4600);   // past the 🔇 badge's fade
            await counts('m.act("back")');   // not forward: the 24 s fixture would end, and change items
            const busy = await framesIn(300);
            if (busy < 2) record(`${frame}: only ${busy} frames while the press showed`);
            await sleep(2000);
            const drawn = await framesIn(2000);
            if (drawn > 1) record(`${frame}: ${drawn} overlay frames in 2 s after a press`);
        }
        await fresh(`${WEB}/stage.html?w=jellyfin`, jellyfinSignedIn(mock, { order: 'inOrder', subtitles: 'off', frame: 'old-tv', showControls: false }));
        if (!await waitFor(() => counts(`m.state === 'playing'`), 10000)) return record('never played without controls');
        if (await counts('m.layout.controls.length')) record('controls with showControls off');
        return true;
    }],
];
