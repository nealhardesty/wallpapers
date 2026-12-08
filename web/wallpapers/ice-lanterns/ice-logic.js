// Ice Lanterns on the Lake: the pure logic (SPEC §10.52). No DOM in here, so
// tools/ice-lanterns.test.mjs can run it in Node:
//   - the camera: we stand on the near bank, eyes a few metres over the ice
//   - the lake: the bank at our feet, the wooded point with its cabin, the
//     island, the far shore; where the lanterns stand (a lantern-lined trail
//     out across the ice, a ring round the swept rink, clusters, a row on the
//     bank), and the open ice kept clear for the new year's numerals
//   - the evening: when the lamplighter lights each lantern, when each burns
//     down, how busy the ice is by the hour, and midnight: the hush, the wave
//     of light from the shore outward, the year traced in candles
//   - the skaters' bodies: a push-and-glide stride, a walk, a stoop, as
//     joints in metres, legs by two-bone IK; and how they move: momentum,
//     arcs, pushes and glides
//   - no pink: the shared light's dusk roses turned to amber or blue

const IceLogic = (() => {
    const TAU = Math.PI * 2;
    const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

    // ---- The camera -------------------------------------------------------------
    // Village's camera (depth z: 1 at the bottom of the picture, zm metres to
    // the unit), from a bank a few metres over the ice: the lake runs away to
    // the far shore in a few dozen rows of pixels, so the lanterns recede in
    // rows of beads. A phone held upright stands a little higher and looks
    // further down, for more ice.
    function camera(W, H, bottom = 0, horizon = 0.42) {
        const Hu = H - bottom, aspect = W / Hu;
        const kind = aspect < 0.9 ? 'upright' : aspect > 2.15 ? 'panorama' : 'wide';
        const hor = Hu * clamp(kind === 'upright' ? horizon - 0.03 : horizon, 0.25, 0.62), f = Hu - hor, u = Hu / 900;
        const eye = kind === 'upright' ? 5.2 : 4.5;
        const ppm = f / eye, foc = 1100 * u, zm = eye * foc / f;
        const cam = { W, H, Hu, aspect, kind, hor, f, u, eye, ppm, zm };
        cam.sy = z => hor + f / z;
        cam.sc = z => ppm / z;
        cam.sx = (x, z) => W / 2 + x * ppm / z;
        cam.zAt = y => f / Math.max(1e-3, y - hor);
        cam.xAt = (px, z) => (px - W / 2) * z / ppm;
        cam.at = (frac, z) => (frac - 0.5) * W * z / ppm;
        cam.half = z => W / 2 * z / ppm;
        cam.dz = m => m / zm;
        cam.pt = (x, y, z) => [W / 2 + x * ppm / z, hor + f / z - y * ppm / z];
        // In metres from the eye (d), as the lake is laid out.
        cam.zOf = d => d / zm;
        cam.pd = (x, y, d) => [W / 2 + x * ppm * zm / d, hor + (f - y * ppm) * zm / d];
        return cam;
    }

    // ---- The lake ---------------------------------------------------------------
    // Everything in metres: x across (0 under the middle of the picture), d
    // away from the eye. The lanterns are of four kinds, carved or frozen:
    // a block with a window cut in it, a dome frozen in a balloon, a tower of
    // stacked rings, and a bucket's cylinder with a crown of icicles.
    const KINDS = ['block', 'dome', 'tower', 'bucket'];
    const FAR = 430;                                        // the far shore
    const ORIGIN_BACK = 2;                                  // the wave starts this far onto the bank from the ice's edge

    function layout(cam, config, random) {
        const up = cam.kind === 'upright', z = d => d / cam.zm, at = (frac, d) => cam.at(frac, z(d));
        const L = { kind: cam.kind, far: FAR, lanterns: [], cabins: [], trees: [], reeds: [] };
        const bankD = cam.zm * (up ? 1.3 : 1.26);
        L.bankD = bankD;
        L.bankAt = x => bankD + 0.8 * Math.sin(x * 0.19 + 1.3) + 0.45 * Math.sin(x * 0.47 + 0.4);
        // The wooded point on the left with the cabin on it, and the island on the right.
        L.point = { x: at(up ? -0.1 : 0.1, 112), d: 112, rx: up ? 30 : 38, rd: 34 };
        L.island = { x: at(up ? 0.92 : 0.83, 205), d: 205, rx: up ? 12 : 17, rd: 10 };
        const inside = (e, x, d, pad = 0) => ((x - e.x) / (e.rx + pad)) ** 2 + ((d - e.d) / (e.rd + pad)) ** 2 < 1;
        L.onLand = (x, d, pad = 0) => d < L.bankAt(x) + pad || d > FAR - 40 - pad || inside(L.point, x, d, pad) || inside(L.island, x, d, pad);
        L.inView = (x, d, margin = 0) => Math.abs(x) < cam.half(z(d)) - margin;
        L.origin = { x: 0, d: bankD - ORIGIN_BACK };

        // The new year's numerals: a box on the screen, in the middle of the
        // ice, kept clear of lanterns (numerals() lays the candles out in it).
        const nh = cam.f * (up ? 0.17 : 0.155), nw = Math.min(cam.W * (up ? 0.86 : 0.3), nh * 5.35 / 1.6);
        L.numBox = { cx: cam.W * (up ? 0.5 : 0.52), y0: cam.hor + cam.f * (up ? 0.13 : 0.095), w: nw, h: Math.min(nh, nw * 1.6 / 5.35) };

        // The trail: swept ice from the bank out to the point's shore, lantern-lined.
        const pts = [[at(up ? 0.42 : 0.36, bankD + 1), bankD + 1], [at(up ? 0.3 : 0.27, 30), 30], [at(up ? 0.24 : 0.2, 58), 58], [L.point.x + L.point.rx * 0.55, L.point.d - L.point.rd * 0.86]];
        L.trail = polyline(catmull(pts, 24));
        // The rink: an oval swept clear to the right of the middle, snow banked round it.
        L.rink = up ? { x: at(0.66, 30), d: 30, rx: 7, rd: 6.5 } : { x: at(0.73, 33), d: 33, rx: 11, rd: 9.5 };

        const N = Math.max(4, Math.round(config.lanterns ?? 48));
        const want = { shore: Math.max(2, Math.min(Math.round(N * 0.1), Math.floor(cam.half(z(bankD)) * 2 / 1.6))), rink: Math.round(N * 0.24), trail: Math.round(N * 0.34) };
        want.scatter = Math.max(0, N - want.shore - want.rink - want.trail);
        const kindOf = (pref, i) => {
            const k = config.kinds;
            if (k && k !== 'mixed') return { blocks: 'block', domes: 'dome', towers: 'tower', buckets: 'bucket' }[k] || 'block';
            return pref[i % pref.length];
        };
        const add = (x, d, kind, where, size = 1) => {
            const l = { i: L.lanterns.length, x, d, z: z(d), kind, where, size: size * (0.88 + random() * 0.26), seed: Math.floor(random() * 1e9), phase: random() };
            L.lanterns.push(l);
            return l;
        };
        const clear = (x, d, r) => L.lanterns.every(l => Math.hypot(l.x - x, l.d - d) > r);
        const inNumerals = (x, d) => { const b = L.numBox, [sx, sy] = cam.pd(x, 0, d); return sx > b.cx - b.w / 2 - 14 * cam.u && sx < b.cx + b.w / 2 + 14 * cam.u && sy > b.y0 - 10 * cam.u && sy < b.y0 + b.h + 14 * cam.u; };

        // On the bank, along the ice's edge: where the wave begins. Set down
        // by hand, not by rule: uneven gaps, some up the bank and some out on
        // the ice's lip, big and small, now and then two together.
        {
            const mouth = cam.sx(L.trail.pts[0][0], z(L.trail.pts[0][1])), gaps = [];
            let total = 0;
            for (let i = 0; i <= want.shore; i++) { const g = 0.4 + random() * 1.4; gaps.push(g); total += g; }
            let frac = 0.03 + random() * 0.04;
            for (let i = 0; i < want.shore; i++) {
                frac += gaps[i] / total * 0.92;
                const d0 = Math.max(cam.zm * 1.1, bankD - 2.6 + random() * 3.4), x = at(frac + (random() - 0.5) * 0.02, d0);
                if (Math.abs(cam.sx(x, z(d0)) - mouth) < 40 * cam.u || !clear(x, d0, 0.8)) continue;          // the trail's mouth stays open
                if (L.lanterns.length >= want.shore) break;
                const big = 0.85 + random() * 0.6;
                add(x, d0, kindOf(['tower', 'block', 'bucket', 'dome'], Math.floor(random() * 4)), 'shore', big);
                // A smaller one beside it, now and then.
                if (random() < 0.3 && L.lanterns.length < want.shore) { const a = random() * TAU, cx = x + Math.cos(a) * 0.9, cd = Math.max(cam.zm * 1.1, d0 + Math.sin(a) * 0.7); if (clear(cx, cd, 0.7)) add(cx, cd, kindOf(['bucket', 'dome', 'block'], i), 'shore', big * 0.6); }
            }
        }
        // Two by the cabin's landing on the point.
        if (want.scatter > 3) { const p = L.trail.pts[L.trail.pts.length - 1]; for (const [dx, dd, k] of [[-3, 3.5, 'block'], [3.2, 3, 'bucket']]) if (L.inView(p[0] + dx, p[1] + dd, 0.5)) add(p[0] + dx, p[1] + dd, kindOf([k], 0), 'point', 1.2); }
        // The trail, a pair at a time, the gaps opening as it goes away.
        {
            const T = L.trail;
            let s = 3, i = 0;
            while (i < want.trail && s < T.length - 4) {
                const p = T.at(s), w = 2.3 + p.d * 0.012;
                for (const side of [-1, 1]) {
                    if (i >= want.trail) break;
                    const x = p.x - p.ny * side * w, d = p.d + p.nx * side * w;
                    if (!L.onLand(x, d, 1) && L.inView(x, d, 1)) { add(x, d, kindOf(i % 4 < 2 ? ['bucket'] : ['block'], 0), 'trail', 0.95); i++; }
                }
                s += 5.5 + p.d * 0.075;
            }
        }
        // Round the rink.
        {
            const R = L.rink, n = want.rink;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * TAU + 0.3, x = R.x + Math.cos(a) * (R.rx + 1.6), d = R.d + Math.sin(a) * (R.rd + 1.6);
                if (!L.onLand(x, d, 0.5) && L.inView(x, d, 0.5)) add(x, d, kindOf(['dome', 'block', 'dome', 'tower'], i), 'rink');
            }
        }
        // The rest in clusters about the ice, not on the trail, the rink or the numerals.
        {
            const offTrail = (x, d) => L.trail.near(x, d) > 4.2;
            const offRink = (x, d) => ((x - L.rink.x) / (L.rink.rx + 4)) ** 2 + ((d - L.rink.d) / (L.rink.rd + 4)) ** 2 > 1;
            // Whatever the bank, the trail and the rink had no room for comes out here too.
            want.scatter = Math.max(0, N - L.lanterns.length);
            let tries = 0, placed = 0;
            const yNear = cam.sy(z(bankD + 3)), yFar = cam.sy(z(Math.min(240, FAR - 60)));
            while (placed < want.scatter && tries++ < 4000) {
                // Even down the picture rather than in metres, so the far ice gets its share without crowding the near.
                const sy = lerp(yFar, yNear, random() ** 0.85), d = cam.zm * cam.f / Math.max(1, sy - cam.hor), x = cam.xAt(lerp(0.03, 0.97, random()) * cam.W, z(d));
                const gap = (3.2 + d * 0.07) * (tries > 2500 ? 0.7 : 1);
                if (L.onLand(x, d, 2) || !L.inView(x, d, 0.6) || !offTrail(x, d) || !offRink(x, d) || inNumerals(x, d) || !clear(x, d, gap)) continue;
                add(x, d, kindOf(KINDS, Math.floor(random() * 4)), 'scatter');
                placed++;
                // A companion or two, close by.
                for (let k = 0; k < 2 && placed < want.scatter; k++) {
                    if (random() > 0.45) break;
                    const a = random() * TAU, r = 0.9 + random() * 0.8, cx = x + Math.cos(a) * r, cd = d + Math.sin(a) * r * 1.2;
                    if (L.onLand(cx, cd, 1) || !L.inView(cx, cd, 0.6) || !clear(cx, cd, 0.75) || inNumerals(cx, cd)) continue;
                    add(cx, cd, kindOf(['block', 'bucket', 'dome'], k), 'scatter', 0.7);
                    placed++;
                }
            }
        }
        // How far the wave has to come for each, and the order the lamplighter goes round in.
        for (const l of L.lanterns) l.wave = Math.hypot(l.x - L.origin.x, l.d - L.origin.d);
        L.route = route(L.lanterns, L.origin);
        // Each burns down at its own hour, late in the evening (hours after noon: 24 is midnight).
        for (const l of L.lanterns) { l.out = 23.4 + random() * 1.7; l.outNY = 25.4 + random() * 1.2; }
        return L;
    }

    // A smooth curve through some points (Catmull-Rom), `n` to each span.
    function catmull(pts, n) {
        const out = [];
        for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
            for (let k = 0; k < n; k++) {
                const t = k / n, t2 = t * t, t3 = t2 * t;
                out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
            }
        }
        out.push(pts[pts.length - 1].slice());
        return out;
    }
    // A path you can walk: where s metres along it is, which way it runs, how far a place is from it.
    function polyline(pts) {
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const length = cum[cum.length - 1];
        const at = s => {
            s = clamp(s, 0, length);
            let i = 1;
            while (i < cum.length - 1 && cum[i] < s) i++;
            const a = pts[i - 1], b = pts[i], seg = cum[i] - cum[i - 1] || 1, t = (s - cum[i - 1]) / seg, dx = (b[0] - a[0]) / seg, dd = (b[1] - a[1]) / seg;
            return { x: a[0] + (b[0] - a[0]) * t, d: a[1] + (b[1] - a[1]) * t, nx: dx, ny: dd, heading: Math.atan2(dd, dx) };
        };
        const near = (x, d) => {
            let best = Infinity;
            for (let i = 1; i < pts.length; i++) {
                const a = pts[i - 1], b = pts[i], vx = b[0] - a[0], vd = b[1] - a[1], l2 = vx * vx + vd * vd || 1, t = clamp(((x - a[0]) * vx + (d - a[1]) * vd) / l2);
                best = Math.min(best, Math.hypot(x - a[0] - vx * t, d - a[1] - vd * t));
            }
            return best;
        };
        return { pts, cum, length, at, near };
    }

    // ---- The lamplighter ------------------------------------------------------------
    // From the bank, always to the nearest lantern not yet lit; a walk at
    // WALK m/s and a stoop of STOOP seconds at each, the taper put in at LIGHT.
    const WALK = 1.35, STOOP = 3.2, LIGHT = 2.1;
    function route(lanterns, origin) {
        const left = lanterns.slice(), out = [];
        let x = origin.x, d = origin.d, t = 0;
        while (left.length) {
            let bi = 0, bd = Infinity;
            for (let i = 0; i < left.length; i++) { const e = Math.hypot(left[i].x - x, left[i].d - d) + (left[i].where === 'shore' ? -6 : 0); if (e < bd) { bd = e; bi = i; } }
            const l = left.splice(bi, 1)[0], walk = Math.max(0, Math.hypot(l.x - x, l.d - d) - 0.6);
            const from = { x, d };
            t += walk / WALK;
            out.push({ i: l.i, from, to: { x: l.x, d: l.d }, start: t - walk / WALK, arrive: t, lit: t + LIGHT, leave: t + STOOP, walk });
            l.litAt = t + LIGHT;
            t += STOOP;
            // On from where they stooped, a step short of it.
            const len = Math.hypot(l.x - x, l.d - d) || 1;
            x += (l.x - x) / len * walk; d += (l.d - d) / len * walk;
        }
        out.total = t;
        return out;
    }
    // Where the lamplighter is `t` seconds after setting out: walking, stooping to a lantern, or done.
    function lighter(rt, t) {
        if (!rt.length || t < 0) return null;
        if (t >= rt.total) return { state: 'done' };
        let k = 0;
        while (k < rt.length - 1 && rt[k].leave <= t) k++;
        const leg = rt[k], dx = leg.to.x - leg.from.x, dd = leg.to.d - leg.from.d, len = Math.hypot(dx, dd) || 1;
        let walked = 0;
        for (let i = 0; i < k; i++) walked += rt[i].walk;
        if (t < leg.arrive) {
            const s = (t - leg.start) * WALK;
            return { state: 'walk', x: leg.from.x + dx / len * s, d: leg.from.d + dd / len * s, heading: Math.atan2(dd, dx), walked: walked + s, i: leg.i };
        }
        const s = leg.walk;
        return { state: 'stoop', x: leg.from.x + dx / len * s, d: leg.from.d + dd / len * s, heading: Math.atan2(dd, dx), walked: walked + s, i: leg.i, bend: Math.sin(clamp((t - leg.arrive) / STOOP) * Math.PI), lit: t >= leg.lit };
    }

    // ---- The evening ----------------------------------------------------------------
    // Hours run from noon (12) to noon (36): 24 is midnight, 25 one o'clock.
    const evening = hour => hour < 12 ? hour + 24 : hour;

    // How busy the ice is, 0 to 1: some by day, more as the lanterns come
    // on, the most toward midnight; New Year's Eve stays up.
    function crowd(hour, dark, newYear) {
        const h = evening(hour);
        if (dark < 0.3) return 0.45;
        const stops = newYear
            ? [[12, 0.4], [17, 0.45], [19, 0.7], [22, 0.9], [23.5, 1], [25, 1], [26, 0.6], [28, 0.25], [36, 0.25]]
            : [[12, 0.4], [17, 0.4], [19, 0.65], [21.5, 0.85], [23.3, 0.7], [24.3, 0.3], [25.5, 0.1], [27, 0.05], [36, 0.05]];
        for (let i = 1; i < stops.length; i++) if (h <= stops[i][0]) return lerp(stops[i - 1][1], stops[i][1], (h - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
        return 0.05;
    }

    // Midnight, `tm` seconds from it (negative before). The hush: for
    // `hush` seconds the lanterns gutter down and the skaters coast to a
    // stop. At midnight the light runs out from the bank at `speed` m/s,
    // relighting each lantern as it reaches it; when it has crossed the
    // lake (`reach` metres), the year is traced in candles on the ice.
    const MIDNIGHT = { hush: 75, speed: 15, trace: 9, numeralsFor: 5400 };
    function midnight(tm, o = {}) {
        const hush = o.hush ?? MIDNIGHT.hush, speed = o.speed ?? MIDNIGHT.speed, reach = o.reach ?? 220, trace = o.trace ?? MIDNIGHT.trace;
        if (tm < -hush || tm > (o.lasts ?? MIDNIGHT.numeralsFor)) return null;
        const front = Math.max(0, tm) * speed, crossed = reach / speed;
        const numStart = crossed + 1.2;
        return {
            tm, front,
            dim: tm < 0 ? smooth(-hush, -hush * 0.3, tm) : 1 - smooth(0, crossed + 3, tm),
            still: tm < 0 ? smooth(-hush * 0.8, -hush * 0.4, tm) : 1 - smooth(crossed * 0.5, crossed + 4, tm),
            numerals: clamp((tm - numStart) / trace),
            numStart, crossed,
        };
    }

    // What a lantern wants to be, 0 to 1, and how far it flares (just lit).
    // o: { dark, since (seconds since the lamplighter set out; Infinity when
    // they have all long been lit), hour, burn ('late' | 'dawn'),
    // newYear, mid (midnight() or null), speed (the wave's) }.
    function lanternWant(l, o) {
        if (o.dark < 0.22) return { want: 0, flare: 0 };
        const h = evening(o.hour), litNow = o.since >= (l.litAt ?? 0);
        const out = o.burn === 'dawn' ? 31 + (l.phase - 0.5) * 0.8 : o.newYear ? l.outNY : l.out;
        let want = litNow && h < out ? 1 : 0, flare = litNow ? Math.exp(-Math.max(0, o.since - l.litAt) * 1.4) : 0;
        const m = o.mid;
        if (m) {
            const reached = m.tm >= 0 && m.front >= l.wave;
            if (m.tm < 0) want *= 1 - 0.86 * m.dim;
            else if (!reached) want = (litNow && h < out + 0.1 ? 1 : 0) * (1 - 0.86 * Math.min(1, m.dim + 0.0001));
            else { want = 1; flare = Math.exp(-Math.max(0, m.tm - l.wave / (o.speed ?? MIDNIGHT.speed)) * 1.2); }
        }
        return { want, flare: clamp(flare) };
    }

    // The calendar: New Year's Eve from six, and its small hours.
    function calendar(date) {
        const m = date.getMonth(), d = date.getDate(), h = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
        const eve = m === 11 && d === 31 && h >= 18, morning = m === 0 && d === 1 && h < 3;
        return { newYear: eve || morning, eve, morning, season: m === 11 || m <= 1 };
    }
    // The year a midnight at `date` brings in (or, in the rest of the year, the next one).
    const comingYear = date => date.getMonth() === 0 ? date.getFullYear() : date.getFullYear() + 1;

    // ---- The year, in candles ----------------------------------------------------------
    // A single-stroke figure for each digit, in a box 1 wide and 1.6 high (y down).
    const arc = (cx, cy, rx, ry, a0, a1, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
    const PI = Math.PI;
    const DIGITS = {
        0: [arc(0.5, 0.8, 0.47, 0.78, -PI / 2, PI * 1.5, 28)],
        1: [[[0.22, 0.32], [0.56, 0.02], [0.56, 1.6]]],
        2: [[...arc(0.5, 0.47, 0.45, 0.45, PI * 1.08, PI * 2.18, 16), [0.03, 1.58], [1, 1.58]]],
        3: [[...arc(0.48, 0.42, 0.4, 0.38, PI * 1.12, PI * 2.5, 14), ...arc(0.48, 1.18, 0.48, 0.4, PI * 1.5, PI * 2.88, 16)]],
        4: [[[0.74, 1.6], [0.74, 0.02], [0.02, 1.1], [1, 1.1]]],
        5: [[[0.92, 0.02], [0.16, 0.02], [0.09, 0.74], ...arc(0.48, 1.1, 0.48, 0.5, PI * 1.2, PI * 2.82, 18)]],
        6: [[...arc(0.95, 1.05, 0.9, 1.0, PI * 1.42, PI, 10), ...arc(0.5, 1.12, 0.45, 0.46, PI, PI * 3, 22)]],
        7: [[[0.02, 0.02], [1, 0.02], [0.34, 1.6]]],
        8: [arc(0.5, 0.42, 0.37, 0.4, PI / 2, PI * 2.5, 18), arc(0.5, 1.16, 0.46, 0.44, -PI / 2, PI * 1.5, 20)],
    };
    DIGITS[9] = DIGITS[6].map(s => s.map(([x, y]) => [1 - x, 1.6 - y]));
    // The year's strokes, laid out side by side: each digit 1 wide, a gap of 0.45.
    function yearStrokes(year) {
        const s = String(year), out = [];
        for (let i = 0; i < s.length; i++) for (const stroke of DIGITS[s[i]] || []) out.push(stroke.map(([x, y]) => [x + i * 1.45, y]));
        return { strokes: out, w: s.length * 1.45 - 0.45, h: 1.6 };
    }
    // Candles along the strokes, drawn to read upright from the bank (laid
    // out on the screen, then put down on the ice where those pixels fall):
    // one every `gap` design pixels, each with its share of the way along
    // (`t`, 0 to 1, the order they are traced in) and its place in metres.
    function numerals(cam, L, year, gap = 7) {
        const { strokes, w, h } = yearStrokes(year), b = L.numBox, k = Math.min(b.w / w, b.h / h), x0 = b.cx - w * k / 2, y0 = b.y0 + (b.h - h * k) / 2;
        const step = gap * cam.u, out = [];
        let total = 0;
        for (const st of strokes) for (let i = 1; i < st.length; i++) total += Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]) * k;
        let run = 0;
        for (const st of strokes) {
            let carry = 0;
            for (let i = 1; i < st.length; i++) {
                const ax = x0 + st[i - 1][0] * k, ay = y0 + st[i - 1][1] * k, bx = x0 + st[i][0] * k, by = y0 + st[i][1] * k, seg = Math.hypot(bx - ax, by - ay);
                for (let s = carry; s < seg; s += step) {
                    const px = ax + (bx - ax) * s / seg, py = ay + (by - ay) * s / seg, zz = cam.zAt(py), x = cam.xAt(px, zz), d = zz * cam.zm;
                    if (!L.onLand(x, d) && L.lanterns.every(l => Math.hypot(l.x - x, l.d - d) > 0.9)) out.push({ x, d, z: zz, sx: px, sy: py, t: (run + s) / total, seed: out.length * 7919 % 1000 / 1000 });
                }
                carry = (carry - seg) % step; if (carry < 0) carry += step;
                run += seg;
            }
        }
        return out;
    }

    // ---- The skaters' bodies -------------------------------------------------------------
    // Joints in metres in the skater's own frame: x forward, y up, z to their
    // left. A grown-up's proportions; a child's are `k` of them, with a
    // bigger head for their size.
    const BODY = { thigh: 0.45, shin: 0.43, ankle: 0.09, hipW: 0.1, torso: 0.52, neck: 0.09, head: 0.115, shW: 0.19, upper: 0.29, fore: 0.27 };
    const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
    const len3 = a => Math.hypot(a[0], a[1], a[2]);
    // Two-bone IK in 3D: the knee (or elbow) between root and end, bent toward `pole`.
    function ik3(root, end, l1, l2, pole) {
        const v = sub3(end, root), d = Math.max(1e-6, len3(v)), dc = clamp(d, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4), n = mul3(v, 1 / d);
        const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
        const pd = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2];
        let p = sub3(pole, mul3(n, pd));
        const pl = len3(p) || 1;
        p = mul3(p, 1 / pl);
        return add3(add3(root, mul3(n, a)), mul3(p, h));
    }

    // A pose. kind: 'skate' (a push to the side and a glide, the legs taking
    // turns: `ph` 0 to 1 is both), 'walk' (heels planted: `ph` advances by
    // speed / (2 × stride)), 'stand' or 'stoop'. o: { arms: 'swing' |
    // 'behind' | 'pockets' | 'balance' | 'taper' | 'rope' | 'hold', k (size),
    // lean (extra), bend (stoop, 0 to 1), holdSide (+1 left), roll (skate:
    // leaning into a turn, + left) }.
    function pose(kind, ph, o = {}) {
        const k = o.k ?? 1, B = BODY, side = i => i === 0 ? 1 : -1;
        const legLen = (B.thigh + B.shin) * k, ankleH = B.ankle * k;
        const feet = [null, null], onIce = [true, true], blade = [null, null];
        let px = 0, py, pz = 0, lean = 0.06, yaw = 0, swing = 0;
        if (kind === 'skate') {
            const u = (ph * 2) % 1, half = ph % 1 < 0.5 ? 0 : 1, pushLeg = half === 0 ? 1 : 0, glide = 1 - pushLeg;
            for (const i of [0, 1]) {
                const s = side(i);
                if (i === pushLeg) {
                    if (u < 0.6) { const e = ease(u / 0.6); feet[i] = [0.03 - 0.33 * e, 0, s * (0.09 + 0.38 * e)]; blade[i] = 0.12 + 0.62 * e; }
                    else { const r = (u - 0.6) / 0.4, e = ease(r); feet[i] = [lerp(-0.3, 0.13, e), 0.12 * Math.sin(Math.PI * r), s * lerp(0.47, 0.09, e)]; blade[i] = lerp(0.74, 0.08, e); onIce[i] = false; }
                } else { feet[i] = [lerp(0.13, 0.03, u), 0, s * 0.09]; blade[i] = 0.06; }
                feet[i] = mul3(feet[i], k);
            }
            pz = side(glide) * 0.075 * k * Math.sin(Math.PI * u);
            py = legLen * 0.87 + ankleH - 0.035 * k * Math.sin(Math.PI * u);
            lean = 0.34 + (o.lean ?? 0);
            yaw = 0.14 * Math.sin(TAU * ph);
            swing = Math.sin(TAU * ph);
        } else if (kind === 'walk') {
            const S = 0.5 * k;
            for (const i of [0, 1]) {
                const p = (ph + (i === 0 ? 0 : 0.5)) % 1, s = side(i);
                if (p < 0.5) feet[i] = [S * (0.5 - 2 * p), 0, s * 0.09 * k];
                else { const r = (p - 0.5) / 0.5; feet[i] = [S * (-0.5 + ease(r)), 0.08 * k * Math.sin(Math.PI * r), s * 0.09 * k]; onIce[i] = false; }
                blade[i] = 0.05 * s;
            }
            py = legLen * 0.97 + ankleH - 0.018 * k * Math.cos(2 * TAU * ph);
            pz = 0.022 * k * Math.sin(TAU * ph);
            lean = 0.07 + (o.lean ?? 0);
            yaw = 0.07 * Math.sin(TAU * ph);
            swing = Math.sin(TAU * ph) * 0.45;
        } else {
            const bend = kind === 'stoop' ? (o.bend ?? 1) : 0;
            for (const i of [0, 1]) { feet[i] = mul3([0.04 - (i === 0 ? 0.06 : 0) * bend, 0, side(i) * 0.12], k); blade[i] = side(i) * 0.12; }
            py = legLen * (0.975 - 0.2 * bend) + ankleH;
            pz = 0.02 * k * Math.sin(TAU * ph);
            px = -0.12 * k * bend;
            lean = 0.04 + 0.95 * bend + (o.lean ?? 0);
        }
        // Leaning into a turn (`roll`, radians, + toward the left): the hips swing over toward the
        // middle of the turn while the blades stay where they are.
        const roll = kind === 'skate' ? clamp(o.roll ?? 0, -0.4, 0.4) : 0;
        pz += Math.sin(roll) * py * 0.55;
        const ankles = feet.map(f => add3(f, [0, ankleH, 0]));
        // A foot beyond a straight leg's reach: sink into the knees until it isn't.
        const reach = legLen * 0.985;
        for (const i of [0, 1]) {
            const a = ankles[i], dx = px - a[0], dz = pz + side(i) * B.hipW * k - a[2], flat = reach * reach - dx * dx - dz * dz;
            if (flat > 0 && py - a[1] > Math.sqrt(flat)) py = a[1] + Math.sqrt(flat);
        }
        const pelvis = [px, py, pz], hips = [0, 1].map(i => add3(pelvis, [0, 0, side(i) * B.hipW * k]));
        const knees = [0, 1].map(i => ik3(hips[i], ankles[i], B.thigh * k, B.shin * k, [1, 0.15, side(i) * 0.12]));
        // The blades: along the foot, turned out as it pushes.
        const blades = feet.map((f, i) => { const a = (kind === 'skate' ? blade[i] * side(i) : blade[i] * 0.5), dir = [Math.cos(a), 0, Math.sin(a)]; return [add3(f, mul3(dir, -0.15 * k)), add3(f, mul3(dir, 0.17 * k))]; });
        // Into a turn: the body tips over the blades, its back held straight.
        const cr = Math.cos(roll), sr = Math.sin(roll);
        const T = B.torso * k, chest = add3(pelvis, [Math.sin(lean) * T, Math.cos(lean) * cr * T, Math.cos(lean) * sr * T]);
        const neck = add3(chest, [Math.sin(lean * 0.55) * B.neck * k, Math.cos(lean * 0.55) * cr * B.neck * k, Math.cos(lean * 0.55) * sr * B.neck * k]);
        const hk = k < 0.9 ? Math.pow(k, 0.6) : k, head = add3(neck, [0.035 * hk, B.head * hk * cr, B.head * hk * sr]);
        const sh = [0, 1].map(i => add3(chest, [Math.sin(yaw) * side(i) * B.shW * k, -0.03 * k, Math.cos(yaw) * side(i) * B.shW * k]));
        const elbows = [null, null], hands = [null, null], arms = o.arms || 'swing', U = B.upper * k, F = B.fore * k;
        for (const i of [0, 1]) {
            const s = side(i), S = sh[i];
            let hand, pole = [-1, 0, s * 0.4];
            if (kind === 'stoop' && arms === 'taper' && i === 1) hand = add3(S, [0.42 * k + 0.1 * (o.bend ?? 1), -0.34 * k, -0.06 * k]);
            else if (arms === 'behind') { hand = add3(pelvis, [-0.17 * k, 0.12 * k, s * 0.04 * k]); pole = [-0.6, -0.1, s]; }
            else if (arms === 'pockets') { hand = add3(pelvis, [0.07 * k, 0.03 * k, s * 0.17 * k]); pole = [-1, 0, s * 0.8]; }
            else if (arms === 'balance') { hand = add3(S, [0.2 * k, -0.2 * k + 0.04 * k * Math.sin(TAU * ph * 2 + i), s * 0.38 * k]); pole = [0, -0.6, s]; }
            else if (arms === 'taper' && i === 1) { hand = add3(S, [0.36 * k, 0.02 * k, -0.04 * k]); pole = [0, -1, -0.3]; }
            else if (arms === 'rope' && i === 1) { hand = add3(S, [-0.24 * k, -0.42 * k, -0.08 * k]); pole = [0.4, 0, -0.5]; }
            else if (arms === 'hold' && s === (o.holdSide ?? 1)) { hand = add3(pelvis, [0.08 * k, 0.1 * k, s * 0.36 * k]); pole = [-0.5, -0.3, s]; }
            else {
                // A swing: the arm opposite the pushing leg comes forward and across.
                const a = (kind === 'skate' ? 0.85 : 1) * swing * s, fwd = a > 0 ? a : a * 0.8;
                const el = add3(S, [Math.sin(fwd) * U, -Math.cos(fwd) * U, s * 0.05 * k]);
                hand = add3(el, [Math.sin(fwd + 0.4) * F, -Math.cos(fwd + 0.4) * F, (fwd > 0 ? -s * 0.14 * fwd : s * 0.04) * k]);
                elbows[i] = el; hands[i] = hand;
                continue;
            }
            elbows[i] = ik3(S, hand, U, F, pole);
            hands[i] = hand;
        }
        return { pelvis, chest, neck, head, hips, knees, ankles, feet, blades, sh, elbows, hands, onIce, k, headR: B.head * hk * 0.95 };
    }

    // Between two poses (a skater slowing to a stand): every joint part way.
    function blend(p, q, t) {
        if (t <= 0) return p;
        if (t >= 1) return q;
        const j = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], out = { k: p.k, headR: p.headR, onIce: t < 0.5 ? p.onIce : q.onIce };
        for (const key of ['pelvis', 'chest', 'neck', 'head']) out[key] = j(p[key], q[key]);
        for (const key of ['hips', 'knees', 'ankles', 'feet', 'sh', 'elbows', 'hands']) out[key] = [j(p[key][0], q[key][0]), j(p[key][1], q[key][1])];
        out.blades = [0, 1].map(i => [j(p.blades[i][0], q.blades[i][0]), j(p.blades[i][1], q.blades[i][1])]);
        return out;
    }

    // ---- Skating ---------------------------------------------------------------------
    // How a recreational skater moves: one fixed step `dt` (the cast steps at
    // 60 Hz). Nothing snaps. The heading turns at a rate that itself eases
    // toward what steering asks (`o.want`), within a turning circle and a top
    // rate, so a change of direction is a long arc and a turnaround a wide
    // loop. Speed comes from pushes, each stroke of the stride adding a
    // pulse, and drains on the glide by ice and air (harder only when they
    // mean to slow: `o.pace` below their speed). Below their pace they push;
    // over it they finish the stroke, bring the feet together and glide; now
    // and then a long glide anyway. `ph`: the stride (0 to 1, two pushes),
    // held on a glide. `roll`: the lean into the turn (tan = v·ω/g, to 0.35);
    // `pk`: how much they are pushing (a forward lean); `rest`:
    // how far they have come to a stand.
    // s: { x, d, a, speed, w, ph, held, coast, roll, pk, rest }.
    const SKATE = { radius: 3, rate: 1.1, ease: 0.6, gain: 0.8, mu: 0.05, drag: 0.004, brake: 0.5, push: 0.3, boost: 1.4, cadence: [0.3, 0.09] };
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const PULSE = 0.6 * 2 / Math.PI;    // a stroke's pulse, sin over the first 0.6 of it, averaged over the stroke
    function glide(s, o, dt, random) {
        const S = SKATE, v = s.speed, vt = Math.max(0, o.pace);
        // Turning: the rate steering wants, as a curvature inside the turning circle, eased into.
        const vs = Math.max(0.9, v), err = wrap(o.want - s.a);
        const w = clamp(clamp(err * S.gain, -S.rate, S.rate) / vs, -1 / S.radius, 1 / S.radius) * vs;
        s.w = clamp(s.w + (w - s.w) * (1 - Math.exp(-dt / S.ease)), -vs / S.radius, vs / S.radius);    // slowing, the circle shrinks with them
        s.a = wrap(s.a + s.w * dt);
        // The stride: a stroke ends every half; at its end, push on or glide.
        let acc = 0;
        if (s.held) {
            s.coast = Math.max(0, (s.coast || 0) - dt);
            if (!s.coast && vt > 0.3 && v < vt * 0.92 - 0.05) s.held = false;
        }
        if (!s.held) {
            const next = s.ph + (S.cadence[0] + S.cadence[1] * v) * dt;
            if (Math.floor(next * 2) > Math.floor(s.ph * 2)) {
                const glideNow = vt < 0.3 || v > vt * 1.02, long = !glideNow && v > vt * 0.7 && random() < 0.06;
                if (glideNow || long) { s.held = true; s.coast = long ? 2 + 3 * random() : 0; s.ph = (Math.floor(next * 2) / 2) % 1; }
                else s.ph = next % 1;
            } else s.ph = next;
            const u = (s.ph * 2) % 1;
            if (!s.held && u < 0.6) acc = (S.push + S.boost * clamp((vt - v) / Math.max(1, vt))) * Math.sin(Math.PI * u / 0.6) / PULSE;
        }
        const dec = S.mu + S.drag * v * v + S.brake * clamp((v - vt) / 1.2);
        s.speed = Math.max(0, v + (acc - dec) * dt);
        s.x += Math.cos(s.a) * s.speed * dt;
        s.d += Math.sin(s.a) * s.speed * dt;
        const by = t => 1 - Math.exp(-dt / t);
        s.pk += ((s.held ? 0 : 1) - s.pk) * by(0.4);
        s.rest += ((s.held && s.speed < 0.35 ? 1 : 0) - s.rest) * by(0.6);
        s.roll = clamp(Math.atan(s.speed * s.w / 9.8), -0.35, 0.35);
        return s;
    }

    // ---- No pink ---------------------------------------------------------------------
    // The shared light (VillageLogic.light) has rose dusks; this picture has
    // amber ones. A colour whose hue falls in the magenta-to-rose band is
    // turned: the bluer half to blue, the redder half to amber. `k` (0 to 1,
    // the low sun's share) turns harder: blue light added to amber goes
    // lilac, so at dusk the blues lean to the cyan side and the ambers to the
    // yellow, and what they add up to is grey.
    function unpink(c, k = 0) {
        const r = c[0], g = c[1], b = c[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn;
        if (mx <= 0 || dl / mx < 0.06) return c;
        let h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
        h *= 60; if (h < 0) h += 360;
        const blueFrom = 236 - 30 * k, warmTo = 22 + 12 * k;
        if (!(h > blueFrom || h < warmTo)) return c;
        const s = dl / mx * (0.85 - 0.15 * k), v = mx, nh = h > blueFrom && h < 318 ? 222 - 18 * k : 28 + 8 * k;
        const f = (n) => { const kk = (n + nh / 60) % 6; return v - v * s * Math.max(0, Math.min(kk, 4 - kk, 1)); };
        return [f(5), f(3), f(1)];
    }
    // How much harder to turn them: the sun low, setting or rising.
    const duskK = sunAlt => smooth(-16, -7, sunAlt) * (1 - smooth(12, 26, sunAlt));
    const hueOf = c => { const [r, g, b] = c, mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn; if (!dl) return { h: 0, s: 0 }; let h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; h *= 60; if (h < 0) h += 360; return { h, s: dl / mx }; };

    return { TAU, clamp, lerp, smooth, ease, camera, layout, catmull, polyline, route, lighter, WALK, STOOP, LIGHT, evening, crowd, midnight, MIDNIGHT, lanternWant, calendar, comingYear,
        DIGITS, yearStrokes, numerals, BODY, ik3, pose, blend, SKATE, glide, unpink, duskK, hueOf, KINDS, FAR };
})();
