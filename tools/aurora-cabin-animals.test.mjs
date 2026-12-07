// Unit tests for Aurora Cabin's animals (web/wallpapers/aurora-cabin/
// cabin-animals.js, on Lone Tree's lone-animals.js): the herd, the fox's
// pounce, the raccoon's stand, the squirrel's bound, the hours, how often,
// and that nothing slides or jumps at any frame rate. Loaded into a Node vm
// as the stage loads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../web');
const context = vm.createContext({});
for (const file of ['bokeh-christmas/bokeh-optics.js', 'lone-tree/lone-logic.js', 'lone-tree/lone-art.js', 'lone-tree/lone-animals.js', 'aurora-cabin/cabin-animals.js']) {
    vm.runInContext(readFileSync(join(WEB, 'wallpapers', file), 'utf8'), context, { filename: file });
}
const C = vm.runInContext('CabinAnimals', context);
const L = vm.runInContext('LoneLogic', context);
const KINDS = ['reindeer', 'fox', 'raccoon', 'squirrel'];
const view = kind => { const z = C.KINDS[kind].z; return { z, x0: -z * 0.6, x1: z * 0.6 }; };

function hue(rgb) {
    const [r, g, b] = rgb.map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return { h: 0, s: 0 };
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: d / max };
}
const pink = rgb => { const { h, s } = hue(rgb); return s > 0.2 && h > 280 && h < 352; };

test('colour: no pink in any coat, nor in the coats as the scene lights them', () => {
    for (const [kind, A] of Object.entries(C.ALBEDO)) for (const [k, v] of Object.entries(A)) assert.ok(!pink(v.map(x => x * 255)), `${kind}.${k}`);
    const lights = [
        { amb: [0.3, 0.36, 0.56], warm: 0.6, warmTint: [1, 0.72, 0.42], aurora: 0.8, auroraTint: [0.35, 1, 0.72], eyeShine: 1 },
        { amb: [0.8, 0.82, 0.88], warm: 0, aurora: 0 },
    ];
    for (const light of lights) for (const kind of KINDS) for (const [k, v] of Object.entries(C.colours(kind, light))) {
        const m = typeof v === 'string' && v.match(/rgba?\((\d+),(\d+),(\d+)/);
        if (m) assert.ok(!pink([+m[1], +m[2], +m[3]]), `${kind}.${k}: ${v}`);
    }
});

test('hours: never a squirrel at night, never a raccoon by day, and each hour\'s kinds all come', () => {
    const R = L.rng(9);
    for (const look of ['day', 'dusk', 'night']) {
        const seen = new Set();
        for (let i = 0; i < 3000; i++) { const k = C.pickKind(R, look); assert.ok(C.HOURS[k].includes(look), `${k} at ${look}`); seen.add(k); }
        assert.deepEqual([...seen].sort(), KINDS.filter(k => C.HOURS[k].includes(look)).sort(), look);
    }
    let night = 0, day = 0;
    for (let i = 0; i < 4000; i++) { if (C.pickKind(R, 'night') === 'reindeer') night++; if (C.pickKind(R, 'day') === 'reindeer') day++; }
    assert.ok(night > day, 'reindeer a bit likelier at night');
});

test('how often: often four times rare, off never', () => {
    for (const first of [true, false]) for (const r of [0, 0.5, 0.999]) {
        const R = () => r;
        assert.ok(Math.abs(C.nextVisit('rare', first, R) / C.nextVisit('often', first, R) - 4) < 1e-9);
    }
    assert.equal(C.nextVisit('off', true, Math.random), Infinity);
});

test('made out of view, walking in: one of each, a herd of three to six for reindeer', () => {
    const R = L.rng(4);
    for (const kind of KINDS) for (let n = 0; n < 20; n++) {
        const v = view(kind), all = C.make(kind, { ...v, R });
        if (kind === 'reindeer') assert.ok(all.length >= 3 && all.length <= 6, `herd of ${all.length}`);
        else assert.equal(all.length, 1);
        const E = C.EXTENT[kind];
        for (const a of all) {
            assert.ok(a.dir > 0 ? a.x + E.front < v.x0 : a.x - E.front > v.x1, `${kind} made in view`);
            assert.equal(a.kind, kind);
        }
    }
});

// Run a whole visit at a frame rate: every actor's moves each step, prints, the poses.
function visit(kind, fps, seed, o = {}) {
    const R = L.rng(seed), v = view(kind), all = C.make(kind, { ...v, R, ...o });
    const dt = 1 / fps, log = [];
    for (let t = 0; t < 900 && all.some(a => !a.done); t += dt) {
        for (const a of all) {
            if (a.done) continue;
            const x = a.x, p = C.step(a, dt, R);
            log.push({ a, dx: a.x - x, state: a.state, prints: p.length, P: C.pose(a) });
        }
        if (o.each) o.each(all);
    }
    return { all, log, v };
}

test('a whole visit at 10 and 60 fps: in, about its business, out the far side, never a jump', () => {
    for (const kind of KINDS) for (const fps of [10, 60]) for (const seed of [1, 2, 3]) {
        const { all, log, v } = visit(kind, fps, seed, { targetX: kind === 'raccoon' ? 1 : undefined });
        for (const a of all) {
            assert.ok(a.done, `${kind} at ${fps} fps (seed ${seed}) never left`);
            assert.ok(a.dir > 0 ? a.x > v.x1 : a.x < v.x0, `${kind} left inside the view`);
        }
        const K = C.KINDS[kind], top = (kind === 'fox' ? 1.3 / 0.82 : (K.speed || 1)) * 1.25 / fps + 1e-6;
        for (const e of log) assert.ok(Math.abs(e.dx) <= top, `${kind} jumped ${e.dx.toFixed(3)} m in a ${e.state} step at ${fps} fps`);
        assert.ok(log.some(e => e.prints > 0), `${kind} left no prints`);
        const states = new Set(log.map(e => e.state));
        if (kind !== 'reindeer') assert.ok(states.size >= 3, `${kind} only ${[...states]}`);
    }
});

test('the herd keeps its spacing: single file, never closer than a body\'s length', () => {
    for (const fps of [10, 30, 120]) for (const seed of [5, 6, 7, 8]) {
        let minGap = Infinity, stopped = false;
        visit('reindeer', fps, seed, {
            each: all => {
                for (let i = 1; i < all.length; i++) if (!all[i].done && !all[i - 1].done) minGap = Math.min(minGap, (all[i - 1].x - all[i].x) * all[i].dir);
                if (all.some(a => a.state === 'hold')) stopped = true;
            },
        });
        assert.ok(minGap > C.KINDS.reindeer.length, `${fps} fps seed ${seed}: closed to ${minGap.toFixed(2)} m`);
        assert.ok(stopped, 'the followers stop when the leader stops');
    }
});

// A foot's world x while it bears weight (local hoof/toe → world).
const footX = (a, P, leg) => a.x + P.legs[leg].hoof[0] * a.dir;

test('no sliding feet: the reindeer\'s walk, the raccoon\'s amble, stand and stops, at 10, 30 and 120 fps', () => {
    for (const fps of [10, 30, 120]) {
        // Reindeer: the leader's steady walk.
        {
            const R = L.rng(3), v = view('reindeer'), [a] = C.make('reindeer', { ...v, R, dir: 1 });
            a.maxStops = 0; a.amp = 1;
            const K = C.KINDS.reindeer, pin = {};
            let worst = 0;
            for (let t = 0; t < 12; t += 1 / fps) {
                C.step(a, 1 / fps, R);
                const P = C.pose(a);
                for (const leg of ['nh', 'nf', 'fh', 'ff']) {
                    const p = ((a.phase + K.phases[leg]) % 1 + 1) % 1, down = p < K.stance - 0.02 && p > 0.02;
                    if (!down) { delete pin[leg]; continue; }
                    const x = footX(a, P, leg);
                    if (pin[leg] === undefined) pin[leg] = x; else worst = Math.max(worst, Math.abs(x - pin[leg]));
                }
            }
            assert.ok(worst < 0.004, `reindeer at ${fps} fps: a foot slid ${(worst * 1000).toFixed(1)} mm`);
        }
        // Raccoon: walk, stops, the stand at the window, and on.
        {
            const R = L.rng(11), v = view('raccoon'), [a] = C.make('raccoon', { ...v, R, dir: 1, targetX: 0 });
            a.willRear = true;
            const pin = {};
            let worst = 0, stood = false;
            for (let t = 0; t < 200 && !a.done; t += 1 / fps) {
                C.step(a, 1 / fps, R);
                if (a.rear > 0.9) stood = true;
                const P = C.pose(a);
                for (const leg of ['nh', 'nf', 'fh', 'ff']) {
                    const down = a.feet?.[leg]?.down && !(leg[1] === 'f' && a.rear > 0);
                    if (!down) { delete pin[leg]; continue; }
                    const x = footX(a, P, leg);
                    if (pin[leg] === undefined) pin[leg] = x; else worst = Math.max(worst, Math.abs(x - pin[leg]));
                }
            }
            assert.ok(stood, `the raccoon stood at ${fps} fps`);
            assert.ok(worst < 0.004, `raccoon at ${fps} fps: a foot slid ${(worst * 1000).toFixed(1)} mm`);
        }
    }
});

test('the raccoon stands at the window on its hind legs, then comes down and goes on', () => {
    const R = L.rng(2), v = view('raccoon'), [a] = C.make('raccoon', { ...v, R, dir: -1, targetX: 2 });
    a.willRear = true;
    let up = 0, came = false, headTop = 0;
    for (let t = 0; t < 300 && !a.done; t += 1 / 30) {
        C.step(a, 1 / 30, R);
        if (a.rear > 0.9) { up++; headTop = Math.max(headTop, C.pose(a).head[1]); }
        if (a.reared && a.rear === 0) came = true;
    }
    assert.ok(up > 30, 'it stands for a while');
    assert.ok(headTop > 0.3, `its head up at ${headTop.toFixed(2)} m`);
    assert.ok(came && a.done, 'down again, and away');
});

test('the fox\'s pounce: listens, leaps high, lands ahead, nose into the snow, a crater; pulls out and trots on', () => {
    for (const fps of [10, 30, 60]) {
        const R = L.rng(21), v = view('fox'), [a] = C.make('fox', { ...v, R, dir: 1 });
        a.x = v.x0 + 3; a.walked = 99; a.maxStops = 0;
        let lift = 0, from = null, to = null, buried = false, crater = null;
        const seen = [];
        for (let t = 0; t < 20 && !(a.pounces >= 1 && a.state === 'walk' && a.t > 1); t += 1 / fps) {
            const st = a.state;
            for (const p of C.step(a, 1 / fps, R)) if (p.crater) crater = p;
            if (a.state !== st) seen.push(a.state);
            if (a.state === 'leap' && from === null) from = a.leapFrom;
            if (a.state === 'dive' && to === null) to = a.x;
            lift = Math.max(lift, a.lift || 0);
            const P = C.pose(a);
            if (P.tilt !== undefined) {
                // The nose in the world: the head's tip, turned and lifted with the body.
                const nl = [P.head[0] + Math.cos(P.hAng) * 0.19, P.head[1] + Math.sin(P.hAng) * 0.19];
                const dx = nl[0] - P.pivot[0], dy = nl[1] - P.pivot[1];
                const y = P.pivot[1] + dx * Math.sin(P.tilt) + dy * Math.cos(P.tilt) + P.lift;
                if (a.state === 'dive' && y < -0.03) buried = true;
            }
        }
        assert.deepEqual(seen.slice(0, 6), ['listen', 'crouch', 'leap', 'dive', 'pull', 'shake'], `${fps} fps: ${seen}`);
        assert.ok(lift > 0.6 && lift < 1.1, `${fps} fps: it rose ${lift.toFixed(2)} m`);
        assert.ok(to - from > 1.0 && to - from < 1.6, `${fps} fps: landed ${(to - from).toFixed(2)} m ahead`);
        assert.ok(buried, `${fps} fps: the nose never went under the snow`);
        assert.ok(crater && crater.x > from + 1, `${fps} fps: the crater is ahead, where it dived`);
        assert.equal(a.state, 'walk');
    }
});

test('the squirrel bounds: the hind feet come down ahead of the fore, in fours; planted feet hold; it sits up', () => {
    for (const fps of [10, 30, 120]) {
        const R = L.rng(8), v = view('squirrel'), [a] = C.make('squirrel', { ...v, R, dir: -1 });
        const prints = [];
        let sat = false, worst = 0, pin = null;
        for (let t = 0; t < 60 && !a.done; t += 1 / fps) {
            prints.push(...C.step(a, 1 / fps, R));
            if (a.sit > 0.95) sat = true;
            // The fore paws hold their place while down.
            const F = C.squirrelFeet(a.phase);
            if (a.state === 'bound' && F.foreDown && a.phase > 0.01) {
                const x = a.x + F.fore[0] * a.dir;
                if (pin === null) pin = x; else worst = Math.max(worst, Math.abs(x - pin));
            } else pin = null;
        }
        assert.ok(a.done && sat, `${fps} fps: done ${a.done}, sat ${sat}`);
        assert.ok(worst < 0.004, `${fps} fps: a fore paw slid ${(worst * 1000).toFixed(1)} mm`);
        // Groups: two fore then two hind, the hind further along the way it goes.
        let groups = 0;
        for (let i = 0; i + 3 < prints.length; i++) {
            if (prints[i].fore && prints[i + 1].fore && !prints[i + 2].fore && !prints[i + 3].fore) {
                assert.ok((prints[i + 2].x - prints[i].x) * a.dir > 0.02, 'the hind pair ahead of the fore');
                groups++;
            }
        }
        assert.ok(groups > 5, `${fps} fps: ${groups} groups of four`);
    }
});

test('Lone Tree\'s animals are as they were: a.K and a.like are optional', () => {
    const A = vm.runInContext('LoneAnimals', context), R = L.rng(1);
    const a = A.make('bear', 34, -20, 20, R);
    for (let i = 0; i < 300; i++) A.step(a, 1 / 30, R);
    const P = A.pose(a);
    assert.equal(P.kind, 'bear');
    assert.ok(a.prints.every(p => p.kind === 'bear'));
});
