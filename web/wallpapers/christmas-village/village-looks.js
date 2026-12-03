// Christmas Village's other looks (SPEC §10.41.8): the same town, the same
// plates and the same light, finished three more ways than with a brush.
//
// The bake (village-bake.js) reads the underpainting's plates and lays a
// first, lit picture; then, where the painted look lays its strokes, a look
// here makes `paint` and its share of every light plate its own way:
//   bricks       the town built of toy bricks: walls in courses, studs on
//                whatever lies flat, slopes stepped, firs of round plates, the
//                ice smooth tiles; bigger bricks nearer, never under 5 px a
//                stud; glass and lamps stay smooth, printed pieces
//   storybook    flat gouache in washes, the paper's grain, pigment pooled at
//                every edge, and a thin warm line that wanders off the shape
//   picturebook  a few inks, printed a little off a bold dark line; the light
//                in bands, the pools of it in rings, the sky a dot screen
// Each still owns its place in every plate (S, A, B, hz, skym), so the hour,
// the lamps and the windows light it as they light the painting. Nothing
// here runs in a frame: it is all once, at bake time, in slices.

const VillageLooks = (() => {
    const { clamp, CLS, footOf, nearest, INKS, BRICKS, SNOWY, studAt, flatAt } = VillageLogic;
    const { MAT, TAU, canvas } = VillagePlates;
    const lying = c => c === CLS.TOP || c === CLS.TOPL || c === CLS.TOPR;

    // A smooth wave field, about -1..1, with features about `wl` px across.
    function waves(R, wl, n = 4) {
        const w = [];
        for (let i = 0; i < n; i++) { const a = R() * TAU, f = TAU / (wl * (0.6 + R() * 0.8)); w.push([Math.cos(a) * f, Math.sin(a) * f, R() * TAU]); }
        return (x, y) => { let s = 0; for (const [a, b, p] of w) s += Math.sin(a * x + b * y + p); return s / Math.sqrt(n); };
    }
    // A blur without ctx.filter (WebKit has none): down and up again.
    function soften(src, f) {
        const w = src.width, h = src.height, small = canvas(w / f, h / f), out = canvas(w, h);
        const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(src, 0, 0, small.width, small.height);
        const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(small, 0, 0, w, h);
        return out;
    }
    const copy = src => { const c = canvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; };
    // Draw `src` onto `dst` only where `mask` is opaque (same size, or scaled to it).
    function through(dst, src, mask) {
        const t = canvas(dst.width, dst.height), g = t.getContext('2d');
        g.drawImage(src, 0, 0, t.width, t.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, 0, 0, t.width, t.height);
        const d = dst.getContext('2d');           // the bake keeps a scale on the light plates' contexts
        d.save(); d.setTransform(1, 0, 0, 1, 0, 0); d.globalAlpha = 1; d.globalCompositeOperation = 'source-over'; d.drawImage(t, 0, 0); d.restore();
    }
    // A tile of grey grain, `size` square, from a function of (x, y) to 0..255.
    function tile(size, fn) {
        const c = canvas(size, size), g = c.getContext('2d'), id = g.createImageData(size, size), d = id.data;
        for (let y = 0, q = 0; y < size; y++) for (let x = 0; x < size; x++, q += 4) { d[q] = d[q + 1] = d[q + 2] = clamp(fn(x, y), 0, 255); d[q + 3] = 255; }
        g.putImageData(id, 0, 0);
        return c;
    }
    // Lay a tile over the whole picture, scaled by s, in a blend.
    function lay(g, t, s, op, alpha, W, H) {
        const p = g.createPattern(t, 'repeat');
        if (s !== 1 && p.setTransform) p.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0]));
        g.save(); g.globalCompositeOperation = op; g.globalAlpha = alpha; g.fillStyle = p; g.fillRect(0, 0, W, H); g.restore();
    }

    // ---- What every look needs ----------------------------------------------------
    // Per picture pixel: the row of its foot (its own row, for the ground; -1
    // for the sky), and the air in front of it (0..255).
    function depths(k) {
        const { T, G, M, HOR, F, air } = k, W = T.pw, H = T.ph, cam = T.cam, ps = T.ps;
        const row = new Float32Array(W * H), t = new Uint8Array(W * H);
        for (let y = 0, i = 0; y < H; y++) {
            for (let x = 0; x < W; x++, i++) {
                const q = i * 4, cls = G[q + 1];
                if (cls === CLS.SELF && M[q + 2] === 0) { row[i] = -1; continue; }
                const r = row[i] = cls === CLS.GROUND ? y : footOf(G[q], cam) * ps, z = r > HOR + 1.5 ? F / (r - HOR) : 400;
                t[i] = 255 * Math.max(G[q + 2] / 255, 1 - Math.exp(-(z - 1) / air));
            }
        }
        // Where the sky shows, at half size, sampled where the light plates were: an edge
        // lit as sky in one and not in the other is a dark fringe (the painting's strokes
        // painted both; here nothing would).
        const hw = T.hw, hh = T.hh, sc = T.skym.getContext('2d'), id = sc.createImageData(hw, hh), d = id.data;
        for (let y = 0, p = 0; y < hh; y++) for (let x = 0; x < hw; x++, p += 4) { d[p] = d[p + 1] = d[p + 2] = row[Math.min(H - 1, y * 2) * W + Math.min(W - 1, x * 2)] < 0 ? 255 : 0; d[p + 3] = 255; }
        sc.putImageData(id, 0, 0);
        return { row, t };
    }

    // The lamps' and windows' pools, laid in small squares (no brush to lay
    // them in strokes) and softened; the picture-book's in rings.
    function* pools(look, k) {
        const { T, P, place, acc, touched, WARM_MAX, U } = k, W = T.pw, H = T.ph;
        const groups = P.groups.filter(g => g.pc);
        if (!groups.length) return;
        const cs = 8, cw = Math.ceil(W / cs), chh = Math.ceil(H / cs), cov = new Uint8Array(cw * chh);
        for (const g of groups) {
            const x0 = Math.floor(g.bx * 2 / cs), y0 = Math.floor(g.by * 2 / cs), x1 = Math.min(cw - 1, Math.ceil((g.bx + g.patch.width) * 2 / cs)), y1 = Math.min(chh - 1, Math.ceil((g.by + g.patch.height) * 2 / cs));
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cov[y * cw + x] = 1;
        }
        const c = 3.5 * U, half = c / 2;
        let rows = 0;
        for (let y = half; y < H; y += c) {
            for (let x = half; x < W; x += c) {
                if (!cov[(y / cs | 0) * cw + (x / cs | 0)]) continue;
                place(x, y, true);
                for (let j = 0; j < touched.length; j++) {
                    const gi = touched[j], gk = gi * 3, grp = P.groups[gi], top = Math.max(acc[gk], acc[gk + 1], acc[gk + 2]);
                    const knee = top > 0 ? (1 - Math.exp(-top)) / top * WARM_MAX / 2 : 0, e0 = acc[gk] * knee, e1 = acc[gk + 1] * knee, e2 = acc[gk + 2] * knee;
                    acc[gk] = acc[gk + 1] = acc[gk + 2] = 0;
                    if (!grp.pc) continue;
                    grp.pc.fillStyle = `rgb(${clamp(e0) * 255 | 0},${clamp(e1) * 255 | 0},${clamp(e2) * 255 | 0})`;
                    grp.pc.fillRect(x - half, y - half, c + 0.6, c + 0.6);
                }
            }
            if (++rows % 12 === 0) yield;
        }
        // Softened, so a pool is a pool and not a mosaic; in the picture-book, then cut into rings.
        const f = Math.max(2, c * 0.8);
        for (const g of groups) {
            const pw = g.patch.width, ph = g.patch.height;
            if (pw < 3 || ph < 3) continue;
            const s = soften(g.patch, Math.min(f, pw / 2, ph / 2)), pc = g.patch.getContext('2d', { willReadFrequently: look === 'picturebook' });
            pc.save(); pc.setTransform(1, 0, 0, 1, 0, 0); pc.globalCompositeOperation = 'copy'; pc.drawImage(s, 0, 0); pc.restore();
            if (look === 'picturebook') {
                const id = pc.getImageData(0, 0, pw, ph), d = id.data;
                for (let i = 0; i < d.length; i += 4) {
                    const v = Math.max(d[i], d[i + 1], d[i + 2]);
                    if (v < 4) continue;
                    const q = v < 22 ? 0 : v < 64 ? 40 : v < 112 ? 84 : 136, m = q / v;
                    d[i] *= m; d[i + 1] *= m; d[i + 2] *= m;
                }
                pc.putImageData(id, 0, 0);
            }
        }
        yield;
    }

    // What the ice shows, kept to where it is bare (the brush's strokes did this for the painting).
    function iceMask(k) {
        const { T, A, G, M } = k, I = T.ice;
        if (!I) return;
        const W = T.pw, H = T.ph, w = I.mask.width, h = I.mask.height, bx = Math.round(I.x * T.ps / 2), by = Math.round(I.y * T.ps / 2);
        const mc = I.mask.getContext('2d'), id = mc.createImageData(w, h), d = id.data;
        for (let my = 0, q = 0; my < h; my++) {
            for (let mx = 0; mx < w; mx++, q += 4) {
                const x = (bx + mx) * 2, y = (by + my) * 2;
                if (x >= W || y >= H) continue;
                const i = (y * W + x) * 4;
                if (G[i + 1] !== CLS.GROUND || M[i + 2] / 20 !== MAT.ICE) continue;
                d[q + 3] = 255 * (1 - clamp((A[i] - 100) / 120) * 0.85) * 0.8;
            }
        }
        mc.putImageData(id, 0, 0);
    }

    // A box blur of a w×h array, r each way, twice (near enough a Gaussian).
    function blur(a, w, h, r) {
        const t = new Float32Array(a.length), n = 2 * r + 1;
        for (let pass = 0; pass < 2; pass++) {
            for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
            for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
        }
        return a;
    }
    // Flat colour shows every facet the hill was drawn in, and the brush is
    // not there to hide them: the light on whatever lies (the ground, the
    // hill, snow on a roof) is blended with its neighbours that also lie, and
    // nothing else, so a hill is round and a wall keeps its edge.
    function* roundLight(k, D, r) {
        const { T, G } = k, W = T.pw, H = T.ph, hw = T.hw, hh = T.hh, { row } = D;
        const L = new Float32Array(hw * hh);
        for (let y = 0, p = 0; y < hh; y++) for (let x = 0; x < hw; x++, p++) { const i = Math.min(H - 1, y * 2) * W + Math.min(W - 1, x * 2), c = G[i * 4 + 1]; L[p] = row[i] >= 0 && (c === CLS.GROUND || lying(c)) ? 1 : 0; }
        const den = blur(L.slice(), hw, hh, r);
        for (const n of ['S', 'A', 'B']) {
            const c = T[n].getContext('2d', { willReadFrequently: true }), id = c.getImageData(0, 0, hw, hh), d = id.data, num = new Float32Array(hw * hh);
            for (let p = 0; p < num.length; p++) num[p] = d[p * 4] * L[p];
            blur(num, hw, hh, r);
            for (let p = 0; p < num.length; p++) if (L[p] && den[p] > 0.01) d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = num[p] / den[p];
            c.putImageData(id, 0, 0);
            yield;
        }
    }

    // ---- The line (storybook, picture-book) ----------------------------------------
    // Where one thing meets another, on the nearer one's side: strongest where
    // something stands against what is behind it, weaker where a material or
    // a face changes, faint for a change of colour, and fading with the air.
    // Returns each pixel's strength and its weight (1 fine, 2 middle, 3 bold).
    function* edges(k, D) {
        const { T, A, G, M, U, HOR, F } = k, W = T.pw, H = T.ph, { row, t } = D;
        const E = new Float32Array(W * H), Wd = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
                const i = y * W + x;
                for (let n = 0; n < 2; n++) {
                    const j = n ? (y + 1 < H ? i + W : -1) : (x + 1 < W ? i + 1 : -1);
                    if (j < 0) continue;
                    const ri = row[i], rj = row[j];
                    if (ri < 0 && rj < 0) continue;
                    let s = 0, o = i, sil = false;
                    if (ri < 0 || rj < 0) { s = 1; o = ri < 0 ? j : i; sil = true; }
                    else {
                        const qi = i * 4, qj = j * 4, ci = G[qi + 1], cj = G[qj + 1], gi = ci === CLS.GROUND, gj = cj === CLS.GROUND;
                        if (!(gi && gj) && Math.abs(ri - rj) > 1.5 * U + 0.03 * (Math.max(ri, rj) - HOR)) { s = 1; o = ri > rj ? i : j; sil = true; }
                        else {
                            const dc = Math.abs(A[qi] - A[qj]) + Math.abs(A[qi + 1] - A[qj + 1]) + Math.abs(A[qi + 2] - A[qj + 2]);
                            if (M[qi + 2] !== M[qj + 2]) s = 0.75; else if (ci !== cj && !(lying(ci) && lying(cj))) s = 0.6;
                            // A change of colour within one lying surface (the hill's worn runs, a lane) is seldom a line.
                            const tol = ci === cj && lying(ci) && M[qi + 2] === M[qj + 2] ? 130 : 60;
                            if (dc > tol) s = Math.max(s, Math.min(0.7, 0.3 + (dc - tol) / 200));
                            if (gi && gj) s *= 0.45;
                            // A window is a touch of light from up here: only the near ones are drawn round.
                            if (ci === CLS.SELF || cj === CLS.SELF) s *= 0.5 * clamp(2.2 - F / Math.max(1, Math.max(ri, rj) - HOR));
                            if (s < 0.25) continue;
                        }
                    }
                    s *= (1 - t[o] / 255) ** 1.6;
                    if (s < 0.06 || s <= E[o]) continue;
                    const z = row[o] > HOR + 1 ? F / (row[o] - HOR) : 400;
                    E[o] = s; Wd[o] = sil ? (z < 1.8 ? 3 : 2) : (z < 1.8 ? 2 : 1);
                }
            }
            if (y % 40 === 39) yield;
        }
        return { E, Wd };
    }
    // The line itself, as a canvas: each weight laid at a pixel, thickened,
    // and softened a little. `wob` moves where each pixel of it lands (the
    // storybook's hand); `press` says how hard the pen pressed there.
    function* ink(k, L, widths, rgb, wob, press) {
        const { T } = k, W = T.pw, H = T.ph, { E, Wd } = L;
        const out = canvas(W, H), oc = out.getContext('2d'), mask = canvas(W, H), mg = mask.getContext('2d');
        for (let c = 1; c <= 3; c++) {
            const id = mg.createImageData(W, H), d = id.data;
            let any = false;
            for (let i = 0; i < E.length; i++) {
                if (Wd[i] !== c) continue;
                let x = i % W, y = (i / W) | 0;
                const a = E[i] * (press ? press(x, y) : 1);
                if (a < 0.04) continue;
                if (wob) { x = Math.round(x + wob[0](x, y)); y = Math.round(y + wob[1](x, y)); if (x < 0 || y < 0 || x >= W || y >= H) continue; }
                const q = (y * W + x) * 4, v = Math.min(255, a * 255);
                if (v <= d[q + 3]) continue;
                d[q] = rgb[0]; d[q + 1] = rgb[1]; d[q + 2] = rgb[2]; d[q + 3] = v; any = true;
            }
            yield;
            if (!any) continue;
            mg.putImageData(id, 0, 0);
            const n = Math.max(1, Math.round(widths[c - 1])), lo = -Math.floor((n - 1) / 2), hi = Math.ceil((n - 1) / 2), r2 = ((n - 1) / 2 + 0.35) ** 2;
            for (let dy = lo; dy <= hi; dy++) for (let dx = lo; dx <= hi; dx++) if (n < 3 || dx * dx + dy * dy <= r2) oc.drawImage(mask, dx, dy);
            yield;
        }
        return soften(out, 1.35);
    }

    // ---- Storybook and picture-book ---------------------------------------------------
    function* drawn(look, k, D) {
        const { T, A, G, M, U, R, HOR } = k, W = T.pw, H = T.ph, hw = T.hw, hh = T.hh, { row, t } = D;
        const pc = T.paint.getContext('2d'), book = look === 'storybook';
        const L = yield* edges(k, D);
        yield* roundLight(k, D, Math.max(2, Math.round(3 * U)));
        T.progress = 0.3; T.pass = 1;
        if (book) {
            // Washes: a slow wander of value, as gouache dries unevenly.
            const wash = tile(256, (x, y) => { let s = 0; for (const [a, b, p] of [[1, 0, 0.3], [0, 1, 1.9], [1, 1, 4.1], [2, -1, 2.2], [-1, 3, 0.7]]) s += Math.sin(TAU * (a * x + b * y) / 256 + p); return 128 + 13 * s; });
            lay(pc, wash, 3.2 * U, 'soft-light', 1, W, H);
            lay(pc, wash, 1.1 * U, 'soft-light', 0.6, W, H);
            // The brush that laid it: short streaks, mostly level, lighter and darker.
            const streaks = canvas(256, 256), sg = streaks.getContext('2d');
            sg.fillStyle = 'rgb(128,128,128)'; sg.fillRect(0, 0, 256, 256); sg.lineCap = 'round';
            for (let i = 0; i < 900; i++) {
                const x = R() * 256, y = R() * 256, l = 6 + R() * 22, a = (R() - 0.5) * 0.5, v = R() < 0.5 ? 150 + R() * 40 : 80 + R() * 30;
                sg.strokeStyle = `rgba(${v},${v},${v},0.35)`; sg.lineWidth = 1 + R() * 2.5;
                for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { sg.beginPath(); sg.moveTo(x + ox, y + oy); sg.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); sg.stroke(); }
            }
            lay(pc, streaks, Math.max(1, U), 'soft-light', 0.45, W, H);
            yield;
            // The line, a warm brown, wandering off the shape and lifting now and then.
            const wl = 46 * U, wx = waves(R, wl), wy = waves(R, wl), pr = waves(R, 30 * U), lift = waves(R, 13 * U);
            const lines = yield* ink(k, L, [1.2 * U, 1.5 * U, 2.0 * U], [64, 38, 22],
                [(x, y) => wx(x, y) * 1.3 * U, (x, y) => wy(x, y) * 1.3 * U],
                (x, y) => (lift(x, y) > 1.55 ? 0.15 : 1) * clamp(0.72 + 0.28 * pr(x, y), 0.35, 1));
            // Pigment pools at the edge of a wash: a soft darker rim inside every line.
            const rim = soften(lines, Math.max(2, 4 * U));
            pc.save(); pc.globalCompositeOperation = 'multiply'; pc.globalAlpha = 0.5; pc.drawImage(rim, 0, 0); pc.restore();
            yield;
            // The paper's tooth, then the line over it.
            const grain = tile(160, () => 128 + (R() - 0.5) * 70);
            lay(pc, grain, Math.max(1, U), 'overlay', 0.16, W, H);
            pc.globalAlpha = 0.95; pc.drawImage(lines, 0, 0); pc.globalAlpha = 1;
            T.strokes = L.E.reduce((n, e) => n + (e > 0), 0);
        } else {
            // A few inks: every colour to the nearest (snow and ice only to the
            // blues), the air in four steps, and the sky printed through a dot screen.
            const cache = new Map(), flat = canvas(W, H), fg = flat.getContext('2d'), id = fg.createImageData(W, H), d = id.data;
            const per = 5.5 * U;
            for (let y = 0, i = 0; y < H; y++) {
                for (let x = 0; x < W; x++, i++) {
                    const q = i * 4;
                    if (row[i] < 0) {
                        const u = (x + y) / per, v = (x - y) / per, du = u - Math.round(u), dv = v - Math.round(v), dist = Math.sqrt(du * du + dv * dv), r = 0.2 + 0.16 * y / HOR;
                        const val = 255 - 30 * clamp((r - dist) * per / 1.2 + 0.5);
                        d[q] = d[q + 1] = d[q + 2] = val; d[q + 3] = 255; continue;
                    }
                    const m = M[q + 2] / 20, snow = m === MAT.SNOW || m === MAT.ICE || m === MAT.FROST ? SNOWY.inks : 0;
                    const key = (A[q] >> 3) << 11 | (A[q + 1] >> 3) << 6 | (A[q + 2] >> 3) << 1 | (snow ? 1 : 0);
                    let c = cache.get(key);
                    if (!c) { c = nearest([A[q] / 255, A[q + 1] / 255, A[q + 2] / 255], INKS, snow); cache.set(key, c); }
                    const k4 = 1 - Math.round(t[i] / 255 * 4) / 4;
                    d[q] = c[0] * k4 * 255; d[q + 1] = c[1] * k4 * 255; d[q + 2] = c[2] * k4 * 255; d[q + 3] = 255;
                }
                if (y % 60 === 59) yield;
            }
            fg.putImageData(id, 0, 0);
            // Printed a little off the line.
            pc.globalCompositeOperation = 'copy'; pc.drawImage(flat, 0, 0); pc.globalCompositeOperation = 'source-over';
            pc.drawImage(flat, Math.round(1.3 * U), Math.round(1 * U));
            yield;
            // The air in the same four steps, and the light in bands.
            {
                const hc = T.hz.getContext('2d'), hd = hc.createImageData(hw, hh), q = hd.data;
                for (let y = 0, p = 0; y < hh; y++) for (let x = 0; x < hw; x++, p += 4) { const i = Math.min(H - 1, y * 2) * W + Math.min(W - 1, x * 2), v = row[i] < 0 ? 0 : Math.round(t[i] / 255 * 4) / 4 * 255; q[p] = q[p + 1] = q[p + 2] = v; q[p + 3] = 255; }
                hc.putImageData(hd, 0, 0);
            }
            for (const n of ['S', 'A', 'B']) {
                // Softened first, so the bands' edges are curves and not the plate's pixels.
                const c = T[n].getContext('2d', { willReadFrequently: true }), sm = soften(T[n], 2.5);
                c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.drawImage(sm, 0, 0); c.restore();
                const id2 = c.getImageData(0, 0, hw, hh), q = id2.data;
                for (let p = 0; p < q.length; p += 4) q[p] = q[p + 1] = q[p + 2] = Math.min(255, Math.round(q[p] / 255 * 4 + 0.15) / 4 * 255);
                c.putImageData(id2, 0, 0);
                yield;
            }
            const grain = tile(128, () => 128 + (R() - 0.5) * 40);
            lay(pc, grain, 1, 'overlay', 0.1, W, H);
            const lines = yield* ink(k, L, [1.3 * U, 2.1 * U, 3.0 * U], [26, 22, 42], null, null);
            pc.drawImage(lines, 0, 0);
            T.strokes = L.E.reduce((n, e) => n + (e > 0), 0);
        }
        T.progress = 0.8;
    }

    // ---- Toy bricks ---------------------------------------------------------------------
    function* bricks(k, D) {
        const { T, P, place, U, HOR, F, lg, hzc, skc, grey, G } = k, W = T.pw, H = T.ph, cam = T.cam, { row } = D;
        const pc = T.paint.getContext('2d');
        // The underpainting's glass and lamps go back over the bricks at the end: printed pieces.
        const keep = { paint: copy(T.paint), S: copy(T.S), A: copy(T.A), B: copy(T.B), hz: copy(T.hz) };
        // Which size of stud each standing pixel is built in (-1: not standing).
        const levels = [], lvl = new Int8Array(W * H).fill(-1), span = [];
        for (let i = 0; i < 8; i++) { levels.push(5 * 1.25 ** i * U); span.push([1e9, -1]); }
        for (let y = 0, i = 0; y < H; y++) {
            for (let x = 0; x < W; x++, i++) {
                const r = row[i];
                if (r < 0) continue;
                const cls = G[i * 4 + 1];
                if (cls === CLS.GROUND) continue;
                if (cls === CLS.SELF) continue;
                const z = r > HOR + 1.5 ? F / (r - HOR) : 400, s = studAt(cam, z), li = Math.round(Math.log(s / 5) / Math.log(1.25));
                lvl[i] = li; if (y < span[li][0]) span[li][0] = y; if (y > span[li][1]) span[li][1] = y;
            }
            if (y % 120 === 119) yield;
        }
        // Colours: the box's nearest, thinned by the air; and the lighter and darker of each, for edges.
        const shades = new Map();
        const shade = (p) => {
            const snow = p.m === MAT.SNOW || p.m === MAT.FROST || p.m === MAT.ICE ? SNOWY.bricks : 0, c = nearest([p.r, p.g, p.b], BRICKS, snow), a = 1 - Math.round(p.t * 24) / 24, key = BRICKS.indexOf(c) * 32 + Math.round(p.t * 24);
            let s = shades.get(key);
            if (!s) {
                const f = (k, add = 0) => `rgb(${clamp((c[0] * k + add) * a) * 255 | 0},${clamp((c[1] * k + add) * a) * 255 | 0},${clamp((c[2] * k + add) * a) * 255 | 0})`;
                s = { c: f(1), hi: f(1.12, 0.07), lo: f(0.7), dk: f(0.5) };
                shades.set(key, s);
            }
            return s;
        };
        // Its share of every light plate: one value per brick, so a brick is lit as one piece.
        // Snapped to the plates' own pixels: a plate pixel half covered by a brick would be
        // half sky, and a sky with no other light is a dark fringe.
        const plates = (p, x0, y0, w0, h0) => {
            const x = Math.round(x0 / 2) * 2, y = Math.round(y0 / 2) * 2, w = Math.round((x0 + w0) / 2) * 2 - x, h = Math.round((y0 + h0) / 2) * 2 - y;
            if (w <= 0 || h <= 0) return;
            lg[0].fillStyle = grey(p.S); lg[0].fillRect(x, y, w, h);
            lg[1].fillStyle = grey(p.A); lg[1].fillRect(x, y, w, h);
            lg[2].fillStyle = grey(p.B); lg[2].fillRect(x, y, w, h);
            hzc.fillStyle = grey(p.t); hzc.fillRect(x, y, w, h);
            skc.fillStyle = '#000'; skc.fillRect(x, y, w, h);
        };
        // A stud: its side in shadow, its top catching the light.
        const stud = (s, cx, cy, rx, ry, h) => {
            pc.fillStyle = s.lo; pc.beginPath(); pc.ellipse(cx, cy, rx, ry, 0, 0, TAU); pc.rect(cx - rx, cy - h, rx * 2, h); pc.fill();
            pc.fillStyle = s.hi; pc.beginPath(); pc.ellipse(cx, cy - h, rx, ry, 0, 0, TAU); pc.fill();
            if (rx > 3) { pc.fillStyle = 'rgba(255,255,255,0.35)'; pc.beginPath(); pc.ellipse(cx - rx * 0.35, cy - h - ry * 0.25, rx * 0.28, ry * 0.3, 0, 0, TAU); pc.fill(); }
        };
        let n = 0;
        // The ground: a baseplate in perspective, a row of studs at a time, far to near.
        {
            const rows = [];
            for (let y = H; y > HOR + 1;) { const z = F / (y - HOR), sp = studAt(cam, z) * U, sq = flatAt(cam, z), rh = Math.max(2.5 * U, sp * sq); rows.push([y - rh, rh, sp, sq]); y -= rh; }
            rows.reverse();
            let done = 0;
            for (const [y0, rh, sp, sq] of rows) {
                const cy = y0 + rh / 2, first = Math.floor(-W / 2 / sp) - 1, last = Math.ceil(W / 2 / sp);
                for (let gx = first; gx <= last; gx++) {
                    const x0 = W / 2 + gx * sp, cx = x0 + sp / 2;
                    if (cx < -sp || cx > W + sp) continue;
                    const p = place(cx, cy, false);
                    if (!p.ground) continue;
                    const s = shade(p);
                    pc.fillStyle = s.c; pc.fillRect(x0, y0, sp + 0.5, rh + 0.5);
                    plates(p, x0, y0, sp, rh);
                    if (p.m === MAT.ICE) {        // smooth tiles: a seam, and the gloss along the top
                        pc.fillStyle = s.lo; if (gx % 2 === 0) pc.fillRect(x0, y0, Math.max(0.6, 0.06 * sp), rh);
                        pc.fillStyle = s.hi; pc.fillRect(x0, y0, sp, Math.max(0.5, rh * 0.12));
                    } else if (rh > 1.6) {
                        const rx = 0.3 * sp, ry = Math.max(0.5, rx * sq), h = Math.max(0.6, 0.22 * sp * Math.sqrt(1 - sq * sq));
                        stud(s, cx, cy + Math.min(h * 0.5, rh * 0.3), rx, ry, Math.min(h, rh * 0.9));
                    }
                    n++;
                }
                if (++done % 6 === 0) { T.progress = 0.1 + 0.25 * done / rows.length; yield; }
            }
        }
        T.pass = 1;
        // What stands, in bricks by the size of its studs, far (small) to near
        // (large), so a nearer brick laps a farther one's edge.
        const SX = [0.5, 0.22, 0.78, 0.22, 0.78], SY = [0.5, 0.26, 0.26, 0.74, 0.74];
        for (let li = 0; li < levels.length; li++) {
            const [ya, yb] = span[li];
            if (yb < 0) continue;
            const sp = levels[li], ch = sp * 0.6, cells = [];
            for (let gy = Math.floor(ya / ch) - 1; gy * ch <= yb + ch; gy++) {
                const y0 = gy * ch;
                for (let gx = -1; gx * sp < W; gx++) {
                    const x0 = gx * sp;
                    let hits = 0, ax = 0, ay = 0;
                    for (let s = 0; s < 5; s++) {
                        const x = Math.round(x0 + SX[s] * sp), y = Math.round(y0 + SY[s] * ch);
                        if (x < 0 || y < 0 || x >= W || y >= H) continue;
                        if (lvl[y * W + x] === li && !hits++) { ax = x; ay = y; }
                    }
                    if (hits < 2) continue;
                    const p = place(ax, ay, false);       // the very pixel that qualified: a pixel off, on a ridge, is sky
                    if (p.sky || p.ground) continue;
                    cells.push({ x0, y0, gx, gy, s: shade(p), cls: p.cls, m: p.m });
                    const fir = p.m === MAT.FIR;
                    pc.fillStyle = fir ? shade(p).dk : shade(p).c; pc.fillRect(x0, y0, sp + 0.5, ch + 0.5);
                    plates(p, x0, y0, sp, ch);
                }
                if (gy % 10 === 0) yield;
            }
            // Then what makes them bricks: seams, edges, studs, round plates.
            const lw = Math.max(0.6, 0.07 * sp);
            for (const c of cells) {
                const { x0, y0, gx, gy, s, cls, m } = c, course = Math.floor(gy / 2), upper = ((gy % 2) + 2) % 2 === 0;
                if (m === MAT.FIR) {
                    if (upper) { pc.fillStyle = s.c; pc.beginPath(); pc.ellipse(x0 + sp / 2, y0 + ch, sp * 0.5, ch * 0.92, 0, 0, TAU); pc.fill(); pc.fillStyle = s.hi; pc.beginPath(); pc.ellipse(x0 + sp * 0.4, y0 + ch * 0.62, sp * 0.22, ch * 0.3, 0, 0, TAU); pc.fill(); }
                } else if (cls === CLS.TOP) {
                    stud(s, x0 + sp / 2, y0 + ch * 0.62, sp * 0.3, sp * 0.16, sp * 0.18);
                } else {
                    const slope = cls === CLS.TOPL || cls === CLS.TOPR, len = slope ? 4 : 2 + (((course * 7) >> 1) & 1);
                    if (upper) { pc.fillStyle = s.hi; pc.fillRect(x0, y0, sp + 0.5, lw * (slope ? 1.6 : 1)); }
                    else { pc.fillStyle = s.lo; pc.fillRect(x0, y0 + ch - lw, sp + 0.5, lw); }
                    if ((((gx + (course % 2) * (len >> 1)) % len) + len) % len === 0) { pc.fillStyle = s.lo; pc.fillRect(x0, y0, lw, ch + 0.5); }
                }
                n++;
            }
            T.progress = 0.35 + 0.45 * (li + 1) / levels.length;
            yield;
        }
        // Glass and lamps are smooth printed pieces: the underpainting's, put back
        // where the emit plate (what is lit from within, still showing) says.
        const glass = P.emit.canvas;
        through(T.paint, keep.paint, glass);
        for (const nm of ['S', 'A', 'B', 'hz']) through(T[nm], keep[nm], glass);
        T.strokes = n;
    }

    // ---- The look's whole finish, in place of the brush's six passes --------------------
    function* finish(look, k) {
        const D = depths(k);
        k.T.progress = 0.06;
        yield;
        yield* pools(look, k);
        if (look === 'bricks') yield* bricks(k, D); else yield* drawn(look, k, D);
        iceMask(k);
        k.T.pass = 6; k.T.progress = 0.96;
        yield;
    }

    return { finish };
})();
