// Wayfarer (§10.38): on the road on frame one with the world built about
// it and the traveller on the ground; the three cameras; day and night;
// rain; the keys; the same walk without WebGL; a phone. Headless Chrome
// draws its WebGL in software, so the pace is timed on the 2D fallback.
import { sleep } from '../../chrome.mjs';
import {
    WEB, cdp, record, evaluate, inStage, waitFor, fresh, DRAWN, AVERAGE, drag, bootStage, stageWith, press,
    shoot,
} from '../harness.mjs';

export default [
    ['on the road on the first frame: the land built, the traveller and a companion on it, and it walks', async () => {
        if (!await stageWith('wayfarer', null, '&seed=7')) return record('not ready');
        const state = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
        const first = await state();
        if (first.flat) record('no WebGL in the smoke browser');
        if (first.near < 25 || first.far < 25 || first.queue) record(`the world on frame one: ${JSON.stringify({ near: first.near, far: first.far, queue: first.queue })}`);
        if (Math.abs(first.y - first.ground) > 0.01 || first.mode !== 'walk' || Math.abs(first.d) > 0.6) record(`the traveller: ${JSON.stringify({ y: first.y, ground: first.ground, mode: first.mode, d: first.d })}`);
        if (first.moving < 1500 || !first.companion) record(`only ${first.moving} vertices of traveller and companion`);
        if (!(first.clear > 0.4) || !first.feet || !first.head) record(`the camera: ${first.clear} m up, feet ${first.feet}`);
        await sleep(3000);
        const s = await state();
        if (!(s.distance > first.distance)) record(`it has not walked: ${first.distance} then ${s.distance}`);
        if (s.drawn.squares < 20 || s.drawn.triangles < 20000) record(`drawn: ${JSON.stringify(s.drawn)}`);
        // A WebGL canvas sampled between frames can read near blank on a loaded runner: look again, as the table's checks do.
        if (!await waitFor(async () => await evaluate(DRAWN) >= 30, 8000)) record('barely drawn');
        if (await evaluate("Object.keys(localStorage).filter(k => k.startsWith('wp:wayfarer')).length")) record('it saved something by itself');
        await shoot('wayfarer-road');
        return true;
    }],
    ['the four cameras, a drag to look round, and the keys: V steps and saves, T and X too, N goes on down the road', async () => {
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear' }, '&seed=7')) return record('not ready');
        const where = () => evaluate('(m => ({ ...JSON.parse(JSON.stringify(m.debugState())), x: m.standing.x, z2: m.standing.z }))(WP.stage.manager)');
        const run = key => evaluate(`WP.entry('wayfarer').keys.find(k => k.keys.includes('${key}')).run(WP.stage.manager, {})`);
        const away = s => Math.hypot(s.cam.x - s.x, s.cam.z - s.z2);
        const a = await where();
        if (a.camera !== 'follow' || away(a) < 3.5 || away(a) > 9 || !a.feet || a.feet[1] < 400 || a.feet[1] > 800) record(`behind the traveller: ${away(a).toFixed(1)} m, feet at ${a.feet}`);
        // A drag turns the view; nothing is saved by looking.
        await drag([[900, 400], [760, 400], [620, 410], [480, 410]], 60);
        const turned = await evaluate('WP.stage.manager.glance.yaw');
        if (!(turned < -0.5)) record(`a drag across the screen turned the view ${turned} rad`);
        if (await evaluate("localStorage.getItem('wp:wayfarer')") !== JSON.stringify({ configVersion: 2, time: 'day', weather: 'clear' })) record('looking round saved something');
        const said = [await run('v')];
        await sleep(1500);
        const o = await where();
        if (o.camera !== 'orbit' || !o.orbit.open || !(o.clear > 0.4) || !o.feet || Math.abs(away(o) - 8 * Math.cos(18 * Math.PI / 180)) > 1.5) record(`orbit: ${JSON.stringify({ camera: o.camera, orbit: o.orbit, away: away(o) })}`);
        said.push(await run('v'));
        await sleep(1500);
        const b = await where();
        if (b.camera !== 'first' || away(b) > 0.6 || b.moving > a.moving - 300) record(`through their eyes: ${away(b).toFixed(2)} m away, ${b.moving} vertices moving (${a.moving} with the traveller drawn)`);
        said.push(await run('v'));
        await sleep(1500);
        const c = await where();
        if (c.camera !== 'drift' || !(c.clear > 0.4)) record(`cinematic: ${JSON.stringify({ camera: c.camera, clear: c.clear })}`);
        // The next shot: the veil dips and the camera is somewhere else.
        await evaluate('WP.stage.manager.shot.t = 999');
        if (!await waitFor(() => evaluate('WP.stage.manager.shot.index === 1'), 15000)) record('the cinematic camera never cut');
        await sleep(1500);
        const d = await where();
        if (Math.hypot(d.cam.x - c.cam.x, d.cam.y - c.cam.y, d.cam.z - c.cam.z) < 3 || !(d.clear > 0.4)) record(`the cut left the camera where it was: ${JSON.stringify(d.cam)}`);
        if (!/Orbit/.test(said[0]) || !/eyes/.test(said[1]) || !/Cinematic/.test(said[2])) record(`V said ${JSON.stringify(said)}`);
        const t = await run('t'), x = await run('x'), n = await run('n');
        // The new land is built a few milliseconds a frame and swapped in whole: wait until the land in use is the
        // land about the traveller, however slow the frames are. (The queue itself proves nothing: a change of
        // quality or the next square along fills it again, with the old land drawn meanwhile.)
        const whole = "(() => { const m = WP.stage.manager, me = WayLogic.standing(m.journey, m.world), h = m.active.hole; return !!h && me.x >= h[0] && me.z >= h[1] && me.x < h[2] && me.z < h[3]; })()";
        if (!await waitFor(() => evaluate(whole), 30000)) record('N: the land about the traveller was never whole');
        const after = await where(), saved = await evaluate("JSON.parse(localStorage.getItem('wp:wayfarer'))");
        if (saved.camera !== 'drift' || saved.time !== 'dusk' || saved.weather !== 'fair') record(`the keys saved ${JSON.stringify(saved)}`);
        if (!/dusk/.test(t) || !/fair/.test(x) || !/^On to /.test(n)) record(`the keys said ${JSON.stringify([t, x, n])}`);
        if (!(after.z > d.z + 60) || after.near < 25 || Math.abs(after.y - after.ground) > 0.01) record(`N: from ${d.z.toFixed(0)} to ${after.z.toFixed(0)}, ${after.near} squares`);
        await shoot('wayfarer-cinematic');
        return true;
    }],
    ['night lights the lanterns and the stars, and is darker than noon; rain falls, and snow where it is cold', async () => {
        // Into the nearest town, where the windows are.
        const toTown = "(m => { let l = m.world.leg(Math.floor(m.journey.z / 360)); while (l.place !== 'village') l = m.world.leg(l.i + 1); m.journey.z = l.zc - 30; m.party.forEach(p => { p.x = null; }); m.stream(true); m.snap = true; })(WP.stage.manager)";
        const state = () => evaluate('(m => ({ ...JSON.parse(JSON.stringify(m.debugState())), tint: m.scene.fallTint, size: m.scene.dropSize, cold: m.cold, wetGround: m.scene.wet }))(WP.stage.manager)');
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear', towns: 1.6 }, '&seed=7')) return record('midday: not ready');
        await evaluate(toTown);
        await sleep(2500);
        const day = await evaluate(AVERAGE), noon = await state();
        if (noon.lit !== 0 || noon.stars !== 0 || noon.fall > 0.1) record(`midday: ${JSON.stringify({ lit: noon.lit, stars: noon.stars, fall: noon.fall })}`);
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'night', weather: 'clear', towns: 1.6 }, '&seed=7')) return record('night: not ready');
        await evaluate(toTown);
        await sleep(2500);
        const night = await evaluate(AVERAGE), n = await state();
        if (n.lit < 0.95 || n.stars < 0.9 || n.glows < 12 || n.lamps < 2) record(`night: ${JSON.stringify({ lit: n.lit, stars: n.stars, glows: n.glows, lamps: n.lamps })}`);
        if (night.reduce((a, b) => a + b) > day.reduce((a, b) => a + b) * 0.75) record(`night ${night} is hardly darker than midday ${day}`);
        await shoot('wayfarer-night');
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'rain', season: 'summer' }, '&seed=7')) return record('rain: not ready');
        await sleep(1500);
        const r = await state();
        if (r.wet < 0.7 || r.cloud < 0.95 || r.fall < 0.5) record(`rain: ${JSON.stringify({ wet: r.wet, cloud: r.cloud, fall: r.fall })}`);
        if (r.cold < 0.5 ? (r.size > 0.03 || r.wetGround < 0.5) : (r.size < 0.03 || r.wetGround > 0.5)) record(`what falls where it is ${r.cold < 0.5 ? 'warm' : 'cold'}: ${JSON.stringify({ size: r.size, wet: r.wetGround })}`);
        await shoot('wayfarer-rain');
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'rain', season: 'winter' }, '&seed=7')) return record('snow: not ready');
        await sleep(1500);
        const w = await state();
        if (w.cold !== 1 || w.size < 0.03 || w.wetGround > 0.01 || w.fall < 0.4) record(`winter rain is not snow: ${JSON.stringify({ cold: w.cold, size: w.size, wet: w.wetGround, fall: w.fall })}`);
        return true;
    }],
    ['orbit: a drag turns the camera about the traveller and it stays and is saved; the wheel moves it in and out; overhead and in the grass; in clear air in a town', async () => {
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear', camera: 'orbit', rests: false }, '&seed=7')) return record('not ready');
        const state = () => evaluate('(m => ({ ...JSON.parse(JSON.stringify(m.debugState())), x: m.standing.x, z2: m.standing.z, h: m.world.heading(m.journey.z), held: m.orbit.held }))(WP.stage.manager)');
        const saved = () => evaluate("JSON.parse(localStorage.getItem('wp:wayfarer'))");
        const a = await state();
        if (a.camera !== 'orbit' || Math.abs(a.orbit.az - 35 * Math.PI / 180) > 1e-6 || Math.abs(a.orbit.el - 18 * Math.PI / 180) > 1e-6 || a.orbit.dist !== 8 || !a.orbit.open) record(`it starts at ${JSON.stringify(a.orbit)}`);
        // Behind and to their right: the camera's side of the traveller is the right hand.
        const side = s => (s.cam.x - s.x) * Math.cos(s.h) - (s.cam.z - s.z2) * Math.sin(s.h);
        if (!(side(a) > 2) || !a.feet || !a.head || a.head[1] > a.feet[1]) record(`at 35°: ${side(a).toFixed(1)} m to the right, feet ${a.feet}, head ${a.head}`);
        // Drag left and down: round to the front, and up.
        await drag([[900, 300], [760, 340], [620, 380], [480, 420], [340, 460]], 60);
        await sleep(600);
        const size = await evaluate('[innerWidth, innerHeight]');
        const b = await state(), want = { az: 35 * Math.PI / 180 + 560 / size[0] * Math.PI * 2 * 0.6, el: 18 * Math.PI / 180 + 160 / size[1] * Math.PI * 0.62 };
        if (Math.abs(b.orbit.az - want.az) > 0.02 || Math.abs(b.orbit.el - want.el) > 0.02 || b.held) record(`the drag left it at ${JSON.stringify(b.orbit)}, not ${JSON.stringify(want)}`);
        await sleep(5000);
        const c = await state(), kept = await saved();
        if (c.orbit.az !== b.orbit.az || c.orbit.el !== b.orbit.el) record(`it did not stay: ${JSON.stringify(c.orbit)}`);
        if (!kept || kept.orbitAzimuth !== Math.round(b.orbit.az * 180 / Math.PI) || kept.orbitElevation !== Math.round(b.orbit.el * 180 / Math.PI) || kept.camera !== 'orbit') record(`the drag saved ${JSON.stringify(kept)}`);
        // The wheel: out, and it is saved on the slider's half-metre steps.
        await evaluate("document.dispatchEvent(new WheelEvent('wheel', { deltaY: 240 })); document.dispatchEvent(new WheelEvent('wheel', { deltaY: 240 }))");
        await sleep(2500);
        const d = await state(), far = await saved();
        if (!(d.orbit.dist > 12) || far.orbitDistance !== Math.round(d.orbit.dist * 2) / 2) record(`the wheel: ${d.orbit.dist} m, saved ${far.orbitDistance}`);
        // From the panel: straight overhead, then down in the grass in front; turning, it turns.
        const apply = more => evaluate(`(m => m.applySettings({ ...m.config, ...${JSON.stringify(more)} }))(WP.stage.manager)`);
        await apply({ orbitElevation: 90, orbitDistance: 30, orbitAzimuth: 0 });
        await sleep(1500);
        const top = await state();
        if (Math.abs(top.cam.pitch + Math.PI / 2) > 0.02 || !(top.cam.y - top.y > 4 && top.cam.y - top.y < 31.6) || !top.feet || Math.abs(top.feet[0] - size[0] / 2) > 60 || Math.abs(top.feet[1] - size[1] / 2) > 80) record(`overhead: ${JSON.stringify({ pitch: top.cam.pitch, up: top.cam.y - top.y, feet: top.feet })}`);
        await shoot('wayfarer-orbit-overhead');
        await apply({ orbitElevation: 2, orbitDistance: 6, orbitAzimuth: 180 });
        await sleep(1500);
        const low = await state();
        if (!(low.clear > 0.4) || !low.orbit.open || !(low.cam.y - low.y < 2.2) || !low.head) record(`in the grass: ${JSON.stringify({ clear: low.clear, up: low.cam.y - low.y, open: low.orbit.open })}`);
        await shoot('wayfarer-orbit-front');
        await apply({ orbitMode: 'turning' });
        await evaluate('WP.stage.manager.orbit.idle = 99');
        await sleep(2500);
        const spun = await state();
        if (!(Math.abs(spun.orbit.az - low.orbit.az) > 0.01)) record(`turning, it stood still at ${spun.orbit.az}`);
        // In a town, at every bearing: never inside a house.
        await apply({ orbitMode: 'fixed', orbitElevation: 12, orbitDistance: 25 });
        await evaluate("(m => { let l = m.world.leg(Math.floor(m.journey.z / 360)); while (l.place !== 'village') l = m.world.leg(l.i + 1); m.journey.z = l.zc - 20; m.party.forEach(p => { p.x = null; }); m.stream(true); m.snap = true; })(WP.stage.manager)");
        for (const az of [0, 90, 180, -90]) {
            await apply({ orbitAzimuth: az });
            await sleep(1200);
            const t = await state();
            if (!t.orbit.open || !(t.clear > 0.4) || t.orbit.reach > 25.01) record(`in the village at ${az}°: ${JSON.stringify({ open: t.orbit.open, clear: t.clear, reach: t.orbit.reach })}`);
            if (az === 90) await shoot('wayfarer-orbit-village');
        }
        return true;
    }],
    ['a company of six, each in its place; nobody; the barbarian with her brand after dark; the druid changes shape and back; the rogue goes unseen and returns', async () => {
        const six = ['moofy', 'hound', 'pony', 'raven', 'ibbie', 'lantern'];
        // (No wildlife: its animals are drawn with the traveller and company, and would swamp the counts below.)
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear', companionPick: 'choose', companionChoice: six, rests: false, craft: 'never', wildlife: 'none' }, '&seed=7')) return record('not ready');
        const state = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
        const apply = more => evaluate(`(m => m.applySettings({ ...m.config, ...${JSON.stringify(more)} }))(WP.stage.manager)`);
        const run = () => evaluate("WP.entry('wayfarer').keys.find(k => k.keys.includes('g')).run(WP.stage.manager, {})");
        const first = await state();
        if (first.party.map(p => p.id).join() !== six.join() || !first.companion) record(`the company on frame one: ${JSON.stringify(first.party.map(p => p.id))}`);
        await sleep(4000);
        const a = await state(), walkers = a.party.filter(p => p.alt < 0.5 && p.riding < 0.5);
        let closest = 9;
        for (const p of walkers) for (const q of walkers) if (p !== q) closest = Math.min(closest, Math.hypot(p.x - q.x, p.z - q.z));
        if (walkers.length < 3 || closest < 0.3) record(`${walkers.length} on foot, two of them ${closest.toFixed(2)} m apart`);
        if (!(a.party[3].alt > 1.5) || !(a.party[4].riding > 0.9) || !(a.party[5].alt > 1)) record(`the raven at ${a.party[3].alt} m, Ibbie riding ${a.party[4].riding}, the lantern at ${a.party[5].alt} m`);
        if (a.moving < 8000) record(`only ${a.moving} vertices of traveller and company`);
        await shoot('wayfarer-company');
        await apply({ companionPick: 'surprise', companions: 0 });
        await sleep(800);
        // (They turn back down the road; once they are well behind, they are gone.)
        const home = await evaluate('WP.stage.manager.leavers.length');
        if (!(home >= 4)) record(`${home} of the six are on their way home`);
        if (!await waitFor(() => evaluate('WP.stage.manager.leavers.length === 0'), 40000)) record('those sent home are still here');
        const alone = await state();
        if (alone.party.length || alone.moving > a.moving - 5000) record(`alone: ${alone.party.length} companions, ${alone.moving} vertices`);
        // Left to chance again: three, one of the named cats at their head.
        await apply({ companions: 3, companionPick: 'surprise' });
        const led = await state();
        if (led.party.length !== 3 || !['moofy', 'butters', 'waffles', 'ras', 'ibbie', 'maus', 'turkey', 'harry', 'kittytoes'].includes(led.party[0].id)) record(`surprise: ${JSON.stringify(led.party.map(p => p.id))}`);
        // (Alone again for what follows: the traveller's own figure is what is counted.)
        await apply({ companions: 0 });
        if (!await waitFor(() => evaluate('WP.stage.manager.leavers.length === 0'), 40000)) record('those sent home are still here');
        // The barbarian: no cloak and no staff, and a brand in her hand after dark.
        await apply({ traveller: 'barbarian', time: 'night' });
        if (!await waitFor(() => evaluate('WP.stage.manager.light.lit > 0.9'), 30000)) record('night never fell');
        await sleep(1500);
        const barb = await state();
        if (barb.traveller !== 'barbarian' || barb.lamps < 1 || barb.moving < 8000 || await evaluate('!!WayActors.LOOKS.barbarian.cloak || WayActors.LOOKS.barbarian.hand === "crook"')) record(`the barbarian: ${JSON.stringify({ lamps: barb.lamps, moving: barb.moving })}`);
        await shoot('wayfarer-barbarian-night');
        // The druid: another shape at the key, and her own again at the next.
        await apply({ traveller: 'druid', time: 'day' });
        const said = [await run()];
        if (!await waitFor(() => evaluate("WP.stage.manager.shift.form !== 'self'"), 40000)) record('the druid never changed shape');
        const beast = await state();
        if (!['bear', 'owlbeast', 'panther'].includes(beast.form) || beast.change !== 1 || beast.moving < 2000) record(`changed: ${JSON.stringify({ form: beast.form, change: beast.change, moving: beast.moving })}`);
        await shoot('wayfarer-druid-changed');
        said.push(await run());
        if (!await waitFor(() => evaluate("WP.stage.manager.shift.form === 'self' && WP.stage.manager.shift.change === 1"), 40000)) record('the druid never changed back');
        if (!/another shape/.test(said[0]) || !/own shape/.test(said[1])) record(`G said ${JSON.stringify(said)}`);
        // The rogue: a shimmer at the key (drawn apart, see-through), and back.
        await apply({ traveller: 'rogue' });
        said.push(await run());
        if (!await waitFor(() => evaluate('WP.stage.manager.stealth.hidden === 1'), 30000)) record('the rogue never went unseen');
        await sleep(500);
        const unseen = await state();
        if (!(unseen.ghost[0] > 6000) || unseen.moving > 3000) record(`unseen: ${JSON.stringify({ ghost: unseen.ghost, moving: unseen.moving })}`);
        await shoot('wayfarer-rogue-unseen');
        said.push(await run());
        if (!await waitFor(() => evaluate('WP.stage.manager.stealth.hidden === 0'), 30000)) record('the rogue never came back');
        const back = await state();
        if (back.ghost[0] || back.moving < 6000) record(`back: ${JSON.stringify({ ghost: back.ghost, moving: back.moving })}`);
        if (!/Into the shadows/.test(said[2]) || !/Out of the shadows/.test(said[3])) record(`G said ${JSON.stringify(said)}`);
        if (await evaluate("JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith('wp:wayfarer') && k !== 'wp:wayfarer' && k !== 'wp:wayfarer:gpu'))") !== '[]') record('it stored something of its own');
        return true;
    }],
    ['a grand city: built whole about the gate and the square, the camera in clear air at every bearing, its lights carried a long way down the road at night', async () => {
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear', camera: 'orbit', orbitElevation: 14, orbitDistance: 30, rests: false, towns: 1.6 }, '&seed=7')) return record('not ready');
        const state = () => evaluate('(m => ({ ...JSON.parse(JSON.stringify(m.debugState())), dz: m.world.at(m.journey.z).dz, beacons: m.active.far.reduce((n, sq) => n + sq.beacons.length, 0), side: m.world.at(m.journey.z).near.side }))(WP.stage.manager)');
        const apply = more => evaluate(`(m => m.applySettings({ ...m.config, ...${JSON.stringify(more)} }))(WP.stage.manager)`);
        const go = dz => evaluate(`(m => { let l = m.world.leg(Math.floor(m.journey.z / 360)); while (!l.grand) l = m.world.leg(l.i + 1); m.journey.z = l.zc + ${dz}; m.journey.mode = 'walk'; m.party.forEach(p => { p.x = null; }); m.traffic.length = 0; m.stream(true); m.snap = true; })(WP.stage.manager)`);
        await go(-142 - 34);
        await sleep(2500);
        const gate = await state();
        if (!gate.grand || gate.place !== 'city' || gate.near < 25 || gate.far < 25 || Math.abs(gate.y - gate.ground) > 0.01) record(`before the gate: ${JSON.stringify({ grand: gate.grand, place: gate.place, near: gate.near, queue: gate.queue })}`);
        if (gate.drawn.triangles < 30000 || gate.drawn.triangles > 600000) record(`drawn before the gate: ${JSON.stringify(gate.drawn)}`);
        await shoot('wayfarer-grand-gate');
        await go(4);
        for (const az of [0, 90, 180, -90, 35]) {
            await apply({ orbitAzimuth: az });
            await sleep(1500);
            const t = await state();
            if (!t.grand || !t.orbit.open || !(t.clear > 0.4)) record(`in the market square at ${az}°: ${JSON.stringify({ open: t.orbit.open, clear: t.clear, reach: t.orbit.reach })}`);
            if (t.actors < 8) record(`only ${t.actors} people in the square`);
            if (az === 35) await shoot('wayfarer-grand-square');
        }
        // On the drawbridge: feet on its deck, over the water.
        await go(-142 - 11);
        await sleep(1200);
        const bridge = await evaluate('(m => ({ y: m.standing.y, water: m.world.water(m.standing.x, m.standing.z), ground: m.world.ground(m.standing.x, m.standing.z) }))(WP.stage.manager)');
        if (!(bridge.y > bridge.water + 2) || !(bridge.ground < bridge.water - 0.8)) record(`on the drawbridge: ${JSON.stringify(bridge)}`);
        // From down the road after dark: the far squares keep its lights.
        await apply({ time: 'night', camera: 'follow' });
        await go(-142 - 420);
        if (!await waitFor(() => evaluate('WP.stage.manager.light.lit > 0.9'), 30000)) record('night never fell');
        await sleep(2000);
        const dark = await state();
        if (dark.beacons < 4 || dark.glows < 6) record(`from down the road at night: ${dark.beacons} lights kept, ${dark.glows} glows drawn`);
        await shoot('wayfarer-grand-night');
        return true;
    }],
    ['the country: only the deep forest when it alone is ticked, leaves falling in its autumn; another choice changes the land where she stands and the walk goes on; the air never steps', async () => {
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear', season: 'autumn', biomePick: 'choose', biomeChoice: ['deepwood'], rests: false }, '&seed=7')) return record('not ready');
        const state = () => evaluate('(m => ({ ...JSON.parse(JSON.stringify(m.debugState())), legs: [0, 1, 2, 3, 4, 5].map(k => m.world.leg(Math.floor(m.journey.z / 360) + k).biome), air: m.world.air(m.journey.z) }))(WP.stage.manager)');
        await sleep(2500);
        const a = await state();
        if (a.countries.join() !== 'deepwood' || a.legs.some(b => b !== 'deepwood') || a.biome !== 'deepwood') record(`the deep forest alone: ${JSON.stringify({ countries: a.countries, legs: a.legs })}`);
        if (!(a.fall > 0.05) || !(a.leafy > 1.5) || !(a.tint[0] > a.tint[2] * 2) || a.wet > 0.05) record(`autumn in the deep forest: ${JSON.stringify({ fall: a.fall, leafy: a.leafy, tint: a.tint })}`);
        if (a.drawn.triangles < 30000) record(`drawn: ${JSON.stringify(a.drawn)}`);
        await shoot('wayfarer-deep-forest-autumn');
        // Its boughs meet over the road; a camera above sees the traveller through them, and the one behind needs no such thing.
        const roof = await evaluate("(m => { const w = m.world, z = m.journey.z, cz = Math.floor(z / 64), cx = Math.floor(w.roadX(z) / 64); let n = 0; for (const dz of [-1, 0, 1]) for (const dx of [-1, 0, 1]) n += w.scatter(cx + dx, cz + dz).filter(it => it.k === 'bough').length; const follow = m.scene.cut[3]; m.config.camera = 'orbit'; m.orbit = WayLogic.orbitStart(0.3, 1.4, 24); return new Promise(done => setTimeout(() => { const s = m.debugState(); done({ n, follow, orbit: m.scene.cut[3], above: m.view.y - m.standing.y, drawn: s.drawn.triangles }); m.config.camera = 'follow'; }, 1200)); })(WP.stage.manager)");
        if (!(roof.n >= 20) || roof.follow !== 0 || roof.orbit !== 5 || !(roof.above > 2.5) || roof.drawn < 30000) record(`the roof over the road: ${JSON.stringify(roof)}`);
        await sleep(600);
        // Summer: nothing falls but what the wind takes.
        await evaluate("(m => m.applySettings({ ...m.config, season: 'summer' }))(WP.stage.manager)");
        await sleep(1500);
        const green = await state();
        if (green.fall > 0.01) record(`leaves fall in summer: ${green.fall}`);
        // Another country, live: the same place on the road, the walk unbroken.
        await evaluate("(m => m.applySettings({ ...m.config, biomePick: 'open' }))(WP.stage.manager)");
        await sleep(1500);
        const b = await state();
        if (b.countries.join() !== 'meadow,farm,moor' || b.legs.some(x => !b.countries.includes(x)) || !(b.distance >= a.distance) || Math.abs(b.z - a.z) > 40 || b.near < 25 || Math.abs(b.y - b.ground) > 0.01) record(`open country: ${JSON.stringify({ countries: b.countries, legs: b.legs, z: [a.z, b.z], near: b.near })}`);
        // None ticked is the whole world.
        await evaluate("(m => m.applySettings({ ...m.config, biomePick: 'choose', biomeChoice: [] }))(WP.stage.manager)");
        const all = await state();
        if (all.countries.length !== 9) record(`none ticked: ${all.countries}`);
        // Across a border between two countries the air's weights change by little from one frame's worth of road to the next.
        const steps = await evaluate("(m => { const w = m.world; let z = m.journey.z; while (w.at(z).a.biome === w.at(z).b.biome || w.at(z).g < 0.2) z += 10; let worst = 0, before = w.air(z); for (let k = 0; k < 400; k++) { z += 0.5; const now = w.air(z); for (const key of ['mist', 'leafy', 'grove', 'cover']) worst = Math.max(worst, Math.abs(now[key] - before[key])); before = now; } return worst; })(WP.stage.manager)");
        if (!(steps < 0.02)) record(`the air steps by ${steps} in half a metre at a border`);
        return true;
    }],
    ['in the player, dragging the orbit (turning or fixed) and pressing its keys change the camera and nothing else: the same world, place, company and hour, and the stage is not rebuilt', async () => {
        for (const orbitMode of ['turning', 'fixed']) {
            await fresh(`${WEB}/index.html?w=wayfarer&tier=low`, { 'wp:wayfarer': { configVersion: 2, camera: 'orbit', orbitMode, rests: false } });
            if (!await waitFor(() => inStage('WP.stage?.ready'), 20000)) return record('never ready');
            await sleep(500);
            // (A mark on the stage's own window: a stage that was rebuilt has lost it.)
            const state = () => waitFor(() => inStage("(m => { if (!m || !m.journey || !WP.stage.ready) return null; window.wayMark = window.wayMark || 1 + Math.random(); const j = m.journey, w = m.world, cz = Math.floor(j.z / 64); return { mark: window.wayMark, seed: w.seed, z: j.z, distance: j.distance, biome: w.leg(Math.floor(j.z / 360)).biome, countries: w.biomes.join(), squares: [...m.near.keys()].sort().slice(0, 6).join(';'), row: [0, 1, 2].map(k => Math.floor(w.roadX((cz + k) * 64) / 64)).join(), party: m.party.map(p => p.kind.id).join(), day: m.day, weather: m.config.weather, az: m.orbit.az, saved: localStorage.getItem('wp:wayfarer') }; })(WP.stage?.manager)"), 20000);
            const a = await state();
            if (!a || !a.seed) return record(`no state: ${JSON.stringify(a)}`);
            let before = a, turned = 0, saves = 0;
            const same = (now, what) => {
                if (now.mark !== a.mark) return record(`${orbitMode}, ${what}: the stage was rebuilt`);
                if (now.seed !== a.seed || now.countries !== a.countries || now.party !== a.party || now.weather !== a.weather) record(`${orbitMode}, ${what}: ${JSON.stringify({ seed: [a.seed, now.seed], party: [a.party, now.party] })}`);
                if (!(now.z >= before.z) || now.z - before.z > 30 || !(now.distance >= before.distance) || Math.abs(now.day - before.day) > 0.01) record(`${orbitMode}, ${what}: the walk went from ${before.z.toFixed(1)} to ${now.z.toFixed(1)}, the day from ${before.day} to ${now.day}`);
            };
            for (let k = 0; k < 5; k++) {
                const y = 300 + 30 * k, from = k % 2 ? 300 : 900, by = (k % 2 ? 1 : -1) * (130 + 70 * k);
                await drag([[from, y], [from + by * 0.25, y + 5], [from + by * 0.5, y + 10], [from + by * 0.75, y + 15], [from + by, y + 20]], 40);
                // Long enough for the orbit to be saved (0.6 s after the hand is off it) and for a rebuild, were one to follow (0.4 s more).
                await sleep(2200);
                const now = await state();
                if (!now || !now.seed) return record(`${orbitMode}, drag ${k + 1}: no state (${JSON.stringify(now)})`);
                same(now, `drag ${k + 1}`);
                if (Math.abs(now.az - before.az) > 0.2) turned++;
                if (now.saved !== before.saved) saves++;
                before = now;
            }
            if (turned < 4 || saves < 3) record(`${orbitMode}: ${turned} of 5 drags turned the camera, ${saves} were saved`);
            // The keys that save a setting from the stage: the hour and the weather change, and nothing else.
            await press('t');
            await sleep(1500);
            const keyed = await state();
            if (!keyed || keyed.mark !== a.mark || keyed.seed !== a.seed || keyed.party !== a.party || !(keyed.z >= before.z) || keyed.z - before.z > 30) record(`${orbitMode}, T: ${JSON.stringify(keyed && { mark: [a.mark, keyed.mark], seed: [a.seed, keyed.seed], z: [before.z, keyed.z] })}`);
            if (keyed && keyed.saved === before.saved) record(`${orbitMode}: T saved nothing`);
        }
        // Settings changed from another page still reach it: that is a rebuild, and is meant to be.
        const mark = await inStage('window.wayMark');
        await evaluate(`window.dispatchEvent(new StorageEvent('storage', { key: 'wp:wayfarer', newValue: '{"configVersion":1,"camera":"follow"}', storageArea: localStorage }))`);
        await sleep(2500);
        if (!await waitFor(() => inStage('WP.stage?.ready'), 20000)) return record('never ready after a change from elsewhere');
        if (await inStage('window.wayMark') === mark) record('a change from another page did not rebuild the stage');
        return true;
    }],
    ['in the panel the company is one choice: surprise me (and how many, 0 to 12) or chips for everybody, where whoever is ticked walks, in the order ticked, the first twelve; each change shows on the road at once and the walk goes on', async () => {
        await fresh(`${WEB}/index.html?w=wayfarer&tier=low&panel=open`, { 'wp:wayfarer': { configVersion: 2, rests: false, campfire: false } });
        if (!await waitFor(() => inStage('WP.stage?.ready'), 20000)) return record('never ready');
        if (!await waitFor(() => evaluate(`!!document.querySelector('#panel [data-key=companions] input')`), 5000)) return record('no panel');
        const walking = () => inStage("(m => { window.wayMark = window.wayMark || 1 + Math.random(); return { mark: window.wayMark, seed: m.world.seed, z: m.journey.z, ids: m.party.map(p => p.id), groups: m.party.map(p => p.kind.group), leaving: m.leavers.map(p => p.id), behind: m.party.map(p => p.x === null ? null : Math.round((m.journey.z - p.z) * 10) / 10) }; })(WP.stage.manager)");
        const select = (key, value) => evaluate(`(s => { s.selectedIndex = s.options_.findIndex(o => o[0] === ${JSON.stringify(value)}); s.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('#panel [data-key=${key}] select'))`);
        const range = (key, value) => evaluate(`(i => { i.value = ${value}; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })(document.querySelector('#panel [data-key=${key}] input'))`);
        // (The chips are in five rows, one for each kind: the chip is found by what it says.)
        const chip = id => evaluate(`(() => { const label = WP.schemaOf('wayfarer').filter(c => c.key === 'companionChoice').flatMap(c => c.options).find(o => o[0] === ${JSON.stringify(id)})[1]; [...document.querySelectorAll('#panel [data-key=companionChoice] .chip')].find(c => c.textContent === label).click(); })()`);
        const shown = selector => evaluate(`(row => !!row && !row.hidden && row.offsetParent !== null)(document.querySelector('#panel ${selector}'))`);
        const status = () => evaluate(`(document.querySelector('#panel .setting-status[data-name=company]') || {}).textContent`);
        const first = await walking();
        let before = first;
        const after = async (what, check) => {
            await sleep(700);
            const now = await walking();
            if (!now || now.mark !== first.mark || now.seed !== first.seed) return record(`${what}: the stage or the world was rebuilt`), now;
            if (!(now.z >= before.z) || now.z - before.z > 30) record(`${what}: the walk went from ${before.z.toFixed(1)} to ${now.z.toFixed(1)}`);
            const wrong = check(now);
            if (wrong) record(`${what}: ${wrong} (${now.ids.join()})`);
            before = now;
            return now;
        };
        const controls = await evaluate(`[...document.querySelectorAll('#panel [data-key^=companion]')].map(row => row.dataset.key + (row.hidden ? ' hidden' : '')).join()`);
        if (controls !== 'companionPick,companions,companionChoice hidden,companionChoice hidden,companionChoice hidden,companionChoice hidden,companionChoice hidden') record(`the company's controls: ${controls}`);
        if (first.ids.length !== 3 || first.groups[0] !== 'cats') record(`it sets off with ${first.ids.join()}`);
        // Surprise me, and how many: those already walking stay, the rest come from behind or turn back.
        await range('companions', 6);
        const six = await after('six', n => n.ids.length !== 6 && 'not six');
        if (six && (six.ids.slice(0, 3).join() !== first.ids.join() || !(six.behind[5] > 2.5))) record(`six: the first three stay and the rest come from behind: ${six.ids.join()} at ${six.behind.join()}`);
        await range('companions', 12);
        await after('twelve', n => (n.ids.length !== 12 || new Set(n.ids).size !== 12) && 'not twelve different ones');
        await range('companions', 0);
        await after('none', n => (n.ids.length !== 0 && 'somebody still walks') || (n.leaving.length < 6 && `only ${n.leaving.length} are on their way home`));
        await range('companions', 4);
        const lucky = await after('four', n => n.ids.length !== 4 && 'not four');
        // I will choose: the three ticked from the start, whatever the count says; the count is put away and the chips come out.
        await select('companionPick', 'choose');
        await after('chosen', n => n.ids.join() !== 'moofy,hound,raven' && 'not the three ticked');
        if (await shown('[data-key=companions]') || !await shown('[data-key=companionChoice]')) record('choosing by hand should show the chips and put the count away');
        if (!/^3 walk with you/.test(await status())) record(`the panel says "${await status()}" of three`);
        for (const id of ['butters', 'fox', 'ras', 'snail']) await chip(id);
        await after('seven ticked', n => n.ids.join() !== 'moofy,hound,raven,butters,fox,ras,snail' && 'not the seven ticked, in the order ticked');
        await chip('hound');
        await after('one unticked', n => (n.ids.join() !== 'moofy,raven,butters,fox,ras,snail' && 'not the six left') || (!n.leaving.includes('hound') && 'the hound is not on its way home'));
        for (const id of ['maus', 'turkey', 'harry', 'kittytoes', 'cat', 'dog', 'hound', 'sheepdog']) await chip(id);
        await after('fourteen ticked', n => n.ids.join() !== 'moofy,raven,butters,fox,ras,snail,maus,turkey,harry,kittytoes,cat,dog' && 'not the first twelve ticked');
        if (!/^14 ticked: the first 12 walk/.test(await status())) record(`the panel says "${await status()}" of fourteen`);
        for (const id of ['moofy', 'raven', 'butters', 'fox', 'ras', 'snail', 'maus', 'turkey', 'harry', 'kittytoes', 'cat', 'dog', 'hound', 'sheepdog']) await chip(id);
        await after('none ticked', n => n.ids.length !== 0 && 'somebody still walks');
        if (!/walking alone/.test(await status())) record(`the panel says "${await status()}" of nobody`);
        await chip('snail');
        await after('a snail', n => n.ids.join() !== 'snail' && 'no snail');
        // Surprise again is the world's own company again: the same four.
        await select('companionPick', 'surprise');
        await after('surprise again', n => n.ids.join() !== lucky.ids.join() && `it was ${lucky.ids.join()}`);
        if (await shown('[data-key=companionChoice]') || !await shown('[data-key=companions]')) record('surprise should put the chips away and show the count');
        // Nobody who came is left behind, and nobody stays who was sent home.
        await sleep(9000);
        const settled = await walking();
        if (settled.behind.some(b => !(Math.abs(b) < 20))) record(`left behind: ${settled.behind.join()}`);
        if (settled.leaving.length) record(`still here: ${settled.leaving.join()}`);
        return true;
    }],
    ['wildlife: abundant by default, fewer at some, more at plenty and teeming, nobody at none (the herds too), each country its own, all of them off the road; the setting changes who is about and nothing else', async () => {
        if (!await stageWith('wayfarer', { configVersion: 2, time: 'day', weather: 'clear', rests: false, biomePick: 'choose', biomeChoice: ['forest', 'meadow'] }, '&seed=7')) return record('not ready');
        await sleep(1200);
        const fresh = await evaluate('WP.stage.manager.debugState().wild');
        if (fresh.level !== 'abundant') record(`the default is ${fresh.level}`);
        await evaluate(`(m => m.applySettings({ ...m.config, wildlife: 'some' }))(WP.stage.manager)`);
        const state = () => evaluate("(m => { const w = m.world, s = m.debugState(), ground = m.wildParties.flat().filter(a => !a.K.swarm && (a.K.where || 'land') === 'land' && a.alt < 0.3); return { seed: w.seed, z: m.journey.z, distance: m.journey.distance, party: m.party.map(p => p.id).join(), wild: s.wild, herds: s.herds, nearest: ground.length ? Math.min(...ground.map(a => Math.abs(w.lateral(a.x, a.z)))) : null, moving: m.moving.n, triangles: s.drawn.triangles }; })(WP.stage.manager)");
        const set = level => evaluate(`(m => m.applySettings({ ...m.config, wildlife: '${level}' }))(WP.stage.manager)`);
        await sleep(1500);
        const some = await state();
        if (some.wild.level !== 'some' || !(some.wild.animals >= 8) || !(some.wild.parties >= 5)) record(`some: ${JSON.stringify(some.wild)}`);
        if (some.nearest !== null && some.nearest < 5) record(`an animal ${some.nearest.toFixed(1)} m from the middle of the road`);
        await set('plenty');
        await sleep(1200);
        const plenty = await state();
        if (!(plenty.wild.parties > some.wild.parties * 1.3) || !(plenty.wild.animals > some.wild.animals)) record(`plenty: ${plenty.wild.parties} parties and ${plenty.wild.animals} animals, against ${some.wild.parties} and ${some.wild.animals} at some`);
        if (plenty.nearest !== null && plenty.nearest < 5) record(`plenty: an animal ${plenty.nearest.toFixed(1)} m from the middle of the road`);
        await set('teeming');
        await sleep(1200);
        const teeming = await state();
        if (!(teeming.wild.parties > plenty.wild.parties * 1.5) || !(fresh.parties > plenty.wild.parties)) record(`teeming: ${teeming.wild.parties} parties, abundant ${fresh.parties}, plenty ${plenty.wild.parties}`);
        if (teeming.nearest !== null && teeming.nearest < 5) record(`teeming: an animal ${teeming.nearest.toFixed(1)} m from the middle of the road`);
        await set('plenty');
        await sleep(600);
        await shoot('wayfarer-wildlife');
        await set('few');
        await sleep(600);
        const few = await state();
        if (!(few.wild.parties < some.wild.parties) || !(few.wild.parties > 0)) record(`few: ${few.wild.parties} parties, against ${some.wild.parties} at some`);
        await set('none');
        await sleep(1200);
        const none = await state();
        if (none.wild.animals !== 0 || none.wild.parties !== 0 || none.herds !== 0 || none.wild.drawn !== 0) record(`none: ${JSON.stringify({ wild: none.wild, herds: none.herds })}`);
        if (!(none.moving < plenty.moving)) record(`none draws ${none.moving} vertices of what moves, plenty ${plenty.moving}`);
        // The walk went on through all of it: the same world, the same company, further down the same road.
        for (const [name, now, before] of [['plenty', plenty, some], ['few', few, plenty], ['none', none, few]]) if (now.seed !== some.seed || now.party !== some.party || !(now.z >= before.z) || now.z - before.z > 30 || !(now.distance >= before.distance)) record(`${name}: the walk was disturbed (${JSON.stringify({ seed: [some.seed, now.seed], z: [before.z, now.z] })})`);
        await set('some');
        await sleep(800);
        const back = await state();
        if (back.wild.parties !== some.wild.parties && Math.abs(back.z - some.z) < 1) record(`back at some: ${back.wild.parties} parties, ${some.wild.parties} before`);
        // Each country has its own, and enough kinds of them.
        const lands = await evaluate("(() => { const L = WayLogic, out = {}; for (const biome of L.BIOMES) { const w = L.world(7, { biomes: [biome] }), kinds = new Set(); let strangers = 0; for (let cz = 1700; cz < 1760; cz++) for (const g of w.wildlife(cz)) { kinds.add(g.kind); if (!L.WILDLIFE[biome].includes(g.kind) && !L.WILD_SHOW[biome].includes(g.kind) && !L.WILD_SMALL[biome].includes(g.kind) && !g.town) strangers++; } out[biome] = [kinds.size, strangers]; } return out; })()");
        for (const [biome, [kinds, strangers]] of Object.entries(lands)) if (kinds < 4 || strangers) record(`${biome}: ${kinds} kinds, ${strangers} that do not belong`);
        return true;
    }],
    ['without WebGL it walks on, painted flat: as far each second on Low as on High', async () => {
        const noGl = "(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /^webgl/.test(kind) ? null : real.call(this, kind, ...rest); }; })()";
        const { identifier } = await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: noGl });
        try {
            for (const tier of ['low', 'high']) {
                if (!await stageWith('wayfarer', { configVersion: 2, rests: false, campfire: false, time: 'day', towns: 0, life: 0 }, `&seed=7&tier=${tier}`)) return record(`${tier}: not ready without WebGL`);
                await sleep(500);
                const at = () => evaluate('(m => ({ flat: m.flat, d: m.journey.distance, t: performance.now(), n: WP.host.frames.count, y: m.standing.y, ground: m.world.surface(m.standing.x, m.standing.z) }))(WP.stage.manager)');
                const a = await at();
                await sleep(2500);
                const b = await at();
                const speed = (b.d - a.d) / ((b.t - a.t) / 1000), fps = (b.n - a.n) / ((b.t - a.t) / 1000);
                if (!b.flat) record(`${tier}: still on WebGL`);
                if (Math.abs(speed / 1.75 - 1) > 0.08) record(`${tier}: ${speed.toFixed(2)} m/s at ${fps.toFixed(0)} fps; expected 1.75`);
                if (Math.abs(b.y - b.ground) > 0.01) record(`${tier}: the traveller is ${b.y - b.ground} m off the ground`);
                if (await evaluate(DRAWN) < 20) record(`${tier}: barely drawn without WebGL`);
            }
            await shoot('wayfarer-flat');
        } finally {
            await cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
        }
        return true;
    }],
    ['a phone held upright: a wide enough view, with the traveller in it above the gesture bar', async () => {
        const viewport = { width: 412, height: 915, deviceScaleFactor: 2.625 };
        try {
            if (!await bootStage('w=wayfarer&host=android&seed=7', viewport)) return record('not ready on a phone');
            await sleep(1500);
            const g = await evaluate('(m => ({ ...JSON.parse(JSON.stringify(m.debugState())), inset: WP.host.insets.bottom }))(WP.stage.manager)');
            if (g.inset !== 48) record(`the inset is ${g.inset}`);
            if (!g.feet || !g.head || g.feet[0] < 40 || g.feet[0] > 372 || g.feet[1] > 915 - 48 - 20 || g.head[1] < 200) record(`the traveller on the screen: head ${g.head}, feet ${g.feet}`);
            if (g.tanY < Math.tan(40 * Math.PI / 180)) record(`a narrow view: tan ${g.tanY}`);
            await shoot('wayfarer-phone');
        } finally {
            await cdp.send('Emulation.clearDeviceMetricsOverride');
        }
        return true;
    }],
];
