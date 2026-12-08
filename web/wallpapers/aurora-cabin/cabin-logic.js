// Aurora Cabin (SPEC §10.53): the pure parts. A lone log cabin in deep snow
// on a knoll by a frozen lake, an open ridge beyond it, spruce woods behind,
// and the northern lights over it all. No DOM here, so the unit tests run it
// in a Node vm (tools/aurora-cabin.test.mjs).
//
// The world, as Lone Tree's (LoneLogic): x to the right, y up, z away from
// the camera, metres. The camera stands on the snow 1.7 m up and looks level
// (north, at the aurora); a point lands at
//   sx = cx + fpx · x / z,   sy = hY − fpx · (y − camH) / z.
// Lone Tree's helpers (the seeded generator, the hours, the moon's phase,
// Christmas, a brush stroke's run) are reused, not copied.

const CabinLogic = (() => {
    const { TAU, clamp, mix, smooth, rng, lookAt, isEveningDusk, dayKey, moonPhase, festive, hexRgb, level: twinkle, filament, PATTERNS, PATTERN_ORDER, moving } = LoneLogic;

    // ---- Noise -----------------------------------------------------------------------------------
    // Value noise in one and two dimensions, smooth and repeatable, for the
    // aurora's folds and rays and the smoke's eddies.
    const hash = (i, j = 0) => { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    function noise2(x, y) {
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
        const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
        return mix(mix(a, b, u), mix(c, d, u), v);
    }
    function fbm(x, y, oct = 3) {
        let s = 0, a = 0.5, n = 0;
        for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; x *= 2.03; y *= 1.97; a *= 0.5; }
        return s / n;
    }

    // ---- Colour: no pink, ever ---------------------------------------------------------------------
    // The hue of an [r, g, b] in degrees, and whether it is pink or magenta
    // (hue 290°–345° with any saturation worth the name). A unit test runs
    // every colour here through it.
    function hue([r, g, b]) {
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
        if (d < 1e-6) return { h: 0, s: 0 };
        let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h *= 60; if (h < 0) h += 360;
        return { h, s: d / mx };
    }
    const isPink = c => { const { h, s } = hue(c); return s > 0.15 && h > 290 && h < 345; };

    // The string lights: warm white, the classic five (red, green, blue,
    // amber, warm white), gold and ice. No pink.
    const PALETTES = {
        warm: { name: '✨ Warm white', colours: ['#ffd9a0', '#ffe2b4', '#ffcf8a', '#ffe8c4'], pool: [255, 196, 130] },
        classic: { name: '🎄 Classic', colours: ['#ff3a1c', '#2bd65e', '#3a7bff', '#ffa424', '#ffdfa8'], pool: [255, 196, 150] },
        gold: { name: '🏺 Gold', colours: ['#ffb43a', '#ffc85a', '#ff9a2a', '#ffd27a'], pool: [255, 170, 84] },
        ice: { name: '🧊 Ice', colours: ['#dff0ff', '#a8d4ff', '#ffffff', '#8cc8ff'], pool: [176, 208, 255] },
    };
    const PALETTE_ORDER = Object.keys(PALETTES);
    // Lamplight through the windows and from the lantern: a fire's amber.
    const LAMP = [255, 165, 80];

    // ---- The camera ------------------------------------------------------------------------------

    const CAM_H = 3.4;
    const RIDGE_Z = 110;          // the open ridge's crest: the reindeer walk it, against the sky
    // The cabin: L along its front, D deep, walls hw to the eaves, a steep
    // roof (pitch, rad), turned theta so we see its front and its left gable.
    const CABIN = { z: 26, L: 8.2, D: 6.0, hw: 2.75, pitch: 0.86, theta: 0.38, base: 0.55 };

    // The ground's height (m) at (x, z) for a camera: a level foreground,
    // the meadow rising gently to the cabin's knoll, the frozen lake (flat)
    // to the left, its shore blended. The ridge beyond is its own silhouette.
    function baseGround(z) { return z < 10 ? 0 : 0.028 * (z - 10) - 0.0002 * Math.max(0, z - 40) * (z - 40); }
    function ground(cam, x, z) {
        let h = baseGround(z);
        const K = cam.knoll, dk = Math.hypot((x - K.x) / 11, (z - K.z) / 9);
        h += 0.62 * Math.exp(-dk * dk * 1.4);
        h += 0.12 * Math.sin(x * 0.21 + cam.k) * smooth((z - 6) / 10) + 0.08 * Math.sin(x * 0.53 + z * 0.17 + cam.k * 2);
        const Lk = cam.lake, dl = Math.hypot((x - Lk.x) / Lk.rx, (z - Lk.z) / Lk.rz);
        if (dl < 1.35) h = mix(Lk.y, h, smooth((dl - 1) / 0.35));
        return h;
    }
    // Inside the lake's ice (with a ragged shore from its seed)?
    function onLake(cam, x, z) {
        const Lk = cam.lake, a = Math.atan2((z - Lk.z) / Lk.rz, (x - Lk.x) / Lk.rx);
        const r = 1 + 0.07 * Math.sin(a * 3 + cam.k) + 0.04 * Math.sin(a * 7 + cam.k * 3);
        return Math.hypot((x - Lk.x) / Lk.rx, (z - Lk.z) / Lk.rz) < r;
    }

    // Lay the camera out for a W×H screen with `bottom` px kept clear. The
    // cabin takes `share` of the width (capped by the height on a wide
    // screen), its front corner's foot at `foot` of the usable height.
    function camera(W, H, bottom = 0, o = {}) {
        const Hu = Math.max(1, H - bottom), portrait = W < H * 0.9;
        const share = portrait ? 0.62 : 0.34;
        const fpx = Math.min(share * W * CABIN.z / 9.4, (portrait ? 1.05 : 1.45) * Hu);
        const u = o.u ?? (portrait ? 0.5 : 0.64), cx = W / 2;
        const cab = { ...CABIN };
        cab.x = (u * W - cx) * cab.z / fpx;
        const k = o.k || 0;
        const cam = { W, H, Hu, bottom, portrait, camH: CAM_H, fpx, cx, k, cabin: cab };
        cam.knoll = { x: cab.x, z: cab.z };
        // The lake: left of the cabin, from 40 to 95 m out.
        const half = z => W / 2 * z / fpx;
        const lx = -half(68) * (portrait ? 0.55 : 0.5);
        cam.lake = { x: lx, z: 62, rx: Math.max(30, half(62) * (portrait ? 1.0 : 0.62)), rz: 24, y: baseGround(62) - 0.35 };
        cab.y = ground(cam, cab.x, cab.z) + 0.05;
        const footShare = portrait ? 0.74 : 0.75;
        cam.hY = footShare * Hu + fpx * (cab.y - CAM_H) / cab.z;
        return cam;
    }
    const sx = (cam, x, z) => cam.cx + cam.fpx * x / z;
    const sy = (cam, y, z) => cam.hY - cam.fpx * (y - cam.camH) / z;
    const project = (cam, x, y, z) => [sx(cam, x, z), sy(cam, y, z)];
    const worldX = (cam, px, z) => (px - cam.cx) * z / cam.fpx;
    const worldY = (cam, py, z) => cam.camH + (cam.hY - py) * z / cam.fpx;
    const groundY = (cam, x, z) => sy(cam, ground(cam, x, z), z);
    // The depth of the ground seen at (px, py), marching out: null beyond zMax.
    function groundDepthAt(cam, px, py, zMax = 100) {
        for (let z = 1.5; z <= zMax; z *= 1.02) if (groundY(cam, worldX(cam, px, z), z) <= py) return z;
        return null;
    }

    // The open ridge's crest, in px above the horizon as a share of the
    // usable height, across the screen (f 0..1): high on the left, a saddle
    // past the middle where the far peaks show, then falling into the woods
    // behind the cabin. The seed rolls it.
    function crestRise(cam, f, seed = 1) {
        const p = seed * 0.37;
        const left = 0.15 + 0.03 * Math.sin(f * 6.1 + p) + 0.018 * Math.sin(f * 15.3 + p * 3) + 0.008 * Math.sin(f * 37 + p * 5);
        const env = 1 - 0.62 * smooth((f - 0.28) / 0.34);
        return Math.max(0.035, left * env);
    }
    const crestPx = (cam, px, seed) => cam.hY - crestRise(cam, px / cam.W, seed) * cam.Hu;
    // The crest's height in the world at x (m), at its depth: where the reindeer walk.
    const crestH = (cam, x, seed) => worldY(cam, crestPx(cam, sx(cam, x, RIDGE_Z), seed), RIDGE_Z);

    // ---- The cabin, in the world -----------------------------------------------------------------
    // A point on the cabin in its own frame: u along the front (0 at the
    // front-left corner), v back from the front wall, h above its base.
    function cabinPoint(cab, u, v, h) {
        const c = Math.cos(cab.theta), s = Math.sin(cab.theta);
        const du = u - cab.L / 2, dv = v - cab.D / 2;
        return { x: cab.x + du * c - dv * s, z: cab.z + du * s + dv * c, y: cab.y + h };
    }
    // The other way: a world (x, z) in the cabin's frame { u, v }.
    function cabinLocal(cab, x, z) {
        const c = Math.cos(cab.theta), s = Math.sin(cab.theta), dx = x - cab.x, dz = z - cab.z;
        return { u: dx * c + dz * s + cab.L / 2, v: -dx * s + dz * c + cab.D / 2 };
    }
    const cabinRidge = cab => cab.hw + cab.D / 2 * Math.tan(cab.pitch);
    // The porch roof: a cat-slide off the front of the main roof, shallower,
    // out over the porch to its eave.
    const PORCH_PITCH = 0.24;
    const porchEave = (cab, depth) => cab.hw - (depth + 0.2) * Math.tan(PORCH_PITCH);
    // What light lands on at (x, z): the porch's floor under the porch, else the ground.
    function surface(cam, x, z) {
        const cab = cam.cabin, q = cabinLocal(cab, x, z), P = openings(cab).porch;
        if (q.u > P.u0 - 0.1 && q.u < P.u1 + 0.1 && q.v > -P.depth && q.v < 0.05) return cab.y + P.floor;
        if (q.u > 0 && q.u < cab.L && q.v > 0 && q.v < cab.D) return cab.y + 3;   // inside: never lit from outside
        return ground(cam, x, z);
    }

    // Where the windows, the door and the porch are (u, v, h in the cabin's
    // frame): two windows on the front either side of the door under the
    // porch, one in the gable end facing the lake.
    function openings(cab) {
        const L = cab.L;
        return {
            windows: [
                { wall: 'front', u0: 1.0, u1: 2.15, h0: 1.05, h1: 1.95, cols: 3, rows: 2 },
                { wall: 'front', u0: L - 2.35, u1: L - 1.2, h0: 1.05, h1: 1.95, cols: 3, rows: 2 },
                { wall: 'gable', v0: cab.D / 2 - 1.7, v1: cab.D / 2 - 0.8, h0: 1.1, h1: 1.95, cols: 2, rows: 2 },
            ],
            door: { u0: L / 2 - 0.3, u1: L / 2 + 0.55, h0: 0.45, h1: 2.4 },
            porch: { u0: 0.3, u1: L - 0.3, depth: 2.0, floor: 0.45, steps: [L / 2 - 0.55, L / 2 + 0.75] },
            chimney: { v0: cab.D / 2 - 0.55, v1: cab.D / 2 + 0.55, out: 0.95, top: cabinRidge(cab) + 1.0 },
            woodpile: { u0: L + 0.6, u1: L + 3.3, v0: 0.3, v1: 1.5, h: 1.25 },
        };
    }

    // A window's light on the snow: the lamp inside (high, near the
    // ceiling, back from the glass) through each pane, onto the ground. For
    // each pane, its four corners on the ground (world x, z). A pane whose
    // corner looks up never reaches the ground (the lamp is above them all).
    function windowPool(cam, cab, w) {
        const lampIn = 1.6, lampH = 2.55;
        const corner = (a, h) => w.wall === 'front' ? cabinPoint(cab, a, 0, h) : cabinPoint(cab, 0, a, h);
        const mid = w.wall === 'front' ? (w.u0 + w.u1) / 2 : (w.v0 + w.v1) / 2;
        const S = w.wall === 'front' ? cabinPoint(cab, mid, lampIn, lampH) : cabinPoint(cab, lampIn, mid, lampH);
        const a0 = w.wall === 'front' ? w.u0 : w.v0, a1 = w.wall === 'front' ? w.u1 : w.v1;
        const hit = P => {
            // March down the ray from the lamp through P to where it meets the ground.
            const dx = P.x - S.x, dy = P.y - S.y, dz = P.z - S.z;
            if (dy >= -1e-3) return null;
            let lo = 1, hi = 1;
            while (hi < 60) { const t = hi; if (S.y + dy * t <= surface(cam, S.x + dx * t, S.z + dz * t)) break; lo = hi; hi *= 1.3; }
            for (let i = 0; i < 18; i++) { const t = (lo + hi) / 2; if (S.y + dy * t <= surface(cam, S.x + dx * t, S.z + dz * t)) hi = t; else lo = t; }
            return { x: S.x + dx * hi, z: S.z + dz * hi, y: S.y + dy * hi };
        };
        const panes = [];
        for (let i = 0; i < w.cols; i++) for (let j = 0; j < w.rows; j++) {
            const b = 0.035;   // the muntins between the panes
            const u0 = mix(a0, a1, i / w.cols) + b, u1 = mix(a0, a1, (i + 1) / w.cols) - b;
            const h0 = mix(w.h0, w.h1, j / w.rows) + b, h1 = mix(w.h0, w.h1, (j + 1) / w.rows) - b;
            const q = [hit(corner(u0, h0)), hit(corner(u1, h0)), hit(corner(u1, h1)), hit(corner(u0, h1))];
            if (q.every(Boolean)) panes.push(q);
        }
        return { lamp: S, panes };
    }

    // ---- The scene -------------------------------------------------------------------------------

    // Everything placed for a seed on a camera: the spruce woods, birches,
    // the flank's scattered spruce, the lit spruce's place and bulbs, the
    // string lights, the stars, the moon, drifts. Deterministic.
    function layout(seed, cam, o = {}) {
        const R = rng(seed * 2654435761 + 7), cab = cam.cabin, W = cam.W;
        const half = z => W / 2 * z / cam.fpx + 4;
        const ops = openings(cab);
        const corner = cabinPoint(cab, 0, 0, 0), backR = cabinPoint(cab, cab.L, cab.D, 0);
        const firs = [];
        // The woods: behind the cabin and out to the right, thick toward the
        // back; thin scattered spruce on the lake's far shore and up the
        // ridge's flank; none on the ice, none in front of the cabin.
        for (let z = 30; z < 104; z += 1.1 + z * 0.022) {
            const hw = half(z), step = 1.6 + z * 0.05;
            for (let x = -hw; x < hw; x += step * (0.55 + R() * 0.8)) {
                const fx = x + (R() - 0.5) * step, fz = z + (R() - 0.5) * 1.4;
                if (onLake(cam, fx, fz) || Math.hypot((fx - cam.lake.x) / cam.lake.rx, (fz - cam.lake.z) / cam.lake.rz) < 1.12) continue;
                const f = (sx(cam, fx, fz) / W);
                // Behind the cabin and to its right: woods. Left: the ridge's flank, sparse.
                const right = smooth((f - 0.42) / 0.18), back = smooth((fz - 34) / 16);
                const want = right * (0.25 + 0.7 * back) + (1 - right) * (fz > 88 ? 0.16 : 0.04);
                // Keep the cabin's front clear and a gap round it.
                if (Math.hypot(fx - cab.x, (fz - cab.z) * 0.8) < 9) continue;
                if (R() > want) continue;
                const h = 7 + R() * 9 + (fz > 60 ? 3 : 0);
                firs.push({ x: fx, z: fz, h, w: h * (0.26 + R() * 0.12), seed: Math.floor(R() * 1e9), layer: 'land' });
            }
        }
        // A few close to the cabin, behind and beside it, to set it among trees.
        for (const [du, dv, hh] of [[-3.2, 4.2, 12], [1.2, 7.5, 15], [cab.L + 1.5, 4.8, 13.5], [cab.L + 4.2, 2.8, 10.5], [cab.L * 0.55, 9.5, 17]]) {
            const p = cabinPoint(cab, du, dv, 0), h = hh * (0.85 + R() * 0.3);
            firs.push({ x: p.x + (R() - 0.5), z: p.z + (R() - 0.5), h, w: h * (0.3 + R() * 0.08), seed: Math.floor(R() * 1e9), layer: 'land', close: true });
        }
        firs.sort((a, b) => b.z - a.z);

        // Birches: white trunks by the cabin, toward the lake, and one beyond the woodpile.
        const birches = [];
        for (const [du, dv] of [[-4.4, -1.2], [-6.1, 1.6], [cab.L + 4.8, -0.6]]) {
            const p = cabinPoint(cab, du, dv, 0);
            birches.push({ x: p.x, z: p.z, h: 7 + R() * 2.2, lean: (R() - 0.5) * 0.12, seed: Math.floor(R() * 1e9) });
        }
        // The lit spruce: in the snow left of the porch, between the cabin and us.
        const tp = cabinPoint(cab, -2.4, -3.8, 0);
        const tree = { x: tp.x, z: tp.z, h: 3.1, r: 0.95 };
        tree.y = ground(cam, tree.x, tree.z);
        const treeBulbs = [];
        const turns = 4.5;
        for (let i = 0; i < 46; i++) {
            const s = (i + 0.5) / 46, h = 0.3 + s * (tree.h - 0.55), r = tree.r * (1 - h / tree.h) + 0.05, a = s * turns * TAU + R() * 0.3;
            treeBulbs.push({ x: tree.x + Math.cos(a) * r, z: tree.z - Math.sin(a) * r, y: tree.y + h, front: Math.sin(a), along: s, phase: R(), colour: i % 5, order: s * 0.9 });
        }
        treeBulbs.push({ x: tree.x, z: tree.z, y: tree.y + tree.h + 0.1, front: 1, along: 1, phase: R(), colour: -1, star: true, order: 1 });

        // String lights: along the porch roof's eave and up the gable's
        // front rake to the ridge (eaves), and along the porch's rail
        // (porch), every 0.4 m or so, each run hanging in little sags.
        const eaves = [], porch = [], rid = cabinRidge(cab), P = ops.porch;
        const line = (list, a, b, n, sag, kind) => {
            for (let i = 0; i <= n; i++) {
                const t = i / n, y = mix(a.y, b.y, t) - sag * Math.sin(((t * n) % 1 + 0.5) * Math.PI);
                list.push({ x: mix(a.x, b.x, t), y, z: mix(a.z, b.z, t), phase: R(), colour: list.length % 5, along: list.length / 60, kind });
            }
        };
        const eaveH = porchEave(cab, P.depth) - 0.08;
        line(eaves, cabinPoint(cab, -0.35, -P.depth - 0.2, eaveH), cabinPoint(cab, cab.L + 0.35, -P.depth - 0.2, eaveH), Math.round((cab.L + 0.7) / 0.4), 0.05, 'eave');
        line(eaves, cabinPoint(cab, -0.45, 0, cab.hw + 0.1), cabinPoint(cab, -0.45, cab.D / 2, rid + 0.12), Math.round(Math.hypot(cab.D / 2, rid - cab.hw) / 0.4), 0.03, 'rake');
        line(eaves, cabinPoint(cab, -0.45, -P.depth - 0.2, eaveH + 0.02), cabinPoint(cab, -0.45, 0, cab.hw + 0.1), 5, 0.02, 'rake');
        for (const [a, b] of [[P.u0 + 0.1, P.steps[0]], [P.steps[1], P.u1 - 0.1]])
            line(porch, cabinPoint(cab, a, -P.depth + 0.05, P.floor + 0.92), cabinPoint(cab, b, -P.depth + 0.05, P.floor + 0.92), Math.max(2, Math.round((b - a) / 0.36)), 0.06, 'rail');
        // The stars, and the moon: high, on the lake's side.
        const moon = { u: cam.portrait ? 0.22 + R() * 0.1 : 0.16 + R() * 0.14, v: 0.08 + R() * 0.06 };
        // Drifts in the meadow: long, wind-carved, lit on the moon's side.
        const drifts = [];
        for (let i = 0; i < 22; i++) {
            const z = 9 + R() * 22, x = (R() - 0.5) * half(z) * 2;
            if (onLake(cam, x, z)) continue;
            drifts.push({ x, z, len: 2 + R() * 6, h: 0.15 + R() * 0.35, seed: Math.floor(R() * 1e9) });
        }
        // The path: from the porch steps toward us, off to the left, trodden.
        const steps = cabinPoint(cab, (P.steps[0] + P.steps[1]) / 2, -P.depth - 0.6, 0);
        const path = [];
        for (let i = 0; i <= 30; i++) {
            const t = i / 30, x = mix(steps.x, steps.x - 7 - R() * 0.2, t) + Math.sin(t * 3.1) * 1.4, z = mix(steps.z, 5, Math.pow(t, 0.85));
            path.push({ x, z, w: mix(0.7, 1.1, t) });
        }
        return { seed, firs, birches, tree, treeBulbs, eaves, porch, moon, drifts, path, ops, corner, backR };
    }

    // ---- Decorations -----------------------------------------------------------------------------

    const DECOR = ['wreath', 'eaves', 'porch', 'tree', 'candles', 'lantern', 'sled'];
    const DECOR_KEYS = { wreath: 'decoWreath', eaves: 'decoEaves', porch: 'decoPorch', tree: 'decoTree', candles: 'decoCandles', lantern: 'decoLantern', sled: 'decoSled' };
    const LEVELS = { none: [], simple: ['wreath', 'lantern', 'candles'], festive: DECOR };
    const LEVEL_ORDER = ['season', 'none', 'simple', 'festive', 'custom'];
    // In season: December to Twelfth Night.
    const inSeason = date => date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6);
    // Which decorations are up, as a Set, for the settings and the date.
    function decorFor(config, date) {
        let lvl = config.decorations;
        if (lvl === 'season') lvl = inSeason(date) ? 'festive' : 'none';
        if (lvl === 'custom') return new Set(DECOR.filter(d => config[DECOR_KEYS[d]]));
        return new Set(LEVELS[lvl] || []);
    }

    // ---- The aurora ------------------------------------------------------------------------------
    // Tonight's display, a pure function of the date: quiet some nights,
    // lively on most, strong now and then (a night runs noon to noon). Its
    // strength (0..1) and a Kp-like index for the report.
    function auroraNight(date) {
        const d = new Date(date.getTime());
        if (d.getHours() < 12) d.setDate(d.getDate() - 1);
        const R = rng((d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) * 2246822519 + 3);
        R(); const r = R(), j = R();
        const strength = r < 0.22 ? 0.18 + j * 0.17 : r < 0.72 ? 0.38 + j * 0.3 : 0.7 + j * 0.3;
        const kp = Math.round(clamp(1 + strength * 7.4, 1, 9));
        return { strength, kp, word: kp <= 2 ? 'quiet' : kp <= 4 ? 'lively' : kp <= 6 ? 'strong' : 'a storm' };
    }
    // Through the night: low in the early evening, a substorm's peak before
    // midnight, a glow that pulses toward dawn. hour: 0..24 (local).
    function auroraHour(hour) {
        const h = hour < 12 ? hour + 24 : hour;                     // 12..36
        const rise = smooth((h - 17) / 3), peak = Math.exp(-Math.pow((h - 23.2) / 1.6, 2)), late = 1 - 0.45 * smooth((h - 27) / 4);
        return clamp((0.45 + 0.35 * rise + 0.55 * peak) * late, 0, 1.2);
    }
    // The activity now: tonight's strength, the hour, a slow swell over a
    // few minutes, now and then a substorm's brightening (a few minutes,
    // eased in and out, restrained) and a surge (0..1, from a tap or A)
    // that brings the curtains up. t: seconds (the clock, so a reload looks
    // the same).
    function auroraActivity(night, hour, t, surge = 0) {
        const swell = 0.55 + 0.35 * fbm(t / 95, 3.1, 2), substorm = 0.45 * smooth((fbm(t / 260, 8.7, 2) - 0.58) / 0.14);
        return clamp(night.strength * auroraHour(hour) * (swell + substorm) + surge * 0.9, 0, 1.6);
    }
    // How fast the display moves at an activity: quiet arcs drift, an active
    // one runs. The manager advances a motion clock m by pace × dt (eased),
    // so the patterns' positions never depend on act × time (SPEC §10.53:
    // a rate × the epoch's seconds re-scrambled the folds whenever the
    // activity moved, which read as jerks).
    function auroraPace(act) {
        return 0.35 + 0.8 * smooth((act - 0.3) / 0.9) + 0.35 * Math.max(0, act - 1);
    }
    // The curtains: a few folded sheets, far to near, each its own height,
    // folds, rays and slow breathing; teal (0..1) mixes its colour from green
    // toward teal. Low over the hills, as a real display seen from a long way
    // south of it is: its hem just over the far peaks, its rays fading out
    // over a tall height above. Speeds are in display widths per second of
    // the motion clock (pace 1 is a lively display); dir is the way its waves
    // run along it (the eastward or westward drift of real rays).
    function curtains(seed, n = 3) {
        const R = rng(seed * 7 + 31), list = [];
        for (let i = 0; i < n; i++) {
            const depth = n === 1 ? 0.4 : i / (n - 1);                 // 0 far, 1 near
            list.push({
                depth, base: mix(0.58, 0.45, depth) + (R() - 0.5) * 0.06, // the lower border, as a share of the sky above the horizon
                arcC: 0.2 + R() * 0.6, arcA: (0.3 + R() * 0.4) * (R() < 0.5 ? 1 : -0.5), tilt: (R() - 0.5) * 0.2,
                tall: mix(0.3, 0.44, depth) * (0.85 + R() * 0.3),
                foldF: 1.2 + R() * 1.4, foldA: 0.04 + R() * 0.035, bowA: (R() - 0.5) * 0.2,
                dir: R() < 0.5 ? -1 : 1,
                fold: (0.007 + R() * 0.004) * mix(0.8, 1.2, depth),      // folds and festoons travelling along it
                phase: R() * 50, seed: R() * 90,
                rayF: 50 + R() * 30,                                     // rays across the display (fifty to eighty: some 15 km apart, seen from a few hundred km)
                teal: R() * 0.6, weight: i === 0 ? 0.55 : mix(0.75, 1, depth), span: [-0.2 + R() * 0.45, 0.6 + R() * 0.55],
                pulse: 24 + R() * 30,                                    // seconds: its slow breathing
            });
        }
        // Drawn after the rest, so a seed's curtains keep the shapes they had before these were added.
        for (const c of list) Object.assign(c, {
            wave: (0.034 + R() * 0.018) * mix(0.8, 1.2, c.depth),        // brightenings running along it
            ray: (0.011 + R() * 0.006) * mix(0.8, 1.2, c.depth),         // rays sliding along it
        });
        return list;
    }
    // A curtain across the sky at f (0..1 of the width) on the motion clock m
    // and the plain clock t (both seconds, small numbers), activity act: its x
    // (f displaced by the folds), its lower border and its top as shares of
    // the sky above the horizon (0 the horizon, 1 the top), the sheet's
    // brightness and how high its rays reach here (cluster, 0..1). Every
    // pattern is a smooth noise translated along the curtain by m (so folds,
    // festoons, brightenings and rays travel, as in real-time footage) and
    // morphed slowly by t; act only scales amplitudes, never a rate. Where a
    // fold turns edge-on the sheet crowds into fewer pixels and brightens:
    // the caller works that out from neighbouring x.
    function curtainAt(c, f, m, t, act) {
        const a1 = Math.min(1, act), d = c.dir;
        const fold = (fbm(f * c.foldF - m * c.fold * c.foldF * d + c.phase, c.seed + t * 0.011, 3) - 0.5) * 2;
        const x = f + fold * c.foldA * (0.7 + 0.6 * a1) + c.bowA * (f - 0.5) * (f - 0.5);
        const wave = 0.3 + 0.7 * smooth((fbm(f * 2.2 - m * c.wave * 2.2 * d + c.seed * 2, t * 0.017, 2) - 0.3) / 0.45);
        const breathe = 0.8 + 0.2 * Math.sin(t * TAU / c.pulse + c.seed) * (0.5 + 0.5 * fbm(t / 70, c.seed, 2));
        const sheet = wave * breathe * smooth((f - c.span[0]) / 0.2) * smooth((c.span[1] - f) / 0.2) * c.weight;
        const cluster = smooth((fbm(f * c.rayF * 0.11 - m * c.ray * c.rayF * 0.11 * d + c.seed, t * 0.009 + c.phase, 2) - 0.32) / 0.42);
        // The lower border: an arc across the sky, a slow swing, festoons that travel with the folds.
        const festoon = fbm(f * 3 - m * c.fold * 3 * d + c.seed, t * 0.012, 2) - 0.5;
        const lo = c.base + c.arcA * 0.6 * (f - c.arcC) * (f - c.arcC) + c.tilt * (f - 0.5) + 0.16 * festoon + 0.05 * Math.sin(f * 3.3 + c.seed + t * 0.003) + 0.045 * Math.sin(f * 7.1 + c.phase - t * 0.006) - act * 0.02;
        const hi = lo + c.tall * (0.5 + 0.6 * cluster) * (0.85 + 0.25 * a1);
        return { x, lo: Math.max(0.03, lo), hi, sheet, cluster };
    }
    // The fine rays at f: two sets of a few dozen, one sliding along the
    // curtain with its waves and a finer one the other way at 0.6 the speed
    // (rays pass one another), each changing at about 1 Hz at a point at
    // most (oxygen's green line glows ~0.7 s after it is struck, so real rays
    // brighten and fade over tenths of a second, never per frame). 0..1.
    // The shader in cabin-aurora.js draws the same thing per pixel; this one
    // is for the 2D fallback and the tests; rayPhases() gives both the offsets.
    function rayPhases(c, m, t) {
        return [m * c.ray * c.rayF * c.dir, m * c.ray * 0.6 * c.rayF * 2.37 * c.dir, t * 0.05 + c.seed, t * 0.07];
    }
    function rays(c, f, ph) {
        const s = f * c.rayF, a = noise2(s - ph[0], ph[2]), b = noise2(s * 2.37 + ph[1] + 31, ph[3]);
        return smooth((0.6 * a + 0.4 * b - 0.25) / 0.7);
    }
    // Colours from the lower border up: a pale, grey-green hem (oxygen's
    // 557.7 nm as a camera sees a faint display, not neon), the same green
    // fading up through a cooler teal and, on strong nights, the faintest
    // violet-blue at the very top. Never the pink lower border, nor red:
    // the owner's rule.
    function auroraProfile(teal = 0, act = 0.5) {
        const g = [[0, [150, 236, 152], 0], [0.025, [150, 236, 152], 1], [0.08, [122, 222, 130], 0.82], [0.2, [110, 212, 130], 0.52], [0.38, [98, 196, 138], 0.28],
            [0.6, [90, 172, 154], 0.12], [0.82, [112, 108, 184], 0.02 + 0.05 * clamp(act - 0.7, 0, 1)], [1, [112, 108, 184], 0]];
        return g.map(([v, c, a]) => [v, [mix(c[0], c[0] * 0.75, teal * 0.6), c[1], mix(c[2], Math.min(255, c[2] * 1.12 + 8), teal)], a]);
    }
    // The aurora's light on the snow (a colour to tint the snow's sky-facing light).
    const AURORA_LIGHT = [112, 214, 160];

    // ---- Smoke -----------------------------------------------------------------------------------
    // A puff of wood smoke from the chimney, in metres from its top: it
    // rises fast and slows, spreads, drifts with the wind and an eddy, and
    // thins. Pure, exact for any dt.
    function smokeStep(p, dt, wind, t) {
        p.age += dt;
        const rise = 0.85 * Math.exp(-p.age / 5) + 0.16;
        const eddy = (noise2(p.seed + p.age * 0.35, t * 0.05) - 0.5) * 0.9;
        p.x += (-wind * (0.25 + 0.1 * Math.min(p.age, 8)) + eddy * 0.5) * dt;
        p.y += rise * dt;
        p.r = 0.14 + 0.1 * p.age + 0.006 * p.age * p.age;
        const life = p.life;
        p.a = smooth(p.age / 0.12) * (1 - smooth((p.age - life * 0.35) / (life * 0.65)));
        return p.age < life;
    }

    // The window lights: lit at dusk and through the night; by day a faint
    // glow (someone's home). The first evening look each day lights them
    // (the manager keeps the day, as Lone Tree's light-up).
    const houseLevel = look => look === 'day' ? 0.22 : 1;
    const decoLevel = look => look === 'day' ? 0.25 : look === 'dusk' ? 0.85 : 1;

    return {
        TAU, clamp, mix, smooth, rng, hash, noise2, fbm, hue, isPink, hexRgb,
        PALETTES, PALETTE_ORDER, LAMP, PATTERNS, PATTERN_ORDER, moving, twinkle, filament,
        CAM_H, RIDGE_Z, CABIN, baseGround, ground, onLake, camera, sx, sy, project, worldX, worldY, groundY, groundDepthAt,
        crestRise, crestPx, crestH, cabinPoint, cabinLocal, cabinRidge, PORCH_PITCH, porchEave, surface, openings, windowPool, layout,
        DECOR, DECOR_KEYS, LEVELS, LEVEL_ORDER, inSeason, decorFor,
        auroraNight, auroraHour, auroraActivity, auroraPace, curtains, curtainAt, rayPhases, rays, auroraProfile, AURORA_LIGHT,
        smokeStep, houseLevel, decoLevel, lookAt, isEveningDusk, dayKey, moonPhase, festive,
    };
})();
