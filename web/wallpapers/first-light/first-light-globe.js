// First Light's globe (SPEC §10.51): an orthographic Earth, painted once into
// textures and lit pixel by pixel into a picture of the disc, a "bake".
//
// The textures, built once (build()), are equirectangular maps from 180°W
// and 90°N:
//   - the land and its colour by day (from World Clock's Natural Earth land,
//     coloured by latitude, deserts and ice, and brushed with noise), 1024 ×
//     512;
//   - the city lights, 2048 × 1024: every populated place in
//     first-light-data.js as a cluster of specks sized by its population,
//     the roads between near neighbours as faint chains of specks, kept to
//     the land; and a blurred copy at 512 × 256 for their glow;
//   - the time zones, 1440 × 720: each cell's offset (in quarter hours), and
//     the least and greatest offset among its neighbours, so a
//     bake can tell where the midnight line runs without looking about.
//
// The screen tables (layout()) hold, for every pixel of the disc, the point
// of the Earth under it, as a unit vector in a frame turned to the camera's
// longitude, and its row in each texture. Turning the globe is then only a
// shift in longitude, and the light of the sun and the moon a dot product.
//
// A bake (bake()) fills three pictures of the disc: the globe; the midnight
// line (to draw over it, pulsing); and the zone that has just struck (to
// flash). It runs in slices of a few milliseconds, so a frame never waits
// for a whole one; the manager shows the last finished bake meanwhile.
//
// The close view lays out a window onto a globe far bigger than the screen
// rather than the whole disc, and bakes it in detail: the land smooth from
// the fine mask, each city speck splatted where it falls (splat()), and the
// midnight line crisp along the zone cells' edges.

const FIRST_LIGHT_TEX = { AW: 1024, AH: 512, LW: 2048, LH: 1024, GW: 512, GH: 256 };
const FIRST_LIGHT_Q0 = 48;          // quarter hours: offset index q = minutes / 15 + 48, so −12 h is 0 and +14 h is 104
const FIRST_LIGHT_QN = 105;
const FIRST_LIGHT_SPECK = 1.6;
const FIRST_LIGHT_HALO = 0.12;      // the close view's glow round the specks
const FIRST_LIGHT_SPECK_PX = 0.00075;   // the close view's pixel (radians) those two are set for      // a speck's brightness close up, against its share of a texel on the globe

class FirstLightGlobe {
    constructor() {
        this.tex = null;
        this.table = null;
        this.offsets = null;
        this.job = null;
    }

    // ---- Textures -----------------------------------------------------------------

    build() {
        if (this.tex) return this.tex;
        const { AW, AH, LW, LH, GW, GH } = FIRST_LIGHT_TEX;
        const rng = FirstLightGlobe.rng(20270101);
        // The land, rasterised once at the lights' size.
        const mask = FirstLightGlobe.landMask(LW, LH);
        // The day colours, a texel per 2 × 2 of the mask.
        const alR = new Uint8ClampedArray(AW * AH), alG = new Uint8ClampedArray(AW * AH), alB = new Uint8ClampedArray(AW * AH), alL = new Uint8ClampedArray(AW * AH), alN = new Uint8ClampedArray(AW * AH);
        const noise = FirstLightGlobe.noise(rng);
        for (let y = 0; y < AH; y++) {
            const lat = 90 - (y + 0.5) * 180 / AH;
            for (let x = 0; x < AW; x++) {
                const lon = (x + 0.5) * 360 / AW - 180, m = (y * 2 * LW + x * 2);
                const land = (mask[m] + mask[m + 1] + mask[m + LW] + mask[m + LW + 1]) / 1020;
                const u = x / AW, v = y / AH;
                // Two octaves, and a third stretched east–west like brushwork.
                const n = noise(u * 11, v * 6) * 0.55 + noise(u * 37, v * 21) * 0.3 + noise(u * 23 + 7, v * 70) * 0.15;
                const [lr, lg, lb] = FirstLightGlobe.biome(lat, lon, n);
                const shade = lr > 200 ? 0.97 + 0.06 * n : 0.82 + 0.36 * n;
                // The sea: deep, a touch lighter and greener toward the tropics, brushed.
                const s = 0.85 + 0.3 * noise(u * 14 + 3, v * 40);
                const tropic = Math.max(0, 1 - Math.abs(lat) / 40);
                const sr = (10 + 6 * tropic) * s, sg = (30 + 18 * tropic) * s, sb = (62 + 16 * tropic) * s;
                const i = y * AW + x;
                alR[i] = sr + (lr * shade - sr) * land;
                alG[i] = sg + (lg * shade - sg) * land;
                alB[i] = sb + (lb * shade - sb) * land;
                alL[i] = land * 255;
                alN[i] = FirstLightLogic.clamp(n, 0, 1) * 255;
            }
        }
        // The coast, for the enamel look's gold line.
        const coast = new Uint8Array(AW * AH);
        for (let y = 1; y < AH - 1; y++) for (let x = 0; x < AW; x++) {
            const i = y * AW + x, l = alL[i] > 127;
            const e = alL[y * AW + (x + 1) % AW] > 127, w = alL[y * AW + (x + AW - 1) % AW] > 127, n = alL[i - AW] > 127, s = alL[i + AW] > 127;
            coast[i] = l && (!e || !w || !n || !s) ? 255 : 0;
        }
        const specks = [];
        const lights = FirstLightGlobe.lights(mask, rng, specks);
        const glow = FirstLightGlobe.blurDown(lights, LW, LH, GW, GH);
        const z = FirstLightLogic.zoneGrid();
        // The mask and the specks stay for the close view, which samples the
        // land smoothly and draws each speck where it falls on the screen.
        this.tex = { alR, alG, alB, alL, alN, coast, lights, glow, mask, specks: FirstLightGlobe.speckVectors(specks), ZW: z.width, ZH: z.height, names: z.grid,
            q: new Uint8Array(z.width * z.height), mn1: new Uint8Array(z.width * z.height), mx1: new Uint8Array(z.width * z.height) };
        return this.tex;
    }

    // Each zone's offset in minutes, by name index: the quarter-hour grids
    // and their neighbourhoods, again only when an offset has changed.
    setOffsets(offsets) {
        const key = offsets.join();
        if (this.offsets === key) return false;
        this.offsets = key;
        const t = this.build(), { ZW, ZH } = t;
        const qOf = offsets.map(o => FirstLightLogic.clamp(Math.round(o / 15) + FIRST_LIGHT_Q0, 0, FIRST_LIGHT_QN - 1));
        for (let i = 0; i < t.q.length; i++) t.q[i] = qOf[t.names[i]];
        FirstLightGlobe.extremes(t.q, ZW, ZH, 1, t.mn1, t.mx1);
        return true;
    }

    // ---- The disc's tables ----------------------------------------------------------

    // A view of the globe, the camera at latitude `tilt` (degrees). `view` is
    // a disc D pixels across (a number), or a window onto a bigger globe:
    // { W, H, x0, y0, s, detail }, its top left corner at (x0, y0) in units
    // of the globe's radius (y up) and `s` of them to a pixel; `detail` asks
    // for the close view's smooth land, crisp specks and lines. The view's
    // pixels on the globe are found at once; the points of the Earth under
    // them are worked out by step(), a slice at a time, before the next bake.
    layout(view, tilt) {
        this.build();
        if (typeof view === 'number') view = { W: view, H: view, x0: -1, y0: 1, s: 2 / view, detail: false };
        const key = `${view.W},${view.H},${view.x0},${view.y0},${view.s},${!!view.detail}`;
        if (!this.table || this.table.key !== key) {
            const { W, H, x0, y0 } = view, step = view.s, r = 1 / step;
            const max = Math.min(W * H, Math.ceil(Math.PI * (r + 1) * (r + 1)) + 4 * Math.max(W, H));
            const at = new Uint32Array(max), px = new Float32Array(max), py = new Float32Array(max), cover = new Uint8Array(max);
            let n = 0;
            for (let j = 0; j < H; j++) {
                const y = y0 - (j + 0.5) * step;
                if (Math.abs(y) > 1 + step) continue;
                for (let i = 0; i < W; i++) {
                    const x = x0 + (i + 0.5) * step, d = Math.sqrt(x * x + y * y);
                    // Coverage of the rim, for a smooth edge.
                    const c = FirstLightLogic.clamp((1 - d) * r + 0.5, 0, 1);
                    if (c <= 0) continue;
                    at[n] = j * W + i;
                    px[n] = d > 1 ? x / d : x;
                    py[n] = d > 1 ? y / d : y;
                    cover[n] = Math.round(c * 255);
                    n++;
                }
            }
            this.table = { key, D: W, W, H, x0, y0, s: step, r, detail: !!view.detail, n, at, px, py, cover, tilt: null, ready: 0,
                ex: new Float32Array(n), ey: new Float32Array(n), ez: new Float32Array(n), lon: new Float32Array(n),
                rowA: new Uint32Array(n), rowL: new Uint32Array(n), rowZ: new Uint32Array(n), gv: new Float32Array(n),
                vv: view.detail ? new Float32Array(n) : null };
        }
        const T = this.table;
        if (T.tilt !== tilt) {
            T.tilt = tilt;
            T.sp = Math.sin(tilt * Math.PI / 180);
            T.cp = Math.cos(tilt * Math.PI / 180);
            T.ready = 0;
        }
        return T;
    }

    // Is the table worked out for this tilt?
    get laidOut() { return !!this.table && this.table.ready >= this.table.n; }

    tableSlice(end) {
        const { AW, AH, LW, LH, GH } = FIRST_LIGHT_TEX, t = this.tex, T = this.table;
        const { px, py, ex, ey, ez, lon, rowA, rowL, rowZ, gv, vv, sp, cp } = T, ZW = t.ZW, ZH = t.ZH, DEG = 180 / Math.PI;
        for (let n = T.ready; n < end; n++) {
            const x = px[n], y = py[n], zc = Math.sqrt(Math.max(0, 1 - x * x - y * y));
            const X = -y * sp + zc * cp, Y = x, Z = y * cp + zc * sp;
            const v = (90 - Math.asin(Z > 1 ? 1 : Z < -1 ? -1 : Z) * DEG) / 180;
            ex[n] = X; ey[n] = Y; ez[n] = Z;
            lon[n] = Math.atan2(Y, X) / (2 * Math.PI);
            rowA[n] = Math.min(AH - 1, Math.floor(v * AH)) * AW;
            rowL[n] = Math.min(LH - 1, Math.floor(v * LH)) * LW;
            rowZ[n] = Math.min(ZH - 1, Math.floor(v * ZH)) * ZW;
            gv[n] = FirstLightLogic.clamp(v * GH - 0.5, 0, GH - 1.001);
            if (vv) vv[n] = v;
        }
        T.ready = end;
    }

    // ---- Baking ---------------------------------------------------------------------

    // Start a bake of `s`: { lon (the camera's), sun and moon ({lat, lon},
    // moon with illum), look, warm, cool, lit, tau (Float32Arrays by q),
    // flashQ (or −1), quiet (the year-round colours) }. Pictures are
    // ImageData of D × D.
    begin(s) {
        const T = this.table, { W, H } = T;
        if (!this.pics || this.pics.W !== W || this.pics.H !== H) {
            const hw = (W >> 2) + 2, hh = (H >> 2) + 2;
            this.pics = { W, H, globe: new ImageData(W, H), line: new ImageData(W, H), flash: new ImageData(W, H),
                specks: T.detail ? new Float32Array(W * H) : null, halo: T.detail ? new Float32Array(hw * hh) : null, hw, hh };
        }
        const P = this.pics;
        if (T.detail) this.splat(s.lon);
        new Uint32Array(P.line.data.buffer).fill(0);
        new Uint32Array(P.flash.data.buffer).fill(0);
        // Vectors in the camera-turned frame.
        const R = Math.PI / 180;
        const vec = p => {
            const c = Math.cos(p.lat * R), d = (p.lon - s.lon) * R;
            return [c * Math.cos(d), c * Math.sin(d), Math.sin(p.lat * R)];
        };
        const sun = vec(s.sun), moon = vec(s.moon);
        // The half-way vector between the moon and the eye, for its glint on the sea.
        const eye = [T.cp, 0, T.sp], h = [moon[0] + eye[0], moon[1] + eye[1], moon[2] + eye[2]], hl = Math.hypot(...h) || 1;
        this.job = { s, i: 0, base: (s.lon + 180) / 360, sun, moon, half: h.map(v => v / hl) };
        return this.job;
    }

    // Bake for up to `ms` milliseconds; true when the bake is done.
    step(ms) {
        const job = this.job;
        if (!job) return true;
        const until = performance.now() + ms, T = this.table;
        while (T.ready < T.n) {
            this.tableSlice(Math.min(T.n, T.ready + 8000));
            if (performance.now() > until) return false;
        }
        while (job.i < this.table.n) {
            this.slice(job, Math.min(this.table.n, job.i + 6000));
            if (performance.now() > until) break;
        }
        if (job.i < this.table.n) return false;
        this.job = null;
        return true;
    }

    // The close view's city lights: every speck facing the camera, splatted
    // where it falls in the window (bilinear, so it sits between pixels),
    // into a brightness per pixel that the bake tone-maps like the texture;
    // and their glow, summed a cell of 4 × 4 pixels at a time and blurred.
    splat(camLon) {
        const T = this.table, P = this.pics, { W, H, x0, y0, sp, cp } = T, inv = T.r, out = P.specks, halo = P.halo, hw = P.hw, hh = P.hh;
        out.fill(0);
        halo.fill(0);
        const R = Math.PI / 180, c = Math.cos(camLon * R), sn = Math.sin(camLon * R);
        const { x: SX, y: SY, z: SZ, w: SW, n } = this.tex.specks;
        // Bigger pixels gather more specks: dim them (a speck less than its
        // glow, which sums whole cells) to look the same at any resolution.
        const big = FirstLightLogic.clamp(T.s / FIRST_LIGHT_SPECK_PX, 0.5, 4), gain = 1 / big, haloGain = 1 / (big * big);
        for (let k = 0; k < n; k++) {
            const x = SX[k], y = SY[k], Z = SZ[k];
            const X = x * c + y * sn, Y = y * c - x * sn;
            if (X * cp + Z * sp <= 0) continue;
            const fi = (Y - x0) * inv - 0.5, fj = (y0 - (Z * cp - X * sp)) * inv - 0.5;
            if (fi < 0 || fj < 0 || fi >= W - 1 || fj >= H - 1) continue;
            const i = fi | 0, j = fj | 0, fx = fi - i, fy = fj - j, o = j * W + i, w = SW[k] * gain;
            out[o] += w * (1 - fx) * (1 - fy); out[o + 1] += w * fx * (1 - fy);
            out[o + W] += w * (1 - fx) * fy; out[o + W + 1] += w * fx * fy;
            halo[((j >> 2) + 1) * hw + (i >> 2) + 1] += SW[k] * haloGain;
        }
        FirstLightGlobe.boxBlur(halo, hw, hh, 2);
        FirstLightGlobe.boxBlur(halo, hw, hh, 2);
    }

    // A box blur of radius r across a grid and down it, in place.
    static boxBlur(a, w, h, r) {
        const tmp = this.blurTmp && this.blurTmp.length >= Math.max(w, h) ? this.blurTmp : (this.blurTmp = new Float32Array(Math.max(w, h) * 2));
        const k = 1 / (2 * r + 1);
        for (let y = 0; y < h; y++) {
            const row = y * w;
            for (let x = 0; x < w; x++) tmp[x] = a[row + x];
            let sum = 0;
            for (let x = -r; x <= r; x++) sum += x >= 0 && x < w ? tmp[x] : 0;
            for (let x = 0; x < w; x++) {
                a[row + x] = sum * k;
                const add = x + r + 1, drop = x - r;
                if (add < w) sum += tmp[add];
                if (drop >= 0) sum -= tmp[drop];
            }
        }
        for (let x = 0; x < w; x++) {
            for (let y = 0; y < h; y++) tmp[y] = a[y * w + x];
            let sum = 0;
            for (let y = -r; y <= r; y++) sum += y >= 0 && y < h ? tmp[y] : 0;
            for (let y = 0; y < h; y++) {
                a[y * w + x] = sum * k;
                const add = y + r + 1, drop = y - r;
                if (add < h) sum += tmp[add];
                if (drop >= 0) sum -= tmp[drop];
            }
        }
    }

    slice(job, end) {
        const T = this.table, t = this.tex, P = this.pics, s = job.s;
        const { AW, AH, LW, LH, GW } = FIRST_LIGHT_TEX;
        const G = P.globe.data, L = P.line.data, F = P.flash.data;
        const { at, ex, ey, ez, lon, rowA, rowL, rowZ, gv, vv, cover } = T;
        const { alR, alG, alB, alL, alN, coast, lights, glow, mask, q: Q, mn1, mx1, ZW, ZH } = t;
        // The close view: the land's edge sharpened to about a pixel, the
        // specks' brightness by pixel, the zone cells' size in pixels.
        const detail = T.detail, SPK = P.specks, HALO = P.halo, HWD = P.hw, HHT = P.hh, BW = T.W, bil = FirstLightGlobe.bilinear;
        const sharp = FirstLightLogic.clamp(0.6 * T.s * LW / (2 * Math.PI), 0.04, 0.5), cellPx = 2 * Math.PI / ZW / T.s, HW = 0.8;
        const crosses = (a, b) => a !== b && (LIT[a] ? !LIT[b] && TAU[a] - TAU[b] < SIX : LIT[b] && TAU[b] - TAU[a] < SIX);
        const [SA, SB, SC] = job.sun, [MA, MB, MC] = job.moon, [HA, HB, HC] = job.half;
        const moonLight = 0.10 * (s.moon.illum ?? 0.5), base = job.base, cp = T.cp, sp = T.sp;
        const { warm: WARM, cool: COOL, lit: LIT, tau: TAU, flashQ } = s;
        const enamel = s.look === 'enamel', quiet = !!s.quiet;
        const SIX = 6 * 3600;
        // The lights' colours: cool for waiting, gold for rung in.
        const cr = quiet ? 205 : 182, cg = quiet ? 212 : 204, cb = quiet ? 228 : 246;
        const gr = 255, gg = quiet ? 210 : 190, gb = quiet ? 150 : 96;
        // The enamel look's graticule: lines every 15°, about a pixel wide.
        const lineDeg = 0.6 * 180 / (Math.PI * T.r), GH = FIRST_LIGHT_TEX.GH;
        for (let i = job.i; i < end; i++) {
            let u = lon[i] + base;
            u -= Math.floor(u);
            const ia = rowA[i] + ((u * AW) | 0), iz = rowZ[i] + ((u * ZW) | 0), q = Q[iz];
            let land, grain, edge = 9;
            if (detail) {
                // The land from the fine mask, its edge a smooth curve a pixel wide.
                const e = (bil(mask, LW, LH, u * LW - 0.5, vv[i] * LH - 0.5) * (1 / 255) - 0.5) / sharp;
                land = e <= -1 ? 0 : e >= 1 ? 1 : 0.5 + e * (0.75 - 0.25 * e * e);
                edge = e < 0 ? -e : e;
                grain = bil(alN, AW, AH, u * AW - 0.5, vv[i] * AH - 0.5);
            } else {
                land = alL[ia] * (1 / 255);
                grain = alN[ia];
            }
            const X = ex[i], Y = ey[i], Z = ez[i];
            const sun = X * SA + Y * SB + Z * SC, moon = X * MA + Y * MB + Z * MC;
            const view = X * cp + Z * sp;                    // toward the eye: 1 at the centre, 0 at the rim
            // Day, twilight and night from the sun's height (its sine).
            const day = sun <= -0.07 ? 0 : sun >= 0.07 ? 1 : (sun + 0.07) / 0.14;
            const dusk = sun <= -0.3 || sun >= 0.06 ? 0 : sun < -0.04 ? (sun + 0.3) / 0.26 : (0.06 - sun) / 0.1;
            const night = 1 - day;
            const warm = WARM[q], cool = COOL[q];
            // City lights, crisp and their glow (bilinear), only at night.
            const gx = u * GW - 0.5, gy = gv[i];
            let x0 = Math.floor(gx), fx = gx - x0;
            if (x0 < 0) x0 += GW;
            const x1 = x0 + 1 >= GW ? 0 : x0 + 1, y0 = gy | 0, fy = gy - y0, r0 = y0 * GW, r1 = r0 + GW;
            let gl = (glow[r0 + x0] * (1 - fx) + glow[r0 + x1] * fx) * (1 - fy) + (glow[r1 + x0] * (1 - fx) + glow[r1 + x1] * fx) * fy;
            let crisp = 0;
            if (!detail) crisp = lights[rowL[i] + ((u * LW) | 0)];
            else {
                // Close up: the specks, and a glow of their own, finer than the texture's.
                const a = at[i], pj = (a / BW) | 0, pi = a - pj * BW;
                if (SPK[a] > 0) crisp = 255 * (1 - Math.exp(-SPK[a] * 1.3));
                const h = bil(HALO, HWD, HHT, pi * 0.25 + 0.625, pj * 0.25 + 0.625);
                gl = gl * 0.35 + 255 * (1 - Math.exp(-h * FIRST_LIGHT_HALO));
            }
            const lt = (crisp * 0.9 + gl * 1.3) * (1 / 255) * night;
            let r, g, b;
            if (enamel) {
                // An heirloom globe: lapis seas and dark enamel land, gold
                // coasts and lines of latitude and longitude, lit by a lamp
                // from the upper left rather than the sun; the zones rung in
                // gilded, the lights pinpricks of gold or of pale silver.
                const lamp = 0.5 + 0.62 * Math.max(0, view * 0.75 + (Z * cp - X * sp) * 0.4 - Y * 0.3);
                const sh = 0.86 + grain * (0.28 / 255);
                r = (10 + 16 * land) * lamp * sh; g = (24 + 14 * land) * lamp * sh; b = (66 - 18 * land) * lamp * sh;
                const gold = land * warm * 0.42;
                r += 176 * gold * lamp; g += 120 * gold * lamp; b += 40 * gold * lamp;
                const c = (detail ? (edge < 1.3 ? 1.3 - (edge > 0.3 ? edge : 0.3) : 0) : coast[ia] * (1 / 255)) * (0.55 + 0.45 * lamp);
                r += c * 168; g += c * 124; b += c * 52;
                const lonDeg = u * 360, latDeg = 90 - (gv[i] + 0.5) / GH * 180, w = lineDeg / Math.max(0.25, view);
                const dl = Math.abs(((lonDeg + 7.5) % 15) - 7.5), dt = Math.abs(((latDeg + 97.5) % 15) - 7.5);
                const grat = Math.max(dl < w ? 1 - dl / w : 0, dt < w ? 1 - dt / w : 0) * 0.32 * lamp;
                r += grat * 190; g += grat * 150; b += grat * 80;
                const lr = 200 + 55 * warm, lg = 210 - 16 * warm, lb = 236 - 150 * warm, lk = lt * (0.55 + 0.6 * warm);
                r += lr * lk; g += lg * lk; b += lb * lk;
            } else {
                // By night a painted palette of its own, slate land on an
                // ink-blue sea, brushed, and brighter where the moon is up;
                // by day the day's colours, sunlit.
                let ar = alR[ia], ag = alG[ia], ab = alB[ia];
                if (detail && day > 0) {
                    const ax = u * AW - 0.5, ay = vv[i] * AH - 0.5;
                    ar = bil(alR, AW, AH, ax, ay); ag = bil(alG, AW, AH, ax, ay); ab = bil(alB, AW, AH, ax, ay);
                }
                const sh = 0.72 + grain * (0.56 / 255);
                const ml = (1 + moonLight * 9 * (moon > 0 ? moon : 0)) * sh * night;
                const sl = (0.3 + 0.9 * (sun > 0 ? Math.sqrt(sun) : 0)) * day;
                r = (5 + 13 * land) * ml + ar * sl;
                g = (12 + 11 * land) * ml + ag * sl;
                b = (29 + 2 * land) * ml + ab * sl;
                // Twilight: a thin band of dusk, gold nearest the day, blue beyond.
                if (dusk > 0) {
                    const amber = sun > -0.08 ? 1 : (sun + 0.3) / 0.22;
                    const d2 = dusk * dusk;
                    r += d2 * (8 + 62 * amber * amber); g += d2 * (16 + 34 * amber * amber); b += d2 * (40 - 18 * amber);
                }
                // The lights: cool silver waiting, gold rung in.
                const lr = cr + (gr - cr) * warm, lg = cg + (gg - cg) * warm, lb = cb + (gb - cb) * warm;
                const lk = lt * (0.75 + 0.55 * warm);
                r += lr * lk; g += lg * lk; b += lb * lk;
                // The land of a zone rung in keeps a warm wash; a waiting one a cool one.
                const wash = land * night;
                r += wash * (warm * 24 + cool * 2); g += wash * (warm * 14 + cool * 6); b += wash * (warm * 3 + cool * 14);
                // The moon's glint on the sea: small and bright.
                if (land < 0.5 && moon > 0) {
                    let hh = X * HA + Y * HB + Z * HC;
                    if (hh > 0.985) {
                        hh *= hh; hh *= hh; hh *= hh; hh *= hh; hh *= hh; hh *= hh; hh *= hh; hh *= hh;     // ^256
                        const gs = hh * 70 * moonLight * 10 * night * (1 - land * 2);
                        r += gs * 0.8; g += gs * 0.88; b += gs;
                    }
                }
            }
            // Limb darkening: the rim falls off a little, then the atmosphere lifts it.
            const limb = 0.5 + 0.5 * Math.sqrt(view > 0 ? view : 0);
            const rim = view < 0.35 ? (0.35 - view) / 0.35 : 0;
            r = r * limb + rim * rim * (14 + 40 * day + 30 * dusk);
            g = g * limb + rim * rim * (34 + 70 * day + 18 * dusk);
            b = b * limb + rim * rim * (70 + 90 * day);
            const o = at[i] * 4;
            G[o] = r > 255 ? 255 : r; G[o + 1] = g > 255 ? 255 : g; G[o + 2] = b > 255 ? 255 : b; G[o + 3] = cover[i];
            // The midnight line: where a zone that has struck meets one that
            // hasn't, within six hours of each other (not the date line).
            const a1 = mn1[iz], b1 = mx1[iz];
            let line = 0;
            if (detail) {
                // Close up, a crisp line along the cells' own edges: how far
                // this pixel is from each edge it shares with a zone across
                // the midnight, in pixels.
                if (a1 !== b1) {
                    const zu = u * ZW, fx = zu - Math.floor(zu), zv = vv[i] * ZH, fy = zv - Math.floor(zv);
                    const row = rowZ[i], col = iz - row, hx = cellPx * Math.sqrt(1 - Z * Z), hy = cellPx * (view > 0.1 ? view : 0.1);
                    let k = 0;
                    const edgeAt = (b, d) => { if (crosses(q, b)) { const c = HW + 0.5 - d; if (c > k) k = c > 1 ? 1 : c; } };
                    edgeAt(Q[row + (col + 1) % ZW], (1 - fx) * hx);
                    edgeAt(Q[row + (col + ZW - 1) % ZW], fx * hx);
                    if (row > 0) edgeAt(Q[iz - ZW], fy * hy);
                    if (row < (ZH - 1) * ZW) edgeAt(Q[iz + ZW], (1 - fy) * hy);
                    if (k > 0) line = k * (LIT[q] ? 255 : 150);
                }
            } else if (a1 !== b1 && (LIT[q] ? !LIT[a1] && TAU[q] - TAU[a1] < SIX : LIT[b1] && TAU[b1] - TAU[q] < SIX)) line = LIT[q] ? 255 : 150;
            if (line) {
                // Full on land and along the coast; faint over the open sea,
                // where the zones are only bands and boxes.
                const k = line * (cover[i] / 255) * (0.35 + 0.65 * view) * (0.28 + 0.72 * (land * 3 > 1 ? 1 : land * 3)) * (quiet ? 0.6 : 1);
                L[o] = 255; L[o + 1] = quiet ? 236 : 222; L[o + 2] = quiet ? 205 : 150; L[o + 3] = k;
            }
            // The zone striking now: its cities blaze, its land just warms.
            if (q === flashQ && land > 0) {
                const k = land * (26 + (lt > 0.8 ? 1 : lt / 0.8) * 200) * night * (cover[i] / 255);
                F[o] = 255; F[o + 1] = quiet ? 225 : 200; F[o + 2] = quiet ? 170 : 112; F[o + 3] = k;
            }
        }
        job.i = end;
    }

    // ---- Helpers --------------------------------------------------------------------

    static rng(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // A W × H grid sampled between its cells at (x, y) in cells, wrapping
    // east–west and held at the poles.
    static bilinear(t, W, H, x, y) {
        let x0 = Math.floor(x), y0 = Math.floor(y), fy = y - y0;
        const fx = x - x0;
        if (x0 < 0) x0 += W;
        const x1 = x0 + 1 >= W ? 0 : x0 + 1;
        if (y0 < 0) { y0 = 0; fy = 0; }
        const r0 = y0 * W, r1 = y0 + 1 < H ? r0 + W : r0;
        return (t[r0 + x0] * (1 - fx) + t[r0 + x1] * fx) * (1 - fy) + (t[r1 + x0] * (1 - fx) + t[r1 + x1] * fx) * fy;
    }

    // The specks as unit vectors and brightnesses, for the close view.
    static speckVectors(list) {
        const n = list.length / 3, x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), w = new Float32Array(n), R = Math.PI / 180;
        for (let k = 0; k < n; k++) {
            const lon = list[3 * k] * R, lat = list[3 * k + 1] * R, c = Math.cos(lat);
            x[k] = c * Math.cos(lon); y[k] = c * Math.sin(lon); z[k] = Math.sin(lat); w[k] = list[3 * k + 2] * FIRST_LIGHT_SPECK;
        }
        return { x, y, z, w, n };
    }

    // Smooth value noise in [0, 1], wrapping east–west at whole periods.
    static noise(rng) {
        const N = 256, table = new Float32Array(N * N);
        for (let i = 0; i < table.length; i++) table[i] = rng();
        return (x, y) => {
            const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
            const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
            const a = xi & (N - 1), b = (xi + 1) & (N - 1), c = (yi & (N - 1)) * N, d = ((yi + 1) & (N - 1)) * N;
            const top = table[c + a] + (table[c + b] - table[c + a]) * sx, bottom = table[d + a] + (table[d + b] - table[d + a]) * sx;
            return top + (bottom - top) * sy;
        };
    }

    // The land's colour by day: ice, tundra, forest, grass, desert.
    static biome(lat, lon, n) {
        const a = Math.abs(lat);
        const box = (la0, la1, lo0, lo1) => lat >= la0 && lat <= la1 && lon >= lo0 && lon <= lo1;
        if (lat < -62 || (lat > 60 && lon > -74 && lon < -12) || lat > 81) return [208 + 6 * n, 216 + 5 * n, 226 + 3 * n];   // ice: nearly flat, or the noise pinches into spokes at the pole
        const desert = box(15, 33, -17, 34) || box(14, 31, 34, 58) || box(24, 36, 54, 72) || box(36, 46, 73, 112) || box(-31, -19, 116, 142)
            || box(24, 37, -117, -103) || box(-28, -17, 13, 24) || box(-30, -18, -71, -67) || box(-50, -38, -71, -65) || box(38, 46, 52, 66);
        if (desert && n > 0.25) return [168 + 24 * n, 134 + 18 * n, 88 + 10 * n];
        if (a > 66) return [104, 100, 86];
        if (a > 52) return [40, 66, 44];
        if (a < 14) return [36, 74, 38];
        return n > 0.62 ? [96, 106, 60] : [56, 84, 46];
    }

    // World Clock's Natural Earth land as a W × H mask (255 inside).
    static landMask(W, H) {
        const canvas = FirstLightGlobe.canvas(W, H), g = canvas.getContext('2d', { willReadFrequently: true });
        g.fillStyle = '#fff';
        g.beginPath();
        for (const ring of WorldClockMath.land()) {
            ring.forEach(([lon, lat], i) => {
                const x = (lon + 180) / 360 * W, y = (90 - lat) / 180 * H;
                if (i) g.lineTo(x, y); else g.moveTo(x, y);
            });
            g.closePath();
        }
        g.fill('evenodd');
        const data = g.getImageData(0, 0, W, H).data, mask = new Uint8Array(W * H);
        for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3];
        return mask;
    }

    // The city lights: every place as a cluster of specks, the roads between
    // near neighbours as chains of fainter ones, on the land (or within a few
    // texels of it: the coast is coarse), tone-mapped to a byte.
    static lights(mask, rng, specks) {
        const { LW, LH } = FIRST_LIGHT_TEX, acc = new Float32Array(LW * LH);
        const near = i => {
            const x = i % LW, y = (i - x) / LW;
            let ok = mask[i];
            for (let r = 1; r <= 3 && !ok; r++) {
                ok = mask[y * LW + (x + r) % LW] || mask[y * LW + (x + LW - r) % LW] || (y >= r && mask[i - r * LW]) || (y + r < LH && mask[i + r * LW]);
            }
            return ok;
        };
        const add = (lon, lat, v) => {
            const x = Math.floor((lon + 180) / 360 * LW), y = Math.floor((90 - lat) / 180 * LH);
            if (y < 0 || y >= LH) return;
            const i = y * LW + ((x % LW) + LW) % LW;
            acc[i] += v;
            if (near(i)) specks.push(lon, lat, v);
        };
        const gauss = () => Math.sqrt(-2 * Math.log(rng() + 1e-9)) * Math.cos(2 * Math.PI * rng());
        const places = FirstLightLogic.placeList();
        for (const p of places) {
            const k = 1 / Math.max(0.15, Math.cos(p.lat * Math.PI / 180));
            const spread = 0.045 * Math.pow(1.2, p.size), count = Math.round(1 + 0.9 * Math.pow(1.42, p.size));
            add(p.lon, p.lat, 0.35 + 0.12 * p.size);
            for (let i = 0; i < count; i++) {
                const d = Math.abs(gauss()) < 0.6 ? 0.45 : 1;
                add(p.lon + gauss() * spread * k * d, p.lat + gauss() * spread * d, 0.14 + 0.3 * rng());
            }
        }
        // Roads: each sizeable place to its two nearest sizeable neighbours within 5°.
        const big = places.filter(p => p.size >= 6), cells = new Map(), key = (a, b) => `${a},${b}`;
        for (const p of big) {
            const c = key(Math.floor(p.lon / 5), Math.floor(p.lat / 5));
            if (!cells.has(c)) cells.set(c, []);
            cells.get(c).push(p);
        }
        for (const p of big) {
            const cx = Math.floor(p.lon / 5), cy = Math.floor(p.lat / 5), near = [];
            for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
                for (const o of cells.get(key(cx + dx, cy + dy)) || []) {
                    if (o === p) continue;
                    const d = Math.hypot((o.lon - p.lon) * Math.cos(p.lat * Math.PI / 180), o.lat - p.lat);
                    if (d < 5) near.push([d, o]);
                }
            }
            near.sort((a, b) => a[0] - b[0]);
            for (const [d, o] of near.slice(0, 2)) {
                const steps = Math.ceil(d / 0.12);
                for (let i = 1; i < steps; i++) {
                    if (rng() < 0.45) continue;
                    const f = i / steps, w = Math.sin(f * Math.PI) * 0.06;
                    add(p.lon + (o.lon - p.lon) * f + gauss() * w, p.lat + (o.lat - p.lat) * f + gauss() * w, 0.09 + 0.08 * rng());
                }
            }
        }
        const out = new Uint8Array(LW * LH);
        for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
            const i = y * LW + x;
            if (acc[i] && near(i)) out[i] = 255 * (1 - Math.exp(-acc[i] * 1.3));
        }
        return out;
    }

    // A small blurred copy: averaged down, then two box blurs.
    static blurDown(src, W, H, w, h) {
        const fx = W / w, fy = H / h, out = new Float32Array(w * h);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[Math.floor(y / fy) * w + Math.floor(x / fx)] += src[y * W + x];
        for (let i = 0; i < out.length; i++) out[i] /= fx * fy;
        const tmp = new Float32Array(w * h);
        for (let pass = 0; pass < 2; pass++) {
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                let s = 0;
                for (let d = -2; d <= 2; d++) s += out[y * w + ((x + d) % w + w) % w];
                tmp[y * w + x] = s / 5;
            }
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                let s = 0;
                for (let d = -2; d <= 2; d++) s += tmp[FirstLightLogic.clamp(y + d, 0, h - 1) * w + x];
                out[y * w + x] = s / 5;
            }
        }
        const bytes = new Uint8Array(w * h);
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.min(255, out[i] * 2.2);
        return bytes;
    }

    // The least and greatest of a byte grid within `r` cells (wrapping east–west).
    static extremes(src, W, H, r, mn, mx) {
        const a = new Uint8Array(W * H), b = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) {
            const row = y * W;
            for (let x = 0; x < W; x++) {
                let lo = 255, hi = 0;
                for (let d = -r; d <= r; d++) {
                    const v = src[row + ((x + d) % W + W) % W];
                    if (v < lo) lo = v;
                    if (v > hi) hi = v;
                }
                a[row + x] = lo; b[row + x] = hi;
            }
        }
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                let lo = 255, hi = 0;
                for (let d = Math.max(0, y - r); d <= Math.min(H - 1, y + r); d++) {
                    const i = d * W + x;
                    if (a[i] < lo) lo = a[i];
                    if (b[i] > hi) hi = b[i];
                }
                mn[y * W + x] = lo; mx[y * W + x] = hi;
            }
        }
    }

    static canvas(w, h) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w));
        c.height = Math.max(1, Math.round(h));
        return c;
    }
}
