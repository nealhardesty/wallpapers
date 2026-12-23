// Snow Globe (SPEC §10.43): the twelve living 3D dioramas on the turntable.
// Each kind is built once per layout as solids in its own frame (x right, y up,
// z forward; globe units): textured houses, sculpted terrain mounds & viaduct
// arches, curved limbs & tapered strokes, ellipsoids, cylinders, cones, domes,
// brass orrery rings, galleons, dragons, pagodas, and rockets. Supports live
// animations (orrery, windmill, dragon breath/wake, galleon roll, whale fluke,
// bobbing carousel horses, skating strides, express train headlight) and feeds
// warm light sources back so nearby falling snow glows amber as it drifts past.

const SnowGlobeModels = (() => {
    const S = SnowGlobeLogic, A = SnowGlobeArt;
    const { TAU, clamp, rng, KINDS, at, facing, world, ellipseOf } = S;
    const { canvas, css, shade, lerp, blob, mottle } = A;
    const SNOW = [238, 243, 252], WARMWIN = [255, 198, 114], DARKWIN = [38, 48, 72];
    const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
    const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };

    // ---- Painted texture & ball kit (built once per layout) -----------------------------------
    function kit(R, ps, side, o = {}) {
        const jobs = [], cache = {};
        const fine = [R * 0.032 * ps, R * 0.016 * ps, R * 0.008 * ps];
        const K = {
            R, ps, side, jobs, lights: o.lights !== false, black: !!o.black,
            Ld: norm([side * 0.62, 0.62, 0.5]),
            tex(key, w, h, draw, brush = {}) {
                if (cache[key]) return cache[key];
                const c = canvas(w * ps, h * ps), g = c.getContext('2d');
                g.scale(ps, ps); draw(g, w, h);
                const hold = cache[key] = { c, w, h };
                if (brush !== false) jobs.push({
                    name: key, src: c,
                    opts: { widths: brush.widths || fine, seed: key.length * 13 + 5, len: brush.len || 2.4, tol: brush.tol || 46, jit: 0.06, fine: 0.5, keep: true, dir: brush.dir },
                    done: out => { hold.c = out; },
                });
                return hold;
            },
            ball(col, key = '') {
                const rb = Math.max(9, R * 0.1);
                return K.tex(`ball:${col}:${key}`, rb * 2, rb * 2, g => {
                    const c = rb, Rr = rng(col[0] * 7 + col[1] * 3 + col[2]);
                    blob(g, c, c, rb * 0.99, rb * 0.99, col);
                    g.save(); g.beginPath(); g.arc(c, c, rb * 0.99, 0, TAU); g.clip();
                    mottle(g, 0, 0, rb * 2, rb * 2, [shade(col, 0.85), lerp(col, [255, 255, 255], 0.18), shade(col, 0.7)], 26, rb * 0.22, Rr, 0.35);
                    let gr = g.createRadialGradient(c + side * rb * 0.4, c - rb * 0.45, 0, c + side * rb * 0.4, c - rb * 0.45, rb * 1.1);
                    gr.addColorStop(0, css(lerp(col, [255, 236, 210], 0.45), 0.72)); gr.addColorStop(0.5, css(col, 0)); gr.addColorStop(1, css(col, 0));
                    g.fillStyle = gr; g.fillRect(0, 0, rb * 2, rb * 2);
                    gr = g.createRadialGradient(c + side * rb * 0.25, c - rb * 0.25, rb * 0.4, c + side * rb * 0.2, c - rb * 0.2, rb * 1.35);
                    gr.addColorStop(0, 'rgba(8,8,24,0)'); gr.addColorStop(0.6, 'rgba(8,8,24,0.18)'); gr.addColorStop(1, 'rgba(8,8,24,0.62)');
                    g.fillStyle = gr; g.fillRect(0, 0, rb * 2, rb * 2);
                    g.lineWidth = rb * 0.12; g.strokeStyle = css(A.COOL, 0.25); g.beginPath(); g.arc(c, c, rb * 0.92, -Math.PI * 0.85, -Math.PI * 0.15); g.stroke();
                    g.restore();
                }, { widths: [rb * 0.3 * ps, rb * 0.15 * ps], tol: 60 });
            },
            swatch(col, kind = 'plain') {
                const s = Math.max(14, R * 0.16);
                return K.tex(`sw:${col}:${kind}`, s, s, g => {
                    const Rr = rng(col[0] + col[1] * 5 + kind.length * 31);
                    g.fillStyle = css(col); g.fillRect(0, 0, s, s);
                    mottle(g, 0, 0, s, s, [shade(col, 0.82), lerp(col, [255, 255, 255], 0.15), shade(col, 0.92)], 30, s * 0.12, Rr, 0.4);
                    if (kind === 'bark') { g.strokeStyle = css(shade(col, 0.55), 0.7); g.lineWidth = s * 0.03; for (let i = 0; i < 9; i++) { const x = Rr() * s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (Rr() - 0.5) * s * 0.2, s); g.stroke(); } }
                    if (kind === 'stone') { for (let y = 0; y < s; y += s * 0.25) for (let x = (y / s * 4 % 2) * s * 0.15; x < s; x += s * 0.3) { blob(g, x + s * 0.13, y + s * 0.12, s * 0.13, s * 0.1, lerp(col, [Rr() * 255, Rr() * 255, Rr() * 255], 0.12), 1, Rr()); g.strokeStyle = css(shade(col, 0.5), 0.6); g.lineWidth = s * 0.02; g.stroke(); } }
                    if (kind === 'ice') { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = s * 0.025; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(Rr() * s, 0); g.lineTo(Rr() * s, s); g.stroke(); } const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(120,160,210,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
                    if (kind === 'snow') { g.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 12; i++) blob(g, Rr() * s, Rr() * s, s * 0.15, s * 0.08, [255, 255, 255], 0.4); }
                    if (kind === 'gold') { const gr = g.createLinearGradient(0, 0, s, s); gr.addColorStop(0, '#fff2b0'); gr.addColorStop(0.5, '#d49e38'); gr.addColorStop(1, '#8c5e18'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }
                }, { widths: [s * 0.16 * ps, s * 0.08 * ps] });
            },
        };
        return K;
    }

    // ---- Parts & drawing primitives -----------------------------------------------------------
    const P = {
        ell: (c, r, col, o = {}) => ({ t: 'ell', c, r, col, pitch: o.pitch || 0, yaw: o.yaw || 0, ...o }),
        limb: (a, b, w, col, o = {}) => ({ t: 'limb', a, b, w, w2: o.w2 ?? w, col, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], ...o }),
        line: (pts, w, w2, col, o = {}) => ({ t: 'line', pts, w, w2, col, c: pts[pts.length >> 1], ...o }),
        dot: (c, r, col, n = null, o = {}) => ({ t: 'dot', c, r, col, n, ...o }),
        poly: (pts, col, o = {}) => ({ t: 'poly', pts, col, c: o.c || pts.reduce((m, p) => add(m, p, 1 / pts.length), [0, 0, 0]), n: o.n || polyNormal(pts), two: o.two !== false, ...o }),
        quad: (o, u, v, img, n, opt = {}) => ({ t: 'quad', o, u, v, img, n, c: add(add(o, u, 0.5), v, 0.5), ...opt }),
        box: (c, size, faces, o = {}) => ({ t: 'box', c: [c[0], c[1] + size[1] / 2, c[2]], base: c, size, faces, ...o }),
        cyl: (c, r, h, col, o = {}) => ({ t: 'cyl', c: [c[0], c[1] + h / 2, c[2]], base: c, r, r2: o.r2 ?? r, h, col, ...o }),
        cone: (c, r, h, cols, o = {}) => ({ t: 'cone', c: [c[0], c[1] + h * 0.35, c[2]], base: c, r, h, cols, n: o.n || 12, ...o }),
        sprite: (img, c, o = {}) => ({ t: 'sprite', img, c, ...o }),
        fn: (c, draw) => ({ t: 'fn', c, draw }),
    };
    function polyNormal(pts) {
        const a = pts[0], b = pts[1], c = pts[2], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        return norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    }

    const _p = [0, 0, 0], _q = [0, 0, 0], _r = [0, 0, 0];
    const scr = (v, R, p, out) => { at(v, p[0], p[1], p[2], out); out[0] *= R; out[1] *= R; return out; };
    const lit = (v, D, n) => { const w = world(v, n[0], n[1], n[2]); return clamp(w[0] * D.Ld[0] + w[1] * D.Ld[1] + w[2] * D.Ld[2]); };
    function shadeFill(g, pts, lam, up = 0) {
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath();
        g.fillStyle = `rgba(12,10,30,${(0.6 * (1 - lam) * (1 - up * 0.5)).toFixed(3)})`; g.fill();
        if (lam > 0.05) { g.fillStyle = `rgba(255,186,110,${(0.2 * lam).toFixed(3)})`; g.fill(); }
        if (up > 0.3) { g.fillStyle = `rgba(150,178,230,${(0.1 * up).toFixed(3)})`; g.fill(); }
    }
    const rgb = (c, k = 1) => `rgb(${clamp(c[0] * k, 0, 255) | 0},${clamp(c[1] * k, 0, 255) | 0},${clamp(c[2] * k, 0, 255) | 0})`;

    function face(g, v, D, img, o, u, up, n, lamOverride) {
        const R = D.R, p0 = scr(v, R, o, [0, 0, 0]), p1 = scr(v, R, add(o, u), [0, 0, 0]), p3 = scr(v, R, add(o, up), [0, 0, 0]), p2 = scr(v, R, add(add(o, u), up), [0, 0, 0]);
        const iw = img.c.width, ih = img.c.height;
        g.save();
        g.transform((p1[0] - p0[0]) / iw, (p1[1] - p0[1]) / iw, (p0[0] - p3[0]) / ih, (p0[1] - p3[1]) / ih, p3[0], p3[1]);
        g.drawImage(img.c, 0, 0);
        g.restore();
        if (n) shadeFill(g, [p0, p1, p2, p3], lamOverride ?? lit(v, D, n), Math.max(0, world(v, ...n)[1]));
        return [p0, p1, p2, p3];
    }

    function drawPart(g, v, D, p) {
        const R = D.R;
        switch (p.t) {
            case 'ell': {
                const cp = scr(v, R, p.c, _p), c = Math.cos(p.pitch), sn = Math.sin(p.pitch);
                const B = ellipseOf(v, rotY([c * p.r[0], sn * p.r[0], 0], p.yaw), rotY([-sn * p.r[1], c * p.r[1], 0], p.yaw), rotY([0, 0, p.r[2]], p.yaw));
                g.save(); g.transform(B[0] * R, B[1] * R, B[2] * R, B[3] * R, cp[0], cp[1]);
                g.drawImage(p.img.c, -1, -1, 2, 2);
                g.restore();
                return;
            }
            case 'limb': case 'line': {
                const pts = p.t === 'limb' ? [p.a, p.b] : p.pts, n = pts.length;
                if (p.w === p.w2 && !p.taper) {
                    g.lineCap = p.cap || 'round'; g.lineJoin = 'round'; g.strokeStyle = p.css; g.lineWidth = Math.max(0.6, p.w * 2 * R * v.k);
                    g.beginPath(); for (let i = 0; i < n; i++) { scr(v, R, pts[i], _p); i ? g.lineTo(_p[0], _p[1]) : g.moveTo(_p[0], _p[1]); } g.stroke();
                    if (p.hi && p.w * R * v.k > 1.2) { g.strokeStyle = p.hi; g.lineWidth = p.w * 0.7 * R * v.k; g.beginPath(); for (let i = 0; i < n; i++) { scr(v, R, pts[i], _p); const x = _p[0] + D.Ld[0] * p.w * 0.6 * R * v.k, y = _p[1] - p.w * 0.6 * R * v.k; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
                    return;
                }
                const sp = pts.map(q => scr(v, R, q, [0, 0, 0])), L = [], Rt = [];
                for (let i = 0; i < n; i++) {
                    const a = sp[Math.max(0, i - 1)], b = sp[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = (p.w + (p.w2 - p.w) * i / (n - 1)) * R * v.k;
                    L.push([sp[i][0] - dy / l * w, sp[i][1] + dx / l * w]); Rt.push([sp[i][0] + dy / l * w, sp[i][1] - dx / l * w]);
                }
                g.fillStyle = p.css; g.beginPath(); g.moveTo(L[0][0], L[0][1]); for (const q of L) g.lineTo(q[0], q[1]); for (let i = n - 1; i >= 0; i--) g.lineTo(Rt[i][0], Rt[i][1]); g.closePath(); g.fill();
                for (const [i, w] of [[0, p.w], [n - 1, p.w2]]) { g.beginPath(); g.arc(sp[i][0], sp[i][1], Math.max(0.3, w * R * v.k), 0, TAU); g.fill(); }
                return;
            }
            case 'dot': {
                let f = 1;
                if (p.n) { f = facing(v, ...p.n); if (f <= 0.02) return; }
                const cp = scr(v, R, p.c, _p), r = Math.max(0.4, p.r * R * v.k);
                g.fillStyle = p.css; g.beginPath(); g.ellipse(cp[0], cp[1], r, r * (p.n && p.flat ? clamp(0.3 + f, 0.3, 1) : 1), 0, 0, TAU); g.fill();
                return;
            }
            case 'poly': {
                const f = facing(v, ...p.n);
                if (!p.two && f <= 0) return;
                g.beginPath(); for (let i = 0; i < p.pts.length; i++) { scr(v, R, p.pts[i], _p); i ? g.lineTo(_p[0], _p[1]) : g.moveTo(_p[0], _p[1]); } g.closePath();
                const lam = lit(v, D, f < 0 ? p.n.map(x => -x) : p.n);
                g.fillStyle = rgb(p.col, p.unlit ? 1 : 0.48 + 0.62 * lam); g.fill();
                return;
            }
            case 'quad': {
                const f = facing(v, ...p.n);
                if (f > 0) face(g, v, D, p.img, p.o, p.u, p.v, p.shade === false ? null : p.n, p.lam);
                else if (p.back) face(g, v, D, p.back, add(p.o, p.u), p.u.map(x => -x), p.v, p.shade === false ? null : p.n.map(x => -x), p.lam);
                else if (!p.one) face(g, v, D, p.img, add(p.o, p.u), p.u.map(x => -x), p.v, p.n.map(x => -x));
                if (p.edge && Math.abs(f) < 0.35) {
                    const a = scr(v, R, add(p.o, p.u, 0.5), _p), b = scr(v, R, add(add(p.o, p.u, 0.5), p.v, 0.92), _q);
                    g.strokeStyle = p.edge; g.lineCap = 'round'; g.lineWidth = Math.max(0.8, R * v.k * 0.012) * (1 - Math.abs(f) / 0.35) + 0.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
                }
                return;
            }
            case 'box': return drawBox(g, v, D, p);
            case 'cyl': return drawCyl(g, v, D, p);
            case 'cone': return drawCone(g, v, D, p);
            case 'house': return drawHouse(g, v, D, p);
            case 'sprite': {
                const cp = scr(v, R, p.c, _p), img = p.img, w = img.w * v.k, h = img.h * v.k;
                g.drawImage(img.c, cp[0] - img.ax * v.k, cp[1] - img.ay * v.k, w, h);
                return;
            }
            case 'fn': return p.draw(g, v, D);
        }
    }

    const BOX_FACES = [
        ['front', [0, 0, 1], [-1, 0, 1], [2, 0, 0], [0, 1, 0]], ['back', [0, 0, -1], [1, 0, -1], [-2, 0, 0], [0, 1, 0]],
        ['right', [1, 0, 0], [1, 0, 1], [0, 0, -2], [0, 1, 0]], ['left', [-1, 0, 0], [-1, 0, -1], [0, 0, 2], [0, 1, 0]],
        ['top', [0, 1, 0], [-1, 1, 1], [2, 0, 0], [0, 0, -2]],
    ];
    function drawBox(g, v, D, p) {
        const [w, h, d] = p.size, b = p.base, half = [w / 2, h, d / 2], yaw = p.yaw || 0;
        for (const [name, n0, c0, u0, v0] of BOX_FACES) {
            const n = rotY(n0, yaw);
            if (facing(v, ...n) <= 0) continue;
            const img = p.faces[name] || p.faces.all;
            const o = add(b, rotY([c0[0] * half[0], c0[1] * half[1], c0[2] * half[2]], yaw)), u = rotY([u0[0] * half[0], u0[1] * half[1], u0[2] * half[2]], yaw), up = rotY([v0[0] * half[0], v0[1] * half[1], v0[2] * half[2]], yaw);
            face(g, v, D, img, o, u, up, n);
            if (name === 'top' && p.snow) {
                const a = clamp(0.25 + (D.cover || 0) * 1.6);
                if (a > 0.02) { g.globalAlpha = a; face(g, v, D, p.snow, o, u, up, null); g.globalAlpha = 1; }
            }
        }
    }
    function drawCyl(g, v, D, p) {
        const R = D.R, b = scr(v, R, p.base, [0, 0, 0]), t = scr(v, R, add(p.base, [0, p.h, 0]), [0, 0, 0]);
        const r0 = p.r * R * v.k, r1 = p.r2 * R * v.k, e = 0.98 * v.tilt;
        g.save();
        g.beginPath(); g.moveTo(t[0] - r1, t[1]); g.lineTo(b[0] - r0, b[1]); g.ellipse(b[0], b[1], r0, r0 * e, 0, Math.PI, 0, true); g.lineTo(t[0] + r1, t[1]); g.ellipse(t[0], t[1], r1, r1 * e, 0, 0, Math.PI, true); g.closePath();
        g.clip();
        const x0 = Math.min(b[0] - r0, t[0] - r1), x1 = Math.max(b[0] + r0, t[0] + r1);
        g.drawImage(p.img.c, x0, t[1] - r1 * e, x1 - x0, b[1] - t[1] + r0 * e + r1 * e);
        if (p.bands) {
            const n = p.bands.length;
            for (let i = 0; i < n; i++) {
                if (!p.bands[i]) continue;
                const u0 = i / n, u1 = (i + 1) / n, ya = b[1] + (t[1] - b[1]) * u0, yb = b[1] + (t[1] - b[1]) * u1, ra = r0 + (r1 - r0) * u0, rb = r0 + (r1 - r0) * u1, xa = b[0] + (t[0] - b[0]) * u0, xb = b[0] + (t[0] - b[0]) * u1;
                g.beginPath(); g.ellipse(xa, ya, ra, ra * e, 0, Math.PI, 0, true); g.lineTo(xb + rb, yb); g.ellipse(xb, yb, rb, rb * e, 0, 0, Math.PI, false); g.closePath();
                g.fillStyle = p.bands[i]; g.fill();
            }
            g.globalCompositeOperation = 'source-atop';
            const gr = g.createLinearGradient(x0, 0, x1, 0), sd = D.Ld[0] > 0;
            gr.addColorStop(sd ? 0 : 1, 'rgba(10,10,30,0.55)'); gr.addColorStop(0.5, 'rgba(10,10,30,0.08)'); gr.addColorStop(sd ? 0.85 : 0.15, 'rgba(255,200,140,0.18)'); gr.addColorStop(sd ? 1 : 0, 'rgba(10,10,30,0.25)');
            g.fillStyle = gr; g.fillRect(x0, t[1] - r1, x1 - x0, b[1] - t[1] + r0 + r1);
            g.globalCompositeOperation = 'source-over';
        }
        g.restore();
        if (p.top !== false) {
            g.fillStyle = p.topCss || rgb(p.col, 1.08); g.beginPath(); g.ellipse(t[0], t[1], r1, r1 * e, 0, 0, TAU); g.fill();
            if (p.snowTop) { const a = clamp(0.3 + (D.cover || 0) * 1.6); g.globalAlpha = a; g.fillStyle = '#eef3fc'; g.beginPath(); g.ellipse(t[0], t[1] - r1 * e * 0.2, r1 * 0.96, r1 * e * 1.05, 0, 0, TAU); g.fill(); g.globalAlpha = 1; }
        }
    }
    function drawCone(g, v, D, p) {
        const R = D.R, apex = scr(v, R, add(p.base, [0, p.h, 0]), [0, 0, 0]), n = p.n;
        for (let i = 0; i < n; i++) {
            const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, am = (a0 + a1) / 2;
            const nn = norm([Math.sin(am) * p.h, p.r, Math.cos(am) * p.h]);
            if (facing(v, ...nn) <= -0.02) continue;
            const q0 = scr(v, R, add(p.base, [Math.sin(a0) * p.r, 0, Math.cos(a0) * p.r]), _q);
            const q1 = scr(v, R, add(p.base, [Math.sin(a1) * p.r, 0, Math.cos(a1) * p.r]), _r);
            g.beginPath(); g.moveTo(apex[0], apex[1]); g.lineTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.closePath();
            const lam = lit(v, D, nn), col = p.cols[i % p.cols.length];
            g.fillStyle = rgb(col, 0.48 + 0.62 * lam); g.fill();
            g.strokeStyle = rgb(col, 0.4 + 0.6 * lam); g.lineWidth = 0.6; g.stroke();
        }
    }

    // ---- Houses -------------------------------------------------------------------------------
    function drawHouse(g, v, D, p) {
        const { w, d, h, rh, tex } = p, ov = p.ov, hw = w / 2, hd = d / 2;
        const yE = h - ov * rh / hw, sw = [hw + ov, h + rh - yE, 0];
        const walls = [
            [tex.front, [-hw, 0, hd], [w, 0, 0], [0, h + rh, 0], [0, 0, 1]],
            [tex.back, [hw, 0, -hd], [-w, 0, 0], [0, h + rh, 0], [0, 0, -1]],
            [tex.side, [hw, 0, hd], [0, 0, -d], [0, h, 0], [1, 0, 0]],
            [tex.sideL || tex.side, [-hw, 0, -hd], [0, 0, d], [0, h, 0], [-1, 0, 0]],
        ];
        for (const [img, o, u, up, n] of walls) {
            if (facing(v, ...n) <= 0) continue;
            const pts = face(g, v, D, img, o, u, up, null), lam = lit(v, D, n);
            if (n[2]) {
                const R = D.R, e0 = scr(v, R, add(o, [0, h, 0]), [0, 0, 0]), e1 = scr(v, R, add(add(o, u), [0, h, 0]), [0, 0, 0]), ap = scr(v, R, add(add(o, u, 0.5), [0, h + rh, 0]), [0, 0, 0]);
                shadeFill(g, [pts[0], pts[1], e1, ap, e0], lam);
            } else shadeFill(g, pts, lam);
        }
        const chimney = p.chimney, chimFirst = chimney && facing(v, ...p.rightN) <= 0;
        if (chimFirst) drawPart(g, v, D, chimney);
        const roofs = [
            [[-(hw + ov), yE, -(hd + ov)], [0, 0, d + ov * 2], [sw[0], sw[1], 0], p.leftN],
            [[hw + ov, yE, hd + ov], [0, 0, -(d + ov * 2)], [-sw[0], sw[1], 0], p.rightN],
        ];
        const snow = clamp(0.3 + (D.cover || 0) * 1.6);
        for (const [o, u, up, n] of roofs) {
            if (facing(v, ...n) <= -0.01) continue;
            face(g, v, D, tex.roof, o, u, up, n);
            if (tex.snow && snow > 0.02) { g.globalAlpha = snow; face(g, v, D, tex.snow, o, u, up, null); g.globalAlpha = 1; }
        }
        if (chimney && !chimFirst) drawPart(g, v, D, chimney);
        for (const x of p.extra || []) drawPart(g, v, D, x);
    }

    function houseParts(Kt, kind, K, style) {
        const R = Kt.R, w = K.w, d = K.d, h = K.h, rh = K.roof, ov = w * 0.07, glows = [], litOn = Kt.lights;
        const win = (g, x, y, ww, wh, round) => {
            g.fillStyle = css(litOn ? WARMWIN : DARKWIN);
            if (round) { g.beginPath(); g.arc(x + ww / 2, y + wh / 2, Math.min(ww, wh) / 2, 0, TAU); g.fill(); }
            else g.fillRect(x, y, ww, wh);
            if (litOn) {
                const gr = g.createRadialGradient(x + ww / 2, y + wh * 0.4, 0, x + ww / 2, y + wh / 2, ww * 0.8);
                gr.addColorStop(0, 'rgba(255,248,215,0.85)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
                g.fillStyle = gr; g.fillRect(x, y, ww, wh);
            }
            g.strokeStyle = css(style.trim || [80, 56, 42]); g.lineWidth = Math.max(1, ww * 0.08);
            if (round) { g.beginPath(); g.arc(x + ww / 2, y + wh / 2, Math.min(ww, wh) / 2, 0, TAU); g.stroke(); }
            else {
                g.strokeRect(x, y, ww, wh);
                g.beginPath(); g.moveTo(x + ww / 2, y); g.lineTo(x + ww / 2, y + wh); g.moveTo(x, y + wh / 2); g.lineTo(x + ww, y + wh / 2); g.stroke();
            }
            if (style.ginger) { g.strokeStyle = 'rgba(255,250,245,0.9)'; g.lineWidth = Math.max(1.2, ww * 0.1); g.strokeRect(x - 1, y - 1, ww + 2, wh + 2); }
        };
        const wallFill = (g, W, Hh, seed, gable) => {
            const Rr = rng(seed);
            g.save();
            if (gable) { g.beginPath(); g.moveTo(0, Hh); g.lineTo(0, Hh * rh / (h + rh)); g.lineTo(W / 2, 0); g.lineTo(W, Hh * rh / (h + rh)); g.lineTo(W, Hh); g.closePath(); g.clip(); }
            g.fillStyle = css(style.wall); g.fillRect(0, 0, W, Hh);
            mottle(g, 0, 0, W, Hh, [shade(style.wall, 0.85), lerp(style.wall, [255, 255, 255], 0.16), shade(style.wall, 0.72)], 36, R * 0.025, Rr, 0.4);
            if (style.timber) {
                g.strokeStyle = css(style.trim); g.lineWidth = Math.max(1.2, W * 0.032);
                const eave = gable ? Hh * rh / (h + rh) : 0;
                g.beginPath(); g.moveTo(0, eave); g.lineTo(W, eave); g.moveTo(W * 0.06, eave); g.lineTo(W * 0.06, Hh); g.moveTo(W * 0.94, eave); g.lineTo(W * 0.94, Hh);
                if (gable) { g.moveTo(W * 0.5, 0); g.lineTo(W * 0.5, eave); g.moveTo(W * 0.25, eave * 0.5); g.lineTo(W * 0.25, eave); g.moveTo(W * 0.75, eave * 0.5); g.lineTo(W * 0.75, eave); }
                g.stroke();
            }
            if (style.ginger) {
                g.strokeStyle = 'rgba(255,250,244,0.92)'; g.lineWidth = Math.max(1.5, W * 0.035);
                const eave = gable ? Hh * rh / (h + rh) : 0;
                g.beginPath();
                for (let x = 0; x <= W; x += W / 12) { const y = eave + (x / (W / 12) % 2 ? Hh * 0.06 : 0); x ? g.lineTo(x, y) : g.moveTo(x, y); }
                g.stroke();
            }
            for (let i = 0; i < 8; i++) blob(g, W * (i / 7), Hh - R * 0.008, W * 0.12, R * 0.016, SNOW, 0.9);
            g.restore();
        };
        const Htot = (h + rh) * R, eaveY = rh / (h + rh);
        const front = Kt.tex(`hf:${kind}:${litOn}`, w * R, Htot, (g, W, Hh) => {
            wallFill(g, W, Hh, kind.length * 19 + 1, true);
            const dw = W * 0.22, dh = Hh * (1 - eaveY) * 0.62, dx = (W - dw) / 2, dy = Hh - dh;
            g.fillStyle = css(style.door); g.beginPath(); g.moveTo(dx, Hh); g.lineTo(dx, dy + dw * 0.4); g.arc(W / 2, dy + dw * 0.4, dw / 2, Math.PI, 0); g.lineTo(dx + dw, Hh); g.closePath(); g.fill();
            g.strokeStyle = css(style.trim); g.lineWidth = Math.max(1, W * 0.016); g.stroke();
            blob(g, dx + dw * 0.78, dy + dh * 0.55, W * 0.018, W * 0.018, [230, 194, 96]);
            if (style.wreath) { g.strokeStyle = '#246638'; g.lineWidth = W * 0.03; g.beginPath(); g.arc(W / 2, dy + dh * 0.36, dw * 0.24, 0, TAU); g.stroke(); blob(g, W / 2, dy + dh * 0.24, W * 0.025, W * 0.02, [215, 42, 46]); }
            if (style.bakery) {
                // Red-and-cream striped bakery awning over glowing pastry display windows!
                const ay = Hh * (eaveY + 0.14), ah = Hh * 0.12;
                for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f4eadc' : '#b82e36'; g.fillRect(W * 0.06 + k * W * 0.88 / 8, ay, W * 0.88 / 8 + 0.5, ah); }
                win(g, W * 0.1, Hh * (eaveY + 0.3), W * 0.26, Hh * (1 - eaveY) * 0.44);
                win(g, W * 0.64, Hh * (eaveY + 0.3), W * 0.26, Hh * (1 - eaveY) * 0.44);
                win(g, W * 0.4, Hh * (eaveY * 0.32), W * 0.2, W * 0.2, true);
            } else if (!style.stall) {
                win(g, W * 0.11, Hh * (eaveY + 0.22), W * 0.22, Hh * (1 - eaveY) * 0.36);
                win(g, W * 0.67, Hh * (eaveY + 0.22), W * 0.22, Hh * (1 - eaveY) * 0.36);
                if (style.loft !== false) win(g, W * 0.41, Hh * (eaveY * 0.34), W * 0.18, W * 0.18, true);
            } else {
                // Winter market stall open counter + striped awning
                g.fillStyle = css(litOn ? WARMWIN : DARKWIN); g.fillRect(W * 0.1, Hh * (eaveY + 0.18), W * 0.8, Hh * (1 - eaveY) * 0.45);
                for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#f4ebd8' : style.awning; g.fillRect(W * 0.04 + k * W * 0.92 / 6, Hh * (eaveY + 0.04), W * 0.92 / 6 + 0.5, Hh * 0.16); }
                g.fillStyle = css([110, 68, 38]); g.fillRect(W * 0.06, Hh * (eaveY + 0.58), W * 0.88, Hh * 0.1);
            }
        });
        const back = Kt.tex(`hb:${kind}:${litOn}`, w * R, Htot, (g, W, Hh) => {
            wallFill(g, W, Hh, kind.length * 23 + 3, true);
            if (!style.stall) win(g, W * 0.36, Hh * (eaveY + 0.26), W * 0.28, Hh * (1 - eaveY) * 0.36);
        });
        const side = Kt.tex(`hs:${kind}:${litOn}`, d * R, h * R, (g, W, Hh) => {
            wallFill(g, W, Hh, kind.length * 29 + 5, false);
            if (!style.stall) { win(g, W * 0.18, Hh * 0.26, W * 0.24, Hh * 0.36); win(g, W * 0.58, Hh * 0.26, W * 0.24, Hh * 0.36); }
        });
        const slLen = Math.hypot(w / 2 + ov, rh + ov * rh / (w / 2));
        const roof = Kt.tex(`hr:${kind}`, (d + ov * 2) * R, slLen * R, (g, W, Hh) => {
            const Rr = rng(kind.length * 37);
            g.fillStyle = css(style.roof); g.fillRect(0, 0, W, Hh);
            mottle(g, 0, 0, W, Hh, [shade(style.roof, 0.8), lerp(style.roof, [255, 255, 255], 0.15)], 40, R * 0.025, Rr, 0.45);
            g.strokeStyle = css(shade(style.roof, 0.65), 0.5); g.lineWidth = Math.max(0.8, Hh * 0.015);
            for (let y = Hh * 0.15; y < Hh; y += Hh * 0.14) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
            if (style.ginger) {
                g.strokeStyle = 'rgba(255,250,245,0.92)'; g.lineWidth = Math.max(1.4, Hh * 0.045);
                for (let y = Hh * 0.22; y < Hh * 0.9; y += Hh * 0.22) { g.beginPath(); for (let x = 0; x <= W; x += W / 10) { const yy = y + Math.sin(x / W * Math.PI * 10) * Hh * 0.05; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
            }
        });
        const snow = Kt.tex(`hsn:${kind}`, (d + ov * 2) * R, slLen * R, (g, W, Hh) => {
            const gr = g.createLinearGradient(0, 0, 0, Hh);
            gr.addColorStop(0, 'rgba(248,251,255,0.95)'); gr.addColorStop(0.75, 'rgba(232,240,252,0.85)'); gr.addColorStop(1, 'rgba(220,232,250,0.95)');
            g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
            for (let i = 0; i < 16; i++) blob(g, W * (i / 15), Hh * 0.94, W * 0.08, Hh * 0.09, [255, 255, 255], 0.9);
        }, false);
        if (litOn) {
            if (style.stall) {
                glows.push({ at: [0, h * 0.55, d / 2 + 0.01], n: [0, 0, 1], r: w * 0.42, col: [255, 200, 120] });
            } else {
                glows.push({ at: [-w * 0.28, h * 0.56, d / 2 + 0.008], n: [0, 0, 1], r: w * 0.28, col: [255, 198, 114] });
                glows.push({ at: [w * 0.28, h * 0.56, d / 2 + 0.008], n: [0, 0, 1], r: w * 0.28, col: [255, 198, 114] });
                glows.push({ at: [w / 2 + 0.008, h * 0.54, 0], n: [1, 0, 0], r: d * 0.3, col: [255, 198, 114] });
                glows.push({ at: [-w / 2 - 0.008, h * 0.54, 0], n: [-1, 0, 0], r: d * 0.3, col: [255, 198, 114] });
            }
        }
        const rn = norm([rh, w / 2, 0]);
        return { house: { t: 'house', c: [0, h * 0.55, 0], w, d, h, rh, ov, tex: { front, back, side, roof, snow }, leftN: [-rn[0], rn[1], 0], rightN: rn, extra: [] }, glows };
    }

    const HOUSES = {
        cottage: { wall: [216, 198, 174], roof: [124, 58, 48], door: [148, 42, 40], trim: [90, 62, 44], timber: true, wreath: true },
        house0: { wall: [198, 180, 158], roof: [82, 68, 76], door: [54, 88, 72], trim: [80, 60, 48], timber: true },
        house1: { wall: [184, 152, 134], roof: [118, 56, 48], door: [130, 42, 46], trim: [74, 54, 42], timber: true },
        church: { wall: [228, 222, 212], roof: [76, 72, 82], door: [118, 40, 42], trim: [96, 86, 76], loft: false },
        catbakery: { wall: [228, 206, 176], roof: [142, 56, 54], door: [58, 92, 116], trim: [86, 56, 40], timber: true, bakery: true, wreath: true },
        gingerhouse: { wall: [170, 96, 46], roof: [132, 70, 34], door: [226, 56, 66], trim: [255, 250, 245], ginger: true, loft: false },
        stall0: { wall: [138, 92, 56], roof: [110, 46, 42], door: [90, 54, 34], trim: [74, 46, 28], stall: true, awning: '#c42e38' },
        stall1: { wall: [128, 86, 52], roof: [48, 84, 62], door: [86, 52, 32], trim: [70, 44, 28], stall: true, awning: '#2a764c' },
    };

    // ---- Houses, shops and the church -----------------------------------------------------------
    // What each has beyond the walls and roof of houseParts(). `b` is partsKit()'s, and K the kind's measures.
    function steeple({ Kt, glows, caps, limb, tri, box }, { w, d, h, roof: rh, spire }, style) {
        const R = Kt.R;
        const tw = w * 0.36, th = h + rh + spire * 0.32, tz = d / 2 + tw * 0.15, tc = [0, 0, tz - tw / 2];
        const tex = Kt.tex(`tower:${Kt.lights}`, tw * R, th * R, (g, W, Hh) => {
            g.fillStyle = css(style.wall); g.fillRect(0, 0, W, Hh); mottle(g, 0, 0, W, Hh, [shade(style.wall, 0.88), lerp(style.wall, [255, 255, 255], 0.2)], 18, R * 0.02, rng(5), 0.4);
            g.fillStyle = css(Kt.lights ? [255, 206, 130] : DARKWIN); g.beginPath(); g.moveTo(W * 0.3, Hh * 0.28); g.lineTo(W * 0.3, Hh * 0.14); g.arc(W / 2, Hh * 0.14, W * 0.2, Math.PI, 0); g.lineTo(W * 0.7, Hh * 0.28); g.closePath(); g.fill();
            g.fillStyle = css([80, 60, 50]); g.fillRect(W * 0.47, Hh * 0.08, W * 0.06, Hh * 0.2);
            g.fillStyle = css(style.trim); g.fillRect(0, Hh * 0.32, W, Hh * 0.025);
            g.fillStyle = css([110, 40, 40]); g.beginPath(); g.moveTo(W * 0.28, Hh); g.lineTo(W * 0.28, Hh * 0.84); g.arc(W / 2, Hh * 0.84, W * 0.22, Math.PI, 0); g.lineTo(W * 0.72, Hh); g.closePath(); g.fill();
            for (let i = 0; i < 6; i++) blob(g, W * (i / 5), Hh - R * 0.01, W * 0.12, R * 0.016, SNOW);
        });
        box(tc, [tw, th, tw], { all: tex });
        const sh = spire * 0.68, top = th, apex = [0, top + sh, tz - tw / 2], hc = tw * 0.52;
        const corners = [[-hc, top, tz - tw / 2 + hc], [hc, top, tz - tw / 2 + hc], [hc, top, tz - tw / 2 - hc], [-hc, top, tz - tw / 2 - hc]];
        for (let k = 0; k < 4; k++) tri([corners[k], corners[(k + 1) % 4], apex], [80, 72, 80], { two: false, c: add(apex, [0, -sh * 0.6, 0]) });
        limb(add(apex, [0, -0.005, 0]), add(apex, [0, 0.06, 0]), 0.006, [226, 190, 90]); limb(add(apex, [-0.02, 0.04, 0]), add(apex, [0.02, 0.04, 0]), 0.005, [226, 190, 90]);
        glows.push({ at: [0, th * 0.8, tz + 0.006], n: [0, 0, 1], r: tw * 0.32, col: [255, 200, 120] });
        caps.push({ at: apex, w: 0.012, h: 0.008 });
    }
    // Curled-up golden/stone cat napping snugly on the snowy roof beside the chimney!
    function bakeryCat({ ell, limb, line, dot, tri }, { w, d, h, roof: rh }) {
        const ry = h + rh * 0.92;
        ell([-w * 0.14, ry + 0.01, d * 0.14], [0.068, 0.045, 0.056], [218, 152, 82]);
        ell([-w * 0.06, ry + 0.036, d * 0.17], [0.036, 0.032, 0.034], [228, 162, 92]);
        for (const e of [-1, 1]) tri([[-w * 0.06 + e * 0.02, ry + 0.058, d * 0.17], [-w * 0.06 + e * 0.032, ry + 0.088, d * 0.17], [-w * 0.06 + e * 0.005, ry + 0.064, d * 0.17]], [222, 150, 84]);
        line([[-w * 0.21, ry + 0.01, d * 0.12], [-w * 0.22, ry + 0.03, d * 0.22], [-w * 0.14, ry + 0.02, d * 0.23]], 0.014, 0.009, [202, 134, 68]);
        // Cute bakery hanging cat sign out front
        limb([w * 0.36, h * 0.78, d / 2], [w * 0.36, h * 0.78, d / 2 + 0.07], 0.004, [42, 38, 44], { hi: false });
        dot([w * 0.36, h * 0.73, d / 2 + 0.055], 0.024, [238, 196, 108]);
    }
    function chimney({ out, sw }, { w, d, h, roof: rh }, house, kind, variant) {
        const cw = w * 0.13, x = w * 0.24, z = -d * 0.18, ybase = h + rh * (1 - (x + cw / 2) / (w / 2)) - 0.01, ch = h + rh * 1.18 - ybase;
        house.chimney = P.box([x, ybase, z], [cw, ch, cw], { all: sw(kind === 'gingerhouse' ? [150, 84, 40] : [130, 76, 58], kind === 'gingerhouse' ? 'plain' : 'stone'), top: sw([60, 40, 36]) }, { snow: sw(SNOW, 'snow') });
        if (kind !== 'house' || variant) out.smoke = [x, ybase + ch, z];
    }
    function candies({ ell, dot }, { w, d, h, roof: rh }) {
        const candy = [[230, 50, 60], [60, 170, 90], [250, 200, 60], [90, 120, 230], [240, 120, 190]], ov = w * 0.07, yE = h - ov * rh / (w / 2);
        for (let i = 0; i < 7; i++) { const z = -d / 2 - ov + (d + ov * 2) * (i + 0.5) / 7; ell([0, h + rh + 0.012, z], [0.016, 0.014, 0.016], candy[i % 5]); }
        for (const e of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -d / 2 + d * (i + 0.5) / 5; dot([e * (w / 2 + ov * 0.9), yE - 0.004, z], 0.008, candy[(i + (e > 0 ? 2 : 0)) % 5]); }
    }
    function building(b, kind, variant, styleKey) {
        const { Kt, out, parts, glows, caps } = b, K = KINDS[kind], style = HOUSES[styleKey], { w, d, h } = K;
        const { house, glows: gl } = houseParts(Kt, styleKey, K, style);
        parts.push(house);
        for (const q of gl) glows.push({ ...q });
        if (kind === 'church') steeple(b, K, style);
        if (kind === 'catbakery') bakeryCat(b, K);
        if (kind === 'cottage' || kind === 'house' || kind === 'gingerhouse' || kind === 'catbakery') chimney(b, K, house, kind, variant);
        if (kind === 'gingerhouse') candies(b, K);
        if (kind === 'stall') {
            // Festoon warm bulbs along stall eave
            for (let i = 0; i < 4; i++) {
                const bx = -w * 0.36 + i * w * 0.24;
                glows.push({ at: [bx, h * 0.96, d / 2 + 0.015], n: [0, 0, 1], r: 0.032, col: [255, 214, 130], bulb: true });
            }
        }
        caps.push({ at: [0, h + K.roof, 0], w: 0, h: 0, roof: true });
        return out;
    }

    // ---- Build any model kind -----------------------------------------------------------------
    // A model in the making, `out`, and what adds each sort of part to it, in the kit's paints.
    function partsKit(Kt) {
        const parts = [], glows = [], caps = [], out = { parts, glows, caps, smoke: null };
        const ball = (col, key) => Kt.ball(col, key);
        const ell = (c, r, col, o) => { const p = P.ell(c, r, col, o); p.img = ball(col); parts.push(p); return p; };
        const limb = (a, b, w, col, o = {}) => { const p = P.limb(a, b, w, col, o); p.css = rgb(col); if (o.hi !== false) p.hi = rgb(lerp(col, [255, 240, 220], 0.35), 0.9); parts.push(p); return p; };
        const line = (pts, w, w2, col, o = {}) => { const p = P.line(pts, w, w2, col, o); p.css = rgb(col); parts.push(p); return p; };
        const dot = (c, r, col, n, o) => { const p = P.dot(c, r, col, n, o); p.css = rgb(col); parts.push(p); return p; };
        const tri = (pts, col, o) => { const p = P.poly(pts, col, o); parts.push(p); return p; };
        const box = (c, size, faces, o) => { const p = P.box(c, size, faces, o); parts.push(p); return p; };
        const sw = (col, k) => Kt.swatch(col, k);
        return { Kt, out, parts, glows, caps, ball, ell, limb, line, dot, tri, box, sw };
    }
    function build(kind, variant, Kt, art) {
        const K = KINDS[kind], R = Kt.R, b = partsKit(Kt), { out, parts, glows, caps, ball, ell, limb, line, dot, tri, box, sw } = b;
        const styleKey = kind === 'house' ? `house${variant % 2}` : kind === 'stall' ? `stall${variant % 2}` : kind;
        if (K.box && HOUSES[styleKey]) return building(b, kind, variant, styleKey);
        switch (kind) {
            // ---- 1. ALPINE VIADUCT & MIDNIGHT EXPRESS -----------------------------------------
            case 'viaduct': {
                // Iconic architectural circular stone railway viaduct at r = 0.54 * FLOOR_R,
                // height H = 0.28, with 10 clean stone piers, dark arched vaults, snow-capped
                // parapets, warm bridge lanterns, and a snowy stone tunnel portal at the rear!
                const rT = 0.54 * S.FLOOR_R, H = 0.28, stone = [142, 136, 146], darkStone = [72, 68, 82];
                const swS = sw(stone, 'stone'), swD = sw(darkStone, 'stone'), swSn = sw(SNOW, 'snow');
                const nPiers = 10;
                for (let i = 0; i < nPiers; i++) {
                    const a = (i / nPiers) * TAU, px = Math.sin(a) * rT, pz = Math.cos(a) * rT;
                    box([px, 0, pz], [0.046, H - 0.015, 0.056], { all: swS }, { yaw: a, snow: swSn });
                    const a2 = ((i + 1) / nPiers) * TAU, am = (a + a2) / 2;
                    const mx = Math.sin(am) * rT, mz = Math.cos(am) * rT;
                    const span = 2 * rT * Math.sin(Math.PI / nPiers) + 0.02;
                    box([mx, H - 0.042, mz], [span, 0.042, 0.082], { all: swS, top: swD }, { yaw: am, snow: swSn });
                    const x0 = Math.sin(a) * rT, z0 = Math.cos(a) * rT, x1 = Math.sin(a2) * rT, z1 = Math.cos(a2) * rT;
                    line([[x0, H * 0.58, z0], [mx, H * 0.86, mz], [x1, H * 0.58, z1]], 0.014, 0.014, shade(stone, 0.78));
                    if (i % 2 === 0) {
                        dot([px * 1.08, H + 0.032, pz * 1.08], 0.011, [255, 224, 146]);
                        glows.push({ at: [px * 1.08, H + 0.032, pz * 1.08], n: null, r: 0.06, col: [255, 206, 120], bulb: true });
                    }
                }
                // Crisp arched stone tunnel portal nestled neatly at the back (a ≈ π), never blocking the front!
                const tz = -rT;
                box([-0.11, 0, tz], [0.08, H * 1.48, 0.14], { all: swS }, { snow: swSn });
                box([0.11, 0, tz], [0.08, H * 1.48, 0.14], { all: swS }, { snow: swSn });
                box([0, H * 1.32, tz], [0.3, 0.1, 0.15], { all: swS }, { snow: swSn });
                return out;
            }
            case 'cliff': {
                const col = variant ? [108, 116, 134] : [124, 130, 146];
                parts.push({ ...P.cone([0, 0, 0], 0.19, 0.34, [col, shade(col, 0.84)], { n: 7 }), c: [0, 0.14, 0] });
                parts.push({ ...P.cone([0.08, 0, 0.04], 0.13, 0.22, [shade(col, 0.9), col], { n: 6 }), c: [0.08, 0.09, 0.04] });
                parts.push({ ...P.cone([0, 0.2, 0], 0.095, 0.15, [SNOW], { n: 7 }), c: [0, 0.26, 0] });
                caps.push({ at: [0, 0.34, 0], w: 0.06, h: 0.025 });
                return out;
            }
            case 'mound': {
                const r = K.w * 0.48, H = K.h * 0.72;
                parts.push({ t: 'dome', c: [0, H * 0.3, 0], r, H, img: ball([232, 240, 252], 'snow'), rows: 0 });
                return out;
            }
            case 'bridge': {
                const bw = K.w, stone = [132, 128, 134];
                line([[-bw * 0.46, 0.01, -0.035], [0, 0.095, -0.035], [bw * 0.46, 0.01, -0.035]], 0.02, 0.02, stone);
                line([[-bw * 0.46, 0.01, 0.035], [0, 0.095, 0.035], [bw * 0.46, 0.01, 0.035]], 0.02, 0.02, stone);
                line([[-bw * 0.46, 0.045, -0.04], [0, 0.13, -0.04], [bw * 0.46, 0.045, -0.04]], 0.01, 0.01, SNOW);
                line([[-bw * 0.46, 0.045, 0.04], [0, 0.13, 0.04], [bw * 0.46, 0.045, 0.04]], 0.01, 0.01, SNOW);
                caps.push({ at: [0, 0.135, 0], w: bw * 0.25, h: 0.016 });
                return out;
            }
            case 'expresstrain': case 'train': {
                const isExp = kind === 'expresstrain';
                const tw = K.w, th = K.h, eng = isExp ? [32, 56, 46] : [40, 44, 56], red = [176, 36, 42], gold = [228, 190, 92];
                // Locomotive boiler, brass dome, cowcatcher, smokestack, cab
                ell([tw * 0.16, th * 0.48, 0], [tw * 0.22, th * 0.23, th * 0.23], eng);
                dot([tw * 0.18, th * 0.72, 0], th * 0.1, gold);
                parts.push({ ...P.cyl([tw * 0.31, th * 0.64, 0], th * 0.075, th * 0.32, [34, 36, 42]), img: sw([34, 36, 42]) });
                box([-tw * 0.12, th * 0.22, 0], [tw * 0.2, th * 0.68, th * 0.52], {
                    all: Kt.tex(`cab:${kind}:${Kt.lights}`, R * 0.06, R * 0.07, (g, W, Hh) => {
                        g.fillStyle = css(eng); g.fillRect(0, 0, W, Hh);
                        g.fillStyle = css(Kt.lights ? WARMWIN : DARKWIN); g.fillRect(W * 0.18, Hh * 0.15, W * 0.64, Hh * 0.32);
                        g.fillStyle = css(gold); g.fillRect(0, Hh * 0.68, W, Hh * 0.12);
                    }),
                }, { snow: sw(SNOW, 'snow') });
                const carTex = Kt.tex(`car:${Kt.lights}`, R * 0.09, R * 0.06, (g, W, Hh) => {
                    g.fillStyle = css(red); g.fillRect(0, 0, W, Hh);
                    for (const x of [0.1, 0.4, 0.7]) { g.fillStyle = css(Kt.lights ? WARMWIN : DARKWIN); g.fillRect(W * x, Hh * 0.2, W * 0.2, Hh * 0.38); }
                    g.fillStyle = css(gold); g.fillRect(0, Hh * 0.74, W, Hh * 0.09);
                });
                box([-tw * 0.44, th * 0.18, 0], [tw * 0.3, th * 0.58, th * 0.5], { all: carTex }, { snow: sw(SNOW, 'snow') });
                if (isExp) {
                    box([-tw * 0.78, th * 0.18, -0.02], [tw * 0.28, th * 0.58, th * 0.5], { all: carTex }, { yaw: -0.18, snow: sw(SNOW, 'snow') });
                    glows.push({ at: [-tw * 0.44, th * 0.48, th * 0.27], n: [0, 0, 1], r: th * 0.38, col: [255, 204, 120] });
                    glows.push({ at: [-tw * 0.78, th * 0.48, th * 0.24], n: [0, 0, 1], r: th * 0.35, col: [255, 204, 120] });
                }
                for (const x of [-0.52, -0.35, -0.15, 0.08, 0.28]) for (const e of [-1, 1]) ell([x * tw, th * 0.13, e * th * 0.27], [th * 0.12, th * 0.12, th * 0.02], [30, 30, 36]);
                dot([tw * 0.39, th * 0.52, 0], th * 0.08, [255, 240, 180], [1, 0, 0]);
                glows.push({ at: [tw * 0.41, th * 0.52, 0], n: [1, 0, 0], r: th * (isExp ? 0.85 : 0.45), col: [255, 232, 160], lamp: true });
                out.smoke = [tw * 0.31, th * 0.98, 0];
                out.smokeMoving = !isExp;
                return out;
            }

            // ---- 2. SLEEPY DRAGON'S RUINED TOWER ----------------------------------------------
            case 'dragonkeep': {
                const H = K.h * 0.72, r0 = K.w * 0.36, r1 = K.w * 0.28, stone = [118, 114, 126];
                const twTex = Kt.tex(`dkeep:${Kt.lights}`, R * 0.14, R * 0.32, (g, W, Hh) => {
                    g.fillStyle = css(stone); g.fillRect(0, 0, W, Hh);
                    mottle(g, 0, 0, W, Hh, [[92, 88, 102], [142, 138, 148]], 30, W * 0.14, rng(19), 0.45);
                    g.strokeStyle = 'rgba(54,50,62,0.5)'; g.lineWidth = 1;
                    for (let y = 0; y < Hh; y += Hh / 9) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
                });
                parts.push({ ...P.cyl([0, 0, 0], r0, H, stone, { r2: r1 }), img: twTex, topCss: rgb([88, 86, 98]), snowTop: true });
                // Crenellations around broken turret rim
                for (let k = 0; k < 7; k++) {
                    if (k === 2 || k === 5) continue;
                    const a = (k / 7) * TAU;
                    box([Math.sin(a) * r1 * 0.85, H - 0.01, Math.cos(a) * r1 * 0.85], [0.055, 0.065, 0.045], { all: sw(stone, 'stone') }, { yaw: a, snow: sw(SNOW, 'snow') });
                }
                // Warm arched dungeon doorway & slit windows
                dot([0, 0.08, r0 * 0.96], 0.052, Kt.lights ? [255, 168, 78] : DARKWIN, [0, 0, 1], { flat: true });
                glows.push({ at: [0, 0.08, r0 + 0.01], n: [0, 0, 1], r: 0.14, col: [255, 160, 74] });
                for (const [yy, ang] of [[0.45, 0.4], [0.7, -0.7], [0.58, 2.3]]) {
                    const rr = r0 + (r1 - r0) * yy, n = [Math.sin(ang), 0, Math.cos(ang)];
                    dot([Math.sin(ang) * (rr + 0.004), H * yy, Math.cos(ang) * (rr + 0.004)], 0.018, Kt.lights ? [255, 198, 108] : DARKWIN, n, { flat: true });
                    glows.push({ at: [Math.sin(ang) * rr, H * yy, Math.cos(ang) * rr], n, r: 0.065, col: [255, 176, 86] });
                }
                // Crimson fluttering pennant flag on the tower
                limb([r1 * 0.5, H, 0], [r1 * 0.5, H + 0.18, 0], 0.004, [212, 176, 84], { hi: false });
                tri([[r1 * 0.5, H + 0.175, 0], [r1 * 0.5, H + 0.115, 0], [r1 * 0.5 + 0.11, H + 0.145, 0.02]], [184, 36, 44]);
                // Ruined side wall wing
                box([-r0 * 1.18, 0, -0.04], [0.16, H * 0.48, 0.08], { all: sw(stone, 'stone') }, { yaw: 0.35, snow: sw(SNOW, 'snow') });
                caps.push({ at: [0, H + 0.03, 0], w: r1 * 0.7, h: 0.03 });
                return out;
            }
            case 'dragon': {
                // Curled-up emerald-and-gold sleepy dragon! Breathes gently, wakes & lifts
                // its head with glowing eyes when shaken/tapped, emits warm ember puffs!
                const jade = [42, 118, 86], belly = [188, 162, 92], wing = [30, 82, 64], gold = [228, 182, 74];
                // Coiled body & haunch (breathing bob!)
                ell([0, 0.08, 0], [0.15, 0.085, 0.11], jade, { breathe: 0.012 });
                ell([-0.09, 0.065, -0.05], [0.11, 0.075, 0.09], shade(jade, 0.9), { breathe: 0.01 });
                // Curled tail wrapping round front
                line([[-0.16, 0.05, -0.08], [-0.22, 0.04, 0.04], [-0.14, 0.03, 0.16], [0.02, 0.03, 0.18], [0.14, 0.045, 0.14]], 0.036, 0.01, jade);
                tri([[0.13, 0.05, 0.14], [0.19, 0.075, 0.12], [0.16, 0.03, 0.17]], gold);
                // Folded ribbed wings
                tri([[-0.03, 0.14, -0.02], [-0.15, 0.25, -0.11], [-0.18, 0.11, -0.09]], wing, { breathe: 0.014 });
                tri([[0.04, 0.14, -0.03], [-0.04, 0.24, -0.14], [-0.12, 0.12, -0.11]], shade(wing, 0.88), { breathe: 0.014 });
                // Golden dorsal spine ridges
                for (let k = 0; k < 5; k++) dot([-0.1 + k * 0.045, 0.155 - Math.abs(k - 2) * 0.01, -0.01], 0.014, gold);
                // Neck & sculpted horned head (lifts gracefully when waking on D.pulse!)
                const wake = { amp: 0.055 };
                line([[0.08, 0.1, 0.04], [0.14, 0.14, 0.08]], 0.042, 0.032, jade, { wake });
                ell([0.17, 0.15, 0.1], [0.068, 0.046, 0.05], jade, { pitch: -0.15, wake });
                ell([0.23, 0.135, 0.11], [0.042, 0.03, 0.034], lerp(jade, belly, 0.25), { pitch: -0.2, wake });
                // Swept golden horns
                for (const e of [-1, 1]) {
                    line([[0.14, 0.175, 0.1 + e * 0.025], [0.09, 0.23, 0.1 + e * 0.055]], 0.012, 0.004, gold, { wake });
                    // Glowing amber eyes (brighten when awake!)
                    dot([0.195, 0.162, 0.1 + e * 0.038], 0.014, [255, 206, 74], [0.4, 0.2, e], { wake });
                }
                glows.push({ at: [0.25, 0.13, 0.11], n: null, r: 0.11, col: [255, 148, 56], ember: true });
                out.smoke = [0.26, 0.13, 0.11];
                out.emberSmoke = true;
                caps.push({ at: [-0.02, 0.17, 0], w: 0.09, h: 0.02 });
                return out;
            }
            case 'hoard': {
                const Rr = rng(88);
                ell([0, 0.025, 0], [0.12, 0.04, 0.1], [218, 174, 64]);
                for (let i = 0; i < 14; i++) {
                    const a = Rr() * TAU, rr = Rr() * 0.1;
                    dot([Math.sin(a) * rr, 0.03 + Rr() * 0.035, Math.cos(a) * rr], 0.012, i % 5 === 0 ? [220, 44, 62] : i % 7 === 0 ? [70, 150, 240] : [250, 214, 96]);
                }
                glows.push({ at: [0, 0.05, 0], n: null, r: 0.14, col: [255, 198, 92] });
                return out;
            }

            // ---- 3. CLOCKWORK WIZARD'S OBSERVATORY --------------------------------------------
            case 'observatory': {
                const H = K.h * 0.66, r0 = K.w * 0.34, r1 = K.w * 0.26, stone = [108, 104, 126], timber = [92, 62, 46];
                const obsTex = Kt.tex(`obs:${Kt.lights}`, R * 0.14, R * 0.34, (g, W, Hh) => {
                    g.fillStyle = css(stone); g.fillRect(0, 0, W, Hh);
                    mottle(g, 0, 0, W, Hh, [[82, 78, 102], [134, 128, 150]], 34, W * 0.14, rng(47), 0.45);
                    g.fillStyle = css(timber); g.fillRect(0, Hh * 0.3, W, Hh * 0.04); g.fillRect(0, Hh * 0.68, W, Hh * 0.04);
                });
                parts.push({ ...P.cyl([0, 0, 0], r0, H, stone, { r2: r1 }), img: obsTex, top: false });
                // Cantilevered wooden observatory gallery deck
                parts.push({ ...P.cyl([0, H, 0], r1 * 1.48, 0.032, timber), img: sw(timber, 'bark'), topCss: rgb([120, 86, 58]), snowTop: true });
                for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; limb([Math.sin(a) * r1 * 1.4, H + 0.032, Math.cos(a) * r1 * 1.4], [Math.sin(a) * r1 * 1.4, H + 0.075, Math.cos(a) * r1 * 1.4], 0.004, [196, 156, 74], { hi: false }); }
                // Star-painted indigo dome cap under the orrery
                parts.push({ ...P.cyl([0, H + 0.032, 0], r1 * 0.96, 0.09, [36, 46, 92], { r2: r1 * 0.6 }), img: sw([36, 46, 92]), topCss: rgb([212, 174, 84]) });
                // Glowing stained-glass windows (amber, sapphire, violet!)
                const winCols = [[255, 198, 96], [120, 196, 255], [220, 140, 255], [255, 186, 110]];
                for (let k = 0; k < 4; k++) {
                    const a = k * 1.55 + 0.25, yy = 0.25 + (k % 3) * 0.24, rr = r0 + (r1 - r0) * yy, n = [Math.sin(a), 0, Math.cos(a)];
                    dot([Math.sin(a) * (rr + 0.004), H * yy, Math.cos(a) * (rr + 0.004)], 0.028, Kt.lights ? winCols[k] : DARKWIN, n, { flat: true });
                    glows.push({ at: [Math.sin(a) * rr, H * yy, Math.cos(a) * rr], n, r: 0.09, col: winCols[k] });
                }
                // Warm arched wizard doorway
                dot([0, 0.075, r0 * 0.96], 0.046, Kt.lights ? WARMWIN : DARKWIN, [0, 0, 1], { flat: true });
                glows.push({ at: [0, 0.075, r0 + 0.01], n: [0, 0, 1], r: 0.12, col: [255, 192, 108] });
                // Tiny perched snowy owl on the gallery railing
                ell([r1 * 1.32, H + 0.1, 0.03], [0.022, 0.032, 0.022], [244, 242, 236]);
                dot([r1 * 1.32, H + 0.12, 0.052], 0.005, [240, 192, 56], [0, 0, 1]);
                caps.push({ at: [0, H + 0.12, 0], w: r1 * 0.6, h: 0.02 });
                return out;
            }
            case 'orrery': {
                // Live spinning brass celestial armillary sphere + glowing sun + orbiting jewel planets!
                const r = K.w * 0.44;
                parts.push(P.fn([0, 0, 0], (g, v, D) => {
                    const t = D.time * 0.7 + D.spin * 1.4 + (D.pulse || 0) * 2.5;
                    const R2 = D.R;
                    const drawRing = (rad, tiltX, tiltZ, rotY0, col, lw) => {
                        g.strokeStyle = col; g.lineWidth = Math.max(1, lw * R2 * v.k);
                        g.beginPath();
                        for (let i = 0; i <= 32; i++) {
                            const a = (i / 32) * TAU;
                            let x = Math.cos(a) * rad, y = 0, z = Math.sin(a) * rad;
                            // Tilt X
                            let y1 = y * Math.cos(tiltX) - z * Math.sin(tiltX), z1 = y * Math.sin(tiltX) + z * Math.cos(tiltX);
                            // Tilt Z
                            let x2 = x * Math.cos(tiltZ) - y1 * Math.sin(tiltZ), y2 = x * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
                            const p = rotY([x2, y2, z1], rotY0);
                            scr(v, R2, p, _p);
                            i ? g.lineTo(_p[0], _p[1]) : g.moveTo(_p[0], _p[1]);
                        }
                        g.stroke();
                    };
                    drawRing(r, 0.52, 0.22, t * 0.6, 'rgba(228,188,92,0.9)', 0.009);
                    drawRing(r * 0.78, -0.68, 0.35, -t * 0.95, 'rgba(244,210,126,0.88)', 0.007);
                    drawRing(r * 0.56, 0.95, -0.3, t * 1.35, 'rgba(210,170,84,0.85)', 0.006);
                    // Glowing golden central sun
                    const c0 = scr(v, R2, [0, 0, 0], [0, 0, 0]);
                    const sr = r * 0.22 * R2 * v.k;
                    g.fillStyle = '#ffe588'; g.beginPath(); g.arc(c0[0], c0[1], sr, 0, TAU); g.fill();
                    // Three orbiting jewel planets on the rings
                    const planets = [
                        [r, t * 1.2, 0.52, '#76b8ff', 0.022],
                        [r * 0.78, -t * 1.65 + 2, -0.68, '#ff8e72', 0.018],
                        [r * 0.56, t * 2.1 + 4, 0.95, '#b8f0c0', 0.015],
                    ];
                    for (const [rad, ang, tx, col, pr] of planets) {
                        const x = Math.cos(ang) * rad, z0 = Math.sin(ang) * rad;
                        const y = -z0 * Math.sin(tx), z = z0 * Math.cos(tx);
                        scr(v, R2, [x, y, z], _p);
                        g.fillStyle = col; g.beginPath(); g.arc(_p[0], _p[1], pr * R2 * v.k, 0, TAU); g.fill();
                    }
                }));
                glows.push({ at: [0, 0, 0], n: null, r: r * 0.85, col: [255, 224, 130], lamp: true });
                return out;
            }

            // ---- 4. WINTER ONSEN & FLOATING LANTERN PAGODA ------------------------------------
            case 'pagoda': {
                const crimson = [174, 38, 42], slate = [52, 58, 72], gold = [228, 188, 92], paper = [255, 220, 152];
                const shoji = Kt.tex(`shoji:${Kt.lights}`, R * 0.16, R * 0.12, (g, W, Hh) => {
                    g.fillStyle = css(crimson); g.fillRect(0, 0, W, Hh);
                    g.fillStyle = css(Kt.lights ? paper : DARKWIN); g.fillRect(W * 0.14, Hh * 0.14, W * 0.72, Hh * 0.72);
                    g.strokeStyle = css([64, 34, 28]); g.lineWidth = Math.max(0.8, W * 0.03);
                    for (const x of [0.38, 0.62]) { g.beginPath(); g.moveTo(W * x, Hh * 0.14); g.lineTo(W * x, Hh * 0.86); g.stroke(); }
                    g.beginPath(); g.moveTo(W * 0.14, Hh * 0.5); g.lineTo(W * 0.86, Hh * 0.5); g.stroke();
                });
                const tiers = [[0, 0.24, 0.15, 0.21], [0.18, 0.18, 0.13, 0.17], [0.34, 0.13, 0.11, 0.13]];
                for (const [y0, w, h, roofR] of tiers) {
                    box([0, y0, 0], [w, h, w], { all: shoji });
                    // Curved snowy pagoda roof
                    parts.push({ ...P.cone([0, y0 + h, 0], roofR * 1.15, 0.075, [slate, shade(slate, 0.86)], { n: 8 }), c: [0, y0 + h + 0.03, 0] });
                    parts.push({ ...P.cone([0, y0 + h + 0.01, 0], roofR * 1.05, 0.072, [SNOW], { n: 8 }), c: [0, y0 + h + 0.04, 0] });
                    glows.push({ at: [0, y0 + h * 0.5, w * 0.55], n: [0, 0, 1], r: w * 0.55, col: [255, 194, 114] });
                    // Hanging glowing red chōchin lanterns at roof corners
                    for (const e of [-1, 1]) {
                        dot([e * roofR * 0.85, y0 + h - 0.025, roofR * 0.5], 0.015, [238, 62, 52]);
                        glows.push({ at: [e * roofR * 0.85, y0 + h - 0.025, roofR * 0.5], n: null, r: 0.045, col: [255, 130, 80], bulb: true });
                    }
                }
                limb([0, 0.52, 0], [0, 0.68, 0], 0.006, gold);
                for (const y of [0.56, 0.6, 0.64]) dot([0, y, 0], 0.014, gold);
                caps.push({ at: [0, 0.53, 0], w: 0.06, h: 0.02 });
                return out;
            }
            case 'onsenpool': {
                // Basalt rock ring enclosing a steaming luminous turquoise hot spring
                const Rr = rng(55), r = K.w * 0.44;
                for (let k = 0; k < 10; k++) {
                    const a = (k / 10) * TAU + Rr() * 0.2, x = Math.sin(a) * r, z = Math.cos(a) * r;
                    const s = 0.06 + Rr() * 0.035;
                    ell([x, s * 0.45, z], [s * 1.2, s * 0.72, s], [88, 92, 102], { yaw: a });
                    ell([x, s * 0.92, z], [s * 0.85, s * 0.25, s * 0.7], SNOW, { yaw: a });
                }
                glows.push({ at: [0, 0.04, 0], n: null, r: r * 0.9, col: [110, 224, 228] });
                out.smoke = [0, 0.05, 0];
                out.steam = true;
                return out;
            }
            case 'monkey': {
                // Cute snow macaque soaking in the onsen with a folded towel on its head!
                const fur = [210, 202, 194], faceC = [226, 140, 128];
                ell([0, 0.035, 0], [0.042, 0.036, 0.04], fur);
                ell([0, 0.075, 0.008], [0.032, 0.03, 0.03], fur);
                ell([0, 0.072, 0.03], [0.022, 0.02, 0.012], faceC);
                for (const e of [-1, 1]) dot([e * 0.009, 0.076, 0.041], 0.004, [30, 24, 24], [0, 0, 1]);
                if (!variant) box([0, 0.104, 0.005], [0.038, 0.012, 0.032], { all: sw([248, 246, 238]) });
                return out;
            }
            case 'toro': {
                const st = [132, 130, 136];
                parts.push({ ...P.cyl([0, 0, 0], 0.02, 0.11, st), img: sw(st, 'stone'), top: false });
                box([0, 0.11, 0], [0.055, 0.045, 0.055], { all: sw(Kt.lights ? [255, 208, 124] : st) });
                parts.push({ ...P.cone([0, 0.155, 0], 0.058, 0.042, [st], { n: 6 }), c: [0, 0.17, 0] });
                glows.push({ at: [0, 0.132, 0], n: null, r: 0.085, col: [255, 194, 108], lamp: true });
                caps.push({ at: [0, 0.195, 0], w: 0.035, h: 0.015 });
                return out;
            }
            case 'plumtree': {
                const bark = [72, 48, 42], pink = [248, 168, 192], deep = [232, 120, 156];
                line([[0, 0, 0], [-0.02, 0.14, 0.01], [0.02, 0.25, -0.02]], 0.024, 0.012, bark);
                const branches = [
                    [[-0.01, 0.16, 0], [-0.11, 0.24, 0.04]],
                    [[0.01, 0.19, 0], [0.11, 0.27, -0.03]],
                    [[0.02, 0.25, -0.02], [-0.05, 0.34, -0.05]],
                    [[0.02, 0.25, -0.02], [0.07, 0.33, 0.05]],
                ];
                for (const [a, b] of branches) {
                    limb(a, b, 0.008, bark);
                    ell(b, [0.055, 0.034, 0.05], pink);
                    ell(add(b, [0.02, 0.015, 0.01]), [0.036, 0.022, 0.034], SNOW);
                    dot(add(b, [-0.02, -0.01, 0.03]), 0.016, deep);
                }
                caps.push({ at: [0, 0.34, 0], w: 0.06, h: 0.02 });
                return out;
            }
            case 'skylantern': {
                const col = variant ? [255, 164, 72] : [255, 126, 68];
                parts.push({ ...P.cyl([0, 0, 0], 0.024, 0.068, col, { r2: 0.032 }), img: sw(col), topCss: rgb([255, 224, 150]) });
                glows.push({ at: [0, 0.034, 0], n: null, r: 0.11, col: [255, 186, 102], lamp: true });
                return out;
            }

            // ---- 5. TALL SHIP ON A STORMY GLASS SEA -------------------------------------------
            case 'galleon': {
                const wood = [96, 56, 34], dark = [60, 34, 22], gold = [226, 184, 86], sail = [242, 236, 224];
                // Curved galleon hull + high ornate stern castle (gently pitching!)
                const rock = { amp: 0.022, ph: 0.4 };
                ell([0, 0.06, 0], [0.22, 0.072, 0.088], wood, { bob: rock });
                box([-0.14, 0.08, 0], [0.13, 0.11, 0.12], {
                    all: Kt.tex(`stern:${Kt.lights}`, R * 0.08, R * 0.08, (g, W, Hh) => {
                        g.fillStyle = css(dark); g.fillRect(0, 0, W, Hh);
                        g.fillStyle = css(gold); g.fillRect(0, Hh * 0.12, W, Hh * 0.08); g.fillRect(0, Hh * 0.78, W, Hh * 0.08);
                        for (const x of [0.16, 0.44, 0.72]) { g.fillStyle = css(Kt.lights ? WARMWIN : DARKWIN); g.fillRect(W * x, Hh * 0.28, W * 0.16, Hh * 0.36); }
                    }),
                }, { bob: rock, snow: sw(SNOW, 'snow') });
                // Bowsprit
                limb([0.19, 0.09, 0], [0.31, 0.15, 0], 0.006, dark, { bob: rock });
                // Three masts + billowing painted sails + flags
                const masts = [[-0.09, 0.34, 0.11], [0.02, 0.44, 0.14], [0.13, 0.32, 0.1]];
                for (const [mx, mh, sw2] of masts) {
                    limb([mx, 0.08, 0], [mx, mh, 0], 0.006, dark, { bob: rock });
                    // Billowing lower & upper sails
                    const sTex = Kt.tex(`sail:${sw2.toFixed(2)}`, sw2 * R, mh * 0.4 * R, (g, W, Hh) => {
                        g.fillStyle = css(sail); g.fillRect(0, 0, W, Hh);
                        mottle(g, 0, 0, W, Hh, [[224, 214, 196], [250, 248, 244]], 18, W * 0.16, rng(12), 0.4);
                        g.strokeStyle = 'rgba(150,126,98,0.45)'; g.lineWidth = 1;
                        for (let x = W * 0.25; x < W; x += W * 0.25) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, Hh); g.stroke(); }
                    });
                    parts.push({ ...P.quad([mx, mh * 0.46, -sw2 * 0.55], [0, 0, sw2 * 1.1], [0, mh * 0.32, 0], sTex, [1, 0, 0]), bob: rock });
                    tri([[mx, mh, 0], [mx, mh - 0.03, 0], [mx - 0.055, mh - 0.015, 0]], [184, 38, 44], { bob: rock });
                }
                // Warm stern lantern glow
                glows.push({ at: [-0.21, 0.18, 0], n: null, r: 0.12, col: [255, 200, 110], lamp: true });
                glows.push({ at: [-0.14, 0.14, 0.07], n: [0, 0, 1], r: 0.08, col: [255, 192, 108] });
                caps.push({ at: [0.02, 0.44, 0], w: 0.03, h: 0.012 });
                return out;
            }
            case 'whale': {
                const col = [46, 68, 98];
                line([[-0.08, 0.0, 0], [-0.01, 0.05, 0], [0.04, 0.11, 0]], 0.032, 0.014, col, { bob: { amp: 0.032, ph: 1.5 } });
                tri([[0.04, 0.11, 0], [0.07, 0.15, 0.08], [0.01, 0.13, 0.02]], col, { bob: { amp: 0.032, ph: 1.5 } });
                tri([[0.04, 0.11, 0], [0.07, 0.15, -0.08], [0.01, 0.13, -0.02]], col, { bob: { amp: 0.032, ph: 1.5 } });
                return out;
            }

            // ---- 6. ENCHANTED FAIRY HOLLOW ----------------------------------------------------
            case 'fairyoak': {
                const bark = [86, 58, 42], canopy = [44, 86, 60], leaf = [64, 112, 74];
                // Gnarled trunk + buttress roots
                parts.push({ ...P.cyl([0, 0, 0], 0.14, 0.42, bark, { r2: 0.09 }), img: sw(bark, 'bark'), top: false });
                for (let k = 0; k < 5; k++) {
                    const a = (k / 5) * TAU + 0.3;
                    line([[Math.sin(a) * 0.08, 0.12, Math.cos(a) * 0.08], [Math.sin(a) * 0.18, 0.04, Math.cos(a) * 0.18], [Math.sin(a) * 0.24, 0.01, Math.cos(a) * 0.24]], 0.032, 0.014, bark);
                }
                // Warm round Hobbit-style fairy doorway & glowing window in the trunk!
                dot([0, 0.09, 0.132], 0.058, [132, 74, 40], [0, 0, 1], { flat: true });
                dot([0, 0.09, 0.136], 0.044, Kt.lights ? [255, 204, 108] : DARKWIN, [0, 0, 1], { flat: true });
                glows.push({ at: [0, 0.09, 0.145], n: [0, 0, 1], r: 0.16, col: [255, 198, 98], lamp: true });
                dot([0.075, 0.26, 0.082], 0.024, Kt.lights ? [255, 214, 120] : DARKWIN, [0.6, 0, 0.8], { flat: true });
                glows.push({ at: [0.08, 0.26, 0.088], n: [0.6, 0, 0.8], r: 0.09, col: [255, 210, 112] });
                // Sweeping boughs & lush snow-dusted canopy lobes
                const crowns = [[0, 0.56, 0, 0.22, 0.14], [-0.15, 0.47, 0.06, 0.15, 0.11], [0.16, 0.49, -0.05, 0.16, 0.11], [0.02, 0.46, -0.14, 0.15, 0.1], [-0.04, 0.45, 0.14, 0.14, 0.1]];
                for (const [x, y, z, rx, ry] of crowns) {
                    limb([0, 0.34, 0], [x, y - 0.04, z], 0.024, bark);
                    ell([x, y, z], [rx, ry, rx * 0.9], x > 0 ? leaf : canopy);
                    ell([x, y + ry * 0.65, z], [rx * 0.84, ry * 0.38, rx * 0.78], SNOW);
                }
                // Hanging golden acorn lanterns under the boughs
                for (const [lx, ly, lz] of [[-0.17, 0.36, 0.08], [0.18, 0.38, -0.04], [0.04, 0.35, 0.15]]) {
                    limb([lx, ly + 0.07, lz], [lx, ly, lz], 0.003, [46, 36, 30], { hi: false });
                    dot([lx, ly, lz], 0.016, [255, 224, 120]);
                    glows.push({ at: [lx, ly, lz], n: null, r: 0.085, col: [255, 216, 104], bulb: true });
                }
                caps.push({ at: [0, 0.69, 0], w: 0.16, h: 0.035 });
                return out;
            }
            case 'toadstool': {
                const capCol = variant ? [216, 126, 48] : [206, 42, 52];
                parts.push({ ...P.cyl([0, 0, 0], 0.024, 0.085, [238, 228, 206], { r2: 0.018 }), img: sw([238, 228, 206]), top: false });
                parts.push({ t: 'dome', c: [0, 0.095, 0], r: 0.068, H: 0.056, img: ball(capCol), rows: 0 });
                for (let k = 0; k < 5; k++) { const a = k * 1.25; dot([Math.sin(a) * 0.045, 0.115, Math.cos(a) * 0.045], 0.011, [252, 248, 238], [Math.sin(a), 0.5, Math.cos(a)]); }
                glows.push({ at: [0, 0.08, 0], n: null, r: 0.075, col: variant ? [255, 210, 110] : [255, 160, 120] });
                caps.push({ at: [0, 0.145, 0], w: 0.04, h: 0.015 });
                return out;
            }
            case 'acornlamp': {
                line([[0, 0, 0], [0, 0.19, 0], [0.035, 0.23, 0], [0.055, 0.21, 0]], 0.008, 0.005, [76, 54, 38]);
                dot([0.055, 0.19, 0], 0.018, [255, 226, 128]);
                glows.push({ at: [0.055, 0.19, 0], n: null, r: 0.09, col: [255, 214, 110], lamp: true });
                return out;
            }

            // ---- 7. VICTORIAN MOON ROCKET & SPACE-CAT -----------------------------------------
            case 'moonrocket': {
                const crimson = [184, 42, 48], brass = [222, 180, 84], cream = [238, 232, 218];
                // 3 curved Jules Verne tail fins with brass landing pods
                for (let k = 0; k < 3; k++) {
                    const a = (k / 3) * TAU + 0.3, s = Math.sin(a), c = Math.cos(a);
                    tri([[s * 0.06, 0.18, c * 0.06], [s * 0.15, 0.01, c * 0.15], [s * 0.07, 0.06, c * 0.07]], crimson);
                    ell([s * 0.15, 0.018, c * 0.15], [0.02, 0.016, 0.02], brass);
                }
                // Tapered retro fuselage + nosecone + spire
                const bodyTex = Kt.tex(`rocket:${Kt.lights}`, R * 0.12, R * 0.28, (g, W, Hh) => {
                    const gr = g.createLinearGradient(0, 0, W, 0);
                    gr.addColorStop(0, '#9a8e7c'); gr.addColorStop(0.45, '#f4efe6'); gr.addColorStop(1, '#847a6c');
                    g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
                    g.fillStyle = css(crimson); g.fillRect(0, Hh * 0.12, W, Hh * 0.14); g.fillRect(0, Hh * 0.72, W, Hh * 0.16);
                    g.fillStyle = css(brass); g.fillRect(0, Hh * 0.26, W, Hh * 0.05); g.fillRect(0, Hh * 0.67, W, Hh * 0.05);
                });
                parts.push({ ...P.cyl([0, 0.06, 0], 0.085, 0.34, cream, { r2: 0.064 }), img: bodyTex, top: false });
                parts.push({ ...P.cone([0, 0.4, 0], 0.066, 0.16, [crimson, brass], { n: 12 }), c: [0, 0.46, 0] });
                limb([0, 0.56, 0], [0, 0.65, 0], 0.004, brass);
                dot([0, 0.655, 0], 0.011, [255, 226, 128]);
                // Glowing circular portholes
                for (let k = 0; k < 3; k++) {
                    const a = (k / 3) * TAU + 0.2, n = [Math.sin(a), 0, Math.cos(a)];
                    dot([Math.sin(a) * 0.078, 0.26, Math.cos(a) * 0.078], 0.028, brass, n, { flat: true });
                    dot([Math.sin(a) * 0.081, 0.26, Math.cos(a) * 0.081], 0.02, Kt.lights ? [255, 224, 130] : DARKWIN, n, { flat: true });
                    glows.push({ at: [Math.sin(a) * 0.082, 0.26, Math.cos(a) * 0.082], n, r: 0.08, col: [255, 214, 120] });
                }
                // Warm-cyan engine pad glow
                glows.push({ at: [0, 0.04, 0], n: null, r: 0.12, col: [140, 210, 255] });
                caps.push({ at: [0, 0.56, 0], w: 0.02, h: 0.01 });
                return out;
            }
            case 'spacecat': {
                // Adorable miniature cat in a white spacesuit & translucent glass bubble helmet!
                const suit = [238, 240, 246], orange = [228, 140, 62];
                for (const e of [-1, 1]) limb([e * 0.022, 0.06, 0], [e * 0.026, 0.005, 0], 0.015, suit);
                ell([0, 0.085, 0], [0.042, 0.046, 0.036], suit);
                box([0, 0.055, -0.038], [0.052, 0.062, 0.028], { all: sw([200, 206, 218]) });
                // Cat head inside bubble helmet
                ell([0, 0.155, 0], [0.032, 0.028, 0.03], orange);
                for (const e of [-1, 1]) {
                    tri([[e * 0.012, 0.175, 0], [e * 0.028, 0.17, 0], [e * 0.024, 0.198, 0]], orange);
                    dot([e * 0.011, 0.16, 0.028], 0.005, [30, 28, 30], [0, 0, 1]);
                }
                // Glass bubble helmet ring drawn live
                parts.push(P.fn([0, 0.158, 0.01], (g, v, D) => {
                    scr(v, D.R, [0, 0.158, 0], _p);
                    const rr = 0.048 * D.R * v.k;
                    g.fillStyle = 'rgba(186,222,255,0.22)'; g.beginPath(); g.arc(_p[0], _p[1], rr, 0, TAU); g.fill();
                    g.strokeStyle = 'rgba(230,244,255,0.75)'; g.lineWidth = Math.max(0.8, rr * 0.09); g.stroke();
                    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.arc(_p[0] - rr * 0.35, _p[1] - rr * 0.35, rr * 0.18, 0, TAU); g.fill();
                }));
                return out;
            }
            case 'moonflag': {
                limb([0, 0, 0], [0, 0.2, 0], 0.004, [218, 222, 232]);
                tri([[0, 0.2, 0], [0, 0.13, 0], [0.09, 0.15, 0.01]], [64, 98, 178]);
                tri([[0, 0.2, 0], [0.09, 0.21, 0.01], [0.09, 0.15, 0.01]], [82, 118, 198]);
                dot([0.042, 0.172, 0.01], 0.01, [255, 224, 110]);
                return out;
            }
            case 'crater': {
                const col = variant ? [138, 146, 166] : [152, 160, 180];
                for (let k = 0; k < 8; k++) {
                    const a = (k / 8) * TAU, r = K.w * 0.38;
                    ell([Math.sin(a) * r, 0.02, Math.cos(a) * r], [0.045, 0.024, 0.04], col, { yaw: a });
                }
                return out;
            }
            case 'planet': {
                const col = variant ? [126, 198, 238] : [236, 174, 108], pr = K.w * 0.32;
                ell([0, 0, 0], [pr, pr, pr], col);
                parts.push(P.fn([0, 0, 0.01], (g, v, D) => {
                    scr(v, D.R, [0, 0, 0], _p);
                    const rx = pr * 2.15 * D.R * v.k, ry = pr * 0.56 * D.R * v.k;
                    g.save(); g.translate(_p[0], _p[1]); g.rotate(variant ? -0.35 : 0.28);
                    g.strokeStyle = variant ? 'rgba(186,232,255,0.72)' : 'rgba(250,224,158,0.78)';
                    g.lineWidth = Math.max(1.2, pr * 0.26 * D.R * v.k);
                    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, -0.25, Math.PI + 0.25); g.stroke();
                    g.restore();
                }));
                glows.push({ at: [0, 0, 0], n: null, r: pr * 2.4, col: variant ? [150, 214, 255] : [255, 210, 140] });
                return out;
            }

            // ---- 8. GRAND WINTER MARKET BALLOON & CAROUSEL ------------------------------------
            case 'balloon': {
                const red = [196, 44, 52], gold = [236, 194, 92], cream = [248, 240, 224];
                // Wicker basket + ropes + warm burner glow
                box([0, 0, 0], [0.052, 0.044, 0.052], { all: sw([148, 98, 52], 'bark') });
                for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) limb([ex * 0.022, 0.044, ez * 0.022], [ex * 0.036, 0.11, ez * 0.036], 0.0025, [180, 150, 100], { hi: false });
                // Striped envelope dome
                parts.push({ ...P.cone([0, 0.1, 0], 0.095, 0.13, [red, cream, gold, cream], { n: 12 }), c: [0, 0.18, 0] });
                ell([0, 0.19, 0], [0.096, 0.092, 0.096], red);
                ell([0, 0.195, 0], [0.06, 0.096, 0.098], cream);
                glows.push({ at: [0, 0.088, 0], n: null, r: 0.11, col: [255, 192, 92], lamp: true });
                return out;
            }
            case 'carousel': {
                const r = K.w * 0.5, H = K.h, gold = [226, 186, 90], red = [196, 40, 50], cream = [244, 236, 220];
                parts.push({ ...P.cyl([0, 0, 0], r * 0.96, 0.038, red), img: Kt.tex('cplat', R * 0.2, R * 0.04, (g, W, Hh) => { g.fillStyle = css(red); g.fillRect(0, 0, W, Hh); g.fillStyle = css(gold); g.fillRect(0, Hh * 0.15, W, Hh * 0.18); g.fillRect(0, Hh * 0.7, W, Hh * 0.12); }), topCss: rgb([150, 120, 100]), c: [0, 0.01, 0] });
                parts.push({ ...P.cyl([0, 0.038, 0], 0.044, H * 0.7, gold), img: Kt.tex('cpole', R * 0.05, R * 0.2, (g, W, Hh) => { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#a07a30'); gr.addColorStop(0.5, '#f4dc90'); gr.addColorStop(1, '#a07a30'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh); g.fillStyle = 'rgba(196,40,50,0.8)'; for (let y = 0; y < Hh; y += W * 0.8) g.fillRect(0, y, W, W * 0.2); }), top: false });
                const ch = H * 0.73, n = 5, colors = [[244, 240, 232], [60, 40, 36], [200, 160, 110], [244, 240, 232], [120, 120, 130]];
                for (let k = 0; k < n; k++) {
                    const a = k / n * TAU, pr = r * 0.66, px = Math.sin(a) * pr, pz = Math.cos(a) * pr, bob = { amp: 0.025, ph: k * 1.3 };
                    limb([px, 0.038, pz], [px, ch, pz], 0.005, gold, { hi: false });
                    const T = p => { const q = rotY(p, a + Math.PI / 2); return [q[0] + px, q[1], q[2] + pz]; }, hc = colors[k], y0 = H * 0.24;
                    const hell = (c, rr, col, o = {}) => { const p = P.ell(T(c), rr, col, { ...o, yaw: a + Math.PI / 2 }); p.img = ball(col); p.bob = bob; parts.push(p); };
                    const hl = (a0, b0, w, col) => { const p = P.limb(T(a0), T(b0), w, col); p.css = rgb(col); p.bob = bob; parts.push(p); };
                    for (const [x, z, f] of [[-0.035, -0.012, 1], [0.035, -0.012, -1], [-0.035, 0.012, 1], [0.035, 0.012, -1]]) hl([x, y0, z], [x + f * 0.025, y0 - 0.045, z], 0.006, shade(hc, 0.85));
                    hell([0, y0 + 0.01, 0], [0.055, 0.028, 0.024], hc);
                    hl([0.04, y0 + 0.02, 0], [0.06, y0 + 0.06, 0], 0.012, hc);
                    hell([0.075, y0 + 0.065, 0], [0.025, 0.014, 0.013], hc, { pitch: -0.5 });
                    hl([-0.05, y0 + 0.015, 0], [-0.075, y0 - 0.02, 0], 0.007, [230, 200, 120]);
                    hell([0, y0 + 0.04, 0], [0.018, 0.008, 0.026], red);
                }
                parts.push({ ...P.cone([0, ch, 0], r * 1.02, H * 0.27, [red, cream], { n: 16 }), c: [0, ch + 0.05, 0] });
                for (let k = 0; k < 24; k++) { const a = (k + 0.5) / 24 * TAU; dot([Math.sin(a) * r * 1.02, ch - 0.008, Math.cos(a) * r * 1.02], 0.014, k % 2 ? gold : red, [Math.sin(a), 0, Math.cos(a)], { flat: true }); }
                for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; glows.push({ at: [Math.sin(a) * r * 1.02, ch + 0.004, Math.cos(a) * r * 1.02], n: [Math.sin(a), 0.3, Math.cos(a)], r: 0.045, col: [255, 214, 140], bulb: true }); }
                limb([0, ch + H * 0.26, 0], [0, ch + H * 0.36, 0], 0.003, gold, { hi: false });
                tri([[0, ch + H * 0.36, 0], [0, ch + H * 0.31, 0], [0.05, ch + H * 0.335, 0]], red, { n: [0, 0, 1] });
                caps.push({ at: [0, ch + H * 0.26, 0], w: 0.03, h: 0.012 });
                return out;
            }

            // ---- 9. CAT BAKERY FISH LAMP & GINGERBREAD WINDMILL -------------------------------
            case 'fishlamp': {
                const lh = K.h, iron = [38, 40, 48];
                line([[0, 0, 0], [0, lh * 0.88, 0], [0.035, lh * 0.96, 0], [0.058, lh * 0.9, 0]], 0.007, 0.005, iron);
                ell([0.058, lh * 0.83, 0], [0.032, 0.018, 0.016], [255, 206, 108]);
                tri([[0.025, lh * 0.83, 0], [0.005, lh * 0.855, 0], [0.005, lh * 0.805, 0]], [255, 186, 84]);
                glows.push({ at: [0.058, lh * 0.83, 0], n: null, r: 0.1, col: [255, 204, 110], lamp: true });
                caps.push({ at: [0.02, lh * 0.97, 0], w: 0.02, h: 0.01 });
                return out;
            }
            case 'windmill': {
                // Frosting-trimmed gingerbread tower + 4 spinning peppermint pinwheel blades!
                const H = K.h * 0.65, r0 = K.w * 0.38, r1 = K.w * 0.25;
                parts.push({ ...P.cyl([0, 0, 0], r0, H, [166, 94, 48], { r2: r1 }), img: sw([166, 94, 48]), top: false });
                parts.push({ ...P.cone([0, H, 0], r1 * 1.18, 0.1, [[204, 42, 50], [250, 246, 240]], { n: 10 }), c: [0, H + 0.04, 0] });
                dot([0, H * 0.38, r0 * 0.9], 0.024, Kt.lights ? WARMWIN : DARKWIN, [0, 0, 1], { flat: true });
                glows.push({ at: [0, H * 0.38, r0 * 0.94], n: [0, 0, 1], r: 0.08, col: [255, 198, 110] });
                // Spinning peppermint blades drawn live
                const hub = [0, H * 0.84, r1 + 0.02];
                parts.push(P.fn(hub, (g, v, D) => {
                    if (facing(v, 0, 0, 1) < -0.25) return;
                    const ang = D.time * 0.9 + D.spin * 1.8 + (D.pulse || 0) * 3.5;
                    const c0 = scr(v, D.R, hub, [0, 0, 0]), len = 0.145;
                    for (let k = 0; k < 4; k++) {
                        const a = ang + k * Math.PI / 2, dx = Math.cos(a) * len, dy = Math.sin(a) * len;
                        const p1 = scr(v, D.R, [hub[0] + dx, hub[1] + dy, hub[2]], [0, 0, 0]);
                        const p2 = scr(v, D.R, [hub[0] + dx * 0.85 - Math.sin(a) * 0.032, hub[1] + dy * 0.85 + Math.cos(a) * 0.032, hub[2]], [0, 0, 0]);
                        const p3 = scr(v, D.R, [hub[0] + dx * 0.2 - Math.sin(a) * 0.024, hub[1] + dy * 0.2 + Math.cos(a) * 0.024, hub[2]], [0, 0, 0]);
                        g.fillStyle = k % 2 ? '#e43842' : '#fcf8f2';
                        g.beginPath(); g.moveTo(c0[0], c0[1]); g.lineTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.lineTo(p3[0], p3[1]); g.closePath(); g.fill();
                        g.strokeStyle = 'rgba(130,60,30,0.45)'; g.lineWidth = 0.8; g.stroke();
                    }
                    g.fillStyle = '#f8d068'; g.beginPath(); g.arc(c0[0], c0[1], 0.015 * D.R * v.k, 0, TAU); g.fill();
                }));
                caps.push({ at: [0, H + 0.1, 0], w: 0.03, h: 0.012 });
                return out;
            }

            // ---- CLASSIC & SUPPORTING PROPS ---------------------------------------------------
            case 'fir': case 'bigtree': {
                const img = art.fir(kind);
                parts.push(P.sprite(img, [0, 0, 0]));
                const th = K.h, tw = K.w, Rr = rng(kind.length * 17 + variant);
                const n = kind === 'bigtree' ? 32 : 12;
                for (let i = 0; i < n; i++) {
                    const u = 0.12 + Rr() * 0.78, a = Rr() * TAU, rr = tw * 0.5 * (1 - u * 0.82) * 0.96, c = [Math.sin(a) * rr, th * (0.08 + u * 0.85), Math.cos(a) * rr], nn = [Math.sin(a), 0.3, Math.cos(a)];
                    if (kind === 'bigtree' && i % 2) dot(c, 0.012, [[220, 40, 50], [240, 200, 80], [60, 110, 200], [200, 200, 220]][i % 4], nn, { flat: true });
                    else dot(c, tw * 0.05, SNOW, nn, { flat: true });
                }
                caps.push({ at: [0, th * 0.93, 0], w: tw * 0.08, h: th * 0.03 });
                if (kind === 'bigtree') { out.cone = { h: th, w: tw }; glows.push({ at: [0, th * 1.02, 0], n: null, r: tw * 0.24, col: [255, 220, 120], lamp: true }); }
                return out;
            }
            case 'lamp': {
                parts.push(P.sprite(art.fir('lamp'), [0, 0, 0]));
                glows.push({ at: [0, K.h * 0.93, 0], n: null, r: K.h * 0.3, col: [255, 200, 120], lamp: true });
                caps.push({ at: [0, K.h * 1.09, 0], w: K.h * 0.03, h: K.h * 0.02 });
                return out;
            }
            case 'lighthouse': {
                const H = K.h * 0.74, r0 = K.w * 0.42, r1 = K.w * 0.3;
                const tower = { ...P.cyl([0, 0, 0], r0, H, [240, 238, 232], { r2: r1 }), img: Kt.tex('tower', R * 0.1, R * 0.3, (g, W, Hh) => { g.fillStyle = css([240, 238, 232]); g.fillRect(0, 0, W, Hh); mottle(g, 0, 0, W, Hh, [[226, 224, 218], [252, 250, 246]], 20, W * 0.12, rng(3), 0.4); }), bands: [null, '#b8262e', null, '#b8262e', null, '#b8262e', null], top: false };
                parts.push(tower);
                for (const [y, a] of [[0.45, 2.2], [0.68, -2.0]]) {
                    const rr = r0 + (r1 - r0) * y - 0.002, n = [Math.sin(a), 0, Math.cos(a)];
                    dot([Math.sin(a) * (rr + 0.002), H * y, Math.cos(a) * (rr + 0.002)], 0.012, Kt.lights ? [255, 210, 130] : DARKWIN, n, { flat: true });
                    glows.push({ at: [Math.sin(a) * rr, H * y, Math.cos(a) * rr], n, r: 0.05, col: [255, 200, 120] });
                }
                parts.push({ ...P.cyl([0, H, 0], r1 * 1.45, 0.018, [40, 40, 48]), img: sw([40, 40, 48]), topCss: rgb([70, 70, 80]) });
                parts.push({ ...P.cyl([0, H + 0.018, 0], r1 * 0.85, 0.07, [255, 230, 160]), img: Kt.tex('lantern', R * 0.05, R * 0.07, (g, W, Hh) => { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#c89a50'); gr.addColorStop(0.5, Kt.lights ? '#fff6d0' : '#8090a8'); gr.addColorStop(1, '#a07840'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh); }, false), top: false });
                parts.push({ ...P.cone([0, H + 0.088, 0], r1 * 1.0, 0.07, [[180, 36, 44]], { n: 10 }), c: [0, H + 0.11, 0] });
                const lamp = [0, H + 0.053, 0];
                glows.push({ at: lamp, n: null, r: 0.12, col: [255, 236, 170], lamp: true });
                out.beam = lamp;
                caps.push({ at: [0, H + 0.15, 0], w: 0.02, h: 0.01 });
                return out;
            }
            case 'snowman': {
                const sh = K.h, W = [242, 246, 253];
                for (const [y, r] of [[sh * 0.2, sh * 0.21], [sh * 0.52, sh * 0.16], [sh * 0.8, sh * 0.12]]) ell([0, y, 0], [r, r * 0.96, r], W);
                const hy = sh * 0.8, hr = sh * 0.12;
                for (const e of [-1, 1]) dot([e * hr * 0.4, hy + hr * 0.18, hr * 0.88], hr * 0.11, [24, 22, 26], [e * 0.3, 0.2, 0.93]);
                line([[0, hy, hr * 0.9], [0, hy - hr * 0.08, hr * 1.9]], hr * 0.13, hr * 0.02, [236, 120, 40]);
                parts.push({ ...P.cyl([0, sh * 0.64, 0], sh * 0.115, sh * 0.05, [190, 36, 40]), img: sw([190, 36, 40]), top: false });
                parts.push({ ...P.cyl([0, sh * 0.9, 0], sh * 0.09, sh * 0.13, [30, 28, 32]), img: sw([30, 28, 32]) });
                parts.push({ ...P.cyl([0, sh * 0.895, 0], sh * 0.14, sh * 0.008, [30, 28, 32]), img: sw([30, 28, 32]), c: [0, sh * 0.88, 0] });
                caps.push({ at: [0, sh * 1.03, 0], w: sh * 0.09, h: sh * 0.035 });
                return out;
            }
            case 'catsnowman': {
                const sh = K.h, W = [242, 246, 253];
                ell([0, sh * 0.25, 0], [sh * 0.27, sh * 0.26, sh * 0.27], W); ell([0, sh * 0.66, 0], [sh * 0.2, sh * 0.19, sh * 0.2], W);
                const hy = sh * 0.66, hr = sh * 0.2;
                for (const e of [-1, 1]) {
                    tri([[e * hr * 0.25, hy + hr * 0.75, 0.01], [e * hr * 0.85, hy + hr * 0.6, 0], [e * hr * 0.75, hy + hr * 1.35, 0.01]], [236, 240, 250], { n: [0, 0.2, 1] });
                    dot([e * hr * 0.38, hy + hr * 0.15, hr * 0.92], hr * 0.09, [24, 22, 26], [e * 0.35, 0.15, 0.92]);
                }
                dot([0, hy - hr * 0.08, hr * 0.98], hr * 0.08, [230, 130, 140], [0, 0, 1]);
                parts.push({ ...P.cyl([0, sh * 0.46, 0], sh * 0.17, sh * 0.03, [190, 36, 40]), img: sw([190, 36, 40]), top: false });
                caps.push({ at: [0, hy + hr * 0.95, 0], w: hr * 0.5, h: hr * 0.15 });
                return out;
            }
            case 'bench': {
                const bw = K.w, wood = [120, 76, 46], iron = [40, 36, 40];
                for (const x of [-bw * 0.42, bw * 0.38]) { limb([x, 0, 0.03], [x, 0.05, 0.03], 0.004, iron, { hi: false }); limb([x, 0, -0.03], [x, 0.11, -0.035], 0.004, iron, { hi: false }); }
                box([0, 0.048, 0], [bw, 0.008, 0.07], { all: sw(wood, 'bark') }, { snow: sw(SNOW, 'snow') });
                box([0, 0.07, -0.034], [bw, 0.045, 0.006], { all: sw(wood, 'bark') });
                caps.push({ at: [0, 0.117, -0.034], w: bw * 0.45, h: 0.006 });
                return out;
            }
            case 'skaters': {
                const sh = K.h;
                for (const [z, coat, hat] of [[-sh * 0.17, [170, 40, 44], [240, 236, 228]], [sh * 0.17, [50, 80, 140], [200, 50, 60]]]) {
                    for (const e of [-1, 1]) {
                        const leg = P.limb([0, sh * 0.32, z + e * sh * 0.04], [0, sh * 0.04, z + e * sh * 0.05], sh * 0.03, [40, 36, 44]);
                        leg.css = rgb([40, 36, 44]); leg.stride = e; parts.push(leg);
                    }
                    ell([0, sh * 0.5, z], [sh * 0.09, sh * 0.2, sh * 0.1], coat);
                    ell([0, sh * 0.8, z], [sh * 0.075, sh * 0.085, sh * 0.075], [236, 196, 168]);
                    ell([0, sh * 0.85, z], [sh * 0.078, sh * 0.06, sh * 0.078], hat);
                }
                limb([0, sh * 0.55, -sh * 0.12], [sh * 0.04, sh * 0.45, 0], sh * 0.025, [170, 40, 44]); limb([0, sh * 0.55, sh * 0.12], [sh * 0.04, sh * 0.45, 0], sh * 0.025, [50, 80, 140]);
                return out;
            }
            case 'presents': {
                const pw = K.w, sets = variant ? [[[200, 60, 120], [250, 230, 120]], [[60, 140, 170], [240, 236, 228]], [[240, 200, 80], [200, 40, 50]]] : [[[180, 30, 40], [240, 210, 100]], [[40, 110, 70], [240, 236, 228]], [[60, 90, 170], [230, 60, 70]]];
                const gift = (col, rib) => Kt.tex(`gift:${col}:${rib}`, R * 0.12, R * 0.12, (g, W, Hh) => { g.fillStyle = css(col); g.fillRect(0, 0, W, Hh); g.fillStyle = css(rib); g.fillRect(W * 0.43, 0, W * 0.14, Hh); g.fillRect(0, Hh * 0.43, W, Hh * 0.14); });
                [[-pw * 0.22, 0, 0.02, pw * 0.48, pw * 0.4, 0.3], [pw * 0.22, 0, -0.03, pw * 0.4, pw * 0.34, -0.4], [-pw * 0.05, pw * 0.4, 0.015, pw * 0.32, pw * 0.26, 0.6]].forEach(([x, y, z, s, hgt, yaw], i) => {
                    const [col, rib] = sets[i], t = gift(col, rib);
                    box([x, y, z], [s, hgt, s], { all: t }, { yaw, snow: sw(SNOW, 'snow') });
                    for (const e of [-1, 1]) ell(add([x, y + hgt + s * 0.06, z], rotY([e * s * 0.12, 0, 0], yaw)), [s * 0.12, s * 0.07, s * 0.06], rib, { yaw: yaw + e * 0.3 });
                });
                return out;
            }
            case 'sledcat': {
                const sw2 = K.w, cat = [226, 140, 60];
                for (const e of [-1, 1]) line([[-sw2 * 0.45, sw2 * 0.02, e * sw2 * 0.2], [sw2 * 0.38, sw2 * 0.02, e * sw2 * 0.2], [sw2 * 0.52, sw2 * 0.12, e * sw2 * 0.2]], sw2 * 0.018, sw2 * 0.018, [210, 176, 90]);
                box([0, sw2 * 0.06, 0], [sw2 * 0.85, sw2 * 0.05, sw2 * 0.45], { all: sw([180, 36, 40], 'bark') }, { snow: sw(SNOW, 'snow') });
                ell([-sw2 * 0.06, sw2 * 0.26, 0], [sw2 * 0.18, sw2 * 0.16, sw2 * 0.15], cat);
                ell([sw2 * 0.12, sw2 * 0.46, 0], [sw2 * 0.12, sw2 * 0.11, sw2 * 0.12], cat);
                for (const e of [-1, 1]) tri([[sw2 * 0.12, sw2 * 0.53, e * sw2 * 0.04], [sw2 * 0.12, sw2 * 0.52, e * sw2 * 0.12], [sw2 * 0.13, sw2 * 0.66, e * sw2 * 0.09]], cat);
                line([[-sw2 * 0.22, sw2 * 0.2, 0], [-sw2 * 0.4, sw2 * 0.3, -sw2 * 0.04], [-sw2 * 0.38, sw2 * 0.5, -sw2 * 0.06]], sw2 * 0.04, sw2 * 0.025, cat);
                caps.push({ at: [sw2 * 0.12, sw2 * 0.57, 0], w: sw2 * 0.06, h: sw2 * 0.02 });
                return out;
            }
            case 'deer': {
                const L = K.w, col = [150, 104, 66], dark = shade(col, 0.7), legH = L * 0.45;
                for (const [x, z] of [[-L * 0.22, -L * 0.07], [L * 0.2, -L * 0.07], [-L * 0.22, L * 0.07], [L * 0.2, L * 0.07]]) line([[x, legH + L * 0.02, z], [x + L * 0.01, legH * 0.45, z], [x, 0, z]], L * 0.022, L * 0.014, z < 0 ? dark : col);
                ell([0, legH + L * 0.1, 0], [L * 0.3, L * 0.13, L * 0.12], col);
                line([[L * 0.22, legH + L * 0.14, 0], [L * 0.32, legH + L * 0.36, 0]], L * 0.05, L * 0.04, col);
                const hx = L * 0.36, hy = legH + L * 0.4;
                ell([hx, hy, 0], [L * 0.075, L * 0.06, L * 0.055], col, { pitch: -0.2 });
                for (const e of [-1, 1]) {
                    const b = [hx - L * 0.01, hy + L * 0.05, e * L * 0.03];
                    line([b, [b[0] - L * 0.02, b[1] + L * 0.12, e * L * 0.08], [b[0] - L * 0.08, b[1] + L * 0.2, e * L * 0.1]], L * 0.009, L * 0.006, [110, 80, 56]);
                }
                caps.push({ at: [-L * 0.02, legH + L * 0.23, 0], w: L * 0.18, h: L * 0.02 });
                return out;
            }
            case 'rocks': {
                const Rr = rng(31 + variant * 7), grey = variant ? [150, 160, 176] : [104, 108, 118];
                for (let k = 0; k < 4; k++) {
                    const a = k * 1.7 + Rr(), rr = K.w * (k ? 0.28 : 0.05), x = Math.sin(a) * rr, z = Math.cos(a) * rr, s = K.w * (k ? 0.18 + Rr() * 0.1 : 0.3);
                    ell([x, s * 0.5, z], [s, s * 0.7, s * 0.85], shade(grey, 0.85 + Rr() * 0.3), { yaw: Rr() * 3 });
                    ell([x, s * 0.95, z], [s * 0.75, s * 0.25, s * 0.65], SNOW, { yaw: Rr() * 3 });
                }
                return out;
            }
            case 'candycane': {
                const hgt = K.h, pts = [];
                for (let i = 0; i <= 14; i++) pts.push([0, hgt * 0.82 * i / 14, 0]);
                for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI; pts.push([0, hgt * 0.82 + Math.sin(a) * hgt * 0.14, hgt * 0.14 - Math.cos(a) * hgt * 0.14]); }
                for (let i = 0; i < pts.length - 1; i++) limb(pts[i], pts[i + 1], hgt * 0.05, i % 3 === 0 ? [200, 30, 40] : [248, 246, 240], { hi: false, cap: 'round' });
                caps.push({ at: [0, hgt * 0.97, hgt * 0.14], w: hgt * 0.05, h: hgt * 0.02 });
                return out;
            }
            case 'gingerman': {
                const gw = K.w, gh = K.h, Rv = variant;
                const shape = (g, W, Hh, iced) => {
                    g.fillStyle = css([170, 98, 46]);
                    const p = new Path2D(); const E = (x, y, rx, ry) => { p.moveTo(x + rx, y); p.ellipse(x, y, rx, ry, 0, 0, TAU); };
                    E(W / 2, Hh * 0.2, W * 0.2, Hh * 0.17); E(W / 2, Hh * 0.52, W * 0.24, Hh * 0.22);
                    for (const e of [-1, 1]) { E(W / 2 + e * W * 0.32, Hh * (Rv ? 0.36 : 0.46), W * 0.18, Hh * 0.08); E(W / 2 + e * W * 0.16, Hh * 0.82, W * 0.12, Hh * 0.17); }
                    g.fill(p);
                    if (!iced) return;
                    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = W * 0.035; g.lineCap = 'round';
                    g.beginPath(); g.arc(W / 2, Hh * 0.22, W * 0.09, 0.3, Math.PI - 0.3); g.stroke();
                    for (const e of [-1, 1]) blob(g, W / 2 + e * W * 0.07, Hh * 0.16, W * 0.03, W * 0.03, [40, 20, 20]);
                    for (const [k, c] of [[0, [220, 40, 50]], [1, [60, 170, 90]], [2, [250, 200, 60]]]) blob(g, W / 2, Hh * (0.42 + k * 0.1), W * 0.045, W * 0.045, c);
                };
                const front = Kt.tex(`gman:${Rv}`, gw * R, gh * R, (g, W, Hh) => shape(g, W, Hh, true)), back = Kt.tex('gman:back', gw * R, gh * R, (g, W, Hh) => shape(g, W, Hh, false));
                parts.push(P.quad([-gw / 2, 0, 0], [gw, 0, 0], [0, gh, 0], front, [0, 0, 1], { back, shade: false, edge: rgb([130, 74, 34]) }));
                caps.push({ at: [0, gh * 0.99, 0], w: gw * 0.12, h: gh * 0.025 });
                return out;
            }
            case 'lolly': {
                const lh = K.h, lr = K.w * 0.5;
                limb([0, 0, 0], [0, lh - lr, 0], 0.006, [246, 244, 238]);
                const disc = Kt.tex(`lolly:${variant}`, lr * 2 * R, lr * 2 * R, (g, W) => {
                    const c = W / 2, cols = variant ? ['#3d9a5c', '#fff'] : ['#d8323a', '#fff'];
                    g.fillStyle = cols[1]; g.beginPath(); g.arc(c, c, c * 0.98, 0, TAU); g.fill();
                    g.strokeStyle = cols[0]; g.lineWidth = c * 0.22; g.beginPath(); for (let a = 0; a < 18; a += 0.15) { const r = a / 18 * c * 0.9; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.stroke();
                });
                parts.push(P.quad([-lr, lh - lr * 2, 0], [lr * 2, 0, 0], [0, lr * 2, 0], disc, [0, 0, 1], { back: disc, shade: false, edge: variant ? '#3d9a5c' : '#d8323a' }));
                caps.push({ at: [0, lh, 0], w: lr * 0.4, h: lr * 0.12 });
                return out;
            }
        }
        return out;
    }

    // ---- Draw one placed model ----------------------------------------------------------------
    const _o = [0, 0, 0];
    function draw(g, model, place, D) {
        const v = S.view(place, D.cam), parts = model.parts, R = D.R;
        for (const p of parts) { at(v, p.c[0], p.c[1], p.c[2], _o); p._d = _o[2]; }
        const order = parts.length > 1 ? parts.slice().sort((a, b) => a._d - b._d) : parts;
        for (const p of order) {
            if (p.bob) {
                const y0 = v.y, d0 = v.depth, off = p.bob.amp * Math.sin((D.spin * 3 + D.time * 1.4) + p.bob.ph);
                v.y -= off * v.ct * 0.98 * v.k; v.depth += off * v.tilt * v.k;
                drawPart(g, v, D, p);
                v.y = y0; v.depth = d0;
            } else if (p.breathe) {
                const y0 = v.y, off = p.breathe * Math.sin(D.time * 1.5);
                v.y -= off * v.ct * 0.98 * v.k;
                drawPart(g, v, D, p);
                v.y = y0;
            } else if (p.wake) {
                const y0 = v.y, lift = p.wake.amp * clamp((D.pulse || 0) * 1.5 + (D.stir || 0) * 0.5);
                v.y -= lift * v.ct * 0.98 * v.k;
                drawPart(g, v, D, p);
                v.y = y0;
            } else if (p.stride) {
                const b = p.b, dx = Math.sin((D.spin * 4 + D.time * 1.6)) * p.stride * 0.03;
                p.b = [b[0] + dx, b[1], b[2]];
                drawPart(g, v, D, p);
                p.b = b;
            } else if (p.t === 'dome') drawDome(g, v, D, p);
            else drawPart(g, v, D, p);
        }
        if (D.lights && model.glows.length && D.glow) {
            g.globalCompositeOperation = 'lighter';
            for (const gl of model.glows) {
                let f = 1;
                if (gl.n) { f = facing(v, ...gl.n); if (f <= 0) continue; f = clamp(f * 2.5); }
                scr(v, R, gl.at, _o);
                const pulseBoost = gl.ember ? 1 + (D.pulse || 0) * 1.3 : 1 + (D.pulse || 0) * 0.35;
                const r = gl.r * R * v.k * (gl.lamp ? 1.5 : 1) * pulseBoost;
                const tw = gl.bulb ? 0.6 + 0.4 * Math.sin(D.time * 3 + gl.at[0] * 40) : 0.9 + 0.1 * Math.sin(D.time * 3 + gl.at[0] * 9);
                g.globalAlpha = clamp((gl.lamp ? 0.75 : 0.52) * f * tw * pulseBoost);
                g.drawImage(D.glow, _o[0] - r, _o[1] - r, r * 2, r * 2);
                // Record strong warm light spots so nearby snowflakes glow warmly as they pass!
                if (D.lightPoints && D.lightPoints.length < 18 && f > 0.35) {
                    D.lightPoints.push({ x: _o[0], y: _o[1], r: r * 1.35, col: gl.col || [255, 200, 120] });
                }
            }
            g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        }
        const cap = D.cover || 0;
        if (cap > 0.03) {
            g.fillStyle = '#f4f7fd'; g.globalAlpha = Math.min(1, cap * 1.8);
            for (const c of model.caps) {
                if (c.roof) continue;
                scr(v, R, c.at, _o);
                const w = c.w * R * v.k * (0.6 + 0.5 * Math.min(1, cap * 1.4)), h = c.h * R * v.k * (0.5 + 0.5 * Math.min(1, cap * 1.4));
                g.beginPath(); g.ellipse(_o[0], _o[1], Math.max(0.5, w), Math.max(0.4, h), 0, Math.PI, 0); g.closePath(); g.fill();
            }
            g.globalAlpha = 1;
        }
    }

    function drawDome(g, v, D, p) {
        const R = D.R, rz = p.rz || p.r, base = [0, 0, p.z || 0], B = ellipseOf(v, [p.r, 0, 0], [0, p.H, 0], [0, 0, rz]), cp = scr(v, R, base, [0, 0, 0]);
        const rim = [];
        for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; rim.push(scr(v, R, add(base, [Math.sin(a) * p.r, 0, Math.cos(a) * rz]), [0, 0, 0])); }
        let iL = 0, iR = 0;
        rim.forEach((q, i) => { if (q[0] < rim[iL][0]) iL = i; if (q[0] > rim[iR][0]) iR = i; });
        const walk = step => { const out = []; for (let i = iR; ; i = (i + step + 32) % 32) { out.push(rim[i]); if (i === iL) break; } return out; };
        const a = walk(1), b = walk(-1), near = a.reduce((m, q) => m + q[1], 0) / a.length > b.reduce((m, q) => m + q[1], 0) / b.length ? a : b;
        g.save();
        g.beginPath();
        g.save(); g.transform(B[0] * R, B[1] * R, B[2] * R, B[3] * R, cp[0], cp[1]); g.moveTo(-1, 0); g.arc(0, 0, 1, Math.PI, TAU); g.restore();
        for (const q of near) g.lineTo(q[0], q[1]);
        g.closePath(); g.clip();
        g.save(); g.transform(B[0] * R, B[1] * R, B[2] * R, B[3] * R, cp[0], cp[1]); g.drawImage(p.img.c, -1, -1, 2, 2); g.restore();
        g.restore();
    }

    return { kit, build, draw, P, HOUSES };
})();
