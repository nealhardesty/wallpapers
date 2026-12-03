// Unit tests for Lone Tree: the pure logic (web/wallpapers/lone-tree/
// lone-logic.js), the animals' gaits and plans (lone-animals.js) and the
// art's colours (lone-art.js, whose data needs no DOM), loaded into a Node
// vm as the stage loads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../web');
const context = vm.createContext({});
for (const file of ['bokeh-christmas/bokeh-optics.js', 'lone-tree/lone-logic.js', 'lone-tree/lone-art.js', 'lone-tree/lone-animals.js']) {
    vm.runInContext(readFileSync(join(WEB, 'wallpapers', file), 'utf8'), context, { filename: file });
}
const L = vm.runInContext('LoneLogic', context);
const ART = vm.runInContext('LoneArt', context);
const A = vm.runInContext('LoneAnimals', context);
const O = vm.runInContext('BokehOptics', context);
const SCREENS = [[1280, 800, 0], [1920, 1080, 0], [412, 915, 48], [2560, 1080, 0], [800, 1280, 0]];
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} vs ${b}`);

// ---- Colour ------------------------------------------------------------------------------------

function hue(rgb) {
    const [r, g, b] = rgb.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return { h: 0, s: 0 };
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: d / max };
}
const pink = rgb => { const { h, s } = hue(rgb); return s > 0.2 && h > 280 && h < 352; };

test('colour: no pink, rose or magenta in the lights, their pool or any look (the owner\'s taste)', () => {
    for (const [name, p] of Object.entries(L.PALETTES)) for (const c of p.colours) assert.ok(!pink(L.hexRgb(c)), `${name}: ${c}`);
    for (const [name, c] of Object.entries(L.POOL)) assert.ok(!pink(c), `pool ${name}: ${c}`);
    for (const [name, look] of Object.entries(ART.LOOKS)) {
        for (const [k, v] of Object.entries(look)) {
            const list = Array.isArray(v) && Array.isArray(v[0]) ? v : Array.isArray(v) ? [v] : [];
            for (const c of list) assert.ok(!pink(c), `${name}.${k}: ${c}`);
        }
    }
});

test('colour: the pool takes the lights\' colour: warm is amber, ice is cold', () => {
    const warm = L.poolTint('warm'), ice = L.poolTint('ice');
    assert.ok(warm[0] > warm[2] * 1.8, 'warm white casts amber');
    assert.ok(ice[2] > ice[0] * 1.3, 'ice casts blue');
    for (const p of L.PALETTE_ORDER) for (const v of L.poolTint(p)) assert.ok(v >= 0 && v <= 1);
});

// ---- The camera --------------------------------------------------------------------------------

test('camera: the tree stands where it should on every screen, above the gesture bar, in frame', () => {
    for (const [W, H, bottom] of SCREENS) {
        const cam = L.camera(W, H, bottom), T = cam.tree;
        const foot = L.sy(cam, T.y, T.z), top = L.sy(cam, T.y + T.h, T.z), x = L.sx(cam, T.x, T.z), r = cam.fpx * T.r / T.z;
        assert.ok(foot < H - bottom - 20, `${W}×${H}: the foot at ${foot.toFixed(0)} is above the inset`);
        assert.ok(top > H * 0.08, `${W}×${H}: the top at ${top.toFixed(0)} is in frame`);
        assert.ok(x - r > 0 && x + r < W, `${W}×${H}: the tree is in frame across`);
        near((foot - top) / (H - bottom), cam.portrait ? 0.27 : 0.36, 0.001, `${W}×${H}: its height`);
        // The equivalent lens frames like the projection.
        near(O.focalPx(cam.focal, W, H), cam.fpx, 1e-6, `${W}×${H}: focal`);
    }
});

test('camera: projection and its inverses agree', () => {
    const cam = L.camera(1280, 800);
    for (const [x, z] of [[-10, 25], [3, 38], [12, 60]]) {
        near(L.worldX(cam, L.sx(cam, x, z), z), x, 1e-9, 'worldX inverts sx');
        const py = L.groundY(cam, x, z), d = L.groundDepthAt(cam, L.sx(cam, x, z), py);
        near(d, z, z * 0.03, `ground depth at (${x}, ${z})`);
    }
    // Above the crest there is no slope.
    assert.equal(L.groundDepthAt(cam, 640, 10), null);
    // The slope rises away from us: farther is higher on the screen.
    assert.ok(L.groundY(cam, 0, 60) < L.groundY(cam, 0, 30));
});

// ---- The lens ----------------------------------------------------------------------------------

test('lens: the tree sharp and the boughs soft, or the other way about; aperture 0 is all sharp', () => {
    for (const [W, H, b] of SCREENS) {
        const cam = L.camera(W, H, b), d = L.layerDepths(cam), T = cam.tree.z;
        const onTree = L.lens(cam, T, 1), onFore = L.lens(cam, L.NEAR_FOCUS, 1);
        assert.ok(L.cocR(cam, T, onTree) < 1e-9, 'sharp at the focus');
        const diag = Math.hypot(W, H);
        assert.ok(L.cocR(cam, d.fore, onTree) > diag * 0.012, `${W}×${H}: the boughs dissolve (${L.cocR(cam, d.fore, onTree).toFixed(1)} px)`);
        assert.ok(L.cocR(cam, 0.5, onTree) > L.cocR(cam, d.fore, onTree), 'the nearest flakes bigger still');
        assert.ok(L.cocR(cam, T, onFore) > diag * 0.012, `${W}×${H}: the tree melts into discs`);
        assert.ok(L.cocR(cam, d.far, onTree) < 2, 'the far hills nearly sharp with the tree');
        for (const z of [0.5, 1, 14, 38, 600]) assert.ok(L.cocR(cam, z, L.lens(cam, T, 0)) < 1e-6, 'aperture 0');
        // Twice the aperture, twice the blur.
        near(L.cocR(cam, d.fore, L.lens(cam, T, 2)) / L.cocR(cam, d.fore, onTree), 2, 1e-9, 'aperture scales');
    }
});

test('lens: every layer is baked up to the most blur any focus gives it, in rising steps', () => {
    const cam = L.camera(1280, 800);
    for (const [name, depth] of Object.entries(L.layerDepths(cam))) {
        const rmax = L.layerMaxBlur(cam, depth, 1), steps = L.blurSteps(rmax);
        for (const f of [L.NEAR_FOCUS, 2, 10, cam.tree.z, 200, 1e5]) assert.ok(L.cocR(cam, depth, L.lens(cam, f, 1)) <= rmax + 1e-9, `${name} at focus ${f}`);
        for (let i = 1; i < steps.length; i++) assert.ok(steps[i] > steps[i - 1], `${name}: steps rise`);
        if (steps.length > 1) near(steps.at(-1), rmax, 1e-9, `${name}: the last step is the most`);
    }
    assert.deepEqual([...L.blurSteps(0.5)], [0]);
    const steps = [0, 2, 6, 20];
    assert.deepEqual([...L.stepMix(steps, 0)], [0, 0]);
    assert.deepEqual([...L.stepMix(steps, 4)], [1, 0.5]);
    assert.deepEqual([...L.stepMix(steps, 99)], [2, 1]);
});

test('focus: racks in log distance, at any frame rate; breathing dwells and racks', () => {
    near(L.focusAt(1, 100, 0.5), 10, 1e-9, 'halfway in log distance is the geometric mean');
    near(L.focusAt(1, 38, 0), 1, 1e-12, 'k 0'); near(L.focusAt(1, 38, 1), 38, 1e-9, 'k 1');
    for (const fps of [10, 30, 120]) {
        let f = 1;
        for (let i = 0; i < fps * 2; i++) f = L.rackStep(f, 38, 1 / fps, 0.3);
        assert.ok(f > 36 && f < 38, `${fps} fps: ${f}`);
    }
    // The same after the same time whatever the frame rate.
    const run = fps => { let f = 1; for (let i = 0; i < fps * 0.4; i++) f = L.rackStep(f, 38, 1 / fps, 0.3); return f; };
    near(run(10), run(120), 1e-6, 'frame rate independent');
    const P = 360;
    assert.equal(L.breath(0, P), 0, 'starts on the tree');
    assert.equal(L.breath(P * 0.6, P), 1, 'dwells on the foreground');
    assert.equal(L.breath(P, P), 0, 'and comes back');
    let last = 0;
    for (let t = 0; t <= P / 2; t += 1) { const k = L.breath(t, P); assert.ok(k >= last - 1e-9 && k <= 1); last = k; }
});

// ---- The forest --------------------------------------------------------------------------------

test('forest: the same seed is the same forest; a clearing round the tree; neighbours to catch its light', () => {
    const cam = L.camera(1280, 800);
    const a = L.layout(7, cam), b = L.layout(7, cam), c = L.layout(8, cam);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    assert.notEqual(JSON.stringify(a.firs), JSON.stringify(c.firs));
    const T = cam.tree;
    for (const f of a.firs.filter(f => f.layer === 'mid')) assert.ok(Math.hypot(f.x - T.x, f.z - T.z) > 6, `a fir at ${f.x.toFixed(1)}, ${f.z.toFixed(1)} is in the clearing`);
    const lit = a.firs.filter(f => f.layer === 'mid' && L.warmAt(Math.hypot(f.x - T.x, f.z - T.z)) > 0.1);
    assert.ok(lit.length >= 2, `${lit.length} firs near enough to catch the light`);
    assert.ok(a.firs.some(f => f.layer === 'near'), 'big firs at the sides');
});

test('forest: one line of footprints, in from the side, up to the tree, and it stops there', () => {
    for (const [W, H, b] of SCREENS) {
        const cam = L.camera(W, H, b), lay = L.layout(3, cam), T = cam.tree, p = lay.prints;
        assert.ok(p.length > 10, `${W}×${H}: ${p.length} prints`);
        const end = p.at(-1), start = p[0];
        assert.ok(Math.hypot(end.x - T.x, end.z - T.z) < T.r + 1.2, `${W}×${H}: the last print is at the tree`);
        assert.ok(Math.hypot(start.x - T.x, start.z - T.z) > 6, 'the first is well away from it');
        for (let i = 1; i < p.length; i++) {
            assert.equal(p[i].side, -p[i - 1].side, 'left, right, left');
            const d = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
            assert.ok(d > 0.4 && d < 1.2, `a stride of ${d.toFixed(2)} m`);
        }
    }
});

test('the tree: bulbs on its cone, the back ones behind it, the star on top and last to light', () => {
    const cam = L.camera(1280, 800), lay = L.layout(5, cam, { bulbs: 150 }), T = cam.tree;
    assert.equal(lay.bulbs.length, 151);
    for (const b of lay.bulbs.filter(b => !b.star)) {
        assert.ok(b.y >= T.y && b.y <= T.y + T.h, 'within its height');
        const r = Math.hypot(b.x - T.x, b.z - T.z);
        assert.ok(r <= T.r * (1 - (b.y - T.y) / T.h) * 1.1 + 0.1, 'on or inside its cone');
        assert.ok(b.order >= 0 && b.order < 1);
    }
    assert.ok(lay.bulbs.some(b => b.front < -0.3) && lay.bulbs.some(b => b.front > 0.3), 'front and back');
    const star = lay.bulbs.find(b => b.star);
    assert.ok(star.y > T.y + T.h && star.order === 1, 'the star on top, last');
    // Lower bulbs come on first, on the whole.
    const low = lay.bulbs.filter(b => !b.star && b.h < 1.5), high = lay.bulbs.filter(b => !b.star && b.h > 5);
    const mean = l => l.reduce((s, b) => s + b.order, 0) / l.length;
    assert.ok(mean(low) < mean(high));
});

test('light: falls off with distance, gone by about 20 m; lights up bulb by bulb', () => {
    assert.equal(L.warmAt(0), 1);
    let last = 1;
    for (let d = 0.5; d < 30; d += 0.5) { const w = L.warmAt(d); assert.ok(w <= last); last = w; }
    assert.ok(L.warmAt(5) > 0.3 && L.warmAt(20) < 0.05 && L.warmAt(32) === 0);
    // Light-up: a bulb is dark before its turn and full after it; earlier turns first.
    const dur = 24;
    assert.equal(L.lightUp(0, 0.5, dur), 0);
    assert.equal(L.lightUp(dur, 0.5, dur), 1);
    assert.ok(L.lightUp(6, 0.1, dur) > L.lightUp(6, 0.5, dur));
    for (let t = 0; t < dur + 2; t += 0.25) assert.ok(L.lightUp(t + 0.25, 0.3, dur) >= L.lightUp(t, 0.3, dur));
});

test('light: every pattern stays in range; a filament lags the same at any frame rate', () => {
    const b = { phase: 0.37, along: 0.6, colour: 2 };
    for (const p of L.PATTERN_ORDER) for (let t = 0; t < 30; t += 0.07) { const v = L.level(p, t, b); assert.ok(v >= 0 && v <= 1, `${p} at ${t}: ${v}`); }
    assert.equal(L.level('steady', 12, b), 1);
    assert.ok(!L.moving('steady') && L.moving('twinkle'));
    const warm = fps => { let f = 0; for (let i = 0; i < fps * 0.3; i++) f = L.filament(f, 1, 1 / fps); return f; };
    near(warm(10), warm(120), 1e-9, 'filament');
});

// ---- The days ----------------------------------------------------------------------------------

test('days: the hour\'s look, the evening\'s dusk, Christmas, the moon\'s phase', () => {
    const at = s => new Date(s);
    assert.equal(L.lookAt(at('2026-12-10T12:00')), 'day');
    assert.equal(L.lookAt(at('2026-12-10T16:20')), 'dusk');
    assert.equal(L.lookAt(at('2026-12-10T21:00')), 'night');
    assert.equal(L.lookAt(at('2026-12-10T07:30')), 'dusk');
    assert.equal(L.lookAt(at('2026-12-10T03:00')), 'night');
    assert.ok(L.isEveningDusk(at('2026-12-10T16:20')) && !L.isEveningDusk(at('2026-12-10T07:30')));
    assert.equal(L.festive(at('2026-12-24T16:59')), null);
    assert.equal(L.festive(at('2026-12-24T17:00')), 'eve');
    assert.equal(L.festive(at('2026-12-25T09:00')), 'day');
    assert.equal(L.festive(at('2026-12-26T09:00')), null);
    assert.equal(L.festive(at('2026-06-24T20:00')), null);
    assert.equal(L.dayKey(at('2026-12-05T23:00')), '2026-12-05');
    // A new moon and a full moon from the almanac.
    const p0 = L.moonPhase(at('2024-01-11T11:57:00Z')), p1 = L.moonPhase(at('2024-01-25T17:54:00Z'));
    assert.ok(p0 < 0.02 || p0 > 0.98, `new moon: ${p0}`);
    near(p1, 0.5, 0.02, 'full moon');
});

test('brush: a stroke runs until the colour under it changes', () => {
    const w = 20, h = 3, data = new Uint8ClampedArray(w * h * 4);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { const i = (y * w + x) * 4; data[i] = x < 12 ? 40 : 220; data[i + 1] = data[i + 2] = 40; data[i + 3] = 255; }
    assert.equal(L.run(data, w, h, 2, 1, 1, 0, 30, 1), 9, 'stops at the edge of the colour');
    assert.equal(L.run(data, w, h, 2, 1, 1, 0, 5, 1), 5, 'or at its length');
});

// ---- The animals -------------------------------------------------------------------------------

test('animals: two-bone IK keeps every bone its length', () => {
    for (const [tx, ty] of [[0.1, -0.4], [0.3, -0.2], [-0.2, -0.45]]) {
        const [kx, ky] = A.ik2(0, 0, tx, ty, 0.26, 0.235, 1);
        near(Math.hypot(kx, ky), 0.26, 1e-9, 'upper');
        near(Math.hypot(tx - kx, ty - ky), 0.235, 1e-9, 'lower');
    }
    // Bent the way it's asked: a deer's knee forward, its hock back.
    const fwd = A.ik2(0, 0, 0, -0.4, 0.26, 0.235, 1), back = A.ik2(0, 0, 0, -0.4, 0.26, 0.235, -1);
    assert.ok(fwd[0] > 0 && back[0] < 0);
});

test('animals: a foot bearing weight stays put while the body walks over it (no sliding), at any frame rate', () => {
    for (const kind of ['deer', 'fox', 'bear']) {
        const K = A.KINDS[kind];
        for (const fps of [10, 30, 120]) {
            const a = A.make(kind, 40, -20, 20, () => 0.3, null);
            a.amp = 1; a.state = 'walk'; a.wait = 1e9; a.x = 0;
            let planted = null, worst = 0;
            for (let i = 0; i < fps * 3; i++) {
                A.step(a, 1 / fps, () => 0.99);
                a.amp = 1;
                const p = A.legPhase(K, a, 'nf'), P = A.pose(a), hx = a.x + P.legs.nf.hoof[0] * a.dir;
                if (p < K.stance * 0.95 && p > 0.02) { if (planted === null) planted = hx; worst = Math.max(worst, Math.abs(hx - planted)); }
                else planted = null;
            }
            assert.ok(worst < 0.004, `${kind} at ${fps} fps: a planted foot slid ${(worst * 1000).toFixed(1)} mm`);
        }
    }
});

test('animals: a deer walks in four beats; a fox trots in diagonal pairs', () => {
    const d = A.KINDS.deer.phases, f = A.KINDS.fox.phases;
    assert.deepEqual(new Set(Object.values(d)).size, 4, 'four different beats');
    assert.equal(f.nh, f.ff); assert.equal(f.nf, f.fh); assert.notEqual(f.nh, f.nf);
    // Bones keep their lengths through the stride, and the feet never go under the snow.
    for (const kind of ['deer', 'fox', 'bear']) {
        const K = A.KINDS[kind], a = A.make(kind, 40, -20, 20, () => 0.5, null);
        a.amp = 1;
        for (let k = 0; k < 24; k++) {
            a.phase = k / 24;
            const P = A.pose(a);
            for (const [name, leg] of Object.entries(P.legs)) {
                const L2 = leg.fore ? K.fore : K.hind;
                assert.ok(leg.hoof[1] >= -1e-9, `${kind} ${name} under the snow`);
                near(Math.hypot(leg.knee[0] - leg.root[0], leg.knee[1] - leg.root[1]), L2.l1, 1e-6, `${kind} ${name} upper`);
            }
        }
    }
});

test('animals: in from beyond one edge, a few stops (head up, then down to the snow), out beyond the other', () => {
    for (const kind of ['deer', 'fox', 'bear']) {
        for (const fps of [10, 60]) {
            let seed = 9;
            const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            const x0 = -15, x1 = 15, a = A.make(kind, 40, x0, x1, R, null), K = A.KINDS[kind];
            assert.ok(a.x < x0 - K.length || a.x > x1 + K.length, `${kind}: starts out of view (${a.x.toFixed(1)})`);
            const states = new Set(), from = a.dir;
            let t = 0, lastX = a.x, prints = 0, lowest = 9, highest = -9;
            while (!a.done && t < 600) {
                prints += A.step(a, 1 / fps, R).length;
                assert.ok(Math.abs(a.x - lastX) <= K.speed / fps + 1e-9, 'never jumps');
                lastX = a.x; t += 1 / fps; states.add(a.state);
                // The nose: the head's length on from where the neck meets it.
                const P = A.pose(a), nose = P.nose ? P.nose[1] : P.head[1] + Math.sin(P.hAng) * (kind === 'deer' ? 0.34 : 0.19);
                lowest = Math.min(lowest, nose); highest = Math.max(highest, P.head[1]);
            }
            assert.ok(a.done, `${kind} at ${fps} fps never left (${a.x.toFixed(1)} after ${t.toFixed(0)} s)`);
            assert.ok(from > 0 ? a.x > x1 + K.length : a.x < x0 - K.length, 'and leaves out the far side, out of view');
            assert.ok(a.stops >= 1 && a.stops <= a.maxStops, `${a.stops} stops`);
            assert.ok(states.has('alert') && states.has('walk'), [...states].join());
            assert.ok(prints > (x1 - x0) / K.stride * 2, `${prints} prints across ${x1 - x0} m`);
            if (states.has('graze')) assert.ok(lowest < K.height * 0.12, `${kind} gets its nose down to the snow (${lowest.toFixed(2)})`);
            assert.ok(highest > K.height * 0.7, `${kind} carries its head up`);
        }
    }
});

// ---- How often, and the bear --------------------------------------------------------------------

test('animals: often is four times as often as rare; off never; a bear about one visit in five', () => {
    const lo = () => 0, hi = () => 1 - 1e-12;
    for (const first of [true, false]) {
        near(A.nextVisit('rare', first, lo) / A.nextVisit('often', first, lo), 4, 1e-9, `the soonest ${first ? 'first' : 'next'}`);
        near(A.nextVisit('rare', first, hi) / A.nextVisit('often', first, hi), 4, 1e-6, `the latest ${first ? 'first' : 'next'}`);
    }
    // Rare is the rate it always was: first after 1 to 2.5 minutes, then every 200 to 480 s.
    assert.deepEqual([A.nextVisit('rare', true, lo), A.nextVisit('rare', false, lo)], [60, 200]);
    near(A.nextVisit('rare', false, hi), 480, 1e-6, 'rare at the latest');
    // Often: the first within 15 to 37.5 s, then every 50 s to 2 minutes.
    assert.deepEqual([A.nextVisit('often', true, lo), A.nextVisit('often', false, lo)], [15, 50]);
    near(A.nextVisit('often', false, hi), 120, 1e-6, 'often at the latest');
    assert.equal(A.nextVisit('off', true, lo), Infinity);
    // Which kind.
    let seed = 3;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = { deer: 0, fox: 0, bear: 0 };
    for (let i = 0; i < 20000; i++) n[A.pickKind(R)]++;
    near(n.bear / 20000, 0.2, 0.015, 'a bear one visit in five');
    assert.ok(n.bear < n.fox && n.bear < n.deer, `the bear the rarest: ${JSON.stringify(n)}`);
});

test('animals: the old on/off setting carries over (on was the default, as often is now)', () => {
    assert.equal(A.mode(true), 'often');
    assert.equal(A.mode(false), 'off');
    for (const m of ['often', 'rare', 'off']) assert.equal(A.mode(m), m);
    assert.equal(A.mode('sometimes'), 'often');
    // The defaults and the panel agree on the choice.
    const got = {}, ctx = vm.createContext({ WP: { defaults: (id, d) => { got.d = d; }, schema: (id, s) => { got.s = s; } } });
    for (const f of ['defaults.js', 'settings.js']) vm.runInContext(readFileSync(join(WEB, 'wallpapers/lone-tree', f), 'utf8'), ctx);
    assert.equal(got.d.animals, 'often');
    assert.equal(got.d.configVersion, 1, 'kept at 1, so a saved animals: false survives to be read as off');
    assert.equal(got.s.find(c => c.key === 'animals').options.map(o => o[0]).join(), 'often,rare,off');
});

test('animals: the bear ambles in four beats close to a pace, plantigrade (heel down, heel first off)', () => {
    const K = A.KINDS.bear, ph = K.phases;
    assert.equal(new Set(Object.values(ph)).size, 4, 'four beats');
    // Each hind foot is followed quickly by the fore on its side: lateral pairs, not together.
    for (const s of ['n', 'f']) { const lag = ((ph[s + 'f'] - ph[s + 'h']) % 1 + 1) % 1; assert.ok(lag > 0.05 && lag < 0.2, `${s}: fore ${lag} after hind`); }
    assert.ok(K.height < A.KINDS.deer.height * 0.6 && K.length < A.KINDS.deer.length, 'a yearling, smaller than the deer');
    const a = A.make('bear', 34, -20, 20, () => 0.3, null);
    a.state = 'walk'; a.wait = 1e9; a.maxStops = 0; a.x = 0;
    let flat = 0, peeled = 0;
    for (let i = 0; i < 600; i++) {
        A.step(a, 1 / 60, () => 0.99);
        const p = A.legPhase(K, a, 'nh'), L = A.pose(a).legs.nh;
        if (a.amp < 0.9) continue;
        if (p > 0.1 && p < K.stance * 0.5) { assert.ok(L.heel[1] < 1e-9 && L.hoof[1] < 1e-9, 'mid-stance: heel and toe both on the snow'); flat++; }
        if (p > K.stance * 0.85 && p < K.stance) { assert.ok(L.heel[1] > 0.03 && L.hoof[1] < 1e-9, 'late stance: the heel up first, the toe still down'); peeled++; }
        near(Math.hypot(L.knee[0] - L.root[0], L.knee[1] - L.root[1]), K.hind.l1, 1e-6, 'thigh');
    }
    assert.ok(flat > 10 && peeled > 3, `${flat} flat, ${peeled} peeling`);
});

test('animals: the bear\'s planted feet hold still through a stop, a rear and the walk on, at any frame rate', () => {
    for (const fps of [10, 30, 120]) {
        const a = A.make('bear', 34, -20, 20, () => 0.3, null);
        a.x = -6; a.dir = 1; a.treeX = 0; a.willRear = true; a.maxStops = 2; a.wait = 1e9;
        const planted = {}, worst = { nh: 0, nf: 0, fh: 0, ff: 0 }, states = new Set();
        let maxRear = 0;
        for (let i = 0; i < fps * 40 && !a.done; i++) {
            A.step(a, 1 / fps, () => 0.5);
            states.add(a.state); maxRear = Math.max(maxRear, a.rear);
            const P = A.pose(a);
            for (const leg of Object.keys(worst)) {
                const f = a.feet[leg], hx = a.x + P.legs[leg].hoof[0] * a.dir;
                // A forepaw in the air while rearing isn't planted; it comes back down where it was.
                if (f.down && !(leg[1] === 'f' && a.rear > 0)) {
                    if (planted[leg] === undefined) planted[leg] = hx;
                    worst[leg] = Math.max(worst[leg], Math.abs(hx - planted[leg]));
                } else if (!f.down) planted[leg] = undefined;
            }
        }
        for (const [leg, w] of Object.entries(worst)) assert.ok(w < 0.004, `bear ${leg} at ${fps} fps: a planted foot slid ${(w * 1000).toFixed(1)} mm`);
        assert.ok(states.has('rear') && maxRear > 0.99, `it reared by the tree at ${fps} fps (${[...states]})`);
        assert.ok(a.reared && a.x > 0, 'and went on');
    }
});

test('animals: the bear stands to look, its body turned up about the hips, forepaws off the snow, then down', () => {
    const K = A.KINDS.bear, a = A.make('bear', 34, -20, 20, () => 0.3, null);
    a.x = 0; a.amp = 1; a.state = 'walk'; a.wait = 1e9; a.maxStops = 0;
    for (let i = 0; i < 120; i++) A.step(a, 1 / 60, () => 0.5);
    const before = A.pose(a);
    a.state = 'rear'; a.t = 0; a.wait = 3;
    for (let i = 0; i < 150; i++) A.step(a, 1 / 60, () => 0.5);
    const up = A.pose(a);
    assert.equal(a.rear, 1);
    assert.ok(up.head[1] > before.head[1] + 0.4, `the head up (${before.head[1].toFixed(2)} to ${up.head[1].toFixed(2)})`);
    assert.ok(up.legs.nf.hoof[1] > 0.25 && up.legs.ff.hoof[1] > 0.25, 'forepaws hanging in front of the chest');
    assert.ok(up.legs.nh.heel[1] < 1e-9 && up.legs.fh.heel[1] < 1e-9, 'standing on flat soles');
    for (const L of Object.values(up.legs)) near(Math.hypot(L.knee[0] - L.root[0], L.knee[1] - L.root[1]), L.fore ? K.fore.l1 : K.hind.l1, 1e-6, 'bones keep their lengths');
    for (let i = 0; i < 240 && a.state === 'rear'; i++) A.step(a, 1 / 60, () => 0.5);
    assert.equal(a.state, 'alert'); assert.equal(a.rear, 0);
});
