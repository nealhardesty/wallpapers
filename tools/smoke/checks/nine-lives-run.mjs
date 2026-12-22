// Nine Lives Run (SPEC §10.50): alive on frame one; the autoplay strolls
// on and keeps going over chunks every hero can cross; biomes change
// through a transition; a key takes over and the stroll resumes after ten
// quiet seconds; the touch controller comes with its setting and a press
// moves the hero, the ground kept clear of it; a stretch ends in a nap and
// its tally; December's lights, October's pumpkins, the night sky by the
// hour; friends rare and capped; Game Boy greens.
import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, AVERAGE, stageWith, press, shoot } from '../harness.mjs';

export default [
    ['alive on frame one; the autoplay strolls on and keeps going; every chunk built is passable by every hero', async () => {
        if (!await stageWith('nine-lives-run', { configVersion: 1 }, '&seed=7&date=2026-06-20T11:00')) return record('not ready');
        const first = await evaluate(`(m => ({ frames: WP.host.frames.count, phase: m.game.phase, x: m.game.hero.x, startX: m.game.world.chunks[1].x0 * 8 + 28, s: m.s, chunks: m.game.world.chunks.length }))(WP.stage.manager)`);
        if (first.frames > 12 || first.phase !== 'play' || first.x <= first.startX || first.chunks < 2) record(`not alive on frame one: ${JSON.stringify(first)}`);
        await shoot('nine-lives-run-stroll');
        const run = await evaluate(`(m => { const g = m.game, x0 = g.hero.x, naps = g.stats.naps, biomes = new Set(); let stuck = 0, lastX = g.hero.x, where = [];
                for (let i = 0; i < 60 * 150; i++) { g.step(); biomes.add(g.biome); if (i % 600 === 0) { if (Math.abs(g.hero.x - lastX) < 8 && g.phase === 'play') { stuck++; where.push({ t: i / 60, hero: g.heroKey, x: Math.round(g.hero.x), y: Math.round(g.hero.y) }); } lastX = g.hero.x; } }
                const failed = [];
                for (const ch of g.world.chunks) if (ch.raw) for (const [k, h] of Object.entries(QuestArt.HEROES)) if (!NineLogic.passable(ch.raw, NineLogic.moves(k, h.speed))) failed.push(ch.biome + ':' + k);
                return { moved: Math.round(g.hero.x - x0), naps: g.stats.naps - naps, stuck, where: where.slice(0, 3), biomes: biomes.size, phase: g.phase, failed, chunks: g.stats.chunks.length, proofs: g.stats.proofs, acts: Object.keys(g.stats.acts).length };
            })(WP.stage.manager)`);
        if (run.moved < 2000 || run.naps < 1 || run.stuck > 1) record(`the stroll didn't keep going: ${JSON.stringify(run)}`);
        if (run.failed.length) record(`chunks someone can't cross: ${run.failed.slice(0, 6).join(', ')}`);
        console.log(`    nine-lives-run: strolled ${run.moved} px in 150 s through ${run.biomes} biomes, ${run.naps} naps, ${run.chunks} chunks proved (${run.proofs} proofs)`);
        return true;
    }],
    ['left of zero still draws: a hero walking there and a butterfly fluttering there pick real frames', async () => {
        if (!await stageWith('nine-lives-run', { configVersion: 1 }, '&seed=7&date=2026-06-20T11:00')) return record('not ready');
        const r = await evaluate(`(m => { const g = m.game, h = g.hero, keep = { x: h.x, vx: h.vx, ground: h.ground, act: h.act, invuln: h.invuln, flash: h.flash, warp: h.warp }, n = m.critters.length, bad = [];
                for (const x of [-3, -7, -12, -18]) {
                    Object.assign(h, { x, vx: 40, ground: true, act: null, invuln: 0, flash: 0, warp: null });
                    m.critters.push({ k: 'butterfly', x, y: 60, t: 0, blue: false, home: x - 1000.5 - m.time * 8 });
                    try { m.draw(0); } catch (e) { bad.push(x + ': ' + e.message); }
                    m.critters.length = n;
                }
                Object.assign(h, keep);
                return bad;
            })(WP.stage.manager)`);
        if (r.length) record(`a frame left of zero: ${r[0]}`);
        return true;
    }],
    ['biomes change through a transition; a key takes over and the stroll resumes after ten quiet seconds', async () => {
        if (!await stageWith('nine-lives-run', { configVersion: 1 }, '&seed=7&date=2026-06-20T11:00')) return record('not ready');
        const was = await evaluate('WP.stage.manager.game.biome');
        await press('b');
        const blend = await evaluate(`(m => { const g = m.game, was = g.biome; let mid = null;
                for (let i = 0; i < 60 * 90 && g.biome === was; i++) { g.step(); const b = m.blend(); if (b.a !== b.b && b.k > 0.3 && b.k < 0.7 && !mid) mid = { a: b.a, b: b.b, k: b.k, x: g.hero.x }; }
                return { now: g.biome, mid, from: g.world.chunks.some(c => c.from === was) };
            })(WP.stage.manager)`);
        if (blend.now === was || !blend.mid || !blend.from) record(`no transition from ${was}: ${JSON.stringify(blend)}`);
        else {
            await evaluate(`(m => { m.game.goTo(${blend.mid.x}); m.game.banner = null; })(WP.stage.manager)`);
            await sleep(300);
            await shoot('nine-lives-run-transition');
        }
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        await sleep(300);
        const held = await evaluate(`(g => ({ manual: g.manual.active, dir: g.manual.dir }))(WP.stage.manager.game)`);
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        if (!held.manual || held.dir !== 1) record(`an arrow didn't take over: ${JSON.stringify(held)}`);
        const back = await evaluate(`(g => { for (let i = 0; i < 60 * 9; i++) g.step(); const nine = g.manual.active; for (let i = 0; i < 60 * 2; i++) g.step(); return { nine, eleven: g.manual.active }; })(WP.stage.manager.game)`);
        if (!back.nine || back.eleven) record(`the stroll's return: ${JSON.stringify(back)}`);
        if (await evaluate(`localStorage.getItem('wp:nine-lives-run')`) !== '{"configVersion":1}') record('a key changed the settings');
        return true;
    }],
    ['the touch controller comes with its setting and a press moves the hero; the ground stays clear of it on a phone', async () => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
        try {
            if (!await stageWith('nine-lives-run', { configVersion: 1 }, '&seed=7&date=2026-06-20T11:00&host=android')) return record('not ready');
            if (await evaluate(`!!document.getElementById('nine-touch')`)) record('the controller is on without being asked for');
            if (!await stageWith('nine-lives-run', { configVersion: 1, touchControls: true }, '&seed=7&date=2026-06-20T11:00&host=android')) return record('not ready with the controller');
            const pad = await evaluate(`(() => { const r = document.querySelector('#nine-touch .qt-right').getBoundingClientRect(), p = document.querySelector('#nine-touch .qt-pad').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: p.top }; })()`);
            const geo = await evaluate(`(m => ({ ground: (m.playH) * m.s / devicePixelRatio, W: m.W, lowH: m.lowH, portrait: m.lowH > m.W }))(WP.stage.manager)`);
            if (!(geo.ground <= pad.top + 1) || !geo.portrait) record(`the ground under the controller, or not a tall view: ${JSON.stringify({ ...geo, padTop: pad.top })}`);
            await evaluate('(g => { g.phase = "play"; g.hero.act = null; })(WP.stage.manager.game)');
            const x0 = await evaluate('WP.stage.manager.game.hero.x');
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x, y: pad.y }] });
            await sleep(600);
            const pressed = await evaluate('(g => ({ manual: g.manual.active, dir: g.manual.dir, x: g.hero.x }))(WP.stage.manager.game)');
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            if (!pressed.manual || pressed.dir !== 1 || !(pressed.x > x0)) record(`a press on the pad didn't move the hero: ${JSON.stringify({ x0, ...pressed })}`);
            await shoot('nine-lives-run-phone-touch');
        } finally { await cdp.send('Emulation.clearDeviceMetricsOverride'); }
        return true;
    }],
    ['the classic feel: a jump key held, then let go; every newer critter drawn (pots, shells, a thread, thrown things); chunky pixels on a desktop and a phone', async () => {
        if (!await stageWith('nine-lives-run', { configVersion: 1 }, '&seed=7&date=2026-06-20T11:00')) return record('not ready');
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
        await sleep(120);
        const down = await evaluate('(g => ({ manual: g.manual.active, hold: g.manual.hold }))(WP.stage.manager.game)');
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
        await sleep(60);
        const up = await evaluate('WP.stage.manager.game.manual.hold');
        if (!down.manual || down.hold !== true || up !== false) record(`a held jump key isn't held, or letting go isn't: ${JSON.stringify({ down, up })}`);
        // Every newer critter in a row on flat ground, in its telling pose
        const drawn = await evaluate(`(m => { const g = m.game, N = NineLogic, T = N.TILE;
                g.world = new N.World(); g.world.add(N.flatChunk(120, 4, 'garden')); g.pending = null; m.chunkArt.clear();
                const y = (N.ROWS - 4) * T; Object.assign(g.hero, { x: 40, y, vx: 0, vy: 0, ground: true }); g.safe = { x: 40, y }; g.camX = 0; g.camV = 0;
                g.manual.active = true; g.manual.dir = 0; g.manual.idle = -9999;
                const kinds = Object.keys(N.FOES).filter(k => N.FOES[k].intro || N.FOES[k].m === 'shell');
                g.foes = kinds.map((k, i) => { const d = N.FOES[k], f = N.newFoe(k, 60 + i * 15, d.m === 'wave' ? y - 24 : y, i + 1, -1); f.ground = d.m !== 'wave' && d.m !== 'dangle'; return f; });
                for (const f of g.foes) { if (f.m === 'peek') Object.assign(f, { st: 'up', hop: 99, pop: 1, out: true, h: N.FOES[f.k].h }); if (f.k === 'snail') N.pounced(f); if (f.m === 'dangle') { f.top = y - 30; f.y = y - 14; f.st = 'wait'; f.stT = 99; } }
                g.shots = [{ k: 'acorn', x: 120, y: y - 30, vx: 0, vy: -999, t: 0 }, { k: 'snowball', x: 140, y: y - 30, vx: 0, vy: -999, t: 0 }];
                const art = kinds.every(k => m.bank.foe(k).left.every(c => c.width > 0)) && ['burrow', 'flowerpot', 'icehole', 'giftbox', 'snail_shell', 'hermit_shell', 'pillbug_shell', 'acorn', 'snowball'].every(s => m.bank.spr(s).width > 0);
                return { art, kinds: kinds.length };
            })(WP.stage.manager)`);
        if (!drawn.art || drawn.kinds < 14) record(`newer critters without art: ${JSON.stringify(drawn)}`);
        await sleep(150);
        await shoot('nine-lives-run-critters');
        // Chunky: bigger pixels than cozy, the ground still above the bottom
        const cozy = await evaluate('WP.stage.manager.s');
        if (!await stageWith('nine-lives-run', { configVersion: 1, zoom: 'chunky' }, '&seed=7&date=2026-06-20T11:00')) return record('not ready chunky');
        const desk = await evaluate('(m => ({ s: m.s, lowH: m.lowH, playH: m.playH }))(WP.stage.manager)');
        if (!(desk.s > cozy) || desk.lowH > 150) record(`chunky isn't bigger than cozy on a desktop: ${JSON.stringify({ cozy, ...desk })}`);
        await shoot('nine-lives-run-chunky');
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
        try {
            if (!await stageWith('nine-lives-run', { configVersion: 1, zoom: 'chunky', touchControls: true }, '&seed=7&date=2026-06-20T11:00&host=android')) return record('not ready chunky on a phone');
            const pad = await evaluate(`document.querySelector('#nine-touch .qt-pad').getBoundingClientRect().top`);
            const phone = await evaluate(`(m => ({ W: m.W, s: m.s, ground: m.playH * m.s / devicePixelRatio, hud: m.W >= 100 }))(WP.stage.manager)`);
            if (phone.W > 130 || !(phone.ground <= pad + 1) || !phone.hud) record(`chunky on a phone: ${JSON.stringify({ ...phone, pad })}`);
            await shoot('nine-lives-run-chunky-phone');
        } finally { await cdp.send('Emulation.clearDeviceMetricsOverride'); }
        return true;
    }],
    ['a stretch ends in a nap and its tally; friends are rare and capped', async () => {
        if (!await stageWith('nine-lives-run', { configVersion: 1, route: 'park' }, '&seed=7&date=2026-06-20T11:00')) return record('not ready');
        const nap = await evaluate(`(m => { const g = m.game; let ch = g.world.chunks.find(c => c.nap && !c.nap.done); for (let i = 0; i < 8 && !ch; i++) { g.buildNow(); ch = g.world.chunks.find(c => c.nap && !c.nap.done); }
                g.goTo(ch.nap.x - 40); for (let i = 0; i < 60 * 30 && g.phase !== 'nap'; i++) g.step(); for (let i = 0; i < 150; i++) g.step();
                return { phase: g.phase, tally: !!g.napTally, act: g.hero.act, naps: g.stats.naps };
            })(WP.stage.manager)`);
        if (nap.phase !== 'nap' || !nap.tally || nap.act !== 'curl') record(`no nap at the end of the stretch: ${JSON.stringify(nap)}`);
        await sleep(200);
        await shoot('nine-lives-run-nap');
        const friends = await evaluate(`(m => { const g = m.game; g.config = { ...g.config, difficulty: 'peaceful' }; const at = [];
                for (let i = 0; i < 60 * 60 * 2; i++) g.step();
                const two = g.friends.length;
                for (let i = 0; i < 60 * 60 * 18; i++) { const n = g.friends.length; g.step(); if (g.friends.length > n) at.push(g.time); }
                for (let i = 0; i < 9; i++) g.addFriend('kittenOrange');
                return { two, twenty: g.friends.length, gaps: at.slice(1).map((t, i) => Math.round(t - at[i])) };
            })(WP.stage.manager)`);
        if (friends.two > 1 || friends.twenty !== 5 || friends.gaps.some(gap => gap < 140)) record(`friends: ${JSON.stringify(friends)}`);
        return true;
    }],
    ['December lights on the houses; October pumpkins; the night sky by the hour; Game Boy greens', async () => {
        if (!await stageWith('nine-lives-run', { configVersion: 1, route: 'garden' }, '&seed=7&date=2026-12-20T17:40')) return record('not ready in December');
        const dec = await evaluate(`(m => { const L = m.layersFor('garden'); return { season: m.season(), bulbs: L.lights.bulbs.length, weather: m.game.world.chunks.filter(c => c.weather === 'snow').length }; })(WP.stage.manager)`);
        if (dec.season !== 'christmas' || dec.bulbs < 40) record(`December: ${JSON.stringify(dec)}`);
        await shoot('nine-lives-run-december');
        if (!await stageWith('nine-lives-run', { configVersion: 1, route: 'garden' }, '&seed=7&date=2026-10-20T16:00')) return record('not ready in October');
        const oct = await evaluate(`(m => { const L = m.layersFor('garden'); return { season: m.season(), pumpkins: L.lights.pumpkins || 0, bulbs: L.lights.bulbs.length }; })(WP.stage.manager)`);
        if (oct.season !== 'halloween' || oct.pumpkins < 3 || oct.bulbs) record(`October: ${JSON.stringify(oct)}`);
        await shoot('nine-lives-run-october');
        const sky = {};
        for (const [hour, at] of [['noon', '12:00'], ['dusk', '19:00'], ['night', '23:30']]) {
            if (!await stageWith('nine-lives-run', { configVersion: 1, route: 'garden' }, `&seed=7&date=2026-06-20T${at}`)) return record(`not ready at ${at}`);
            await sleep(200);
            sky[hour] = await evaluate(`(m => { const L = m.layersFor('garden'); return { dark: +m.game.dark.toFixed(2), lit: L.lights.windows.filter(w => m.game.dark >= w.on).length, mean: 0 }; })(WP.stage.manager)`);
            sky[hour].mean = (await evaluate(AVERAGE)).reduce((a, b) => a + b, 0);
            if (hour === 'night') await shoot('nine-lives-run-night');
        }
        if (!(sky.noon.dark === 0 && sky.dusk.dark > 0.2 && sky.dusk.dark < 1 && sky.night.dark === 1 && sky.night.lit > sky.dusk.lit && sky.dusk.lit >= sky.noon.lit && sky.night.mean < sky.noon.mean * 0.6)) record(`the sky by the hour: ${JSON.stringify(sky)}`);
        if (!await stageWith('nine-lives-run', { configVersion: 1, palette: 'gameboy' }, '&seed=7&date=2026-06-20T11:00')) return record('not ready in Game Boy');
        await sleep(300);
        const [r, g, b] = await evaluate(AVERAGE);
        if (!(g > r && g > b)) record(`Game Boy isn't green: ${r}, ${g}, ${b}`);
        await shoot('nine-lives-run-gameboy');
        return true;
    }],
];
