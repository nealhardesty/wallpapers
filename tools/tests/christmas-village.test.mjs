// Christmas Village's pure logic (web/wallpapers/christmas-village/village-logic.js):
// the camera, the hour's light, where everything is put for a screen of a
// given shape, the arithmetic the brushwork leans on, the calendar, the
// windows' hours, and the skaters' steering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB = resolve(import.meta.dirname, '../../web');
const read = file => readFileSync(join(WEB, 'wallpapers/christmas-village', file), 'utf8');
const Logic = new Function(`${read('village-logic.js')}; return VillageLogic;`)();
let defaults = null;
new Function('WP', read('defaults.js'))({ defaults: (id, values) => { defaults = values; } });

const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const SCREENS = [[1400, 860, 0], [1920, 1080, 0], [2560, 1080, 0], [412, 915, 48], [820, 1180, 0], [1280, 600, 0], [360, 640, 48], [1280, 658, 0]];
const scene = (W, H, bottom, config = {}) => { const cam = Logic.camera(W, H, bottom, defaults.horizon); return { cam, L: Logic.layout(cam, { ...defaults, ...config }, seeded(W * 3 + H * 17)) }; };

test('camera: metres to pixels and back, the ground meeting the bottom of the picture above the inset', () => {
    for (const [W, H, bottom] of SCREENS) {
        const cam = Logic.camera(W, H, bottom, 0.39);
        assert.ok(Math.abs(cam.sy(1) - (H - bottom)) < 1e-6, `depth 1 is the bottom of the usable picture at ${W}×${H}`);
        assert.ok(cam.sy(400) - cam.hor < 3, 'far ground is at the horizon');
        for (const z of [1, 2.5, 4.4, 11]) {
            assert.ok(Math.abs(cam.zAt(cam.sy(z)) - z) < 1e-6, 'zAt undoes sy');
            assert.ok(Math.abs(cam.xAt(cam.sx(3.3, z), z) - 3.3) < 1e-9, 'xAt undoes sx');
            assert.ok(Math.abs(cam.at(0.5 + 3.3 * cam.sc(z) / W, z) - 3.3) < 1e-9, 'at() is sx as a share of the width');
        }
        const [x, y] = cam.pt(2, 3, 2.5);
        assert.ok(Math.abs(x - cam.sx(2, 2.5)) < 1e-9 && Math.abs(y - (cam.sy(2.5) - 3 * cam.sc(2.5))) < 1e-9, 'pt is sx, and sy less the height');
        assert.ok(Math.abs(cam.dz(cam.zm) - 1) < 1e-9, 'dz is metres of depth, as depth');
        assert.ok(cam.eye > 20 && cam.sy(2.75) < cam.hor + 0.5 * cam.f, 'we stand on the hill, and the town is in the upper half of the ground');
        assert.equal(cam.kind, W / (H - bottom) < 0.9 ? 'upright' : W / (H - bottom) > 2.15 ? 'panorama' : 'wide');
    }
    // A narrower screen stands higher, so the same town fits.
    const wide = Logic.camera(1600, 900), square = Logic.camera(1000, 900);
    assert.ok(Math.abs(wide.half(3) - square.half(3)) < wide.half(3) * 0.1, 'a 10:9 screen sees about as far to each side as a 16:9 one');
    assert.ok(square.eye > wide.eye);
});

test('light: no jumps from midnight to noon; warm against cool at dusk; a lamp counts for more at night', () => {
    const fields = ['sky0', 'sky2', 'sky4', 'amb', 'keyA', 'keyB', 'haze0', 'haze1', 'glow', 'cloudLow1', 'ice', 'smoke1', 'vignette'];
    let last = Logic.light(-30, 0);
    for (let alt = -30; alt <= 60; alt += 0.25) {
        const now = Logic.light(alt, 0);
        for (const key of fields) now[key].forEach((v, i) => assert.ok(Math.abs(v - last[key][i]) < 0.06, `${key}[${i}] jumps at ${alt}°`));
        for (const key of ['warm', 'glowA', 'veil', 'dark', 'stars']) assert.ok(Math.abs(now[key] - last[key]) < 0.06, `${key} jumps at ${alt}°`);
        last = now;
    }
    const night = Logic.light(-30, 0), dusk = Logic.light(-3.5, 0), day = Logic.light(30, 0);
    assert.equal(night.dark, 1);
    assert.equal(day.dark, 0);
    assert.ok(dusk.keyA[0] > dusk.keyA[2] * 1.6 && dusk.amb[2] > dusk.amb[0] * 1.4, 'at dusk the low light is warm and the sky’s light is cool');
    assert.ok(dusk.sky4[0] > dusk.sky0[0] * 2, 'the dusk sky is alight at the horizon');
    assert.ok(night.warm > dusk.warm && dusk.warm > day.warm * 5, 'lamps count for most at night and hardly at all at noon');
    assert.ok(day.keyB[0] > 0.8 && day.keyA[0] === 0 && dusk.keyB[0] === 0, 'the day has its own key light, and dusk has none of it');
    const moonlit = Logic.light(-30, 1);
    assert.ok(moonlit.keyA[2] > night.keyA[2] * 4 && moonlit.amb[2] > night.amb[2], 'a full moon lifts the night, in blue');
    assert.equal(Logic.light(10, 1).moon, 0, 'and does nothing by day');
    // Twice the light's key is twice the repaints saved: the key moves only when a colour moves.
    assert.equal(Logic.lightKey(Logic.light(-3.5, 0)), Logic.lightKey(Logic.light(-3.5005, 0)));
    assert.notEqual(Logic.lightKey(Logic.light(-3.5, 0)), Logic.lightKey(Logic.light(-5, 0)));
    // No light passes what its plate can hold (it is kept at half strength: 2 is the cap).
    for (let alt = -30; alt <= 60; alt += 1) for (const moon of [0, 1]) { const l = Logic.light(alt, moon); for (const k of ['amb', 'keyA', 'keyB']) l[k].forEach(v => assert.ok(v >= 0 && v <= 2, `${k} is ${v} at ${alt}°`)); }
});

test('layout: three arrangements by the screen’s shape, the whole town in view, lanes that join up', () => {
    for (const [W, H, bottom] of SCREENS) {
        const { cam, L } = scene(W, H, bottom), kinds = L.things.map(t => t.kind), wide = L.kind !== 'upright';
        assert.equal(L.kind, cam.kind);
        // The original scene: the town, its green, the rink, the tree farm, the house up the mountain.
        for (const kind of ['store', 'shop', 'church', 'school', 'grandTree', 'snowman', 'bonfire', 'cocoaHut', 'treeFarm', 'barn', 'cabin']) assert.ok(kinds.includes(kind), `${kind} at ${W}×${H}`);
        for (const kind of ['bridge', 'mill', 'inn', 'bandstand', 'townSign', 'sledHill']) assert.equal(kinds.includes(kind), wide, `${kind} needs a wide screen (${W}×${H})`);
        assert.ok(kinds.filter(k => k === 'house').length >= (wide ? 30 : 10), `a town’s worth of houses at ${W}×${H}`);
        // The woods have their glades and the cabin its trail, whatever the screen.
        assert.deepEqual(L.glades.map(g => g.kind), ['deer', 'bears']);
        for (const g of L.glades) assert.ok(g.fx > 0.1 && g.fx < 0.9 && g.dy > -30 && g.dy < 60, 'a glade is in the woods, on the screen');
        assert.ok(L.nodes[L.trail].away && cam.sy(L.nodes[L.trail].z) < cam.sy(6) + 1, `the trail leaves from the top of the town at ${W}×${H}`);
        // The lodge on the mountain is wide and low (village-art.js's cabin): all of it, deck and all, on the screen.
        const lodge = L.things.find(t => t.kind === 'cabin');
        assert.ok(W * lodge.fx - 31 * cam.u > 0 && W * lodge.fx + 44 * cam.u < W, `the lodge is all on the screen at ${W}×${H}`);
        // Every tree in the town is an evergreen (the frosted maples read pink: the owner, "really should be evergreens").
        assert.ok(L.things.every(t => t.kind !== 'frostTree'), `only evergreens at ${W}×${H}`);
        // What the eye goes to is on the screen, with its foot above the inset.
        for (const t of L.things.filter(t => ['grandTree', 'snowman', 'bonfire', 'store', 'shop', 'inn', 'church', 'school', 'mill', 'cocoaHut', 'barn', 'bandstand', 'townSign'].includes(t.kind))) { const x = cam.sx(t.x, t.z), y = cam.sy(t.z); assert.ok(x > 0 && x < W && y > cam.hor && y <= H - bottom, `${t.kind} is in view at ${W}×${H}: ${Math.round(x)}, ${Math.round(y)}`); }
        // The glow is in the sky, over the mountain.
        assert.ok(L.glow.x > 0 && L.glow.x < 1 && L.glow.y < cam.hor - 40 * cam.u && L.glow.y > 0);
        // Far to near, for painting.
        for (let i = 1; i < L.things.length; i++) assert.ok(L.things[i - 1].z >= L.things[i].z);
        // Every lane's ends are places, every exit is off the picture, and every door can be walked to from every exit.
        const links = {};
        for (const [a, b] of L.edges) { assert.ok(L.nodes[a] && L.nodes[b], `lane ${a}-${b}`); (links[a] ||= []).push(b); (links[b] ||= []).push(a); }
        const exits = Object.values(L.nodes).filter(n => n.exit), doors = Object.values(L.nodes).filter(n => n.door);
        assert.ok(exits.length >= (wide ? 3 : 2) && doors.length >= 3);
        for (const n of exits) { const x = cam.sx(n.x, n.z), y = cam.sy(n.z); assert.ok(x < 0 || x > W || y >= H - bottom - 1, `exit ${n.name} is out of the picture at ${W}×${H}`); }
        for (const n of doors) { const x = cam.sx(n.x, n.z); assert.ok(x > 0 && x < W && n.at && L.things.includes(n.at), `door ${n.name} is a building’s, in view at ${W}×${H}`); }
        const seen = new Set([exits[0].name]), queue = [exits[0].name];
        while (queue.length) for (const next of links[queue.shift()] || []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
        for (const n of Object.values(L.nodes)) assert.ok(seen.has(n.name), `${n.name} is joined to the lanes at ${W}×${H}`);
        // The rink is on the pond, and in view.
        const r = L.pond.rink, at = z => { const line = L.pond.line; for (let i = 1; i < line.length; i++) if (z <= line[i - 1][0] && z >= line[i][0]) { const t = (z - line[i - 1][0]) / (line[i][0] - line[i - 1][0]); return [line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t, line[i - 1][2] + (line[i][2] - line[i - 1][2]) * t]; } };
        for (const z of [r.z0, r.z, r.z1]) { const [x, hw] = at(z), k = z === r.z ? 1 : 0.2; assert.ok(Math.abs(r.x - x) + r.rx * k < hw + 0.6, `the rink is on the ice at depth ${z} at ${W}×${H}`); }
        assert.ok(cam.sx(r.x - r.rx, r.z) > 0 && cam.sx(r.x + r.rx, r.z) < W, `the whole rink is on the screen at ${W}×${H}`);
        assert.ok(r.z0 > 1.05, 'nobody skates under the gesture bar');
        assert.ok(Math.abs(r.ellipse.ry - (r.z1 - r.z0) / 2 * cam.zm) < 1e-9);
        // The fire is on the shore, not on the ice: four metres or more of snow between it and the bank, and whoever stands by it stands on snow too.
        const shore = z => L.pond.left.reduce((best, p) => Math.abs(p[1] - z) < Math.abs(best[1] - z) ? p : best)[0], fire = L.things.find(t => t.kind === 'bonfire');
        assert.ok(fire.x < shore(fire.z) - 4 && cam.sx(fire.x, fire.z) > 12, `the bonfire at ${fire.x}, ${fire.z} is ashore and in view at ${W}×${H} (the bank is at ${shore(fire.z).toFixed(1)})`);
        assert.ok(L.nodes.fire.x < shore(L.nodes.fire.z) - 1.5, `the place by the fire is ashore at ${W}×${H}`);
        // We look down on it: the far bank of the pond is well below the feet of the front row.
        const row = L.things.find(t => t.kind === 'store');
        assert.ok(cam.sy(r.z1) - cam.sy(row.z) > 0.12 * cam.Hu, `the green lies open between the pond and the store at ${W}×${H}`);
        // The farm is rows of trees up the hill, left of the town.
        const farm = L.things.find(t => t.kind === 'treeFarm');
        assert.ok(farm.z1 - farm.z0 > cam.dz(60) && farm.x1 < row.x && farm.x0 < farm.x1);
        // No tree grows through a wall, and no two buildings of a row stand in each other.
        const built = L.things.filter(t => ['house', 'shop', 'inn', 'store', 'school', 'mill', 'barn'].includes(t.kind));
        for (const t of L.things.filter(t => t.kind === 'fir' && !t.near)) assert.ok(!built.some(b => Math.abs(t.x - b.x) < b.w / 2 + 1 && t.z > b.z && t.z < b.z + cam.dz(7)), `a ${t.kind} at ${t.x}, ${t.z} is in a building at ${W}×${H}`);
        for (const a of built) for (const b of built) if (a !== b && Math.abs(a.z - b.z) < cam.dz(7)) assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 0.5, `${a.kind} at ${a.x} and ${b.kind} at ${b.x} overlap at ${W}×${H}`);
    }
});

test('layout: every part has its switch, and what stands still stands just nearer than a band', () => {
    const { L: bare } = scene(1600, 900, 0, { village: false, pond: false, snowman: false, cabin: false, mice: false, cardinal: false, rabbits: false, treeFarm: false, sledders: 0, deer: false, bears: 0 });
    const left = new Set(bare.things.map(t => t.kind));
    for (const kind of ['store', 'house', 'shop', 'inn', 'church', 'school', 'mill', 'bridge', 'grandTree', 'snowman', 'bonfire', 'cabin', 'picketFence', 'bandstand', 'townSign', 'cocoaHut', 'bench', 'barn', 'treeFarm', 'sledHill']) assert.ok(!left.has(kind), `${kind} is left out`);
    assert.equal(bare.pond, null);
    assert.equal(bare.glades.length, 0);
    assert.equal(bare.trail, undefined);
    assert.equal(bare.brook, undefined);
    assert.equal(bare.lamps.length, 0);
    assert.ok(!Object.values(bare.nodes).some(n => n.door), 'nobody lives in an empty valley');
    assert.ok(left.has('fir'), 'the valley keeps its trees');
    for (const [key, kind] of [['church', 'church'], ['school', 'school'], ['mill', 'mill'], ['store', 'store'], ['inn', 'inn'], ['townSign', 'townSign'], ['townTree', 'grandTree'], ['bridge', 'bridge'], ['bandstand', 'bandstand'], ['cocoa', 'cocoaHut'], ['treeFarm', 'barn'], ['treeFarm', 'treeFarm'], ['bonfire', 'bonfire']]) assert.ok(!scene(1600, 900, 0, { [key]: false }).L.things.some(t => t.kind === kind), `${key} off leaves no ${kind}`);
    assert.ok(!scene(1600, 900, 0, { sledders: 0 }).L.things.some(t => t.kind === 'sledHill'), 'no sledders, no hill');
    assert.equal(scene(1600, 900, 0, { lamps: false }).L.lamps.length, 0);
    const few = scene(2560, 1080, 0, { houses: 2 }).L;
    assert.equal(few.things.filter(t => t.kind === 'house').length, 2, 'no more houses than asked for');
    assert.ok(few.things.filter(t => t.kind === 'house').every(t => t.z < 2.9), 'and the ones on the green are the last to go');
    assert.ok(Object.values(few.nodes).filter(n => n.door).every(n => few.things.includes(n.at)), 'a house that is not there has no door');
    assert.ok(scene(2560, 1080, 0, { houses: 48 }).L.things.filter(t => t.kind === 'house').length > scene(1600, 900, 0, { houses: 48 }).L.things.filter(t => t.kind === 'house').length, 'a wider screen has more of the street');
    // Shops open in the street's order, as many as there is room for; a place with no shop gets a house.
    const count = (L, kind) => L.things.filter(t => t.kind === kind).length, shops = L => L.things.filter(t => t.kind === 'shop').map(t => t.shop);
    assert.deepEqual(shops(scene(1600, 900, 0, { shops: ['toys', 'bakery'] }).L).sort(), ['bakery', 'toys']);
    assert.equal(shops(scene(1600, 900, 0, { shops: Logic.SHOPS }).L).length, 4, 'a 16:9 screen has room for four');
    assert.equal(shops(scene(2560, 1080, 0, { shops: Logic.SHOPS }).L).length, 6, 'and a wide one for all six');
    assert.equal(new Set(shops(scene(2560, 1080, 0, { shops: Logic.SHOPS }).L)).size, 6, 'no shop twice');
    const none = scene(1600, 900, 0, { shops: [], houses: 48 }).L, some = scene(1600, 900, 0, { houses: 48 }).L;
    assert.equal(count(none, 'shop'), 0);
    assert.equal(count(none, 'house'), count(some, 'house') + count(some, 'shop'), 'a house where each shop was');
    assert.ok(none.things.some(t => t.kind === 'picketFence') && !some.things.some(t => t.kind === 'picketFence'), 'and its picket fence');
    assert.equal(count(scene(1600, 900, 0, { store: false, inn: false, school: false, houses: 48 }).L, 'house'), count(some, 'house') + 3, 'and where the store, the inn and the school were');
    // Only the kinds of house asked for are built; none asked for is all of them.
    assert.deepEqual([...new Set(scene(1600, 900, 0, { houseStyles: ['cape', 'cottage'] }).L.things.filter(t => t.kind === 'house').map(t => t.style))].sort(), ['cape', 'cottage']);
    assert.equal(new Set(scene(1600, 900, 0, { houseStyles: [] }).L.things.filter(t => t.kind === 'house').map(t => t.style)).size, Logic.HOUSES.length);
    for (const t of some.things.filter(t => t.kind === 'house')) assert.equal(!!t.far, t.z > 4.6, 'the houses up the hill are the far ones');
    // The sign says what the town is called, and a town with no name has no sign.
    assert.equal(scene(1600, 900, 0, { townName: '  Maple Corners ' }).L.things.find(t => t.kind === 'townSign').name, 'Maple Corners');
    assert.ok(!scene(1600, 900, 0, { townName: ' ' }).L.things.some(t => t.kind === 'townSign'));
    assert.equal(scene(1600, 900, 0, { townName: 'x'.repeat(60) }).L.things.find(t => t.kind === 'townSign').name.length, 24);
    // The glades and the trail have their switches.
    assert.deepEqual(scene(1600, 900, 0, { bears: 0 }).L.glades.map(g => g.kind), ['deer']);
    assert.deepEqual(scene(1600, 900, 0, { deer: false }).L.glades.map(g => g.kind), ['bears']);
    assert.equal(scene(1600, 900, 0, { trail: false }).L.trail, undefined);
    assert.ok(!scene(1600, 900, 0, { trail: false }).L.nodes.trailTop && !scene(1600, 900, 0, { cabin: false }).L.nodes.trailTop);
    // Lamps and the big things by the lanes stand just nearer than a band, so walkers behind them are hidden.
    for (const [W, H, bottom] of SCREENS) {
        const { cam, L } = scene(W, H, bottom), B = Logic.BANDS, thing = kind => L.things.find(t => t.kind === kind);
        for (const lamp of L.lamps) assert.ok(B.some(b => b - lamp.z > 0 && b - lamp.z < 0.07), `a lamp at depth ${lamp.z}`);
        // Every lamp is in the picture: one off its edge would be lit, and walked to by the lamplighter, for nobody.
        for (const lamp of L.lamps) { const x = cam.sx(lamp.x, lamp.z); assert.ok(x > 0 && x < W, `the lamp at ${lamp.x} is in view at ${W}×${H} (${Math.round(x)})`); }
        for (let w = 900; w <= 2600; w += 20) { const wide = scene(w, 700, 0); for (const lamp of wide.L.lamps) { const x = wide.cam.sx(lamp.x, lamp.z); assert.ok(x > 0 && x < w, `the lamp at ${lamp.x} is in view at ${w}×700 (${Math.round(x)})`); } }
        assert.equal(Logic.bandOf(L.road.z), 3, 'the street is behind the bridge’s band');
        assert.ok(thing('grandTree').z < B[2] && thing('store').z > B[3] && thing('store').z < B[4] && thing('church').z > B[5]);
        for (const n of Object.values(L.nodes)) if (n.door && n.at.z < 3) assert.equal(Logic.bandOf(n.z), 3, `whoever is at ${n.name}’s door is behind the lamps`);
        const bridge = thing('bridge');
        if (bridge) assert.ok(bridge.z < B[3] && L.road.z > bridge.z && L.road.z < bridge.z + cam.dz(5), 'the sleigh goes through the bridge, not past it');
        const r = L.pond.rink;
        assert.ok(r.z0 > B[0] && r.z1 < B[1], 'the skaters are behind the firs in the corners and in front of everything else');
        // The hill hides the street behind it and nobody who is on it: all of it is between two bands.
        const hill = thing('sledHill');
        if (hill) assert.ok(hill.z + cam.dz(hill.rd) < B[3] && hill.z - cam.dz(hill.rd) > B[1] && L.road.z > B[3]);
    }
    assert.equal(Logic.bandOf(1.0), -1);
    assert.equal(Logic.bandOf(1.5), 0);
    assert.equal(Logic.bandOf(99), Logic.BANDS.length - 1);
});

test('the sledding hill: a round knoll, and a sled that keeps what it has for a good way over the flat', () => {
    for (const [W, H] of [[1600, 900], [2560, 1080], [1280, 600]]) {
        const { cam, L } = scene(W, H, 0), S = L.things.find(t => t.kind === 'sledHill'), zm = cam.zm;
        assert.ok(Math.abs(Logic.knollAt(S, zm, S.x, S.z) - S.h) < 1e-9, 'highest in the middle');
        for (let a = 0; a < 6.3; a += 0.3) {
            const R = Logic.knollRim(S, a), rim = Logic.knollRun(S, zm, a, R), in1 = Logic.knollRun(S, zm, a, R * 0.5), in2 = Logic.knollRun(S, zm, a, R * 0.25);
            assert.ok(Math.abs(rim.y) < 1e-9 && Logic.knollRun(S, zm, a, R + 5).y === 0, 'flat at its foot and beyond');
            assert.ok(in2.y > in1.y && in1.y > 0, 'and higher the nearer the top');
            assert.ok(R <= S.rx + 1e-9 && R >= S.rd - 1e-9);
        }
        // Every heading the sleds take: let go near the top, it is quickest at the foot, glides on, and stops clear of the pond, the fire and the lanes.
        for (let k = 0; k <= 1; k += 0.25) {
            const a = S.a0 + (S.a1 - S.a0) * k, R = Logic.knollRim(S, a);
            let s = 0.18 * R, v = 1.4, t = 0, fastest = 0, where = 0;
            while (v > 0.05 && t < 60) { [s, v] = Logic.sled(S, a, s, v, 1 / 60); t += 1 / 60; if (v > fastest) { fastest = v; where = s; } }
            const end = Logic.knollRun(S, zm, a, s);
            assert.ok(t > 5 && t < 20, `a run of ${t.toFixed(1)} s`);
            assert.ok(fastest > 4.5 && fastest < 9 && where > R * 0.6 && where < R * 1.05, `fastest (${fastest.toFixed(1)} m/s) near the foot`);
            assert.ok(s - R > 9 && s - R < 20, `a glide of ${(s - R).toFixed(1)} m over the flat`);
            const fire = L.things.find(t => t.kind === 'bonfire');
            assert.ok(end.y === 0 && end.z > L.pond.rink.z1 + 0.02 && Math.hypot(end.x - fire.x, (end.z - fire.z) * zm) > 5 && end.x < L.nodes.fire.x - 3 && cam.sx(end.x, end.z) > 0, `it stops at ${end.x.toFixed(0)}, ${end.z.toFixed(2)}, short of the fire and the pond`);
        }
        // A sled left on the flat stays there; one pushed up the slope comes back down.
        assert.deepEqual(Logic.sled(S, 0.3, Logic.knollRim(S, 0.3) + 4, 0, 0.1), [Logic.knollRim(S, 0.3) + 4, 0]);
    }
});

test('plates: what a byte keeps comes back, and a blended edge is never a ninth kind of surface', () => {
    const cam = Logic.camera(1600, 900);
    for (const foot of [cam.hor + 2, cam.hor + 20, cam.hor + 150, 900]) {
        const back = Logic.footOf(Logic.footByte(foot, cam), cam);
        assert.ok(Math.abs(cam.zAt(back) - cam.zAt(foot)) / cam.zAt(foot) < 0.2, `a foot at row ${Math.round(foot)} comes back at depth ${cam.zAt(back).toFixed(2)}, not ${cam.zAt(foot).toFixed(2)}`);
    }
    assert.ok(Math.abs(Logic.footOf(Logic.footByte(900, cam), cam) - 900) < 3, 'near feet are kept to a few pixels');
    for (const ang of [0, 0.3, 1.2, Math.PI / 2, 3]) assert.ok(Math.abs(Logic.angOf(Logic.angByte(ang)) - ang) < 0.013);
    assert.equal(Logic.angOf(Logic.angByte(null)), null);
    assert.ok(Math.abs(Logic.angOf(Logic.angByte(-0.4)) - (Math.PI - 0.4)) < 0.013, 'a direction is the same turned half round');
    const codes = Object.values(Logic.CLS);
    assert.equal(new Set(codes).size, 8);
    for (const c of codes) assert.equal(Logic.clsOf(c), c);
    for (let b = 0; b < 256; b++) assert.ok(codes.includes(Logic.clsOf(b)));
    // Halfway between two kinds is seldom a third (so a blended edge can be told from a surface).
    let clashes = 0;
    for (const a of codes) for (const b of codes) if (a < b && codes.includes(Math.round((a + b) / 2))) clashes++;
    assert.ok(clashes <= 1, `${clashes} midpoints are themselves kinds`);
});

test('a stroke runs until the colour under it changes or the surface is another kind, and no further', () => {
    const w = 40, h = 8, A = new Uint8ClampedArray(w * h * 4), G = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, v = x < 20 ? 200 : x < 30 ? 205 : 90;         // a soft change at 20, a hard one at 30
        A[i] = A[i + 1] = A[i + 2] = v; G[i + 1] = x < 12 ? Logic.CLS.GROUND : Logic.CLS.UP;   // and the ground ends at 12
    }
    assert.equal(Logic.run(A, G, w, h, 4, 4, 1, 0, 100, 1), 7, 'stops at the wall, though the colour is the same');
    assert.equal(Logic.run(A, G, w, h, 15, 4, 1, 0, 100, 1), 14, 'runs through a soft change and stops at a hard one');
    assert.equal(Logic.run(A, G, w, h, 15, 4, 1, 0, 6, 1), 6, 'no longer than asked');
    assert.equal(Logic.run(A, G, w, h, 15, 4, -1, 0, 100, 1), 3, 'and back to the wall the other way');
    assert.equal(Logic.run(A, G, w, h, 35, 4, 1, 0, 100, 1), 4, 'stops at the edge of the picture');
    assert.equal(Logic.run(A, G, w, h, 15, 4, 0, 1, 100, 1), 3);
});

test('the other looks: the panel offers each, their palettes have no pink, snow keeps to the blues and whites', () => {
    let schema = null;
    new Function('WP', read('settings.js'))({ schema: (id, s) => { schema = s; } });
    const style = schema.find(c => c.key === 'style');
    assert.deepEqual(style.options.map(o => o[0]), Logic.LOOKS, 'Drawn As offers every look, in order');
    assert.equal(defaults.style, 'painted', 'the painting is still the default');
    assert.ok(schema.find(c => c.key === 'brush').when({ ...defaults, style: 'painted' }) && !schema.find(c => c.key === 'brush').when({ ...defaults, style: 'bricks' }), 'Brushwork is the painting’s alone');
    // Pink, as Humbug Lane's test has it (the owner: "pink is an off color").
    const hsl = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
    const pink = c => { const [h, s, l] = hsl(c); return (h >= 285 && h <= 350 && s > 0.2 && l > 0.25) || ((h > 350 || h < 12) && s > 0.3 && l > 0.68); };
    for (const [name, list] of [['inks', Logic.INKS], ['bricks', Logic.BRICKS]]) {
        assert.ok(list.length >= 18, `${name}: a box of colours`);
        for (const c of list) assert.ok(!pink(c) && c.every(v => v >= 0 && v <= 1), `${name}: ${c} is pink, or not a colour`);
        for (const c of list.slice(0, Logic.SNOWY[name])) assert.ok(c[2] >= c[0] - 0.03 && Math.min(...c) > 0.1, `${name}: snow's ${c} is a white or a blue`);
    }
    const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
    for (const file of ['village-looks.js']) for (const c of read(file).match(/#[0-9a-f]{6}\b/gi) || []) assert.ok(!pink(hex(c)), `${file}: ${c} is pink`);
    // The nearest is always one of them; snow (even a pinkish dusk-lit snow, or a grey one) only ever a white or a blue.
    const R = seeded(9);
    for (let i = 0; i < 400; i++) {
        const c = [R(), R(), R()];
        assert.ok(Logic.INKS.includes(Logic.nearest(c, Logic.INKS)));
        assert.ok(Logic.BRICKS.includes(Logic.nearest(c, Logic.BRICKS)));
        assert.ok(Logic.INKS.indexOf(Logic.nearest(c, Logic.INKS, Logic.SNOWY.inks)) < Logic.SNOWY.inks);
        assert.ok(Logic.BRICKS.indexOf(Logic.nearest(c, Logic.BRICKS, Logic.SNOWY.bricks)) < Logic.SNOWY.bricks);
    }
    assert.deepEqual(Logic.nearest([0.98, 0.9, 0.92], Logic.INKS, Logic.SNOWY.inks), Logic.INKS[0], 'warm-lit snow is paper white');
    assert.deepEqual(Logic.nearest([0.7, 0.1, 0.1], Logic.BRICKS), Logic.BRICKS[5], 'a barn is the red brick');
});

test('toy bricks: a stud is never under 5 px, larger nearer, in steps of a quarter; the ground flatter the further it is', () => {
    for (const [W, H, bottom] of SCREENS) {
        const cam = Logic.camera(W, H, bottom, defaults.horizon);
        let last = Infinity, flat = Infinity;
        for (let z = 1; z < 40; z *= 1.07) {
            const s = Logic.studAt(cam, z), k = Math.log(s / 5) / Math.log(1.25);
            assert.ok(s >= 5 - 1e-9 && s <= last + 1e-9, `a stud at depth ${z.toFixed(2)} is ${s}`);
            assert.ok(Math.abs(k - Math.round(k)) < 1e-9 && k <= 7, 'one of eight sizes');
            const f = Logic.flatAt(cam, z);
            assert.ok(f > 0 && f <= 1 && f <= flat + 1e-12, 'the ground flattens with distance');
            last = s; flat = f;
        }
        assert.equal(Logic.studAt(cam, 30), 5, 'far off, the smallest');
        assert.ok(Logic.studAt(cam, 1.1) >= 10, `at our feet, large: ${Logic.studAt(cam, 1.1)} at ${W}×${H}`);
    }
});

test('season: the days to Christmas, and how far the decorating has got', () => {
    const on = (m, d, y = 2026) => Logic.season(new Date(y, m, d, 12));
    assert.equal(on(11, 1).daysTo, 24);
    assert.equal(on(11, 24).daysTo, 1);
    assert.equal(on(11, 25).daysTo, 0);
    assert.equal(on(0, 3, 2027).daysTo, -9, 'early January still counts from the Christmas just gone');
    assert.ok(on(11, 24).eve && !on(11, 24).day);
    assert.ok(on(11, 25).day && !on(11, 25).eve);
    assert.ok(on(11, 31).newYear && on(0, 1).newYear && !on(0, 2).newYear);
    assert.equal(on(11, 1).advent, 0.25);
    assert.equal(on(11, 24).advent, 1);
    assert.equal(on(11, 28).advent, 1);
    assert.equal(on(6, 4).advent, 1, 'out of season, everything is up');
    for (let d = 2; d <= 24; d++) assert.ok(on(11, d).advent > on(11, d - 1).advent, `a little more on the ${d}th`);
});

test('windows: on after dusk, off at bedtime, on again before dawn; everybody up on Christmas Eve', () => {
    const early = { dusk: 0.3, bed: 22, rise: 30 };
    assert.equal(Logic.windowLit(early, 15, 0.2, false), false, 'not dark enough yet');
    assert.equal(Logic.windowLit(early, 18, 0.9, false), true);
    assert.equal(Logic.windowLit(early, 21.9, 1, false), true);
    assert.equal(Logic.windowLit(early, 22.1, 1, false), false, 'gone to bed');
    assert.equal(Logic.windowLit(early, 2, 1, false), false, 'the small hours');
    assert.equal(Logic.windowLit(early, 6.2, 1, false), true, 'up before the sun');
    assert.equal(Logic.windowLit(early, 23.5, 1, true), true, 'Christmas Eve');
    assert.equal(Logic.windowLit(early, 12, 0, false), false, 'never by day');
    const random = seeded(5);
    let owls = 0;
    for (let i = 0; i < 400; i++) {
        const w = Logic.windowHabits(random);
        assert.ok(w.dusk > 0.1 && w.dusk < 0.75 && w.rise > 29 && w.rise < 31.5 && w.bed > 21.5);
        if (Logic.windowLit(w, 3, 1, false)) owls++;
    }
    assert.ok(owls > 15 && owls < 100, `${owls} of 400 windows are still lit at three in the morning`);
});

test('skating: nobody leaves the ice, whichever way they lap, and they do go round', () => {
    const pond = { cx: 700, cy: 600, rx: 320, ry: 80 }, random = seeded(11);
    for (let n = 0; n < 40; n++) {
        const turn = n % 2 ? 1 : -1, angle = random() * 6.2832, r = random() * 0.85;
        let x = pond.cx + Math.cos(angle) * pond.rx * r, y = pond.cy + Math.sin(angle) * pond.ry * r, a = random() * 6.2832, swept = 0, was = Math.atan2((y - pond.cy) / pond.ry, (x - pond.cx) / pond.rx);
        const want = 0.15 + random() * 0.7, speed = 0.08 + random() * 0.26;
        for (let i = 0; i < 3000; i++) {
            const dt = i % 7 ? 1 / 60 : 0.1;        // a slow tier's frame now and then
            a = Logic.skate(pond, x, y, a, want, turn, dt);
            x += Math.cos(a) * speed * pond.rx * dt;
            y += Math.sin(a) * speed * pond.ry * dt;
            assert.ok(Logic.pondR(pond, x, y) < 1, `skater ${n} left the ice at step ${i} (r ${Logic.pondR(pond, x, y).toFixed(3)})`);
            const at = Math.atan2((y - pond.cy) / pond.ry, (x - pond.cx) / pond.rx);
            swept += Math.atan2(Math.sin(at - was), Math.cos(at - was));
            was = at;
        }
        assert.ok(swept * turn > 6.2832, `skater ${n} never got round (swept ${swept.toFixed(1)})`);
        assert.ok(Math.abs(Logic.pondR(pond, x, y) - want) < 0.3, `skater ${n} wanted ${want.toFixed(2)} and is at ${Logic.pondR(pond, x, y).toFixed(2)}`);
    }
});
