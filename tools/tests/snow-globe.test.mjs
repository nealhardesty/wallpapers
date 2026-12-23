// Unit tests for Snow Globe's pure logic
// (web/wallpapers/snow-globe/globe-logic.js), loaded into a Node vm as the
// stage loads it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../../web');
const FILE = 'wallpapers/snow-globe/globe-logic.js';
const context = vm.createContext({});
vm.runInContext(readFileSync(join(WEB, FILE), 'utf8'), context, { filename: FILE });
const G = vm.runInContext('SnowGlobeLogic', context);
const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// Every flake is somewhere, and the books balance.
function balanced(sim) {
    let loose = 0, ground = 0, on = 0;
    for (const f of sim.flakes) { if (f.state === 0) loose++; else if (f.on < 0) ground++; else on++; }
    assert.equal(ground, sim.ground, 'the ground’s count');
    assert.equal(on, sim.onThings.reduce((a, b) => a + (b || 0), 0), 'the roofs’ count');
    assert.equal(loose + ground + on, sim.flakes.length);
    return { loose, ground, on };
}
const run = (sim, secs, fps, things = []) => { for (let i = 0; i < secs * fps; i++) G.step(sim, 1 / fps, things); };

test('layout: the globe, its base, the cat and the candle all on the screen and above the inset, apart', () => {
    for (const [W, H, ins] of [[1280, 800, {}], [1920, 1080, {}], [412, 915, { bottom: 48 }], [800, 1280, {}], [1024, 600, { bottom: 40 }]]) {
        for (const side of ['left', 'right']) {
            for (const size of [0.7, 1, 1.3]) {
                const L = G.layout(W, H, { insets: ins, size, catSide: side, cat: true }), bottom = H - (ins.bottom || 0);
                const tag = `${W}×${H} ${side} ${size}`;
                assert.ok(L.cy - L.R >= 0 && L.cx - L.R >= 0 && L.cx + L.R <= W, `${tag}: the glass is on screen`);
                assert.ok(L.foot <= bottom - 4, `${tag}: the base stands above the inset`);
                assert.ok(Math.abs(L.base.top - (L.cy + L.R * 0.8)) < 1e-6, `${tag}: the globe sits in its collar`);
                const catHalf = L.cat.h * 0.31, dir = side === 'left' ? -1 : 1;
                assert.ok(L.cat.x - catHalf >= -2 && L.cat.x + catHalf <= W + 2, `${tag}: the cat is on screen (${L.cat.x.toFixed(0)} ± ${catHalf.toFixed(0)})`);
                assert.equal(Math.sign(L.cat.x - L.cx), dir, `${tag}: the cat is on its side`);
                if (!L.portrait) assert.ok(Math.abs(L.cat.x - L.cx) - catHalf > L.R * 0.9, `${tag}: the cat sits beside the globe, not in front of it`);
                assert.ok(L.candle.x > 0 && L.candle.x < W && L.candle.y < L.foot + 1, `${tag}: the candle is on the sill`);
                if (!L.portrait) assert.equal(Math.sign(L.candle.x - L.cx), -dir, `${tag}: the candle is across from the cat`);
                assert.ok(L.win.y >= 0 && L.win.y + L.win.h <= L.back, `${tag}: the window is in the wall`);
            }
        }
    }
});

test('the water: a shake lifts the snow, the water carries it, it settles again, and none is ever lost', () => {
    const rand = seeded(5), sim = G.makeSim(500, { rand, settleSeconds: 30 });
    assert.equal(balanced(sim).loose, 0, 'it begins settled');
    assert.equal(G.shake(sim, 1, 0, 0, rand), 0, 'no shake, nothing lifted');
    const soft = G.shake(sim, 1, 0, 0.2, rand);
    const b1 = balanced(sim);
    assert.ok(soft > 30 && soft < 200, `a gentle shake lifts some (${soft})`);
    G.shake(sim, -1, -1, 1.5, rand);
    const b2 = balanced(sim);
    assert.ok(b2.loose > b1.loose * 2 && b2.loose > 400, `a hard one lifts most (${b2.loose})`);
    assert.ok(G.stir(sim) > 0.5, 'the water is stirred');
    for (let i = 0; i < 60 * 30; i++) {
        G.step(sim, 1 / 30);
        if (i % 90 === 0) {
            balanced(sim);
            for (const f of sim.flakes) {
                assert.ok(Math.hypot(f.x, f.y, f.z) <= G.WALL + 1e-6, 'inside the glass');
                assert.ok(f.y >= G.FLOOR - 1e-6, 'above the floor');
            }
        }
    }
    assert.equal(balanced(sim).loose, 0, 'all down after twice the settling time');
    run(sim, 2, 30);
    assert.ok(sim.calmFor > 1, 'and the water calm');
});

test('settling takes about the time it is set to, at any frame rate', () => {
    const until = (settle, fps) => {
        const rand = seeded(11), sim = G.makeSim(300, { rand, settleSeconds: settle });
        G.shake(sim, 0, -1, 1.4, rand);
        let half = null;
        for (let i = 1; i < settle * 3 * fps; i++) {
            const left = G.step(sim, 1 / fps);
            if (half === null && left < 150) half = i / fps;
            if (left === 0) return { all: i / fps, half };
        }
        return { all: Infinity, half };
    };
    for (const settle of [20, 60]) {
        const at = [10, 30, 120].map(fps => until(settle, fps));
        for (const r of at) {
            assert.ok(r.all < settle * 2.3, `settle ${settle}: the last is down by ${r.all.toFixed(1)} s`);
            assert.ok(r.half > settle * 0.12 && r.half < settle * 0.9, `settle ${settle}: half down at ${r.half.toFixed(1)} s`);
        }
        const spread = Math.max(...at.map(r => r.half)) / Math.min(...at.map(r => r.half));
        assert.ok(spread < 1.3, `settle ${settle}: 10, 30 and 120 fps agree (${at.map(r => r.half.toFixed(1)).join(', ')})`);
    }
});

test('snow lies on the roofs too, turns with the turntable, and comes off them first in a shake', () => {
    const rand = seeded(3);
    for (const scene of G.SCENE_ORDER) {
        const sim = G.makeSim(800, { rand, settleSeconds: 20 }), things = G.placed(scene, 0.4, 0);
        assert.ok(things.length >= 6, `${scene}: ${things.length} things`);
        for (const t of things) assert.ok(Math.hypot(t.x, t.z) + t.r * 0.6 < G.FLOOR_R && t.top < G.WALL, `${scene}: the ${t.kind} fits in the glass`);
        G.shake(sim, 0, -1, 2, rand);
        assert.ok(sim.water.turb > 0.5, `${scene}: the water turbulent after a shake`);
        run(sim, 50, 30, things);
        const { on } = balanced(sim), c = G.cover(sim, things);
        assert.ok(on > 4, `${scene}: ${on} flakes on the roofs`);
        assert.ok(c.ground > 0.5 && c.on.some(v => v > 0.05), `${scene}: lying snow ${c.ground.toFixed(2)} and on ${c.on.filter(v => v > 0.05).length} things`);
        G.shake(sim, 1, 0, 0.6, rand);
        const after = balanced(sim);
        assert.ok(after.on / on < after.ground / (sim.flakes.length - on), `${scene}: roofs shed more than the ground`);
    }
    const a = G.placed('village', 0, 0), b = G.placed('village', Math.PI / 2, 0);
    assert.ok(Math.abs(Math.hypot(a[1].x, a[1].z) - Math.hypot(b[1].x, b[1].z)) < 1e-9 && Math.hypot(a[1].x - b[1].x, a[1].z - b[1].z) > 0.1, 'a quarter turn moves them round, the same distance out');
});

test('more or fewer flakes: added settled, taken settled first, the books still balance', () => {
    const rand = seeded(8), sim = G.makeSim(400, { rand });
    G.shake(sim, 1, 0, 0.3, rand);
    const loose = balanced(sim).loose;
    G.resize(sim, 250, rand);
    assert.equal(sim.flakes.length, 250);
    assert.equal(balanced(sim).loose, loose, 'those in the water stay');
    G.resize(sim, 600, rand);
    assert.equal(balanced(sim).loose, loose);
    assert.equal(sim.flakes.length, 600);
    for (const kind of ['snow', 'mixed', 'glitter', 'rainbow']) {
        const s = G.makeSim(400, { rand, kind }), glitter = s.flakes.filter(f => f.glitter).length;
        assert.ok(kind === 'snow' ? glitter === 0 : kind === 'mixed' ? glitter > 40 && glitter < 160 : glitter > 300, `${kind}: ${glitter} glitter`);
    }
});

test('the music box: a winding plays its time and runs down; the turntable turns as set; the tune keeps time at any frame rate', () => {
    for (const turning of ['music', 'always', 'never']) {
        const m = G.wind(G.musicBox());
        let at = 0;
        for (let i = 0; i < 30 * 40; i++) { G.musicStep(m, 1 / 30, { seconds: 30, turning }); if (m.wind > 0) at = i / 30; }
        assert.ok(Math.abs(at - 30) < 0.1, `${turning}: played ${at.toFixed(1)} s`);
        if (turning === 'music') assert.equal(m.omega, 0, 'it stops when the music does');
        if (turning === 'always') assert.ok(m.omega > 0.05, 'always: still turning slowly');
        if (turning === 'never') assert.equal(m.theta, 0, 'never: it never turned');
    }
    // It slows as it runs down.
    const m = G.wind(G.musicBox()), tempos = [];
    for (let i = 0; i < 40 * 30; i++) { G.musicStep(m, 1 / 30, { seconds: 40 }); if (i % 300 === 150) tempos.push(m.tempo); }
    assert.ok(tempos.every((t, i) => i === 0 || t < tempos[i - 1]), `slowing: ${tempos.map(t => t.toFixed(2)).join(', ')}`);
    // The notes: in order, and as many at 10 fps as at 120.
    for (const tune of G.TUNE_ORDER) {
        const T = G.TUNES[tune];
        assert.ok(T.name && T.notes.length > 20, tune);
        for (const [midi, beats] of T.notes) assert.ok((midi === 0 || (midi >= 55 && midi <= 84)) && beats > 0, `${tune}: ${midi} ${beats}`);
        const play = fps => { const box = G.wind(G.musicBox()), heard = []; for (let i = 0; i < 20 * fps; i++) { G.musicStep(box, 1 / fps, { seconds: 120 }); for (const n of G.notesDue(box, 1 / fps, tune)) heard.push(n.midi); } return heard; };
        const slow = play(10), fast = play(120);
        assert.ok(slow.length > 12, `${tune}: ${slow.length} notes in 20 s`);
        assert.ok(Math.abs(slow.length - fast.length) <= 2, `${tune}: ${slow.length} notes at 10 fps, ${fast.length} at 120`);
        const tunes = Array.from(T.notes.filter(n => n[0]), n => n[0]);
        assert.deepEqual(fast.slice(0, 12), tunes.slice(0, 12), `${tune}: in order`);
    }
    assert.ok(Math.abs(G.hz(69) - 440) < 1e-9 && Math.abs(G.hz(81) - 880) < 1e-9);
});

test('the cat: watches moving snow, taps the glass, shakes it itself when it has all been still a while, and is stroked', () => {
    const states = new Set(), events = { tap: 0, bat: 0 };
    let c = G.makeCat(), rand = seeded(21);
    for (let i = 0; i < 600 * 30; i++) {
        const swirl = (i / 30) % 60 < 15 ? 0.8 : 0;
        for (const e of G.catStep(c, 1 / 30, { rand, swirl, calmFor: 0, mischief: 0.6 })) events[e]++;
        states.add(c.state);
        assert.ok(G.CAT_STATES.includes(c.state), c.state);
        assert.ok(c.paw >= 0 && c.paw <= 1 && c.eyes >= 0 && c.eyes <= 1.3, `paw ${c.paw}, eyes ${c.eyes}`);
    }
    for (const s of ['sit', 'watch', 'groom', 'blink', 'sleep', 'tap']) assert.ok(states.has(s), `it was never ${s}: ${[...states]}`);
    assert.ok(events.tap > 3, `${events.tap} taps in ten minutes`);
    // Still a long while, and it is the cat's job: a swipe within the minute.
    c = G.makeCat(); rand = seeded(4);
    let swiped = -1;
    for (let i = 0; i < 90 * 30 && swiped < 0; i++) if (G.catStep(c, 1 / 30, { rand, swirl: 0, calmFor: 500, mischief: 0.5, byCat: true, every: 180 }).includes('bat')) swiped = i / 30;
    assert.ok(swiped >= 0 && swiped < 60, `a swipe after ${swiped} s`);
    for (let i = 0; i < 60; i++) G.catStep(c, 1 / 30, { rand, swirl: 0, calmFor: 0 });
    assert.equal(c.paw, 0, 'the paw comes down again');
    // Not its job: no swipes.
    c = G.makeCat(); rand = seeded(4);
    let bats = 0;
    for (let i = 0; i < 300 * 30; i++) bats += G.catStep(c, 1 / 30, { rand, swirl: 0, calmFor: 500, mischief: 0, byCat: false }).filter(e => e === 'bat').length;
    assert.equal(bats, 0, 'no mischief and not its job: it leaves the globe alone');
    // A stroke: eyes shut, purring, then back to sitting.
    G.pet(c);
    for (let i = 0; i < 30; i++) G.catStep(c, 1 / 30, { rand, swirl: 0 });
    assert.ok(c.state === 'purr' && c.eyes < 0.1 && c.purr > 0.5, `stroked: ${c.state}, eyes ${c.eyes.toFixed(2)}`);
    for (let i = 0; i < 5 * 30; i++) G.catStep(c, 1 / 30, { rand, swirl: 0 });
    assert.notEqual(c.state, 'purr');
});

test('at rest: frames keep coming for as long as anything should move, at the pace it needs, however long it rests', () => {
    // A fake clock: each frame asks restWait how long until the next; thirty simulated minutes of a calm globe.
    for (const [catOn, ambient] of [[true, true], [true, false], [false, true], [false, false]]) {
        const c = G.makeCat(), rand = seeded(9);
        let t = 0, frames = 0, longest = 0, asleep = 0;
        while (t < 30 * 60 * 1000) {
            const cat = !catOn ? 'none' : c.state === 'sleep' ? 'asleep' : 'awake';
            const wait = G.restWait({ busy: false, cat, ambient });
            assert.ok(Number.isFinite(wait) && wait > 0 && wait <= 1500, `a wait, not a deadline: ${wait} at ${(t / 1000).toFixed(0)} s`);
            const dt = Math.min(0.1, wait / 1000);
            if (catOn) G.catStep(c, dt, { rand, swirl: 0, calmFor: t / 1000, mischief: 0, byCat: false });
            if (cat === 'asleep') asleep++;
            longest = Math.max(longest, wait);
            t += wait; frames++;
        }
        const tag = `cat ${catOn}, ambient ${ambient}`;
        if (ambient) assert.ok(longest < 80 && frames > 30 * 60 * 13, `${tag}: 14 a second all along (${frames} frames, longest wait ${longest.toFixed(0)} ms)`);
        else if (catOn) assert.ok(longest <= 250 && asleep > 0, `${tag}: at least 4 a second while it sleeps (longest wait ${longest} ms)`);
        else assert.equal(longest, 1500, `${tag}: almost none with nothing to move`);
    }
    assert.equal(G.restWait({ busy: true, cat: 'awake', ambient: true }), 0, 'busy: every frame');
});

test('by the date: the scene and the cat', () => {
    const d = s => new Date(s);
    assert.equal(G.sceneFor('auto', d('2026-12-24T20:00')), 'tree');
    assert.equal(G.sceneFor('auto', d('2026-12-26T09:00')), 'tree');
    const advent = new Set(); for (let day = 1; day <= 23; day++) advent.add(G.sceneFor('auto', d(`2026-12-${String(day).padStart(2, '0')}T20:00`)));
    assert.deepEqual([...advent].sort(), Array.from(G.ADVENT).sort(), 'through Advent, each of the Christmas ones');
    assert.equal(G.sceneFor('auto', d('2026-12-01T20:00')), 'viaduct', 'the viaduct express first in Advent');
    assert.equal(G.sceneFor('dragon', d('2026-12-24T20:00')), 'dragon', 'a chosen scene stays chosen');
    assert.equal(G.sceneFor('cottage', d('2026-12-01T20:00')), 'village', 'legacy scene ids map cleanly');
    assert.equal(G.sceneFor('lighthouse', d('2026-12-01T20:00')), 'ship', 'legacy lighthouse maps to ship');
    const year = new Set(); let last = null;
    for (let day = 1; day <= 28; day++) { const sc = G.sceneFor('auto', d(`2026-03-${String(day).padStart(2, '0')}T12:00`)); assert.notEqual(sc, last, 'never the same two days running'); last = sc; year.add(sc); }
    assert.equal(year.size, G.YEAR.length, 'the rest of the year, a different one each day, every one of them in turn');
    for (const sc of ['viaduct', 'dragon', 'observatory', 'onsen', 'ship', 'hollow', 'moon', 'market', 'catbakery', 'village', 'gingerbread', 'tree']) {
        assert.ok(G.SCENE_ORDER.includes(sc) && G.SCENE_NAMES[sc] && G.GROUND[sc] && G.SCENE_META[sc], `${sc} is named, grounded, and has scene meta`);
    }
    assert.equal(G.flakesFor('auto', 'observatory'), 'stardust', 'auto flakes match observatory');
    assert.equal(G.flakesFor('auto', 'onsen'), 'petals', 'auto flakes match onsen');
    assert.equal(G.flakesFor('auto', 'dragon'), 'embers', 'auto flakes match dragon');
    assert.equal(G.tuneFor('auto', 'onsen', 0), 'lantern', 'auto tune matches onsen');
    assert.ok(G.festive(d('2026-12-24T20:00')) && G.festive(d('2026-12-25T08:00')) && !G.festive(d('2026-12-26T08:00')));
    assert.equal(G.catFor('none', d('2026-12-01')), null);
    assert.equal(G.catFor('turkey', d('2026-12-01')), 'turkey');
    const cats = new Set(); for (let day = 1; day <= 9; day++) cats.add(G.catFor('random', d(`2026-11-${String(day).padStart(2, '0')}T12:00`)));
    assert.equal(cats.size, 9, `nine days, nine cats: ${[...cats]}`);
    assert.equal(G.catFor('random', d('2026-11-03T01:00')), G.catFor('random', d('2026-11-03T23:00')), 'the same cat all day');
});

test('the turntable is solid: faces turn by their cosine, things pass behind, the light stays put', () => {
    const p = { x: 0, z: 0, s: 1, face: 0 };
    const width = face => { const v = G.view({ ...p, face }); return Math.abs(G.at(v, 0.2, 0, 0.1)[0] - G.at(v, -0.2, 0, 0.1)[0]) / v.k; };
    for (const face of [0, 0.5, 1, 1.3, 2, 3]) assert.ok(Math.abs(width(face) - 0.4 * Math.abs(Math.cos(face))) < 1e-9, `a face 0.4 across shows ${width(face).toFixed(3)} at a turn of ${face}`);
    let v = G.view(p);
    assert.ok(G.facing(v, 0, 0, 1) > 0 && G.facing(v, 0, 0, -1) < 0, 'facing us: its front seen, its back not');
    v = G.view({ ...p, face: Math.PI });
    assert.ok(G.facing(v, 0, 0, 1) < 0 && G.facing(v, 0, 0, -1) > 0, 'turned half round: its back seen');
    assert.ok(G.facing(G.view({ ...p, face: 1 }), 0, 1, 0) > 0, 'a roof seen from above, whatever the turn');
    assert.ok(G.at(G.view(p), 0, 0, 0.2)[2] > G.at(G.view(p), 0, 0, -0.2)[2], 'its front nearer than its back');
    assert.deepEqual(Array.from(G.world(G.view({ ...p, face: Math.PI / 2 }), 0, 0, 1)).map(x => Math.round(x * 1e9) / 1e9 + 0), [1, 0, 0], 'a quarter turn: its front faces the side (where the light comes from)');
    // Round the turntable: what was in front goes behind (it is drawn earlier, and the things in front over it).
    const a = G.placed('viaduct', 0, 0), b = G.placed('viaduct', Math.PI, 0), i = a.findIndex(t => t.kind === 'deer');
    assert.ok(Math.sign(a[i].depth) === -Math.sign(b[i].depth), 'half a turn: the deer passes from one side of the middle to the other');
    // An ellipsoid's outline: a ball is a circle whatever the turn; a long body foreshortens end on.
    for (const face of [0, 1, 2.5]) { const v1 = G.view({ ...p, face }), B = G.ellipseOf(v1, [0.1, 0, 0], [0, 0.1, 0], [0, 0, 0.1]); assert.ok(Math.abs(B[0] / v1.k - 0.1) < 1e-6 && Math.abs(B[1]) < 1e-6, `a ball at ${face}: ${B.map(x => x.toFixed(3))}`); }
    const side = G.ellipseOf(G.view(p), [0.3, 0, 0], [0, 0.1, 0], [0, 0, 0.1]), end = G.ellipseOf(G.view({ ...p, face: Math.PI / 2 }), [0.3, 0, 0], [0, 0.1, 0], [0, 0, 0.1]);
    assert.ok(side[0] > 0.28 && end[0] < 0.11, `a deer's body: ${side[0].toFixed(2)} wide side on, ${end[0].toFixed(2)} end on`);
    // Movers head where they go.
    const t0 = G.placed('tree', 0, 1).find(t => t.kind === 'train'), t1 = G.placed('tree', 0, 1.01).find(t => t.kind === 'train'), heading = [Math.cos(t0.face), -Math.sin(t0.face)];
    const dir = [t1.x - t0.x, t1.z - t0.z], l = Math.hypot(...dir);
    assert.ok((heading[0] * dir[0] + heading[1] * dir[1]) / l > 0.99, 'the train runs along its own length');
});

test('the cat: its head is whole and its tail goes round it, not through it', () => {
    // The head is one path filled nonzero: every ear must wind the way its ellipses do, or it cuts a hole.
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
        const ear = G.earAt(e, s, 1, 0.22), fixed = G.area(ear) < 0 ? ear.slice().reverse() : ear;
        assert.ok(G.area(fixed) > 0, 'counter-clockwise, as ellipse() goes');
    }
    assert.ok(Math.sign(G.area(G.earAt(-1, 1, 1, 0.22))) !== Math.sign(G.area(G.earAt(1, 1, 1, 0.22))), '(as traced, the two ears wind opposite ways: the hole)');
    for (const s of [-1, 1]) for (const [sway, lift] of [[0, 0.01], [0.07, 0.08], [-0.07, 0.05]]) {
        const { pts, front } = G.tailLine(s, 1, sway, lift);
        const inside = (x, y) => ((x + s * 0.13) / 0.25) ** 2 + ((y - 0.2) / 0.21) ** 2 < 0.9 || (x / 0.2) ** 2 + ((y - 0.36) / 0.3) ** 2 < 0.9;
        // Behind the body only at its root, out from behind the haunch; then down round its back and along the floor before the paws.
        assert.ok(inside(pts[0][0], pts[0][1]) || Math.abs(pts[0][0]) < 0.36, 'its root at the haunch');
        for (let i = front; i < pts.length; i++) assert.ok(!inside(pts[i][0], pts[i][1]), `in front of the body, never over it (point ${i})`);
        for (let i = pts.length >> 1; i < pts.length - 4; i++) assert.ok(pts[i][1] < 0.02, `lying on the floor before the paws (point ${i}: ${pts[i][1].toFixed(3)})`);
        for (let i = 1; i < pts.length; i++) { assert.ok(pts[i][2] <= pts[i - 1][2] + 1e-9, 'tapering'); assert.ok(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < 0.06, 'one smooth stroke'); }
    }
});

test('brushwork: a stroke runs until the colour changes or the shape ends', () => {
    const W = 40, H = 10, data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; data[i] = x < 20 ? 200 : 40; data[i + 1] = data[i + 2] = 100; data[i + 3] = x < 30 ? 255 : 0; }
    assert.equal(G.run(data, W, H, 5, 5, 1, 0, 100, 1), 14, 'stops at the change of colour');
    assert.equal(G.run(data, W, H, 22, 5, 1, 0, 100, 1), 7, 'stops where the shape ends');
    assert.equal(G.run(data, W, H, 5, 5, 1, 0, 6, 1), 6, 'or at its length');
    assert.equal(G.run(data, W, H, 5, 5, -1, 0, 100, 1), 5, 'and at the edge');
});

test('trapped air bubble, vortex swirl, parallax camera, and cat peeking behind the glass', () => {
    const rand = seeded(42);
    // Air bubble kicks, splits on a strong shake, and settles back at the crown.
    const b = G.makeBubble();
    G.bubbleKick(b, 1.2, 1.3, rand);
    assert.ok(b.sats.length >= 1 && Math.abs(b.vx) > 0.5, 'strong kick splits satellite bubbles and pushes main bubble');
    for (let i = 0; i < 180; i++) G.bubbleStep(b, 1 / 30, 0);
    assert.ok(Math.abs(b.x) < 0.02 && b.sats.length === 0, 'bubble coalesces and returns to the crown');

    // Circular swirl vortex lifts snow and keeps the books balanced.
    const sim = G.makeSim(300, { rand, kind: 'stardust' });
    const lifted = G.swirl(sim, 1, 1.1, rand);
    assert.ok(lifted > 40 && G.stir(sim) > 0.4, `vortex swirl lifted ${lifted} flakes`);
    balanced(sim);

    // Parallax shifts projection cleanly without changing default no-cam projection.
    const p0 = G.project(0.2, 0.1, 0.45), p1 = G.project(0.2, 0.1, 0.45, { yaw: 0.15, tilt: 0.06 });
    assert.ok(Math.abs(p1.sx - p0.sx) > 0.02 && Math.abs(p1.sy - p0.sy) > 0.01, 'camera parallax shifts projection');

    // Cat peeking behind the glass rises, lingers, and ducks back down.
    const c = G.makeCat('loaf');
    G.triggerPeek(c, 4);
    assert.equal(c.state, 'peek');
    for (let i = 0; i < 60; i++) G.catStep(c, 1 / 30, { rand, swirl: 0, mischief: 0.5 });
    assert.ok(c.peek > 0.7, `cat peeks high behind the glass (${c.peek.toFixed(2)})`);
    for (let i = 0; i < 120; i++) G.catStep(c, 1 / 30, { rand, swirl: 0, mischief: 0.5 });
    assert.ok(c.state !== 'peek' && c.peek < 0.05, `cat returns to the sill (${c.state}, peek ${c.peek.toFixed(2)})`);
});
