// Lone Tree (SPEC §10.48): the painting. Christmas Village's method (§10.41),
// cut to four depth layers: every shape is filled into two plates at once,
// `amb` (lit by the sky and the moon: cool) and `warm` (lit by the tree's
// lights alone, black where they don't reach), then brushed, broad to fine,
// each stroke taking the colour under its middle and running along the
// form until that colour changes (LoneLogic.run), painted into both plates
// with the same geometry. A frame adds `warm` to `amb` at the lights'
// level, so the pool on the snow, the near sides of the neighbours' trunks
// and the rims of the boughs come up as the tree lights up, and take the
// lights' colour.
//
// Each layer is then baked at three or four blur steps (blur only here,
// never per frame); the manager cross-fades the two steps either side of
// the blur its depth needs at the focus, so a rack costs a few blits.

const LoneArt = (() => {
    const { TAU, clamp, mix, smooth, rng } = LoneLogic;

    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
    const css = (c, a = 1) => `rgba(${clamp(c[0], 0, 255) | 0},${clamp(c[1], 0, 255) | 0},${clamp(c[2], 0, 255) | 0},${+a.toFixed(4)})`;
    const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
    const BLACK = 'rgb(0,0,0)';
    // The lights' light, baked white: the palette's colour multiplies it (LoneLogic.poolTint).
    const WARM = [255, 255, 255];

    // ---- The looks ---------------------------------------------------------------------------
    // Colours for the hour: the night (the default), the blue hour, a grey snowy day.
    const LOOKS = {
        night: {
            sky: [[5, 8, 22], [12, 19, 44], [26, 38, 70]], band: null, cloud: [34, 44, 70], cloudLit: [70, 82, 112],
            haze: [28, 38, 66], vis: 900, snow: [58, 72, 108], snowLit: [92, 108, 148], shadow: [22, 28, 54],
            green: [7, 13, 15], greenLit: [16, 27, 31], trunk: [16, 12, 12], stars: 1, moon: 1, warm: 1, flake: [190, 204, 236], flakeA: 0.42,
        },
        dusk: {
            sky: [[10, 22, 66], [30, 58, 128], [86, 112, 168]], band: [178, 152, 112], cloud: [52, 70, 120], cloudLit: [100, 116, 160],
            haze: [60, 84, 140], vis: 650, snow: [90, 112, 166], snowLit: [134, 154, 206], shadow: [38, 52, 104],
            green: [12, 22, 27], greenLit: [28, 44, 50], trunk: [32, 25, 24], stars: 0.35, moon: 0.7, warm: 0.85, flake: [214, 224, 246], flakeA: 0.45,
        },
        day: {
            sky: [[142, 150, 164], [168, 175, 186], [190, 195, 204]], band: null, cloud: [158, 165, 177], cloudLit: [196, 200, 208],
            haze: [170, 177, 189], vis: 280, snow: [196, 203, 215], snowLit: [228, 232, 240], shadow: [140, 152, 176],
            green: [22, 36, 32], greenLit: [42, 60, 54], trunk: [44, 36, 32], stars: 0, moon: 0, warm: 0.3, flake: [246, 248, 252], flakeA: 0.7,
        },
    };
    const haze = (look, z) => 1 - Math.exp(-z / look.vis);

    // ---- Blur, without a pixel read ------------------------------------------------------------
    // ctx.filter where the browser has it (Chrome, Android), else down and
    // up again (WebKit has none): either way, only while baking.
    let FILTER = null;
    function hasFilter() {
        if (FILTER !== null) return FILTER;
        try {
            const c = canvas(12, 1), g = c.getContext('2d', { willReadFrequently: true });
            g.filter = 'blur(2px)'; g.fillStyle = '#fff'; g.fillRect(6, 0, 2, 1);
            FILTER = g.getImageData(1, 0, 1, 1).data[3] > 0;
        } catch { FILTER = false; }
        return FILTER;
    }
    // A blurred copy of `src` (device px) for a blur disc of radius r
    // (device px), stored small: a blurred picture needs few pixels.
    // opaque: fill the edges, so a full layer doesn't darken there.
    function blurred(src, r, opaque) {
        const s = clamp(3 / r, 0.04, 1), w = Math.max(2, Math.ceil(src.width * s)), h = Math.max(2, Math.ceil(src.height * s));
        let from = src;
        // Halve first, for a clean shrink.
        while (from.width * 0.5 > w * 1.5) { const half = canvas(from.width / 2, from.height / 2), hg = half.getContext('2d'); hg.imageSmoothingQuality = 'high'; hg.drawImage(from, 0, 0, half.width, half.height); from = half; }
        const out = canvas(w, h), g = out.getContext('2d');
        g.imageSmoothingQuality = 'high';
        if (hasFilter()) {
            g.filter = `blur(${(0.5 * r * s).toFixed(2)}px)`;
            g.drawImage(from, 0, 0, w, h);
            g.filter = 'none';
        } else {
            const tiny = canvas(w / 2, h / 2), tg = tiny.getContext('2d');
            tg.imageSmoothingQuality = 'high'; tg.drawImage(from, 0, 0, tiny.width, tiny.height);
            g.drawImage(tiny, 0, 0, w, h);
        }
        if (opaque) { g.globalCompositeOperation = 'destination-over'; g.drawImage(from, 0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
        return out;
    }

    // ---- Layers --------------------------------------------------------------------------------
    // A layer: a box on the screen (CSS px), painted at ps device px per
    // CSS px into `amb` and, inside its own smaller box, `warm`.
    function makeLayer(name, depth, box, ps, warmBox) {
        const L = { name, depth, ps, x0: box.x0, y0: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 };
        L.ambU = canvas(L.w * ps, L.h * ps);
        L.gA = L.ambU.getContext('2d');
        L.gA.setTransform(ps, 0, 0, ps, -L.x0 * ps, -L.y0 * ps);
        if (warmBox) {
            const wx0 = Math.max(box.x0, warmBox.x0), wy0 = Math.max(box.y0, warmBox.y0), wx1 = Math.min(box.x1, warmBox.x1), wy1 = Math.min(box.y1, warmBox.y1);
            if (wx1 > wx0 + 4 && wy1 > wy0 + 4) {
                Object.assign(L, { wx0, wy0, ww: wx1 - wx0, wh: wy1 - wy0 });
                L.warmU = canvas(L.ww * ps, L.wh * ps);
                L.gW = L.warmU.getContext('2d');
                L.gW.setTransform(ps, 0, 0, ps, -wx0 * ps, -wy0 * ps);
                L.gW.fillStyle = BLACK;
            }
        }
        return L;
    }
    // Draw the same thing into both plates: fn(g, warm) is called with each context.
    function both(L, fn) { fn(L.gA, false); if (L.gW) fn(L.gW, true); }

    // ---- A snow-laden fir ----------------------------------------------------------------------
    // Tiers of drooping boughs, each with snow loaded along its top in
    // broken pads and a few clumps hanging from its tips, on a short trunk.
    // In its own px: foot at (0, 0), up is −y. Returns each tier's shapes
    // (painted bottom to top, so each skirt hangs over the tier below and
    // shades it), the needle tufts along its edge, and the whole as
    // Path2Ds (for the warm plate and the masks).
    function firShapes(R, hp, wp, o = {}) {
        const n = clamp(Math.round(hp / (o.hero ? 5 : 7)), 4, o.hero ? 22 : hp > 300 ? 28 : 15);
        const trunkH = hp * (o.hero ? 0.05 : 0.07), crown = hp - trunkH;
        const body = new Path2D(), snow = new Path2D(), trunk = new Path2D(), tiers = [];
        trunk.rect(-wp * 0.045, -trunkH * 1.6, wp * 0.09, trunkH * 1.7);
        const snowy = o.snow ?? 0.8, fine = hp > 70;
        for (let i = 0; i < n; i++) {
            const s = (i + 1) / n;
            const yB = -trunkH - crown * (1 - s) * (0.96 + R() * 0.04);
            const span = crown / n * (o.hero ? 2.0 : 2.3);
            const apexY = i === 0 ? -hp : yB - span, apexX = (R() - 0.5) * wp * 0.03;
            const hw = wp / 2 * Math.pow(s, o.hero ? 0.8 : 0.9) * (0.82 + R() * 0.36);
            const droop = span * (0.2 + R() * 0.16);
            const lx = -hw * (0.9 + R() * 0.2), rx = hw * (0.9 + R() * 0.2);
            const ly = yB + droop * (0.7 + R() * 0.6), ry = yB + droop * (0.7 + R() * 0.6);
            const cl = [apexX - hw * (0.25 + R() * 0.2), apexY + span * (0.45 + R() * 0.2)], cr = [apexX + hw * (0.25 + R() * 0.2), apexY + span * (0.45 + R() * 0.2)];
            const T = { body: new Path2D(), pads: [], tufts: [], apexY, yB: Math.max(ly, ry), span, hw };
            const draw = p => {
                p.moveTo(apexX, apexY);
                p.quadraticCurveTo(cl[0], cl[1], lx, ly);
                for (const [x, y] of edge) p.lineTo(x, y);
                p.quadraticCurveTo(cr[0], cr[1], apexX, apexY);
                p.closePath();
            };
            // The ragged lower edge: boughs hanging at their own lengths,
            // a sag between them, never in a row.
            const edge = [], k = 3 + Math.floor(hw / (fine ? 7 : 12));
            for (let j = 1; j <= k; j++) {
                const t = j / k, x = mix(lx, rx, t), base = mix(ly, ry, t) - droop * 0.55 * Math.sin(t * Math.PI);
                const seg = (rx - lx) / k, hang = Math.min(seg * 0.7, (0.15 + Math.pow(R(), 1.6) * 0.55) * span * 0.26), mid = x - seg * (0.3 + R() * 0.4);
                edge.push([mid - seg * 0.42, base + hang * 0.35], [mid - seg * 0.14, base + hang * (0.8 + R() * 0.2)], [mid + seg * (0.05 + R() * 0.15), base + hang], [mid + seg * 0.38, base + hang * 0.3], [x, base - span * 0.06 * R()]);
                // Needle tufts at the bough's tip: short strokes, down and out.
                if (fine) for (let q = 0; q < 3; q++) {
                    const a = Math.PI / 2 + (t - 0.5) * 1.2 + (R() - 0.5) * 0.9, l = span * (0.08 + R() * 0.12);
                    const sx = mid + (R() - 0.5) * seg * 0.7, sy = base + hang * (0.3 + R() * 0.6);
                    T.tufts.push([sx, sy - l * 0.3, sx + Math.cos(a) * l, sy + Math.sin(a) * l, R()]);
                }
            }
            draw(T.body); draw(body);
            // Snow loaded on the boughs in broken pads along each upper edge,
            // out toward the tips (not up the middle of the tree), sagging
            // between the boughs, and clumps hanging from the edge.
            const tierSnow = R() < 0.08 ? 0 : snowy * (0.6 + R() * 0.9);
            if (tierSnow > 0.05) {
                const th = crown / n * (0.24 + 0.42 * tierSnow) * (0.7 + R() * 0.6);
                const q = (t, c, ex, ey) => [mix(mix(apexX, c[0], t), mix(c[0], ex, t), t), mix(mix(apexY, c[1], t), mix(c[1], ey, t), t)];
                for (const [c, ex, ey, dir] of [[cl, lx, ly, 1], [cr, rx, ry, -1]]) {
                    let t0 = (i === 0 ? 0 : 0.1) + R() * 0.2;
                    while (t0 < 0.9) {
                        const t1 = Math.min(0.98, t0 + 0.3 + R() * 0.45), up = [], down = [], pad = new Path2D();
                        for (let j = 0; j <= 7; j++) { const [x, y] = q(mix(t0, t1, j / 7), c, ex, ey); up.push([x, y - th * (0.15 + 0.25 * Math.sin(j / 7 * Math.PI)) * (0.7 + R() * 0.6)]); }
                        for (let j = 7; j >= 0; j--) {
                            const t = mix(t0, t1, j / 7), p = q(t, c, ex, ey), end = Math.sin(j / 7 * Math.PI);
                            down.push([p[0] + dir * th * 0.12, p[1] + th * (0.25 + 0.85 * end) * (0.55 + 0.7 * R())]);
                        }
                        const pts = [...up, ...down];
                        pad.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts) pad.lineTo(x, y); pad.closePath();
                        snow.addPath(pad);
                        const ys = pts.map(p => p[1]);
                        T.pads.push({ path: pad, y0: Math.min(...ys), y1: Math.max(...ys) });
                        t0 = t1 + 0.04 + R() * 0.16;
                    }
                }
                const clumps = Math.floor(hw / 11 * tierSnow + R());
                for (let j = 0; j < clumps; j++) {
                    const t = 0.1 + R() * 0.8, x = mix(lx, rx, t) * 0.9, y = mix(ly, ry, t) - droop * 0.6 * Math.sin(t * Math.PI) - span * 0.1;
                    const r = crown / n * (0.12 + R() * 0.16), pad = new Path2D();
                    pad.ellipse(x, y, r * (1 + R() * 0.5), r * 0.6, (R() - 0.5) * 0.4, 0, TAU);
                    snow.addPath(pad);
                    T.pads.push({ path: pad, y0: y - r * 0.6, y1: y + r * 0.6 });
                }
            }
            tiers.push(T);
        }
        return { body, snow, trunk, tiers, n };
    }

    // Paint one fir into a layer's plates. f: { x, z, h, w, seed } (world),
    // where on screen: px, py (foot), hp, wp (px). light: { warm (0..1 at
    // its middle), side (−1 the tree is to its left, 1 right, 0 behind
    // it), moonSide } and the look. Drawn on its own pair of canvases
    // first, so its light falls on it alone.
    function paintFir(L, f, px, py, hp, wp, look, light, o = {}) {
        const R = rng(f.seed), ps = L.ps, pad = 4;
        const S = firShapes(R, hp, wp, { hero: o.hero, snow: o.snow ?? (0.65 + R() * 0.35) });
        const bw = wp * 1.3 + pad * 2, bh = hp * 1.14 + pad * 2;
        const ox = bw / 2, oy = hp * 1.06 + pad;              // the foot, in the sprite
        const amb = canvas(bw * ps, bh * ps), ga = amb.getContext('2d');
        ga.setTransform(ps, 0, 0, ps, ox * ps, oy * ps);
        const hz = o.haze ?? 0;
        const tone = c => lerp(c, look.haze, hz);
        const green = lerp(look.green, look.greenLit, 0.15 + R() * 0.25);
        const deep = tone(scale(green, 0.45)), top = tone(lerp(green, look.greenLit, 0.75)), mid = tone(green);
        const snowTop = tone(lerp(look.snowLit, [255, 255, 255], 0.08)), snowMid = tone(lerp(look.snow, look.snowLit, 0.45)), snowUnder = tone(lerp(look.shadow, look.snow, 0.25));
        ga.fillStyle = css(tone(look.trunk)); ga.fill(S.trunk);
        ga.lineCap = 'round';
        // Bottom to top: each tier's skirt shades the tier below it, then
        // the tier itself, light on its upper boughs to dark under its
        // edge, its needles, its snow.
        for (let i = S.tiers.length - 1; i >= 0; i--) {
            const T = S.tiers[i];
            ga.save(); ga.translate(0, T.span * 0.14); ga.fillStyle = css(deep, 0.7); ga.fill(T.body); ga.restore();
            const g = ga.createLinearGradient(0, T.apexY, 0, T.yB + T.span * 0.2);
            g.addColorStop(0, css(top)); g.addColorStop(0.55, css(mid)); g.addColorStop(1, css(deep));
            ga.fillStyle = g; ga.fill(T.body);
            for (const [x0, y0, x1, y1, v] of T.tufts) {
                ga.strokeStyle = css(v < 0.6 ? deep : mid, 0.9); ga.lineWidth = Math.max(0.6, hp / 260);
                ga.beginPath(); ga.moveTo(x0, y0); ga.lineTo(x1, y1); ga.stroke();
            }
            for (const P of T.pads) {
                const sg = ga.createLinearGradient(0, P.y0, 0, P.y1);
                sg.addColorStop(0, css(snowTop)); sg.addColorStop(0.45, css(snowMid)); sg.addColorStop(1, css(snowUnder));
                ga.fillStyle = sg; ga.fill(P.path);
            }
        }
        // Moonlight from its side, shade on the other; a little sky on top, dark at the foot.
        ga.setTransform(ps, 0, 0, ps, 0, 0);
        ga.globalCompositeOperation = 'source-atop';
        const ms = light.moonSide;
        const gh = ga.createLinearGradient(ms < 0 ? 0 : bw, 0, ms < 0 ? bw : 0, 0);
        gh.addColorStop(0, css(look.snowLit, 0.2 * look.moon + 0.05)); gh.addColorStop(0.45, 'rgba(0,0,0,0)'); gh.addColorStop(1, css([4, 6, 14], 0.45));
        ga.fillStyle = gh; ga.fillRect(0, 0, bw, bh);
        const gv = ga.createLinearGradient(0, 0, 0, bh);
        gv.addColorStop(0, css(look.snowLit, 0.08)); gv.addColorStop(0.6, 'rgba(0,0,0,0)'); gv.addColorStop(1, css([4, 6, 14], 0.35));
        ga.fillStyle = gv; ga.fillRect(0, 0, bw, bh);
        ga.globalCompositeOperation = 'source-over';
        const x = px - ox, y = py - oy;
        L.gA.drawImage(amb, x, y, bw, bh);
        // The tree's light on it: its near side bright, falling off across it.
        if (L.gW && x + bw > L.wx0 && x < L.wx0 + L.ww && y + bh > L.wy0 && y < L.wy0 + L.wh) {
            const warm = canvas(bw * ps, bh * ps), gw = warm.getContext('2d');
            gw.setTransform(ps, 0, 0, ps, ox * ps, oy * ps);
            const I = light.warm, side = light.side;
            const grad = (alb) => {
                const g = gw.createLinearGradient(-wp / 2, 0, wp / 2, 0);
                const near = scale(WARM, alb * I), far = scale(WARM, alb * I * (1 - 0.9 * Math.abs(side)));
                g.addColorStop(0, css(side < 0 ? near : far)); g.addColorStop(1, css(side < 0 ? far : near));
                return g;
            };
            if (o.hero) {
                // The tree lit from within by its own bulbs: the boughs glow
                // round each light, the snow on them most.
                gw.fillStyle = css(scale(WARM, 0.16)); gw.fill(S.trunk); gw.fill(S.body);
                gw.fillStyle = css(scale(WARM, 0.34)); gw.fill(S.snow);
                gw.globalCompositeOperation = 'source-atop';
                for (const b of o.bulbs) {
                    const r = b.rp * (b.front > 0 ? 1 : 0.7), a = b.front > -0.2 ? 0.75 : 0.25;
                    const g = gw.createRadialGradient(b.dx, b.dy, 0, b.dx, b.dy, r);
                    g.addColorStop(0, css(WARM, a)); g.addColorStop(1, css(WARM, 0));
                    gw.fillStyle = g; gw.fillRect(b.dx - r, b.dy - r, r * 2, r * 2);
                }
                gw.globalCompositeOperation = 'source-over';
            } else {
                gw.fillStyle = grad(0.12); gw.fill(S.trunk);
                gw.fillStyle = grad(0.2); gw.fill(S.body);
                gw.fillStyle = grad(0.85); gw.fill(S.snow);
            }
            L.gW.drawImage(warm, x, y, bw, bh);
        } else if (L.gW) {
            // Out of its light: black, so what is behind doesn't shine through.
            L.gW.save(); L.gW.translate(px, py); L.gW.fillStyle = BLACK; L.gW.fill(S.body); L.gW.fill(S.snow); L.gW.fill(S.trunk); L.gW.restore();
        }
        return S;
    }

    // A far fir: a few strokes, no light of its own (it is all haze).
    function farFir(g, R, x, y, h, w, col, snowCol) {
        g.fillStyle = col;
        g.beginPath(); g.moveTo(x, y - h);
        const n = 3 + Math.floor(h / 8);
        for (let i = 1; i <= n; i++) { const t = i / n; g.lineTo(x - w / 2 * t * (0.85 + R() * 0.3), y - h + h * t); g.lineTo(x - w / 2 * t * 0.55, y - h + h * t - h / n * 0.25); }
        for (let i = n; i >= 1; i--) { const t = i / n; g.lineTo(x + w / 2 * t * 0.55, y - h + h * t - h / n * 0.25); g.lineTo(x + w / 2 * t * (0.85 + R() * 0.3), y - h + h * t); }
        g.closePath(); g.fill();
        if (snowCol && h > 5) {
            g.fillStyle = snowCol;
            for (let i = 1; i <= n; i++) { const t = (i - 0.6) / n, yy = y - h + h * t; g.fillRect(x - w / 2 * t * 0.6, yy, w * t * 0.6, Math.max(0.6, h / n * 0.28)); }
        }
    }

    // ---- The picture ---------------------------------------------------------------------------
    // Paint every layer's underpainting for a camera and layout. o: { look,
    // ps, moon (bool), phase (0..1), festive ('eve' | 'day' | null) }.
    // Returns { layers: { far, mid, near, fore }, crestY }.
    function underpaint(cam, lay, o) {
        const look = LOOKS[o.look] || LOOKS.night, ps = o.ps, W = cam.W, H = cam.H, T = cam.tree;
        const depths = LoneLogic.layerDepths(cam);
        const margin = name => Math.ceil(LoneLogic.PAN[name] * W * 0.5) + 2;
        const moonSide = lay.moon.u < 0.5 ? -1 : 1;
        const zC = lay.zCrest;
        // The slope's crest across the screen.
        const crest = [];
        for (let px = -40; px <= W + 40; px += 4) crest.push([px, LoneLogic.groundY(cam, LoneLogic.worldX(cam, px, zC), zC)]);
        const crestY = Math.max(...crest.map(p => p[1])), crestTop = Math.min(...crest.map(p => p[1]));

        // ---- far: the sky, the moon, the far hills ----
        const mf = margin('far');
        const far = makeLayer('far', depths.far, { x0: -mf, y0: 0, x1: W + mf, y1: Math.min(H, crestY + 30) }, ps, null);
        paintSky(far, cam, lay, look, o, crestTop);
        paintRidges(far, cam, lay, look, crestTop, crestY);

        // ---- mid: the slope, its firs, the tree ----
        const mm = margin('mid');
        const reach = 19;
        const wb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        for (let a = 0; a < TAU; a += TAU / 24) {
            const x = T.x + Math.cos(a) * reach, z = Math.max(20, T.z + Math.sin(a) * reach);
            for (const y of [LoneLogic.ground(x, z, cam.k), LoneLogic.ground(x, z, cam.k) + 12]) {
                const [sx, sy] = LoneLogic.project(cam, x, y, z);
                wb.x0 = Math.min(wb.x0, sx); wb.x1 = Math.max(wb.x1, sx); wb.y0 = Math.min(wb.y0, sy); wb.y1 = Math.max(wb.y1, sy);
            }
        }
        const firTops = lay.firs.filter(f => f.layer === 'mid').map(f => LoneLogic.groundY(cam, f.x, f.z) - cam.fpx * f.h / f.z);
        const midTop = Math.max(0, Math.min(crestTop - 10, LoneLogic.sy(cam, T.y + T.h + 0.6, T.z) - 10, ...firTops) - 4);
        const mid = makeLayer('mid', depths.mid, { x0: -mm, y0: midTop, x1: W + mm, y1: H }, ps, wb);
        paintSlope(mid, cam, lay, look, o, moonSide, crest);

        // ---- near: a snowy bank in front of us, a few big firs at the sides ----
        const mn = margin('near');
        const near = makeLayer('near', depths.near, { x0: -mn, y0: 0, x1: W + mn, y1: H }, ps, null);
        paintNear(near, cam, lay, look, moonSide);
        // The bank and the big firs are in front of every path.
        for (const m of o.masks || []) m.g.drawImage(near.ambU, near.x0, near.y0, near.w, near.h);

        // ---- fore: boughs hanging in front of the lens ----
        const mo = margin('fore');
        const fore = makeLayer('fore', depths.fore, { x0: -mo, y0: 0, x1: W + mo, y1: H }, ps, { x0: -mo, y0: 0, x1: W + mo, y1: H });
        paintFore(fore, cam, lay, look, moonSide);

        return { layers: { far, mid, near, fore }, crestY, crestTop };
    }

    function paintSky(L, cam, lay, look, o, crestTop) {
        const g = L.gA, W = cam.W, H = cam.H, R = rng(lay.seed * 31 + 7);
        const x0 = L.x0, x1 = L.x0 + L.w, top = 0, bot = L.y0 + L.h;
        const sky = g.createLinearGradient(0, top, 0, crestTop + 10);
        sky.addColorStop(0, css(look.sky[0])); sky.addColorStop(0.55, css(look.sky[1])); sky.addColorStop(1, css(look.sky[2]));
        g.fillStyle = sky; g.fillRect(x0, top, x1 - x0, bot - top);
        if (look.band) {
            // The last of the day low over the hills: amber, never rose.
            const b = g.createLinearGradient(0, crestTop - H * 0.16, 0, crestTop + 6);
            b.addColorStop(0, css(look.band, 0)); b.addColorStop(1, css(look.band, 0.55));
            g.fillStyle = b; g.fillRect(x0, crestTop - H * 0.16, x1 - x0, H * 0.16 + 10);
        }
        // Stars, fewer toward the hills.
        if (look.stars > 0) {
            const n = Math.round(W * crestTop / 900 * look.stars);
            for (let i = 0; i < n; i++) {
                const x = x0 + R() * (x1 - x0), y = Math.pow(R(), 1.4) * (crestTop - 8);
                const m = Math.pow(R(), 3), a = look.stars * (0.25 + 0.75 * m) * (1 - y / crestTop * 0.7);
                g.fillStyle = css(lerp([200, 214, 255], [255, 240, 214], R()), a);
                const r = 0.35 + m * 1.0;
                g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
            }
        }
        // The moon, faint, with its phase, and its haze.
        if (o.moon && look.moon > 0) {
            const mx = lay.moon.u * W, my = lay.moon.v * cam.Hu, mr = Math.max(5, H * 0.018);
            const halo = g.createRadialGradient(mx, my, 0, mx, my, mr * 14);
            halo.addColorStop(0, css([170, 184, 226], 0.32 * look.moon)); halo.addColorStop(0.25, css([120, 140, 200], 0.1 * look.moon)); halo.addColorStop(1, css([90, 110, 170], 0));
            g.fillStyle = halo; g.fillRect(mx - mr * 14, my - mr * 14, mr * 28, mr * 28);
            moonDisc(g, mx, my, mr, o.phase ?? 0.5, look.moon);
        }
        // Low cloud in long soft strands, its underside catching the moon (and later the tree's glow).
        const strands = 7;
        for (let i = 0; i < strands; i++) {
            const cy = crestTop * (0.12 + R() * 0.62), cx = x0 + R() * (x1 - x0), w = W * (0.25 + R() * 0.4), h = H * (0.012 + R() * 0.02);
            for (let j = 0; j < 12; j++) {
                const ex = cx + (R() - 0.5) * w, ey = cy + (R() - 0.5) * h * 1.5, rx = w * (0.1 + R() * 0.16), ry = h * (0.5 + R() * 0.7);
                const gr = g.createRadialGradient(ex, ey, 0, ex, ey, rx);
                gr.addColorStop(0, css(lerp(look.cloud, look.cloudLit, R() * 0.5), 0.22)); gr.addColorStop(1, css(look.cloud, 0));
                g.save(); g.translate(ex, ey); g.scale(1, ry / rx); g.translate(-ex, -ey);
                g.fillStyle = gr; g.fillRect(ex - rx, ey - rx, rx * 2, rx * 2);
                g.restore();
            }
        }
    }

    // The moon with its phase: the lit part, the rest a faint earthshine.
    function moonDisc(g, x, y, r, phase, a) {
        g.save();
        g.fillStyle = css([60, 70, 100], 0.35 * a);
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        // The terminator: an ellipse across the disc.
        const k = Math.cos(phase * TAU), waxing = phase < 0.5;
        g.beginPath();
        g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !waxing);
        g.ellipse(x, y, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === waxing);
        g.closePath();
        g.fillStyle = css([236, 234, 220], 0.92 * a);
        g.fill();
        // A few seas.
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = css([170, 170, 168], 0.35 * a);
        for (const [dx, dy, s] of [[-0.3, -0.25, 0.28], [0.15, 0.1, 0.22], [-0.05, 0.35, 0.18], [0.35, -0.3, 0.14]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, s * r, 0, TAU); g.fill(); }
        g.restore();
    }

    // The far hills: four ridges, the farthest palest, firs in ranks on the nearer three.
    function paintRidges(L, cam, lay, look, crestTop, crestY) {
        const g = L.gA, W = cam.W, H = cam.H, x0 = L.x0, x1 = L.x0 + L.w, bot = L.y0 + L.h;
        const ys = [0.012, 0.042, 0.075, 0.11];
        for (let i = lay.ridges.length - 1; i >= 0; i--) {
            const rd = lay.ridges[i], R = rng(lay.seed * 13 + i * 101);
            const hz = clamp(haze(look, rd.depth) * 1.05, 0, 0.97);
            const yRef = crestTop - H * ys[i];
            const yAt = x => yRef - H * rd.amp * (0.6 * Math.sin(x / W * rd.f1 + rd.p1) + 0.4 * Math.sin(x / W * rd.f2 + rd.p2));
            const snowC = lerp(lerp(look.snow, look.snowLit, 0.3), look.haze, hz), forest = lerp(lerp(look.green, look.snow, 0.18), look.haze, hz);
            g.fillStyle = css(snowC);
            g.beginPath(); g.moveTo(x0, bot);
            for (let x = x0; x <= x1 + 6; x += 6) g.lineTo(x, yAt(x));
            g.lineTo(x1, bot); g.closePath(); g.fill();
            // Shade down the hill's face toward the crest in front (it falls away into its own valley).
            const sh = g.createLinearGradient(0, yRef - H * rd.amp, 0, bot);
            sh.addColorStop(0, css(look.haze, 0)); sh.addColorStop(1, css(lerp(look.shadow, look.haze, hz), 0.5));
            g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(x0, yRef - H * 0.1, x1 - x0, bot); g.restore();
            if (!rd.trees) continue;
            // Firs: ranks along and below the ridge, gaps of open snow.
            const th = cam.fpx * 11 / rd.depth;
            if (th < 2) continue;
            const rows = 3 + (2 - i);
            for (let row = 0; row < rows; row++) {
                const dy = row * th * 0.45;
                for (let x = x0 - th; x < x1 + th; x += th * (0.32 + R() * 0.4)) {
                    if (Math.sin(x / W * 9 + rd.p2 + row) > 0.72) continue;     // a glade
                    const h = th * (0.6 + R() * 0.6);
                    farFir(g, R, x, yAt(x) + dy + h * 0.15, h, h * 0.42, css(lerp(forest, look.haze, R() * 0.12)), css(lerp(lerp(look.snow, look.snowLit, 0.5), look.haze, hz), 0.7));
                }
            }
        }
    }

    // The middle slope: snow in strips by depth (so the rolls and the haze
    // come out of the geometry), the shadows the firs cast from the moon and
    // from the tree's light, the footprints, then every fir far to near with
    // the tree among them.
    function paintSlope(L, cam, lay, look, o, moonSide, crest) {
        const T = cam.tree, W = cam.W, k = cam.k, zC = lay.zCrest;
        const gA = L.gA, gW = L.gW;
        const tint = (z, c) => lerp(c, look.haze, haze(look, z) * 0.9);
        // Strips of snow, far to near.
        const step = 6;
        const zs = [];
        for (let z = zC; z > 20; z -= Math.max(0.5, z * 0.025)) zs.push(z);
        zs.push(16);
        // The crest edge first: the snow there catches the sky.
        for (let s = 0; s < zs.length - 1; s++) {
            const z1 = zs[s], z0 = zs[s + 1];
            for (let px = L.x0 - step; px < L.x0 + L.w + step; px += step) {
                const xa1 = LoneLogic.worldX(cam, px, z1), xb1 = LoneLogic.worldX(cam, px + step, z1);
                const xa0 = LoneLogic.worldX(cam, px, z0), xb0 = LoneLogic.worldX(cam, px + step, z0);
                const p = [[px, LoneLogic.groundY(cam, xa1, z1)], [px + step, LoneLogic.groundY(cam, xb1, z1)], [px + step, LoneLogic.groundY(cam, xb0, z0) + 0.6], [px, LoneLogic.groundY(cam, xa0, z0) + 0.6]];
                const zm = (z0 + z1) / 2, xm = LoneLogic.worldX(cam, px + step / 2, zm);
                // The snow's facing: rolls toward the moon brighter; toward us a little brighter too.
                const dgx = (LoneLogic.ground(xm + 0.5, zm, k) - LoneLogic.ground(xm - 0.5, zm, k));
                const lit = clamp(0.45 - dgx * moonSide * 1.8 + (zm > zC - 4 ? 0.15 : 0), 0, 1);
                const col = tint(zm, lerp(look.shadow, look.snowLit, mix(0.35, 0.85, lit)));
                gA.fillStyle = css(col);
                gA.beginPath(); gA.moveTo(p[0][0], p[0][1]); for (let j = 1; j < 4; j++) gA.lineTo(p[j][0], p[j][1]); gA.closePath(); gA.fill();
                if (gW) {
                    const d = Math.hypot(xm - T.x, (zm - T.z)), w = LoneLogic.warmAt(d);
                    const face = clamp(0.75 + (dgx * Math.sign(T.x - xm)) * 0.8, 0.4, 1.1);
                    gW.fillStyle = w > 0.004 ? css(scale(WARM, 0.92 * w * face)) : BLACK;
                    gW.beginPath(); gW.moveTo(p[0][0], p[0][1]); for (let j = 1; j < 4; j++) gW.lineTo(p[j][0], p[j][1]); gW.closePath(); gW.fill();
                }
            }
        }
        // Soft drifts: long low mounds lit on the moon's side.
        const R = rng(lay.seed * 7 + 3);
        for (let i = 0; i < 26; i++) {
            const z = 24 + R() * (zC - 30), x = (R() - 0.5) * z * W / cam.fpx * 1.3;
            const [px, py] = [LoneLogic.sx(cam, x, z), LoneLogic.groundY(cam, x, z)];
            const rx = cam.fpx * (2 + R() * 4) / z, ry = rx * 0.12;
            const gr = gA.createLinearGradient(px - rx, 0, px + rx, 0);
            const lit = tint(z, look.snowLit), sh = tint(z, look.shadow);
            gr.addColorStop(moonSide < 0 ? 0 : 1, css(lit, 0.35)); gr.addColorStop(0.5, css(lit, 0.08)); gr.addColorStop(moonSide < 0 ? 1 : 0, css(sh, 0.3));
            gA.fillStyle = gr; gA.beginPath(); gA.ellipse(px, py, rx, ry, 0, 0, TAU); gA.fill();
        }
        // Shadows on the snow: each fir's from the moon (long, thrown
        // toward us and away from the moon), and those near the tree from
        // its light (thrown straight away from it).
        const mdx = -moonSide * 0.55, mdz = -0.83;
        const quad = (g, pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let j = 1; j < pts.length; j++) g.lineTo(pts[j][0], pts[j][1]); g.closePath(); g.fill(); };
        const shadowShape = (x, z, w, dx, dz, len) => {
            const nx = -dz, nz = dx, pts = [];
            for (const [a, s] of [[0, -1], [0, 1], [1, 1.5], [1, -1.5]]) {
                const wx = x + dx * len * a + nx * w * 0.5 * s, wz = z + dz * len * a + nz * w * 0.5 * s;
                pts.push([LoneLogic.sx(cam, wx, Math.max(2, wz)), LoneLogic.groundY(cam, wx, Math.max(2, wz))]);
            }
            return pts;
        };
        // Drawn small and laid on scaled up, so their edges are soft.
        const soft = (fill, g, ox, oy) => {
            const k = 0.14, c = canvas(L.w * L.ps * k, L.h * L.ps * k), sg = c.getContext('2d');
            sg.setTransform(L.ps * k, 0, 0, L.ps * k, -L.x0 * L.ps * k, -L.y0 * L.ps * k);
            fill(sg);
            g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.imageSmoothingQuality = 'high';
            g.drawImage(c, ox, oy, L.w * L.ps, L.h * L.ps);
            g.restore();
        };
        const shadowers = [...lay.firs.filter(f => f.layer === 'mid'), { x: T.x, z: T.z, h: T.h, w: T.r * 2, tree: true }];
        if (look.moon > 0) soft(sg => {
            sg.fillStyle = css(look.shadow, 0.32 * look.moon);
            for (const f of shadowers) quad(sg, shadowShape(f.x, f.z, f.w * 0.65, mdx, mdz, f.h * 1.2));
        }, gA, 0, 0);
        if (gW) soft(sg => {
            sg.fillStyle = 'rgba(0,0,0,0.55)';
            for (const f of shadowers) {
                if (f.tree) continue;
                const d = Math.hypot(f.x - T.x, f.z - T.z);
                if (d > 18) continue;
                const dx = (f.x - T.x) / d, dz = (f.z - T.z) / d;
                quad(sg, shadowShape(f.x, f.z, f.w * 0.7, dx, dz, 14));
            }
        }, gW, (L.x0 - L.wx0) * L.ps, (L.y0 - L.wy0) * L.ps);
        // Footprints and the trampled ring round the tree: dents, shadowed
        // on their near wall, their far wall catching what light there is.
        const dent = (p, deep) => {
            const gy = LoneLogic.ground(p.x, p.z, k), [cx, cy] = LoneLogic.project(cam, p.x, gy, p.z);
            const len = 0.3, wid = 0.13, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
            const ax = LoneLogic.sx(cam, p.x + ca * len / 2, p.z + sa * len / 2) - LoneLogic.sx(cam, p.x - ca * len / 2, p.z - sa * len / 2);
            const ay = LoneLogic.groundY(cam, p.x + ca * len / 2, p.z + sa * len / 2) - LoneLogic.groundY(cam, p.x - ca * len / 2, p.z - sa * len / 2);
            const rx = Math.max(0.8, Math.hypot(ax, ay) / 2 + cam.fpx * wid * 0.3 / p.z), ry = Math.max(0.5, cam.fpx * wid / p.z * 0.35 + Math.abs(ay) * 0.3);
            const rot = Math.atan2(ay, ax) * 0.5;
            const zt = p.z, d = Math.hypot(p.x - T.x, p.z - T.z), w = LoneLogic.warmAt(d);
            gA.fillStyle = css(tint(zt, lerp(look.shadow, look.snow, 0.5)), 0.7 * deep);
            gA.beginPath(); gA.ellipse(cx, cy, rx, ry, rot, 0, TAU); gA.fill();
            gA.fillStyle = css(tint(zt, look.snowLit), 0.4 * deep);
            gA.beginPath(); gA.ellipse(cx, cy + ry * 0.35, rx * 0.8, ry * 0.4, rot, 0, Math.PI); gA.fill();
            if (gW) {
                gW.fillStyle = css(scale(WARM, 0.25 * w), 0.9 * deep);
                gW.beginPath(); gW.ellipse(cx, cy, rx, ry, rot, 0, TAU); gW.fill();
                gW.fillStyle = css(scale(WARM, 1.1 * w), 0.8 * deep);
                gW.beginPath(); gW.ellipse(cx, cy - ry * 0.4, rx * 0.85, ry * 0.4, rot, Math.PI, TAU); gW.fill();
            }
        };
        for (const p of lay.trample) dent(p, 0.6);
        for (const p of lay.prints) dent(p, 1);
        // Christmas Eve: a sleigh's runners and the reindeer's hooves, in a
        // curve that begins and ends in the middle of the snow.
        if (o.festive) paintSleighTrack(L, cam, lay, look, tint);
        // Firs far to near, the tree among them. Each is also filled into
        // the masks of the paths behind it, so a visitor walking there
        // passes behind it.
        const mask = (z, S, px, py) => {
            for (const m of o.masks || []) {
                if (z >= m.z) continue;
                m.g.save(); m.g.translate(px, py); m.g.fillStyle = '#fff'; m.g.fill(S.body); m.g.fill(S.snow); m.g.fill(S.trunk); m.g.restore();
            }
        };
        const items = [...lay.firs.filter(f => f.layer === 'mid'), { tree: true, z: T.z, x: T.x }].sort((a, b) => b.z - a.z);
        const bulbsPx = lay.bulbs.filter(b => !b.star).map(b => ({ b, p: LoneLogic.project(cam, b.x, b.y, b.z) }));
        for (const f of items) {
            if (f.tree) {
                const [px, py] = LoneLogic.project(cam, T.x, T.y, T.z), hp = cam.fpx * T.h / T.z, wp = cam.fpx * T.r * 2.15 / T.z;
                const bulbs = bulbsPx.map(({ b, p }) => ({ dx: p[0] - px, dy: p[1] - py, front: b.front, rp: cam.fpx * 0.42 / b.z }));
                const S = paintFir(L, { seed: lay.seed * 3 + 11 }, px, py + 1, hp, wp, look, { warm: 1, side: 0, moonSide }, { hero: true, bulbs, snow: 0.95 });
                mask(T.z, S, px, py + 1);
                if (o.festive === 'day') paintPresents(L, cam, lay, look);
                continue;
            }
            const gy = LoneLogic.ground(f.x, f.z, k), [px, py] = LoneLogic.project(cam, f.x, gy, f.z);
            const hp = cam.fpx * f.h / f.z, wp = cam.fpx * f.w / f.z;
            if (px + wp < L.x0 || px - wp > L.x0 + L.w) continue;
            const d = Math.hypot(f.x - T.x, f.z - T.z), w = LoneLogic.warmAt(Math.max(0, d - f.w * 0.4));
            const side = f.z > T.z + 1 && Math.abs(f.x - T.x) < 3 ? 0 : (T.x > f.x ? 1 : -1) * clamp(Math.abs(f.x - T.x) / Math.max(1, d) * 1.4, 0, 1);
            const S = paintFir(L, f, px, py + 1.5, hp, wp, look, { warm: w, side, moonSide }, { haze: haze(look, f.z) * 0.9 });
            mask(f.z, S, px, py + 1.5);
            // The snow piled round its foot.
            const fr = wp * 0.55;
            gA.fillStyle = css(tint(f.z, lerp(look.snow, look.snowLit, 0.5)));
            gA.beginPath(); gA.ellipse(px, py + 1, fr, fr * 0.16, 0, Math.PI, TAU); gA.fill();
            if (gW) { gW.fillStyle = css(scale(WARM, 0.9 * w)); gW.beginPath(); gW.ellipse(px, py + 1, fr, fr * 0.16, 0, Math.PI, TAU); gW.fill(); }
        }
    }

    function paintSleighTrack(L, cam, lay, look, tint) {
        const T = cam.tree, k = cam.k, gA = L.gA;
        const R = rng(lay.seed * 17 + 2412);
        const side = T.x > 0 ? -1 : 1, cx = T.x + side * 9, cz = T.z - 3;
        const pts = [];
        for (let i = 0; i <= 60; i++) {
            const a = -0.9 + i / 60 * 1.9;
            pts.push([cx + Math.cos(a + Math.PI / 2) * 7 * side, cz + Math.sin(a + Math.PI / 2) * 4.5]);
        }
        for (const off of [-0.45, 0.45]) {
            gA.strokeStyle = css(tint(cz, lerp(look.shadow, look.snow, 0.3)), 0.85);
            gA.lineWidth = Math.max(0.6, cam.fpx * 0.06 / cz);
            gA.beginPath();
            pts.forEach(([x, z], i) => { const [px, py] = LoneLogic.project(cam, x + off, LoneLogic.ground(x + off, z, k), z); i ? gA.lineTo(px, py) : gA.moveTo(px, py); });
            gA.stroke();
        }
        // Hoofprints ahead of the runners, in pairs, only on the middle of the curve.
        gA.fillStyle = css(tint(cz, lerp(look.shadow, look.snow, 0.25)), 0.8);
        for (let i = 6; i < 54; i += 2) {
            const [x, z] = pts[i];
            for (const off of [-0.8, -0.3, 0.3, 0.8]) {
                const jx = x + off + (R() - 0.5) * 0.15, jz = z + 1.6 + (R() - 0.5) * 0.2;
                const [px, py] = LoneLogic.project(cam, jx, LoneLogic.ground(jx, jz, k), jz);
                gA.beginPath(); gA.ellipse(px, py, Math.max(0.6, cam.fpx * 0.05 / jz), Math.max(0.4, cam.fpx * 0.02 / jz), 0, 0, TAU); gA.fill();
            }
        }
    }

    // Christmas morning: presents under the tree, wrapped (no pink), each
    // lit by the bulbs above it.
    function paintPresents(L, cam, lay, look) {
        const T = cam.tree, R = rng(lay.seed + 1225);
        const papers = [[176, 30, 28], [30, 112, 64], [200, 156, 52], [40, 74, 156], [228, 222, 210]];
        for (let i = 0; i < 6; i++) {
            const a = -Math.PI / 2 + (i / 5 - 0.5) * 2.2, d = T.r * (0.7 + R() * 0.25);
            const x = T.x + Math.cos(a) * d, z = T.z + Math.sin(a) * d * 0.6;
            const s = 0.35 + R() * 0.3, gy = LoneLogic.ground(x, z, cam.k);
            const [px, py] = LoneLogic.project(cam, x, gy, z), w = cam.fpx * s / z, h = w * (0.7 + R() * 0.4);
            const paper = papers[i % papers.length], ribbon = i % 2 ? [220, 190, 90] : [236, 232, 220];
            both(L, (g, warm) => {
                const c = warm ? scale(WARM, 0.55) : lerp(paper, look.shadow, 0.55);
                g.fillStyle = warm ? css(scale(c, (paper[0] + paper[1] + paper[2]) / 765 + 0.2)) : css(c);
                g.fillRect(px - w / 2, py - h, w, h);
                g.fillStyle = warm ? css(scale(WARM, 0.7)) : css(lerp(ribbon, look.shadow, 0.5));
                g.fillRect(px - w * 0.08, py - h, w * 0.16, h);
                g.fillStyle = warm ? css(scale(WARM, 0.8)) : css(lerp(look.snowLit, look.shadow, 0.3));
                g.fillRect(px - w / 2 - 0.5, py - h - Math.max(1, h * 0.12), w + 1, Math.max(1, h * 0.14));
            });
        }
    }

    // A snowy bank in front of us: its top edge low across the picture,
    // rising into the corners, with dry stalks through it and big firs at
    // the sides that we only half see.
    function paintNear(L, cam, lay, look, moonSide) {
        const g = L.gA, W = cam.W, H = cam.H, Hu = cam.Hu, R = rng(lay.seed * 5 + 9);
        const x0 = L.x0, x1 = L.x0 + L.w;
        const base = Hu * (cam.portrait ? 0.86 : 0.88);
        const top = x => base - Hu * 0.07 * Math.pow(Math.abs(x / W - 0.5) * 2, 2.2) - Hu * 0.012 * Math.sin(x / W * 7 + lay.seed) - Hu * 0.008 * Math.sin(x / W * 19 + lay.seed * 2);
        const tone = c => lerp(c, look.haze, haze(look, 10) * 0.6);
        const body = new Path2D();
        body.moveTo(x0, H + 2);
        for (let x = x0; x <= x1 + 4; x += 4) body.lineTo(x, top(x));
        body.lineTo(x1, H + 2); body.closePath();
        g.fillStyle = css(tone(lerp(look.shadow, look.snow, 0.55))); g.fill(body);
        g.save(); g.clip(body);
        // The bank's lip catches the moon; its face falls into shadow toward us.
        const gr = g.createLinearGradient(0, base - Hu * 0.07, 0, H);
        gr.addColorStop(0, css(tone(look.snowLit), 0.75)); gr.addColorStop(0.18, css(tone(look.snow), 0.25)); gr.addColorStop(1, css(look.shadow, 0.55));
        g.fillStyle = gr; g.fillRect(x0, base - Hu * 0.1, x1 - x0, H);
        // Wind-carved ripples.
        for (let i = 0; i < 40; i++) {
            const x = x0 + R() * (x1 - x0), y = top(x) + 6 + R() * (H - top(x)), rx = 20 + R() * 70, ry = 2 + R() * 4;
            g.fillStyle = css(R() < 0.5 ? tone(look.snowLit) : look.shadow, 0.12 + R() * 0.12);
            g.beginPath(); g.ellipse(x, y, rx, ry, (R() - 0.5) * 0.2, 0, TAU); g.fill();
        }
        g.restore();
        // Dry stalks and seed heads through the snow.
        for (let i = 0; i < 26; i++) {
            const x = x0 + (i < 13 ? R() * 0.3 : 0.7 + R() * 0.3) * (x1 - x0), y = top(x) + 3 + R() * 10;
            const h = Hu * (0.03 + R() * 0.06), lean = (R() - 0.5) * 0.5;
            g.strokeStyle = css(lerp([46, 38, 30], look.shadow, 0.4)); g.lineWidth = 0.8 + R() * 1.2; g.lineCap = 'round';
            g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * h * 0.3, y - h * 0.6, x + lean * h, y - h); g.stroke();
            if (R() < 0.5) { g.fillStyle = css(lerp([70, 58, 40], look.shadow, 0.3)); g.beginPath(); g.ellipse(x + lean * h, y - h, 1.6, 3.5, lean, 0, TAU); g.fill(); g.fillStyle = css(tone(look.snowLit), 0.8); g.beginPath(); g.ellipse(x + lean * h, y - h - 2.5, 1.8, 1.2, 0, 0, TAU); g.fill(); }
        }
        // Big firs at the sides.
        for (const f of lay.firs.filter(f => f.layer === 'near')) {
            const px = LoneLogic.sx(cam, f.x, f.z), py = top(px) + Hu * 0.03, hp = cam.fpx * f.h / f.z, wp = cam.fpx * f.w / f.z;
            paintFir(L, f, px, py, hp, wp, look, { warm: 0, side: 0, moonSide }, { haze: haze(look, f.z) * 0.6, snow: 0.9 });
        }
        L.top = top;
    }

    // Boughs in front of the lens: a fir branch from a top corner (two on
    // a wide screen), its stem curving in, sprays of needles along its
    // twigs, snow on top; a cool rim where the moon catches the top edges
    // and a warm one on the side toward the tree.
    function paintFore(L, cam, lay, look, moonSide) {
        const W = cam.W, H = cam.H, R = rng(lay.seed * 11 + 5), T = cam.tree;
        const tx = LoneLogic.sx(cam, T.x, T.z), ty = LoneLogic.sy(cam, T.y + T.h * 0.5, T.z);
        const boughs = [];
        const s = Math.min(W, H) / 800;
        // One bough, from the top corner away from the tree, mostly out of
        // frame: in front of a dark night a bough out of focus is nearly
        // invisible but for what is lit on it.
        const left = tx > W * 0.45, len = W * (cam.portrait ? 0.42 : 0.26);
        boughs.push({ x: left ? -W * 0.08 : W * 1.08, y: -H * 0.03, dir: left ? 1 : -1, len, drop: H * 0.16, s });
        const shape = new Path2D(), snow = new Path2D(), stems = [], clumps = [];
        const clump = (x, y, rx, ry, rot) => { snow.moveTo(x + rx, y); snow.ellipse(x, y, rx, ry, rot, 0, TAU); clumps.push([x, y, rx, ry, rot]); };
        for (const b of boughs) {
            const ex = b.x + b.dir * b.len, ey = b.y + b.drop + b.len * 0.12;
            const cx = b.x + b.dir * b.len * 0.45, cy = b.y + b.drop * 0.1;
            const at = t => [mix(mix(b.x, cx, t), mix(cx, ex, t), t), mix(mix(b.y, cy, t), mix(cy, ey, t), t)];
            stems.push({ b, at });
            // Twigs off both sides of the stem, shorter toward the tip.
            const twigs = 20;
            for (let i = 0; i < twigs; i++) {
                const t = 0.08 + i / twigs * 0.9, [px, py] = at(t), [qx, qy] = at(Math.min(1, t + 0.01));
                const ang = Math.atan2(qy - py, qx - px);
                for (const side of [-1, 1]) {
                    const tl = b.len * (0.22 - t * 0.14) * (0.8 + R() * 0.4);
                    const ta = ang + side * (0.75 + R() * 0.3) + 0.25 * (side > 0 ? 1 : -1) * 0;
                    sprays(shape, R, px, py, ta + (side > 0 ? 0.35 : -0.35) * 0.4, tl, 22 * b.s, side);
                    // Snow along the top of the twig.
                    if (R() < 0.6) {
                        // Snow lies on top of a spray in a pad: lumps of
                        // their own sizes run together along it.
                        const u0 = 0.15 + R() * 0.3, len = tl * (0.3 + R() * 0.35), m = 4 + Math.floor(R() * 4);
                        const rot = Math.abs(ta) > Math.PI / 2 ? ta - Math.PI * Math.sign(ta) : ta;
                        for (let j = 0; j < m; j++) {
                            const u = u0 + (j / m) * len / tl, sx = px + Math.cos(ta) * tl * u + (R() - 0.5) * 3 * b.s, sy = py + Math.sin(ta) * tl * u - (4 + R() * 3) * b.s;
                            const r = (5.5 + R() * 7) * b.s * (1 - u * 0.5) * Math.sin((j + 0.7) / (m + 0.4) * Math.PI);
                            if (r > 0.8) clump(sx, sy, r * 1.35, r * 0.8, rot * 0.5);
                        }
                    }
                }
                sprays(shape, R, px, py, ang, b.len * 0.06, 20 * b.s, 0);
            }
            // The stem's own snow ridge.
            for (let t = 0.05; t < 0.95; t += 0.05) {
                const [px, py] = at(t), [qx, qy] = at(t + 0.02), r = (5 + R() * 4) * b.s * (1 - t * 0.5);
                if (R() < 0.75) clump(px, py - 6 * b.s, r * 2.2, r * 0.75, Math.atan2(qy - py, qx - px));
            }
        }
        // Paint: needles nearly black-green, the stem bark, snow cool and lit from above.
        const gA = L.gA;
        const needle = lerp(look.green, [2, 4, 6], 0.5), snowC = lerp(look.shadow, look.snow, 0.5);
        gA.fillStyle = css(needle); gA.fill(shape);
        for (const { b, at } of stems) {
            gA.strokeStyle = css(lerp(look.trunk, [0, 0, 0], 0.3)); gA.lineCap = 'round';
            for (let t = 0; t < 0.95; t += 0.05) {
                const [x0, y0] = at(t), [x1, y1] = at(t + 0.055);
                gA.lineWidth = 14 * b.s * (1 - t * 0.75); gA.beginPath(); gA.moveTo(x0, y0); gA.lineTo(x1, y1); gA.stroke();
            }
        }
        // Each lump lit from above (the sky), its underside in blue shade.
        for (const [x, y, rx, ry, rot] of clumps) {
            const gr = gA.createLinearGradient(x, y - ry, x, y + ry);
            gr.addColorStop(0, css(lerp(look.snowLit, [255, 255, 255], 0.15))); gr.addColorStop(0.5, css(lerp(look.snow, look.snowLit, 0.5))); gr.addColorStop(1, css(look.shadow));
            gA.fillStyle = gr; gA.beginPath(); gA.ellipse(x, y, rx, ry, rot, 0, TAU); gA.fill();
        }
        // The moon's rim along the snow's top edges: the snow, less itself moved down.
        const ps = L.ps;
        const rim = (fill, dx, dy, colour, alpha, g, warmOnly) => {
            const c = canvas(L.w * ps, L.h * ps), cg = c.getContext('2d');
            cg.setTransform(ps, 0, 0, ps, -L.x0 * ps, -L.y0 * ps);
            cg.fillStyle = '#fff'; for (const p of fill) cg.fill(p);
            cg.globalCompositeOperation = 'destination-out';
            cg.translate(dx, dy); for (const p of fill) cg.fill(p);
            cg.setTransform(1, 0, 0, 1, 0, 0);
            cg.globalCompositeOperation = 'source-in';
            cg.fillStyle = css(colour, alpha); cg.fillRect(0, 0, c.width, c.height);
            g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = warmOnly ? 'lighter' : 'source-over';
            g.drawImage(c, warmOnly ? (L.x0 - L.wx0) * ps : 0, warmOnly ? (L.y0 - L.wy0) * ps : 0);
            g.restore();
        };
        rim([snow], 0, 4 * s, look.snowLit, 0.85, gA);
        rim([shape], 0, 2 * s, lerp(look.greenLit, look.snowLit, 0.3), 0.25, gA);
        // The warm plate: black where the boughs are, the rim toward the tree warm.
        if (L.gW) {
            const gW = L.gW;
            gW.fillStyle = BLACK; gW.fill(shape); gW.fill(snow);
            for (const { at } of stems) { const [x0, y0] = at(0), [x1, y1] = at(0.9); gW.strokeStyle = BLACK; gW.lineWidth = 10 * s; gW.beginPath(); gW.moveTo(x0, y0); gW.lineTo(x1, y1); gW.stroke(); }
            const bx = boughs[0].x + boughs[0].dir * boughs[0].len * 0.5, by = boughs[0].y + boughs[0].drop * 0.5;
            const d = Math.hypot(tx - bx, ty - by) || 1, ux = (bx - tx) / d * 7 * s, uy = (by - ty) / d * 7 * s;
            rim([snow], ux, uy, WARM, 0.2, gW, true);
            rim([shape], ux * 0.8, uy * 0.8, WARM, 0.05, gW, true);
        }
        L.boughs = boughs;
    }
    // A spray of needles along a twig: two combs of short tapered strokes
    // angled forward, as a fir's flat sprays look from below.
    function sprays(path, R, x, y, ang, len, nl, side) {
        const n = Math.max(4, Math.floor(len / 4));
        const dx = Math.cos(ang), dy = Math.sin(ang);
        for (let i = 0; i < n; i++) {
            const u = i / n, px = x + dx * len * u, py = y + dy * len * u;
            const l = nl * (0.55 + 0.45 * Math.sin(Math.min(1, u * 1.4 + 0.1) * Math.PI)) * (0.7 + R() * 0.5);
            for (const s of [-1, 1]) {
                const a = ang + s * (0.95 + R() * 0.3) + 0.45 * (u - 0.5) * 0, ex = px + Math.cos(a) * l + dx * l * 0.35, ey = py + Math.sin(a) * l + dy * l * 0.35 + l * 0.18;
                const w = 1.1 + R() * 0.8, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
                path.moveTo(px + nx, py + ny); path.lineTo(ex, ey); path.lineTo(px - nx, py - ny); path.closePath();
            }
        }
    }

    // ---- Brushwork -----------------------------------------------------------------------------
    // Strokes over a layer's underpainting, broad to fine on a jittered
    // grid, each the colour under its middle, running along the form until
    // the colour changes, painted into amb and (inside its box) warm with
    // the same geometry. A generator: yields every few hundred strokes.
    // o: { widths (CSS px), len (× width), tol, dir(x, y) → angle | null }
    function* brush(L, o = {}) {
        const ps = L.ps, w = L.ambU.width, h = L.ambU.height;
        L.amb = canvas(w, h);
        const gA = L.amb.getContext('2d');
        gA.drawImage(L.ambU, 0, 0);
        let gW = null, ox = 0, oy = 0, ww = 0, wh = 0, dataW = null;
        if (L.warmU) {
            L.warm = canvas(L.warmU.width, L.warmU.height);
            gW = L.warm.getContext('2d');
            gW.drawImage(L.warmU, 0, 0);
            ox = Math.round((L.wx0 - L.x0) * ps); oy = Math.round((L.wy0 - L.y0) * ps); ww = L.warmU.width; wh = L.warmU.height;
        }
        yield 0;
        const dataA = L.ambU.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
        if (gW) dataW = L.warmU.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, ww, wh).data;
        // What a stroke runs over: the two plates added, as the eye sees them lit.
        const comb = new Uint8ClampedArray(dataA);
        if (dataW) for (let y = 0; y < wh; y++) { const ay = y + oy; if (ay < 0 || ay >= h) continue; for (let x = 0; x < ww; x++) { const ax = x + ox; if (ax < 0 || ax >= w) continue; const i = (ay * w + ax) * 4, j = (y * ww + x) * 4; comb[i] += dataW[j]; comb[i + 1] += dataW[j + 1]; comb[i + 2] += dataW[j + 2]; } }
        yield 0;
        const R = rng((o.seed || 1) * 7919 + 17), widths = (o.widths || [14, 7, 3.5]).map(v => v * ps), len = o.len || 2.6, tol = o.tol || 58, jit = o.jit ?? 0.07;
        gA.lineCap = 'round'; if (gW) gW.lineCap = 'round';
        let n = 0;
        const stroke = (g, col, x0, y0, cx, cy, x1, y1, lw, kv, tw, ridge) => {
            const r = clamp(col[0] * kv + tw, 0, 255) | 0, gg = clamp(col[1] * kv, 0, 255) | 0, b = clamp(col[2] * kv - tw, 0, 255) | 0;
            g.globalAlpha = 0.9; g.lineWidth = lw; g.strokeStyle = `rgb(${r},${gg},${b})`;
            g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
            if (ridge) {
                const rx = -0.28 * lw, ry = -0.32 * lw;
                g.lineWidth = lw * 0.2; g.globalAlpha = 0.24; g.strokeStyle = `rgb(${clamp(r * 1.14 + 6, 0, 255) | 0},${clamp(gg * 1.14 + 6, 0, 255) | 0},${clamp(b * 1.12 + 6, 0, 255) | 0})`;
                g.beginPath(); g.moveTo(x0 + rx, y0 + ry); g.quadraticCurveTo(cx + rx, cy + ry, x1 + rx, y1 + ry); g.stroke();
            }
        };
        for (let pass = 0; pass < widths.length; pass++) {
            const bw = widths[pass];
            if (bw < 0.9) continue;
            const step = bw * 0.62, cols = Math.ceil(w / step), rows = Math.ceil(h / step), skip = pass === widths.length - 1 ? 0.4 : pass === 0 ? 0.1 : 0;
            for (let gy = 0; gy < rows; gy++) {
                for (let gx = 0; gx < cols; gx++) {
                    if (skip && R() < skip) continue;
                    const x = Math.min(w - 2, Math.max(1, (gx + R()) * step)), y = Math.min(h - 2, Math.max(1, (gy + R()) * step)), i = ((y | 0) * w + (x | 0)) * 4;
                    if (comb[i + 3] < 140) continue;
                    let ang = o.dir ? o.dir(x / ps + L.x0, y / ps + L.y0) : null;
                    if (ang == null) {
                        const s = Math.max(1, Math.round(bw * 0.5)), xa = Math.max(0, (x | 0) - s), xb = Math.min(w - 1, (x | 0) + s), ya = Math.max(0, (y | 0) - s), yb = Math.min(h - 1, (y | 0) + s);
                        const Lm = q => comb[q] + comb[q + 1] + comb[q + 2];
                        const gxv = Lm(((y | 0) * w + xb) * 4) - Lm(((y | 0) * w + xa) * 4), gyv = Lm((yb * w + (x | 0)) * 4) - Lm((ya * w + (x | 0)) * 4);
                        ang = Math.abs(gxv) + Math.abs(gyv) > 30 ? Math.atan2(gyv, gxv) + Math.PI / 2 : R() * Math.PI;
                    }
                    ang += (R() - 0.5) * 0.45;
                    const dx = Math.cos(ang), dy = Math.sin(ang), max = bw * len * (0.6 + R() * 0.6), st = Math.max(1, bw / 3);
                    const a = LoneLogic.run(comb, w, h, x, y, -dx, -dy, max, st, tol), b = LoneLogic.run(comb, w, h, x, y, dx, dy, max, st, tol);
                    const kv = 1 + (R() - 0.5) * 2 * jit, tw = (R() - 0.5) * 2 * jit * 30;
                    const x0 = x - dx * a, y0 = y - dy * a, x1 = x + dx * b + 0.01, y1 = y + dy * b + 0.01, bend = (R() - 0.5) * 0.3 * (a + b);
                    const cx = x - dy * bend, cy = y + dx * bend, lw = bw * (0.75 + R() * 0.4), ridge = bw >= 5;
                    stroke(gA, [dataA[i], dataA[i + 1], dataA[i + 2]], x0, y0, cx, cy, x1, y1, lw, kv, tw, ridge);
                    if (gW) {
                        const wx = (x | 0) - ox, wy = (y | 0) - oy;
                        if (wx >= -bw * 3 && wy >= -bw * 3 && wx < ww + bw * 3 && wy < wh + bw * 3) {
                            const cxw = clamp(wx, 0, ww - 1), cyw = clamp(wy, 0, wh - 1), j = (cyw * ww + cxw) * 4;
                            stroke(gW, [dataW[j], dataW[j + 1], dataW[j + 2]], x0 - ox, y0 - oy, cx - ox, cy - oy, x1 - ox, y1 - oy, lw, kv, 0, false);
                        }
                    }
                    if ((++n & 255) === 0) yield n;
                }
            }
        }
        // Keep the silhouettes: strokes don't leave the shapes.
        for (const [g, src] of [[gA, L.ambU], [gW, L.warmU]]) {
            if (!g) continue;
            g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-over';
        }
        L.strokes = n;
        return n;
    }

    // Brush widths per layer (CSS px at a 900 px tall screen, × size).
    const WIDTHS = { far: [28, 14, 7, 3.4], mid: [20, 10, 5, 2.4], near: [24, 12, 6, 3], fore: [10, 5, 2.4] };

    // ---- Blur steps ----------------------------------------------------------------------------
    // Bake a layer at its blur steps (CSS px radii) from its current plates.
    function bakeSteps(L, steps, opaque) {
        const ps = L.ps, amb = L.amb || L.ambU, warm = L.warm || L.warmU;
        L.steps = steps;
        L.levels = steps.map(r => r <= 0.01
            ? { r, amb, warm, s: 1 }
            : { r, amb: blurred(amb, r * ps, opaque), warm: warm ? blurred(warm, r * ps, false) : null });
        for (const lv of L.levels) lv.s = lv.amb.width / amb.width;
    }

    // ---- Sprites -------------------------------------------------------------------------------
    // A soft round glow, baked: colour [r, g, b], radius px.
    function glow(r, col, core = 0.2, edge = 0.1) {
        const c = canvas(r * 2, r * 2), g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
        gr.addColorStop(0, css(lerp(col, [255, 255, 255], 0.35), 1)); gr.addColorStop(core, css(col, 0.45)); gr.addColorStop(0.55, css(col, edge)); gr.addColorStop(1, css(col, 0));
        g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
        return c;
    }
    // A star's flare: a glow and thin spikes (the aperture's blades
    // diffracting it when it is sharp), baked once per size.
    function starburst(r, col, spikes = 6) {
        const c = canvas(r * 2, r * 2), g = c.getContext('2d');
        g.drawImage(glow(r * 0.45, col, 0.15, 0.08), r * 0.55, r * 0.55);
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < spikes; i++) {
            const a = i / spikes * Math.PI * 2 + Math.PI / 2;
            const gr = g.createLinearGradient(r, r, r + Math.cos(a) * r, r + Math.sin(a) * r);
            gr.addColorStop(0, css(lerp(col, [255, 255, 255], 0.5), 0.8)); gr.addColorStop(1, css(col, 0));
            g.strokeStyle = gr; g.lineWidth = Math.max(1, r * 0.03); g.lineCap = 'round';
            g.beginPath(); g.moveTo(r, r); g.lineTo(r + Math.cos(a) * r * 0.98, r + Math.sin(a) * r * 0.98); g.stroke();
        }
        return c;
    }
    // Film grain: a tile of noise, made once.
    function grainTile(seed = 1225) {
        const n = 160, c = canvas(n, n), g = c.getContext('2d'), img = g.createImageData(n, n), R = rng(seed);
        for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (R() + R() + R() - 1.5) * 60; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
        g.putImageData(img, 0, 0);
        return c;
    }

    // (makeLayer, both, firShapes, paintFir, farFir and moonDisc are also
    // Aurora Cabin's: its spruces, plates and moon are painted the same way.)
    return { LOOKS, WARM, canvas, css, lerp, scale, underpaint, brush, WIDTHS, bakeSteps, blurred, glow, starburst, grainTile, hasFilter, makeLayer, both, firShapes, paintFir, farFir, moonDisc };
})();
