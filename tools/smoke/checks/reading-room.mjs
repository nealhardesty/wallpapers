import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, mouse, bootStage, stageWith, resizeCheck, shoot } from '../harness.mjs';

export default [
    ['a winter morning on frame one: the hall painted as it comes, the sun\'s panes on the floor (and gone when sunbeams are off), a cat asleep in them, readers at the tables; a tap lights a table\'s lamps and nothing is painted again', async () => {
        if (!await stageWith('reading-room', { configVersion: 1 }, '&seed=7&date=2026-12-10T10:30')) return record('not ready');
        const first = await evaluate(`(m => { const T = m.scene, d = T.lit.getContext('2d', { willReadFrequently: true }).getImageData(T.pw >> 1, T.ph - 20, 4, 4).data;
                return { frames: WP.host.frames.count, lit: d[0] + d[1] + d[2], alpha: d[3], cats: m.cast.cats.length, students: m.cast.students.length, librarian: !!m.cast.librarian, owl: !!m.cast.owl, beams: m.beams.length, spots: m.spots.length, kind: m.cam.kind, tables: m.L.tables.length }; })(WP.stage.manager)`);
        if (first.frames > 12 || !(first.lit > 60) || first.alpha !== 255) record(`no picture on the first frames: ${JSON.stringify(first)}`);
        if (first.cats !== 6 || first.students < 8 || !first.librarian || !first.owl || first.tables !== 16 || first.kind !== 'wide') record(`not alive on frame one: ${JSON.stringify(first)}`);
        if (first.beams < 10 || first.spots < 4) record(`no sun in at the windows on a winter morning: ${JSON.stringify(first)}`);
        if (!await waitFor(() => evaluate('WP.stage.manager.scene.done && !WP.stage.manager.next'), 40000)) return record('the painting never finished');
        const painted = await evaluate(`(m => ({ strokes: m.scene.strokes, pass: m.scene.pass, bakes: m.bakes, patches: m.scene.groups.filter(g => g.patch).length, glows: m.scene.groups.filter(g => g.glow).length, masks: m.scene.masks.filter(Boolean).length, windows: m.scene.windows.length, shelves: m.scene.shelves.length, motes: m.motes.length, shafts: m.shafts.length }))(WP.stage.manager)`);
        if (painted.strokes < 150000 || painted.pass < 5 || painted.bakes !== 1 || painted.patches < 18 || painted.glows < 16 || painted.masks < 6 || painted.windows < 40 || painted.shelves < 30 || painted.motes < 20 || painted.shafts < 4) record(`the painting: ${JSON.stringify(painted)}`);
        // The floor in a patch of sun, with the sunbeams on and off: the sun is a light of its own; nothing is painted again.
        const spot = await evaluate(`(m => { const s = m.spots.slice().sort((a, b) => a.z - b.z).find(s => s.z > 8 && s.z < 30) || m.spots[0]; return { x: s.x, z: s.z }; })(WP.stage.manager)`);
        const floor = `(m => { const T = m.scene, cam = m.cam, s = ${JSON.stringify(spot)}, [x, y] = cam.p(s.x, 0, s.z);
                const d = T.lit.getContext('2d', { willReadFrequently: true }).getImageData(Math.round(x * T.ps) - 6, Math.round(y * T.ps) - 3, 12, 6).data; let v = 0; for (let i = 0; i < d.length; i += 4) v += d[i] + d[i + 1] + d[i + 2];
                return { v: Math.round(v / 72), x: Math.round(x), y: Math.round(y), sun: ReadingLogic.sunAt(m.beams, s.x, s.z), bakes: m.bakes, steps: m.steps }; })(WP.stage.manager)`;
        const sunny = await evaluate(floor);
        await evaluate(`(m => m.applySettings({ ...m.config, sunbeams: false }))(WP.stage.manager)`);
        await sleep(900);
        const shade = await evaluate(floor);
        if (sunny.sun !== 0 || !(sunny.v > shade.v * 1.25) || shade.bakes !== 1 || shade.steps <= sunny.steps) record(`the sun on the floor: on ${JSON.stringify(sunny)}, off ${JSON.stringify(shade)}`);
        await evaluate(`(m => m.applySettings({ ...m.config, sunbeams: true }))(WP.stage.manager)`);
        await sleep(900);
        const cats = await evaluate(`(m => m.cast.cats.map(c => ({ role: c.role, inSun: c.inSun, y: +(c.y || 0).toFixed(2), x: +c.x.toFixed(1), z: +c.z.toFixed(1) })))(WP.stage.manager)`);
        if (!cats.some(c => c.role === 'sunbeam' && c.inSun)) record(`no cat asleep in the sun: ${JSON.stringify(cats)}`);
        // A table tapped on its top: its three lamps come on (it is morning, so they were out), and only the light is stepped.
        const table = await evaluate(`(m => { const T = m.scene, h = T.hits.filter(h => h.kind === 'table').sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0)).find(h => h.x0 > 20 && h.x1 < m.W - 20 && h.y1 < m.H - 20) || T.hits.find(h => h.kind === 'table'); return { x: (h.x0 + h.x1) / 2, y: h.y0 + (h.y1 - h.y0) * 0.55, id: h.table, before: h.group.level }; })(WP.stage.manager)`);
        await mouse('mousePressed', table.x, table.y); await mouse('mouseReleased', table.x, table.y);
        await sleep(1600);
        const lamps = await evaluate(`(m => { const g = m.scene.groups.find(g => g.kind === 'table' && g.table === ${table.id}); return { level: g.level, forced: g.forced, bakes: m.bakes }; })(WP.stage.manager)`);
        if (table.before !== 0 || !(lamps.level > 0.95) || !lamps.forced || lamps.bakes !== 1) record(`a tapped table: ${JSON.stringify({ table, lamps })}`);
        console.log(`    reading-room: ${painted.strokes} strokes, ${painted.patches} patches of light, ${painted.windows} panes, ${painted.shafts} shafts and ${painted.motes} motes; the floor in the sun ${sunny.v}, without it ${shade.v}; ${cats.filter(c => c.inSun).length} cats in the sun`);
        await shoot('reading-room-morning');
        return true;
    }],
    ['at dusk the librarian goes down the hall and the lamps come on a table at a time; the rail cat\'s book falls and comes back to her; the clock strikes; the night is lamplit', async () => {
        if (!await stageWith('reading-room', { configVersion: 1, students: 0, planes: 0 }, '&seed=7&date=2026-12-10T16:40')) return record('not ready');
        await waitFor(() => evaluate('WP.stage.manager.scene.done && !WP.stage.manager.next'), 40000);
        // Send her round from the start: put every table out, and watch.
        await evaluate(`(m => { for (const g of m.scene.groups) if (g.kind === 'table') { g.lit = null; g.level = 0; g.forced = null; } const l = m.cast.librarian; l.x = 7.5; l.z = 9.2; l.state = 'desk'; l.t = 999; })(WP.stage.manager)`);
        const counts = [];
        for (let i = 0; i < 18; i++) { await sleep(1500); counts.push(await evaluate(`WP.stage.manager.scene.groups.filter(g => g.kind === 'table' && g.lit).length`)); }
        const where = await evaluate(`(m => ({ state: m.cast.librarian.state, z: +m.cast.librarian.z.toFixed(1) }))(WP.stage.manager)`);
        const rising = counts.every((n, i) => !i || n >= counts[i - 1]);
        if (!rising || counts[0] > 4 || counts[counts.length - 1] < 8 || new Set(counts).size < 4) record(`the lamps at dusk, lit in turn: ${counts.join(' ')} (${JSON.stringify(where)})`);
        await shoot('reading-room-dusk');
        // The book: pushed off the rail, it lands on the floor, and floats back up to her.
        const book = await evaluate(`(m => { const c = m.cast.cats.find(c => c.role === 'shelf'); if (!c) return null; c.book.state = 'rail'; c.book.t = 0.2; return c.book.state; })(WP.stage.manager)`);
        if (!book) return record('no cat on the gallery rail');
        const seen = new Set();
        for (let i = 0; i < 80 && !seen.has('rise'); i++) { await sleep(150); const s = await evaluate(`(m => { const b = m.cast.cats.find(c => c.role === 'shelf').book; if (b.state === 'floor') b.t = Math.min(b.t, 0.3); return b.state; })(WP.stage.manager)`); seen.add(s); }
        // (A good five seconds up; a slow machine takes longer.)
        let back = false;
        for (let i = 0; i < 120 && seen.has('rise') && !back; i++) { await sleep(150); back = await evaluate(`WP.stage.manager.cast.cats.find(c => c.role === 'shelf').book.state === 'rail'`); }
        if (!['fall', 'floor', 'rise'].every(s => seen.has(s)) || !back) record(`the book: ${[...seen].join(', ')}, ${back ? 'and back' : 'and never back on the rail'}`);
        // The clock, tapped.
        // (Its top: in December the tree stands in front of the bottom of it, and takes a tap there.)
        const clock = await evaluate(`(m => m.scene.spots.clock)(WP.stage.manager)`);
        await mouse('mousePressed', clock.x, clock.y - clock.r * 0.75); await mouse('mouseReleased', clock.x, clock.y - clock.r * 0.75);
        await sleep(200);
        if (!(await evaluate('WP.stage.manager.cast.chime') > 0)) record('the clock did not strike when tapped');
        // Night: the tables lit, the hall dark between them.
        await evaluate(`(m => m.applySettings({ ...m.config, time: 'night' }))(WP.stage.manager)`);
        await sleep(3500);
        const night = await evaluate(`(m => ({ lit: m.scene.groups.filter(g => g.kind === 'table' && g.level > 0.5).length, of: m.scene.groups.filter(g => g.kind === 'table').length, chandeliers: m.scene.groups.filter(g => g.kind === 'chandelier' && g.level > 0.5).length, dark: +m.light.dark.toFixed(2), bakes: m.bakes }))(WP.stage.manager)`);
        if (night.lit < night.of || night.chandeliers < 3 || night.dark < 0.9 || night.bakes !== 1) record(`the night: ${JSON.stringify(night)}`);
        await shoot('reading-room-night');
        console.log(`    reading-room: lamps lit in turn ${counts.join(' ')}; the book went ${[...seen].join(' → ')}; at night ${night.lit} of ${night.of} tables and ${night.chandeliers} chandeliers`);
        return true;
    }],
    ['the spine down the middle and three galleries; readers up on them; a busy hall where people walk in and out on planted feet, round the furniture, and never through each other', async () => {
        if (!await stageWith('reading-room', { configVersion: 1, students: 30, cats: 4 }, '&seed=7&date=2026-10-10T11:00')) return record('not ready');
        const hall = await evaluate(`(m => ({ spine: m.L.spine.length, cases: m.scene.groups.filter(g => g.kind === 'case').length, galleries: ReadingLogic.ROOM.gal.length, browsers: m.cast.browsers.map(b => b.y), walking: m.cast.students.filter(s => s.state !== 'seat').length, curios: m.L.things.filter(t => t.centre).map(t => t.kind).join() }))(WP.stage.manager)`);
        if (hall.spine !== 16 || hall.cases < 12 || hall.galleries !== 3 || hall.browsers.length < 3 || !hall.browsers.every(y => [6, 11.5, 17].includes(y)) || !hall.walking || !/lectern/.test(hall.curios)) record(`the hall: ${JSON.stringify(hall)}`);
        // Traffic: a few up and out, a few in, the librarian round; watch them for a while.
        await evaluate(`(m => { const c = m.cast; for (const s of c.students.filter(s => s.state === 'seat').slice(0, 6)) c.leave(s); for (let i = 0; i < 6; i++) c.addStudent(false); c.round(c.librarian, 'round'); })(WP.stage.manager)`);
        let worst = Infinity, slip = 0, moved = 0;
        for (let i = 0; i < 60; i++) {
            await sleep(120);
            const r = await evaluate(`(m => { const b = m.cast.bodies().filter(a => a.kind !== 'cat'), walk = b.filter(a => a.g && !a.g.rest); let worst = Infinity; for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) worst = Math.min(worst, Math.hypot(b[i].x - b[j].x, b[i].z - b[j].z) - b[i].r - b[j].r);
                    let slip = 0; for (const a of walk) { const f = a.g.feet[1 - a.g.sw], k = a.g.sw + ':' + a.g.p.toFixed(3); if (a._st && a._st.sw === a.g.sw && a.g.p > a._st.p) slip = Math.max(slip, Math.hypot(f.x - a._st.x, f.z - a._st.z)); a._st = { sw: a.g.sw, p: a.g.p, x: f.x, z: f.z }; }
                    return { worst, slip, walking: walk.length }; })(WP.stage.manager)`);
            worst = Math.min(worst, r.worst); slip = Math.max(slip, r.slip); moved = Math.max(moved, r.walking);
        }
        if (worst < -1e-6 || slip > 1e-9 || moved < 4) record(`people in the hall: closest ${worst.toFixed(3)} m apart (less than 0 is through each other), a planted foot slid ${slip.toFixed(4)} m, ${moved} walking at once`);
        console.log(`    reading-room: ${hall.spine} cases down the middle, ${hall.browsers.length} readers on the galleries; ${moved} walking at once, the closest ${worst.toFixed(2)} m apart, planted feet slid ${slip} m`);
        await shoot('reading-room-busy');
        return true;
    }],
    ['a phone held upright stands its own way above the gesture bar; with nothing in the hall it is still a painted hall; a lost painting is painted again', async () => {
        if (!await bootStage('w=reading-room&host=android&seed=7&date=2026-12-10T15:00', { width: 412, height: 915, deviceScaleFactor: 2 })) return record('not ready on a phone');
        const phone = await evaluate(`(m => ({ inset: WP.host.insets.bottom, Hu: m.cam.Hu, H: m.H, kind: m.cam.kind, bottom: +m.cam.foot(m.cam.D(1)).toFixed(1) }))(WP.stage.manager)`);
        if (phone.inset !== 48 || phone.Hu !== phone.H - 48 || phone.kind !== 'upright' || Math.abs(phone.bottom - phone.Hu) > 1) record(`the phone: ${JSON.stringify(phone)}`);
        await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000);
        await shoot('reading-room-phone');
        await cdp.send('Emulation.clearDeviceMetricsOverride');
        const off = { configVersion: 1, cats: 0, students: 0, librarian: false, owl: false, planes: 0, magic: false, chandeliers: false, fireplace: false, desk: false, decorations: 'never', sunbeams: false, moonbeams: false, weather: 'clear', clouds: 0, touch: false };
        if (!await stageWith('reading-room', off, '&seed=7&date=2026-12-10T15:00')) return record('no boot with everything left out');
        await waitFor(() => evaluate('WP.stage.manager.scene.done'), 30000);
        const bare = await evaluate(`(m => ({ cast: m.cast.cats.length + m.cast.students.length + (m.cast.librarian ? 1 : 0) + (m.cast.owl ? 1 : 0), beams: m.beams.length, motes: m.motes.length, groups: m.scene.groups.map(g => g.kind).join(), strokes: m.scene.strokes }))(WP.stage.manager)`);
        if (bare.cast || bare.motes || bare.strokes < 100000 || /fire|desk|chandelier|tree/.test(bare.groups)) record(`the bare hall: ${JSON.stringify(bare)}`);
        const probe = `(m => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m.scene.paint, m.scene.pw >> 1, m.scene.ph - 2, 1, 1, 0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data[3]; })(WP.stage.manager)`;
        await evaluate(`(m => { m.scene.paint.getContext('2d').clearRect(0, 0, m.scene.pw, m.scene.ph); m.lostCheck = 10; })(WP.stage.manager)`);
        if (!await waitFor(() => evaluate('WP.stage.manager.recoveries === 1'), 4000)) return record('a blank painting was not noticed');
        if (await evaluate(probe) !== 255 || !await evaluate('WP.stage.manager.bakes === 2')) record('noticed, but not painted again');
        return true;
    }],
    ['a resize keeps everything on the picture: the old painting and all that moves on it cover the window together, a tap lands where it looks, and one new painting comes once the window settles', () => resizeCheck('reading-room', { configVersion: 1 }, '&seed=7&date=2026-12-10T10:30',
        // Low in the middle of the hall; its 720k strokes get the 40 s
        // its boot check gives them (CI's runners need more than 30).
        'm => [m.W * 0.5, m.H * 0.75]', 40000)],
];
