// Unit tests for Aurora Cabin's pure logic (web/wallpapers/aurora-cabin/
// cabin-logic.js): no pink anywhere, the camera and the cabin's frame, the
// windows' pools, the layout, the decorations, the aurora (the same every
// night for a date, green, sensible through the night) and the smoke.
// Loaded into a Node vm as the stage loads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../../web');
const context = vm.createContext({});
for (const file of ['lone-tree/lone-logic.js', 'aurora-cabin/cabin-logic.js']) {
    vm.runInContext(readFileSync(join(WEB, 'wallpapers', file), 'utf8'), context, { filename: file });
}
const C = vm.runInContext('CabinLogic', context);
const art = readFileSync(join(WEB, 'wallpapers/aurora-cabin/cabin-art.js'), 'utf8');
const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('colour: no pink in the palettes, the lamp, the aurora or the looks', () => {
    for (const [name, p] of Object.entries(C.PALETTES)) {
        for (const c of p.colours) assert.ok(!C.isPink(C.hexRgb(c)), `${name} ${c}`);
        assert.ok(!C.isPink(p.pool), `${name} pool`);
    }
    assert.ok(!C.isPink(C.LAMP) && !C.isPink(C.AURORA_LIGHT));
    for (const teal of [0, 0.5, 1]) for (const act of [0, 0.5, 1, 1.6]) for (const [, col, a] of C.auroraProfile(teal, act)) {
        assert.ok(!C.isPink(col), `aurora ${col} at teal ${teal}, act ${act}`);
        const { h } = C.hue(col);
        if (a > 0.2) assert.ok(h > 100 && h < 200, `the bright aurora is green to teal: ${col} (${h})`);
    }
    // Every colour written in the painting.
    for (const m of art.matchAll(/\[(\d{1,3}), (\d{1,3}), (\d{1,3})\]/g)) {
        const rgb = m.slice(1, 4).map(Number);
        assert.ok(!C.isPink(rgb), `cabin-art.js has ${rgb}`);
    }
});

test('camera: the cabin sits where it should, on landscape and portrait, above the bottom inset', () => {
    for (const [W, H, bottom] of [[1280, 800, 0], [1920, 1080, 0], [412, 915, 48], [800, 1280, 0]]) {
        const cam = C.camera(W, H, bottom);
        const cab = cam.cabin, at = (u, v) => { const q = C.cabinPoint(cab, u, v, 0); return C.project(cam, q.x, q.y, q.z); }, [fx, fy] = at(0, 0);
        assert.ok(fx > 0 && fx < W, `${W}×${H}: the cabin's corner on screen (${fx})`);
        assert.ok(fy < H - bottom - 20, `${W}×${H}: its foot above the inset (${fy})`);
        assert.ok(cam.hY > 0.2 * H && cam.hY < 0.8 * H, `${W}×${H}: the horizon ${cam.hY}`);
        const [rx] = at(cab.L, 0);
        assert.ok(rx < W, `${W}×${H}: the far corner on screen`);
        // worldX inverts sx.
        assert.ok(close(C.sx(cam, C.worldX(cam, 300, 40), 40), 300, 1e-6));
    }
});

test('the cabin frame: cabinLocal inverts cabinPoint; the ridge is above the eaves', () => {
    const cam = C.camera(1280, 800), cab = cam.cabin;
    for (const [u, v] of [[0, 0], [3, 2], [cab.L, cab.D], [-1, -2]]) {
        const p = C.cabinPoint(cab, u, v, 0), q = C.cabinLocal(cab, p.x, p.z);
        assert.ok(close(q.u, u, 1e-9) && close(q.v, v, 1e-9), JSON.stringify({ u, v, q }));
    }
    assert.ok(C.cabinRidge(cab) > cab.hw + 1.5);
    assert.ok(C.porchEave(cab, 2) < cab.hw && C.porchEave(cab, 2) > 2.1, 'the porch roof clears a head');
});

test('the windows throw pools: on the snow in front, the panes apart, farther from the wall as they rise', () => {
    const cam = C.camera(1280, 800), cab = cam.cabin, ops = C.openings(cab);
    for (const w of ops.windows) {
        const pool = C.windowPool(cam, cab, w);
        assert.ok(pool.panes.length >= 4, `${w.wall}: ${pool.panes.length} panes`);
        for (const q of pool.panes) {
            for (const p of q) {
                const l = C.cabinLocal(cab, p.x, p.z);
                if (w.wall === 'front') assert.ok(l.v < 0, 'in front of the front wall');
                else assert.ok(l.u < 0, 'beyond the gable');
                assert.ok(Math.abs(p.y - C.surface(cam, p.x, p.z)) < 0.05, 'on the surface');
            }
        }
    }
});

test('layout: the same for a seed; no trees on the ice or in front of the cabin; bulbs on the cabin', () => {
    const cam = C.camera(1280, 800), a = C.layout(7, cam), b = C.layout(7, cam), cab = cam.cabin;
    assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
    assert.ok(a.firs.length > 60);
    for (const f of a.firs) {
        assert.ok(!C.onLake(cam, f.x, f.z), 'a fir on the ice');
        const l = C.cabinLocal(cab, f.x, f.z);
        assert.ok(!(l.u > -1 && l.u < cab.L + 0.5 && l.v > -9 && l.v < cab.D), `a fir in the cabin or its yard: ${JSON.stringify(l)}`);
        assert.ok(!(l.u > cab.L && l.u < cab.L + 3.8 && l.v > -1 && l.v < 2), `a fir in the woodpile: ${JSON.stringify(l)}`);
    }
    for (let i = 1; i < a.firs.length; i++) assert.ok(a.firs[i].z <= a.firs[i - 1].z, 'sorted far to near');
    assert.ok(a.eaves.length > 20 && a.porch.length > 8 && a.treeBulbs.length > 30);
    assert.ok(a.treeBulbs.some(b => b.star));
    assert.notDeepEqual(JSON.parse(JSON.stringify(C.layout(8, cam).firs)), JSON.parse(JSON.stringify(a.firs)));
});

test('decorations: in season from December to Twelfth Night; levels; custom by toggle', () => {
    const on = { decorations: 'season' };
    assert.equal(C.decorFor(on, new Date(2026, 11, 1)).size, C.DECOR.length);
    assert.equal(C.decorFor(on, new Date(2027, 0, 6)).size, C.DECOR.length);
    assert.equal(C.decorFor(on, new Date(2027, 0, 8)).size, 0);
    assert.equal(C.decorFor(on, new Date(2026, 10, 30)).size, 0);
    assert.equal(C.decorFor({ decorations: 'none' }, new Date(2026, 11, 24)).size, 0);
    assert.deepEqual([...C.decorFor({ decorations: 'simple' }, new Date(2026, 5, 1))].sort(), ['candles', 'lantern', 'wreath']);
    const custom = { decorations: 'custom' };
    for (const d of C.DECOR) custom[C.DECOR_KEYS[d]] = d === 'sled' || d === 'tree';
    assert.deepEqual([...C.decorFor(custom, new Date(2026, 5, 1))].sort(), ['sled', 'tree']);
    // Every decoration has its setting.
    const defaults = readFileSync(join(WEB, 'wallpapers/aurora-cabin/defaults.js'), 'utf8');
    for (const k of Object.values(C.DECOR_KEYS)) assert.match(defaults, new RegExp(`\\b${k}:`));
});

test('the aurora: one display a night (noon to noon), mixed over a season, peaks before midnight', () => {
    const a = C.auroraNight(new Date(2026, 11, 7, 22)), b = C.auroraNight(new Date(2026, 11, 8, 3));
    assert.deepEqual(a, b, 'the small hours belong to the evening before');
    assert.deepEqual(a, C.auroraNight(new Date(2026, 11, 7, 13)));
    const words = new Set();
    for (let d = 1; d <= 90; d++) {
        const n = C.auroraNight(new Date(2026, 9, d, 22));
        assert.ok(n.strength > 0.1 && n.strength <= 1 && n.kp >= 1 && n.kp <= 9);
        words.add(n.word);
    }
    assert.ok(words.size >= 3, [...words].join());
    assert.ok(C.auroraHour(23.2) > C.auroraHour(19) && C.auroraHour(23.2) > C.auroraHour(5));
    const night = { strength: 0.6 };
    for (let t = 0; t < 3600; t += 37) {
        const v = C.auroraActivity(night, 22, t);
        assert.ok(v >= 0 && v <= 1.6);
    }
    assert.ok(C.auroraActivity(night, 22, 100, 0.7) > C.auroraActivity(night, 22, 100, 0));
});

test('the curtains: deterministic, in the sky, moving slowly', () => {
    const cs = C.curtains(7), again = C.curtains(7);
    assert.deepEqual(cs, again);
    for (const c of cs) for (let f = 0; f <= 1; f += 0.05) {
        const s = C.curtainAt(c, f, 300, 300, 0.6), s2 = C.curtainAt(c, f, 300.1, 300.1, 0.6);
        assert.ok(s.lo > 0 && s.hi > s.lo && s.sheet >= 0 && s.sheet <= 1.01 && s.cluster >= 0 && s.cluster <= 1, JSON.stringify(s));
        assert.ok(Math.abs(s.x - s2.x) < 0.01, 'a tenth of a second moves it little');
    }
});

// The jerk Aurora Cabin had (SPEC §10.53.2): a rate × act × the epoch's
// seconds, so the faintest change of activity re-scrambled the folds and
// rays. Now act only scales amplitudes: a frame's worth of change in act and
// time moves the curtain about as little as time alone.
test('the curtains move continuously: a frame later is a hair away, whatever the activity does', () => {
    const fieldAt = (c, m, t, act) => Array.from({ length: 101 }, (_, i) => C.curtainAt(c, i / 100, m, t, act));
    const gap = (a, b, k) => Math.max(...a.map((p, i) => Math.abs(p[k] - b[i][k])));
    for (const c of C.curtains(7)) {
        const pace = C.auroraPace(0.6), dt = 1 / 60;
        const A = fieldAt(c, 200, 200, 0.6), B = fieldAt(c, 200 + dt * pace, 200 + dt, 0.6004);
        assert.ok(gap(A, B, 'x') < 0.0015, `folds jump ${gap(A, B, 'x')}`);
        assert.ok(gap(A, B, 'sheet') < 0.01 && gap(A, B, 'lo') < 0.002, `brightness or hem jumps: ${gap(A, B, 'sheet')}, ${gap(A, B, 'lo')}`);
        // The rays at a point change at about 1 Hz at most (the green line's 0.7 s glow), even running fast.
        const fast = C.auroraPace(1.6);
        let worst = 0;
        for (let i = 0; i <= 200; i++) {
            const f = i / 200, r0 = C.rays(c, f, C.rayPhases(c, 50, 50)), r1 = C.rays(c, f, C.rayPhases(c, 50 + dt * fast, 50 + dt));
            worst = Math.max(worst, Math.abs(r1 - r0) / dt);
        }
        assert.ok(worst < 6, `a ray brightens at ${worst.toFixed(2)}/s at most`);
    }
    // Quiet arcs drift; an active display runs (folds and rays travel along it), within reason.
    assert.ok(C.auroraPace(0.2) < 0.45 && C.auroraPace(1) > 0.9 && C.auroraPace(1.6) < 1.8);
    for (const c of C.curtains(7)) {
        assert.ok(c.ray * C.auroraPace(1.6) < 0.04 && c.wave * C.auroraPace(1.6) < 0.1, 'never faster than real rays and waves can look from this far');
        assert.ok(c.fold * C.auroraPace(0.3) > 0.001, 'never frozen');
    }
});

test('smoke: rises and slows, spreads, drifts downwind, thins out and ends; the same at any frame rate', () => {
    const run = dt => { const p = { x: 0, y: 0, age: 0, seed: 3, life: 10, r: 0, a: 0 }; let alive = true, peak = 0; while (alive && p.age < 20) { alive = C.smokeStep(p, dt, 0.8, 50); peak = Math.max(peak, p.a); } return { p, peak }; };
    const fast = run(1 / 120), slow = run(1 / 10);
    assert.ok(fast.p.age >= 10 && slow.p.age >= 10, 'it ends');
    assert.ok(fast.p.y > 2 && fast.p.x < -1, `it rose and drifted: ${JSON.stringify(fast.p)}`);
    assert.ok(Math.abs(fast.p.y - slow.p.y) < 0.5, `10 fps and 120 fps agree: ${fast.p.y} vs ${slow.p.y}`);
    assert.ok(fast.peak > 0.9 && fast.p.a < 0.05, 'fades in, then out');
});

test('lights: the lamps lit by night and dusk, a glow by day', () => {
    assert.equal(C.houseLevel('night'), 1);
    assert.equal(C.houseLevel('dusk'), 1);
    assert.ok(C.houseLevel('day') < 0.5 && C.houseLevel('day') > 0);
});
