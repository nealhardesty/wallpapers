// Unit tests for Bokeh Christmas: the shared lens (web/wallpapers/
// shared/bokeh-optics.js, which other wallpapers load too) and the
// pure logic (bokeh-logic.js), both loaded into a Node vm as the stage loads
// them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const WEB = resolve(import.meta.dirname, '../../web');
const context = vm.createContext({ performance: { now: () => Date.now() } });
for (const file of ['shared/bokeh-optics.js', 'bokeh-christmas/bokeh-logic.js']) {
    const path = `wallpapers/${file}`;
    vm.runInContext(readFileSync(join(WEB, path), 'utf8'), context, { filename: path });
}
const O = vm.runInContext('BokehOptics', context);
const B = vm.runInContext('BokehLogic', context);
const json = v => JSON.parse(JSON.stringify(v));
const LENS = { focus: 0.6, focal: 0.05, fnumber: 1 };

// ---- The lens ----------------------------------------------------------------------------------

test('lens: no blur at the focus, more either side, and a limit far off', () => {
    assert.ok(O.coc(0.6, LENS) < 1e-12, 'sharp at the focus');
    assert.ok(O.coc(0.3, LENS) > O.coc(0.45, LENS), 'nearer than focus: bigger the nearer');
    const far = [1, 2, 5, 20, 100, 1e6].map(d => O.coc(d, LENS));
    for (let i = 1; i < far.length; i++) assert.ok(far[i] > far[i - 1], 'beyond focus: grows with distance');
    const limit = LENS.focal ** 2 / (LENS.fnumber * (LENS.focus - LENS.focal));
    assert.ok(Math.abs(far.at(-1) - limit) / limit < 1e-4, 'and approaches f²/(N(s−f)) at infinity');
});

test('lens: wider aperture or longer lens, bigger discs; px scale with the screen', () => {
    assert.ok(O.coc(5, { ...LENS, fnumber: 0.5 }) > O.coc(5, LENS));
    assert.ok(O.coc(5, { ...LENS, focal: 0.085, focus: 1 }) > O.coc(5, { ...LENS, focus: 1 }));
    const small = O.cocPx(5, LENS, 640, 400), big = O.cocPx(5, LENS, 1280, 800);
    assert.ok(Math.abs(big / small - 2) < 1e-9, 'twice the screen, twice the disc');
    // A sensible size for lights across a garden on a laptop: a few % of the width.
    const r = O.discRadius(7, LENS, 1280, 800);
    assert.ok(r > 40 && r < 120, `radius ${r.toFixed(1)} px`);
});

test('lens: the floor — no disc is ever smaller, however close the focus comes', () => {
    const floor = 0.036 * Math.hypot(1280, 800);
    for (const d of [0.2, 0.6, 0.61, 3, 7, 40]) {
        for (const focus of [0.6, 1, 3, 7, 40]) {
            const r = O.discRadius(d, { ...LENS, focus }, 1280, 800, floor);
            assert.ok(r >= floor - 1e-9, `d ${d} focus ${focus}: ${r}`);
        }
    }
    assert.equal(O.discRadius(5, { ...LENS, focus: 5 }, 1280, 800, floor), floor, 'in focus, exactly the floor');
});

test('lens: projection — a point a share across the frame lands there on any screen', () => {
    for (const [W, H] of [[1280, 800], [412, 915], [3840, 1600]]) {
        const F = B.frame(W / H, 0.05), fpx = O.focalPx(0.05, W, H);
        for (const z of [1, 7, 30]) {
            const x = W / 2 + fpx * (F.hx * z) / z, y = H / 2 - fpx * (F.hy * z) / z;
            assert.ok(Math.abs(x - W) < 1e-6 && Math.abs(y) < 1e-6, `${W}×${H} at ${z} m: ${x}, ${y}`);
        }
    }
});

test('lens: front of focus or behind, and the fringe that goes with it (amber, teal; never magenta)', () => {
    assert.equal(O.side(0.3, 0.6), -1);
    assert.equal(O.side(5, 0.6), 1);
    const [r, g, b] = O.fringe('#ffffff', -1), [r2, g2, b2] = O.fringe('#ffffff', 1);
    assert.ok(r > b && r > g, 'in front: warm');
    assert.ok(b2 > r2 && g2 > r2, 'behind: cool');
});

test('energy: a bigger disc is dimmer, never brighter than 1, never quite gone', () => {
    assert.equal(O.energy(10, 20), 1);
    assert.ok(O.energy(40, 20) < O.energy(30, 20));
    assert.ok(O.energy(1e6, 20) >= 0.05);
});

// ---- The aperture ------------------------------------------------------------------------------

test('aperture: every shape is an outline within the unit circle, touching it', () => {
    for (const shape of O.SHAPES) {
        const pts = O.aperture(shape);
        assert.ok(pts.length >= 10, `${shape}: ${pts.length} points`);
        const radii = pts.map(([x, y]) => Math.hypot(x, y));
        assert.ok(Math.max(...radii) <= 1 + 1e-9 && Math.max(...radii) > 0.97, `${shape}: reaches the rim`);
        const a = O.area(pts);
        assert.ok(a > 0.6 && a <= Math.PI + 1e-6, `${shape}: area ${a.toFixed(3)}`);
    }
    assert.ok(Math.abs(O.area(O.aperture('round', { samples: 256 })) - Math.PI) < 0.01, 'round is a circle');
});

test('aperture: blades make polygons with bowed sides, and turn', () => {
    for (const [shape, n] of [['hexagon', 6], ['octagon', 8]]) {
        const pts = O.aperture(shape, { roundness: 0, samples: n * 60 });
        const radii = pts.map(([x, y]) => Math.hypot(x, y));
        const apothem = Math.cos(Math.PI / n);
        assert.ok(Math.abs(Math.min(...radii) - apothem) < 0.01, `${shape}: flat sides at the apothem`);
        const bowed = O.aperture(shape, { roundness: 0.5, samples: n * 60 }).map(([x, y]) => Math.hypot(x, y));
        assert.ok(Math.min(...bowed) > Math.min(...radii), `${shape}: roundness bows them out`);
        // n-fold symmetric: turning by a blade changes nothing.
        const turned = O.aperture(shape, { rotation: 2 * Math.PI / n, samples: n * 12 });
        const plain = O.aperture(shape, { samples: n * 12 });
        assert.ok(turned.every(([x, y], i) => { const [px, py] = plain[(i + 12) % plain.length]; return Math.hypot(x - px, y - py) < 1e-9; }), `${shape}: ${n}-fold`);
    }
    const star = O.aperture('star'), up = star[0];
    assert.ok(Math.abs(up[0]) < 1e-9 && up[1] < -0.99, 'the star points up');
    const turned = O.aperture('star', { rotation: Math.PI / 2 })[0];
    assert.ok(turned[0] > 0.99, 'and turns');
});

// ---- Vignetting --------------------------------------------------------------------------------

test('cat\'s eye: none at the centre, growing to the corners, the cut toward the centre', () => {
    assert.equal(O.catsEye(640, 400, 1280, 800, 1).d, 0);
    const mid = O.catsEye(960, 400, 1280, 800, 1), corner = O.catsEye(1270, 790, 1280, 800, 1);
    assert.ok(corner.d > mid.d && mid.d > 0);
    assert.ok(corner.d <= 0.6);
    assert.equal(O.catsEye(1270, 790, 1280, 800, 0).d, 0, 'amount 0: a perfect lens');
    // From the right edge, the centre is to the left (angle π).
    assert.ok(Math.abs(Math.abs(O.catsEye(1270, 400, 1280, 800, 1).angle) - Math.PI) < 1e-9);
    assert.equal(O.eyeLevel(0), 0);
    assert.equal(O.eyeLevel(0.6), O.EYE_STEPS.length - 1);
    assert.ok(O.falloff(640, 400, 1280, 800) === 1 && O.falloff(0, 0, 1280, 800) < 1);
});

// ---- Sprites -----------------------------------------------------------------------------------

test('profile and rings: a flat disc with a brighter rim, rings faint and alternating', () => {
    const flat = O.profile(0), bubble = O.profile(1);
    assert.ok(bubble.at(-1)[1] > bubble[0][1] + 0.3, 'soap bubble: the rim outshines the heart');
    assert.ok(Math.abs(flat.at(-1)[1] - flat[0][1]) < 0.2, 'without it, nearly flat');
    for (const p of [flat, bubble]) for (const [t, a] of p) assert.ok(t >= 0 && t <= 1 && a > 0 && a <= 1);
    const rings = O.onionRings(1);
    assert.ok(rings.every(([, a], i) => Math.sign(a) === (i % 2 ? -1 : 1) && Math.abs(a) < 0.1));
    assert.ok(O.onionRings(0).every(([, a]) => a === 0));
});

test('buckets: geometric, the smallest that holds a disc, capped', () => {
    for (let i = 1; i < O.BUCKETS.length; i++) assert.ok(O.BUCKETS[i] / O.BUCKETS[i - 1] < 1.25 && O.BUCKETS[i] > O.BUCKETS[i - 1]);
    assert.equal(O.bucket(1), O.BUCKETS[0]);
    for (const r of [7, 20, 55, 130]) assert.ok(O.bucket(r) >= r && O.bucket(r) < r * 1.25);
    assert.equal(O.bucket(5000), O.BUCKET_MAX);
});

// A canvas that only records: enough for the baker's bookkeeping.
function stubCanvas(w, h) {
    const ctx = new Proxy({ calls: 0 }, { get: (t, k) => k in t ? t[k] : (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => { t.calls++; }), set: (t, k, v) => { t[k] = v; return true; } });
    return { width: w, height: h, getContext: () => ctx };
}

test('baker: bakes once per look, stands in and queues the rest, pumps within budget', () => {
    const baker = new O.Baker({ shape: 'hexagon', make: stubCanvas });
    const first = baker.sprite('#ff3a2a', 50, 1, null);
    assert.equal(baker.stats.baked, 1, 'the first of a colour bakes at once');
    assert.equal(baker.sprite('#ff3a2a', 50, 1, null).s, first.s, 'then comes from the cache');
    const other = baker.sprite('#ff3a2a', 90, 1, null);
    assert.equal(other.s, first.s, 'a new size is stood in for by a baked one…');
    assert.equal(baker.queue.size, 1, '…and queued');
    assert.equal(baker.pump(50), 0);
    assert.notEqual(baker.sprite('#ff3a2a', 90, 1, null).s, first.s, 'baked after the pump');
    // A shaped aperture bakes its cat's eye in one of twelve directions and
    // keeps its blades upright; a round one bakes one and turns it.
    const eye = { d: 0.4, angle: 1 };
    assert.equal(baker.sprite('#ff3a2a', 50, 1, eye).rot, 0);
    const round = new O.Baker({ make: stubCanvas });
    round.sprite('#ffffff', 50, 1, eye, true);
    assert.equal(round.sprite('#ffffff', 50, 1, { d: 0.4, angle: 2 }).rot, 2);
    assert.equal(round.queue.size, 0, 'any direction from the one sprite');
});

// ---- Colours -----------------------------------------------------------------------------------

const hue = hex => {
    const [r, g, b] = O.rgb(hex).map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return { h: 0, s: 0 };
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: d / max };
};

test('palettes: no pink, rose or magenta anywhere (the owner\'s taste)', () => {
    for (const [name, p] of Object.entries(B.PALETTES)) {
        for (const c of p.colours) {
            const { h, s } = hue(c);
            assert.ok(!(s > 0.25 && h > 280 && h < 352), `${name}: ${c} is pink (hue ${h.toFixed(0)}°)`);
        }
    }
    for (const c of [B.STAR, B.CANDLE]) assert.ok(!(hue(c).h > 280 && hue(c).h < 352));
});

test('colours: presets, custom (one to five, bad ones dropped), and the nights\' own', () => {
    assert.deepEqual(json(B.colours({ palette: 'warm' })), json(B.PALETTES.warm.colours));
    assert.deepEqual(json(B.colours({ palette: 'custom', myColors: ['#123456', 'nope', '#abcdef'] })), ['#123456', '#abcdef']);
    assert.equal(B.colours({ palette: 'custom', myColors: Array(8).fill('#ffffff') }).length, 5);
    assert.deepEqual(json(B.colours({ palette: 'custom', myColors: [] })), json(B.PALETTES.classic.colours));
    assert.deepEqual(json(B.colours({ palette: 'nope' })), json(B.PALETTES.classic.colours));
    assert.deepEqual(json(B.colours({ palette: 'classic' }, 'silent-night')), json(B.PALETTES.candle.colours));
    assert.deepEqual(json(B.colours({ palette: 'classic' }, 'new-year')), json(B.PALETTES.champagne.colours));
    assert.ok(!B.PICKABLE.includes('champagne'), 'champagne is New Year\'s alone');
});

// ---- The hidden scenes -------------------------------------------------------------------------

test('scenes: every kind builds real structure, the same from the same seed', () => {
    for (const kind of B.KINDS) {
        for (const seed of [1, 7, 42, 2026]) {
            const s = B.scene(seed, { kind, aspect: 1.6, count: 260 });
            assert.equal(s.kind, kind);
            assert.ok(s.lights.length > 150 && s.lights.length < 420, `${kind}/${seed}: ${s.lights.length} bulbs`);
            assert.ok(s.strands.length >= 4, `${kind}/${seed}: ${s.strands.length} strands`);
            for (const l of s.lights) {
                assert.ok(l.z > 0.15 && l.z < 90, `${kind}: a bulb at ${l.z} m`);
                assert.ok(Number.isFinite(l.x) && Number.isFinite(l.y));
                assert.ok(l.rank >= 0 && l.rank < 1 && l.gain > 0 && l.phase >= 0 && l.phase < 1);
                assert.ok(Number.isInteger(l.colour) && l.colour >= -2);
            }
            assert.ok(s.near < s.median && s.median < s.far);
            assert.ok(s.rest > 0.5 && s.rest < s.median, `${kind}: rests at ${s.rest} m, short of the lights`);
            assert.ok(s.strands.some(st => st.kind === 'near'), `${kind}: something passes by the lens`);
            assert.deepEqual(JSON.parse(JSON.stringify(B.scene(seed, { kind, aspect: 1.6, count: 260 }))), JSON.parse(JSON.stringify(s)), 'deterministic');
        }
    }
    const kinds = new Set(Array.from({ length: 60 }, (_, i) => B.scene(i + 1, { aspect: 1.6 }).kind));
    assert.equal(kinds.size, B.KINDS.length, 'any: every kind comes up');
});

test('scenes: most bulbs fall in the frame, landscape or portrait; the count follows the setting', () => {
    for (const aspect of [1.6, 412 / 915]) {
        const F = B.frame(aspect);
        for (const kind of B.KINDS) {
            const s = B.scene(5, { kind, aspect, count: 260 });
            const inside = s.lights.filter(l => Math.abs(l.x / l.z) < F.hx * 1.15 && Math.abs(l.y / l.z) < F.hy * 1.15).length;
            assert.ok(inside / s.lights.length > 0.33, `${kind} at ${aspect.toFixed(2)}: ${inside} of ${s.lights.length} in frame`);
        }
    }
    const few = B.scene(3, { kind: 'porch', count: 120 }).lights.length, many = B.scene(3, { kind: 'porch', count: 480 }).lights.length;
    assert.ok(many > few * 2.2, `${few} → ${many}`);
});

test('scenes: a catenary hangs below its ends, lowest at the middle; resampling is even', () => {
    const pts = B.resample([[0, 0, 0], [10, 0, 0]], 1);
    assert.equal(pts.length, 11);
    for (let i = 1; i < pts.length; i++) assert.ok(Math.abs(pts[i][0] - pts[i - 1][0] - 1) < 1e-9);
    // The festoons of the street sag: each strand's middle bulb is its lowest.
    const s = B.scene(9, { kind: 'street', count: 260 });
    const festoon = s.strands.find(st => st.kind === 'festoon'), bulbs = s.lights.filter(l => l.strand === festoon.id);
    const ys = bulbs.map(b => b.y), mid = ys[Math.floor(ys.length / 2)];
    assert.ok(mid < ys[0] - 0.2 && mid < ys.at(-1) - 0.2, 'sags');
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length, n = ys.length, fifth = Math.max(1, Math.round(n / 5));
    const middle = avg(ys.slice(Math.floor(n / 2 - fifth / 2), Math.floor(n / 2 + fifth / 2) + 1)), ends = avg([...ys.slice(0, fifth), ...ys.slice(-fifth)]);
    assert.ok(middle < ends - 0.3, `lowest in the middle, give or take a hand-hung bulb: ${middle.toFixed(2)} vs ${ends.toFixed(2)}`);
});

// ---- The controller ----------------------------------------------------------------------------

test('patterns: every function drives 0..1; steady is always on; some bulb is lit in each', () => {
    const lights = Array.from({ length: 16 }, (_, i) => ({ i, phase: (i * 0.37) % 1, rate: 1, strand: i % 3 }));
    for (const p of Object.keys(B.PATTERNS)) {
        for (let t = 0; t < 60; t += 0.37) {
            let lit = 0;
            for (const L of lights) {
                const v = B.level(B.patternFor(p, t, L.strand), t, L);
                assert.ok(v >= 0 && v <= 1, `${p} at ${t}: ${v}`);
                if (v > 0.1) lit++;
            }
            assert.ok(lit > 0, `${p} at ${t.toFixed(2)}: all dark`);
        }
    }
    assert.ok(lights.every(L => B.level('steady', 12.3, L) === 1));
    assert.equal(B.moving('steady'), false);
    assert.equal(B.moving('twinkle'), true);
});

test('patterns: chasing moves along the strand; waves alternate; combination steps through all seven', () => {
    const at = t => [0, 1, 2, 3].map(i => B.level('chase', t, { i, phase: 0, rate: 1 }) > 0.5);
    const a = at(0), b = at(1 / 2.6);
    assert.equal(a.filter(Boolean).length, 2);
    assert.notDeepEqual(a, b, 'it moves');
    const w = t => [B.level('waves', t, { i: 0 }), B.level('waves', t, { i: 1 })];
    for (const t of [0, 0.8, 1.6]) { const [x, y] = w(t); assert.ok(Math.abs(x + y - 1) < 1e-9, 'one fades as the other glows'); }
    const seen = new Set();
    for (let t = 0; t < B.COMBINATION_SECONDS * 7; t += B.COMBINATION_SECONDS) seen.add(B.patternFor('combination', t + 1));
    assert.deepEqual([...seen].sort(), json(B.CYCLE).sort());
    const strands = new Set(Array.from({ length: 30 }, (_, i) => B.patternFor('random', 0, i)));
    assert.ok(strands.size >= 3 && !strands.has('steady'), 'each strand its own');
});

test('filament: warms quickly, cools slower, never overshoots, the same at any frame rate', () => {
    let f = 0;
    f = B.filament(f, 1, 0.1);
    assert.ok(f > 0.6 && f < 1, `warm after 0.1 s: ${f}`);
    let g = 1;
    g = B.filament(g, 0, 0.1);
    assert.ok(g > 0.6, `still glowing 0.1 s after off: ${g}`);
    const run = steps => { let v = 0; for (let i = 0; i < steps; i++) v = B.filament(v, 1, 0.5 / steps); return v; };
    assert.ok(Math.abs(run(5) - run(60)) < 1e-9, '10 fps and 120 fps agree');
    assert.ok(B.glow(0.5) < 0.5, 'a half-hot filament is dim');
    for (let t = 0; t < 10; t += 0.13) { const c = B.candle(t, { rate: 1, phase: 0.3 }); assert.ok(c > 0.4 && c <= 1); }
});

// ---- Almost ------------------------------------------------------------------------------------

test('almost: at rest most of the time, creeps in, hunts, backs off; never past 1', () => {
    const period = 180;
    let max = 0, rest = 0, n = 0;
    for (let t = 0; t < period * 3; t += 0.25, n++) {
        const k = B.almost(t, period);
        assert.ok(k >= 0 && k <= 1, `${t}: ${k}`);
        max = Math.max(max, k);
        if (k === 0) rest++;
    }
    assert.ok(max > 0.9, 'it gets close');
    assert.ok(rest / n > 0.75, 'and is at rest most of the time');
    assert.equal(B.almost(0, period), 0, 'a fresh start is at rest');
    assert.ok(B.almostWait(0, period) > 100, 'the first pull is minutes away');
    assert.equal(B.almostWait(period - 5, period), 0);
    assert.equal(B.pull(-1), 0);
    assert.equal(B.pull(B.PULL), 0);
    // Focus: from rest toward the lights, in log distance, never reaching them.
    assert.equal(B.focusAt(0.6, 7, 0), 0.6);
    assert.ok(B.focusAt(0.6, 7, 1) < 7 && B.focusAt(0.6, 7, 1) > 0.6);
    assert.ok(B.focusAt(0.6, 7, 0.5) < B.focusAt(0.6, 7, 0.9));
});

// ---- The nights of the year --------------------------------------------------------------------

test('occasions: Christmas Eve and Day, Silent Night at midnight, the countdown and champagne', () => {
    const at = s => B.occasion(new Date(s));
    assert.equal(at('2026-12-10T20:00'), null);
    assert.equal(at('2026-12-24T16:59')?.name ?? null, null);
    assert.equal(at('2026-12-24T17:00').name, 'christmas');
    assert.equal(at('2026-12-24T23:30').name, 'silent-night');
    assert.equal(at('2026-12-25T00:45').name, 'silent-night');
    assert.equal(at('2026-12-25T14:00').name, 'christmas');
    assert.equal(at('2026-12-26T09:00'), null);
    assert.equal(at('2026-12-31T23:59:49'), null);
    const cd = at('2026-12-31T23:59:52.500');
    assert.equal(cd.name, 'countdown');
    assert.ok(Math.abs(cd.left - 7.5) < 1e-9);
    assert.equal(at('2027-01-01T00:00:30').name, 'new-year');
    assert.equal(at('2027-01-01T00:01:31'), null);
    assert.ok(B.countdownLevel(7.0) > 0.95, 'a flash on each second');
    assert.ok(B.countdownLevel(7.5) < 0.4, 'dim between');
    assert.equal(B.countdownLevel(0), 1);
});
