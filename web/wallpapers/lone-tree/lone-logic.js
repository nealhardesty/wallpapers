// Lone Tree (SPEC §10.48): the pure parts. A snowy, hilly evergreen forest at
// night in metres, seen through a lens; one fir in a clearing on the middle
// slope hung with Christmas lights. No DOM here, so the unit tests run it in
// a Node vm (tools/lone-tree.test.mjs).
//
// The world: x to the right, y up, z away from the camera, metres. The
// camera stands on a rise and looks level; a point lands at
//   sx = cx + fpx · x / z,   sy = hY − fpx · (y − camH) / z.
// The ground is a hollow at our feet and the middle slope rising beyond it,
// with the tree on it. Far hills are silhouettes with their own depths.

const LoneLogic = (() => {
    const TAU = Math.PI * 2;
    const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
    const SENSOR_DIAG = 0.0432;

    // A small seeded generator (the same seed, the same forest, whatever else ran).
    function rng(seed) {
        let s = (seed >>> 0) || 1;
        return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }

    // ---- The lights ------------------------------------------------------------------------------

    // No pink anywhere (a unit test checks every colour's hue).
    const PALETTES = {
        warm: { name: '✨ Warm white', colours: ['#ffd9a0', '#ffe2b4', '#ffcf8a', '#ffe8c4'] },
        classic: { name: '🎄 Classic', colours: ['#ff3a1c', '#2bd65e', '#3a7bff', '#ffa424', '#ffdfa8'] },
        vintage: { name: '🏺 Vintage', colours: ['#ff7a1e', '#1fb89a', '#2f5fd8', '#ffc23a', '#e8401c'] },
        ice: { name: '🧊 Ice', colours: ['#dff0ff', '#a8d4ff', '#ffffff', '#8cc8ff'] },
    };
    const PALETTE_ORDER = Object.keys(PALETTES);
    const hexRgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    // The colour the lights cast on the snow together, 0..1 (the warm plate
    // is baked in white light and multiplied by this): coloured bulbs mix
    // toward a warm white on the snow; ice is cold.
    const POOL = { warm: [255, 184, 104], classic: [255, 200, 140], vintage: [255, 176, 100], ice: [168, 206, 255] };
    const poolTint = palette => (POOL[palette] || POOL.warm).map(v => v / 255);

    const PATTERNS = {
        steady: '💡 Steady',
        twinkle: '✨ Gentle twinkle',
        'slow-fade': '🌙 Slow fade',
        chase: '🏃 Chasing',
        sparkle: '⚡ Sparkle',
    };
    const PATTERN_ORDER = Object.keys(PATTERNS);
    const moving = p => p !== 'steady';

    // How bright a bulb wants to be (0..1) under a pattern at time t (s).
    // b = { phase (0..1), along (its place on the garland, 0..1), colour }.
    function level(pattern, t, b) {
        switch (pattern) {
            case 'twinkle': {
                // Most of the time full; now and then one dips and comes back.
                const u = (t * 0.23 + b.phase * 7.31) % 1, dip = u < 0.12 ? Math.sin(u / 0.12 * Math.PI) : 0;
                return 1 - 0.7 * dip;
            }
            case 'slow-fade': return 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 0.55 + (b.colour % 3) * TAU / 3));
            case 'chase': return ((b.along * 40 - t * 1.6) % 4 + 4) % 4 < 1.6 ? 1 : 0.18;
            case 'sparkle': {
                const u = (t * 0.6 + b.phase * 13.7) % 1;
                return u < 0.04 ? 1 : 0.55;
            }
            default: return 1;
        }
    }
    // A filament warms in about a tenth of a second and cools in a quarter,
    // exactly for any dt.
    function filament(f, target, dt) {
        const tau = target > f ? 0.1 : 0.25;
        return target + (f - target) * Math.exp(-dt / tau);
    }

    // ---- The camera ------------------------------------------------------------------------------

    // The ground's height (m) at (x, z): a bank under the camera falling
    // into a hollow, then the middle slope rising away, rolling a little
    // side to side. `k` is the forest's own seed for the rolls.
    function ground(x, z, k = 0) {
        let h;
        if (z < 16) h = -3.2 * smooth(z / 16);
        else if (z < 24) h = -3.2;
        else h = -3.2 + (z - 24) * 0.22;
        const roll = 0.9 * Math.sin(x * 0.045 + k * 1.7) + 0.5 * Math.sin(x * 0.11 + k * 4.1);
        return h + roll * smooth((z - 18) / 20);
    }
    // Ground's slope along z (for how much of a patch of snow we see).
    const ZCREST = 72;            // where the middle slope's crest is, m: beyond it, the far hills
    const groundDz = (x, z, k) => (ground(x, z + 0.25, k) - ground(x, z - 0.25, k)) / 0.5;

    // Lay the camera out for a W×H screen with `bottom` px kept clear
    // (Android's gesture bar). The tree stands so its foot is at `foot` of
    // the usable height and its top `size` of it above; it is placed by
    // `u` across. Returns the projection and an equivalent focal length
    // (a full-frame diagonal mapped onto the screen's), for the lens.
    function camera(W, H, bottom = 0, o = {}) {
        const Hu = Math.max(1, H - bottom), portrait = W < H * 0.9;
        const tree = { x: 0, z: 38, h: 6.6, r: 2.1 };
        const camH = 3.4;
        const sizeShare = portrait ? 0.27 : 0.36, footShare = portrait ? 0.6 : 0.64;
        const fpx = sizeShare * Hu * tree.z / tree.h;
        const u = o.u ?? (portrait ? 0.5 : 0.57);
        const k = o.k || 0;
        const cx = W / 2;
        tree.x = (u * W - cx) * tree.z / fpx;
        const gy = ground(tree.x, tree.z, k);
        const yFoot = footShare * Hu;
        const hY = yFoot + fpx * (gy - camH) / tree.z;
        const focal = fpx * SENSOR_DIAG / Math.hypot(W, H);
        tree.y = gy;
        return { W, H, Hu, bottom, portrait, camH, fpx, cx, hY, focal, tree, k };
    }
    const sx = (cam, x, z) => cam.cx + cam.fpx * x / z;
    const sy = (cam, y, z) => cam.hY - cam.fpx * (y - cam.camH) / z;
    // A world point to the screen: [x, y].
    const project = (cam, x, y, z) => [sx(cam, x, z), sy(cam, y, z)];
    // The world x at screen x for depth z.
    const worldX = (cam, px, z) => (px - cam.cx) * z / cam.fpx;
    // The screen y of the ground at (x, z).
    const groundY = (cam, x, z) => sy(cam, ground(x, z, cam.k), z);
    // The depth of the ground seen at screen (px, py), by marching out:
    // null if it is beyond the slope's crest (sky or far hills).
    function groundDepthAt(cam, px, py, zMax = ZCREST) {
        for (let z = 2; z <= zMax; z *= 1.02) if (groundY(cam, worldX(cam, px, z), z) <= py) return z;
        return null;
    }

    // ---- Depth layers ----------------------------------------------------------------------------

    // Each layer is baked whole at one depth (the depth its blur is worked
    // out from): the sky and far hills, the middle slope with the tree, the
    // near hollow, the boughs in front of the lens.
    const LAYERS = ['far', 'mid', 'near', 'fore'];
    function layerDepths(cam) {
        return { far: 600, mid: cam.tree.z, near: 14, fore: 1.0 };
    }
    // How far each layer pans as Android's pages swipe, px at the screen's
    // width per unit of scroll: the nearer, the more.
    const PAN = { far: 0.004, mid: 0.012, near: 0.03, fore: 0.07 };

    // ---- The lens --------------------------------------------------------------------------------

    const FNUMBER = 1.0;          // the lens wide open at Aperture 1 (a fast normal lens)
    const NEAR_FOCUS = 1.0;       // focus on the foreground: the boughs in front
    // The lens for a focus distance and an aperture amount (0: all sharp).
    function lens(cam, focus, amount) {
        return { focus, focal: cam.focal, fnumber: amount > 0.001 ? FNUMBER / amount : 1e9 };
    }
    // The blur disc's radius (px on a W×H screen) of a point at depth d.
    function cocR(cam, d, L) {
        const f = L.focal, s = Math.max(L.focus, f * 1.001), dd = Math.max(d, 1e-3);
        const c = f * f / L.fnumber * Math.abs(dd - s) / (dd * (s - f));
        return c / SENSOR_DIAG * Math.hypot(cam.W, cam.H) / 2;
    }
    // The most blur a layer can need, over every focus from the boughs to
    // infinity, at this aperture: its blur levels are baked up to this.
    function layerMaxBlur(cam, depth, amount) {
        if (amount <= 0.001) return 0;
        return Math.max(cocR(cam, depth, lens(cam, NEAR_FOCUS, amount)), cocR(cam, depth, lens(cam, 1e5, amount)));
    }
    // The radii (px) a layer is baked at: sharp, then three steps.
    function blurSteps(rmax, n = 4) {
        if (rmax < 1.2) return [0];
        const k = n === 3 ? [0, 0.3, 1] : [0, 0.12, 0.38, 1];
        return k.map(v => v * rmax);
    }
    // Which two baked steps to cross-fade for radius r, and how far: [i, t].
    function stepMix(steps, r) {
        if (steps.length < 2 || r <= 0) return [0, 0];
        for (let i = 0; i < steps.length - 1; i++) if (r <= steps[i + 1]) return [i, (r - steps[i]) / (steps[i + 1] - steps[i])];
        return [steps.length - 2, 1];
    }

    // Log-distance interpolation (Bokeh Christmas's focusAt): a rack
    // from `a` to `b` metres, k of the way.
    const focusAt = (a, b, k) => a * Math.pow(b / a, clamp(k));
    // Ease a focus (metres) toward a target in log distance, with time
    // constant tau (s), exactly for any dt.
    function rackStep(focus, target, dt, tau = 0.35) {
        const k = 1 - Math.exp(-dt / tau);
        return Math.exp(mix(Math.log(focus), Math.log(target), k));
    }
    // Breathing: dwell on the tree, rack to the foreground, dwell, rack
    // back, over `period` seconds; returns 0 (the tree) to 1 (the boughs).
    function breath(t, period) {
        const u = ((t / period) % 1 + 1) % 1, rack = 0.12;   // each rack takes 12% of the cycle
        if (u < 0.5 - rack) return 0;
        if (u < 0.5) return smooth((u - (0.5 - rack)) / rack);
        if (u < 1 - rack) return 1;
        return 1 - smooth((u - (1 - rack)) / rack);
    }

    // ---- The forest ------------------------------------------------------------------------------

    // Everything placed for a seed on a camera: the tree and its bulbs, the
    // firs (each with its layer), the footprints, glints in the pool and the
    // far ridges. Deterministic.
    function layout(seed, cam, o = {}) {
        const R = rng(seed * 2654435761 + 1), T = cam.tree, k = cam.k;
        const W = cam.W, H = cam.H;
        const firs = [];
        const clearing = 10 + R() * 2;
        // Firs on the middle slope: woods thick toward the crest and out to
        // the sides, an open meadow in front of the tree and round it, none
        // in the clearing.
        const zCrest = ZCREST;
        for (let z = 24; z < zCrest; z += 1.2 + z * 0.025) {
            const halfW = z * W / cam.fpx * 0.62 + 6;
            const step = 2.2 + z * 0.045;
            for (let x = -halfW; x < halfW; x += step * (0.6 + R() * 0.8)) {
                const fx = x + (R() - 0.5) * step, fz = z + (R() - 0.5) * 1.2;
                const dx = Math.abs(fx - T.x), d = Math.hypot(fx - T.x, (fz - T.z) * 1.1);
                if (d < clearing + R() * 2.5) continue;
                const woods = Math.max(smooth((fz - 50) / 14), smooth((dx - 15 - (fz - 24) * 0.1) / 12));
                if (R() > 0.06 + 0.84 * woods) continue;
                const h = 4.5 + R() * 4.5 + (fz > 58 ? 1.5 : 0);
                firs.push({ x: fx, z: fz, h, w: h * (0.38 + R() * 0.1), seed: Math.floor(R() * 1e9), layer: 'mid' });
            }
        }
        // A few neighbours at the clearing's edge, beside and behind it, to catch the light.
        for (let i = 0; i < 4; i++) {
            const a = [0.15, 0.85, 0.35, 0.62][i] * Math.PI + (R() - 0.5) * 0.3, d = clearing + 0.5 + R() * 3;
            const fx = T.x + Math.cos(a) * d * 1.25, fz = T.z + Math.sin(a) * d * 0.7 + 2;
            const h = 4.8 + R() * 2.6;
            firs.push({ x: fx, z: fz, h, w: h * 0.42, seed: Math.floor(R() * 1e9), layer: 'mid', neighbour: true });
        }
        // Near the hollow, at the sides: big firs we half see.
        for (const side of [-1, 1]) {
            const n = 1;
            for (let i = 0; i < n; i++) {
                const z = 12 + R() * 5, edge = z * W / cam.fpx * 0.5, h = 9 + R() * 4, w = h * 0.42;
                const fx = side * (edge + w * (0.22 + R() * 0.14));
                firs.push({ x: fx, z, h, w, seed: Math.floor(R() * 1e9), layer: 'near' });
            }
        }
        firs.sort((a, b) => b.z - a.z);

        // The footprints: in from the left over the slope, winding up to the
        // tree, and stopping there. Someone decorated it; you never see who.
        const prints = [];
        const sz = 26.5 + R() * 1.5, sxw = T.x - (cam.portrait ? 7 : 16) - R() * 3;
        const ez = T.z - T.r * 0.8, ex = T.x - T.r * 0.4;
        const path = s => {
            const x = mix(sxw, ex, s) + Math.sin(s * Math.PI * 2.2 + R0) * 1.8 * (1 - s * 0.7);
            const z = mix(sz, ez, smooth(s)) - Math.sin(s * Math.PI) * 1.5;
            return [x, z];
        };
        const R0 = R() * TAU;
        // Walked at an even stride along the path (by its length, not its parameter).
        let len = 0, prev = path(0);
        const pts = [prev], cum = [0];
        for (let i = 1; i <= 400; i++) { const p = path(i / 400); len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); pts.push(p); cum.push(len); prev = p; }
        const stride = 0.74;
        for (let d = 0, n = 0, i = 0; d < len; d += stride, n++) {
            while (i < 399 && cum[i + 1] < d) i++;
            const u = (d - cum[i]) / Math.max(1e-9, cum[i + 1] - cum[i]), [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
            const ang = Math.atan2(z1 - z0, x1 - x0), side = n % 2 ? 1 : -1, x = mix(x0, x1, u), z = mix(z0, z1, u);
            prints.push({ x: x - Math.sin(ang) * 0.13 * side, z: z + Math.cos(ang) * 0.13 * side, ang, side });
        }
        // Trampled snow round the tree where they walked about it.
        const trample = [];
        for (let i = 0; i < 22; i++) {
            const a = R() * TAU, d = T.r + 0.3 + R() * 0.9;
            trample.push({ x: T.x + Math.cos(a) * d, z: T.z + Math.sin(a) * d * 0.8 - 0.2, ang: a + Math.PI / 2 + (R() - 0.5), side: R() < 0.5 ? 1 : -1 });
        }

        // The bulbs: two garlands wound up the cone and a scatter, the back
        // half dimmed (seen through the boughs), the star on top.
        const bulbs = [];
        const wantN = o.bulbs || 150;
        const turns = 5.5 + R() * 1.5;
        const per = Math.floor(wantN * 0.42);
        for (let g = 0; g < 2; g++) {
            const off = g * Math.PI + R();
            for (let i = 0; i < per; i++) {
                const s = (i + 0.5) / per, h = 0.35 + s * (T.h - 0.9);
                const r = T.r * (1 - h / T.h) * (0.95 + R() * 0.12) + 0.06;
                const a = off + s * turns * TAU + (R() - 0.5) * 0.25;
                bulbs.push({ a, h, r, along: (g + s) / 2, garland: g });
            }
        }
        for (let i = bulbs.length; i < wantN; i++) {
            const h = 0.4 + Math.pow(R(), 1.2) * (T.h - 1.0), a = R() * TAU;
            bulbs.push({ a, h, r: T.r * (1 - h / T.h) * (0.75 + R() * 0.3) + 0.05, along: R(), garland: 2 });
        }
        for (const [i, b] of bulbs.entries()) {
            b.x = T.x + Math.cos(b.a) * b.r;
            b.z = T.z - Math.sin(b.a) * b.r;      // sin > 0: toward us
            b.y = T.y + b.h;
            b.front = Math.sin(b.a);              // 1 facing us, −1 behind
            b.phase = R();
            b.colour = i % 5 === 4 ? Math.floor(R() * 5) : i % 5;
            b.size = 0.8 + R() * 0.4;
        }
        // The light-up order: from the foot of each garland to its top, and
        // the scatter between, then the star last.
        const order = bulbs.map((b, i) => [b.h / T.h + (b.garland === 2 ? 0.04 * R() : 0) + (R() - 0.5) * 0.06, i]).sort((a, b) => a[0] - b[0]);
        order.forEach(([, i], n) => { bulbs[i].order = n / bulbs.length * 0.94; });
        const star = { x: T.x, y: T.y + T.h + 0.12, z: T.z, star: true, order: 1, phase: R(), colour: -1, along: 1, size: 1.8, front: 1 };
        bulbs.push(star);

        // Glints: points on the snow in the pool that catch the light.
        const glints = [];
        for (let i = 0; i < 70; i++) {
            const a = R() * TAU, d = T.r + 0.5 + Math.pow(R(), 0.8) * 9;
            glints.push({ x: T.x + Math.cos(a) * d, z: T.z + Math.sin(a) * d * 0.9, phase: R(), rate: 0.4 + R() * 1.6 });
        }

        // The far hills: ridges at their depths, each rolling its own way,
        // the nearest just over the slope's crest.
        const ridges = [];
        const nR = 4;
        for (let i = 0; i < nR; i++) {
            const depth = [180, 420, 900, 2200][i];
            ridges.push({ depth, base: 0.0 - i * 0.012 + (R() - 0.5) * 0.01, amp: 0.035 - i * 0.004, f1: 1.5 + R() * 2, f2: 4 + R() * 5, p1: R() * TAU, p2: R() * TAU, trees: i < 3 });
        }
        // The moon: high, to one side of the tree.
        const moon = { u: T.x > 0 ? 0.62 + R() * 0.08 : 0.3 + R() * 0.08, v: 0.07 + R() * 0.05 };
        return { seed, firs, prints, trample, bulbs, star, glints, ridges, moon, clearing, zCrest };
    }

    // How much of the tree's light reaches a point d metres from its middle:
    // a soft inverse square, gone by about 20 m.
    const warmAt = d => clamp(1 / (1 + Math.pow(d / 5.5, 2)) - 0.03, 0, 1) / 0.97;

    // ---- The hours and the days ------------------------------------------------------------------

    // The look for an hour of the day (live): a grey snowy day, the blue
    // hour at either end of it, and night.
    function lookAt(date) {
        const h = date.getHours() + date.getMinutes() / 60;
        if (h >= 8.75 && h < 15.5) return 'day';
        if ((h >= 15.5 && h < 17.25) || (h >= 7 && h < 8.75)) return 'dusk';
        return 'night';
    }
    const LOOKS = ['day', 'dusk', 'night'];
    // Is this evening's dusk (the lights' timer), for the light-up.
    const isEveningDusk = date => lookAt(date) === 'dusk' && date.getHours() >= 12;
    // A day's key, local.
    const dayKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    // The moon's age as a share of its cycle (0 new, 0.5 full), from a known new moon.
    function moonPhase(date) {
        const NEW = Date.UTC(2000, 0, 6, 18, 14), SYNODIC = 29.530588853;
        const days = (date.getTime() - NEW) / 86400000;
        return ((days / SYNODIC) % 1 + 1) % 1;
    }

    // Christmas: Eve from five in the afternoon, and the Day.
    function festive(date) {
        const m = date.getMonth(), d = date.getDate(), h = date.getHours();
        if (m !== 11) return null;
        if (d === 24 && h >= 17) return 'eve';
        if (d === 25) return 'day';
        return null;
    }

    // The light-up: a bulb's share of its light `t` seconds into it (over
    // `dur`), by its place in the order: each warms over a moment, in turn.
    function lightUp(t, order, dur = 24) {
        const at = order * dur;
        return smooth((t - at) / 0.6);
    }

    // A brush stroke's run (as Christmas Village's): how far from (x, y) along
    // (dx, dy) before the colour under it changes by more than tol, in steps
    // of st, up to max. data: RGBA bytes, w×h.
    function run(data, w, h, x, y, dx, dy, max, st, tol = 60) {
        const i0 = ((y | 0) * w + (x | 0)) * 4, r0 = data[i0], g0 = data[i0 + 1], b0 = data[i0 + 2];
        let d = 0;
        while (d + st <= max) {
            const nx = x + dx * (d + st), ny = y + dy * (d + st);
            if (nx < 0 || ny < 0 || nx >= w - 1 || ny >= h - 1) break;
            const i = ((ny | 0) * w + (nx | 0)) * 4;
            if (data[i + 3] < 128) break;
            if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > tol) break;
            d += st;
        }
        return d;
    }

    return {
        TAU, clamp, mix, smooth, rng, SENSOR_DIAG,
        PALETTES, PALETTE_ORDER, hexRgb, POOL, poolTint, PATTERNS, PATTERN_ORDER, moving, level, filament,
        ground, groundDz, ZCREST, camera, sx, sy, project, worldX, groundY, groundDepthAt,
        LAYERS, layerDepths, PAN, FNUMBER, NEAR_FOCUS, lens, cocR, layerMaxBlur, blurSteps, stepMix, focusAt, rackStep, breath,
        layout, warmAt, lookAt, LOOKS, isEveningDusk, dayKey, moonPhase, festive, lightUp, run,
    };
})();
