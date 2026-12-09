// Aurora Cabin (SPEC §10.53): the painting. Lone Tree's method (§10.48.2),
// itself Christmas Village's (§10.41): every shape is filled at once into
// plates that hold one light each, then brushed broad to fine, each stroke
// taking the colour under its middle and running along the form until that
// colour changes (LoneArt.brush). The plates:
//   amb    the sky's and the moon's light: cool, everything;
//   warm   the lamps in the cabin: its windows, their pools on the snow;
//   deco   the decorations' lights: string lights, the lit spruce, the lantern;
//   sky    how much of the aurora's light falls on a surface (snow facing
//          the sky most), painted small and tinted green at composite.
// Black in a plate is "this light doesn't reach here", so a nearer shape
// blocks what is behind it. A frame adds the plates at their levels.
//
// Four layers, far to near: sky (gradient, stars, moon), hills (the far
// peaks, wooded hills and the open ridge the reindeer walk), land (the lake,
// the woods, the cabin and its knoll, the meadow) and near (a drift with a
// wind-carved cornice and a big spruce at the side).

const CabinArt = (() => {
    const C = CabinLogic, { TAU, clamp, mix, smooth, rng } = C;
    const { canvas, css, lerp, scale, paintFir, farFir, moonDisc } = LoneArt;
    const BLACK = 'rgb(0,0,0)', WHITE = [255, 255, 255];
    const grey = v => css([255 * v, 255 * v, 255 * v]);

    // ---- The looks ---------------------------------------------------------------------------
    // Colours for the hour. Night is the picture; the blue hour and a grey
    // snowy day are the same painting under other light. Never rose.
    const LOOKS = {
        night: {
            sky: [[3, 7, 20], [8, 18, 40], [20, 38, 62]], band: null, haze: [22, 38, 60], vis: 1500,
            snow: [44, 58, 88], snowLit: [84, 102, 138], shadow: [18, 26, 52], green: [7, 14, 16], greenLit: [18, 30, 33], trunk: [16, 13, 12],
            log: [30, 23, 20], logLit: [54, 44, 39], chink: [62, 66, 78], stone: [40, 41, 46], stoneLit: [70, 71, 78], ice: [12, 22, 40], iceA: 0.66,
            birch: [128, 134, 146], stars: 1, moon: 1, flake: [196, 210, 236], flakeA: 0.42, smoke: [70, 80, 98], cloud: null,
        },
        dusk: {
            sky: [[12, 24, 70], [32, 60, 126], [92, 116, 168]], band: [186, 158, 116], haze: [62, 86, 138], vis: 900,
            snow: [92, 114, 166], snowLit: [136, 158, 208], shadow: [42, 56, 108], green: [12, 22, 28], greenLit: [28, 44, 52], trunk: [32, 26, 24],
            log: [48, 38, 34], logLit: [76, 62, 56], chink: [96, 102, 124], stone: [64, 66, 80], stoneLit: [94, 96, 112], ice: [36, 54, 100], iceA: 0.62,
            birch: [160, 168, 190], stars: 0.3, moon: 0.6, flake: [214, 224, 246], flakeA: 0.45, smoke: [104, 116, 148], cloud: null,
        },
        day: {
            sky: [[144, 152, 166], [168, 175, 186], [190, 195, 204]], band: null, haze: [170, 177, 189], vis: 420,
            snow: [198, 204, 216], snowLit: [230, 234, 241], shadow: [144, 156, 180], green: [24, 38, 34], greenLit: [44, 62, 56], trunk: [50, 41, 36],
            log: [86, 67, 54], logLit: [112, 90, 72], chink: [168, 166, 160], stone: [116, 114, 112], stoneLit: [146, 144, 142], ice: [150, 162, 180], iceA: 0.82,
            birch: [214, 214, 210], stars: 0, moon: 0, flake: [246, 248, 252], flakeA: 0.7, smoke: [148, 148, 154], cloud: [196, 200, 208],
        },
    };
    const haze = (look, z) => 1 - Math.exp(-z / look.vis);

    // ---- Plates ------------------------------------------------------------------------------
    // A layer with its plates: amb over the whole box, warm and deco over
    // a smaller box (where the cabin's lights reach), sky at a quarter size.
    function makeLayer(name, box, ps, lightBox, o = {}) {
        const L = LoneArt.makeLayer(name, 0, box, ps, lightBox);
        if (L.gW && o.deco) {
            L.decoU = canvas(L.ww * ps, L.wh * ps);
            L.gD = L.decoU.getContext('2d');
            L.gD.setTransform(ps, 0, 0, ps, -L.wx0 * ps, -L.wy0 * ps);
        }
        if (o.sky) {
            const k = ps * 0.25;
            L.skyU = canvas(L.w * k, L.h * k);
            L.gS = L.skyU.getContext('2d');
            L.gS.setTransform(k, 0, 0, k, -L.x0 * k, -L.y0 * k);
        }
        return L;
    }
    // Fill a shape into every plate: amb its colour, the others theirs or black
    // (null: leave that plate as it is, the light lying over the shape).
    function fill(L, path, amb, warm = BLACK, deco = BLACK, sky = BLACK) {
        L.gA.fillStyle = amb; L.gA.fill(path);
        if (L.gW && warm !== null) { L.gW.fillStyle = warm; L.gW.fill(path); }
        if (L.gD && deco !== null) { L.gD.fillStyle = deco; L.gD.fill(path); }
        if (L.gS && sky !== null) { L.gS.fillStyle = sky; L.gS.fill(path); }
    }
    const poly = pts => { const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p; };
    const ellipse = (x, y, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(x, y, Math.max(0.3, rx), Math.max(0.3, ry), rot, 0, TAU); return p; };
    const lin = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; };

    // ---- The picture -------------------------------------------------------------------------
    // Paint every layer's underpainting. o: { look, ps, moon (bool), phase,
    // decor (Set), festive ('eve' | 'day' | null), morning (the roof's
    // tracks), masks: [{ z, g }] (visitors' paths: whatever stands nearer is
    // filled white into each, at half size) }.
    function underpaint(cam, lay, o) {
        const look = LOOKS[o.look] || LOOKS.night, ps = o.ps, W = cam.W, H = cam.H;
        const margin = name => Math.ceil(PAN[name] * W * 0.5) + 2;
        const ctx = { cam, lay, look, o, moonSide: lay.moon.u < 0.5 ? -1 : 1, decor: o.decor || new Set(), masks: o.masks || [] };
        // The skyline: the highest of the ridge and the far hills, across.
        const ms = margin('sky');
        const sky = makeLayer('sky', { x0: -ms, y0: 0, x1: W + ms, y1: H }, ps, null);
        paintSky(sky, ctx);
        const mh = margin('hills');
        const hills = makeLayer('hills', { x0: -mh, y0: 0, x1: W + mh, y1: cam.hY + 12 }, ps, null, { sky: true });
        paintHills(hills, ctx);
        // The cabin's lights reach a box round it, its pools and the lit spruce.
        const box = lightBox(ctx);
        const ml = margin('land');
        const land = makeLayer('land', { x0: -ml, y0: Math.floor(cam.hY - cam.Hu * 0.62), x1: W + ml, y1: H }, ps, box, { deco: true, sky: true });
        paintLand(land, ctx);
        const mn = margin('near');
        const near = makeLayer('near', { x0: -mn, y0: Math.floor(H * 0.55), x1: W + mn, y1: H }, ps, null, { sky: true });
        paintNear(near, ctx);
        return { layers: { sky, hills, land, near }, box, lakeTop: ctx.lakeTop, skyTop: ctx.skyTop };
    }
    // How far each layer pans as Android's pages swipe (× the width per unit of scroll).
    const PAN = { sky: 0.004, hills: 0.008, land: 0.015, near: 0.04 };

    // The box the cabin's lights reach: the cabin, its pools, the lit spruce.
    function lightBox({ cam, lay }) {
        const cab = cam.cabin, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        const add = (x, y, z) => { const [px, py] = C.project(cam, x, y, z); b.x0 = Math.min(b.x0, px); b.x1 = Math.max(b.x1, px); b.y0 = Math.min(b.y0, py); b.y1 = Math.max(b.y1, py); };
        for (const u of [-6, cab.L + 6]) for (const v of [-9, cab.D + 1]) for (const h of [-1, C.cabinRidge(cab) + 1.5]) { const q = C.cabinPoint(cab, u, v, h); add(q.x, q.y, Math.max(3, q.z)); }
        add(lay.tree.x - 4, lay.tree.y, lay.tree.z - 4); add(lay.tree.x + 3, lay.tree.y + 4, lay.tree.z);
        for (const w of lay.ops.windows) for (const q of C.windowPool(cam, cab, w).panes) for (const p of q) add(p.x, p.y, p.z);
        return { x0: b.x0 - 90, y0: b.y0 - 20, x1: b.x1 + 90, y1: Math.min(cam.H, b.y1 + 90) };
    }
    // Fill a visitor-hiding silhouette into every path's mask it stands in front of.
    function occlude(ctx, z, fn) {
        for (const m of ctx.masks) if (z < m.z) { m.g.save(); m.g.fillStyle = '#fff'; m.g.strokeStyle = '#fff'; fn(m.g); m.g.restore(); }
    }

    // ---- The sky -----------------------------------------------------------------------------
    function paintSky(L, { cam, lay, look, o }) {
        const g = L.gA, W = cam.W, R = rng(lay.seed * 31 + 7), x0 = L.x0, x1 = L.x0 + L.w, bot = L.y0 + L.h, hY = cam.hY;
        g.fillStyle = lin(g, 0, 0, 0, hY, [[0, css(look.sky[0])], [0.55, css(look.sky[1])], [1, css(look.sky[2])]]);
        g.fillRect(x0, 0, x1 - x0, hY);
        // Below the horizon only the ice shows it: the sky mirrored, darker.
        g.fillStyle = lin(g, 0, hY, 0, bot, [[0, css(scale(look.sky[2], 0.7))], [0.3, css(scale(look.sky[1], 0.6))], [1, css(scale(look.sky[0], 0.6))]]);
        g.fillRect(x0, hY, x1 - x0, bot - hY);
        if (look.band) {
            // The last of the day low in the south-west, behind us: only its
            // reflected glow low on the northern sky, amber, never rose.
            g.fillStyle = lin(g, 0, hY - cam.Hu * 0.2, 0, hY, [[0, css(look.band, 0)], [1, css(look.band, 0.45)]]);
            g.fillRect(x0, hY - cam.Hu * 0.2, x1 - x0, cam.Hu * 0.2 + 4);
        }
        if (look.stars > 0) {
            // Stars, the Milky Way's faint band across, fewer toward the hills.
            const n = Math.round(W * hY / 700 * look.stars);
            for (let i = 0; i < n; i++) {
                const x = x0 + R() * (x1 - x0), y = Math.pow(R(), 1.3) * hY * 0.92, m = Math.pow(R(), 3.2);
                const a = look.stars * (0.2 + 0.8 * m) * (1 - y / hY * 0.75);
                g.fillStyle = css(lerp([196, 212, 255], [255, 238, 210], R()), a);
                g.beginPath(); g.arc(x, y, 0.35 + m * 1.05, 0, TAU); g.fill();
            }
            for (let i = 0; i < 26; i++) {
                const t = R(), x = mix(x0 - W * 0.1, x1 + W * 0.1, t), y = hY * (0.05 + 0.5 * t) + (R() - 0.5) * hY * 0.12, r = W * (0.04 + R() * 0.06);
                const gr = g.createRadialGradient(x, y, 0, x, y, r);
                gr.addColorStop(0, css([150, 165, 200], 0.035 * look.stars)); gr.addColorStop(1, css([150, 165, 200], 0));
                g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
            }
        }
        if (o.moon && look.moon > 0) {
            const mx = lay.moon.u * W, my = lay.moon.v * cam.Hu, mr = Math.max(5, cam.Hu * 0.017);
            const halo = g.createRadialGradient(mx, my, 0, mx, my, mr * 12);
            halo.addColorStop(0, css([168, 184, 222], 0.28 * look.moon)); halo.addColorStop(0.3, css([118, 138, 190], 0.08 * look.moon)); halo.addColorStop(1, css([90, 110, 170], 0));
            g.fillStyle = halo; g.fillRect(mx - mr * 12, my - mr * 12, mr * 24, mr * 24);
            moonDisc(g, mx, my, mr, o.phase ?? 0.5, look.moon);
        }
        if (look.cloud) {
            // A grey snowy day: low cloud in long soft banks, lighter toward the horizon.
            for (let i = 0; i < 14; i++) {
                const cx = x0 + R() * (x1 - x0), cy = hY * (0.08 + R() * 0.7), rx = W * (0.25 + R() * 0.3), ry = rx * (0.08 + R() * 0.06);
                const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
                gr.addColorStop(0, css(lerp(look.cloud, look.sky[R() < 0.5 ? 0 : 2], R() * 0.5), 0.18)); gr.addColorStop(1, css(look.cloud, 0));
                g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.translate(-cx, -cy); g.fillStyle = gr; g.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); g.restore();
            }
        }
    }

    // ---- The hills ---------------------------------------------------------------------------
    // The far peaks (a high range, a nearer one), wooded hills behind the
    // cabin, and the open ridge across the left, its crest the skyline
    // there: snow scoured by the wind, a cornice on its lip, a few rocks,
    // its top catching the aurora from behind.
    function paintHills(L, ctx) {
        const { cam, lay, look } = ctx, g = L.gA, gS = L.gS, W = cam.W, Hu = cam.Hu, hY = cam.hY, x0 = L.x0, x1 = L.x0 + L.w, bot = L.y0 + L.h;
        // The far ranges: snow-covered peaks in the moonlight, two ranks, the
        // farther hazier. Each is modelled from a height field (ridged noise
        // stretched downslope, so gullies and spurs run from the crests),
        // lit on the faces toward the moon, the crests and the spurs catching
        // the light; above the treeline, rock in broken bands across the
        // steep faces and in the scoured gullies, snowfields smooth in the
        // high basins; below it, spruce forest, its edge ragged, climbing
        // higher on the spurs, with the gullies left bare as avalanche paths
        // and thinning upward to scattered clumps; the feet lost in the air
        // between the ranges. Painted small and laid in, then brushed with
        // everything else.
        const ranges = [{ z: 9000, top: 0.3, f: [2.1, 4.7, 10.3], a: [0.5, 0.32, 0.18], hz: 0.55, tl: 0.24 }, { z: 4200, top: 0.25, f: [2.9, 6.6, 14.1], a: [0.55, 0.3, 0.15], hz: 0.34, tl: 0.2 }];
        const airC = look.cloud ? look.haze : lerp(look.sky[2], look.snowLit, 0.5);
        ctx.skyTop = hY;
        for (const [i, r] of ranges.entries()) {
            const R = rng(lay.seed * 13 + i * 101), p = R() * 10, jag = R() * 50;
            const yAt = x => { const f = x / W; let v = 0; for (let k = 0; k < 3; k++) v += r.a[k] * Math.abs(Math.sin(f * r.f[k] + p * (k + 1))); v += 0.06 * (C.fbm(f * 40 + jag, 1.5, 3) - 0.5); return hY - Hu * r.top * (0.22 + 0.78 * v); };
            const top = hY - Hu * r.top * 1.05;
            const body = new Path2D(); body.moveTo(x0, bot);
            for (let x = x0; x <= x1 + 3; x += 3) body.lineTo(x, yAt(x));
            body.lineTo(x1, bot); body.closePath();
            const litC = lerp(lerp(look.snowLit, WHITE, 0.15), airC, r.hz * 0.6), shadeC = lerp(lerp(look.shadow, look.snow, 0.5), airC, 0.3 + r.hz * 0.5), rockC = lerp(scale(look.trunk, 1.4), airC, r.hz * (look.cloud ? 0.6 : 0.85));
            const edgeC = lerp(litC, WHITE, 0.2), creaseC = lerp(shadeC, rockC, 0.4);
            const forestLit = lerp(lerp(look.greenLit, look.snowLit, 0.18), airC, r.hz * 0.6), forestShade = lerp(lerp(look.green, look.shadow, 0.15), airC, r.hz * 0.55);
            // The height field, painted at half size.
            const k = 0.5, tw = Math.ceil((x1 - x0) * k * L.ps), th = Math.ceil((bot - top) * k * L.ps), tex = canvas(tw, th), tg = tex.getContext('2d'), img = tg.createImageData(tw, th), d8 = img.data;
            const field = (f, d) => 1 - Math.abs(2 * C.fbm(f * 26 + p, d * 2.2 + i * 7, 4) - 1);
            for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
                const x = x0 + tx / (k * L.ps), y = top + ty / (k * L.ps), cy = yAt(x);
                if (y < cy - 1) continue;
                const f = x / W, d = clamp((y - cy) / (Hu * r.top), 0, 1.4);
                const face = clamp((yAt(x + 8) - yAt(x - 8)) / 16 * 3, -1, 1) * (1 - 0.6 * d);
                const gx = (field(f + 0.002, d) - field(f - 0.002, d)) * 4;
                let lit = clamp(0.55 + (gx * 0.8 - face * 0.9) * ctx.moonSide * -1, 0, 1);
                lit = smooth(lit);
                const ridged = field(f, d);
                let col = lerp(shadeC, litC, lit);
                // The treeline: ragged, higher on the spurs, lower in the gullies.
                const tl = r.tl + 0.1 * (C.fbm(f * 8 + p, i * 3.1, 2) - 0.5) * 2 - 0.12 * (ridged - 0.45);
                // Snowfields: the high basins hold their snow, smooth and bright.
                const snowfield = smooth((tl + 0.06 - d) / 0.1) * smooth((0.5 - ridged) / 0.2) * smooth((C.fbm(f * 5 + p * 2, d * 2 + 3 + i, 2) - 0.45) / 0.15);
                // Rock: high, steep, where the gullies are scoured; and in broken bands across the faces.
                const steep = clamp(Math.abs(face) + Math.abs(gx) * 0.6, 0, 1);
                const strata = Math.sin(d * 26 + C.fbm(f * 7 + p, d * 3 + i, 2) * 7);
                const band = smooth((strata - 0.55) / 0.3) * smooth((tl - d) / 0.12) * smooth((d - 0.03) / 0.05) * (0.35 + 0.65 * steep) * (C.noise2(f * 90 + p, d * 20) > 0.35 ? 1 : 0.3);
                let rock = d < 0.55 && ridged < 0.3 + 0.15 * Math.abs(face) ? smooth((0.55 - d) / 0.3) * 0.7 : 0;
                rock = Math.max(rock, band * 0.7) * (1 - snowfield);
                if (rock) col = lerp(col, rockC, rock * (0.5 + 0.5 * (1 - lit)));
                if (snowfield) col = lerp(col, edgeC, snowfield * 0.3 * lit);
                // The spurs: a lit edge on the moon's side, a crease in shade on the other.
                if (ridged > 0.86 && d < tl + 0.1) col = lerp(col, lit > 0.5 ? edgeC : creaseC, (ridged - 0.86) / 0.14 * 0.4);
                // Forest below the treeline (stands, the trees taller than wide, snow between), thinning to clumps above it.
                const stand = C.fbm(f * 70 + p, d * 16 + i * 5, 2);
                const dens = clamp(smooth((d - tl) / 0.12) * (0.8 + 0.6 * (stand - 0.5)) + 0.45 * smooth((d - tl + 0.12) / 0.1) * smooth((stand - 0.6) / 0.1), 0, 0.95) * (1 - snowfield);
                if (dens > 0.01) {
                    if (C.hash((tx >> 1) + i * 7919, Math.floor(ty / 3) + ((tx >> 1) & 1)) < dens) {
                        col = lerp(forestShade, forestLit, lit * 0.75);
                        if (C.hash(tx * 3 + 1, ty) < 0.2) col = lerp(col, litC, 0.3);     // snow on the boughs
                    } else col = lerp(col, shadeC, dens * 0.35);                         // snow in the trees' shade
                }
                // Crests catch the light; the feet go into the air.
                if (d < 0.04 && lit > 0.4) col = lerp(col, WHITE, 0.18 * (1 - d / 0.04) * (1 - r.hz));
                col = lerp(col, airC, clamp(0.08 + 0.5 * smooth((d - 0.55) / 0.8), 0, 0.6));
                const o = (ty * tw + tx) * 4;
                d8[o] = col[0]; d8[o + 1] = col[1]; d8[o + 2] = col[2]; d8[o + 3] = 255;
            }
            tg.putImageData(img, 0, 0);
            g.save(); g.clip(body); g.imageSmoothingQuality = 'high';
            g.drawImage(tex, x0, top, x1 - x0, bot - top);
            g.restore();
            // The aurora's light on the upper slopes.
            gS.save(); gS.clip(body);
            gS.fillStyle = lin(gS, 0, top, 0, bot, [[0, grey(0.7 * (1 - r.hz * 0.5))], [0.5, grey(0.25)], [1, grey(0.08)]]);
            gS.fillRect(x0, top, x1 - x0, bot - top); gS.restore();
            ctx.skyTop = Math.min(ctx.skyTop, ...[x0, (x0 + x1) / 2, x1].map(yAt));
        }
        // Wooded hills behind the cabin: rolling, dark with spruce in ranks, snowy glades.
        const R = rng(lay.seed * 17 + 5), hz = haze(look, 600) * 0.95;
        const woodY = x => { const f = x / W; return hY - Hu * (0.035 + 0.11 * smooth((f - 0.3) / 0.4)) * (0.8 + 0.2 * Math.sin(f * 7 + lay.seed) + 0.1 * Math.sin(f * 19)); };
        const forest = lerp(lerp(look.green, look.snow, 0.15), look.haze, hz), snowC = lerp(lerp(look.snow, look.snowLit, 0.4), look.haze, hz);
        const wb = new Path2D(); wb.moveTo(x0, bot);
        for (let x = x0; x <= x1 + 4; x += 4) wb.lineTo(x, woodY(x));
        wb.lineTo(x1, bot); wb.closePath();
        g.fillStyle = css(snowC); g.fill(wb); gS.fillStyle = grey(0.25); gS.fill(wb);
        const th = cam.fpx * 15 / 600;
        for (let row = 0; row < 6; row++) for (let x = x0 - th; x < x1 + th; x += th * (0.25 + R() * 0.35)) {
            if (Math.sin(x / W * 11 + row * 1.7 + lay.seed) > 0.8) continue;
            const h = th * (0.6 + R() * 0.7), y = woodY(x) + row * th * 0.5 + h * 0.2;
            farFir(g, R, x, y, h, h * 0.36, css(lerp(forest, look.haze, R() * 0.1)), css(snowC, 0.6));
            gS.fillStyle = BLACK; gS.fillRect(x - h * 0.18, y - h, h * 0.36, h);
        }
        // The open ridge, at its depth: crest to foot, the crest from CabinLogic so the reindeer walk it.
        const zr = C.RIDGE_Z, crest = x => C.crestPx(cam, x, lay.seed);
        const foot = C.sy(cam, C.baseGround(96) - 0.2, 96);
        const hzr = haze(look, zr) * 0.8, rb = new Path2D();
        rb.moveTo(x0, bot); for (let x = x0; x <= x1 + 3; x += 3) rb.lineTo(x, Math.min(crest(x), foot)); rb.lineTo(x1, bot); rb.closePath();
        const lit = lerp(look.snowLit, look.haze, hzr * 0.6), body = lerp(lerp(look.snow, look.shadow, 0.35), look.haze, hzr);
        g.fillStyle = lin(g, 0, hY - Hu * 0.25, 0, foot, [[0, css(lit)], [0.35, css(lerp(lit, body, 0.6))], [1, css(body)]]);
        g.fill(rb);
        gS.fillStyle = lin(gS, 0, hY - Hu * 0.25, 0, foot, [[0, grey(0.9)], [0.4, grey(0.45)], [1, grey(0.3)]]); gS.fill(rb);
        g.save(); g.clip(rb);
        const RR = rng(lay.seed * 23 + 9);
        // Wind-scoured streaks and rock showing through, down the face.
        for (let i = 0; i < 160; i++) {
            const x = x0 + RR() * (x1 - x0), cy = crest(x); if (cy > foot - 2) continue;
            const y = cy + RR() * (foot - cy), rx = 6 + RR() * 30, ry = 1 + RR() * 2.5;
            g.fillStyle = css(RR() < 0.55 ? lerp(look.shadow, look.haze, hzr * 0.7) : lit, 0.18 + RR() * 0.2);
            g.beginPath(); g.ellipse(x, y, rx, ry, (RR() - 0.5) * 0.3, 0, TAU); g.fill();
        }
        for (let i = 0; i < 26; i++) {
            const x = x0 + RR() * (x1 - x0), cy = crest(x); if (cy > foot - 6) continue;
            const y = cy + (0.15 + RR() * 0.7) * (foot - cy), r = 1.5 + RR() * 4;
            g.fillStyle = css(lerp(look.trunk, look.haze, hzr * 0.7), 0.85);
            g.beginPath(); g.ellipse(x, y, r * 1.6, r * 0.7, 0, Math.PI, TAU); g.fill();
            g.fillStyle = css(lit, 0.8); g.beginPath(); g.ellipse(x, y - r * 0.55, r * 1.4, r * 0.35, 0, 0, TAU); g.fill();
        }
        g.restore();
        // The cornice along the crest: a lip of snow, bright, a blue shade under it.
        g.lineCap = 'round';
        for (let x = x0; x < x1; x += 2) {
            const y = crest(x); if (y > foot - 3) continue;
            g.strokeStyle = css(lerp(look.shadow, look.haze, hzr * 0.5), 0.35); g.lineWidth = 2.2;
            g.beginPath(); g.moveTo(x, y + 2.2); g.lineTo(x + 2, crest(x + 2) + 2.2); g.stroke();
            g.strokeStyle = css(lerp(look.snowLit, WHITE, 0.15), 0.8); g.lineWidth = 1.2;
            g.beginPath(); g.moveTo(x, y + 0.4); g.lineTo(x + 2, crest(x + 2) + 0.4); g.stroke();
        }
        // Spruce on its lower slopes: the forest's edge along its foot,
        // thinning upward in clumps to a few on their own; the crest stays
        // open. Each lit on the moon's side, snow on its boughs.
        const RT = rng(lay.seed * 29 + 3), tH = cam.fpx * 7 / zr, trees = [];
        const fShade = lerp(look.green, look.haze, hzr), fLit = lerp(lerp(look.greenLit, look.snowLit, 0.12), look.haze, hzr), fSnow = lerp(look.snowLit, look.haze, hzr * 0.5);
        for (let n = 0; n < 3000 && trees.length < 260 * (x1 - x0) / W; n++) {
            const x = x0 + RT() * (x1 - x0), cy = crest(x); if (cy > foot - 8) continue;
            const v = RT(), clump = C.fbm(x / W * 14 + lay.seed, 4.4, 2);   // v: 0 at the crest, 1 at the foot
            if (v < 0.22 || clump < 0.98 - 0.85 * v) continue;
            const h = tH * (0.35 + 0.65 * v) * (0.6 + RT() * 0.6);
            trees.push({ x, y: cy + v * (foot - cy) + h * 0.1, h, seed: Math.floor(RT() * 1e9) });
        }
        trees.sort((a, b) => a.y - b.y);
        for (const t of trees) {
            const w = t.h * 0.36;
            farFir(g, rng(t.seed), t.x, t.y, t.h, w, css(fShade), css(fSnow, 0.5));
            g.save(); g.beginPath(); g.rect(ctx.moonSide < 0 ? t.x - w : t.x, t.y - t.h - 2, w, t.h + 4); g.clip();
            farFir(g, rng(t.seed), t.x, t.y, t.h, w, css(fLit), css(lerp(fSnow, WHITE, 0.1), 0.85));
            g.restore();
            farFir(gS, rng(t.seed), t.x, t.y, t.h, w, BLACK, grey(0.45));
        }
        // Its foot fades into the land in front (and the ice shows the sky, not this).
        for (const pg of [g, gS]) { pg.save(); pg.globalCompositeOperation = 'destination-out'; pg.fillStyle = lin(pg, 0, bot - 10, 0, bot, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,1)']]); pg.fillRect(x0, bot - 10, x1 - x0, 10); pg.restore(); }
        gS.strokeStyle = grey(1); gS.lineWidth = 3;
        gS.beginPath(); for (let x = x0; x <= x1; x += 4) { const y = crest(x) + 1.5; x === x0 ? gS.moveTo(x, y) : gS.lineTo(x, y); } gS.stroke();
        ctx.skyTop = Math.min(ctx.skyTop, ...[x0, (x0 + x1) / 2, x1].map(crest));
    }

    // ---- The land ----------------------------------------------------------------------------
    function paintLand(L, ctx) {
        const { cam, lay, look, o, decor } = ctx, cab = cam.cabin;
        paintGround(L, ctx);
        paintPath(L, ctx);
        // The windows' light on the snow, through the panes, before anything stands on it.
        const pools = poolCanvas(L, ctx);
        if (pools) L.gW.save(), L.gW.setTransform(1, 0, 0, 1, 0, 0), L.gW.globalCompositeOperation = 'lighter', L.gW.drawImage(pools, 0, 0, L.warmU.width, L.warmU.height), L.gW.restore();
        ctx.pools = pools;
        if (decor.has('tree') && L.gD) glowOn(L.gD, C.project(cam, lay.tree.x, lay.tree.y, lay.tree.z), cam.fpx * 3.2 / lay.tree.z, 0.42, 0.35);
        if (decor.has('lantern') && L.gD) {
            const P = lay.ops.porch, q = C.cabinPoint(cab, P.steps[0] - 0.1, -P.depth - 0.8, 0);
            glowOn(L.gD, C.project(cam, q.x, q.y, q.z), cam.fpx * 2.6 / q.z, 0.5, 0.3);
        }
        // Far to near: the woods and everything standing, the cabin among them.
        const items = [
            ...lay.firs.map(f => ({ z: f.z, draw: () => fir(L, ctx, f) })),
            ...lay.birches.map(b => ({ z: b.z, draw: () => birch(L, ctx, b) })),
            { z: cab.z + 0.2, draw: () => paintCabin(L, ctx) },
        ];
        if (decor.has('tree')) items.push({ z: lay.tree.z, draw: () => litTree(L, ctx) });
        items.sort((a, b) => b.z - a.z);
        for (const it of items) it.draw();
    }

    // A soft round light on a plate, over what is already there (source-atop).
    function glowOn(g, [x, y], r, a, flat = 0.5) {
        g.save(); g.globalCompositeOperation = 'source-atop';
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${255 * a | 0},${255 * a | 0},${255 * a | 0},1)`); gr.addColorStop(flat, `rgba(${255 * a * 0.5 | 0},${255 * a * 0.5 | 0},${255 * a * 0.5 | 0},0.6)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        g.restore();
    }

    // The snow from the ridge's foot to our feet in strips by depth (the
    // rolls, the knoll and the haze come out of the geometry), the frozen
    // lake among it: dark ice that lets the aurora's reflection through,
    // snow lying on it in drifts the wind has carved.
    function paintGround(L, ctx) {
        const { cam, lay, look } = ctx, cab = cam.cabin, gA = L.gA, gW = L.gW, gD = L.gD, gS = L.gS, k = cam.k;
        const tint = (z, c) => lerp(c, look.haze, haze(look, z) * 0.9);
        const zs = [];
        for (let z = 104; z > 3.2;) { zs.push(z); z -= clamp(3.5 * z * z / (cam.fpx * cam.camH), 0.012, z * 0.03); }
        zs.push(1);
        const step = 5, R = rng(lay.seed * 19 + 1), ops = lay.ops, deco = ctx.decor;
        const wins = ops.windows.map(w => { const a = w.wall === 'front' ? (w.u0 + w.u1) / 2 : (w.v0 + w.v1) / 2; return w.wall === 'front' ? C.cabinPoint(cab, a, -0.4, 0) : C.cabinPoint(cab, -0.4, a, 0); });
        const eaveMid = C.cabinPoint(cab, cab.L / 2, -2.6, 0);
        let lakeTop = cam.H;
        for (let s = 0; s < zs.length - 1; s++) {
            const z1 = zs[s], z0 = zs[s + 1];
            for (let px = L.x0 - step; px < L.x0 + L.w + step; px += step) {
                const xa1 = C.worldX(cam, px, z1), xb1 = C.worldX(cam, px + step, z1), xa0 = C.worldX(cam, px, z0), xb0 = C.worldX(cam, px + step, z0);
                const p = [[px, C.groundY(cam, xa1, z1)], [px + step, C.groundY(cam, xb1, z1)], [px + step, C.groundY(cam, xb0, z0) + 0.7], [px, C.groundY(cam, xa0, z0) + 0.7]];
                const zm = (z0 + z1) / 2, xm = C.worldX(cam, px + step / 2, zm);
                const dgx = C.ground(cam, xm + 0.5, zm) - C.ground(cam, xm - 0.5, zm), dgz = C.ground(cam, xm, zm + 0.5) - C.ground(cam, xm, zm - 0.5);
                const lake = C.onLake(cam, xm, zm);
                let col, alpha = 1, skyv = 0.62 * (1 - haze(look, zm) * 0.5) * clamp(0.75 - dgz * 0.8, 0.3, 1);
                if (lake) {
                    lakeTop = Math.min(lakeTop, p[0][1]);
                    // Snow lies on the ice in long drifts across the wind, bare ice between.
                    const n = C.fbm(xm * 0.06 + k, zm * 0.32, 3) + 0.12 * Math.sin(xm * 0.4 + zm * 0.05);
                    if (n > 0.6) col = tint(zm, lerp(look.snow, look.snowLit, 0.25 + (n - 0.6) * 1.2));
                    else { col = tint(zm, lerp(look.ice, look.snow, clamp((n - 0.45) * 3, 0, 0.7))); alpha = n > 0.5 ? mix(look.iceA, 1, (n - 0.5) * 10) : look.iceA; skyv *= 0.25; }
                } else {
                    const lit = clamp(0.5 - dgx * ctx.moonSide * 1.6 + dgz * 0.4 + (C.fbm(xm * 0.3, zm * 0.3 + 5) - 0.5) * 0.3, 0, 1);
                    col = tint(zm, lerp(look.shadow, look.snowLit, mix(0.3, 0.88, lit)));
                }
                const quad = poly(p);
                gA.fillStyle = css(col, alpha); gA.fill(quad);
                // The lights' plates end at their box: fade to nothing before it.
                const edge = gW ? smooth(Math.min(px - L.wx0, L.wx0 + L.ww - px, p[0][1] - L.wy0, L.wy0 + L.wh - p[0][1]) / 70) : 0;
                if (gW && alpha === 1) {          // (bare ice: no plate, so the lights leave it see-through)
                    let w = 0;
                    for (const q of wins) { const d = Math.hypot(xm - q.x, zm - q.z); w += 0.14 / (1 + d * d / 5); }
                    w *= edge; gW.fillStyle = w > 0.004 ? grey(w) : BLACK; gW.fill(quad);
                }
                if (gD && alpha === 1) {
                    let w = 0;
                    if (deco.has('eaves') || deco.has('porch')) { const d = Math.hypot(xm - eaveMid.x, (zm - eaveMid.z) * 1.6); w += (deco.has('eaves') ? 0.16 : 0.1) / (1 + d * d / 9); }
                    w *= edge; gD.fillStyle = w > 0.004 ? grey(w) : BLACK; gD.fill(quad);
                }
                gS.fillStyle = grey(skyv); gS.fill(quad);
            }
        }
        ctx.lakeTop = lakeTop;
        // Drifts across the meadow: long and low, lit on the moon's side, a
        // blue shadow in their lee; wind ripples on them.
        for (const d of lay.drifts) {
            const Rd = rng(d.seed), [px, py] = C.project(cam, d.x, C.ground(cam, d.x, d.z), d.z);
            const rx = cam.fpx * d.len / 2 / d.z, ry = Math.max(1, cam.fpx * d.h / d.z);
            const litC = tint(d.z, look.snowLit), sh = tint(d.z, look.shadow);
            const sweep = new Path2D(); sweep.moveTo(px - rx, py);
            sweep.bezierCurveTo(px - rx * 0.4, py - ry * (1 + Rd() * 0.6), px + rx * 0.3, py - ry * 1.1, px + rx * (0.8 + Rd() * 0.2), py - ry * 0.15);
            sweep.quadraticCurveTo(px + rx * 0.4, py + ry * 0.35, px - rx, py); sweep.closePath();
            gA.fillStyle = lin(gA, px, py - ry, px, py + ry * 0.4, [[0, css(litC, 0.7)], [0.55, css(lerp(litC, sh, 0.4), 0.35)], [1, css(sh, 0.5)]]); gA.fill(sweep);
            gS.fillStyle = grey(0.75); gS.fill(sweep);
        }
        // Drifted snow banked against the cabin's walls.
        const bank = (u0, v0, u1, v1, hgt) => {
            const pts = [];
            for (let i = 0; i <= 12; i++) { const t = i / 12, q = C.cabinPoint(cab, mix(u0, u1, t), mix(v0, v1, t), 0); pts.push(C.project(cam, q.x, q.y + hgt * (0.55 + 0.45 * Math.sin(t * Math.PI)) * (0.8 + 0.4 * R()), q.z)); }
            for (let i = 12; i >= 0; i--) { const t = i / 12, q = C.cabinPoint(cab, mix(u0, u1, t) + (v0 === v1 ? 0 : -0.7), mix(v0, v1, t) + (v0 === v1 ? -0.7 : 0), 0); pts.push(C.project(cam, q.x, C.ground(cam, q.x, q.z), q.z)); }
            const p = poly(pts);
            fill(L, p, lin(gA, 0, pts[6][1], 0, pts[18][1], [[0, css(lerp(look.snow, look.snowLit, 0.6))], [1, css(lerp(look.snow, look.shadow, 0.3))]]), grey(0.04), BLACK, grey(0.42));
        };
        bank(-0.4, cab.D + 0.3, -0.4, -0.3, 0.75);
        ctx.bank = bank;
    }

    // The trodden path from the porch steps toward us, curving away to the
    // left: a trench in the snow, its near wall in shade, footprints in it.
    function paintPath(L, { cam, lay, look }) {
        const gA = L.gA, pts = lay.path, R = rng(lay.seed * 41 + 3);
        const side = (i, s) => {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
            const p = pts[i], x = p.x - dz / l * p.w * 0.5 * s, z = p.z + dx / l * p.w * 0.5 * s;
            return C.project(cam, x, C.ground(cam, x, z) - 0.06, z);
        };
        const left = pts.map((_, i) => side(i, -1)), right = pts.map((_, i) => side(i, 1));
        const trench = poly([...left, ...right.reverse()]);
        gA.fillStyle = css(lerp(look.shadow, look.snow, 0.55), 0.8); gA.fill(trench);
        if (L.gS) { L.gS.fillStyle = grey(0.45); L.gS.fill(trench); }
        gA.lineCap = 'round';
        gA.strokeStyle = css(lerp(look.snowLit, WHITE, 0.08), 0.55); gA.lineWidth = 1.4;
        gA.beginPath(); right.forEach((p, i) => i ? gA.lineTo(p[0], p[1]) : gA.moveTo(p[0], p[1])); gA.stroke();
        gA.strokeStyle = css(look.shadow, 0.55); gA.lineWidth = 2;
        gA.beginPath(); left.forEach((p, i) => i ? gA.lineTo(p[0], p[1]) : gA.moveTo(p[0], p[1])); gA.stroke();
        for (let i = 0; i < pts.length - 1; i += 0.5) {
            const a = pts[Math.floor(i)], b = pts[Math.min(pts.length - 1, Math.floor(i) + 1)], t = i % 1, x = mix(a.x, b.x, t) + (R() - 0.5) * 0.25, z = mix(a.z, b.z, t);
            const [px, py] = C.project(cam, x, C.ground(cam, x, z) - 0.06, z), r = cam.fpx * 0.12 / z;
            gA.fillStyle = css(look.shadow, 0.45); gA.beginPath(); gA.ellipse(px, py, r, r * 0.35, 0, 0, TAU); gA.fill();
        }
    }

    // The windows' pools: each pane's light, the lamp inside through the
    // glass onto the snow (and the porch's floor), the muntins' shadows
    // between, drawn small and laid on soft. Returns a canvas the size of
    // the warm plate, or null.
    function poolCanvas(L, { cam, lay }) {
        if (!L.gW) return null;
        const k = 0.3, c = canvas(L.warmU.width * k, L.warmU.height * k), g = c.getContext('2d'), cab = cam.cabin;
        g.setTransform(L.ps * k, 0, 0, L.ps * k, -L.wx0 * L.ps * k, -L.wy0 * L.ps * k);
        for (const w of lay.ops.windows) {
            const pool = C.windowPool(cam, cab, w), S = pool.lamp;
            for (const q of pool.panes) {
                const sp = q.map(p => C.project(cam, p.x, p.y, p.z));
                const near = [(sp[0][0] + sp[1][0]) / 2, (sp[0][1] + sp[1][1]) / 2], far = [(sp[2][0] + sp[3][0]) / 2, (sp[2][1] + sp[3][1]) / 2];
                const dn = Math.hypot(q[0].x - S.x, q[0].z - S.z), df = Math.hypot(q[2].x - S.x, q[2].z - S.z);
                const fall = d => clamp(0.8 / (1 + Math.pow(d / 3.6, 2)), 0, 0.8);
                g.fillStyle = lin(g, near[0], near[1], far[0], far[1], [[0, grey(fall(dn))], [1, grey(fall(df) * 0.8)]]);
                g.fill(poly(sp));
            }
        }
        return LoneArt.blurred(c, 2.5 * L.ps * k);
    }

    // ---- The woods ---------------------------------------------------------------------------
    function fir(L, ctx, f) {
        const { cam, look } = ctx, cab = cam.cabin;
        const gy = C.ground(cam, f.x, f.z), [px, py] = C.project(cam, f.x, gy, f.z), hp = cam.fpx * f.h / f.z, wp = cam.fpx * f.w / f.z;
        if (px + wp < L.x0 || px - wp > L.x0 + L.w || py - hp > L.y0 + L.h) return;
        // The cabin's light on the near ones, on the side toward it.
        const d = Math.hypot(f.x - cab.x, f.z - cab.z), w = f.close && f.z < cab.z ? clamp(0.12 / (1 + d * d / 40), 0, 0.12) : 0;
        const side = Math.sign(cab.x - f.x) * 0.6;
        const S = paintFir(L, f, px, py + 1.5, hp, wp, look, { warm: w, side, moonSide: ctx.moonSide }, { haze: haze(look, f.z) * 0.9, snow: 0.75 + (f.seed % 100) / 400 });
        plates(L, S, px, py + 1.5, 0.42 * (1 - haze(look, f.z) * 0.6));
        occlude(ctx, f.z, g => { g.translate(px, py + 1.5); g.fill(S.body); g.fill(S.snow); g.fill(S.trunk); });
        // Snow heaped round its foot.
        const fr = wp * 0.5;
        fill(L, ellipse(px, py + 1, fr, fr * 0.15), css(lerp(lerp(look.snow, look.snowLit, 0.5), look.haze, haze(look, f.z) * 0.9)), null, null, grey(0.6));
    }
    // A shape painted by paintFir: black in the deco plate, its snow lit by the aurora.
    function plates(L, S, px, py, snowSky) {
        for (const [g, body, snow] of [[L.gD, BLACK, BLACK], [L.gS, BLACK, grey(snowSky)]]) {
            if (!g) continue;
            g.save(); g.translate(px, py); g.fillStyle = body; g.fill(S.trunk); g.fill(S.body); g.fillStyle = snow; g.fill(S.snow); g.restore();
        }
    }

    // A birch: a white trunk marked with dark lenticels and black wedges
    // where branches were, tapering into a crown of fine twigs, bare.
    function birch(L, ctx, b) {
        const { cam, look } = ctx, R = rng(b.seed), gy = C.ground(cam, b.x, b.z), [px, py] = C.project(cam, b.x, gy, b.z);
        const s = cam.fpx / b.z, hp = b.h * s, w0 = 0.22 * s;
        const top = [px + b.lean * hp, py - hp];
        const at = t => [mix(px, top[0], t) + Math.sin(t * 5 + b.seed) * w0 * 0.3, mix(py, top[1], t)];
        const trunk = new Path2D(), ptsL = [], ptsR = [];
        for (let i = 0; i <= 16; i++) { const t = i / 16, [x, y] = at(t * 0.72), w = w0 * (1 - t * 0.75); ptsL.push([x - w / 2, y]); ptsR.push([x + w / 2, y]); }
        const tp = poly([...ptsL, ...ptsR.reverse()]);
        trunk.addPath(tp);
        const moonL = ctx.moonSide < 0;
        const bark = lin(L.gA, px - w0 / 2, 0, px + w0 / 2, 0, [[0, css(moonL ? look.birch : scale(look.birch, 0.55))], [0.5, css(scale(look.birch, 0.82))], [1, css(moonL ? scale(look.birch, 0.5) : look.birch)]]);
        fill(L, tp, bark, BLACK, BLACK, BLACK);
        const g = L.gA;
        g.save(); g.clip(tp);
        for (let i = 0; i < 40; i++) {
            const t = R() * 0.72, [x, y] = at(t), w = w0 * (1 - t * 0.75);
            g.fillStyle = css(look.trunk, 0.75);
            if (R() < 0.75) g.fillRect(x - w * (0.1 + R() * 0.4), y, w * (0.25 + R() * 0.45), Math.max(0.6, s * 0.012));
            else { g.beginPath(); g.moveTo(x - w * 0.5, y); g.lineTo(x + w * 0.1, y - s * 0.05); g.lineTo(x - w * 0.5, y - s * 0.12); g.fill(); }
        }
        g.restore();
        // The crown: branches climbing out and up, then twigs hanging, fine.
        const twigs = new Path2D();
        const branch = (x, y, a, len, wd, depth) => {
            const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, mx = (x + ex) / 2 + (R() - 0.5) * len * 0.3, my = (y + ey) / 2 + (R() - 0.5) * len * 0.2;
            g.lineWidth = Math.max(0.35, wd); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
            twigs.moveTo(x, y); twigs.quadraticCurveTo(mx, my, ex, ey);
            if (depth <= 0 || len < 3) return;
            const n = 2 + Math.floor(R() * 2);
            for (let i = 0; i < n; i++) branch(ex, ey, a + (R() - 0.5) * 1.1 + (depth < 2 ? 0.25 : -0.05), len * (0.55 + R() * 0.2), wd * 0.6, depth - 1);
        };
        // The leader goes on up from where the white bark ends, thinning to
        // the tip, so every branch springs from the trunk or the leader and
        // every twig from its branch: nothing floats.
        const T0 = 0.72, segs = 8, lt = j => T0 + (1 - T0) * j / segs;
        g.lineCap = 'round';
        for (let j = 0; j < segs; j++) {
            const [xa, ya] = at(lt(j)), [xb, yb] = at(lt(j + 1));
            g.strokeStyle = css(lerp(scale(look.birch, 0.7), look.trunk, Math.min(1, j / 3)), 0.9);
            g.lineWidth = Math.max(0.4, w0 * 0.25 * (1 - j / segs * 0.8));
            g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke();
            twigs.moveTo(xa, ya); twigs.lineTo(xb, yb);
        }
        g.strokeStyle = css(lerp(look.trunk, look.haze, haze(look, b.z) * 0.5 + 0.2), 0.6);
        // Off the trunk (from its edge, on the branch's side), then off the leader at its joints.
        for (let i = 0; i < 9; i++) {
            const onLeader = i >= 6, t = onLeader ? lt(1 + (i - 6) * 2) : 0.38 + i / 6 * (T0 - 0.4), [x, y] = at(t), side = i % 2 ? 1 : -1;
            const edge = onLeader ? 0 : w0 * (1 - t / T0 * 0.75) * 0.4 * side;
            branch(x + edge, y, -Math.PI / 2 + side * (0.35 + R() * 0.5), hp * (0.1 + R() * 0.06) * (1 - t * 0.4), w0 * 0.3 * (1 - t * 0.6), 3);
        }
        // Snow in its forks; the base in the snow.
        g.fillStyle = css(look.snowLit, 0.75);
        for (let i = 0; i < 6; i++) { const [x, y] = at(0.35 + R() * 0.4); g.beginPath(); g.ellipse(x + (R() - 0.5) * w0, y, w0 * 0.4, w0 * 0.15, 0, Math.PI, TAU); g.fill(); }
        fill(L, ellipse(px, py, w0 * 1.5, w0 * 0.3), css(lerp(look.snow, look.snowLit, 0.4)), null, null, grey(0.6));
        for (const pg of [L.gD, L.gW]) if (pg) { pg.save(); pg.strokeStyle = BLACK; pg.lineWidth = 0.6; pg.stroke(twigs); pg.restore(); }
        occlude(ctx, b.z, m => { m.fill(trunk); m.lineWidth = 1; m.stroke(twigs); });
    }

    // The lit spruce in the snow by the cabin: lit from within by its own
    // bulbs, its glow (the deco plate) falling on its boughs and snow.
    function litTree(L, ctx) {
        const { cam, lay, look } = ctx, T = lay.tree;
        const [px, py] = C.project(cam, T.x, T.y, T.z), hp = cam.fpx * T.h / T.z, wp = cam.fpx * T.r * 2.1 / T.z;
        const bulbs = lay.treeBulbs.filter(b => !b.star).map(b => { const [x, y] = C.project(cam, b.x, b.y, b.z); return { dx: x - px, dy: y - py, front: b.front, rp: cam.fpx * 0.36 / b.z }; });
        // paintFir lights its warm plate; here that is the decorations' plate.
        const proxy = { gA: L.gA, gW: L.gD, ps: L.ps, wx0: L.wx0, wy0: L.wy0, ww: L.ww, wh: L.wh };
        const rich = { ...look, green: lerp(look.green, [8, 34, 20], 0.75), greenLit: lerp(look.greenLit, [30, 74, 40], 0.75) };
        const S = paintFir(proxy, { seed: lay.seed * 3 + 11 }, px, py + 1, hp, wp, rich, { warm: 0.16, side: 0, moonSide: ctx.moonSide }, { hero: true, bulbs, snow: 0.9 });
        for (const [g, snow] of [[L.gW, BLACK], [L.gS, grey(0.4)]]) { if (!g) continue; g.save(); g.translate(px, py + 1); g.fillStyle = BLACK; g.fill(S.trunk); g.fill(S.body); g.fillStyle = snow; g.fill(S.snow); g.restore(); }
        occlude(ctx, T.z, g => { g.translate(px, py + 1); g.fill(S.body); g.fill(S.snow); g.fill(S.trunk); });
        fill(L, ellipse(px, py + 1, wp * 0.42, wp * 0.08), css(lerp(look.snow, look.snowLit, 0.45)), null, null, grey(0.6));
        if (L.gD) glowOn(L.gD, [px, py - hp * 0.2], hp * 0.75, 0.3, 0.3);
    }

    // ---- The cabin ---------------------------------------------------------------------------
    // Stacked round logs with saddle-notched corners and pale chinking, on
    // a fieldstone footing; a steep roof under a heavy, soft load of snow,
    // the porch's roof sliding off its front, icicles along the eaves; a
    // fieldstone chimney up the gable end; windows with muntins, lit from
    // inside; a plank door; the woodpile under its lean-to.
    function paintCabin(L, ctx) {
        const { cam, lay, look, o, decor } = ctx, cab = cam.cabin, ops = lay.ops, Pr = ops.porch;
        const Lc = cab.L, D = cab.D, hw = cab.hw, ridge = C.cabinRidge(cab), R = rng(lay.seed * 53 + 7);
        const P = (u, v, h) => { const q = C.cabinPoint(cab, u, v, h); return C.project(cam, q.x, q.y, q.z); };
        const s = cam.fpx / cab.z, gA = L.gA;
        const logD = 0.29, found = 0.42, ext = 0.32;
        const lit = look.logLit, shade = look.log;
        const occ = (path, z = cab.z - 2) => occlude(ctx, z, g => g.fill(path));

        woodpile(L, ctx, P, s);
        // The back corner's logs, past the gable, in silhouette.
        for (let h = found + logD / 2; h < hw; h += logD) {
            const p = poly([P(0, D, h - logD * 0.42), P(0, D + ext, h - logD * 0.42), P(0, D + ext, h + logD * 0.42), P(0, D, h + logD * 0.42)]);
            fill(L, p, css(scale(lit, 0.8)));
        }
        // The roof's far side seen past the gable: its underside, then its snow.
        const roofEnd = side => [P(side, -Pr.depth - 0.2, C.porchEave(cab, Pr.depth)), P(side, 0, hw), P(side, D / 2, ridge), P(side, D + 0.55, hw - 0.55 * Math.tan(cab.pitch))];

        // The gable end, logs to the ridge, its window.
        const gable = poly([P(0, 0, 0), P(0, D, 0), P(0, D, hw), P(0, D / 2, ridge), P(0, 0, hw)]);
        fill(L, gable, css(look.chink));
        gA.save(); gA.clip(gable);
        for (let h = found + logD / 2; h < ridge; h += logD) logBand(L, ctx, [P(0, -ext, h - logD / 2), P(0, D + ext, h - logD / 2), P(0, D + ext, h + logD / 2), P(0, -ext, h + logD / 2)], lit, 1);
        gA.restore();
        stones(L, ctx, (a, h) => P(0, a, h), 0, D, 0, found, look.stoneLit, R);
        window_(L, ctx, (a, h) => P(0, a, h), ops.windows[2], lit, R);
        // The front wall, its windows and door.
        const front = poly([P(0, 0, 0), P(Lc, 0, 0), P(Lc, 0, hw), P(0, 0, hw)]);
        fill(L, front, css(scale(look.chink, 0.75)));
        for (let h = found; h < hw - 0.02; h += logD) logBand(L, ctx, [P(-ext, 0, h), P(Lc + ext, 0, h), P(Lc + ext, 0, Math.min(hw + 0.1, h + logD)), P(-ext, 0, Math.min(hw + 0.1, h + logD))], shade, 0);
        stones(L, ctx, (a, h) => P(a, 0, h), 0, Lc, 0, found, look.stone, R);
        for (const w of ops.windows.slice(0, 2)) window_(L, ctx, (a, h) => P(a, 0, h), w, shade, R);
        door(L, ctx, P, ops.door, decor);
        // The corner: saddle-notched, the front's logs and the gable's
        // interleaved, their ends round and pale with rings.
        for (let h = found + logD / 2, i = 0; h < hw; h += logD / 2, i++) {
            if (i % 2 === 0) logEnd(L, ctx, (a, b) => P(-ext, a, h + b), logD, lit);           // a front log's end, facing the lake
            else logEnd(L, ctx, (a, b) => P(a, -ext, h + b), logD, shade);                 // a gable log's end, facing us
        }
        for (let h = found + logD, i = 0; h < hw; h += logD, i++) logEnd(L, ctx, (a, b) => P(Lc + a, -ext, h + b), logD, scale(shade, 0.9));
        // The porch: its floor, the steps, posts, the rail; the sled against it.
        porch(L, ctx, P, s, R);
        // The roof: the steep part, then the porch's cat-slide, then the end
        // seen at the gable with its snow, the icicles, the chimney.
        const ts = 0.55;
        const steep = poly([P(-0.42, 0, hw + ts * 0.7), P(Lc + 0.42, 0, hw + ts * 0.7), P(Lc + 0.42, D / 2, ridge + ts), P(-0.42, D / 2, ridge + ts)]);
        const topY = P(Lc / 2, D / 2, ridge + ts)[1], botY = P(Lc / 2, 0, hw)[1];
        fill(L, steep, lin(gA, 0, topY, 0, botY, [[0, css(lerp(look.snow, look.snowLit, 0.75))], [1, css(lerp(look.snow, look.shadow, 0.15))]]), grey(0.02), BLACK, grey(0.28));
        occ(steep, cab.z + 1);
        roofSnowTexture(L, ctx, steep, P, R, [0, D / 2], hw, ridge, ts);
        if (o.morning) roofTracks(L, ctx, P);
        const eh = C.porchEave(cab, Pr.depth);
        const slide = poly([P(-0.42, -Pr.depth - 0.25, eh + ts * 0.55), P(Lc + 0.42, -Pr.depth - 0.25, eh + ts * 0.55), P(Lc + 0.42, 0.05, hw + ts * 0.7), P(-0.42, 0.05, hw + ts * 0.7)]);
        fill(L, slide, css(lerp(look.snow, look.snowLit, 0.7)), grey(0.03), BLACK, grey(0.28));
        occ(slide, cab.z - 2);
        // The snow's front edge over the porch's eave: thick, soft, rounded over.
        snowEdge(L, ctx, t => P(mix(-0.45, Lc + 0.45, t), -Pr.depth - 0.25, eh + ts * 0.55), t => P(mix(-0.45, Lc + 0.45, t), -Pr.depth - 0.2, eh - 0.16), R, true);
        // The gable end of the roof: the barge board, the snow on it.
        const re = roofEnd(-0.42);
        const barge = poly([...re, ...roofEnd(-0.42).reverse().map(([x, y]) => [x, y + s * 0.2])]);
        fill(L, barge, css(scale(look.trunk, 1.1)));
        snowEdge(L, ctx, t => { const i = Math.min(2, Math.floor(t * 3)), f = t * 3 - i; return [mix(re[i][0], re[i + 1][0], f), mix(re[i][1], re[i + 1][1], f) - s * ts * 0.75]; }, t => { const i = Math.min(2, Math.floor(t * 3)), f = t * 3 - i; return [mix(re[i][0], re[i + 1][0], f), mix(re[i][1], re[i + 1][1], f) + s * 0.04]; }, R, false);
        occ(barge, cab.z - 3);
        icicles(L, ctx, t => P(mix(-0.4, Lc + 0.4, t), -Pr.depth - 0.22, eh - 0.15), s, R, 52);
        icicles(L, ctx, t => { const i = Math.min(2, Math.floor(t * 3)), f = t * 3 - i; return [mix(re[i][0], re[i + 1][0], f), mix(re[i][1], re[i + 1][1], f) + s * 0.18]; }, s, R, 10, 0.5);
        chimney(L, ctx, P, s, R);
        if (decor.has('sled')) sled(L, ctx, P, s);
        if (o.festive === 'day' || o.morning) presents(L, ctx, P, s);
        // Light from the windows onto the porch's floor, now it's painted.
        if (ctx.pools) {
            const fl = poly([P(Pr.u0, -Pr.depth, Pr.floor), P(Pr.u1, -Pr.depth, Pr.floor), P(Pr.u1, 0, Pr.floor), P(Pr.u0, 0, Pr.floor)]);
            L.gW.save(); L.gW.clip(fl); L.gW.setTransform(1, 0, 0, 1, 0, 0); L.gW.globalCompositeOperation = 'lighter'; L.gW.drawImage(ctx.pools, 0, 0, L.warmU.width, L.warmU.height); L.gW.restore();
        }
        // The string lights' light on what's round them.
        if (L.gD) for (const b of [...(decor.has('eaves') ? lay.eaves : []), ...(decor.has('porch') ? lay.porch : [])]) glowOn(L.gD, C.project(cam, b.x, b.y, b.z), s * 0.75, 0.32, 0.25);
        if (decor.has('lantern') && L.gD) { const q = lanternAt(cab, ops); glowOn(L.gD, C.project(cam, q.x, q.y, q.z), s * 2.2, 0.75, 0.2); }
        occ(poly([P(0, 0, 0), P(Lc, 0, 0), P(Lc, 0, hw), P(0, 0, hw)]), cab.z - 2);
    }
    // Where the porch lantern hangs: from the beam, left of the door.
    const lanternAt = (cab, ops) => C.cabinPoint(cab, ops.door.u0 - 0.45, -0.25, 2.05);

    // One course of logs across a wall: a round log seen from the side,
    // lit along its top by the sky, its belly in shade, its ends past the
    // corners. q: the band's four corners (bottom-left, bottom-right, top-right, top-left).
    function logBand(L, ctx, q, base, facing) {
        const { look } = ctx, g = L.gA;
        const inset = 0.08;
        const pts = [q[0], q[1], q[2], q[3]].map((p, i) => [p[0], p[1] + (i < 2 ? -1 : 1) * Math.abs(q[3][1] - q[0][1]) * inset]);
        const path = poly(pts);
        const mx = (q[0][0] + q[1][0]) / 2, top = (q[2][1] + q[3][1]) / 2, bot = (q[0][1] + q[1][1]) / 2;
        const hi = lerp(base, look.snowLit, 0.18 + 0.1 * facing), lo = scale(base, 0.5);
        fill(L, path, lin(g, mx, top, mx, bot, [[0, css(hi)], [0.35, css(base)], [1, css(lo)]]));
        // Checks and grain along it.
        const R = rng(Math.round(q[0][1] * 31 + q[0][0]));
        g.strokeStyle = css(scale(base, 0.55), 0.6); g.lineWidth = 0.6;
        for (let i = 0; i < 4; i++) {
            const t0 = R(), t1 = Math.min(1, t0 + 0.05 + R() * 0.2), y = 0.35 + R() * 0.4;
            const a = [mix(mix(q[0][0], q[1][0], t0), mix(q[3][0], q[2][0], t0), y), mix(mix(q[0][1], q[1][1], t0), mix(q[3][1], q[2][1], t0), y)];
            const b = [mix(mix(q[0][0], q[1][0], t1), mix(q[3][0], q[2][0], t1), y), mix(mix(q[0][1], q[1][1], t1), mix(q[3][1], q[2][1], t1), y)];
            g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        }
        // Snow lodged along the top of the log, here and there.
        if (look.snow) {
            g.fillStyle = css(look.snowLit, 0.55);
            for (let i = 0; i < 3; i++) {
                const t = R(), w = 0.04 + R() * 0.12; if (R() < 0.45) continue;
                const a = [mix(q[3][0], q[2][0], t), mix(q[3][1], q[2][1], t)], b = [mix(q[3][0], q[2][0], Math.min(1, t + w)), mix(q[3][1], q[2][1], Math.min(1, t + w))];
                g.beginPath(); g.moveTo(a[0], a[1] + 0.6); g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.6, b[0], b[1] + 0.6); g.closePath(); g.fill();
            }
        }
    }
    // A log's end: its round face with rings and a check, a dark rim of bark.
    function logEnd(L, ctx, at, d, base) {
        const { look } = ctx, rim = [], N = 14;
        for (let i = 0; i < N; i++) { const a = i / N * TAU; rim.push(at(Math.cos(a) * d * 0.5, Math.sin(a) * d * 0.5)); }
        const c = at(0, 0), path = poly(rim);
        const wood = lerp(scale(base, 1.6), look.snowLit, 0.12);
        fill(L, path, css(scale(base, 0.6)));
        const inner = poly(rim.map(([x, y]) => [mix(c[0], x, 0.84), mix(c[1], y, 0.84)]));
        L.gA.fillStyle = css(wood); L.gA.fill(inner);
        L.gA.strokeStyle = css(scale(wood, 0.72), 0.7); L.gA.lineWidth = 0.5;
        for (const k of [0.32, 0.58]) L.gA.stroke(poly(rim.map(([x, y]) => [mix(c[0], x, k), mix(c[1], y, k)])));
        L.gA.beginPath(); L.gA.moveTo(c[0], c[1]); L.gA.lineTo(mix(c[0], rim[3][0], 0.8), mix(c[1], rim[3][1], 0.8)); L.gA.stroke();
        // Snow caught on top of it.
        L.gA.fillStyle = css(look.snowLit, 0.7);
        const t = at(0, d * 0.5);
        L.gA.beginPath(); L.gA.ellipse(t[0], t[1], Math.abs(rim[0][0] - rim[7][0]) * 0.32, Math.max(0.6, Math.abs(rim[0][1] - rim[4][1]) * 0.12), 0, Math.PI, TAU); L.gA.fill();
    }
    // Fieldstone: a footing or a chimney's face, stones in courses, mortar between.
    function stones(L, ctx, at, a0, a1, h0, h1, base, R) {
        const { look } = ctx, g = L.gA;
        const face = poly([at(a0, h0), at(a1, h0), at(a1, h1), at(a0, h1)]);
        fill(L, face, css(scale(base, 0.62)));
        for (let h = h0; h < h1 - 0.02;) {
            const hh = Math.min(h1 - h, 0.14 + R() * 0.12);
            for (let a = a0 + (R() - 0.5) * 0.1; a < a1;) {
                const w = 0.22 + R() * 0.3, q = [at(Math.max(a0, a + 0.02), h + 0.02), at(Math.min(a1, a + w - 0.02), h + 0.02), at(Math.min(a1, a + w - 0.02), h + hh - 0.02), at(Math.max(a0, a + 0.02), h + hh - 0.02)];
                const c = lerp(scale(base, 0.85 + R() * 0.35), [92, 84, 74], R() * 0.25);
                const p = new Path2D(), cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
                p.moveTo(...q[0]); for (let i = 1; i <= 4; i++) { const A = q[i % 4], B = q[(i - 1) % 4]; p.quadraticCurveTo(B[0] + (A[0] - B[0]) * 0.5 + (cx - (A[0] + B[0]) / 2) * -0.15, B[1] + (A[1] - B[1]) * 0.5 + (cy - (A[1] + B[1]) / 2) * -0.15, A[0], A[1]); }
                g.fillStyle = lin(g, 0, q[2][1], 0, q[0][1], [[0, css(lerp(c, look.snowLit, 0.12))], [1, css(scale(c, 0.7))]]); g.fill(p);
                a += w;
            }
            h += hh;
        }
    }
    // A window: trim, glass that holds the lamplight (warm plate) and a
    // little sky (amb), curtains tied back, muntins, a sill with its snow.
    function window_(L, ctx, at, w, base, R) {
        const { look } = ctx, gA = L.gA, gW = L.gW;
        const a0 = w.wall === 'front' ? w.u0 : w.v0, a1 = w.wall === 'front' ? w.u1 : w.v1;
        const trim = poly([at(a0 - 0.09, w.h0 - 0.1), at(a1 + 0.09, w.h0 - 0.1), at(a1 + 0.09, w.h1 + 0.1), at(a0 - 0.09, w.h1 + 0.1)]);
        fill(L, trim, css(scale(look.trunk, 1.3)));
        const glass = poly([at(a0, w.h0), at(a1, w.h0), at(a1, w.h1), at(a0, w.h1)]);
        const top = at((a0 + a1) / 2, w.h1), bot = at((a0 + a1) / 2, w.h0);
        fill(L, glass, lin(gA, top[0], top[1], bot[0], bot[1], [[0, css(lerp(look.sky[1], look.sky[2], 0.5))], [0.6, css(scale(look.sky[1], 0.7))], [1, css(scale(look.sky[0], 0.8))]]),
            gW ? lin(gW, top[0], top[1], bot[0], bot[1], [[0, grey(0.7)], [0.55, grey(1)], [1, grey(0.82)]]) : BLACK);
        if (gW) {
            // Curtains tied back at the sides, and the room's shadows low in the glass.
            gW.save(); gW.clip(glass);
            for (const [c0, c1] of [[a0, a0 + (a1 - a0) * 0.2], [a1 - (a1 - a0) * 0.2, a1]]) {
                const cp = new Path2D(), A = at(c0, w.h1), B = at(c1, w.h1), M = at((c0 + c1) / 2 + (c0 === a0 ? -0.04 : 0.04), mix(w.h0, w.h1, 0.4)), Z = at(c0 === a0 ? a0 : a1, w.h0);
                cp.moveTo(...A); cp.lineTo(...B); cp.quadraticCurveTo(M[0], M[1], c0 === a0 ? at(c0 + 0.02, w.h0 + 0.15)[0] : at(c1 - 0.02, w.h0 + 0.15)[0], at(c0, w.h0 + 0.15)[1]); cp.lineTo(...Z); cp.closePath();
                gW.fillStyle = grey(0.42); gW.fill(cp);
            }
            gW.fillStyle = lin(gW, 0, bot[1] - (bot[1] - top[1]) * 0.3, 0, bot[1], [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.45)']]); gW.fill(glass);
            gW.restore();
        }
        // Muntins: a grid of thin bars, dark against the light.
        gA.lineCap = 'butt';
        const bar = (A, B, wd) => { const p = new Path2D(); p.moveTo(...A); p.lineTo(...B); for (const g of [gA, gW]) { if (!g) continue; g.strokeStyle = g === gA ? css(scale(look.trunk, 1.1)) : BLACK; g.lineWidth = wd; g.stroke(p); } };
        const wd = Math.max(0.8, Math.abs(at(a0, w.h0)[0] - at(a0 + 0.05, w.h0)[0]));
        for (let i = 1; i < w.cols; i++) { const a = mix(a0, a1, i / w.cols); bar(at(a, w.h0), at(a, w.h1), wd); }
        for (let j = 1; j < w.rows; j++) { const h = mix(w.h0, w.h1, j / w.rows); bar(at(a0, h), at(a1, h), wd); }
        // The sill and the snow on it, lit from the glass above.
        const sill = poly([at(a0 - 0.14, w.h0 - 0.12), at(a1 + 0.14, w.h0 - 0.12), at(a1 + 0.14, w.h0 - 0.02), at(a0 - 0.14, w.h0 - 0.02)]);
        fill(L, sill, css(scale(look.trunk, 1.5)));
        const sn = new Path2D(), A = at(a0 - 0.12, w.h0 - 0.03), B = at(a1 + 0.12, w.h0 - 0.03), hgt = Math.abs(at(a0, w.h0)[1] - at(a0, w.h0 + 0.09)[1]);
        sn.moveTo(A[0], A[1]); sn.bezierCurveTo(A[0], A[1] - hgt, B[0], B[1] - hgt * 1.3, B[0], B[1]); sn.closePath();
        fill(L, sn, css(look.snowLit), grey(0.5), BLACK, grey(0.3));
    }
    // A plank door, the wreath on it if it's up.
    function door(L, ctx, P, d, decor) {
        const { look } = ctx, g = L.gA;
        const p = poly([P(d.u0, 0, d.h0), P(d.u1, 0, d.h0), P(d.u1, 0, d.h1), P(d.u0, 0, d.h1)]);
        fill(L, p, css(scale(look.trunk, 1.7)), BLACK, grey(0.04));
        g.strokeStyle = css(scale(look.trunk, 0.8)); g.lineWidth = 0.7;
        for (let i = 1; i < 5; i++) { const u = mix(d.u0, d.u1, i / 5); g.beginPath(); g.moveTo(...P(u, 0, d.h0)); g.lineTo(...P(u, 0, d.h1)); g.stroke(); }
        for (const h of [0.75, 1.85]) { g.lineWidth = 1.6; g.beginPath(); g.moveTo(...P(d.u0 + 0.05, 0, h)); g.lineTo(...P(d.u1 - 0.05, 0, h)); g.stroke(); }
        const latch = P(d.u1 - 0.12, 0, 1.25);
        g.fillStyle = css([20, 18, 18]); g.beginPath(); g.arc(latch[0], latch[1], Math.max(0.8, Math.abs(P(0, 0, 0)[1] - P(0, 0, 0.03)[1])), 0, TAU); g.fill();
        if (decor.has('wreath')) wreath(L, ctx, P((d.u0 + d.u1) / 2, -0.02, 1.85), Math.abs(P(0, 0, 0)[1] - P(0, 0, 0.27)[1]));
    }
    // A wreath of fir, berries, a deep red bow (never pink).
    function wreath(L, ctx, [x, y], r) {
        const { look } = ctx, g = L.gA, R = rng(Math.round(x * 7 + y));
        const ring = new Path2D(); ring.arc(x, y, r, 0, TAU); ring.arc(x, y, r * 0.5, 0, TAU, true);
        fill(L, ring, css(lerp(look.green, [30, 60, 40], 0.5)), BLACK, grey(0.25));
        for (let i = 0; i < 26; i++) {
            const a = R() * TAU, rr = r * (0.55 + R() * 0.4), px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
            g.strokeStyle = css(lerp(look.greenLit, [60, 96, 64], R() * 0.5), 0.9); g.lineWidth = Math.max(0.6, r * 0.12);
            g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + 1.4) * r * 0.25, py + Math.sin(a + 1.4) * r * 0.25); g.stroke();
        }
        for (let i = 0; i < 7; i++) { const a = R() * TAU, rr = r * (0.6 + R() * 0.3); fill(L, ellipse(x + Math.cos(a) * rr, y + Math.sin(a) * rr, r * 0.09, r * 0.09), css([120, 18, 14]), BLACK, grey(0.3)); }
        const bow = new Path2D(), by = y + r * 0.82;
        bow.moveTo(x, by); bow.quadraticCurveTo(x - r * 0.55, by - r * 0.35, x - r * 0.45, by + r * 0.15); bow.closePath();
        bow.moveTo(x, by); bow.quadraticCurveTo(x + r * 0.55, by - r * 0.35, x + r * 0.45, by + r * 0.15); bow.closePath();
        bow.moveTo(x - r * 0.06, by); bow.lineTo(x - r * 0.25, by + r * 0.6); bow.lineTo(x - r * 0.1, by + r * 0.55); bow.closePath();
        bow.moveTo(x + r * 0.06, by); bow.lineTo(x + r * 0.25, by + r * 0.6); bow.lineTo(x + r * 0.1, by + r * 0.55); bow.closePath();
        fill(L, bow, css([128, 16, 14]), BLACK, grey(0.35));
    }
    // The porch: floor boards, steps down to the path, round posts, the rail
    // with snow along it.
    function porch(L, ctx, P, s, R) {
        const { look, lay } = ctx, cab = ctx.cam.cabin, Pr = lay.ops.porch, gA = L.gA;
        const eh = C.porchEave(cab, Pr.depth), fl = Pr.floor, v = -Pr.depth;
        // The floor's front face and its top.
        fill(L, poly([P(Pr.u0, v, 0), P(Pr.u1, v, 0), P(Pr.u1, v, fl), P(Pr.u0, v, fl)]), css(lerp(look.log, look.logLit, 0.4)));
        // Snow drifted against the porch's front, up to its boards, lumpy.
        const drift = [];
        for (let i = 0; i <= 24; i++) { const t = i / 24, u = mix(Pr.u0 - 0.4, Pr.u1 + 0.4, t), inSteps = u > Pr.steps[0] - 0.1 && u < Pr.steps[1] + 0.1; drift.push(P(u, v - 0.05, inSteps ? 0.02 : fl * (0.55 + 0.35 * Math.sin(t * 9 + 1.3) * Math.sin(t * 4)))); }
        for (let i = 24; i >= 0; i--) { const t = i / 24, u = mix(Pr.u0 - 0.4, Pr.u1 + 0.4, t), q = C.cabinPoint(cab, u, v - 0.7, 0); drift.push(C.project(ctx.cam, q.x, C.ground(ctx.cam, q.x, q.z), q.z)); }
        const dp = poly(drift);
        fill(L, dp, lin(gA, 0, drift[6][1], 0, drift[40][1], [[0, css(lerp(look.snow, look.snowLit, 0.7))], [1, css(look.snow)]]), grey(0.12), grey(0.08), grey(0.5));
        occlude(ctx, cab.z - 2.6, g => g.fill(dp));
        fill(L, poly([P(Pr.u0, v, fl), P(Pr.u1, v, fl), P(Pr.u1, 0, fl), P(Pr.u0, 0, fl)]), css(lerp(scale(look.trunk, 2.2), look.snow, 0.3)), grey(0.06), grey(0.08));
        // Snow drifted on the floor's edge and banked under it.
        // Steps.
        for (let i = 0; i < 2; i++) {
            const h = fl * (1 - (i + 1) / 3), dv = v - 0.32 * (i + 1);
            fill(L, poly([P(Pr.steps[0], dv, 0), P(Pr.steps[1], dv, 0), P(Pr.steps[1], dv, h), P(Pr.steps[0], dv, h)]), css(scale(look.trunk, 1.3)));
            fill(L, poly([P(Pr.steps[0], dv, h), P(Pr.steps[1], dv, h), P(Pr.steps[1], dv + 0.32, h), P(Pr.steps[0], dv + 0.32, h)]), css(lerp(look.snow, look.snowLit, 0.6)), grey(0.08), grey(0.12), grey(0.2));
        }
        // Posts: round, from the floor to the beam.
        const posts = [Pr.u0 + 0.08, Pr.steps[0] - 0.05, Pr.steps[1] + 0.05, Pr.u1 - 0.08];
        const post = u => {
            const A = P(u, v + 0.08, fl), B = P(u, v + 0.08, eh - 0.05), wd = s * 0.16;
            const p = poly([[A[0] - wd / 2, A[1]], [A[0] + wd / 2, A[1]], [B[0] + wd / 2, B[1]], [B[0] - wd / 2, B[1]]]);
            fill(L, p, lin(gA, A[0] - wd / 2, 0, A[0] + wd / 2, 0, [[0, css(look.logLit)], [0.6, css(look.log)], [1, css(scale(look.log, 0.6))]]));
            occlude(ctx, ctx.cam.cabin.z - 3.5, g => g.fill(p));
        };
        // The beam under the porch roof's edge.
        const beam = poly([P(Pr.u0, v + 0.05, eh - 0.05), P(Pr.u1, v + 0.05, eh - 0.05), P(Pr.u1, v + 0.05, eh - 0.25), P(Pr.u0, v + 0.05, eh - 0.25)]);
        fill(L, beam, css(scale(look.log, 0.9)));
        for (const u of posts) post(u);
        // The rail: a top rail and rustic balusters, snow along the top.
        for (const [a, b] of [[Pr.u0 + 0.08, Pr.steps[0] - 0.05], [Pr.steps[1] + 0.05, Pr.u1 - 0.08]]) {
            for (let u = a + 0.16; u < b - 0.08; u += 0.16) {
                const A = P(u, v + 0.08, fl), B = P(u, v + 0.08, fl + 0.88);
                gA.strokeStyle = css(scale(look.log, 0.95)); gA.lineWidth = Math.max(0.7, s * 0.045);
                gA.beginPath(); gA.moveTo(...A); gA.lineTo(...B); gA.stroke();
                for (const g of [L.gW, L.gD]) if (g) { g.strokeStyle = BLACK; g.lineWidth = Math.max(0.7, s * 0.045); g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke(); }
            }
            const top = poly([P(a, v + 0.08, fl + 0.86), P(b, v + 0.08, fl + 0.86), P(b, v + 0.08, fl + 0.96), P(a, v + 0.08, fl + 0.96)]);
            fill(L, top, css(look.logLit));
            const sn = new Path2D(), A = P(a, v + 0.08, fl + 0.96), B = P(b, v + 0.08, fl + 0.96);
            sn.moveTo(A[0], A[1] + 0.5); for (let t = 0; t <= 1.001; t += 0.1) { const pt = P(mix(a, b, t), v + 0.08, fl + 0.96 + 0.07 + 0.03 * Math.sin(t * 17)); sn.lineTo(pt[0], pt[1]); } sn.lineTo(B[0], B[1] + 0.5); sn.closePath();
            fill(L, sn, css(look.snowLit), grey(0.12), grey(0.25), grey(0.45));
            occlude(ctx, ctx.cam.cabin.z - 3.5, g => { g.fill(top); g.fill(sn); });
        }
    }
    // A thick, soft edge of snow along a roof's eave: its top at `top(t)`,
    // its rounded lower lip at `lip(t)`, lit from above, shaded below.
    function snowEdge(L, ctx, top, lip, R, front) {
        const { look } = ctx, n = 40, up = [], down = [];
        for (let i = 0; i <= n; i++) { const t = i / n, a = top(t); up.push([a[0], a[1] - (R() * 0.6)]); }
        for (let i = n; i >= 0; i--) { const t = i / n, b = lip(t), sag = Math.sin(t * Math.PI * (3 + (front ? 4 : 1))) * 0.8 + (R() - 0.5) * 1.2; down.push([b[0], b[1] + sag]); }
        const p = poly([...up, ...down]);
        const y0 = Math.min(...up.map(q => q[1])), y1 = Math.max(...down.map(q => q[1]));
        fill(L, p, lin(L.gA, 0, y0, 0, y1, [[0, css(lerp(look.snowLit, WHITE, 0.1))], [0.45, css(look.snowLit)], [1, css(lerp(look.snow, look.shadow, 0.35))]]), grey(0.06), grey(0.1), grey(0.35));
        occlude(ctx, ctx.cam.cabin.z - 2.5, g => g.fill(p));
    }
    // The snow on the steep roof: soft swells, a slumped band where it has crept.
    function roofSnowTexture(L, ctx, steep, P, R, [v0, v1], hw, ridge, ts) {
        const { look } = ctx, g = L.gA, Lc = ctx.cam.cabin.L;
        const at = (u, t) => P(u, mix(v0, v1, t), mix(hw, ridge, t) + ts);       // t: 0 the eave, 1 the ridge
        const px = Math.abs(P(0, 0, 0)[0] - P(1, 0, 0)[0]);                     // px per metre along the roof
        g.save(); g.clip(steep); g.lineCap = 'round';
        // Soft swells in the load, lit on top, shaded under.
        for (let i = 0; i < 18; i++) {
            const u = R() * Lc, t = 0.1 + R() * 0.8, [x, y] = at(u, t), r = px * (1 + R() * 1.8);
            for (const [dy, c, a] of [[r * 0.12, lerp(look.snow, look.shadow, 0.35), 0.22], [-r * 0.06, lerp(look.snowLit, WHITE, 0.1), 0.2]]) {
                const gr = g.createRadialGradient(x, y + dy, 0, x, y + dy, r);
                gr.addColorStop(0, css(c, a)); gr.addColorStop(1, css(c, 0));
                g.save(); g.translate(x, y + dy); g.scale(1, 0.3); g.translate(-x, -y - dy); g.fillStyle = gr; g.fillRect(x - r, y + dy - r, r * 2, r * 2); g.restore();
            }
        }
        // Brushwork down the fall line, cooler toward the ridge.
        for (let i = 0; i < 260; i++) {
            const u = R() * Lc, t = R(), t2 = Math.max(0, t - 0.05 - R() * 0.12), A = at(u, t), B = at(u + (R() - 0.5) * 0.15, t2);
            g.strokeStyle = css(lerp(lerp(look.snowLit, look.snow, t * 0.8), R() < 0.5 ? WHITE : look.shadow, R() * 0.25), 0.22 + R() * 0.15);
            g.lineWidth = Math.max(0.8, px * (0.05 + R() * 0.1));
            g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
        }
        // Wind-scoured patches near the ridge, the shakes showing through.
        for (let i = 0; i < 5; i++) {
            const u = 0.6 + R() * (Lc - 1.6), t = 0.7 + R() * 0.25, w = 0.6 + R() * 1.4, [x, y] = at(u, t), [xb, yb] = at(u + w, t);
            g.strokeStyle = css(lerp(look.snow, look.shadow, 0.5), 0.35); g.lineWidth = Math.max(1.2, px * 0.12);
            g.beginPath(); g.moveTo(x, y); g.lineTo(xb, yb); g.stroke();
            g.strokeStyle = css(scale(look.trunk, 1.2), 0.5); g.lineWidth = Math.max(0.6, px * 0.03);
            for (let k = 0; k < 3; k++) { const [sx, sy] = at(u + w * (0.15 + k * 0.3), t); g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + px * 0.25, sy); g.stroke(); }
        }
        // Darker toward the ridge (the load faces the sky less steeply there).
        const [, yr] = at(Lc / 2, 1), [, ye] = at(Lc / 2, 0);
        g.fillStyle = lin(g, 0, yr, 0, ye, [[0, css(look.shadow, 0.28)], [0.5, css(look.shadow, 0.06)], [1, css(look.shadow, 0)]]);
        g.fill(steep);
        g.restore();
    }
    // Christmas morning: a runner's two lines and hoofprints across the roof's snow by the chimney.
    function roofTracks(L, ctx, P) {
        const { look } = ctx, g = L.gA, cab = ctx.cam.cabin, ridge = C.cabinRidge(cab), D = cab.D;
        g.strokeStyle = css(lerp(look.shadow, look.snow, 0.4), 0.8); g.lineWidth = 1;
        for (const off of [0.5, 1.2]) { g.beginPath(); for (let t = 0; t <= 1.001; t += 0.05) { const u = mix(0.4, cab.L * 0.7, t), v = mix(0.6, D / 2 - 0.3, Math.sin(t * Math.PI) * 0.5 + off * 0.1), q = P(u, v, mix(cab.hw, ridge, v / (D / 2)) + 0.43); t ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); }
        g.fillStyle = css(lerp(look.shadow, look.snow, 0.3), 0.7);
        for (let i = 0; i < 22; i++) { const u = 0.9 + i * 0.22, v = 1.6 + Math.sin(i) * 0.15, q = P(u, v, mix(cab.hw, ridge, v / (D / 2)) + 0.43); g.beginPath(); g.ellipse(q[0], q[1], 1.1, 0.6, 0, 0, TAU); g.fill(); }
    }
    // Icicles hanging from an edge: tapered, varied, a glint along each.
    function icicles(L, ctx, at, s, R, n, k = 1) {
        const { look } = ctx;
        for (let i = 0; i < n; i++) {
            const t = (i + R()) / n; if (R() < 0.3) continue;
            const [x, y] = at(t), len = s * (0.06 + Math.pow(R(), 2.2) * 0.55) * k, wd = Math.max(0.8, s * (0.025 + R() * 0.025));
            const p = poly([[x - wd, y - 1], [x + wd, y - 1], [x + wd * 0.15, y + len], [x - wd * 0.1, y + len]]);
            fill(L, p, css(lerp(look.snowLit, [210, 232, 255], 0.3), 0.85), grey(0.55), grey(0.45), grey(0.25));
            L.gA.strokeStyle = css(WHITE, 0.5); L.gA.lineWidth = 0.5; L.gA.beginPath(); L.gA.moveTo(x - wd * 0.3, y); L.gA.lineTo(x, y + len * 0.8); L.gA.stroke();
        }
    }
    // How far the flue's mouth stands above the chimney's top, m (the smoke and sparks leave from it).
    const FLUE_TOP = 0.42;
    // The chimney: fieldstone up the gable end, wide at the hearth, its
    // stack narrower above a sloped shoulder, a cap with snow on it.
    function chimney(L, ctx, P, s, R) {
        const { look, lay } = ctx, ch = lay.ops.chimney, cab = ctx.cam.cabin;
        const sh = cab.hw - 0.2, out = ch.out, w0 = ch.v0 - 0.2, w1 = ch.v1 + 0.2;
        // The hearth's part (wide) then the stack.
        for (const [a0, a1, o, h0, h1] of [[w0, w1, out + 0.15, 0, sh], [ch.v0, ch.v1, out, sh, ch.top]]) {
            stones(L, ctx, (a, h) => P(-o, a, h), a0, a1, h0, h1, look.stoneLit, R);                 // facing the lake, in the moon
            stones(L, ctx, (u, h) => P(-u, a0, h), 0.02, o, h0, h1, look.stone, R);                  // facing us
            occlude(ctx, cab.z - 4, g => g.fill(poly([P(-o, a0, h0), P(-o, a1, h0), P(-o, a1, h1), P(-o, a0, h1)])));
        }
        // Snow on the shoulder and the cap.
        const shoulder = poly([P(-out - 0.2, w0 - 0.05, sh), P(-out - 0.2, w1 + 0.05, sh), P(-out - 0.2, w1 + 0.05, sh + 0.12), P(-out - 0.2, w0 - 0.05, sh + 0.16)]);
        fill(L, shoulder, css(look.snowLit), BLACK, BLACK, grey(0.5));
        const capA = P(-out - 0.06, ch.v0 - 0.06, ch.top), capB = P(-out - 0.06, ch.v1 + 0.06, ch.top), capC = P(-0.0, ch.v0 - 0.06, ch.top);
        fill(L, poly([capA, capB, P(-out - 0.06, ch.v1 + 0.06, ch.top + 0.08), P(-out - 0.06, ch.v0 - 0.06, ch.top + 0.08)]), css(scale(look.stone, 0.8)));
        const cap = new Path2D(); cap.moveTo(capA[0], capA[1] - 1); cap.bezierCurveTo(capA[0], capA[1] - s * 0.2, capB[0], capB[1] - s * 0.22, capB[0], capB[1] - 1); cap.lineTo(capC[0], capC[1] - 1); cap.closePath();
        fill(L, cap, css(lerp(look.snowLit, WHITE, 0.1)), BLACK, BLACK, grey(0.7));
        // The flue: a clay liner standing out of the cap's snow, its mouth dark; the smoke leaves from it.
        const fu = -out / 2, fv = (ch.v0 + ch.v1) / 2, fb = P(fu, fv, ch.top + 0.12), ft = P(fu, fv, ch.top + FLUE_TOP), fw = s * 0.15;
        const clay = lerp(look.stone, [104, 78, 60], 0.3);
        fill(L, poly([[fb[0] - fw, fb[1]], [fb[0] + fw, fb[1]], [ft[0] + fw, ft[1]], [ft[0] - fw, ft[1]]]), css(clay));
        fill(L, poly([[fb[0] + fw * 0.25, fb[1]], [fb[0] + fw, fb[1]], [ft[0] + fw, ft[1]], [ft[0] + fw * 0.25, ft[1]]]), css(scale(clay, 0.72)));   // its shaded side
        fill(L, ellipse(ft[0], ft[1], fw * 1.08, Math.max(0.8, fw * 0.32)), css(scale(clay, 1.15)));                                            // the rim
        fill(L, ellipse(ft[0], ft[1], fw * 0.72, Math.max(0.5, fw * 0.2)), css([10, 9, 10]));                                                  // the mouth
        const drift = new Path2D(); drift.ellipse(fb[0], fb[1], fw * 1.7, Math.max(1, s * 0.07), 0, Math.PI, TAU); drift.closePath();
        fill(L, drift, css(lerp(look.snowLit, WHITE, 0.1)), BLACK, BLACK, grey(0.7));                                                         // snow banked round its foot
    }
    // The woodpile under its lean-to: split logs stacked, their ends to us.
    function woodpile(L, ctx, P, s) {
        const { look, lay } = ctx, wp = lay.ops.woodpile, R = rng(lay.seed * 61 + 2), g = L.gA;
        const roofF = 1.95;
        // Back posts, the stack's face, its ends.
        const face = poly([P(wp.u0, wp.v0, 0), P(wp.u1, wp.v0, 0), P(wp.u1, wp.v0, wp.h), P(wp.u0, wp.v0, wp.h)]);
        fill(L, face, css(scale(look.trunk, 0.7)), grey(0.02));
        g.save(); g.clip(face);
        const rr = 0.075;
        for (let h = rr; h < wp.h; h += rr * 1.75) for (let u = wp.u0 + rr * (R() + 0.3); u < wp.u1; u += rr * (1.7 + R() * 0.5)) {
            const c = P(u, wp.v0 - 0.01, h), r = Math.abs(P(u, wp.v0, h)[1] - P(u, wp.v0, h + rr)[1]) * (0.8 + R() * 0.35);
            const split = R();
            const end = new Path2D();
            if (split < 0.4) end.ellipse(c[0], c[1], r, r * 0.92, 0, 0, TAU);
            else { const a = R() * TAU; end.moveTo(c[0], c[1]); end.arc(c[0], c[1], r * 1.1, a, a + (split < 0.75 ? Math.PI : Math.PI * 0.6)); end.closePath(); }
            g.fillStyle = css(lerp([132, 106, 78], look.snow, 0.15), 1); g.fill(end);
            g.fillStyle = css(lerp([150, 124, 92], look.snowLit, 0.2), 0.6); g.save(); g.clip(end); g.fillRect(c[0] - r, c[1] - r, r * 2, r * 0.8); g.restore();
            g.strokeStyle = css([40, 30, 24], 0.8); g.lineWidth = 0.6; g.stroke(end);
        }
        g.restore();
        // Recolour the stack under the night's light: wood is pale but it's dark out.
        g.save(); g.clip(face); g.globalCompositeOperation = 'multiply'; g.fillStyle = css(lerp(look.snow, [255, 255, 255], 0.35)); g.fill(face); g.restore();
        // Snow on the top row; posts; the lean-to's roof edge, thick with snow.
        for (const u of [wp.u0 - 0.05, wp.u1 + 0.05]) {
            const A = P(u, wp.v0 - 0.12, 0), B = P(u, wp.v0 - 0.12, roofF), wd = s * 0.12;
            fill(L, poly([[A[0] - wd / 2, A[1]], [A[0] + wd / 2, A[1]], [B[0] + wd / 2, B[1]], [B[0] - wd / 2, B[1]]]), css(look.logLit));
        }
        snowEdge(L, ctx, t => P(mix(wp.u0 - 0.35, wp.u1 + 0.35, t), wp.v0 - 0.35, roofF + 0.28), t => P(mix(wp.u0 - 0.35, wp.u1 + 0.35, t), wp.v0 - 0.3, roofF - 0.06), R, true);
        fill(L, poly([P(wp.u0 - 0.35, wp.v0 - 0.3, roofF - 0.06), P(wp.u1 + 0.35, wp.v0 - 0.3, roofF - 0.06), P(wp.u1 + 0.35, wp.v0 - 0.3, roofF - 0.16), P(wp.u0 - 0.35, wp.v0 - 0.3, roofF - 0.16)]), css(scale(look.trunk, 1.2)));
        icicles(L, ctx, t => P(mix(wp.u0 - 0.3, wp.u1 + 0.3, t), wp.v0 - 0.3, roofF - 0.16), s, R, 14, 0.6);
        ctx.bank(wp.u0 - 0.5, wp.v0 - 0.2, wp.u1 + 0.5, wp.v0 - 0.2, 0.35);
    }
    // A runner sled leaning on the porch rail by the steps: slats, red runners curled at the front.
    function sled(L, ctx, P, s) {
        const { look, lay } = ctx, Pr = lay.ops.porch, u = Pr.steps[1] + 0.55, v = -Pr.depth - 0.25;
        const A = P(u, v, 0.02), B = P(u + 0.32, v - 0.05, 1.02), wd = s * 0.38;
        const nx = (B[1] - A[1]), ny = -(B[0] - A[0]), nl = Math.hypot(nx, ny) || 1, ox = nx / nl * wd / 2, oy = ny / nl * wd / 2;
        const deck = poly([[A[0] - ox, A[1] - oy], [A[0] + ox, A[1] + oy], [B[0] + ox, B[1] + oy], [B[0] - ox, B[1] - oy]]);
        fill(L, deck, css(lerp([120, 86, 52], look.snow, 0.35)), BLACK, grey(0.12));
        const g = L.gA;
        g.strokeStyle = css(lerp([70, 48, 30], look.shadow, 0.3)); g.lineWidth = 0.7;
        for (let i = 1; i < 4; i++) { const t = i / 4; g.beginPath(); g.moveTo(A[0] + ox * (2 * t - 1), A[1] + oy * (2 * t - 1)); g.lineTo(B[0] + ox * (2 * t - 1), B[1] + oy * (2 * t - 1)); g.stroke(); }
        for (const sd of [-1.15, 1.15]) {
            const run = new Path2D();
            run.moveTo(A[0] + ox * sd, A[1] + oy * sd); run.lineTo(B[0] + ox * sd, B[1] + oy * sd);
            run.quadraticCurveTo(B[0] + ox * sd + (B[0] - A[0]) * 0.18, B[1] + oy * sd + (B[1] - A[1]) * 0.18, B[0] + ox * sd * 0.6 + (B[0] - A[0]) * 0.06, B[1] + oy * sd + (B[1] - A[1]) * 0.12);
            for (const pg of [[g, css(lerp([150, 30, 22], look.shadow, 0.35))], [L.gD, grey(0.15)], [L.gW, BLACK]]) { if (!pg[0]) continue; pg[0].strokeStyle = pg[1]; pg[0].lineWidth = Math.max(1, s * 0.05); pg[0].lineCap = 'round'; pg[0].stroke(run); }
        }
        fill(L, ellipse(B[0], B[1] - 1, wd * 0.5, wd * 0.12), css(look.snowLit), BLACK, BLACK, grey(0.4));
    }
    // Christmas Day: presents on the porch by the door, lit by the lantern (no pink paper).
    function presents(L, ctx, P, s) {
        const { look, lay } = ctx, d = lay.ops.door, R = rng(lay.seed + 1225);
        const papers = [[150, 26, 24], [26, 96, 56], [176, 136, 44], [34, 64, 140], [200, 196, 186]];
        for (let i = 0; i < 4; i++) {
            const u = d.u1 + 0.2 + i * 0.36, sz = 0.26 + R() * 0.16, A = P(u, -0.5 - R() * 0.4, 0.45), w = sz * s, h = w * (0.7 + R() * 0.5), paper = papers[i % 5];
            const box = poly([[A[0] - w / 2, A[1]], [A[0] + w / 2, A[1]], [A[0] + w / 2, A[1] - h], [A[0] - w / 2, A[1] - h]]);
            fill(L, box, css(lerp(paper, look.shadow, 0.5)), BLACK, grey(0.45 * (paper[0] + paper[1] + paper[2]) / 500 + 0.1));
            fill(L, poly([[A[0] - w * 0.08, A[1]], [A[0] + w * 0.08, A[1]], [A[0] + w * 0.08, A[1] - h], [A[0] - w * 0.08, A[1] - h]]), css(lerp([220, 200, 120], look.shadow, 0.45)), BLACK, grey(0.5));
        }
    }

    // ---- The near layer ----------------------------------------------------------------------
    // A drift across the foot of the picture, its top a cornice the wind
    // has carved (a lip overhanging a blue hollow), rising into the
    // corners; dry stalks and willow twigs through it; a big spruce at the
    // side we half see.
    function paintNear(L, ctx) {
        const { cam, lay, look } = ctx, g = L.gA, W = cam.W, H = cam.H, Hu = cam.Hu, R = rng(lay.seed * 5 + 9), x0 = L.x0, x1 = L.x0 + L.w;
        const base = Hu * (cam.portrait ? 0.96 : 0.95);
        const top = x => base - Hu * 0.075 * Math.pow(Math.abs(x / W - 0.45) * 2, 2.4) - Hu * 0.012 * Math.sin(x / W * 6 + lay.seed) - Hu * 0.006 * Math.sin(x / W * 17 + lay.seed * 2);
        const body = new Path2D(); body.moveTo(x0, H + 2);
        for (let x = x0; x <= x1 + 4; x += 4) body.lineTo(x, top(x));
        body.lineTo(x1, H + 2); body.closePath();
        const tone = c => lerp(c, look.haze, haze(look, 6) * 0.5);
        // Modelled: its top (the lip) faces the sky and the moon, its face
        // toward us turns away into blue shade, a hollow scooped under the lip.
        const lipC = tone(lerp(look.snowLit, WHITE, 0.14)), faceC = tone(lerp(look.snow, look.snowLit, 0.3)), deepC = lerp(look.shadow, [10, 16, 40], 0.25);
        fill(L, body, lin(g, 0, base - Hu * 0.08, 0, H, [[0, css(lipC)], [0.1, css(lerp(lipC, faceC, 0.55))], [0.28, css(faceC)], [1, css(lerp(faceC, deepC, 0.5))]]), BLACK, BLACK,
            lin(L.gS, 0, base - Hu * 0.08, 0, H, [[0, grey(0.6)], [0.15, grey(0.25)], [1, grey(0.1)]]));
        g.save(); g.clip(body);
        g.lineCap = 'round';
        // The hollow under the cornice's lip, then the lip's lit edge.
        for (let x = x0; x < x1; x += 3) {
            const y = top(x), y2 = top(x + 3);
            g.strokeStyle = css(deepC, 0.35); g.lineWidth = 9;
            g.beginPath(); g.moveTo(x, y + 9); g.lineTo(x + 3, y2 + 9); g.stroke();
            g.strokeStyle = css(lipC, 0.75); g.lineWidth = 3;
            g.beginPath(); g.moveTo(x, y + 1.6); g.lineTo(x + 3, y2 + 1.6); g.stroke();
        }
        // Sastrugi: wind-carved ripples across the face, each a crest lit
        // along its top and a blue shadow in its lee, bigger nearer.
        for (let i = 0; i < 150; i++) {
            const x = x0 + R() * (x1 - x0), t = R(), y = top(x) + 12 + t * t * (H - top(x)), k = 0.4 + (y - base) / (H - base + 1);
            const len = (30 + R() * 110) * k, bow = (2 + R() * 5) * k, a = (R() - 0.5) * 0.12;
            const ca = Math.cos(a), sa = Math.sin(a), A = [x - len / 2 * ca, y - len / 2 * sa], B = [x + len / 2 * ca, y + len / 2 * sa], M = [x, y - bow];
            g.strokeStyle = css(deepC, 0.4); g.lineWidth = (2 + R() * 3) * k;
            g.beginPath(); g.moveTo(A[0], A[1] + 2 * k); g.quadraticCurveTo(M[0], M[1] + 3 * k, B[0], B[1] + 2 * k); g.stroke();
            g.strokeStyle = css(lerp(faceC, lipC, 0.6 + R() * 0.3), 0.7); g.lineWidth = (1.2 + R() * 1.8) * k;
            g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(M[0], M[1], B[0], B[1]); g.stroke();
        }
        // Soft swells catching a little light, and the snow's grain.
        for (let i = 0; i < 40; i++) {
            const x = x0 + R() * (x1 - x0), y = top(x) + 20 + R() * (H - top(x)), rx = 40 + R() * 140, ry = rx * (0.08 + R() * 0.06);
            const gr = g.createRadialGradient(x, y, 0, x, y, rx);
            gr.addColorStop(0, css(R() < 0.6 ? lipC : deepC, 0.14)); gr.addColorStop(1, css(lipC, 0));
            g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.fillRect(x - rx, y - rx, rx * 2, rx * 2); g.restore();
        }
        g.restore();
        // Dry grass and willow twigs.
        for (let i = 0; i < 34; i++) {
            const x = x0 + (i < 17 ? R() * 0.32 : 0.62 + R() * 0.38) * (x1 - x0), y = top(x) + 3 + R() * 14;
            const h = Hu * (0.025 + R() * 0.07), lean = (R() - 0.5) * 0.6, willow = R() < 0.3;
            g.strokeStyle = css(willow ? lerp([58, 36, 28], look.shadow, 0.35) : lerp([84, 70, 50], look.shadow, 0.4)); g.lineWidth = willow ? 1.4 : 0.6 + R() * 0.8;
            g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.3, y - h * 0.6, x + lean * h, y - h); g.stroke();
            if (willow) for (let k = 0; k < 3; k++) { const t = 0.4 + k * 0.2, bx = x + lean * h * t * t, by = y - h * t; g.lineWidth = 0.7; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (R() - 0.3) * h * 0.3, by - h * 0.25); g.stroke(); }
            else if (R() < 0.5) { g.fillStyle = css(lerp([96, 80, 56], look.shadow, 0.3)); g.beginPath(); g.ellipse(x + lean * h, y - h, 1.4, 3.2, lean, 0, TAU); g.fill(); g.fillStyle = css(tone(look.snowLit), 0.8); g.beginPath(); g.ellipse(x + lean * h, y - h - 2.4, 1.6, 1.1, 0, 0, TAU); g.fill(); }
        }
        L.top = top;
    }

    // Brush widths per layer (CSS px at a 900 px tall screen, × size).
    const WIDTHS = { sky: [30, 15, 7], hills: [24, 12, 6, 3], land: [18, 9, 4.5, 2.2], near: [24, 12, 6, 3] };

    // ---- Sprites -------------------------------------------------------------------------------
    // A puff of wood smoke: a soft, lumpy disc, baked once per tone.
    function smokePuff(r, col, seed) {
        const c = canvas(r * 2, r * 2), g = c.getContext('2d'), R = rng(seed);
        for (let i = 0; i < 9; i++) {
            const a = R() * TAU, d = r * 0.35 * R(), x = r + Math.cos(a) * d, y = r + Math.sin(a) * d, rr = r * (0.4 + R() * 0.3);
            const gr = g.createRadialGradient(x, y, 0, x, y, rr);
            gr.addColorStop(0, css(col, 0.22)); gr.addColorStop(0.6, css(col, 0.1)); gr.addColorStop(1, css(col, 0));
            g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
        }
        return c;
    }
    // A strip of aurora: its colour from the lower border (bottom) to the
    // top, a soft falloff across, baked once per teal mix and strength.
    // soft: the veil the rays stand in, wider, its hem eased in.
    function auroraSprite(teal, act, soft = false) {
        const w = soft ? 32 : 16, h = 256, c = canvas(w, h), g = c.getContext('2d');
        const gr = g.createLinearGradient(0, h, 0, 0);
        for (const [i, [v, col, a]] of C.auroraProfile(teal, act).entries()) if (!(soft && i === 1)) gr.addColorStop(v, css(col, clamp(a * (soft ? 0.8 : 1), 0, 1)));
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'destination-in';
        g.fillStyle = lin(g, 0, 0, w, 0, [[0, 'rgba(0,0,0,0)'], [0.25, 'rgba(0,0,0,0.35)'], [0.5, 'rgba(0,0,0,1)'], [0.75, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]);
        g.fillRect(0, 0, w, h);
        return c;
    }
    // A snowflake for the day: against a bright sky and bright snow a soft
    // white glow vanishes, so a day flake is a white core with a faint grey
    // rim (it reads on the snow as the core reads on the sky); soft: a near
    // flake out of focus, a bigger, fainter disc with a soft edge.
    function dayFlake(r, soft = false) {
        const c = canvas(r * 2, r * 2), g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
        const stops = soft ? [[0, [250, 251, 253], 0.75], [0.55, [244, 246, 250], 0.6], [0.8, [176, 184, 198], 0.25], [1, [176, 184, 198], 0]]
            : [[0, [255, 255, 255], 1], [0.5, [250, 251, 254], 0.95], [0.7, [150, 158, 174], 0.4], [1, [150, 158, 174], 0]];
        for (const [v, col, a] of stops) gr.addColorStop(v, css(col, a));
        g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
        return c;
    }
    // The faint light a curtain throws down into the dark sky under its hem, baked once.
    function underSprite() {
        const w = 32, h = 64, c = canvas(w, h), g = c.getContext('2d');
        g.fillStyle = lin(g, 0, 0, 0, h, [[0, 'rgba(122,222,142,0.4)'], [0.35, 'rgba(112,206,146,0.12)'], [1, 'rgba(100,190,150,0)']]);
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'destination-in';
        g.fillStyle = lin(g, 0, 0, w, 0, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]);
        g.fillRect(0, 0, w, h);
        return c;
    }

    return { LOOKS, PAN, WIDTHS, FLUE_TOP, underpaint, lanternAt, smokePuff, auroraSprite, underSprite, dayFlake, haze };
})();
