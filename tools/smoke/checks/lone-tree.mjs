// Lone Tree: a painted, lit picture on frame one that brushes itself;
// the lit pool warmer than the snow in shadow; a tap focuses where it
// lands and R racks to the foreground (the tree melts into discs);
// aperture 0 is all sharp; the dusk light-up, once a day; Christmas Eve;
// a deer, a fox and a bear come in at an edge (never popping in), leave prints
// and go out the other side, and the bear stands by the tree; a saved
// animals: false is off; density thins the snow gradually; still
// and steady, it sends no frames.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, DRAWN, framesIn, stageWith, press, shoot } from '../harness.mjs';

export default [['painted and lit: the pool warmer than the shadows, a tap focuses there, R racks, aperture 0', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    const quiet = { configVersion: 1, sky: 'night', snow: 0, animals: 'off' };
    // (Pinned to one size: the blur a focus gives is in px of the screen, and an
    // earlier check may leave the window small enough to fall under the floors.)
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    if (!await stageWith('lone-tree', quiet, '&seed=7&tier=high&date=2026-12-10T21:00')) { await cdp.send('Emulation.clearDeviceMetricsOverride'); return record('no boot'); }
    let s = await st();
    if (s.bulbs < 80 || s.look !== 'night' || !(s.focus > 30)) record(`frame one: ${JSON.stringify(s)}`);
    if (await evaluate(DRAWN) < 12) record('frame one is barely drawn');
    if (!await waitFor(async () => (await st()).done, 30000)) record('the brushwork never finished');
    // The pool: the snow just in front of the tree's foot, against snow
    // in the shadows away from it; warmer (red over blue) and brighter.
    const patch = `((x, y, r) => { const c = document.querySelector('canvas'), d = devicePixelRatio, p = c.getContext('2d').getImageData(Math.round((x - r) * d), Math.round((y - r) * d), Math.round(2 * r * d), Math.round(2 * r * d)).data, s = [0, 0, 0];
            for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) s[k] += p[i + k]; return s.map(v => Math.round(v / (p.length / 4))); })`;
    const where = await evaluate(`(m => { const c = m.scene.cam, T = c.tree; const pool = [LoneLogic.sx(c, T.x - 1, T.z - 3.5), LoneLogic.groundY(c, T.x - 1, T.z - 3.5)];
            const far = [LoneLogic.sx(c, T.x + 22, T.z - 9), LoneLogic.groundY(c, T.x + 22, T.z - 9)]; return { pool, far, W: innerWidth }; })(WP.stage.manager)`);
    const pool = await evaluate(`${patch}(${where.pool[0]}, ${where.pool[1]}, 6)`), cold = await evaluate(`${patch}(${Math.min(where.W - 10, where.far[0])}, ${where.far[1]}, 6)`);
    const warmth = c => c[0] - c[2];
    if (!(warmth(pool) > warmth(cold) + 30 && pool[0] > cold[0] + 30)) record(`the pool ${JSON.stringify(pool)} isn't warmer than the shadows ${JSON.stringify(cold)}`);
    if (!(warmth(cold) < 0)) record(`the snow away from the tree isn't cool: ${JSON.stringify(cold)}`);
    await shoot('lone-tree-pool');
    // A tap on the snowy bank in front: focus racks to it, smoothly.
    const bank = await evaluate('(m => [innerWidth * 0.5, innerHeight - 20])(WP.stage.manager)');
    const tap = async ([x, y]) => {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    };
    await tap(bank);
    await sleep(120);
    s = await st();
    if (!s.tap || s.tap.what !== 'near' || !(s.focus < 38 && s.focus > 14)) record(`a tap on the bank: ${JSON.stringify({ tap: s.tap, focus: s.focus })}`);
    if (!await waitFor(async () => Math.abs((await st()).focus - 14) < 1, 4000)) record(`the focus never reached the bank: ${(await st()).focus}`);
    if (!((await st()).radii.mid > 1.2)) record('the tree stayed sharp with the bank in focus');
    // …and a tap on the tree brings it back.
    const t = s.treePx;
    await tap([t.x, (t.top + t.foot) / 2]);
    if (!await waitFor(async () => { const n = await st(); return n.tap?.what === 'tree' && Math.abs(n.focus - n.treeZ) < 0.5; }, 4000)) record(`a tap on the tree: ${JSON.stringify((await st()).tap)}`);
    await evaluate('WP.stage.manager.tap = null');
    // R: the foreground; the tree is bokeh now, its discs big.
    await press('r');
    if (!await waitFor(async () => (await st()).focus < 1.005, 10000)) record(`R never racked to the foreground: ${(await st()).focus}`);
    s = await st();
    if (s.mode !== 'foreground' || !(s.bulbR > 15) || s.radii.fore > 0.5) record(`the foreground: ${JSON.stringify({ mode: s.mode, bulbR: s.bulbR, radii: s.radii })}`);
    if ((await evaluate("JSON.parse(localStorage.getItem('wp:lone-tree') || '{}')")).focus !== 'foreground') record('R wasn\'t saved');
    await shoot('lone-tree-foreground');
    // Aperture 0: everything sharp.
    await evaluate('(m => m.applySettings({ ...m.config, aperture: 0 }))(WP.stage.manager)');
    await sleep(300);
    s = await st();
    if (Object.values(s.radii).some(r => r > 0.01)) record(`aperture 0 left blur: ${JSON.stringify(s.radii)}`);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    return true;
}], ['the lights come on at dusk, bulb by bulb, the first time it is seen that day; Christmas Eve', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    if (!await stageWith('lone-tree', { configVersion: 1, animals: 'off' }, '&seed=7&date=2026-12-10T16:20')) return record('no boot');
    let s = await st();
    if (s.look !== 'dusk' || !s.lightUp || s.lit > 0.05) record(`at dusk, first seen: ${JSON.stringify({ look: s.look, lightUp: s.lightUp, lit: s.lit })}`);
    await sleep(9000);
    const mid = await st();
    if (!(mid.lit > 0.1 && mid.lit < 0.9)) record(`9 s in: ${JSON.stringify({ lit: mid.lit, level: mid.level })}`);
    await shoot('lone-tree-light-up');
    await sleep(2000);
    if (!((await st()).lit > mid.lit)) record('the lights stopped coming on');
    if (await evaluate("localStorage.getItem('wp:lone-tree:lit')") !== '"2026-12-10"') record(`not remembered: ${await evaluate("localStorage.getItem('wp:lone-tree:lit')")}`);
    // Seen once today: the next look at dusk finds them on.
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=lone-tree&seed=7&date=2026-12-10T16:40` });
    await waitFor(() => evaluate('WP.stage?.ready'));
    s = await st();
    if (s.lightUp || s.lit < 1) record(`seen already today, but: ${JSON.stringify({ lightUp: s.lightUp, lit: s.lit })}`);
    // Christmas Eve: the star burns brighter, a sleigh's tracks.
    if (!await stageWith('lone-tree', { configVersion: 1, sky: 'night', animals: 'off' }, '&seed=7&date=2026-12-24T21:00')) return record('no boot');
    s = await st();
    if (s.festive !== 'eve') record(`Christmas Eve: ${s.festive}`);
    if (!await stageWith('lone-tree', { configVersion: 1, sky: 'night', animals: 'off', festive: false }, '&seed=7&date=2026-12-24T21:00')) return record('no boot');
    if ((await st()).festive) record('Christmas Eve with it switched off');
    return true;
}], ['a deer, a fox and a bear come in at an edge, never popping in, leave prints, and go out the far side; the bear stands', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    // Saved before animals was a choice: off stays off, and is saved as such.
    if (!await stageWith('lone-tree', { configVersion: 1, sky: 'night', snow: 0, animals: false }, '&seed=7&date=2026-12-10T21:00')) return record('no boot');
    const old = await evaluate("[WP.stage.manager.config.animals, JSON.parse(localStorage.getItem('wp:lone-tree') || '{}').animals]");
    if (old.join() !== 'off,off') record(`a saved animals: false came through as ${JSON.stringify(old)}`);
    if (!await stageWith('lone-tree', { configVersion: 1, sky: 'night', snow: 0 }, '&seed=7&tier=high&date=2026-12-10T21:00')) return record('no boot');
    const own = kind => evaluate(`WP.stage.manager.prints.filter(p => p.kind === '${kind}').length`);
    for (const kind of ['deer', 'fox', 'bear']) {
        // Called, then put just out of sight beyond its edge, walking in.
        const a = await evaluate(`(m => { m.nextAnimalAt = 1e9; const a = m.callAnimal('${kind}'), K = LoneAnimals.KINDS['${kind}'];
                const out = a.dir > 0 ? a.x < a.x0 - K.length * 0.5 : a.x > a.x1 + K.length * 0.5;
                a.x = a.dir > 0 ? a.x0 - K.length * 0.5 - 0.6 : a.x1 + K.length * 0.5 + 0.6;
                a.willRear = false;
                return { out, dir: a.dir, spawn: a.spawnX, x0: a.x0, x1: a.x1 }; })(WP.stage.manager)`);
        if (!a.out) record(`${kind} was made in view: ${JSON.stringify(a)}`);
        if (!await waitFor(async () => (await st()).animals[0]?.seen, 8000)) { record(`${kind} never came into view`); continue; }
        const seen = (await st()).animals[0].seen;
        if (!(seen.x0 < 0 || seen.x1 > seen.W)) record(`${kind} popped in at ${seen.x0.toFixed(0)}–${seen.x1.toFixed(0)} of ${seen.W}`);
        await sleep(1500);
        if (!(await own(kind) > 2)) record(`${kind}: no prints`);
        await shoot(`lone-tree-${kind}`);
        if (kind === 'bear') {
            // Brought to the tree with a stand in it: up on its hind legs, then down and on.
            await evaluate(`(m => { const a = m.animals[0]; a.x = a.treeX - a.dir * 1.1; a.state = 'walk'; a.t = 0; a.stops = 0; a.willRear = true; a.reared = false; })(WP.stage.manager)`);
            if (!await waitFor(async () => (await st()).animals[0]?.rear > 0.9, 6000)) record(`the bear never stood: ${JSON.stringify((await st()).animals[0])}`);
            else await shoot('lone-tree-bear-standing');
            if (!await waitFor(async () => (await st()).animals[0]?.reared, 9000)) record('the bear never came down');
        }
        // Sent on its way out the far side: gone only once out of view.
        await evaluate(`(m => { const a = m.animals[0]; a.stops = a.maxStops; a.state = 'walk'; a.x = a.dir > 0 ? a.x1 - 0.5 : a.x0 + 0.5; })(WP.stage.manager)`);
        if (!await waitFor(async () => !(await st()).animals.length, 15000)) { record(`${kind} never left`); continue; }
        if (!await own(kind)) record(`${kind}'s prints went with it`);
    }
    // With animals off, nobody comes.
    await evaluate(`(m => { m.applySettings({ ...m.config, animals: 'off' }); m.nextAnimalAt = 0; })(WP.stage.manager)`);
    await sleep(600);
    if ((await st()).animals.length) record('a visitor with animals off');
    return true;
}], ['density thins the snow gradually; still and steady sends no frames', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    if (!await stageWith('lone-tree', { configVersion: 1, sky: 'night', animals: 'off', snow: 1 }, '&seed=7&tier=high&date=2026-12-10T21:00')) return record('no boot');
    const full = (await st()).flakes;
    await evaluate('WP.stage.manager.onQuality({ ...WP.host.quality, density: 0.35 })');
    await sleep(200);
    const soon = (await st()).flakes;
    if (soon < full * 0.85) record(`density dropped the snow at once: ${full} → ${soon}`);
    if (!await waitFor(async () => (await st()).flakes < full * 0.5, 15000)) record(`density 0.35 left ${(await st()).flakes} of ${full}`);
    if (!await stageWith('lone-tree', { configVersion: 1, sky: 'night', animals: 'off', snow: 0, pattern: 'steady' }, '&seed=7&tier=low&date=2026-12-10T21:00')) return record('no boot');
    if (!await waitFor(async () => (await st()).done, 30000)) record('the brushwork never finished');
    await sleep(1500);
    const still = await framesIn(2000);
    if (still > 3) record(`${still} frames in 2 s, still and steady`);
    await evaluate('(m => m.applySettings({ ...m.config, pattern: "twinkle" }))(WP.stage.manager)');
    await sleep(300);
    if (await framesIn(2000) < 15) record('twinkling, but few frames');
    return true;
}]];
