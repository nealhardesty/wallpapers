// Aurora Cabin: warm windows against the cold at night, the aurora green
// and never pink, the decorations as set (and none when none), the lamps
// lit at dusk the first time it's seen that day, and its visitors come
// in at an edge, masked by what stands nearer, leaving prints.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, DRAWN, stageWith, press, shoot } from '../harness.mjs';

export default [['night: the windows warm, the aurora green not pink, decorations as set', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const quiet = { configVersion: 1, sky: 'night', snow: 0, animals: 'off', decorations: 'festive', pattern: 'steady' };
    if (!await stageWith('aurora-cabin', quiet, '&seed=7&tier=high&date=2026-12-07T22:00')) { await cdp.send('Emulation.clearDeviceMetricsOverride'); return record('no boot'); }
    let s = await st();
    if (s.look !== 'night' || s.bulbs < 80 || !(s.act > 0.2)) record(`frame one: ${JSON.stringify({ look: s.look, bulbs: s.bulbs, act: s.act })}`);
    if (await evaluate(DRAWN) < 12) record('frame one is barely drawn');
    if (!await waitFor(async () => (await st()).done, 30000)) record('the brushwork never finished');
    await sleep(600);
    s = await st();
    const patch = `((x, y, r) => { const c = document.querySelector('canvas'), d = devicePixelRatio, p = c.getContext('2d').getImageData(Math.round((x - r) * d), Math.round((y - r) * d), Math.round(2 * r * d), Math.round(2 * r * d)).data, s = [0, 0, 0];
            for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) s[k] += p[i + k]; return s.map(v => Math.round(v / (p.length / 4))); })`;
    // A front window against the snow on the meadow away from the cabin.
    const w = s.windows[0], win = await evaluate(`${patch}(${w.x}, ${w.y}, 3)`), snow = await evaluate(`${patch}(${Math.round(1280 * 0.08)}, ${Math.round(s.hY + (800 - s.hY) * 0.45)}, 6)`);
    if (!(win[0] - win[2] > 70 && win[0] > snow[0] + 60)) record(`the window ${JSON.stringify(win)} isn't warm against the snow ${JSON.stringify(snow)}`);
    if (!(snow[2] > snow[0])) record(`the snow isn't cool at night: ${JSON.stringify(snow)}`);
    // The aurora: lit pixels green or teal, never pink or magenta.
    const aur = await evaluate(`(m => { const c = m.aur, p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0, pink = 0, g = 0, r = 0;
            for (let i = 0; i < p.length; i += 4) { const a = p[i + 3]; if (a < 24) continue; const R = p[i], G = p[i + 1], B = p[i + 2]; lit++; g += G; r += R;
                if (CabinLogic.isPink([R, G, B])) pink++; }
            return { lit, pink, g: g / Math.max(1, lit), r: r / Math.max(1, lit) }; })(WP.stage.manager)`);
    if (aur.lit < 200 || aur.pink > 0 || !(aur.g > aur.r * 1.5)) record(`the aurora: ${JSON.stringify(aur)}`);
    await shoot('aurora-cabin-night');
    // The aurora moves every frame and smoothly (§10.53.2): it was redrawn a dozen times a
    // second with its folds re-scrambled whenever the activity moved, which read as jerks.
    // Its canvas over 40 frames: every frame a little different, no frame a jump (change per
    // millisecond, so a slow frame on a busy runner isn't one).
    const motion = `new Promise(done => { const m = WP.stage.manager, c = m.aur, g = c.getContext('2d'), orig = m.draw.bind(m), diffs = []; let prev = null, at = 0, n = 0;
            m.draw = (...a) => { orig(...a); const p = g.getImageData(0, 0, c.width, c.height).data, now = performance.now(); let d = 0;
                if (prev) { for (let i = 1; i < p.length; i += 4) d += Math.abs(p[i] - prev[i]); diffs.push(d / (p.length / 4) / Math.max(1, now - at) * 16.7); }
                prev = p; at = now; if (++n > 40) { m.draw = orig; const s = [...diffs].sort((x, y) => x - y); done({ gl: m.glOk(), min: s[0], median: s[s.length >> 1], max: s.at(-1) }); } }; })`;
    for (const fallback of [false, true]) {
        if (fallback) await evaluate('(m => { m.aurGL = null; m.auroraSize(); })(WP.stage.manager)');
        const mo = await evaluate(motion);
        if (!(mo.min > 0) || mo.max > mo.median * 3 + 0.02) record(`the aurora's motion${fallback ? ' in 2D' : ''}: ${JSON.stringify(mo)}`);
    }
    // A tap on the cabin puts its lamps out; L lights them again.
    const b = s.cabinBox;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: (b[0] + b[2]) / 2, y: b[3] - 8, button: 'left', buttons: 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: (b[0] + b[2]) / 2, y: b[3] - 8, button: 'left', buttons: 0, clickCount: 1 });
    if (!await waitFor(async () => (await st()).house < 0.1, 6000)) record(`a tap on the cabin left the lamps at ${(await st()).house}`);
    await press('l');
    if (!await waitFor(async () => (await st()).house > 0.9, 6000)) record('L didn\'t light the lamps again');
    // A: the aurora surges.
    await press('a');
    if (!((await st()).surge > 0.3)) record('A didn\'t make the aurora surge');
    // No decorations: no bulbs, no lantern. Custom, only the lit spruce: its bulbs alone.
    if (!await stageWith('aurora-cabin', { ...quiet, decorations: 'none' }, '&seed=7&tier=high&date=2026-12-07T22:00')) return record('no boot');
    s = await st();
    if (s.bulbs || s.deco || s.decor) record(`decorations none: ${JSON.stringify({ bulbs: s.bulbs, deco: s.deco, decor: s.decor })}`);
    await shoot('aurora-cabin-plain');
    const custom = { ...quiet, decorations: 'custom', decoWreath: false, decoEaves: false, decoPorch: false, decoCandles: false, decoLantern: false, decoSled: false };
    if (!await stageWith('aurora-cabin', custom, '&seed=7&tier=high&date=2026-12-07T22:00')) return record('no boot');
    s = await st();
    const tree = await evaluate('WP.stage.manager.scene.lay.treeBulbs.length');
    if (s.decor !== 'tree' || s.bulbs !== tree) record(`only the lit spruce: ${JSON.stringify({ decor: s.decor, bulbs: s.bulbs, tree })}`);
    // In season by default: December, yes; in March, none.
    if (!await stageWith('aurora-cabin', { configVersion: 1, sky: 'night', animals: 'off' }, '&seed=7&date=2026-03-07T22:00')) return record('no boot');
    if ((await st()).decor) record(`decorations in March: ${(await st()).decor}`);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    return true;
}], ['the lamps and lights come on at dusk the first time it is seen that day; Christmas Eve', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    if (!await stageWith('aurora-cabin', { configVersion: 1, animals: 'off' }, '&seed=7&date=2026-12-10T16:20')) return record('no boot');
    let s = await st();
    if (s.look !== 'dusk' || !s.lightUp || s.house > 0.05) record(`at dusk, first seen: ${JSON.stringify({ look: s.look, lightUp: s.lightUp, house: s.house })}`);
    if (!await waitFor(async () => (await st()).house > 0.95, 9000)) record(`the lamps never came on: ${(await st()).house}`);
    await sleep(3000);
    const mid = await st();
    if (!(mid.deco > 0.02 && mid.deco < 0.95)) record(`the string lights, part way: ${mid.deco}`);
    await shoot('aurora-cabin-light-up');
    if (await evaluate("localStorage.getItem('wp:aurora-cabin:lit')") !== '"2026-12-10"') record(`not remembered: ${await evaluate("localStorage.getItem('wp:aurora-cabin:lit')")}`);
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=aurora-cabin&seed=7&date=2026-12-10T16:40` });
    await waitFor(() => evaluate('WP.stage?.ready'));
    s = await st();
    if (s.lightUp || s.house < 0.95) record(`seen already today, but: ${JSON.stringify({ lightUp: s.lightUp, house: s.house })}`);
    // Christmas Eve: a candle in every window, even with decorations off.
    if (!await stageWith('aurora-cabin', { configVersion: 1, sky: 'night', animals: 'off', decorations: 'none' }, '&seed=7&date=2026-12-24T21:00')) return record('no boot');
    s = await st();
    if (s.festive !== 'eve' || s.decor !== 'candles') record(`Christmas Eve: ${JSON.stringify({ festive: s.festive, decor: s.decor })}`);
    if (!await stageWith('aurora-cabin', { configVersion: 1, sky: 'night', animals: 'off', decorations: 'none', festive: false }, '&seed=7&date=2026-12-24T21:00')) return record('no boot');
    if ((await st()).festive) record('Christmas Eve with it switched off');
    return true;
}], ['reindeer crossing by the lake, a fox, a raccoon, a squirrel: in at an edge, masked by what is nearer, prints, out the far side', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    for (const [kind, look] of [['reindeer', 'night'], ['fox', 'night'], ['raccoon', 'night'], ['squirrel', 'day']]) {
        if (!await stageWith('aurora-cabin', { configVersion: 1, sky: look, snow: 0, animals: 'off' }, `&seed=7&tier=high&date=2026-12-07T${look === 'day' ? '12' : '22'}:00`)) { record('no boot'); continue; }
        // Its path's mask: what stands nearer is in it (the ridge's woods; the lit
        // spruce and the porch for the raccoon; for the fox and squirrel the drift
        // in front is drawn over them instead).
        const mask = await evaluate(`(m => { const c = m.scene.masks['${kind}'], p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < p.length; i += 4) if (p[i] > 128) n++; return n / (p.length / 4); })(WP.stage.manager)`);
        if ((kind === 'reindeer' || kind === 'raccoon') && !(mask > 0.02)) record(`${kind}: nothing masks its path (${mask})`);
        const a = await evaluate(`(m => { const a = m.callAnimal('${kind}');
                const out = a.dir > 0 ? a.x < a.x0 : a.x > a.x1;
                return { out, dir: a.dir, x: a.x, x0: a.x0, x1: a.x1, n: m.animals.length }; })(WP.stage.manager)`);
        if (!a.out) record(`${kind} was made in view: ${JSON.stringify(a)}`);
        if (kind === 'reindeer' && a.n < 3) record(`a herd of ${a.n}`);
        if (!await waitFor(async () => (await st()).animals.some(x => x.seen), 45000)) { record(`${kind} never came into view`); continue; }
        const seen = (await st()).animals.find(x => x.seen).seen;
        if (!(seen.x0 < 0 || seen.x1 > seen.W)) record(`${kind} popped in at ${seen.x0.toFixed(0)}–${seen.x1.toFixed(0)} of ${seen.W}`);
        await sleep(2500);
        if (!((await st()).prints > 2)) record(`${kind}: no prints`);
        await shoot(`aurora-cabin-${kind}`);
        // Sent on its way out the far side (a herd in its order): gone only once out of view.
        await evaluate(`(m => { m.animals.forEach((a, i) => { a.state = a.kind === 'squirrel' ? 'bound' : 'walk'; a.t = 0; a.stops = a.maxStops = 0; a.willRear = false; a.pounces = a.maxPounce = 0; a.targetX = undefined; a.x = (a.dir > 0 ? a.x1 - 0.3 : a.x0 + 0.3) - a.dir * i * 3.2; }); })(WP.stage.manager)`);
        if (!await waitFor(async () => !(await st()).animals.length, 30000)) record(`${kind} never left: ${JSON.stringify((await st()).animals)}`);
    }
    await evaluate(`(m => { m.applySettings({ ...m.config, animals: 'off' }); m.nextAnimalAt = 0; })(WP.stage.manager)`);
    await sleep(600);
    if ((await st()).animals.length) record('a visitor with animals off');
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    return true;
}]];
