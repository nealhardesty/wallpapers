// Ice Lanterns on the Lake's pure logic (web/wallpapers/ice-lanterns/ice-logic.js):
// the camera, where the lanterns go, the lamplighter's round, the evening,
// midnight's hush and wave, the year in candles, the skaters' bodies, and
// the rule that nothing is ever pink.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB = resolve(import.meta.dirname, '../../web');
const read = file => readFileSync(join(WEB, 'wallpapers/ice-lanterns', file), 'utf8');
const L = new Function(`${read('ice-logic.js')}; return IceLogic;`)();
let defaults = null;
new Function('WP', read('defaults.js'))({ defaults: (id, values) => { assert.equal(id, 'ice-lanterns'); defaults = values; } });

const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const SCREENS = [[1600, 900, 0], [1920, 1080, 0], [2560, 1080, 0], [412, 915, 48], [820, 1180, 0], [1280, 600, 0], [360, 640, 48], [1366, 768, 0]];
const lake = (W, H, bottom, config = {}, seed = 7) => { const cam = L.camera(W, H, bottom, defaults.horizon); return { cam, V: L.layout(cam, { ...defaults, ...config }, seeded(seed)) }; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.d - b.d);

test('camera: metres from the eye to pixels and back; the near ice meets the bottom of the usable picture', () => {
    for (const [W, H, bottom] of SCREENS) {
        const cam = L.camera(W, H, bottom, defaults.horizon);
        for (const d of [cam.zm, 20, 75, 300]) {
            const [px, py] = cam.pd(3.3, 0, d), z = cam.zAt(py);
            assert.ok(Math.abs(z * cam.zm - d) < 1e-6 * d);
            assert.ok(Math.abs(cam.xAt(px, z) - 3.3) < 1e-6);
        }
        assert.ok(Math.abs(cam.pd(0, 0, cam.zm)[1] - (H - bottom)) < 1e-6);
        assert.equal(cam.kind, W / (H - bottom) < 0.9 ? 'upright' : W / (H - bottom) > 2.15 ? 'panorama' : 'wide');
    }
});

test('layout: as many lanterns as asked for, on the ice or the bank and in the picture, never on top of one another; the same seed lays the same lake', () => {
    for (const [W, H, bottom] of SCREENS) for (const n of [12, 48, 90]) {
        const { V } = lake(W, H, bottom, { lanterns: n });
        assert.ok(V.lanterns.length >= n * 0.85 && V.lanterns.length <= n + 2, `${W}×${H}: ${V.lanterns.length} of ${n}`);
        for (const l of V.lanterns) {
            assert.ok(L.KINDS.includes(l.kind));
            assert.ok(Number.isFinite(l.x) && l.d > 0 && l.d < L.FAR);
            assert.ok(l.where === 'point' || l.where === 'shore' || !V.onLand(l.x, l.d, 0.5), `${l.where} lantern on land at ${l.x.toFixed(1)}, ${l.d.toFixed(1)}`);
            assert.ok(V.inView(l.x, l.d, 0));
            assert.ok(l.wave >= 0 && Number.isFinite(l.litAt));
            assert.ok(l.out >= 23.4 && l.out <= 25.1 && l.outNY > 25 && l.outNY > l.out);
        }
        for (let i = 0; i < V.lanterns.length; i++) for (let j = i + 1; j < V.lanterns.length; j++) assert.ok(dist(V.lanterns[i], V.lanterns[j]) > 0.5);
    }
    const a = lake(1600, 900, 0).V.lanterns, b = lake(1600, 900, 0).V.lanterns, c = lake(1600, 900, 0, {}, 8).V.lanterns;
    assert.deepEqual(a.map(l => [l.x, l.d, l.kind]), b.map(l => [l.x, l.d, l.kind]));
    assert.notDeepEqual(a.map(l => [l.x, l.d]), c.map(l => [l.x, l.d]));
    // Mixed: all four kinds; one kind asked for, only that kind.
    assert.equal(new Set(a.map(l => l.kind)).size, 4);
    for (const kind of ['block', 'dome', 'tower', 'bucket']) assert.ok(lake(1600, 900, 0, { kinds: kind + 's' }).V.lanterns.every(l => l.kind === kind));
    // Where they go: a row on the bank, the trail, a ring round the rink, clusters on the open ice.
    const where = new Set(a.map(l => l.where));
    for (const w of ['shore', 'trail', 'rink', 'scatter']) assert.ok(where.has(w), `no ${w} lanterns`);
});

test('the lamplighter: one round from the bank, every lantern once, the bank first; walking, stooping to each, then done', () => {
    const { V } = lake(1600, 900, 0);
    const rt = V.route;
    assert.equal(rt.length, V.lanterns.length);
    assert.equal(new Set(rt.map(r => r.i)).size, V.lanterns.length);
    assert.equal(V.lanterns[rt[0].i].where, 'shore');
    for (let k = 1; k < rt.length; k++) assert.ok(rt[k].start >= rt[k - 1].leave - 1e-9 && rt[k].lit > rt[k - 1].lit);
    for (const r of rt) assert.equal(V.lanterns[r.i].litAt, r.lit);
    assert.ok(rt.total > 300 && rt.total < 2400, `a round of ${rt.total} s`);
    assert.equal(L.lighter(rt, -1), null);
    assert.equal(L.lighter(rt, rt.total + 1).state, 'done');
    const walking = L.lighter(rt, (rt[3].start + rt[3].arrive) / 2), stooped = L.lighter(rt, rt[3].arrive + 0.1);
    assert.equal(walking.state, 'walk');
    assert.equal(stooped.state, 'stoop');
    assert.equal(stooped.i, rt[3].i);
    assert.ok(Math.hypot(stooped.x - V.lanterns[rt[3].i].x, stooped.d - V.lanterns[rt[3].i].d) < 0.7);
    // The walker keeps to walking pace.
    let last = L.lighter(rt, 0);
    for (let t = 0.5; t < 200; t += 0.5) { const now = L.lighter(rt, t); assert.ok(Math.hypot(now.x - last.x, now.d - last.d) <= L.WALK * 0.5 + 1e-6); last = now; }
});

test('the evening: dark lanterns by day; lit one by one as the lamplighter passes; burnt down toward midnight, later on New Year’s Eve, never with burn at dawn', () => {
    const l = { litAt: 100, out: 23.8, outNY: 25.9, phase: 0.5, wave: 40 };
    assert.equal(L.lanternWant(l, { dark: 0.1, since: 1e9, hour: 21, burn: 'late' }).want, 0);
    assert.equal(L.lanternWant(l, { dark: 1, since: 50, hour: 17, burn: 'late' }).want, 0);
    const just = L.lanternWant(l, { dark: 1, since: 100.2, hour: 17, burn: 'late' });
    assert.equal(just.want, 1); assert.ok(just.flare > 0.7);
    assert.ok(L.lanternWant(l, { dark: 1, since: 120, hour: 17, burn: 'late' }).flare < 0.01);
    assert.equal(L.lanternWant(l, { dark: 1, since: 1e9, hour: 23.5, burn: 'late' }).want, 1);
    assert.equal(L.lanternWant(l, { dark: 1, since: 1e9, hour: 0.5, burn: 'late' }).want, 0);
    assert.equal(L.lanternWant(l, { dark: 1, since: 1e9, hour: 0.5, burn: 'late', newYear: true }).want, 1);
    assert.equal(L.lanternWant(l, { dark: 1, since: 1e9, hour: 5, burn: 'dawn' }).want, 1);
    // Busier toward midnight; New Year's Eve stays up after it.
    assert.ok(L.crowd(21.5, 1, false) > L.crowd(18, 1, false));
    assert.ok(L.crowd(2, 1, false) < 0.15);
    assert.ok(L.crowd(0.5, 1, true) >= 0.95 && L.crowd(23.5, 1, true) > L.crowd(21.5, 1, false));
    assert.equal(L.crowd(13, 0.1, false), 0.45);
});

test('midnight: a hush as the lanterns gutter low, then a wave from the bank relighting each as it reaches it, then the year traced in candles', () => {
    const M = L.MIDNIGHT;
    assert.equal(L.midnight(-M.hush - 1), null);
    assert.equal(L.midnight(M.numeralsFor + 1), null);
    const before = L.midnight(-M.hush * 0.9), hush = L.midnight(-1), at = L.midnight(0);
    assert.ok(before.dim < 0.2 && hush.dim > 0.95 && at.dim > 0.99 && hush.still > 0.95);
    const m = L.midnight(4, { reach: 200 });
    assert.ok(Math.abs(m.front - 4 * M.speed) < 1e-9);
    assert.ok(Math.abs(m.crossed - 200 / M.speed) < 1e-9 && m.numStart > m.crossed);
    assert.ok(L.midnight(m.crossed + 4, { reach: 200 }).dim < 0.01 && L.midnight(m.crossed + 5, { reach: 200 }).still < 0.01);
    assert.equal(L.midnight(m.numStart - 0.1, { reach: 200 }).numerals, 0);
    assert.ok(L.midnight(m.numStart + M.trace + 1e-6, { reach: 200 }).numerals > 0.999);
    // Each lantern: low in the hush, relit (and flaring) when the front reaches it, still low until it does.
    const near = { litAt: 0, out: 23.8, outNY: 25.9, wave: 20 }, far = { ...near, wave: 150 }, o = mid => ({ dark: 1, since: 1e9, hour: 23.99, burn: 'late', newYear: true, mid });
    assert.ok(L.lanternWant(near, o(hush)).want < 0.2);
    const w = L.midnight(1.6), nw = L.lanternWant(near, o(w)), fw = L.lanternWant(far, o(w));
    assert.equal(nw.want, 1); assert.ok(nw.flare > 0.5);
    assert.ok(fw.want < 0.3);
    // Even the lanterns that had burnt out come back.
    assert.equal(L.lanternWant({ ...near, outNY: 23 }, o(L.midnight(3))).want, 1);
});

test('the calendar: New Year’s Eve from six until the small hours; the year a midnight brings in', () => {
    assert.ok(L.calendar(new Date(2026, 11, 31, 18, 0)).newYear);
    assert.ok(!L.calendar(new Date(2026, 11, 31, 17, 59)).newYear);
    assert.ok(L.calendar(new Date(2027, 0, 1, 1, 30)).newYear);
    assert.ok(!L.calendar(new Date(2027, 0, 1, 3, 1)).newYear);
    assert.ok(!L.calendar(new Date(2026, 11, 20, 23, 0)).newYear);
    assert.equal(L.comingYear(new Date(2027, 0, 1, 0, 0, 1)), 2027);
    assert.equal(L.comingYear(new Date(2026, 11, 31, 23, 0)), 2027);
});

test('the year in candles: every digit has strokes; the candles read the year from the bank, in order, on the ice and clear of the lanterns, on every screen', () => {
    for (const d of '0123456789') assert.ok(L.DIGITS[d] && L.DIGITS[d].length, `no strokes for ${d}`);
    for (const [W, H, bottom] of SCREENS) {
        const { cam, V } = lake(W, H, bottom);
        const c = L.numerals(cam, V, 2027), b = V.numBox;
        assert.ok(c.length > 40 && c.length < 400, `${W}×${H}: ${c.length} candles`);
        for (let i = 1; i < c.length; i++) assert.ok(c[i].t >= c[i - 1].t - 1e-9);
        for (const k of c) {
            assert.ok(k.t >= 0 && k.t <= 1 && !V.onLand(k.x, k.d));
            assert.ok(k.sx >= b.cx - b.w / 2 - 1 && k.sx <= b.cx + b.w / 2 + 1 && k.sy >= b.y0 - 1 && k.sy <= b.y0 + b.h + 1);
            assert.ok(V.lanterns.every(l => dist(l, k) > 0.9));
        }
        // Laid out on the screen: four digits side by side, left to right.
        const third = c.filter(k => k.t > 0.5), first = c.filter(k => k.t < 0.2);
        assert.ok(Math.max(...first.map(k => k.sx)) < Math.min(...third.map(k => k.sx)) + b.w * 0.3);
    }
});

test('the skaters’ bodies: bones keep their lengths through a stride; a blade always on the ice; the arm opposite the pushing leg swings forward; a walk is a walk', () => {
    const B = L.BODY, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const kind of ['skate', 'walk', 'stand', 'stoop']) for (const k of [1, 0.6]) for (let ph = 0; ph < 1; ph += 0.05) {
        const p = L.pose(kind, ph, { k, arms: kind === 'stoop' ? 'taper' : 'swing', bend: 0.7 });
        for (const i of [0, 1]) {
            assert.ok(Math.abs(len(p.hips[i], p.knees[i]) - B.thigh * k) < 0.02 * k, `${kind} thigh at ${ph}`);
            assert.ok(Math.abs(len(p.knees[i], p.ankles[i]) - B.shin * k) < 0.02 * k, `${kind} shin at ${ph}`);
            assert.ok(Math.abs(len(p.sh[i], p.elbows[i]) - B.upper * k) < 0.03 * k, `${kind} upper arm at ${ph}`);
            for (const v of [p.hands[i], p.feet[i], p.knees[i]]) assert.ok(v.every(Number.isFinite));
        }
        assert.ok(p.onIce[0] || p.onIce[1], `${kind}: both feet off the ice at ${ph}`);
        assert.ok(p.head[1] > p.pelvis[1] && p.pelvis[1] > 0);
    }
    // Skating: the push leg goes out to the side; the opposite arm comes forward.
    const p = L.pose('skate', 0.12);
    const pushing = Math.abs(p.feet[0][2]) > Math.abs(p.feet[1][2]) ? 0 : 1;
    assert.ok(p.hands[1 - pushing][0] > p.hands[pushing][0]);
    // Walking: a stride of about half a metre, a foot lifted on the way forward.
    let lo = Infinity, hi = -Infinity, lifted = false;
    for (let ph = 0; ph < 1; ph += 0.02) { const w = L.pose('walk', ph); lo = Math.min(lo, w.feet[0][0]); hi = Math.max(hi, w.feet[0][0]); lifted ||= w.feet[0][1] > 0.04; }
    assert.ok(hi - lo > 0.4 && hi - lo < 0.7 && lifted);
});

test('leaning into a turn: the hips swing toward the turn, the blades stay down, the bones keep their lengths; a blend between poses lands on both ends', () => {
    const B = L.BODY, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (const roll of [-0.35, 0.35]) for (let ph = 0; ph < 1; ph += 0.05) {
        const p = L.pose('skate', ph, { roll }), flat = L.pose('skate', ph);
        assert.ok(Math.sign(p.head[2] - flat.head[2]) === Math.sign(roll), `roll ${roll} at ${ph}`);
        assert.ok(p.onIce[0] || p.onIce[1]);
        for (const i of [0, 1]) {
            assert.ok(Math.abs(len(p.hips[i], p.knees[i]) - B.thigh) < 0.02 && Math.abs(len(p.knees[i], p.ankles[i]) - B.shin) < 0.02, `roll ${roll}: leg at ${ph}`);
            assert.deepEqual(p.feet[i], flat.feet[i]);
        }
        assert.ok(Math.abs(len(p.pelvis, p.chest) - B.torso) < 1e-9);
    }
    const a = L.pose('skate', 0), b = L.pose('stand', 0), mid = L.blend(a, b, 0.5);
    assert.equal(L.blend(a, b, 0), a); assert.equal(L.blend(a, b, 1), b);
    assert.ok(Math.abs(mid.pelvis[1] - (a.pelvis[1] + b.pelvis[1]) / 2) < 1e-9);
});

test('skating: a minute on the ice is all momentum: the heading turns smoothly within a turning circle, speed never jumps, a turnaround is a wide arc, pushes and glides take turns, and nobody flips left and right', () => {
    const S = L.SKATE, dt = 1 / 60, rnd = seeded(11), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const peak = (S.push + S.boost) / (0.6 * 2 / Math.PI), maxDec = S.mu + S.drag * 64 + S.brake;
    for (const seed of [1, 2, 3]) {
        const r = seeded(seed);
        const s = { x: 0, d: 30, a: 0, speed: 3.5, w: 0, ph: 0, held: false, coast: 0, roll: 0, pk: 1, rest: 0 };
        // Steering as the cast does it, at its worst: a fresh waypoint every few seconds anywhere
        // (often behind them), with a burst of random dodges, and the pace cut to nothing for a hush.
        let wp = { x: 20, d: 30 }, side = Math.sign(Math.cos(s.a)), flips = [], glides = 0, pushes = 0, wasHeld = false;
        for (let i = 0; i < 60 * 60; i++) {
            const t = i * dt;
            if (i % 240 === 0) wp = { x: (r() - 0.5) * 60, d: 10 + r() * 50 };
            const dodge = (r() - 0.5) * 1.2, pace = t > 40 && t < 50 ? 0 : 4;
            const before = { a: s.a, speed: s.speed, w: s.w, ph: s.ph };
            L.glide(s, { want: Math.atan2(wp.d - s.d, wp.x - s.x) + dodge, pace }, dt, rnd);
            const da = Math.abs(wrap(s.a - before.a));
            assert.ok(da <= S.rate * dt + 1e-9, `turned ${da / dt} rad/s at ${t.toFixed(2)}`);
            if (before.speed > 1) assert.ok(da <= dt * Math.max(0.9, before.speed) / S.radius + 1e-9, `inside the turning circle at ${t.toFixed(2)}`);
            // The turn rate itself eases: no kink in the line.
            assert.ok(Math.abs(s.w - before.w) <= 2 * S.rate * (1 - Math.exp(-dt / S.ease)) + 1e-9, `the turn kinked at ${t.toFixed(2)}`);
            assert.ok(Math.abs(s.speed - before.speed) <= (peak + maxDec) * dt + 1e-9, `speed jumped at ${t.toFixed(2)}`);
            assert.ok(s.speed >= 0 && s.speed < 7);
            if (s.held && wasHeld) assert.equal(s.ph, before.ph, 'the stride holds still on a glide');
            if (s.held && !wasHeld) { glides++; assert.ok(Math.abs(s.ph * 2 - Math.round(s.ph * 2)) < 1e-9, 'a glide starts with the feet together'); }
            if (!s.held && wasHeld) pushes++;
            wasHeld = s.held;
            assert.ok(Math.abs(s.roll) <= 0.35 && Math.sign(s.roll) === Math.sign(s.w) || s.roll === 0);
            // Left or right on the screen, with a margin: no flip-flopping.
            const c = Math.cos(s.a), now = c > 0.3 ? 1 : c < -0.3 ? -1 : side;
            if (now !== side) { flips.push(t); side = now; }
        }
        for (let i = 1; i < flips.length; i++) assert.ok(flips[i] - flips[i - 1] > 1.5, `seed ${seed}: flipped back after ${(flips[i] - flips[i - 1]).toFixed(2)} s`);
        assert.ok(glides >= 4 && pushes >= 3, `seed ${seed}: ${glides} glides, ${pushes} returns to pushing`);
        assert.ok(s.speed > 2.5, 'back up to pace after the hush');
    }
    // The hush: everyone coasts to a stand, and stands.
    const h = { x: 0, d: 30, a: 0, speed: 4, w: 0, ph: 0.3, held: false, coast: 0, roll: 0, pk: 1, rest: 0 };
    for (let i = 0; i < 60 * 20; i++) L.glide(h, { want: 0, pace: 0 }, dt, rnd);
    assert.ok(h.speed === 0 && h.held && h.rest > 0.95, JSON.stringify(h));
    // A turnaround (the way they want to go suddenly behind them): a loop at least a turning circle wide.
    const u = { x: 0, d: 30, a: 0, speed: 4, w: 0, ph: 0, held: false, coast: 0, roll: 0, pk: 1, rest: 0 };
    let wide = 0, n = 0;
    while (Math.abs(wrap(u.a - Math.PI)) > 0.05 && n++ < 600) { L.glide(u, { want: Math.PI, pace: 4 }, dt, rnd); wide = Math.max(wide, Math.abs(u.d - 30)); }
    assert.ok(n < 600 && wide > S.radius * 1.8, `turned in ${(n * dt).toFixed(1)} s, ${wide.toFixed(1)} m wide`);
});

test('no pink: every hue in the rose and magenta band is turned to blue or amber, harder at dusk; blues and ambers are left alone', () => {
    const hsv = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
    for (const k of [0, 0.5, 1]) for (let h = 0; h < 360; h += 2) for (const s of [0.2, 0.5, 0.9]) {
        const out = L.hueOf(L.unpink(hsv(h, s, 0.8), k));
        if (out.s > 0.08) assert.ok(!(out.h > 250 && out.h < 345), `hue ${h} s ${s} at ${k} came out ${out.h.toFixed(0)}`);
    }
    // At dusk the sky's blue and the low sun's amber, added, come out grey or green, never lilac.
    const k = L.duskK(-4), sky = L.unpink(hsv(232, 0.5, 0.6), k), sun = L.unpink(hsv(18, 0.75, 0.7), k), sum = L.hueOf(sky.map((c, i) => c + sun[i]));
    assert.ok(k > 0.9 && L.duskK(-30) === 0 && L.duskK(40) === 0);
    assert.ok(sum.s < 0.08 || !(sum.h > 250 && sum.h < 345), `dusk adds up to hue ${sum.h.toFixed(0)}`);
    for (const c of [hsv(212, 0.6, 0.7), hsv(35, 0.7, 0.9), hsv(120, 0.4, 0.5), [0.5, 0.5, 0.5]]) assert.deepEqual(L.unpink(c), c);
});

test('defaults: every setting a plain value, the counts in range', () => {
    assert.equal(defaults.configVersion, 1);
    for (const v of Object.values(defaults)) assert.ok(['number', 'string', 'boolean'].includes(typeof v));
    assert.ok(defaults.lanterns >= 12 && defaults.lanterns <= 90 && defaults.skaters <= 24);
    assert.ok(['year', 'wave', 'off'].includes(defaults.midnight) && ['newyear', 'nightly', 'demo'].includes(defaults.midnightWhen));
});
