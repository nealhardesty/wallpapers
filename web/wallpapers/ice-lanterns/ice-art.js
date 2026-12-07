// Ice Lanterns on the Lake: the scenery, as an underpainting (Christmas
// Village's plates, village-plates.js). The sky's place; the far hills and
// the wall of spruce along the far shore with its cabins; the wooded point
// with its log cabin, and the island; the lake: black ice swept and
// polished, snow lying in drifts and wind-streaks, the rink and the trail
// swept clear with snow banked along them, cracks; the bank at our feet
// with its reeds and rocks; the spruces we look past; and the ice lanterns,
// each a standing thing with a light of its own (a group, so that each can
// be lit and put out alone). Flat local colour only: the brushwork and the
// light come after (village-bake.js). Placed in metres (IceLogic.camera).

const IceArt = (() => {
    const { clamp, CLS } = VillageLogic;
    const { MAT, TAU, poly, ell } = VillagePlates;
    const { fir, fine, SNOW } = VillageArt;
    const CANDLE = [1, 0.74, 0.4];
    const ICE_BLACK = [0.07, 0.10, 0.15], ICE_DEEP = [0.12, 0.16, 0.23], ICE_FEATHER = [0.42, 0.49, 0.62], DUSTED = [0.66, 0.72, 0.84], PATH = [0.76, 0.8, 0.9], ICE_DUST = [0.3, 0.36, 0.46], SNOW_LAKE = [0.86, 0.9, 0.97], SNOW_BLUE = [0.78, 0.84, 0.95];
    const FROST = [0.56, 0.68, 0.8], FROST_SIDE = [0.44, 0.56, 0.7], FROST_EDGE = [0.86, 0.93, 1], CLEAR = [0.34, 0.44, 0.56], HOLLOW = [0.7, 0.6, 0.46];
    const SPRUCE = [0.09, 0.15, 0.15], SPRUCE_FAR = [0.16, 0.22, 0.26], LOG = [0.30, 0.21, 0.15], LOG2 = [0.36, 0.25, 0.17];

    const farFoot = (cam, z) => cam.hor + cam.f / z;
    // A ring of points in metres (x, d), round a centre, put on the screen.
    const ringPts = (cam, cx, cd, rx, rd, n, wob = 0, R = Math.random) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 + wob * (R() - 0.5); out.push(cam.pd(cx + Math.cos(a) * rx * k, 0, Math.max(cam.zm * 1.02, cd + Math.sin(a) * rd * k))); } return out; };
    // The row of the bank's edge under screen column px (it wobbles in metres).
    function bankY(cam, L, px) {
        let d = L.bankD;
        for (let i = 0; i < 3; i++) d = L.bankAt(cam.xAt(px, d / cam.zm));
        return cam.sy(d / cam.zm);
    }

    // ---- The far side ------------------------------------------------------------------
    // Low hills, blue with the air, the forest on them to their tops.
    function hills(P, L) {
        const { cam } = P, { W, hor, u } = cam;
        const layers = [{ z: 34, h: [62, 118], col: [0.17, 0.21, 0.27], snow: 0.35 }, { z: 28, h: [34, 74], col: [0.11, 0.15, 0.17], snow: 0.25 }];
        for (const [k, Ly] of layers.entries()) {
            const foot = farFoot(cam, Ly.z), base = hor + 4 * u, top = x => { const t = x / W; return (Ly.h[0] + (Ly.h[1] - Ly.h[0]) * (0.5 + 0.32 * Math.sin(t * 5.1 + k * 2.3) + 0.18 * Math.sin(t * 13.7 + k))) * u; };
            const ridge = [];
            for (let x = -20 * u; x <= W + 20 * u; x += 3 * u) ridge.push([x, hor - top(x) - (Math.sin(x / (9 * u) + k) * 1.1 + Math.sin(x / (3.7 * u) + 2 * k) * 0.5) * u]);
            P.set({ cls: CLS.UP, foot, haze: 0, m: MAT.FIR, size: 4, ang: Math.PI / 2 });
            P.fill(P.vary(Ly.col, 0.04), g => poly(g, [[-20 * u, base], ...ridge, [W + 20 * u, base]]));
            // The forest on them: spires, close-set, paler toward the top where the air comes between.
            for (let x = -10 * u; x < W + 10 * u; x += P.rr(2.2, 4.4) * u) {
                const t = top(x), y = hor + 3 * u - P.rr(0, t * 0.92), up = (hor - y) / t, hh = P.rr(5, 11) * u * (1 - up * 0.35), ww = hh * P.rr(0.18, 0.26);
                const col = Ly.col.map((c, i) => c + ([0.3, 0.36, 0.48][i] - c) * (0.15 + up * 0.35 + k * -0.1) + P.rr(-0.02, 0.02));
                P.set({ cls: CLS.UP, m: MAT.FIR, size: 2, ang: Math.PI / 2 });
                P.fill(col, g => poly(g, [[x - ww, y], [x, y - hh], [x + ww, y]]));
                if (P.R() < 0.45) { P.set({ cls: CLS.TOP, m: MAT.SNOW, size: 1.6, ang: 0 }); P.fill(P.vary([0.5, 0.56, 0.68], 0.05), g => poly(g, [[x - ww * 0.45, y - hh * 0.5], [x, y - hh * 0.95], [x + ww * 0.15, y - hh * 0.55]])); }
            }
            // Snow in the clearings, catching the moon.
            P.set({ cls: CLS.TOP, m: MAT.SNOW, size: 3.5, ang: 0.1 });
            for (let i = 0; i < 40 * Ly.snow; i++) { const x = P.rr(0, W), y = hor - top(x) * P.rr(0.2, 0.85); P.fill(P.vary([0.62, 0.68, 0.8], 0.06), g => ell(g, x, y, P.rr(5, 16) * u, P.rr(1.2, 3) * u, P.rr(-0.2, 0.2))); }
        }
    }
    // The far shore: a wall of spruce, spire by spire, over a strip of snow, and cabins at its edge.
    function farShore(P, L, groups) {
        const { cam } = P, { W, u } = cam, zf = L.far / cam.zm, water = cam.sy((L.far - 40) / cam.zm), shoreY = cam.sy(zf), s = cam.sc(zf);
        P.set({ cls: CLS.GROUND, foot: shoreY, m: MAT.SNOW, size: 3, ang: 0, haze: 0 });
        P.fill(P.vary(SNOW_BLUE, 0.02), g => g.rect(-10, shoreY - 3 * u, W + 20, water - shoreY + 3 * u));
        const AIR = [0.3, 0.37, 0.5];
        for (const [row, lift, air, hk] of [[0, 7, 0.55, 1.1], [1, 3.5, 0.32, 1], [2, 0, 0.12, 0.85]]) {
            const base = shoreY - lift * s, col = SPRUCE_FAR.map((c, i) => c + (AIR[i] - c) * air);
            P.set({ cls: CLS.UP, foot: shoreY, m: MAT.FIR, size: 2.6, ang: Math.PI / 2 });
            P.fill(col, g => g.rect(-10, base - 5 * s, W + 20, 5 * s + 1));
            for (let x = -10 + row * 1.3 * u; x < W + 10; x += P.rr(1.8, 4.6) * u) {
                const h = P.rr(10, 25) * s * hk * (0.8 + 0.4 * Math.sin(x / (90 * u) + row) ** 2), w = h * P.rr(0.13, 0.19), c = P.vary(col, 0.1);
                P.set({ cls: CLS.UP, foot: shoreY, m: MAT.FIR, size: 2.2, ang: Math.PI / 2 });
                P.fill(c, g => poly(g, [[x - w, base], [x - w * 0.55, base - h * 0.35], [x - w * 0.3, base - h * 0.6], [x, base - h], [x + w * 0.3, base - h * 0.6], [x + w * 0.55, base - h * 0.35], [x + w, base]]));
                // The moon's side: a paler edge down one flank.
                P.set({ cls: CLS.SIDEL, m: MAT.FIR, size: 1.4, ang: Math.PI / 2 });
                P.line(col.map((v, i) => v + ([0.42, 0.5, 0.64][i] - v) * 0.55), Math.max(0.6, w * 0.22), g => { g.moveTo(x - w * 0.12, base - h * 0.96); g.lineTo(x - w * 0.85, base - h * 0.05); });
                // Snow on the boughs, in a few short ledges.
                if (P.R() < 0.7) {
                    P.set({ cls: CLS.TOP, m: MAT.SNOW, size: 1.4, ang: 0 });
                    for (let q = 0.3; q < 0.9; q += P.rr(0.18, 0.3)) { const yy = base - h * q, ww = w * (1 - q) * 0.9; P.fill(P.vary([0.58, 0.64, 0.76].map((v, i) => v + (AIR[i] - v) * air * 0.5), 0.05), g => ell(g, x - ww * 0.2, yy, ww * 0.7, Math.max(0.5, h * 0.025), 0)); }
                }
            }
        }
        // Cabins on the far shore: a lit window or two each, and smoke.
        const n = cam.kind === 'upright' ? 2 : 4;
        for (let i = 0; i < n; i++) {
            const fx = W * ((i + 0.5) / n + P.rr(-0.08, 0.08)) * (cam.kind === 'upright' ? 1 : 0.9) + (cam.kind === 'upright' ? 0 : W * 0.08), w = P.rr(5, 8) * s, h = w * 0.62;
            if (fx > W * 0.02 && fx < W * 0.2 && cam.kind !== 'upright') continue;          // behind the point
            P.set({ cls: CLS.UP, foot: shoreY, m: MAT.WOOD, size: 2, ang: 0 });
            P.fill(LOG, g => g.rect(fx - w / 2, shoreY - h, w, h));
            P.set({ cls: CLS.TOP, m: MAT.ROOF, size: 2 });
            P.fill(SNOW_BLUE, g => poly(g, [[fx - w * 0.62, shoreY - h], [fx, shoreY - h - w * 0.42], [fx + w * 0.62, shoreY - h]]));
            const grp = P.group('far' + i, { kind: 'window', far: true });
            for (let k = 0; k < (i % 2 ? 1 : 2); k++) P.glowRect(grp, 'rgba(255,196,110,0.98)', fx - w * 0.3 + k * w * 0.38, shoreY - h * 0.7, Math.max(1.2 * u, w * 0.17), Math.max(1.4 * u, h * 0.32));
            P.light(grp, { x: cam.xAt(fx, zf), y: 1.5, z: zf, c: [1, 0.66, 0.32], I: 10, r2: 2, out: 4 });
            P.smoke(fx + w * 0.25, shoreY - h - w * 0.36, 7 * u, zf);
            P.hit('cabin', fx - w, shoreY - h * 2, fx + w, shoreY + 2 * u, { group: grp });
            groups.cabins.push(grp);
        }
    }

    // ---- The point and the island ---------------------------------------------------------
    function land(P, L, e, firs, groups, cabin) {
        const { cam } = P, R = P.R, pts = ringPts(cam, e.x, e.d, e.rx, e.rd, 40, 0.18, R), foot = cam.sy((e.d - e.rd) / cam.zm);
        P.set({ cls: CLS.GROUND, foot, m: MAT.SNOW, size: 3, ang: 0, haze: 0 });
        P.fill(P.vary(SNOW_LAKE, 0.02), g => poly(g, pts));
        // The bank of the land where it meets the ice: a darker lip of snow in its own shade.
        P.set({ cls: CLS.UP, m: MAT.SNOW, size: 2.5, ang: 0 });
        const lip = pts.filter(p => p[1] > cam.sy(e.d / cam.zm)).sort((a, b) => a[0] - b[0]);
        if (lip.length > 2) P.line(P.vary(SNOW_BLUE, 0.03), Math.max(1, 0.5 * cam.sc(e.d / cam.zm)), g => { g.moveTo(lip[0][0], lip[0][1]); for (const p of lip) g.lineTo(p[0], p[1]); });
        const trees = [];
        for (let i = 0; i < firs; i++) {
            const a = P.rr(0, TAU), r = Math.sqrt(P.R()) * 0.82, x = e.x + Math.cos(a) * e.rx * r, d = e.d + Math.sin(a) * e.rd * r;
            if (cabin && Math.hypot(x - cabin.x, (d - cabin.d) * 1.3) < 9) continue;
            trees.push({ x, d, h: P.rr(11, 21) * (r > 0.6 ? 0.8 : 1) });
        }
        trees.sort((a, b) => b.d - a.d);
        for (const t of trees) P.add(t.d / cam.zm, () => fir(P, t.x, t.d / cam.zm, t.h, { shadow: 0.5, snow: 0.66, dark: [0.11, 0.2, 0.2], reflect: t.d < e.d - e.rd * 0.3 }));
        if (cabin) P.add(cabin.d / cam.zm, () => logCabin(P, cabin, groups));
    }
    // The log cabin on the point: logs, a deep snowy roof, two lit windows, a lamp by the door, a chimney.
    function logCabin(P, c, groups) {
        const { cam } = P, z = c.d / cam.zm, s = cam.sc(z), fx = cam.sx(c.x, z), fy = cam.sy(z), w = 7.5 * s, h = 3.1 * s, side = 3.2 * s;
        const grp = P.group('cabin', { kind: 'window', x: c.x, z, upstairs: false });
        const body = () => {
            P.set({ cls: CLS.SIDER, foot: fy, m: MAT.WOOD, size: fine(P, s * 0.1, 1.6, 4), ang: 0.02, haze: 0 });
            P.fill(P.vary(LOG, 0.06), g => poly(g, [[fx + w / 2, fy], [fx + w / 2 + side, fy - side * 0.35], [fx + w / 2 + side, fy - h - side * 0.35], [fx + w / 2, fy - h]]));
            P.set({ cls: CLS.UP });
            P.fill(P.vary(LOG2, 0.04), g => g.rect(fx - w / 2, fy - h, w, h));
            for (let k = 1; k < 7; k++) P.line(P.vary([0.2, 0.14, 0.1], 0.05), Math.max(0.6, 0.05 * s), g => { g.moveTo(fx - w / 2, fy - h * k / 7); g.lineTo(fx + w / 2, fy - h * k / 7); });
            P.set({ cls: CLS.TOP, m: MAT.ROOF, size: fine(P, s * 0.1, 1.6, 4), ang: 0 });
            P.fill(P.vary(SNOW, 0.02), g => poly(g, [[fx - w * 0.6, fy - h + 0.1 * s], [fx + w * 0.08, fy - h - 2.6 * s], [fx + w * 0.6 + side, fy - h - side * 0.35 - 0.1 * s], [fx + w * 0.6, fy - h + 0.1 * s]]));
            P.set({ cls: CLS.UP, m: MAT.STONE, size: 2 });
            P.fill([0.34, 0.32, 0.34], g => g.rect(fx + w * 0.3, fy - h - 3.2 * s, 0.7 * s, 1.6 * s));
        };
        P.solid(z, fx, fy, body, { shadow: 0.7, reflect: [fx - w * 0.7, fy - h - 3.4 * s, fx + w * 0.7 + side, fy] });
        P.glowRect(grp, 'rgba(255,190,105,0.98)', fx - w * 0.36, fy - h * 0.7, w * 0.16, h * 0.36);
        P.glowRect(grp, 'rgba(255,198,118,0.98)', fx + w * 0.12, fy - h * 0.7, w * 0.16, h * 0.36);
        P.glowRect(grp, 'rgba(255,180,96,0.9)', fx - w * 0.1, fy - h * 0.62, w * 0.12, h * 0.62);
        P.light(grp, { x: c.x, y: 1.6, z, c: [1, 0.66, 0.32], I: 26, r2: 2, out: 3, face: [0, -1] });
        P.halo(grp, fx - w * 0.04, fy - h * 0.4, 1.2 * s);
        P.smoke(fx + w * 0.3 + 0.35 * s, fy - h - 3.3 * s, 10 * cam.u, z);
        P.hit('cabin', fx - w * 0.7, fy - h - 3 * s, fx + w * 0.7 + side, fy, { group: grp });
        groups.cabins.push(grp);
    }

    // ---- The lake ------------------------------------------------------------------------
    // Snow lies over most of it, thin, blue in the moonlight; the wind has
    // blown the far lake bare in long dark reaches that take the shore's
    // lights; nearer, a few fields of black ice polished clear, with cracks
    // in them; drifts and streaks the wind laid; the rink swept back to the
    // black with its snow banked round it; the trail a swept lane.
    function lake(P, L) {
        const { cam } = P, { W, u } = cam, R = P.R, z = d => d / cam.zm, water = cam.sy(z(L.far - 40)), H = cam.Hu;
        const fill = (col, m, size, pts) => { P.set({ cls: CLS.GROUND, m, size, ang: 0 }); P.fill(P.vary(col, m === MAT.ICE ? 0.05 : 0.02), g => poly(g, pts)); };
        const sizeAt = (d, k) => clamp(cam.sc(z(d)) * k / u, 2, 9);
        P.set({ cls: CLS.GROUND, foot: water, m: MAT.SNOW, size: 4, ang: 0, haze: 0 });
        P.fill(DUSTED, g => g.rect(-10, water - 1, W + 20, H - water + 10));
        P.spots.ice = [0, water - 2, W, H];
        // The far lake, blown bare: long dark reaches with snow between them.
        for (let i = 0; i < 46; i++) {
            const d = 120 + R() ** 0.8 * (L.far - 160), x = cam.at(R() * 1.3 - 0.15, z(d)), rx = 25 + R() * 90, rd = 2 + R() * 8;
            fill(R() < 0.75 ? ICE_BLACK : ICE_DUST, MAT.ICE, 3, ringPts(cam, x, d, rx, rd, 20, 0.35, R));
        }
        // Black ice, polished, nearer: long reaches the wind swept bare, all
        // lying its way, tapering at both ends; each feathered into the snow
        // (a dusting, then thinner, then the black), with its cracks.
        const wind = -0.3, fields = [];
        const band = (f, grow) => {
            const ca = Math.cos(f.a), sa = Math.sin(f.a), left = [], right = [];
            for (let k = 0; k <= 24; k++) {
                const t = k / 24, cx = f.x + ca * (t - 0.5) * f.len - sa * f.bend * Math.sin(Math.PI * t), cd = f.d + sa * (t - 0.5) * f.len + ca * f.bend * Math.sin(Math.PI * t);
                const w = f.w * grow * Math.sin(Math.PI * t) ** 0.55 * (1 + 0.22 * Math.sin(t * 9 + f.ph) + 0.12 * Math.sin(t * 23 + f.ph * 2));
                left.push(cam.pd(cx - sa * w, 0, Math.max(cam.zm * 1.02, cd + ca * w))); right.push(cam.pd(cx + sa * w, 0, Math.max(cam.zm * 1.02, cd - ca * w)));
            }
            return [...left, ...right.reverse()];
        };
        for (let tries = 0; fields.length < 7 && tries < 90; tries++) {
            const d = L.bankD + 16 + R() ** 1.1 * 120, x = cam.at(R() * 1.1 - 0.05, z(d)), len = 18 + R() * (20 + d * 0.32), w = 0.7 + R() * (0.9 + d * 0.018);
            const f = { x, d, len, w, a: wind + (R() - 0.5) * 0.25, bend: (R() - 0.5) * len * 0.12, ph: R() * 9 };
            if (L.trail.near(x, d) < w + 3 || fields.some(o => Math.hypot(o.x - x, (o.d - d) * 2) < (o.len + len) * 0.4)) continue;
            fields.push(f);
            fill(ICE_FEATHER, MAT.ICE, sizeAt(d, 0.45), band(f, 1.75));
            fill(ICE_DEEP, MAT.ICE, sizeAt(d, 0.45), band(f, 1.3));
            fill(ICE_BLACK, MAT.ICE, sizeAt(d, 0.45), band(f, 1));
        }
        // Drifts: soft fields of whiter snow, lying where the wind left them.
        for (let i = 0; i < 24; i++) {
            const d = L.bankD + 3 + R() ** 1.5 * (L.far - 90 - L.bankD), x = cam.at(R() * 1.2 - 0.1, z(d)), rx = 4 + R() * (6 + d * 0.1), rd = rx * (0.35 + R() * 0.45);
            fill(R() < 0.4 ? SNOW_BLUE : SNOW_LAKE, MAT.SNOW, sizeAt(d, 0.6), ringPts(cam, x, d, rx, rd, 26, 0.45, R));
            const c = cam.pd(x, 0, d);
            P.hump(c[0], c[1], rx * cam.sc(z(d)) * 0.8, rd * cam.sc(z(d)) * cam.eye / d * 2 + 1, 0.14);
        }
        // Streaks the wind laid, long and thin, all one way: snow on the bare ice, bare ice through the snow.
        for (let i = 0; i < 150; i++) {
            const d = L.bankD + 4 + R() ** 1.25 * (L.far - 70 - L.bankD), x = cam.at(R() * 1.3 - 0.15, z(d)), len = 3 + R() * (6 + d * 0.16), th = 0.2 + R() * 0.6, pts = [];
            for (let k = 0; k <= 8; k++) { const t = k / 8 - 0.5, w = th * Math.sin((k / 8) * Math.PI) ** 0.7; pts.push([x + Math.cos(wind) * t * len - Math.sin(wind) * w, d + Math.sin(wind) * t * len + Math.cos(wind) * w]); }
            for (let k = 8; k >= 0; k--) { const t = k / 8 - 0.5, w = th * Math.sin((k / 8) * Math.PI) ** 0.7; pts.push([x + Math.cos(wind) * t * len + Math.sin(wind) * w * 0.4, d + Math.sin(wind) * t * len - Math.cos(wind) * w * 0.4]); }
            const bare = R() < 0.3;
            fill(bare ? ICE_FEATHER : R() < 0.5 ? SNOW_LAKE : SNOW_BLUE, bare ? MAT.ICE : MAT.SNOW, sizeAt(d, 0.3), pts.map(p => cam.pd(p[0], 0, Math.max(cam.zm, p[1]))));
        }
        // An apron of whiter snow along the bank.
        {
            const pts = [];
            for (let x = -10; x <= W + 10; x += 10 * u) { const z0 = cam.zAt(bankY(cam, L, x)), d = z0 * cam.zm + 2.2 + 1.8 * Math.sin(x / (70 * u)) + 1.2 * Math.sin(x / (23 * u) + 1) + R() * 0.8; pts.push(cam.pd(cam.xAt(x, d / cam.zm), 0, d)); }
            fill(SNOW_LAKE, MAT.SNOW, 4, [[-10, H + 10], ...pts, [W + 10, H + 10]]);
        }
        // The rink: swept, polished, its snow banked in a low wall round it.
        const rk = L.rink;
        fill(SNOW_LAKE, MAT.SNOW, 2.6, ringPts(cam, rk.x, rk.d, rk.rx + 1.3, rk.rd + 1.3, 40, 0.08, R));
        fill(ICE_FEATHER, MAT.ICE, 3, ringPts(cam, rk.x, rk.d, rk.rx + 0.5, rk.rd + 0.5, 48, 0.03, R));
        fill(ICE_DEEP, MAT.ICE, 3, ringPts(cam, rk.x, rk.d, rk.rx + 0.15, rk.rd + 0.15, 48, 0.02, R));
        fill(ICE_BLACK, MAT.ICE, 3, ringPts(cam, rk.x, rk.d, rk.rx - 0.5, rk.rd - 0.5, 48, 0.02, R));
        const rc = cam.pd(rk.x, 0, rk.d);
        P.hump(rc[0], rc[1] + cam.sc(z(rk.d)) * rk.rd * cam.eye / rk.d, cam.sc(z(rk.d)) * rk.rx * 1.1, cam.sc(z(rk.d)) * 1.2, 0.3);
        // The trail: a lane swept to a thin dusting, its snow thrown up to either side.
        const T = L.trail;
        for (const [half, col, m] of [[1.7, SNOW_LAKE, MAT.SNOW], [1.15, PATH.map((c, i) => (c + SNOW_LAKE[i]) / 2), MAT.SNOW], [0.85, PATH, MAT.SNOW]]) {
            const left = [], right = [];
            for (let s = 0; s <= T.length; s += 1.5) { const p = T.at(s), w = half * (0.9 + 0.1 * Math.sin(s * 0.7)); left.push(cam.pd(p.x - p.ny * w, 0, Math.max(cam.zm, p.d + p.nx * w))); right.push(cam.pd(p.x + p.ny * w, 0, Math.max(cam.zm, p.d - p.nx * w))); }
            fill(col, m, 2.6, [...left, ...right.reverse()]);
        }
        for (let s0 = 2; s0 < T.length; s0 += 3) for (const side of [-1, 1]) {
            const p = T.at(s0), w = 1.35, c = cam.pd(p.x + p.ny * side * w, 0, Math.max(cam.zm * 1.02, p.d - p.nx * side * w)), sc = cam.sc(z(p.d));
            P.hump(c[0], c[1], sc * 1.6, Math.max(1, sc * 0.35 * cam.eye / p.d * 6), 0.12);
        }
        // Cracks in the black, pale and jagged: one long one along each reach, with a branch or two off it.
        P.set({ cls: CLS.GROUND, m: MAT.ICE, size: 1.4, ang: null });
        const crack = (x, d, a, n, step, w) => {
            const pts = [];
            for (let k = 0; k < n; k++) { pts.push(cam.pd(x, 0, Math.max(cam.zm * 1.02, d))); a += (R() - 0.5) * 0.7; x += Math.cos(a) * step; d += Math.sin(a) * step; }
            P.line(P.vary([0.55, 0.63, 0.75], 0.08), w, g => { g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); });
            return pts.length;
        };
        for (const f of fields) {
            const step = f.len / 22, w = Math.max(0.6, Math.min(1.4, cam.sc(z(f.d)) * 0.04)) * u;
            crack(f.x - Math.cos(f.a) * f.len * 0.42, f.d - Math.sin(f.a) * f.len * 0.42, f.a, 18, step, w);
            for (let b = 0; b < 2; b++) { const t = R() - 0.5; crack(f.x + Math.cos(f.a) * f.len * t * 0.7, f.d + Math.sin(f.a) * f.len * t * 0.7, f.a + (R() < 0.5 ? 1 : -1) * (0.7 + R() * 0.6), 6, step * 0.7, w * 0.7); }
        }
    }

    // ---- The bank at our feet -------------------------------------------------------------
    function bank(P, L) {
        const { cam } = P, { W, u } = cam, H = cam.Hu, R = P.R, edge = [];
        for (let x = -10; x <= W + 10; x += 6 * u) edge.push([x, bankY(cam, L, x)]);
        const top = Math.min(...edge.map(p => p[1]));
        P.set({ cls: CLS.GROUND, foot: top, m: MAT.SNOW, size: 6, ang: 0, haze: 0 });
        P.fill(P.vary(SNOW, 0.01), g => poly(g, [[-10, H + 10], ...edge, [W + 10, H + 10]]));
        // The lip where the snow meets the ice: a step down, in shadow.
        P.set({ cls: CLS.UP, m: MAT.SNOW, size: 2.4, ang: 0 });
        P.line(P.vary(SNOW_BLUE, 0.03), 2.4 * u, g => { g.moveTo(edge[0][0], edge[0][1]); for (const p of edge) g.lineTo(p[0], p[1] + 1.2 * u); });
        // Drifts along the bank; tufts of dry grass through the snow, kept clear of the trail's mouth.
        for (let i = 0; i < 12; i++) { const x = R() * W, y = lerpY(edge, x) + R() * (H - lerpY(edge, x)) * 0.8, r = (60 + R() * 140) * u; P.hump(x, y, r, r * 0.16, 0.18); }
        const m = cam.pd(L.trail.pts[0][0], 0, L.trail.pts[0][1]);
        for (let c = 0; c < 9; c++) {
            const cx = R() * W, cy = lerpY(edge, cx) + R() * 28 * u + 4 * u;
            if (Math.abs(cx - m[0]) < 70 * u) continue;
            const n = 5 + Math.floor(R() * 9);
            for (let k = 0; k < n; k++) {
                const x = cx + (R() - 0.5) * 34 * u, y = cy + (R() - 0.5) * 6 * u, h = (26 + R() * 50) * u, lean = (R() - 0.5) * 0.7;
                P.set({ cls: CLS.UP, foot: y, m: MAT.WOOD, size: 1.4, ang: Math.PI / 2 + lean });
                P.line(P.vary([0.52, 0.45, 0.31], 0.15), Math.max(0.7, 1.1 * u), g => { g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.3, y - h * 0.6, x + lean * h, y - h); });
            }
        }
    }
    function lerpY(edge, x) { for (let i = 1; i < edge.length; i++) if (edge[i][0] >= x) { const a = edge[i - 1], b = edge[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1); } return edge[edge.length - 1][1]; }

    // ---- The lanterns ----------------------------------------------------------------------
    // Each in its own kind, standing at (x, d): a frosted body of ice, a
    // clearer window where the flame shows through, a rim of frost on every
    // edge, snow on top; a group with one warm light low down, so its pool
    // can come and go; a place a tap can land. `l.spot` keeps where its flame
    // is on the screen, for the flicker and the reflection.
    function lantern(P, l) {
        const { cam } = P, d = l.d, z = d / cam.zm, s = cam.sc(z), fx = cam.sx(l.x, z), fy = cam.sy(z), k = l.size;
        const pd = (x, y, dd) => cam.pd(l.x + x, y, d + dd);
        const sz = fine(P, s * 0.045, 1.4, 4), seen = clamp(-l.x / d * 3, -1, 1);           // which side we see, left of us or right
        let flameY = 0.12, top = 0.4, half = 0.24, glowAt = 0.15;
        const box = (w, h, dep, y0 = 0, col = FROST, cut = true) => {
            const f = [pd(-w / 2, y0, -dep / 2), pd(w / 2, y0, -dep / 2), pd(w / 2, y0 + h, -dep / 2), pd(-w / 2, y0 + h, -dep / 2)];
            const b = [pd(-w / 2, y0 + h, dep / 2), pd(w / 2, y0 + h, dep / 2)];
            const sx = l.x < 0 ? w / 2 : -w / 2, sdF = [pd(sx, y0, -dep / 2), pd(sx, y0, dep / 2), pd(sx, y0 + h, dep / 2), pd(sx, y0 + h, -dep / 2)];
            P.set({ cls: l.x < 0 ? CLS.SIDER : CLS.SIDEL, foot: fy, m: MAT.FROST, size: sz, ang: Math.PI / 2, haze: 0 });
            P.fill(P.vary(FROST_SIDE, 0.04), g => poly(g, sdF));
            P.set({ cls: CLS.UP, ang: Math.PI / 2 });
            P.fill(P.vary(col, 0.03), g => poly(g, f));
            P.set({ cls: CLS.TOP, m: MAT.SNOW, ang: 0 });
            P.fill(P.vary(FROST_EDGE, 0.02), g => poly(g, [f[3], f[2], b[1], b[0]]));
            if (cut) {
                // The hollow where the candle stands, seen over the rim.
                const c = pd(0, y0 + h, 0), r = w * 0.3 * s;
                P.set({ cls: CLS.TOP, m: MAT.FROST });
                P.fill(HOLLOW, g => ell(g, c[0], c[1], r, Math.max(0.6, r * cam.eye / d * 1.4)));
            }
            P.set({ cls: CLS.UP, m: MAT.FROST, size: sz });
            P.line(FROST_EDGE, Math.max(0.6, 0.018 * s * k), g => { g.moveTo(f[0][0], f[0][1]); g.lineTo(f[3][0], f[3][1]); g.lineTo(f[2][0], f[2][1]); g.lineTo(f[1][0], f[1][1]); });
            return f;
        };
        const body = () => {
            if (l.kind === 'block') {
                const w = 0.44 * k, h = 0.36 * k, f = box(w, h, 0.4 * k);
                // A window cut in its face: an arch of clear ice.
                const a = pd(-w * 0.17, h * 0.12, -0.2 * k), b = pd(w * 0.17, h * 0.12, -0.2 * k), t = pd(0, h * 0.78, -0.2 * k);
                P.set({ cls: CLS.UP, m: MAT.FROST, size: sz });
                P.fill(CLEAR, g => { g.moveTo(a[0], a[1]); g.lineTo(a[0], (a[1] + t[1]) / 2 + 0.03 * s * k); g.quadraticCurveTo(a[0], t[1], t[0], t[1]); g.quadraticCurveTo(b[0], t[1], b[0], (b[1] + t[1]) / 2 + 0.03 * s * k); g.lineTo(b[0], b[1]); g.closePath(); });
                top = h; half = w / 2; flameY = 0.1 * k; glowAt = h * 0.45;
                l.outline = f;
            } else if (l.kind === 'dome') {
                const r = 0.27 * k, c = pd(0, 0, 0), rr = r * s, ry = Math.max(0.6, rr * cam.eye / d);
                P.set({ cls: CLS.UP, foot: fy, m: MAT.FROST, size: sz, ang: Math.PI / 2, haze: 0 });
                P.fill(P.vary(FROST, 0.03), g => { g.moveTo(c[0] - rr, c[1]); g.ellipse(c[0], c[1], rr, rr * 0.96, 0, Math.PI, 0); g.ellipse(c[0], c[1], rr, ry, 0, 0, Math.PI); g.closePath(); });
                // Where the ice was thin: the opening, and clearer streaks down from the crown.
                P.set({ cls: CLS.UP, m: MAT.FROST });
                P.fill(CLEAR, g => { g.moveTo(c[0] - rr * 0.32, c[1]); g.ellipse(c[0], c[1] - rr * 0.06, rr * 0.32, rr * 0.5, 0, Math.PI, 0); g.closePath(); });
                for (let i = 0; i < 3; i++) { const a0 = -Math.PI / 2 + (i - 1) * 0.55 + seen * 0.2; P.line(P.vary(FROST_EDGE, 0.03), Math.max(0.5, 0.02 * s * k), g => { g.moveTo(c[0] + Math.cos(a0) * rr * 0.2, c[1] + Math.sin(a0) * rr * 0.92); g.quadraticCurveTo(c[0] + Math.cos(a0) * rr * 0.75, c[1] + Math.sin(a0) * rr * 0.6, c[0] + Math.cos(a0) * rr * 0.96, c[1] - rr * 0.12); }); }
                P.set({ cls: CLS.TOP, m: MAT.SNOW });
                P.fill(FROST_EDGE, g => ell(g, c[0] - rr * 0.18, c[1] - rr * 0.84, rr * 0.4, rr * 0.13, -0.25));
                top = r; half = r; flameY = 0.08 * k; glowAt = r * 0.4;
            } else if (l.kind === 'tower') {
                let y = 0, w = 0.4 * k;
                for (let i = 0; i < 3; i++) {
                    const h = (0.2 - i * 0.02) * k;
                    box(w, h, w * 0.9, y, i % 2 ? FROST : [0.7, 0.8, 0.88], i === 2);
                    P.set({ cls: CLS.UP, m: MAT.FROST });
                    const sL = pd(-w / 2, y + h, -w * 0.45), sR = pd(w / 2, y + h, -w * 0.45);
                    if (i < 2) P.line([0.42, 0.5, 0.6], Math.max(0.5, 0.02 * s), g => { g.moveTo(sL[0], sL[1]); g.lineTo(sR[0], sR[1]); });
                    y += h; w *= 0.8;
                }
                top = y; half = 0.2 * k; flameY = 0.1 * k; glowAt = 0.18 * k;
            } else {
                // A bucket's cylinder, its rim a crown of icicles.
                const r = 0.2 * k, h = 0.34 * k, c0 = pd(0, 0, 0), c1 = pd(0, h, 0), rr = r * s, ry = Math.max(0.6, rr * cam.eye / d * 1.1);
                P.set({ cls: CLS.UP, foot: fy, m: MAT.FROST, size: sz, ang: Math.PI / 2, haze: 0 });
                P.fill(P.vary(FROST, 0.03), g => { g.moveTo(c0[0] - rr, c1[1]); g.lineTo(c0[0] - rr, c0[1]); g.ellipse(c0[0], c0[1], rr, ry, 0, Math.PI, 0, true); g.lineTo(c0[0] + rr, c1[1]); g.closePath(); });
                P.set({ cls: CLS.SIDER, m: MAT.FROST });
                P.fill(P.vary(FROST_SIDE, 0.03), g => g.rect(c0[0] + rr * (seen > 0 ? 0.45 : -1), c1[1], rr * 0.55, c0[1] - c1[1]));
                P.set({ cls: CLS.TOP, m: MAT.FROST });
                P.fill(HOLLOW, g => ell(g, c1[0], c1[1], rr * 0.82, ry * 0.8));
                P.set({ cls: CLS.UP, m: MAT.FROST });
                P.fill(FROST_EDGE, g => { const n = 9; g.moveTo(c1[0] - rr, c1[1]); for (let i = 0; i <= n; i++) { const t = i / n, x = c1[0] - rr + t * rr * 2; g.lineTo(x, c1[1] - (i % 2 ? 0.07 : 0.0) * s * k - ry * Math.sin(t * Math.PI) * 0.6); } g.lineTo(c1[0] + rr, c1[1] + 0.04 * s * k); g.lineTo(c1[0] - rr, c1[1] + 0.04 * s * k); g.closePath(); });
                for (let i = 0; i < 3; i++) { const x = c0[0] + (i - 1) * rr * 0.55 + seen * rr * 0.1; P.line(CLEAR, Math.max(0.5, 0.025 * s), g => { g.moveTo(x, c1[1] + 0.06 * s * k); g.lineTo(x + 0.01 * s, c0[1] - 0.05 * s * k); }); }
                top = h; half = r; flameY = 0.1 * k; glowAt = h * 0.45;
            }
        };
        l.solid = P.solids.length;
        const ext = Math.max(0.5, 0.55 * k) * s;
        l.box = [fx - ext - 2, fy - (0.62 * k) * s - 3, fx + ext + 2, fy + Math.max(2, 0.12 * s)];
        P.solid(z, fx, fy, body, { shadow: 0, reflect: l.box });
        const grp = P.group('lantern' + l.i, { kind: 'lantern', lantern: l.i });
        P.light(grp, { x: l.x, y: 0.55 + 0.25 * k, z, c: CANDLE, I: (l.where === 'point' ? 2.6 : l.where === 'shore' ? 1.7 : 2) * Math.min(k, 1.15), r2: 0.35, out: 0.15 });
        P.hump(fx, fy, (half + 0.25) * s * 1.6, Math.max(1, (half + 0.25) * s * cam.eye / d * 2), 0.16);
        P.hit('lantern', l.box[0] - 4 * cam.u, l.box[1] - 4 * cam.u, l.box[2] + 4 * cam.u, l.box[3] + 3 * cam.u, { group: grp, lantern: l.i });
        l.group = grp;
        l.spot = { x: fx, y: fy, s, flame: cam.pd(l.x, flameY + 0.06 * k, d - 0.02)[1], glow: cam.pd(l.x, glowAt, d)[1], top: cam.pd(l.x, top, d)[1], half: half * s };
    }

    // The spruces we look past, on the bank at either side.
    function nearFirs(P, L) {
        const { cam } = P, up = cam.kind === 'upright', z0 = L.bankD / cam.zm;
        const at = up ? [[-0.36, 1.0, 6.5], [1.34, 1.04, 6]] : [[-0.07, 1.0, 9.5], [1.06, 0.98, 10], [0.975, 1.12, 5.2]];
        for (const [frac, zk, h] of at) { const z = z0 * zk * 0.9; P.add(z, () => fir(P, cam.at(frac, z), z, h, { shadow: 1, snow: 0.7, dark: [0.11, 0.2, 0.2] })); }
    }

    // ---- Everything, far to near -----------------------------------------------------------------
    function compose(P, L, config) {
        const { cam } = P, groups = { cabins: [] };
        P.sky(cam.hor + 4 * cam.u);
        hills(P, L);
        farShore(P, L, groups);
        lake(P, L);
        bank(P, L);
        land(P, L, L.island, 7, groups, null);
        const cabin = config.cabin !== false ? { x: L.point.x + L.point.rx * 0.18, d: L.point.d - L.point.rd * 0.45 } : null;
        land(P, L, L.point, 22, groups, cabin);
        for (const l of L.lanterns) P.add(l.z, () => lantern(P, l));
        nearFirs(P, L);
        P.run();
        P.spots.groups = groups;
    }

    return { compose, CANDLE, bankY };
})();
