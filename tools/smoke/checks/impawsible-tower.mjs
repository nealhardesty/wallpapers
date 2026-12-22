// Im-paw-sible Tower (SPEC §10.49): alive on frame one, the autoplay
// climbs and clears a stage with a friend for every treat, a key takes
// over and the autoplay comes back, the villains take turns, the
// December tree, October's pumpkins, a phone held upright, Game Boy.
import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, AVERAGE, mouse, stageWith, press, shoot } from '../harness.mjs';

export default [
    ['alive on frame one; the autoplay climbs, collects treats, earns a friend now and then, and clears the stage; the level is finishable by every hero', async () => {
        if (!await stageWith('impawsible-tower', { configVersion: 1 }, '&seed=7&date=2026-06-20')) return record('not ready');
        const first = await evaluate(`(m => ({ frames: WP.host.frames.count, phase: m.game.phase, hazards: m.game.hazards.length, x: m.game.hero.x, startX: m.game.level.start.x, s: m.s, W: m.W, towers: m.game.level.towers.length }))(WP.stage.manager)`);
        if (first.frames > 12 || first.phase !== 'play' || first.hazards < 1 || first.x === first.startX) record(`not alive on frame one: ${JSON.stringify(first)}`);
        if (first.towers < 2 || first.s < 2) record(`a desktop stage: ${JSON.stringify(first)}`);
        await shoot('impawsible-tower-play');
        const run = await evaluate(`(m => { const g = m.game, start = g.stats.clears, f0 = g.friends.length, seen = { floors: new Set() };
                for (let i = 0; i < 60 * 240 && g.stats.clears === start; i++) { g.step(); if (g.hero.state === 'ground') seen.floors.add(g.floorOf(g.hero.y)); }
                return { clears: g.stats.clears - start, treats: g.collected, friends: g.friends.length, gained: g.friends.length - f0, floors: seen.floors.size, F: g.level.F };
            })(WP.stage.manager)`);
        if (run.clears < 1 || run.floors < run.F) record(`the autoplay didn't climb and clear the stage: ${JSON.stringify(run)}`);
        if (run.treats < 1 || run.gained > 2 || run.friends >= run.treats) record(`friends come now and then, not for every treat: ${JSON.stringify(run)}`);
        const ok = await evaluate(`(m => Object.keys(QuestArt.HEROES).filter(k => !TowerLogic.finishable(m.game.level, TowerLogic.moves(k, QuestArt.HEROES[k].speed))))(WP.stage.manager)`);
        if (ok.length) record(`can't finish this level: ${ok.join(', ')}`);
        await sleep(400);
        await shoot('impawsible-tower-clear');
        console.log(`    impawsible-tower: cleared a ${run.F}-floor stage with ${run.treats} treats and ${run.friends} friends`);
        // A long autoplay: about one friend a room, never more than two in one, the trail never past its cap
        const long = await evaluate(`(m => { const g = m.game, cap = TowerGame.CAP; let rooms = 0, made = 0, most = 0, longest = 0, over = 0, clears = g.stats.clears, before = g.friends.length, games = g.gameNo, full = before >= cap;
                for (let i = 0; i < 60 * 900; i++) { g.step(); longest = Math.max(longest, g.friends.length); if (g.friends.length > cap) over++;
                    if (g.gameNo !== games) { games = g.gameNo; before = 0; full = false; }
                    if (g.stats.clears !== clears) { clears = g.stats.clears; const n = g.friends.length - before; most = Math.max(most, n); if (!full) { rooms++; made += n; } before = g.friends.length; full = before >= cap; } }
                return { rooms, perRoom: +(made / Math.max(1, rooms)).toFixed(2), most, longest, over, cap };
            })(WP.stage.manager)`);
        if (long.rooms < 6 || !(long.perRoom >= 0.6 && long.perRoom <= 1.6) || long.most > 2 || long.over || long.longest > long.cap) record(`friends over a long autoplay: ${JSON.stringify(long)}`);
        await shoot('impawsible-tower-trail');
        // With friends often, the trail fills to its cap and stays there
        const cap = await evaluate(`(m => { m.applySettings({ ...m.config, friends: 'often', difficulty: 'peaceful' }); const g = m.game; let most = 0;
                for (let i = 0; i < 60 * 1200 && !(g.friends.length === TowerGame.CAP && g.phase === 'play' && g.hero.y < g.level.H * 0.5); i++) { g.step(); most = Math.max(most, g.friends.length); }
                return { friends: g.friends.length, most, cap: TowerGame.CAP, phase: g.phase }; })(WP.stage.manager)`);
        if (cap.friends !== cap.cap || cap.most > cap.cap) record(`the trail at its cap: ${JSON.stringify(cap)}`);
        await sleep(200);
        await shoot('impawsible-tower-trail-cap');
        console.log(`    impawsible-tower: ${long.rooms} rooms, ${long.perRoom} friends a room (at most ${long.most}), the trail at most ${long.longest} of ${long.cap}`);
        return true;
    }],
    ['the on-screen controller: on and off live, the pad takes over and walks, the jump button jumps, pause pauses, the autoplay comes back; a phone keeps the ground clear of it', async () => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
        try {
            if (!await stageWith('impawsible-tower', { configVersion: 1 }, '&seed=7&date=2026-06-20&host=android')) return record('not ready on a phone');
            if (await evaluate(`!!document.getElementById('tower-touch')`)) record('a controller with touchControls off');
            const H0 = await evaluate('WP.stage.manager.playH');
            await evaluate(`(m => m.applySettings({ ...m.config, touchControls: true }))(WP.stage.manager)`);
            const lay = await evaluate(`(m => { const r = e => e.getBoundingClientRect(), pad = r(m.touch.pad), acts = r(m.touch.acts), L = m.game.level, dpr = devicePixelRatio;
                    return { on: !!document.getElementById('tower-touch'), H: m.playH, ground: L.yG * m.s / dpr, top: Math.min(pad.top, acts.top), padBottom: pad.bottom, inset: WP.host.insets.bottom, vh: innerHeight }; })(WP.stage.manager)`);
            if (!lay.on) return record('touchControls on brought no controller');
            if (!(lay.H < H0) || lay.ground > lay.top || lay.padBottom > lay.vh - lay.inset) record(`the ground and the gesture bar clear of the controller: ${JSON.stringify({ H0, ...lay })}`);
            await sleep(300);
            await shoot('impawsible-tower-touch');
            // The pad: hold right. It takes over and walks, and is never also a tap or a drag
            await evaluate(`(g => { g.phase = 'play'; g.banner = null; g.release(); window.__jumps = 0; const input = g.input.bind(g); g.input = c => { if (c.jump) window.__jumps++; return input(c); }; })(WP.stage.manager.game)`);
            const cell = await evaluate(`(e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })(document.querySelector('#tower-touch .qt-right'))`);
            const x0 = await evaluate('WP.stage.manager.game.hero.x');
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(cell.x), y: Math.round(cell.y) }] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(cell.x) + 20, y: Math.round(cell.y) + 3 }] });
            await sleep(500);
            const held = await evaluate(`(g => ({ manual: g.manual.active, dir: g.manual.dir, x: g.hero.x, lit: document.querySelector('#tower-touch .qt-right').classList.contains('on') }))(WP.stage.manager.game)`);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await sleep(150);
            if (!held.manual || held.dir !== 1 || !held.lit || held.x === x0) record(`the pad didn't take over and walk: ${JSON.stringify({ x0, ...held })}`);
            if (await evaluate('WP.stage.manager.game.manual.dir') !== 0) record('lifting the thumb kept walking');
            if (await evaluate('window.__jumps')) record('a thumb on the pad counted as a tap too');
            // The jump button
            const tapEl = async sel => {
                const p = await evaluate(`(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })(document.querySelector('${sel}'))`);
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            };
            await waitFor(() => evaluate(`WP.stage.manager.game.hero.state === 'ground'`), 3000);
            await evaluate(`window.__air = false; (function watch() { const h = WP.stage.manager.game.hero; if (h.state === 'air' && h.vy < 0) window.__air = true; else requestAnimationFrame(watch); })()`);
            await tapEl('#tower-touch .qt-jump');
            if (!await waitFor(() => evaluate('window.__air'), 1500)) record('the jump button did not jump');
            if (await evaluate('window.__jumps') !== 1) record(`one press, ${await evaluate('window.__jumps')} jumps`);
            // Pause, and play again
            await tapEl('#tower-touch [aria-label="Pause"]');
            await sleep(100);
            const p0 = await evaluate(`(m => ({ paused: m.paused, t: m.game.phaseT, label: m.touch.buttons.pause.getAttribute('aria-label') }))(WP.stage.manager)`);
            await sleep(600);
            const p1 = await evaluate(`WP.stage.manager.game.phaseT`);
            if (!p0.paused || p0.label !== 'Resume' || p1 !== p0.t) record(`pause: ${JSON.stringify({ ...p0, later: p1 })}`);
            await shoot('impawsible-tower-paused');
            await tapEl('#tower-touch [aria-label="Resume"]');
            await sleep(400);
            const p2 = await evaluate(`(m => ({ paused: m.paused, t: m.game.phaseT }))(WP.stage.manager)`);
            if (p2.paused || !(p2.t > p0.t)) record(`play again: ${JSON.stringify(p2)}`);
            // The autoplay comes back after the usual quiet
            const back = await evaluate(`(g => { g.input({ dir: 0 }); for (let i = 0; i < 60 * 9; i++) g.step(); const nine = g.manual.active; for (let i = 0; i < 60 * 2; i++) g.step(); return { nine, eleven: g.manual.active }; })(WP.stage.manager.game)`);
            if (!back.nine || back.eleven) record(`the autoplay's return after the controller: ${JSON.stringify(back)}`);
            // Swapped sides
            await evaluate(`(m => m.applySettings({ ...m.config, touchControls: true, touchSwap: true }))(WP.stage.manager)`);
            const swap = await evaluate(`(m => m.touch.pad.getBoundingClientRect().left > innerWidth / 2)(WP.stage.manager)`);
            if (!swap) record('touchSwap left the pad on the left');
            await sleep(300);
            await shoot('impawsible-tower-touch-swap');
            // Off again: gone, and the play area back
            await evaluate(`(m => m.applySettings({ ...m.config, touchControls: false }))(WP.stage.manager)`);
            const off = await evaluate(`({ gone: !document.getElementById('tower-touch'), H: WP.stage.manager.playH })`);
            if (!off.gone || off.H !== H0) record(`touchControls off: ${JSON.stringify({ H0, ...off })}`);
            if (await evaluate(`localStorage.getItem('wp:impawsible-tower')`) !== '{"configVersion":1}') record('the controller saved something');
        } finally { await cdp.send('Emulation.clearDeviceMetricsOverride'); }
        // A desktop, the controller at the middle sides: the play area keeps its height
        if (!await stageWith('impawsible-tower', { configVersion: 1, touchControls: true, touchPosition: 'middle' }, '&seed=7&date=2026-06-20')) return record('not ready on a desktop');
        const mid = await evaluate(`(m => { const r = m.touch.pad.getBoundingClientRect(); return { mid: Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) < 30, reserve: m.touchReserve() }; })(WP.stage.manager)`);
        if (!mid.mid || mid.reserve) record(`the middle sides: ${JSON.stringify(mid)}`);
        await sleep(300);
        await shoot('impawsible-tower-touch-desktop');
        return true;
    }],
    ['a key takes over at once and the autoplay comes back after ten quiet seconds; a tap jumps; N brings the next villain', async () => {
        if (!await stageWith('impawsible-tower', { configVersion: 1 }, '&seed=7&date=2026-06-20')) return record('not ready');
        await evaluate(`(g => { g.phase = 'play'; })(WP.stage.manager.game)`);
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        await sleep(300);
        const held = await evaluate(`(g => ({ manual: g.manual.active, dir: g.manual.dir }))(WP.stage.manager.game)`);
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
        if (!held.manual || held.dir !== 1) record(`an arrow didn't take over: ${JSON.stringify(held)}`);
        const back = await evaluate(`(g => { for (let i = 0; i < 60 * 9; i++) g.step(); const nine = g.manual.active; for (let i = 0; i < 60 * 2; i++) g.step(); return { nine, eleven: g.manual.active }; })(WP.stage.manager.game)`);
        if (!back.nine || back.eleven) record(`the autoplay's return: ${JSON.stringify(back)}`);
        const W = await evaluate('innerWidth'), H = await evaluate('innerHeight');
        await mouse('mousePressed', W / 2, H / 2); await mouse('mouseReleased', W / 2, H / 2);
        await sleep(200);
        if (!await evaluate('WP.stage.manager.game.manual.active')) record('a tap did not take over');
        const villains = [await evaluate('WP.stage.manager.game.villainKey')];
        for (let i = 0; i < 3; i++) { await press('n'); villains.push(await evaluate('WP.stage.manager.game.villainKey')); }
        if (new Set(villains).size !== villains.length) record(`the villains didn't take turns: ${villains.join(', ')}`);
        if (await evaluate(`localStorage.getItem('wp:impawsible-tower')`) !== '{"configVersion":1}') record('a key or a game changed the settings');
        return true;
    }],
    ['every villain: its card, its own hazards and its exit draw; the seasonal ones come round only in season', async () => {
        if (!await stageWith('impawsible-tower', { configVersion: 1, room: 'kitchen' }, '&seed=7&date=2026-06-20')) return record('not ready');
        const keys = await evaluate('TowerLogic.VILLAIN_ORDER');
        for (const k of keys) {
            await evaluate(`(m => { m.applySettings({ ...m.config, villain: '${k}' }); const g = m.game; g.phase = 'card'; g.phaseT = 0; g.banner = null; })(WP.stage.manager)`);
            await sleep(160);
            await shoot(`impawsible-tower-villain-${k}`);
            const thrown = await evaluate(`(m => { const g = m.game; g.phase = 'play'; g.hazards = []; for (const [kind] of TowerLogic.VILLAINS['${k}'].spawn) g.throwHazard(kind); return [...new Set(g.hazards.map(z => z.k))]; })(WP.stage.manager)`);
            const own = await evaluate(`TowerLogic.VILLAINS['${k}'].spawn.map(([h]) => h)`);
            if (!own.every(h => thrown.includes(h))) record(`${k} threw ${thrown.join(', ')} of ${own.join(', ')}`);
            await sleep(250);
            await evaluate(`(m => { const g = m.game; g.hero.x = g.villain.x - 10; g.reachTop(); })(WP.stage.manager)`);
            await sleep(1300);
            if (keys.indexOf(k) >= 7) await shoot(`impawsible-tower-flee-${k}`);
        }
        const months = await evaluate(`({ june: TowerLogic.villainsFor(5), dec: TowerLogic.villainsFor(11), oct: TowerLogic.villainsFor(9) })`);
        if (months.june.some(k => ['nutcracker', 'slush', 'jester'].includes(k)) || !months.dec.includes('nutcracker') || !months.oct.includes('jester')) record(`in season: ${JSON.stringify(months)}`);
        if (await evaluate(`localStorage.getItem('wp:impawsible-tower')`) !== '{"configVersion":1,"room":"kitchen"}') record('the villain parade saved something');
        console.log(`    impawsible-tower: ${keys.length} villains drawn, each throwing its own`);
        return true;
    }],
    ['between stages: the house at night, its windows lighting one by one as the villain climbs; dressed for June, December and October; a phone', async () => {
        const inter = async (name, date, phone) => {
            if (phone) await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
            try {
                if (!await stageWith('impawsible-tower', { configVersion: 1, villain: 'quackers' }, `&seed=7&date=${date}${phone ? '&host=android' : ''}`)) return record(`not ready: ${name}`);
                await evaluate(`(g => { g.friends = ['kittenOrange', 'chick', 'puppy']; g.stageNo = 1; g.phase = 'intermission'; g.phaseT = 0.2; })(WP.stage.manager.game)`);
                await sleep(120);
                const early = await evaluate('WP.stage.manager.litWindows');
                await evaluate('WP.stage.manager.game.phaseT = 2.0');
                await sleep(120);
                const mid = await evaluate('WP.stage.manager.litWindows');
                await shoot(`impawsible-tower-house-${name}`);
                await evaluate('WP.stage.manager.game.phaseT = 3.7');
                await sleep(120);
                const late = await evaluate('WP.stage.manager.litWindows');
                await shoot(`impawsible-tower-house-${name}-gloat`);
                const house = await evaluate(`(P => ({ lights: P.lights.length, lanterns: P.lanterns.length, bats: P.bats, windows: P.windows.length, top: P.house.top - P.house.roofH, base: P.house.base, H: WP.stage.manager.lowH }))(WP.stage.manager.house)`);
                if (!(early < mid && mid < late)) record(`${name}: windows lit ${early}, ${mid}, ${late}`);
                if (house.windows < 7 || house.top < 16 || house.base > house.H - 10) record(`${name}: the house ${JSON.stringify(house)}`);
                return house;
            } finally { if (phone) await cdp.send('Emulation.clearDeviceMetricsOverride'); }
        };
        const june = await inter('june', '2026-06-20'), dec = await inter('december', '2026-12-20'), oct = await inter('october', '2026-10-20');
        await inter('phone', '2026-06-20', true);
        if (!june || !dec || !oct) return false;
        if (june.lights || june.lanterns || june.bats) record(`June dressed out of season: ${JSON.stringify(june)}`);
        if (dec.lights < 10) record(`December: ${dec.lights} lights on the eaves`);
        if (oct.lanterns < 2 || !oct.bats) record(`October: ${JSON.stringify(oct)}`);
        return true;
    }],
    ['December: the Christmas tree, garland and tinsel, the star and the lights; October: pumpkins and bats', async () => {
        if (!await stageWith('impawsible-tower', { configVersion: 1 }, '&seed=7&date=2026-12-20')) return record('not ready in December');
        const tree = await evaluate(`(m => ({ room: m.game.room, garland: m.game.level.segs.filter(s => s.garland).length, tinsel: m.game.level.climbs.filter(c => c.kind === 'tinsel').length, star: !!m.painted.deco.star, twinkles: m.painted.deco.twinkles.length, lights: m.painted.deco.lights.length, season: m.painted.deco.season }))(WP.stage.manager)`);
        if (tree.room !== 'tree' || tree.garland < 3 || tree.tinsel < 3 || !tree.star || tree.twinkles < 20 || tree.lights < 10 || tree.season !== 'christmas') record(`the tree: ${JSON.stringify(tree)}`);
        await shoot('impawsible-tower-tree');
        if (!await stageWith('impawsible-tower', { configVersion: 1, room: 'library' }, '&seed=7&date=2026-10-20')) return record('not ready in October');
        const oct = await evaluate(`(m => ({ season: m.painted.deco.season, bats: !!m.painted.deco.bats, flying: m.bats.length, windows: m.painted.deco.windows.filter(w => w.bats).length }))(WP.stage.manager)`);
        if (oct.season !== 'halloween' || !oct.bats || oct.flying < 1 || oct.windows < 1) record(`October: ${JSON.stringify(oct)}`);
        await shoot('impawsible-tower-october');
        return true;
    }],
    ['a phone held upright: one tall tower, the ground above the gesture bar; Game Boy greens', async () => {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2.625, mobile: true });
        try {
            if (!await stageWith('impawsible-tower', { configVersion: 1 }, '&seed=7&date=2026-06-20&host=android')) return record('not ready on a phone');
            const phone = await evaluate(`(m => ({ towers: m.game.level.towers.length, floors: m.game.level.F, ground: m.game.level.yG * m.s, limit: (innerHeight - WP.host.insets.bottom) * devicePixelRatio, inset: WP.host.insets.bottom }))(WP.stage.manager)`);
            if (phone.towers !== 1 || phone.floors < 6 || !(phone.inset > 0) || phone.ground > phone.limit) record(`upright: ${JSON.stringify(phone)}`);
            await shoot('impawsible-tower-phone');
        } finally { await cdp.send('Emulation.clearDeviceMetricsOverride'); }
        if (!await stageWith('impawsible-tower', { configVersion: 1, palette: 'gameboy' }, '&seed=7&date=2026-06-20')) return record('not ready in Game Boy');
        await sleep(300);
        const [r, g, b] = await evaluate(AVERAGE);
        if (!(g > r && g > b)) record(`Game Boy isn't green: ${r}, ${g}, ${b}`);
        await shoot('impawsible-tower-gameboy');
        return true;
    }],
];
