// What Ice Patrol and Fresh Tracks both stand on (SPEC §10.34, §10.39):
//   noise   tileable fields, baked, packed as textures and read back as a GPU would
//   light   the sky, the sun and the fill over snow, by the sun's elevation
// Pure: no DOM, no clock; whatever is random comes in as a function.

const Snowfield = (() => {
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const mix = (a, b, t) => a + (b - a) * t;
    const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

    // ---- Noise ------------------------------------------------------------
    // Perlin noise on a lattice of `cells` × `cells` that wraps, so a field
    // built from it tiles.
    function lattice(cells, random) {
        const gx = new Float32Array(cells * cells), gy = new Float32Array(cells * cells);
        for (let i = 0; i < gx.length; i++) {
            const a = random() * Math.PI * 2;
            gx[i] = Math.cos(a);
            gy[i] = Math.sin(a);
        }
        return { cells, gx, gy };
    }

    // x and y in lattice cells.
    function perlin(l, x, y) {
        const n = l.cells, gx = l.gx, gy = l.gy;
        const fx = Math.floor(x), fy = Math.floor(y), tx = x - fx, ty = y - fy;
        let x0 = fx % n, y0 = fy % n;
        if (x0 < 0) x0 += n;
        if (y0 < 0) y0 += n;
        const x1 = x0 + 1 === n ? 0 : x0 + 1, r0 = y0 * n, r1 = (y0 + 1 === n ? 0 : y0 + 1) * n;
        const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10), sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
        const a = gx[r0 + x0] * tx + gy[r0 + x0] * ty, b = gx[r0 + x1] * (tx - 1) + gy[r0 + x1] * ty;
        const c = gx[r1 + x0] * tx + gy[r1 + x0] * (ty - 1), d = gx[r1 + x1] * (tx - 1) + gy[r1 + x1] * (ty - 1);
        const top = a + (b - a) * sx;
        return top + (c + (d - c) * sx - top) * sy;
    }

    // out += amp × the lattice's noise over an n × n tile, one tile wide.
    function addOctave(out, n, l, amp) {
        const k = l.cells / n;
        for (let y = 0; y < n; y++) {
            const row = y * n, ly = y * k;
            for (let x = 0; x < n; x++) out[row + x] += amp * perlin(l, x * k, ly);
        }
    }

    function normalise(field) {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < field.length; i++) {
            if (field[i] < lo) lo = field[i];
            if (field[i] > hi) hi = field[i];
        }
        const k = 1 / (hi - lo);
        for (let i = 0; i < field.length; i++) field[i] = (field[i] - lo) * k;
        return field;
    }

    // Slopes of a tile, per tile width (so a layer `size` metres wide
    // divides by its size), by central differences that wrap. n is a power of two.
    function slopes(field, n) {
        const gu = new Float32Array(n * n), gv = new Float32Array(n * n), mask = n - 1, half = n / 2;
        for (let y = 0; y < n; y++) {
            const row = y * n, up = ((y - 1) & mask) * n, down = ((y + 1) & mask) * n;
            for (let x = 0; x < n; x++) {
                gu[row + x] = (field[row + ((x + 1) & mask)] - field[row + ((x - 1) & mask)]) * half;
                gv[row + x] = (field[down + x] - field[up + x]) * half;
            }
        }
        return { gu, gv };
    }

    // A field as texture mips, each RGBA bytes: the height in 16 bits (R high,
    // G low), its slopes in B and A (±gmax). Linear filtering of the bytes
    // filters the decoded values, and every mip is averaged from the floats.
    // `fine` adds a second set with the slopes alone, 16 bits each: eight
    // are too few for a mountainside the sun only grazes (it shades in steps).
    function pack(field, n, fine = false) {
        const mips = [], slopeMips = [];
        let gmax = 0, level = field, size = n;
        for (;;) {
            const { gu, gv } = slopes(level, size);
            if (!mips.length) {
                for (let i = 0; i < gu.length; i++) {
                    const m = Math.max(Math.abs(gu[i]), Math.abs(gv[i]));
                    if (m > gmax) gmax = m;
                }
            }
            // A clamped array rounds and clamps as it stores.
            const bytes = new Uint8ClampedArray(size * size * 4), k = 127.5 / gmax;
            for (let i = 0, o = 0; i < level.length; i++, o += 4) {
                const h = Math.round(level[i] * 65535);
                bytes[o] = h >> 8;
                bytes[o + 1] = h & 255;
                bytes[o + 2] = gu[i] * k + 127.5;
                bytes[o + 3] = gv[i] * k + 127.5;
            }
            mips.push(new Uint8Array(bytes.buffer));
            if (fine) {
                const wide = new Uint8Array(size * size * 4), k16 = 32767.5 / gmax;
                for (let i = 0, o = 0; i < level.length; i++, o += 4) {
                    const u = Math.round(clamp(gu[i] * k16 + 32767.5, 0, 65535)), v = Math.round(clamp(gv[i] * k16 + 32767.5, 0, 65535));
                    wide[o] = u >> 8;
                    wide[o + 1] = u & 255;
                    wide[o + 2] = v >> 8;
                    wide[o + 3] = v & 255;
                }
                slopeMips.push(wide);
            }
            if (size === 1) break;
            const half = size / 2, next = new Float32Array(half * half);
            for (let y = 0; y < half; y++) {
                for (let x = 0; x < half; x++) {
                    const i = y * 2 * size + x * 2;
                    next[y * half + x] = (level[i] + level[i + 1] + level[i + size] + level[i + size + 1]) / 4;
                }
            }
            level = next;
            size = half;
        }
        return { mips, gmax, slopeMips };
    }

    // Bilinear, wrapping, with texel centres where a GPU puts them.
    function sample(field, n, u, v) {
        const fx = (u - Math.floor(u)) * n - 0.5, fy = (v - Math.floor(v)) * n - 0.5;
        const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const x0 = (ix + n) & (n - 1), x1 = (ix + 1 + n) & (n - 1), y0 = ((iy + n) & (n - 1)) * n, y1 = ((iy + 1 + n) & (n - 1)) * n;
        return (field[y0 + x0] * (1 - tx) + field[y0 + x1] * tx) * (1 - ty) + (field[y1 + x0] * (1 - tx) + field[y1 + x1] * tx) * ty;
    }

    // ---- Light --------------------------------------------------------------
    // Keyframes by the sun's elevation in degrees: zenith, horizon, the band
    // of colour under the sun, the sunlight itself and the sky's fill light.
    // Scene-referred: the shader tone-maps with 1 - exp(-c).
    const LIGHT = [
        { el: -18, zenith: [0.006, 0.010, 0.026], horizon: [0.016, 0.026, 0.052], glow: [0.00, 0.00, 0.00], sun: [0, 0, 0], fill: [0.020, 0.030, 0.058] },
        { el: -7, zenith: [0.020, 0.040, 0.110], horizon: [0.110, 0.110, 0.200], glow: [0.55, 0.20, 0.16], sun: [0, 0, 0], fill: [0.055, 0.075, 0.140] },
        { el: -1.5, zenith: [0.070, 0.140, 0.340], horizon: [0.420, 0.330, 0.380], glow: [1.50, 0.62, 0.22], sun: [0.25, 0.08, 0.03], fill: [0.130, 0.160, 0.270] },
        { el: 3, zenith: [0.110, 0.230, 0.520], horizon: [0.700, 0.560, 0.480], glow: [1.60, 0.85, 0.35], sun: [1.9, 0.95, 0.42], fill: [0.190, 0.240, 0.380] },
        { el: 10, zenith: [0.120, 0.290, 0.660], horizon: [0.720, 0.740, 0.780], glow: [0.90, 0.70, 0.45], sun: [2.5, 1.95, 1.35], fill: [0.240, 0.310, 0.470] },
        { el: 24, zenith: [0.105, 0.285, 0.740], horizon: [0.620, 0.770, 0.950], glow: [0.50, 0.50, 0.45], sun: [2.75, 2.55, 2.25], fill: [0.270, 0.350, 0.520] },
    ];
    const LIGHT_KEYS = ['zenith', 'horizon', 'glow', 'sun', 'fill'];

    // The light at a sun elevation, under `overcast` (0 clear to 1 snowing hard).
    function light(sunEl, overcast = 0) {
        let lo = LIGHT[0], hi = LIGHT[LIGHT.length - 1], t = 0;
        if (sunEl <= lo.el) hi = lo;
        else if (sunEl >= hi.el) lo = hi;
        else {
            for (let i = 1; i < LIGHT.length; i++) {
                if (sunEl <= LIGHT[i].el) { lo = LIGHT[i - 1]; hi = LIGHT[i]; t = (sunEl - lo.el) / (hi.el - lo.el); break; }
            }
        }
        const out = {};
        for (const key of LIGHT_KEYS) out[key] = mix3(lo[key], hi[key], t);
        // Cloud: the sky goes to its own grey, the sun mostly goes, the fill evens out.
        const o = clamp(overcast, 0, 1);
        const luma = c => 0.25 * c[0] + 0.55 * c[1] + 0.2 * c[2];
        const grey = 0.55 * luma(out.horizon) + 0.45 * luma(out.zenith) + 0.35 * luma(out.sun);
        const cloud = [grey * 0.94, grey * 0.98, grey * 1.06];
        out.zenith = mix3(out.zenith, cloud.map(c => c * 0.82), o * 0.94);
        out.horizon = mix3(out.horizon, cloud, o * 0.94);
        out.glow = out.glow.map(c => c * (1 - 0.9 * o));
        out.fill = mix3(out.fill, cloud.map(c => c * 0.62), o * 0.85);
        out.sun = out.sun.map(c => c * (1 - 0.93 * o));
        out.day = smooth(-7, 3, sunEl);                    // 0 night, 1 day: lamps, headlights, windows, cockpit shade
        out.stars = (1 - smooth(-14, -3, sunEl)) * (1 - o);
        return out;
    }

    return { clamp, smooth, mix, mix3, lattice, perlin, addOctave, normalise, slopes, pack, sample, LIGHT, light };
})();
