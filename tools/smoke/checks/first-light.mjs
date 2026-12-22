// First Light: twenty seconds after New Zealand's midnight (UTC+13),
// Auckland is in 2027 and glows gold while Suva (UTC+12) waits, cool,
// and the corner names it next; a tap on Suva shows its countdown; D
// starts the preview, V changes the look and L hides the names, each
// drawn; an ordinary December day counts down to the New Year; Low draws.
import { sleep } from '../../chrome.mjs';
import { record, evaluate, DRAWN, mouse, drag, stageWith, press, shoot } from '../harness.mjs';

export default [['NZ gold and Suva waiting, a tap shows a countdown, D, V, L, an ordinary day, Low', async () => {
    const st = `(m => { const ms = m.simNow(), ctx = m.context(ms), p = FirstLightLogic.progress(ctx.strikes || [], ms), lon = m.shownLon();
            const city = name => { const c = m.cities.find(c => c.name === name); const s = m.project(c.v, lon); return { offset: c.offset, x: s.x, y: s.y, z: s.z }; };
            return JSON.parse(JSON.stringify({ newYear: ctx.newYear, year: ctx.year, done: p.done, next: p.next && p.next.offset, last: p.last && p.last.offset,
                look: m.config.look, labels: m.config.labels, demo: !!m.demo, card: m.card && m.card.text, auckland: city('Auckland'), suva: city('Suva') })); })(WP.stage.manager)`;
    // The warmth (red less blue) round a point on the screen.
    const warmth = (x, y) => evaluate(`(() => {
            const src = document.querySelector('canvas'), k = src.width / innerWidth, probe = document.createElement('canvas');
            probe.width = probe.height = 9;
            const g = probe.getContext('2d', { willReadFrequently: true });
            g.drawImage(src, ${x} * k - 9 * k, ${y} * k - 9 * k, 18 * k, 18 * k, 0, 0, 9, 9);
            const d = g.getImageData(0, 0, 9, 9).data; let w = 0;
            for (let i = 0; i < d.length; i += 4) w += d[i] - d[i + 2];
            return w / 81;
        })()`);
    if (!await stageWith('first-light', { configVersion: 1, tilt: 'south' }, '&date=2026-12-31T11:00:20Z')) return record('no boot');
    await sleep(2500);
    let s = await evaluate(st);
    if (!s.newYear || s.year !== 2027 || s.last !== 780 || s.next !== 720 || s.done !== 3) record(`not New Zealand's New Year: ${JSON.stringify(s)}`);
    if (s.auckland.offset !== 780 || s.suva.offset !== 720 || s.auckland.z < 0.1 || s.suva.z < 0.1) record(`Auckland and Suva out of sight or in the wrong zones: ${JSON.stringify(s)}`);
    const gold = await warmth(s.auckland.x, s.auckland.y), cool = await warmth(s.suva.x, s.suva.y);
    if (!(gold > 20 && gold > cool + 35)) record(`Auckland is not gold beside Suva: warmth ${gold.toFixed(1)} against ${cool.toFixed(1)}`);
    if (await evaluate(DRAWN) < 2) record('nothing drawn');
    await shoot('first-light-new-zealand');
    // A tap on Suva: its card, counting down to 2027.
    await mouse('mousePressed', s.suva.x, s.suva.y);
    await mouse('mouseReleased', s.suva.x, s.suva.y);
    await sleep(600);
    s = await evaluate(st);
    if (!s.card || s.card.title !== 'Suva' || !/^2027 in 59 m \d\d s$/.test(s.card.status)) record(`a tap on Suva: ${JSON.stringify(s.card)}`);
    await shoot('first-light-card');
    // V, L and D.
    await press('v');
    await sleep(1200);
    s = await evaluate(st);
    if (s.look !== 'enamel' || await evaluate(DRAWN) < 2) record(`V: ${s.look}`);
    await shoot('first-light-enamel');
    await press('l');
    s = await evaluate(st);
    if (s.labels !== false) record('L left the names up');
    await press('d');
    await sleep(1500);
    s = await evaluate(st);
    if (!s.demo || !s.newYear || await evaluate(DRAWN) < 2) record(`D: ${JSON.stringify({ demo: s.demo, newYear: s.newYear })}`);
    // An ordinary December day: no New Year, a countdown to it on a tap.
    if (!await stageWith('first-light', { configVersion: 1 }, '&date=2026-12-07T21:20:00Z')) return record('no boot on an ordinary day');
    await sleep(2000);
    s = await evaluate(st);
    if (s.newYear || s.year !== 2027 || await evaluate(DRAWN) < 2) record(`an ordinary day: ${JSON.stringify(s)}`);
    await shoot('first-light-ordinary-day');
    // Low: drawn.
    if (!await stageWith('first-light', { configVersion: 1 }, '&date=2027-01-01T00:00:10Z&tier=low')) return record('no boot on Low');
    await sleep(2000);
    if (await evaluate(DRAWN) < 2) record('nothing drawn on Low');
    return true;
}],
// The close view, half a minute before China's midnight: the camera is
// already over Shanghai · Beijing's zone (look alive on the first frame),
// Shanghai sits on screen below the horizon, the bake keeps to the
// tier's pixels; over the next hour the camera glides to Jakarta ·
// Bangkok's zone, never faster than 2° a second, and is over it as it
// strikes; a drag turns it and it eases back; Z returns to the globe.
['close view: follows the next zone, gently; a drag, then Z back to the globe', async () => {
    if (!await stageWith('first-light', { configVersion: 1, view: 'close' }, '&date=2026-12-31T15:59:30Z')) return record('no boot');
    await sleep(1500);
    let s = await evaluate(`(m => { const ms = m.simNow(), ctx = m.context(ms), { prev, next } = m.around(ms, ctx), sh = m.cities.find(c => c.name === 'Shanghai'), p = m.project(sh.v, m.shownLon());
            return { close: m.close, next: next.group.offset, gap: FirstLightLogic.wrap(m.bakedLon - next.lon), shanghai: { x: p.x, y: p.y, z: p.z }, W: innerWidth, H: innerHeight, limb: m.limb,
                pixels: m.view.W * m.view.H, budget: FIRST_LIGHT_BUDGET[m.quality.tier], detail: m.view.detail }; })(WP.stage.manager)`);
    if (!s.close || s.next !== 480 || Math.abs(s.gap) > 6) record(`not over China's zone: ${JSON.stringify(s)}`);
    const sh = s.shanghai;
    if (!(sh.z > 0.3 && Math.abs(sh.x - s.W / 2) < s.W * 0.3 && sh.y > s.limb && sh.y < s.H)) record(`Shanghai not centre stage: ${JSON.stringify(s)}`);
    if (!s.detail || !(s.pixels <= s.budget * 1.01)) record(`the bake: ${s.pixels} px for ${s.budget}, detail ${s.detail}`);
    if (await evaluate(DRAWN) < 2) record('nothing drawn close up');
    await shoot('first-light-close');
    s = await evaluate(`(m => { const L = FirstLightLogic, from = Date.UTC(2026, 11, 31, 16), to = Date.UTC(2026, 11, 31, 17);
            let last = null, fastest = 0;
            for (let ms = from; ms <= to; ms += 1000) {
                m.focused = null;
                const f = m.focus(ms);
                if (last) fastest = Math.max(fastest, Math.hypot(L.wrap(f.lon - last.lon) * Math.cos(f.lat * Math.PI / 180), f.lat - last.lat));
                last = f;
            }
            m.focused = null;
            const jakarta = m.context(to).groups.get(420);
            return { fastest, miss: Math.hypot(L.wrap(last.lon - jakarta.lon), last.lat - jakarta.lat) }; })(WP.stage.manager)`);
    if (!(s.fastest > 0.01 && s.fastest < 2) || s.miss > 0.01) record(`the camera's hour: ${JSON.stringify(s)}`);
    await drag([[640, 500], [560, 500], [480, 500], [400, 500]]);
    await sleep(300);
    const spin = await evaluate('WP.stage.manager.spin');
    if (!(Math.abs(spin) > 1)) record(`a drag didn't turn the close view: ${spin}`);
    await press('z');
    await sleep(1200);
    s = await evaluate('({ close: WP.stage.manager.close, view: WP.stage.manager.config.view })');
    if (s.close || s.view !== 'globe' || await evaluate(DRAWN) < 2) record(`Z: ${JSON.stringify(s)}`);
    return true;
}]];
