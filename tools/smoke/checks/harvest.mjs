// Harvest Valley: alive on the first frame; a tap shakes a tree and
// apples fall; a squirrel carries one to its door; the Great Pumpkin
// rises only at night; and every part can be left out.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, AVERAGE, mouse, stageWith, shoot } from '../harness.mjs';

export default [['lost canvases are baked again; a window with no size yet waits for one', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=7&date=2026-11-24T15:00` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const probe = `(m => { const g = m.land.getContext('2d', { willReadFrequently: true }); return g.getImageData(Math.floor(m.land.width / 2), m.land.height - 1, 1, 1).data[3]; })(WP.stage.manager)`;
    if (await evaluate(probe) === 0) record('the land is transparent at the bottom (the loss probe would never fire)');
    // The drill: wipe every baked layer and sprite, as a lost GPU process does.
    await evaluate(`(m => { for (const c of [m.land, m.starLayer, ...m.sprites.trees, ...m.sprites.apples, ...m.sprites.leaves, m.sprites.mist, m.sprites.smoke]) if (c && c.getContext) c.getContext('2d').clearRect(0, 0, c.width, c.height); m.lastBakeCheck = m.time - 10; })(WP.stage.manager)`);
    if (!await waitFor(() => evaluate('WP.stage.manager.recoveries === 1'), 3000)) return record('blank layers were not noticed');
    if (await evaluate(probe) === 0) record('baked again, but the land is still blank');
    const cast = await evaluate(`(m => [...m.squirrels, ...m.turkeys, ...m.cats].every(o => Number.isFinite(o.x) && Number.isFinite(o.y)))(WP.stage.manager)`);
    if (!cast) record('the cast lost its places in the recovery');
    await shoot('harvest-recovered');
    // A window reporting no size: no layout, no frame, no error; the real size later lays it out and seeds it.
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=blank` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const sizeless0 = `Object.defineProperty(window, 'innerWidth', { value: 0, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 0, configurable: true }); 0`;
    const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: sizeless0 });
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=7&date=2026-11-24T15:00` });
    await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await sleep(1500);
    const sizeless = await evaluate(`(m => m ? { L: !!m.L, seeded: m.seeded, running: m.running } : null)(WP.stage.manager)`);
    if (!sizeless || sizeless.L || sizeless.seeded) record(`laid out a window with no size: ${JSON.stringify(sizeless)}`);
    // (Deleting the stub leaves no getter at all: the real size goes back the same way.)
    await evaluate(`Object.defineProperty(window, 'innerWidth', { value: document.documentElement.clientWidth, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: document.documentElement.clientHeight, configurable: true }); window.dispatchEvent(new Event('resize')); 0`);
    await sleep(800);
    const sized = await evaluate(`(m => ({ L: !!m.L, seeded: m.seeded, finite: [...m.squirrels, ...m.turkeys, ...m.cats, ...m.apples].every(o => Number.isFinite(o.x) && Number.isFinite(o.y)), W: m.W }))(WP.stage.manager)`);
    if (!sized.L || !sized.seeded || !sized.finite || sized.W < 100) record(`the size came and it didn't lay out: ${JSON.stringify(sized)}`);
    // Clean up for the stages after this one.
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=blank` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    return true;
}], ['the cast is there on frame one, and a tap shakes a tree loose', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=7&date=2026-11-24T15:00` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const first = await evaluate(`(m => ({ frames: WP.host.frames.count, leaves: m.leafPool.length, resting: m.apples.filter(a => a.state === 'rest').length,
            flocks: m.flocks.flocks.length, squirrels: m.squirrels.length, turkeys: m.turkeys.length, cats: m.cats.length, trees: m.trees.length, houses: m.L.houses.length }))(WP.stage.manager)`);
    if (first.frames > 10) record(`the first frame came at ${first.frames}`);
    if (first.leaves < 20 || first.resting < 3 || first.flocks < 1) record(`not alive on frame one: ${JSON.stringify(first)}`);
    if (first.squirrels < 1 || first.turkeys < 1 || first.cats !== 2 || first.trees < 6 || first.houses < 3) record(`the cast is missing: ${JSON.stringify(first)}`);
    // The apples already about are marked, so the count is of new ones (others are
    // collected and fade meanwhile), and the tree tapped is one with ripe apples
    // left (the breeze may have taken them all from any given tree).
    const before = await evaluate('(m => { for (const a of m.apples) a.smokeOld = true; return m.apples.length; })(WP.stage.manager)');
    const at = await evaluate(`(m => { const t = [...m.trees].sort((a, b) => b.hang.filter(h => h.ripe >= 0.55).length - a.hang.filter(h => h.ripe >= 0.55).length)[0],
            c = m.sprites.trees[t.variant].canopy; return { x: t.x + c.cx * t.s, y: t.y + c.cy * t.s }; })(WP.stage.manager)`);
    await mouse('mousePressed', at.x, at.y);
    await mouse('mouseReleased', at.x, at.y);
    await sleep(350);
    if (!await evaluate('WP.stage.manager.trees.some(t => t.shake > 0.3)')) record('the tap shook no tree');
    // The drops are timed in the wallpaper's own seconds, which a slow runner's
    // clamped frames stretch: wait for them in real time, up to 5 s.
    const newApples = () => evaluate('WP.stage.manager.apples.filter(a => !a.smokeOld && a.type === "apple").length');
    await waitFor(async () => await newApples() > 0, 5000);
    const after = before + await newApples();
    if (after <= before) record(`no apples fell: ${before} before, none new after 5 s`);
    console.log(`    harvest: ${first.leaves} leaves, ${first.resting} apples down, ${first.flocks} flock, ${first.squirrels} squirrels, ${first.turkeys} turkeys, ${first.cats} cats on frame ${first.frames}; a tap: ${before} → ${after} apples`);
    return true;
}], ['several flocks can cross at once, with a few stragglers behind', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=9&date=2026-11-24T14:00` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const r = await evaluate(`(f => {
            const a = f.spawn(0.3, { n: 24 }), b = f.spawn(0.1, { n: 18 }), tail = f.straggle(a);
            return { flocks: f.flocks.length, cap: f.cap(), n: tail.n, dir: a.dir, behind: a.dir * (a.x - tail.x), sameWay: tail.dir === a.dir, big: a.n, other: b.n };
        })(WP.stage.manager.flocks)`);
    if (r.flocks < 3) record(`only ${r.flocks} flocks at once`);
    if (r.n < 1 || r.n > 3 || !r.sameWay) record(`stragglers: ${JSON.stringify(r)}`);
    if (r.behind <= 0) record(`the stragglers aren't behind their flock (${Math.round(r.behind)} px)`);
    // A minute and a half of flying, many flocks of every size and shape, as
    // wild as they come (gusts, dodges, whiffles): none dips behind the hills.
    const low = await evaluate(`(m => {
            const f = m.flocks, ridge = m.L.hz - m.L.Hu * 0.157;
            m.config.irregularity = 2;
            for (let i = 0; i < 36; i++) f.spawn(Math.random(), { n: [3, 8, 15, 30, 60, 100][i % 6], type: ['v', 'line', 'ragged'][i % 3] });
            let lowest = -1e9, worst = null;
            for (let step = 0; step < 900; step++) {
                if (step % 60 === 0) m.gust = 2;
                for (const fl of f.flocks) if (step % 25 === 0 && fl.n >= 3) f.whiffle(fl, fl.bySlot[fl.n - 1], true);
                f.update(0.1);
                m.gust = Math.max(0, m.gust - 0.035);
                for (const fl of f.flocks) for (const b of fl.birds) {
                    const y = f.pos(fl, b).y + fl.len * 0.5;     // where it's drawn, its lowest wingtip
                    if (y > lowest) { lowest = y; worst = { n: fl.n, type: fl.type }; }
                }
            }
            return { lowest, ridge, worst };
        })(WP.stage.manager)`);
    if (low.lowest > low.ridge) record(`a goose flew down to ${Math.round(low.lowest)}, behind the hills (the ridge is at ${Math.round(low.ridge)}): ${JSON.stringify(low.worst)}`);
    return true;
}], ['geese are each their own bird: wingbeats drift and lock, they dodge and whiffle, and 0 is a drilled V', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=11&date=2026-11-24T14:00` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const r = await evaluate(`(m => {
            const F = m.flocks, wrap = d => d - Math.round(d);
            m.config.irregularity = 1;
            F.flocks = [];
            const f = F.spawn(0.2, { n: 15, type: 'v' });
            f.nextGlide = 1e9;
            // How far each goose is from a beat behind the one ahead: tracked over a minute.
            let maxSlip = 0, sumSlip = 0, samples = 0, maxStray = 0, rolled = 0, flipped = false;
            for (let i = 0; i < 600; i++) {
                if (i === 300) F.whiffle(f, f.bySlot[3], false);
                F.update(0.1);
                for (const b of f.birds) {
                    if (b.roll >= 0) rolled++;
                    if (b.slot === 0 || b.gliding) continue;
                    const a = f.bySlot[f.ahead[b.slot]];
                    if (a.gliding) continue;
                    const slip = Math.abs(wrap(a.phase - (f.ranks[b.slot] - f.ranks[a.slot]) * 0.07 - b.phase));
                    maxSlip = Math.max(maxSlip, slip); sumSlip += slip; samples++;
                    maxStray = Math.max(maxStray, Math.hypot(b.px - b.ox * f.bx, b.py - b.oy * f.by) / f.len);
                }
            }
            const rates = f.birds.map(b => b.dev);
            // A drilled V: no wander, no dodges, every goose on its slot and in step.
            m.config.irregularity = 0;
            F.flocks = [];
            const g = F.spawn(0.2, { n: 15, type: 'v' });
            g.nextGlide = 1e9; g.turn = 1e9;
            let tidyStray = 0, tidySlip = 0;
            for (let i = 0; i < 600; i++) {
                F.update(0.1);
                if (i < 100) continue;
                for (const b of g.birds) {
                    tidyStray = Math.max(tidyStray, Math.hypot(b.px - b.ox, b.py - b.oy) / g.len);
                    if (!b.slot) continue;
                    const a = g.bySlot[g.ahead[b.slot]];
                    tidySlip = Math.max(tidySlip, Math.abs(wrap(a.phase - (g.ranks[b.slot] - g.ranks[a.slot]) * 0.07 - b.phase)));
                }
            }
            m.config.irregularity = 1;
            return { spread: Math.max(...rates) - Math.min(...rates), maxSlip, meanSlip: sumSlip / samples, maxStray, rolled, tidyStray, tidySlip };
        })(WP.stage.manager)`);
    if (r.spread < 0.04) record(`the geese share one wingbeat rate (spread ${r.spread.toFixed(3)})`);
    if (r.maxSlip < 0.15) record(`the wingbeats never drift out of step (max slip ${r.maxSlip.toFixed(3)} of a beat)`);
    if (r.meanSlip > 0.2) record(`the wingbeats never lock back in (mean slip ${r.meanSlip.toFixed(3)} of a beat)`);
    if (r.maxStray < 0.2) record(`the geese sit rigidly in their places (max stray ${r.maxStray.toFixed(2)} body-lengths)`);
    if (r.rolled < 5) record('a goose was told to whiffle and never rolled over');
    if (r.tidyStray > 0.15 || r.tidySlip > 0.02) record(`at irregularity 0 the V isn't drilled: stray ${r.tidyStray.toFixed(2)}, slip ${r.tidySlip.toFixed(3)}`);
    console.log(`    harvest geese: rates spread ${(r.spread * 100).toFixed(1)}%, slip ${r.meanSlip.toFixed(2)} mean / ${r.maxSlip.toFixed(2)} max of a beat, stray up to ${r.maxStray.toFixed(2)} lengths; at 0: ${r.tidyStray.toFixed(3)}, ${r.tidySlip.toFixed(3)}`);
    return true;
}], ['a squirrel carries an apple off the edge of the screen, and never jumps', async () => {
    // No apples or acorns of their own falling meanwhile, so the squirrel has only the one.
    if (!await stageWith('harvest', { configVersion: 1, apples: 0, acorns: 0 }, '&seed=8&date=2026-11-24T15:00')) return record('no boot');
    await evaluate(`(m => {
            const s = m.squirrels[0], y = (m.meadowMin + m.meadowMax) / 2;
            window.__apple = { x: m.W - 110, y, h: 0, vh: 0, vx: 0, type: 'apple', kind: 0, state: 'rest', age: 0, bounces: 3, claimed: false, carried: null, spin: 0, fade: 1 };
            m.apples = [window.__apple];
            m.squirrels.forEach((q, i) => { q.state = 'sit'; q.apple = null; q.wait = i ? 1e6 : 0; });
            s.x = m.W - 150; s.y = y;
            window.__eaten = s.eaten;     // the warm-up may already have had it carry something
        })(WP.stage.manager)`);
    const seen = new Set();
    let last = null, jump = 0;
    const done = await waitFor(async () => {
        const now = await evaluate(`(m => ({ x: m.squirrels[0].x, y: m.squirrels[0].y, state: m.squirrels[0].state, apple: window.__apple.state, w: m.W }))(WP.stage.manager)`);
        seen.add(now.state); seen.add(now.apple);
        // Continuous on screen: it never leaps while it can be seen.
        if (last && last.x > 0 && last.x < now.w && now.x > 0 && now.x < now.w) jump = Math.max(jump, Math.hypot(now.x - last.x, now.y - last.y));
        last = now;
        return now.apple === 'gone';
    }, 45000);     // one in seven times a squirrel wanders off first (to the far side of the meadow and back)
    if (!done) return record(`the apple never left (states: ${[...seen]})`);
    if (!seen.has('carried') || !seen.has('carry')) record(`it wasn't carried (states: ${[...seen]})`);
    if (jump > 90) record(`the squirrel jumped ${Math.round(jump)} px on screen`);
    if (await evaluate('WP.stage.manager.squirrels[0].eaten - window.__eaten') !== 1) record('the squirrel kept no count');
    // A resize doesn't replace the animals.
    const before = await evaluate('WP.stage.manager.squirrels[0] === (window.__s = WP.stage.manager.squirrels[0]) && WP.stage.manager.cats.length + WP.stage.manager.turkeys.length');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 650, deviceScaleFactor: 1, mobile: false });
    await sleep(500);
    if (!await evaluate('WP.stage.manager.squirrels[0] === window.__s')) record('a resize replaced the squirrels');
    if (await evaluate('WP.stage.manager.cats.length + WP.stage.manager.turkeys.length') !== before) record('a resize changed the cats and turkeys');
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    await sleep(300);
    // It comes back in from an edge, not out of thin air.
    // (Judged by where it came in, not where it is by the time a slow runner looks.)
    let returned = false, edgeEntry = false, prev = null;
    await waitFor(async () => {
        const q = await evaluate(`(m => ({ entry: m.squirrels[0].entryX, entryW: m.squirrels[0].entryW, state: m.squirrels[0].state }))(WP.stage.manager)`);
        if (prev && prev.state === 'away' && q.state !== 'away') { returned = true; edgeEntry = q.entry < 0 || q.entry > q.entryW; }
        prev = q;
        return returned;
    }, 40000);
    if (!returned) record('it never came back');
    else if (!edgeEntry) record('it came back from somewhere other than offscreen');
    return true;
}], ['a cat chases a squirrel off the screen, comes back, and naps', async () => {
    if (!await stageWith('harvest', { configVersion: 1, apples: 0, acorns: 0, cats: 1 }, '&seed=8&date=2026-11-24T15:00')) return record('no boot');
    // One squirrel sitting in the meadow, the rest away; the cat on the ground.
    await evaluate(`(m => {
            const y = (m.meadowMin + m.meadowMax) / 2, c = m.cats[0];
            m.squirrels.forEach((q, i) => { q.drop(); q.state = i ? 'away' : 'sit'; q.wait = 1e6; });
            Object.assign(m.squirrels[0], { x: m.W * 0.55, y });
            c.spot = { x: m.W * 0.35, y }; c.fixedSpot = false; c.x = c.spot.x; c.y = y; c.state = 'sleep'; c.wait = 1e6;
            m.chaseIn = 1e9;
        })(WP.stage.manager)`);
    const said = await evaluate('WP.stage.manager.chaseSquirrel()');
    if (!/Squirrel!/.test(said)) return record(`C said ${JSON.stringify(said)}`);
    const seen = [];
    let last = null, jump = 0, shot = false;
    const done = await waitFor(async () => {
        const now = await evaluate(`(m => { const c = m.cats[0];
                if (c.state === 'out' && c.wait > 0.5) c.wait = 0.5;           // don't wait out its errand
                if (c.state === 'walk' && c.napAfter) { const d = c.target.x - c.x; if (Math.abs(d) > 30) c.x += d * 0.5; }   // nor its stroll home
                return { x: c.x, y: c.y, state: c.state, squirrel: m.squirrels[0].state, w: m.W, naps: c.naps || 0, chasing: c.chasing }; })(WP.stage.manager)`);
        if (seen[seen.length - 1] !== now.state) seen.push(now.state);
        if (now.state === 'chase' && !shot) { shot = true; await shoot('harvest-chase'); }
        if (last && last.state === now.state && now.state === 'chase' && last.x > 0 && last.x < now.w && now.x > 0 && now.x < now.w) jump = Math.max(jump, Math.hypot(now.x - last.x, now.y - last.y));
        last = now;
        return now.naps > 0;
    }, 40000);
    if (!done) return record(`no nap after the chase (states: ${seen.join(' → ')})`);
    const order = ['stalk', 'chase', 'out', 'walk', 'sleep'].filter(st => seen.includes(st)).join();
    if (order !== 'stalk,chase,out,walk,sleep') record(`the chase went ${seen.join(' → ')}`);
    if (jump > 120) record(`the cat jumped ${Math.round(jump)} px mid-chase`);
    const after = await evaluate('(m => ({ squirrel: m.squirrels[0].state, cat: m.cats[0].state, wait: m.cats[0].wait, x: m.cats[0].x, w: m.W }))(WP.stage.manager)');
    if (after.squirrel !== 'away') record(`the squirrel wasn't chased off (it's ${after.squirrel})`);
    if (after.cat !== 'sleep' || after.wait < 100 || after.x < 0 || after.x > after.w) record(`after the chase: ${JSON.stringify(after)}`);
    await shoot('harvest-nap');
    return true;
}], ['the Great Pumpkin rises at night, and never by day', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=7&date=2026-11-24T14:00` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const day = await evaluate('WP.stage.manager.waitForGreatPumpkin()');
    if (!/bright/.test(day) || await evaluate('WP.stage.manager.great.state') !== 'sleep') record(`it stirred by day: ${day}`);
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=harvest&seed=7&date=2026-11-24T22:30` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const night = await evaluate('WP.stage.manager.waitForGreatPumpkin()');
    if (!/Waiting/.test(night)) return record(`it wouldn't wake at night: ${night}`);
    if (!await waitFor(() => evaluate("WP.stage.manager.great.state === 'rise'"), 30000)) return record(`never rose (${await evaluate('WP.stage.manager.great.state')})`);
    if (!await waitFor(() => evaluate('WP.stage.manager.great.y < WP.stage.manager.L.sincere.y - 8'), 15000)) {
        const { y, home } = await evaluate('({ y: WP.stage.manager.great.y, home: WP.stage.manager.L.sincere.y })');
        record(`it hasn't left the vine (${Math.round(y)} against ${Math.round(home)})`);
    }
    // And a resize while it climbs doesn't put it back to sleep.
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 700, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    if (await evaluate('WP.stage.manager.great.state') !== 'rise') record(`a resize reset the Great Pumpkin to ${await evaluate('WP.stage.manager.great.state')}`);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    return true;
}], ['every part can be left out, and a pinned night still has its moon', async () => {
    const off = { configVersion: 1, village: false, fields: false, pumpkinPatch: false, orchard: false, cats: 0, turkeys: 0, geese: 0, clouds: 0, leaves: 0, sky: 'night', moonPhase: 'full', mist: 0, beams: false };
    if (!await stageWith('harvest', off, '&seed=7&date=2026-11-24T10:00')) return record('no boot with everything left out');
    await sleep(800);
    const state = await evaluate(`(m => ({ trees: m.trees.length, cats: m.cats.length, squirrels: m.squirrels.length, dark: m.light.dark, moon: m.moon.alt, windows: m.L.windows.length }))(WP.stage.manager)`);
    if (state.trees || state.cats || state.squirrels || state.windows) record(`left-out parts still there: ${JSON.stringify(state)}`);
    if (state.dark < 0.95 || state.moon < 30) record(`a pinned full-moon night is dark ${state.dark.toFixed(2)} with the moon at ${state.moon.toFixed(0)}°`);
    const avg = await evaluate(AVERAGE);
    if (Math.max(...avg) < 6) record(`nothing was drawn: ${avg}`);
    return true;
}]];
