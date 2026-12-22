import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, mouse, bootStage, stageWith, resizeCheck, press, shoot } from '../harness.mjs';

export default [
    ['a picture on frame one that paints itself, broad strokes first; a lamp put out darkens its own pool of snow and nothing is painted again; a tap darkens a house', async () => {
        if (!await stageWith('christmas-village', { configVersion: 2, sky: 'dusk' }, '&seed=7&date=2026-12-20T16:55')) return record('not ready');
        const first = await evaluate(`(m => { const T = m.scene, g = T.lit.getContext('2d', { willReadFrequently: true }), d = g.getImageData(T.pw >> 1, T.ph - 20, 4, 4).data;
                return { frames: WP.host.frames.count, progress: +T.progress.toFixed(2), done: T.done, lit: d[0] + d[1] + d[2], alpha: d[3], flakes: m.flakes.length, puffs: m.puffs.length, skaters: m.cast.skaters.length, walkers: m.cast.walkers.length, sledders: m.cast.sledders.length,
                    groups: T.groups.length, on: T.groups.filter(g => g.level > 0.5).length, kind: m.cam.kind, things: m.L.things.map(t => t.kind) }; })(WP.stage.manager)`);
        if (first.frames > 12 || !(first.lit > 60) || first.alpha !== 255) record(`no picture on the first frames: ${JSON.stringify({ ...first, things: 0 })}`);
        if (first.flakes < 150 || first.puffs < 10 || first.skaters < 3 || first.walkers < 2 || first.sledders < 1) record(`not alive on frame one: ${JSON.stringify({ ...first, things: 0 })}`);
        for (const kind of ['store', 'house', 'shop', 'inn', 'church', 'school', 'mill', 'bridge', 'grandTree', 'bandstand', 'townSign', 'snowman', 'bonfire', 'cocoaHut', 'treeFarm', 'barn', 'sledHill', 'cabin', 'fir']) if (!first.things.includes(kind)) record(`no ${kind} in the town`);
        if (first.things.filter(kind => kind === 'house').length < 30 || first.things.filter(kind => kind === 'shop').length !== 4) record(`a town of ${first.things.filter(kind => kind === 'house').length} houses and ${first.things.filter(kind => kind === 'shop').length} shops`);
        if (first.kind !== 'wide' || first.groups < 100 || first.on < first.groups * 0.6) record(`a dark town at dusk: ${first.on} of ${first.groups} groups of lights on`);
        if (!await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000)) return record('the painting never finished');
        const painted = await evaluate(`(m => ({ strokes: m.scene.strokes, pass: m.scene.pass, ms: Math.round(m.scene.ms), bakes: m.bakes, next: !!m.next, pw: m.scene.pw, ph: m.scene.ph, patches: m.scene.groups.filter(g => g.patch).length, glows: m.scene.groups.filter(g => g.glow).length,
                bulbs: m.scene.bulbs.length, masks: m.scene.masks.filter(Boolean).length, reflects: m.scene.reflects.length, sky: m.scene.openSky.length }))(WP.stage.manager)`);
        if (painted.strokes < 120000 || painted.pass < 5 || painted.bakes !== 1 || painted.next) record(`the painting: ${JSON.stringify(painted)}`);
        if (painted.patches < 40 || painted.glows < 40 || painted.bulbs < 600 || painted.masks < 5 || painted.reflects < 3 || painted.sky < 40) record(`the light's plates: ${JSON.stringify(painted)}`);
        // The snow a step from a lamp, with the lamp lit and with it out. Its light is a plate of its own: nothing is repainted.
        const pool = `(m => { const T = m.scene, lamp = T.groups.find(g => g.kind === 'lamp' && !g.bridge), x = Math.round(m.cam.sx(lamp.x + 1.6, lamp.z - m.cam.dz(1.5)) * T.ps), y = Math.round(m.cam.sy(lamp.z - m.cam.dz(1.5)) * T.ps);
                const d = T.lit.getContext('2d', { willReadFrequently: true }).getImageData(x - 30, y - 10, 60, 20).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; }
                return { r: Math.round(r / 1200), b: Math.round(b / 1200), level: +lamp.level.toFixed(2), steps: m.steps, bakes: m.bakes }; })(WP.stage.manager)`;
        // Every light out, then that one lamp alone.
        await evaluate(`(m => { for (const g of m.scene.groups) { g.forced = false; g.lit = false; } })(WP.stage.manager)`);
        await sleep(2600);
        const out = await evaluate(pool);
        await evaluate(`(m => { const lamp = m.scene.groups.find(g => g.kind === 'lamp' && !g.bridge); lamp.forced = true; lamp.lit = true; })(WP.stage.manager)`);
        await sleep(2600);
        const lit = await evaluate(pool);
        if (lit.level !== 1 || out.level !== 0 || !(lit.r > out.r * 1.15) || !(lit.r - out.r > (lit.b - out.b) * 1.3) || lit.r > 252 || lit.bakes !== 1 || lit.steps <= out.steps) record(`a lamp's pool: out ${JSON.stringify(out)}, lit ${JSON.stringify(lit)}`);
        await evaluate(`(m => { for (const g of m.scene.groups) { g.forced = null; if (g.kind === 'lamp') g.lit = true; } })(WP.stage.manager)`);
        await sleep(1200);
        // A lit house, tapped on its roof: every floor goes dark. (One with nothing nearer over that spot, and nobody walking past it.)
        const house = await evaluate(`(m => { const T = m.scene, cam = m.cam, at = h => [(h.x0 + h.x1) / 2, h.y0 + (h.y1 - h.y0) * 0.3], over = (h, [x, y]) => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1;
                const busy = ([x, y]) => [...m.cast.walkers, ...m.cast.animals.filter(a => !a.far)].some(a => Math.hypot(cam.sx(a.x, a.z) - x, cam.sy(a.z) - y) < 60);
                const h = T.hits.find((h, i) => h.kind === 'house' && h.name !== 'store' && h.groups.some(g => g.level > 0.5) && !T.hits.slice(i + 1).some(o => over(o, at(h))) && !busy(at(h))); return h && { x: at(h)[0], y: at(h)[1], name: h.name }; })(WP.stage.manager)`);
        if (!house) return record('no lit house to tap');
        await mouse('mousePressed', house.x, house.y); await mouse('mouseReleased', house.x, house.y);
        await sleep(400);
        const dark = await evaluate(`(m => m.scene.hits.find(h => h.name === ${JSON.stringify(house.name)}).groups.map(g => g.want))(WP.stage.manager)`);
        if (dark.some(Boolean)) record(`the tapped house stayed lit: ${JSON.stringify(dark)}`);
        console.log(`    christmas-village: ${painted.strokes} strokes in ${painted.ms} ms at ${painted.pw}×${painted.ph}, ${painted.patches} patches of light, ${painted.bulbs} bulbs; the snow by a lamp ${lit.r}/${lit.b} lit, ${out.r}/${out.b} out; frame one at ${first.frames}`);
        await shoot('christmas-village-dusk');
        return true;
    }],
    ['one painting for every hour: noon, dusk and night are the same strokes under another light; the windows keep their hours', async () => {
        if (!await stageWith('christmas-village', { configVersion: 2, sky: 'day' }, '&seed=7&date=2026-12-20T12:30')) return record('not ready');
        if (!await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000)) return record('the painting never finished');
        const at = mode => evaluate(`(m => { m.config = { ...m.config, sky: ${JSON.stringify(mode)}, moonPhase: 'full' }; m.pinKey = null; m.updateSky(); for (const g of m.scene.groups) { if (g.kind === 'lamp') g.lit = m.light.dark > 0.36; g.level = g.want = m.wantOf(g); }
                m.dirty = 'all'; m.stepLight(performance.now(), true);
                const c = document.createElement('canvas'); c.width = 16; c.height = 9; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m.scene.lit, 0, 0, 16, 9); const d = g.getImageData(0, 0, 16, 9).data;
                const mean = rows => { let r = 0, gr = 0, b = 0, n = 0; for (const y of rows) for (let x = 0; x < 16; x++) { const i = (y * 16 + x) * 4; r += d[i]; gr += d[i + 1]; b += d[i + 2]; n++; } return [Math.round(r / n), Math.round(gr / n), Math.round(b / n)]; };
                return { sky: mean([0, 1]), snow: mean([7, 8]), on: m.scene.groups.filter(g => g.level > 0.5).length, bakes: m.bakes, strokes: m.scene.strokes, sun: +m.sun.alt.toFixed(1) }; })(WP.stage.manager)`);
        const day = await at('day'), dusk = await at('dusk'), night = await at('night');
        await shoot('christmas-village-night');
        const lum = c => c[0] + c[1] + c[2];
        if (night.bakes !== 1 || night.strokes !== day.strokes) record(`the hour repainted the picture: ${JSON.stringify(night)}`);
        // Dusk well above a full-moon night: 1.31 to 1.33 here, but 1.18 to 1.22 on CI's software canvas, where a reshuffle of the strokes alone moves it that much.
        if (!(lum(day.snow) > lum(dusk.snow) && lum(dusk.snow) > lum(night.snow) * 1.15)) record(`the snow by hour: day ${day.snow}, dusk ${dusk.snow}, night ${night.snow}`);
        if (!(day.sky[2] > day.sky[0] * 1.1) || !(night.snow[2] > night.snow[0] * 1.3) || !(lum(night.sky) < lum(day.sky) * 0.45)) record(`the colour by hour: day sky ${day.sky}, night sky ${night.sky}, night snow ${night.snow}`);
        if (day.on || dusk.on < 10 || night.on < 10 || !(dusk.sun < 0 && dusk.sun > -8)) record(`lights by hour: ${day.on} at noon, ${dusk.on} at dusk (sun ${dusk.sun}°), ${night.on} at night`);
        const town = async (date, settings = null) => {
            if (!await stageWith('christmas-village', settings, `&seed=7&date=${date}`)) return null;
            return evaluate(`(m => { const w = m.scene.groups.filter(g => g.kind === 'window' && !g.shop && !g.church && !g.small); return { lit: w.filter(g => g.want).length, of: w.length, lamps: m.scene.groups.filter(g => g.kind === 'lamp' && g.want).length, shop: m.scene.groups.find(g => g.shop).want, eve: m.season.eve, skaters: m.cast.skaters.length, walkers: m.cast.walkers.length, fire: m.fireOn() }; })(WP.stage.manager)`);
        };
        const noon = await town('2026-12-20T12:30'), evening = await town('2026-12-20T19:30'), small = await town('2026-12-20T03:00'), late = await town('2026-12-20T23:50'), eve = await town('2026-12-24T23:50');
        const asleep = await town('2026-12-20T03:00', { configVersion: 2, nightLife: 'sleeps' }), awake = await town('2026-12-20T03:00', { configVersion: 2, nightLife: 'always' });
        if (!noon || !evening || !small || !late || !eve || !asleep || !awake) return record('no boot');
        if (noon.lit || noon.lamps || noon.shop) record(`lights at noon: ${JSON.stringify(noon)}`);
        if (evening.lit < evening.of * 0.5 || evening.lamps < 3 || !evening.shop || evening.skaters < 3) record(`a dark evening: ${JSON.stringify(evening)}`);
        if (!(small.lit < evening.lit * 0.5) || small.shop || small.lamps < 3) record(`three in the morning: ${JSON.stringify(small)}`);
        // Who is out at three: a few night owls by default (and their fire), nobody in a town that sleeps, everybody in one that never does.
        if (small.skaters < 2 || small.skaters >= evening.skaters || !small.fire || asleep.skaters || asleep.walkers > 1 || asleep.fire || awake.skaters < evening.skaters) record(`the small hours: ${small.skaters} skaters with night owls (fire ${small.fire}), ${asleep.skaters} and ${asleep.walkers} walkers asleep, ${awake.skaters} always, ${evening.skaters} at 19:30`);
        if (!eve.eve || !(eve.lit > late.lit)) record(`Christmas Eve at ten to midnight has ${eve.lit} floors lit; the 20th has ${late.lit}`);
        console.log(`    christmas-village: snow ${day.snow} by day, ${dusk.snow} at dusk, ${night.snow} at night, one bake; floors lit ${noon.lit} at noon, ${evening.lit} at 19:30, ${late.lit} at 23:50, ${small.lit} at 03:00, ${eve.lit} on Christmas Eve (of ${evening.of})`);
        return true;
    }],
    ['the lamplighter lights the lamps in turn; carollers light the house they sing to; a horse and sleigh go through the bridge; sledders climb the hill, ride down it and glide; the snowman is caught looking; a certain sleigh waits for dark', async () => {
        if (!await stageWith('christmas-village', { configVersion: 2, sky: 'night', moonPhase: 'full', carollers: 0, horse: 0, sleigh: 0, villagers: 0, skaters: 0, dogs: 0 }, '&seed=7&date=2026-12-20T19:30')) return record('not ready');
        // Time is run forward by hand: the stage's own frames carry on underneath.
        const lamps = await evaluate(`(m => { const said = m.callLamplighter(), all = m.scene.groups.filter(g => g.kind === 'lamp' && !g.bridge), order = []; let steps = 0, pole = false, dark = all.every(g => !g.lit);
                while (m.cast.lighter && steps++ < 4000) { m.cast.update(0.1); if (m.cast.lighter && m.cast.lighter.pole > 0) pole = true; for (const g of all) if (g.lit && !order.includes(g)) order.push(g); }
                return { said, n: all.length, dark, steps, pole, lit: order.length, inTurn: order.every((g, i) => !i || g.x >= order[i - 1].x) }; })(WP.stage.manager)`);
        if (!/lamplighter/.test(lamps.said) || lamps.n < 3 || !lamps.dark || lamps.lit !== lamps.n || !lamps.inTurn || !lamps.pole || lamps.steps > 3900) record(`the lamplighter: ${JSON.stringify(lamps)}`);
        const carol = await evaluate(`(m => { const said = m.callCarollers(), c = m.cast.carol, n = c ? c.singers.length : 0, lantern = c ? c.singers.filter(w => w.lantern).length : 0; let steps = 0;
                while (m.cast.carol && m.cast.carol.state !== 'sing' && steps++ < 4000) m.cast.update(0.1);
                const house = m.cast.carol && m.cast.carol.house, forced = house ? Object.values(house.groups).every(g => g.forced === true && m.wantOf(g) === 1) : false, notes0 = m.cast.notes.length;
                let notes = 0; while (m.cast.carol && steps++ < 8000) { m.cast.update(0.1); notes = Math.max(notes, m.cast.notes.length); }
                return { said, n, lantern, steps, sang: !!house, forced, notes, after: house ? Object.values(house.groups).every(g => g.forced == null) : false, left: m.cast.walkers.every(w => w.kind === 'walker') }; })(WP.stage.manager)`);
        if (!carol.said || carol.n < 3 || carol.lantern !== 1 || !carol.sang || !carol.forced || carol.notes < 2 || !carol.after || !carol.left) record(`the carollers: ${JSON.stringify(carol)}`);
        const horse = await evaluate(`(m => { const said = m.callHorse(), h = m.cast.horse, road = m.L.road, x0 = h.x, bridge = m.scene.spots.bridge; let steps = 0, through = false;
                while (m.cast.horse && steps++ < 3000) { m.cast.update(0.1); if (m.cast.horse && m.cast.horse.x > bridge.x0 && m.cast.horse.x < bridge.x1) through = true; }
                return { said, steps, through, far: +Math.abs(road.x1 - road.x0).toFixed(0), from: +x0.toFixed(0), band: VillageLogic.bandOf(road.z), behind: bridge.z < VillageLogic.BANDS[VillageLogic.bandOf(road.z)], mask: !!m.scene.masks[VillageLogic.bandOf(road.z)], again: m.callHorse() != null }; })(WP.stage.manager)`);
        if (!/bells/.test(horse.said) || !horse.through || !horse.behind || !horse.mask || horse.steps < 60 || horse.steps > 2900) record(`the horse and sleigh: ${JSON.stringify(horse)}`);
        // A sledder, run forward: up on foot, down faster, a long glide over the flat, and always on the hill's own surface. The hill hides the street behind it.
        const sled = await evaluate(`(m => { const c = m.cast, S = m.scene.spots.sled, K = VillageLogic; c.sledders = []; const s = c.addSledder(false); let up = 0, down = 0, rides = 0, was = s.state, high = 0, off = 0, fast = 0, glide = 0;
                for (let i = 0; i < 6000 && rides < 2; i++) { c.updateSledders(0.1); const R = K.knollRim(S, s.a); if (s.state === 'climb' && rides < 2) up++; else if (s.state === 'ride') { down++; fast = Math.max(fast, s.v); glide = Math.max(glide, s.s - R); }
                    high = Math.max(high, s.y); if (s.y > S.h + 0.01 || s.y < 0 || Math.abs(s.y - K.knollAt(S, m.cam.zm, s.x, s.z)) > 1e-6 || s.a < S.a0 - 0.01 || s.a > S.a1 + 0.01) off++; if (was === 'rest' && s.state === 'climb') rides++; was = s.state; }
                return { hill: !!S, rides, up, down, high: +high.toFixed(1), h: S && S.h, off, fast: +fast.toFixed(1), glide: +glide.toFixed(1), hides: c.hidden(S.x, 2.5), clear: c.hidden(0, 2.5) || c.hidden(S.x, S.z - 0.5) }; })(WP.stage.manager)`);
        if (!sled.hill || sled.rides !== 2 || !(sled.down / 2 < sled.up * 0.6) || !(sled.high > sled.h * 0.7) || sled.off || sled.fast < 4.5 || sled.glide < 9 || !sled.hides || sled.clear) record(`the sledders: ${JSON.stringify(sled)}`);
        const more = await evaluate(`(m => { m.updateSky(); m.dirty = 'all'; m.stepLight(performance.now(), true); const said = m.callSleigh(), f = m.cast.flight, moon = m.moonXY; let steps = 0; while (m.cast.flight && steps++ < 400) m.cast.update(0.1);
                m.cast.look = 0.8; m.cast.caught(); const look = m.cast.look, hold = m.cast.lookHold;
                const tree = m.scene.hits.find(h => h.kind === 'tree'); m.tapAt((tree.x0 + tree.x1) / 2, (tree.y0 + tree.y1) / 2);
                const was = m.config.sky; m.config = { ...m.config, sky: 'day' }; m.pinKey = null; m.updateSky(); const noon = m.callSleigh(); m.config = { ...m.config, sky: was }; m.pinKey = null; m.updateSky();
                return { said, moon: !!moon, y: f && moon ? +Math.abs(f.y - moon.y).toFixed(1) : -1, steps, look, hold, sparks: m.cast.sparks.filter(s => s.snow).length, noon }; })(WP.stage.manager)`);
        if (!more.said || !more.moon || more.y > 1 || more.steps < 60 || more.steps > 120 || more.look !== 0 || !(more.hold > 3) || more.sparks < 10 || !/Not before dark/.test(more.noon)) record(`the sleigh, the snowman, the tree: ${JSON.stringify(more)}`);
        console.log(`    christmas-village: ${lamps.lit} lamps lit in turn in ${lamps.steps} steps; ${carol.n} carollers sang to a house; the horse crossed ${horse.far} m in ${horse.steps} steps; a sledder climbed to ${sled.high} m, reached ${sled.fast} m/s and glided ${sled.glide} m over the flat`);
        return true;
    }],
    ['a train of five keeps to its track; cats go from place to place; squirrels keep to the fence and the firs; deer and bears in their glades; somebody climbs the trail and lights the cabin; and nothing is said', async () => {
        if (!await stageWith('christmas-village', { configVersion: 2, sky: 'night', moonPhase: 'full', carollers: 0, horse: 0, sleigh: 0, villagers: 0, skaters: 0, dogs: 0, sledders: 0, bears: 1 }, '&seed=7&date=2026-12-20T19:30')) return record('not ready');
        // Whatever the wallpaper says by itself would come through here.
        await evaluate(`(m => { window.__said = []; m.host.toast = text => window.__said.push(text); })(WP.stage.manager)`);
        const train = await evaluate(`(m => { const c = m.cast, S = m.scene.spots.tree, zm = m.cam.zm, a0 = c.train.a; let off = 0, gaps = 0, puffs = 0;
                for (let i = 0; i < 120; i++) { c.updateTrain(0.1); puffs = Math.max(puffs, c.steam.length); const cars = c.cars();
                    for (const car of cars) if (Math.abs(Math.hypot(car.x - S.x, (car.z - S.z) * zm) - S.r) > 1e-6) off++;
                    for (let k = 1; k < cars.length; k++) { const arc = (cars[k - 1].a - cars[k].a) * S.r, want = (cars[k - 1].car.len + cars[k].car.len) / 2 + 0.3; if (Math.abs(arc - want) > 1e-6) gaps++; } }
                const cars = c.cars(), length = (cars[0].a - cars[4].a) * S.r, round = 6.2832 * S.r, turned = c.train.a - a0;
                m.config = { ...m.config, trainSpeed: 0 }; c.steam = []; const at = c.train.a; for (let i = 0; i < 40; i++) c.updateTrain(0.1); const still = c.train.a === at && !c.steam.length; m.config = { ...m.config, trainSpeed: 1 };
                c.draw(m.ctx);
                return { kinds: cars.map(car => car.car.kind).join(), off, gaps, puffs, length: +length.toFixed(1), round: +round.toFixed(1), turned: +turned.toFixed(2), still, r: +S.r.toFixed(1) }; })(WP.stage.manager)`);
        if (train.kinds !== 'engine,tender,box,gifts,caboose' || train.off || train.gaps || train.puffs < 2 || train.puffs > 9 || !(train.length < train.round * 0.5) || !(train.turned > 3.5 && train.turned < 4.6) || !train.still) record(`the train: ${JSON.stringify(train)}`);
        const cats = await evaluate(`(m => { const c = m.cast, L = m.L, cats = c.animals.filter(a => a.kind === 'cat'), roam = cats.filter(a => a.roam), cat = roam[0], from = [cat.x, cat.z], home = cat.at; let steps = 0, walked = 0, tries = 0, far = 0;
                while (cat.state !== 'walk' && tries++ < 400) { cat.state = 'sit'; cat.t = 0; c.updateAnimals(0.01); }
                const to = cat.path[cat.path.length - 1];
                while (cat.state === 'walk' && steps++ < 6000) { const x = cat.x, z = cat.z; c.updateAnimals(0.1); walked += Math.hypot(cat.x - x, (cat.z - z) * m.cam.zm); far = Math.max(far, Math.min(...Object.values(L.nodes).map(n => Math.hypot(cat.x - n.x, (cat.z - n.z) * m.cam.zm)))); }
                const n = L.nodes[to], seat = n ? Math.hypot(cat.x - n.x, (cat.z - n.z) * m.cam.zm) : -1;
                m.config = { ...m.config, cats: 7 }; c.build(); const more = c.animals.filter(a => a.kind === 'cat').length; m.config = { ...m.config, cats: 0, cat: false }; c.build(); const none = c.animals.filter(a => a.kind === 'cat').length; m.config = { ...m.config, cats: 3, cat: true }; c.build();
                return { n: cats.length, roam: roam.length, store: cats.filter(a => !a.roam).length, coats: new Set(cats.map(a => a.coat)).size, tries, home, to, at: cat.at, state: cat.state, walked: +walked.toFixed(1), seat: +seat.toFixed(2), far: +far.toFixed(1), steps, more, none, big: cat.k }; })(WP.stage.manager)`);
        if (cats.n !== 4 || cats.roam !== 3 || cats.store !== 1 || cats.coats !== 4 || !cats.to || cats.to === cats.home || cats.at !== cats.to || cats.state !== 'sit' || cats.walked < 4 || !(cats.seat > 0.5 && cats.seat < 2) || cats.far > 12 || cats.more !== 8 || cats.none !== 0 || !(cats.big > 1.5)) record(`the cats: ${JSON.stringify(cats)}`);
        const small = await evaluate(`(m => { const c = m.cast, S = m.scene.spots, zm = m.cam.zm, sq = c.animals.filter(a => a.kind === 'squirrel'), places = [...S.fence.map(p => [p[0], p[1]]), ...S.firs.map(f => [f.x, f.z])]; let off = 0, low = 0, high = 0, moved = 0, climbed = 0;
                const start = sq.map(a => [a.x, a.z]);
                for (let i = 0; i < 3000; i++) { c.updateAnimals(0.1); for (const a of sq) { if (a.y < -1e-9) low++; high = Math.max(high, a.y); if (a.fir) climbed++; } }
                // At rest each is on a post or a fir; in between, never far from the fence and the trees it runs between.
                const span = places.reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0]), Math.min(b[2], p[1]), Math.max(b[3], p[1])], [1e9, -1e9, 1e9, -1e9]);
                for (const a of sq) if (a.x < span[0] - 1 || a.x > span[1] + 1 || a.z < span[2] - 0.05 || a.z > span[3] + 0.05) off++;
                sq.forEach((a, i) => { if (Math.hypot(a.x - start[i][0], (a.z - start[i][1]) * zm) > 0.5 || a.fir) moved++; });
                const deer = c.animals.filter(a => a.kind === 'deer' && a.far), G = deer[0] && deer[0].G, inGlade = deer.every(a => Math.abs(a.gx) < 0.9 && Math.abs(a.px - G.x) < G.rx && Math.abs(a.py - G.y) < G.ry);
                m.tapAt(deer[0].px, deer[0].py - 8); const fled = deer.every(a => a.state === 'flee'); let steps = 0, hid = false;
                while (!deer.every(a => a.state === 'watch' || a.state === 'graze') && steps++ < 2000) { c.updateAnimals(0.1); if (deer.every(a => a.fade === 0)) hid = true; }
                return { squirrels: sq.length, posts: S.fence.length, firs: S.firs.length, off, low, high: +high.toFixed(1), moved, climbed, deer: deer.length, inGlade, fled, hid, steps, back: deer.every(a => Math.abs(a.gx - a.home) < 1e-6 && a.fade === 1) }; })(WP.stage.manager)`);
        if (small.squirrels !== 3 || small.posts < 3 || small.firs < 2 || small.off || small.low || small.high > 6 || small.moved < 2 || !small.climbed) record(`the squirrels: ${JSON.stringify(small)}`);
        if (small.deer !== 4 || !small.inGlade || !small.fled || !small.hid || !small.back || small.steps > 1900) record(`the deer in the glade: ${JSON.stringify(small)}`);
        const bears = await evaluate(`(m => { const c = m.cast, said = m.callBears(), all = c.animals.filter(a => a.kind === 'bear'), mum = all.find(a => !a.cub), cubs = all.filter(a => a.cub), from = mum.gx, again = m.callBears(); let steps = 0, stops = 0, lag = 0, shown = 0, was = mum.state, stood = 0;
                const first = mum.fade;
                while (c.animals.some(a => a.kind === 'bear') && steps++ < 4000) { c.updateAnimals(0.1); if (mum.state !== 'walk' && was === 'walk') stops++; was = mum.state; stood = Math.max(stood, mum.up); shown = Math.max(shown, mum.fade); for (const cub of cubs) lag = Math.max(lag, Math.abs(cub.gx - mum.gx)); }
                const G = mum.G;
                return { said, again, n: all.length, cubs: cubs.length, from: +from.toFixed(2), to: +mum.gx.toFixed(2), steps, stops, lag: +lag.toFixed(2), first, shown, glade: G.kind, small: cubs.every(cub => cub.k < 0.7), left: c.animals.filter(a => a.kind === 'bear').length }; })(WP.stage.manager)`);
        if (!/Bears/.test(bears.said) || !/already/.test(bears.again) || bears.cubs < 1 || bears.cubs > 2 || bears.n !== bears.cubs + 1 || !(bears.from * bears.to < 0) || Math.abs(bears.to) < 1.1 || bears.stops !== 2 || bears.lag > 0.6 || bears.first !== 0 || bears.shown !== 1 || bears.glade !== 'bears' || !bears.small || bears.left || bears.steps > 3900) record(`the bears: ${JSON.stringify(bears)}`);
        const trail = await evaluate(`(m => { const c = m.cast, S = m.scene.spots, pts = S.trail, g = S.cabin.group; g.forced = false; c.hiker = null; const h = c.sendHiker(true), twice = c.sendHiker(true); let steps = 0, off = 0, top = 1e9, big = 0, small = 1e9;
                while (c.hiker && steps++ < 2000) { c.updateHiker(0.1); if (!c.hiker) break; top = Math.min(top, h.py); big = Math.max(big, h.s); small = Math.min(small, h.s); if (Math.min(...pts.map(p => Math.hypot(p[0] - h.px, p[1] - h.py))) > 12 * m.cam.u) off++; }
                const lit = g.forced, mill = S.mill, down = c.sendHiker(false); let back = 0; g.forced = null; while (c.hiker && back++ < 2000) c.updateHiker(0.1);
                return { pts: pts.length, foot: pts[0].map(Math.round), door: pts[pts.length - 1].map(Math.round), cabin: [Math.round(S.cabin.x), Math.round(S.cabin.y)], steps, off, top: Math.round(top), lit, twice: !!twice, back, after: g.forced, grew: big > small * 1.5,
                    lamps: m.scene.groups.find(g => g.name === 'trail').glass.length, mill: mill && { r: mill.r, band: VillageLogic.bandOf(mill.z), x: Math.round(m.cam.sx(mill.x, mill.z)) }, said: window.__said }; })(WP.stage.manager)`);
        if (trail.pts < 30 || !(trail.foot[1] > trail.door[1] + 100) || Math.abs(trail.door[0] - trail.cabin[0]) > 4 || trail.off || trail.steps < 700 || trail.steps > 900 || trail.lit !== true || trail.twice || trail.back < 700 || trail.after !== null || !trail.grew || trail.lamps < 4) record(`the trail: ${JSON.stringify(trail)}`);
        if (!trail.mill || trail.mill.band < 3 || trail.mill.x < 0 || trail.mill.x > 1400) record(`the mill wheel: ${JSON.stringify(trail.mill)}`);
        // The snowman tapped, the hour run on: still nothing said by the wallpaper itself.
        const quiet = await evaluate(`(m => { const s = m.scene.hits.find(h => h.kind === 'snowman'); m.cast.look = 0.8; m.tapAt((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2); for (let i = 0; i < 600; i++) m.cast.update(0.1); return { said: window.__said, look: m.cast.look === 0 || Math.abs(m.cast.look) < 0.8, callouts: 'callouts' in m.config }; })(WP.stage.manager)`);
        if (quiet.said.length || quiet.callouts) record(`the wallpaper spoke: ${JSON.stringify(quiet)}`);
        console.log(`    christmas-village: a train ${train.length} m long on a ${train.round} m track; a cat walked ${cats.walked} m from ${cats.home} to ${cats.to}; ${small.squirrels} squirrels up to ${small.high} m; ${bears.n} bears crossed in ${bears.steps} steps; the trail climbed in ${trail.steps} steps and lit the cabin`);
        return true;
    }],
    ['a phone held upright has its own arrangement above the gesture bar; everything switched off is still a painted valley; a lost painting is painted again', async () => {
        if (!await bootStage('w=christmas-village&host=android&seed=7&date=2026-12-20T19:30', { width: 412, height: 915, deviceScaleFactor: 2 })) return record('not ready on a phone');
        const phone = await evaluate(`(m => { const cam = m.cam, r = m.L.pond.rink; return { inset: WP.host.insets.bottom, Hu: cam.Hu, H: m.H, kind: cam.kind, bottom: +cam.sy(1).toFixed(1), rink: +cam.sy(r.z0).toFixed(0), things: m.L.things.map(t => t.kind),
                lowest: Math.round(Math.max(0, ...m.cast.skaters.map(s => cam.sy(s.d / cam.zm)), ...m.cast.walkers.filter(w => w.fade > 0.5).map(w => cam.sy(w.z)))), tree: +cam.sx(m.L.tree.x, m.L.tree.z).toFixed(0), pw: m.scene.pw, ph: m.scene.ph }; })(WP.stage.manager)`);
        if (phone.inset !== 48 || phone.Hu !== phone.H - 48 || phone.kind !== 'upright' || Math.abs(phone.bottom - phone.Hu) > 1) record(`the phone's camera: ${JSON.stringify({ ...phone, things: 0 })}`);
        if (phone.rink > phone.Hu || phone.lowest > phone.Hu + 2 || phone.tree < 60 || phone.tree > 352) record(`the phone's picture: ${JSON.stringify({ ...phone, things: 0 })}`);
        if (phone.things.includes('bridge') || ['store', 'shop', 'church', 'school', 'grandTree', 'cocoaHut', 'treeFarm', 'barn', 'cabin'].some(kind => !phone.things.includes(kind)) || phone.things.filter(k => k === 'house').length < 10) record(`the phone's town: ${phone.things}`);
        if (!await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000)) record('the phone\'s painting never finished');
        await shoot('christmas-village-phone');
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        const off = { configVersion: 2, moon: false, stars: false, clouds: 0, aurora: 'never', sleigh: 0, snowfall: 0, village: false, smoke: false, windows: false, candles: false, lamps: false, snowman: false, lights: false, townTree: false,
            train: false, pond: false, bonfire: false, cabin: false, treeFarm: false, bandstand: false, cocoa: false, sledders: 0, villagers: 0, carollers: 0, horse: 0, dogs: 0, cat: false, cats: 0, squirrels: 0, fox: false, deer: false, bears: 0, rabbits: false, cardinal: false, mice: false, touch: false };
        if (!await stageWith('christmas-village', off, '&seed=7&date=2026-12-20T19:30')) return record('no boot with everything left out');
        if (!await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000)) return record('the bare valley never finished');
        const probe = `(m => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m.scene.paint, m.scene.pw >> 1, m.scene.ph - 2, 1, 1, 0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data[3]; })(WP.stage.manager)`;
        const bare = await evaluate(`(m => ({ frames: WP.host.frames.count, cast: m.cast.skaters.length + m.cast.walkers.length + m.cast.sledders.length + m.cast.animals.length + m.flakes.length + m.puffs.length, groups: m.scene.groups.length, lights: m.scene.lights.length, bulbs: m.scene.bulbs.length,
                strokes: m.scene.strokes, trees: m.L.things.filter(t => t.kind === 'fir').length }))(WP.stage.manager)`);
        if (bare.frames < 5 || bare.cast || bare.groups || bare.lights || bare.bulbs || bare.strokes < 80000 || bare.trees < 8 || await evaluate(probe) !== 255) record(`the bare valley: ${JSON.stringify(bare)}`);
        // The drill (SPEC §10.22): wipe the painting, as a lost GPU process does.
        await evaluate(`(m => { m.scene.paint.getContext('2d').clearRect(0, 0, m.scene.pw, m.scene.ph); m.lostCheck = 10; })(WP.stage.manager)`);
        if (!await waitFor(() => evaluate('WP.stage.manager.recoveries === 1'), 4000)) return record('a blank painting was not noticed');
        if (await evaluate(probe) !== 255 || !await evaluate('WP.stage.manager.bakes === 2')) record('noticed, but not painted again');
        console.log(`    christmas-village: upright at ${phone.pw}×${phone.ph} above a ${phone.inset} px bar; the bare valley is ${bare.strokes} strokes and ${bare.trees} trees`);
        return true;
    }],
    ['four looks of one town: toy bricks, a storybook and a picture-book are baked from the plates the painting is, each its own picture, each still lit by its lamps; the cast takes the look; V goes round them, and the painting is as it was', async () => {
        const looks = {};
        const pool = `(m => { const T = m.scene, lamp = T.groups.find(g => g.kind === 'lamp' && !g.bridge), x = Math.round(m.cam.sx(lamp.x + 1.6, lamp.z - m.cam.dz(1.5)) * T.ps), y = Math.round(m.cam.sy(lamp.z - m.cam.dz(1.5)) * T.ps);
                const d = T.lit.getContext('2d', { willReadFrequently: true }).getImageData(x - 30, y - 10, 60, 20).data; let r = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; }
                return { r: Math.round(r / 1200), b: Math.round(b / 1200), level: +lamp.level.toFixed(2), bakes: m.bakes }; })(WP.stage.manager)`;
        for (const style of ['painted', 'bricks', 'storybook', 'picturebook']) {
            if (!await stageWith('christmas-village', { configVersion: 2, sky: 'dusk', style }, '&seed=7&date=2026-12-20T16:55')) return record(`${style}: not ready`);
            const first = await evaluate(`(m => ({ frames: WP.host.frames.count, progress: m.scene.progress }))(WP.stage.manager)`);
            if (first.frames > 12) record(`${style}: no picture until frame ${first.frames}`);
            if (!await waitFor(() => evaluate('WP.stage.manager.scene.done && !WP.stage.manager.next'), 30000)) return record(`${style}: never finished`);
            looks[style] = await evaluate(`(m => { const T = m.scene, c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(T.lit, 0, 0, 64, 36);
                    return { style: T.opts.style, d: Array.from(g.getImageData(0, 0, 64, 36).data), ms: Math.round(T.ms), groups: T.groups.length, patches: T.groups.filter(g => g.patch).length, glows: T.groups.filter(g => g.glow).length, masks: T.masks.filter(Boolean).length, bulbs: T.bulbs.length, marks: T.strokes, pen: m.cast.pen && m.cast.pen.ink, skin: m.cast.skin.join() }; })(WP.stage.manager)`);
            if (style === 'painted') continue;
            await shoot(`christmas-village-${style}`);
            // Its lamps still light it: the snow by one lamp, with every light out and then with that lamp alone.
            await evaluate(`(m => { for (const g of m.scene.groups) { g.forced = false; g.lit = false; } })(WP.stage.manager)`);
            await sleep(2600);
            const out = await evaluate(pool);
            await evaluate(`(m => { const lamp = m.scene.groups.find(g => g.kind === 'lamp' && !g.bridge); lamp.forced = true; lamp.lit = true; })(WP.stage.manager)`);
            await sleep(2600);
            const lit = await evaluate(pool);
            if (lit.level !== 1 || out.level !== 0 || !(lit.r > out.r * 1.12) || !(lit.r - out.r > (lit.b - out.b)) || lit.bakes !== 1) record(`${style}: a lamp's pool, out ${JSON.stringify(out)}, lit ${JSON.stringify(lit)}`);
            looks[style].pool = [out.r, lit.r];
        }
        const P = looks.painted, diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
        for (const style of ['bricks', 'storybook', 'picturebook']) {
            const L = looks[style];
            if (L.style !== style) record(`${style}: baked as ${L.style}`);
            if (L.groups !== P.groups || L.masks !== P.masks || L.patches < P.patches * 0.9 || L.glows < P.glows * 0.9 || L.bulbs < P.bulbs * 0.9) record(`${style}: not the painting's plates: ${JSON.stringify({ ...L, d: 0 })} against ${JSON.stringify({ ...P, d: 0 })}`);
            if (!(diff(L.d, P.d) > 3)) record(`${style}: looks like the painting (${diff(L.d, P.d).toFixed(1)} apart)`);
            if (!L.pen || L.marks < 1000) record(`${style}: no pen for the cast, or nothing laid: ${L.pen}, ${L.marks}`);
            for (const other of ['bricks', 'storybook', 'picturebook']) if (other < style && !(diff(L.d, looks[other].d) > 2)) record(`${style} and ${other} are the same picture`);
        }
        if (P.pen || P.skin !== '0.93,0.74,0.62' || looks.bricks.skin === P.skin) record(`the cast: painted pen ${P.pen} and faces ${P.skin}; the bricks' faces ${looks.bricks.skin}`);
        // V goes round them from the picture-book, back to the painting, and keeps it.
        await press('v');
        await sleep(400);
        const said = await evaluate(`WP.stage.manager.config.style`), saved = await evaluate(`JSON.parse(localStorage.getItem('wp:christmas-village') || '{}').style`);
        if (!await waitFor(() => evaluate(`(m => m.scene.opts.style === 'painted' && m.scene.done && !m.next)(WP.stage.manager)`), 30000)) record(`V: still ${await evaluate('WP.stage.manager.scene.opts.style')} (config ${said})`);
        else if (said !== 'painted' || !(saved === 'painted' || saved === undefined)) record(`V: the look is ${said}, saved as ${saved}`);
        else { const back = await evaluate(`(m => m.scene.strokes)(WP.stage.manager)`); if (back < 120000) record(`V back to the painting: ${back} strokes`); }
        console.log(`    christmas-village: looks ${['bricks', 'storybook', 'picturebook'].map(s => `${s} ${looks[s].ms} ms, ${diff(looks[s].d, P.d).toFixed(0)} from the painting, a lamp ${looks[s].pool.join('→')}`).join('; ')}`);
        return true;
    }],
    ['a resize keeps everything on the picture: the old painting and all that moves on it cover the window together, a tap lands where it looks, and one new painting comes once the window settles', () => resizeCheck('christmas-village', { configVersion: 2, sky: 'dusk' }, '&seed=7&date=2026-12-20T16:55',
        // The grand tree.
        'm => { const t = m.L.tree; return [m.cam.sx(t.x, t.z), m.cam.sy(t.z) - m.cam.sc(t.z) * t.h * 0.4]; }')],
];
