// Humbug Lane's pens (SPEC §10.45): one street, drawn four ways.
//
// The art (humbug-art.js) and the cast (humbug-cast.js) never touch a canvas.
// They ask a pen for shapes in metres, y up: poly, rect, ell, line, text,
// and light: glow (a halo in the air) and pool (lamplight on what is there).
// A style is a pen class and a few numbers, so the same lot comes out as
//   painted      soft shapes lit by the hour, then brushwork laid over them
//                (a stroke runs until the colour under it changes)
//   storybook    gouache: flat colour, a thin warm line that wobbles
//   picturebook  a bold line, few inks, the colour printed a little off
//   bricks       humbug-bricks.js: everything built from studded bricks
// A pen either draws a sprite (open … close: baked once, kept) or straight
// onto the frame (live: the cast). Nothing here reads a pixel in a frame:
// the brushwork reads its own sprite once, while it is baked.

const HumbugPens = (() => {
    const L = HumbugLogic, { clamp, lerp, TAU } = L;
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
    const cache = new Map();
    const rgb = hex => {
        let v = cache.get(hex);
        if (!v) { const n = parseInt(hex.slice(1), 16); v = hex.length === 4 ? [(n >> 8 & 15) * 17, (n >> 4 & 15) * 17, (n & 15) * 17] : [n >> 16 & 255, n >> 8 & 255, n & 255]; cache.set(hex, v); }
        return v;
    };
    const css = (c, a = 1) => a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
    const mul = (c, k) => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

    // The hour: the sky from the top down, the light that falls on everything
    // that is not itself a light, and the colour of the air.
    const HOURS = {
        dusk: { sky: ['#141d4a', '#27306c', '#4a5594', '#8a7a96', '#e0a868'], amb: [0.55, 0.61, 0.9], haze: [86, 100, 156], glow: '#f2b060', stars: 0.5, lamp: 1 },
        night: { sky: ['#050816', '#0b1330', '#16254e', '#22376a', '#33508a'], amb: [0.34, 0.41, 0.7], haze: [30, 44, 88], glow: '#5a78b0', stars: 1, lamp: 1.2 },
    };
    const WARM = [255, 196, 112];

    // ---- A pen ----------------------------------------------------------------------
    class Pen {
        // o: { ppm, ox, oy (where metre 0,0 is, px), seed, air (0 to 1: how much air is in front), live, skew }
        constructor(style, ctx, hour, o = {}) {
            this.style = style; this.ctx = ctx; this.hour = HOURS[hour] || HOURS.dusk; this.o = o;
            this.ppm = o.ppm || 1; this.air = o.air || 0; this.live = !!o.live; this.far = !!o.far;
            this.r = L.rng(o.seed || 1);
            this.pools = []; this.glows = []; this.texts = [];
            this.S = style.params; this.wob = this.live ? (this.S.liveWob ?? this.S.wob) : this.S.wob; this.warmth = 0;
            this.amb = this.hour.amb.map(v => lerp(v, 1, this.S.bright));
        }
        // Metres, y up, from here on.
        begin() {
            const { ctx, o, ppm } = this;
            ctx.save();
            ctx.translate(o.ox || 0, o.oy || 0); ctx.scale(ppm, -ppm);
            if (o.skew) ctx.transform(1, 0, o.skew, 1, 0, 0);
            if (o.clip) { ctx.beginPath(); for (const [x, y, w, h] of o.clip) ctx.rect(x, y, w, h); ctx.clip(); }
            ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            return this;
        }
        // A colour as it looks at this hour, in this air. o.emit: it is a light. o.l: lighter or darker. o.warm: lamplight on it (the cast).
        tone(col, o) {
            let c = typeof col === 'string' ? rgb(col) : col;
            if (o && o.l) c = mul(c, o.l);
            if (o && o.emit) return this.air ? mix(c, this.hour.haze, this.air * 0.35) : c;
            const a = this.amb, up = o && o.mat === 'snow' ? 1.16 : 1;
            c = [c[0] * a[0] * up, c[1] * a[1] * up, c[2] * a[2] * up];
            const k = (o && o.warm) || this.warmth;
            if (k) { c = [c[0] * (1 + 1.5 * k), c[1] * (1 + 0.95 * k), c[2] * (1 + 0.3 * k)]; }
            if (this.air) c = mix(c, this.hour.haze, this.air);
            if (this.S.inks) return nearest(c, o && o.mat === 'snow' ? this.S.inks.slice(1, 8) : this.S.inks);        // snow is never grey: it takes the blues
            return [Math.min(255, c[0]), Math.min(255, c[1]), Math.min(255, c[2])];
        }
        // The path through some points: straight, or by hand (each corner a little off, the edges bowed).
        trace(pts, closed, wob) {
            const ctx = this.ctx, n = pts.length;
            ctx.beginPath();
            if (!wob) { ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]); if (closed) ctx.closePath(); return; }
            const r = this.r, q = pts.map(p => [p[0] + (r() - 0.5) * wob, p[1] + (r() - 0.5) * wob]);
            ctx.moveTo(q[0][0], q[0][1]);
            const m = closed ? n : n - 1;
            for (let i = 0; i < m; i++) {
                const a = q[i], b = q[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(wob * 1.4, len * 0.08) * (r() - 0.5) * 2;
                ctx.quadraticCurveTo((a[0] + b[0]) / 2 - (b[1] - a[1]) / (len || 1) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) / (len || 1) * k, b[0], b[1]);
            }
            if (closed) ctx.closePath();
        }
        // Fill whatever path is current, then draw its line if this style has one.
        ink(col, o, y0, y1) {
            const ctx = this.ctx, S = this.S, c = this.tone(col, o), emit = o && o.emit;
            const g = this.live || emit ? 0 : (o && o.grad !== undefined ? o.grad : S.grad);
            if (o && o.a !== undefined) ctx.globalAlpha = o.a;
            if (g && y1 > y0) { const gr = ctx.createLinearGradient(0, y1, 0, y0); gr.addColorStop(0, css(mul(c, 1 + g))); gr.addColorStop(1, css(mul(c, 1 - g))); ctx.fillStyle = gr; } else ctx.fillStyle = css(c);
            if (S.off && !this.live) { ctx.save(); ctx.translate(S.off, -S.off * 0.7); ctx.fill(); ctx.restore(); } else ctx.fill();
            if (S.edge && !(o && o.edge === false)) {
                ctx.lineWidth = S.edge * (o && o.edgeK || 1) * (this.far ? 1.5 : 1) * (0.85 + this.r() * 0.3);
                ctx.strokeStyle = css(emit ? mix(c, rgb(S.edgeCol), 0.75) : this.tone(S.edgeCol, { l: 1.6 }));
                ctx.stroke();
            }
            if (o && o.a !== undefined) ctx.globalAlpha = 1;
        }
        poly(pts, col, o) {
            let y0 = Infinity, y1 = -Infinity;
            for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
            this.trace(pts, true, o && o.wob !== undefined ? Math.min(o.wob, this.wob) : this.wob);
            this.ink(col, o, y0, y1);
        }
        rect(x, y, w, h, col, o) { this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], col, o); }
        ell(cx, cy, rx, ry, col, o) {
            const ctx = this.ctx, wob = this.wob;
            ctx.beginPath();
            if (wob && rx > 0.12) ctx.ellipse(cx + (this.r() - 0.5) * wob, cy + (this.r() - 0.5) * wob, rx * (1 + (this.r() - 0.5) * 0.08), ry * (1 + (this.r() - 0.5) * 0.08), (this.r() - 0.5) * 0.3, 0, TAU);
            else ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
            this.ink(col, rx < 0.07 ? { ...o, edge: false } : o, cy - ry, cy + ry);
        }
        dot(x, y, r, col, o) { this.ell(x, y, r, r, col, o); }
        // An open line with round ends: wires, stems, limbs.
        line(pts, w, col, o) {
            const ctx = this.ctx, S = this.S, c = this.tone(col, o);
            this.trace(pts, false, o && o.wob !== undefined ? Math.min(o.wob, this.wob) : this.wob * 0.6);
            if (o && o.a !== undefined) ctx.globalAlpha = o.a;
            if (S.edge && w > S.edge * 2.2 && !(o && o.edge === false)) { ctx.lineWidth = w + S.edge * 1.6; ctx.strokeStyle = css(this.tone(S.edgeCol, { l: 1.6 })); ctx.stroke(); }
            ctx.lineWidth = w; ctx.strokeStyle = css(c); ctx.stroke();
            if (o && o.a !== undefined) ctx.globalAlpha = 1;
        }
        // Lettering: the signwriter's, in this style's hand. Centred on x; y is its baseline.
        text(s, x, y, size, col, o = {}, again) {
            const ctx = this.ctx, k = this.ppm, S = this.S;
            if (!again && !this.live) this.texts.push([s, x, y, size, col, o, ctx.getTransform(), k]);
            ctx.save();
            ctx.translate(x, y); ctx.scale(1 / k, -1 / k);
            if (o.rot) ctx.rotate(o.rot);
            let px = size * k;
            ctx.font = `${o.weight || S.weight} ${px}px ${S.font}`;
            if (o.maxW) { const w = ctx.measureText(s).width; if (w > o.maxW * k) { px *= o.maxW * k / w; ctx.font = `${o.weight || S.weight} ${px}px ${S.font}`; } }
            ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'alphabetic';
            if (px >= 3) { ctx.fillStyle = css(this.tone(col, o)); ctx.fillText(s, 0, 0); }
            else { const w = ctx.measureText(s).width; ctx.globalAlpha = 0.7; ctx.fillStyle = css(this.tone(col, o)); ctx.fillRect(-w / 2, -px * 0.7, w, px * 0.6); }      // too small to letter: a bar of its colour
            ctx.restore();
        }
        // A halo in the air round a light (beyond what it lights), and lamplight on whatever is there.
        // (Each is kept with the transform it was asked for under, and laid on when the sprite is finished.)
        glow(x, y, r, col, a = 1) { if (this.live) this.stamp(x, y, r, col, a); else this.glows.push([x, y, r, col, a, this.ctx.getTransform()]); }
        pool(x, y, r, k = 1, col) { if (!this.live) this.pools.push([x, y, r, k, col, this.ctx.getTransform()]); }
        // The same hand for the same shape, whatever was drawn before it: a lit window must sit exactly on its dark one.
        seed(n) { this.r = L.rng((this.o.seed || 1) + n * 977); }
        stamp(x, y, r, col, a) {
            const ctx = this.ctx, h = halo(col || '#ffd27a');
            ctx.globalAlpha = clamp(a * this.S.glow); ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(h, x - r, y - r, r * 2, r * 2);
            ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        }
        end() { this.ctx.restore(); }

        // Finish a sprite: lamplight, this style's texture, halos. Returns the work still to do, a little at a time (the brush), or null.
        close() {
            const { ctx, S } = this, cv = ctx.canvas;
            this.light(cv);
            this.end();
            return this.texture(cv);
        }
        light(cv) {
            const { ctx, S, pools } = this;
            if (pools.length && S.pool > 0) {
                const t = canvas(cv.width, cv.height), g = t.getContext('2d');
                g.globalCompositeOperation = 'lighter';
                for (const [x, y, r, k, col, m] of pools) { g.setTransform(m); g.globalAlpha = clamp(k * S.pool * this.hour.lamp); g.drawImage(halo(col || '#ffb060'), x - r, y - r, r * 2, r * 2); }
                g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(cv, 0, 0);
                ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = S.poolBlend; ctx.drawImage(t, 0, 0); ctx.restore();
            }
            this.halos();
        }
        // The signwriter comes last: letters too small for a brush are laid over the paint.
        letters() { const ctx = this.ctx, k = this.ppm; ctx.save(); for (const [s, x, y, size, col, o, m, kk] of this.texts) { ctx.setTransform(m); this.ppm = kk; this.text(s, x, y, size, col, o, true); } this.ppm = k; ctx.restore(); }
        halos() { const ctx = this.ctx; ctx.save(); for (const [x, y, r, col, a, m] of this.glows) { ctx.setTransform(m); this.stamp(x, y, r, col, a); } ctx.restore(); }
        texture() { return null; }
    }

    // A soft round light, baked once a colour: every halo, pool and bulb is this, scaled.
    const halos = new Map();
    function halo(col) {
        let h = halos.get(col);
        if (h) return h;
        h = canvas(96, 96);
        const g = h.getContext('2d'), c = rgb(col), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
        gr.addColorStop(0, css(c, 0.95)); gr.addColorStop(0.18, css(c, 0.55)); gr.addColorStop(0.45, css(c, 0.2)); gr.addColorStop(0.75, css(c, 0.05)); gr.addColorStop(1, css(c, 0));
        g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
        halos.set(col, h);
        return h;
    }
    function nearest(c, inks) {
        let best = inks[0], d = Infinity;
        for (const k of inks) { const e = (k[0] - c[0]) ** 2 * 0.9 + (k[1] - c[1]) ** 2 * 1.2 + (k[2] - c[2]) ** 2 * 0.8; if (e < d) { d = e; best = k; } }
        return best;
    }

    // ---- Painted --------------------------------------------------------------------
    // The shapes are the underpainting; the brush goes over them afterwards.
    class PaintedPen extends Pen {
        texture(cv) {
            const ctx = cv.getContext('2d'), q = this.o.quality || {};
            // Soften: the picture laid over itself from half the size.
            const half = canvas(cv.width / 2, cv.height / 2), h = half.getContext('2d');
            h.imageSmoothingQuality = 'high'; h.drawImage(cv, 0, 0, half.width, half.height);
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.5; ctx.drawImage(half, 0, 0, cv.width, cv.height); ctx.restore();
            if (q.passes === 0) return null;
            return brush(cv, { seed: this.o.seed || 1, unit: (this.o.unit || 1) * (q.brush || 1), passes: q.passes || 4, ridge: q.ridge !== false, redo: () => { this.letters(); this.halos(); } });
        }
    }

    // Brushwork over a finished sprite. Each stroke takes the colour under its
    // middle, runs along the edge it is on (or nearly level, where there is
    // none) until the colour changes, and leaves a ridge. Broad strokes only
    // where the picture is plain; fine ones where it is not. A generator: the
    // manager runs it a few milliseconds a frame.
    function* brush(cv, o) {
        const w = cv.width, h = cv.height, g = cv.getContext('2d');
        const under = canvas(w / 2, h / 2);
        { const u = under.getContext('2d'); u.imageSmoothingQuality = 'high'; u.drawImage(cv, 0, 0, under.width, under.height); }
        // Read before the halos went on would be better still; they are faint where a stroke may start.
        const D = g.getImageData(0, 0, w, h).data, r = L.rng(o.seed + 77), tol = 46;
        const widths = [22, 11, 5.5, 2.8].slice(0, o.passes).map(v => Math.max(1.6, v * o.unit));
        const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.lineCap = 'round';
        let n = 0;
        for (let p = 0; p < widths.length; p++) {
            const sw = widths[p], step = sw * 0.9, last = p === widths.length - 1, half = sw * 0.55, st = Math.max(1, sw * 0.3), max = sw * 3.2;
            for (let gy = step * 0.5; gy < h; gy += step) for (let gx = step * 0.5; gx < w; gx += step) {
                const x = gx + (r() - 0.5) * step, y = gy + (r() - 0.5) * step, xi = x | 0, yi = y | 0;
                if (xi < 0 || yi < 0 || xi >= w || yi >= h) continue;
                const i = (yi * w + xi) * 4;
                if (D[i + 3] < 170) continue;
                const R = D[i], G = D[i + 1], B = D[i + 2];
                let plain = true, ex = 0, ey = 0;
                for (const [dx, dy] of DIRS) {
                    const px = (x + dx * half) | 0, py = (y + dy * half) | 0;
                    if (px < 0 || py < 0 || px >= w || py >= h) { plain = false; continue; }
                    const q = (py * w + px) * 4;
                    if (D[q + 3] < 128) { plain = false; continue; }
                    const d = Math.abs(D[q] - R) + Math.abs(D[q + 1] - G) + Math.abs(D[q + 2] - B);
                    if (d > tol) plain = false;
                    const lum = D[q] + D[q + 1] + D[q + 2];
                    ex += dx * lum; ey += dy * lum;
                }
                if (!plain && !last) continue;                         // a finer brush will come for it
                if (plain && p > 1 && r() < 0.72) continue;            // already covered, broadly
                const mag = Math.hypot(ex, ey);
                const ang = mag > 40 ? Math.atan2(ey, ex) + Math.PI / 2 : (L.noise(o.seed, x / (60 * o.unit) + y / (140 * o.unit)) - 0.5) * 1.3 + (r() - 0.5) * 0.5;
                const dx = Math.cos(ang), dy = Math.sin(ang);
                let fwd = 0, bwd = 0;
                for (let s = st; s <= max; s += st) { const px = (x + dx * s) | 0, py = (y + dy * s) | 0; if (px < 0 || py < 0 || px >= w || py >= h) break; const q = (py * w + px) * 4; if (D[q + 3] < 128 || Math.abs(D[q] - R) + Math.abs(D[q + 1] - G) + Math.abs(D[q + 2] - B) > tol) break; fwd = s; }
                for (let s = st; s <= max; s += st) { const px = (x - dx * s) | 0, py = (y - dy * s) | 0; if (px < 0 || py < 0 || px >= w || py >= h) break; const q = (py * w + px) * 4; if (D[q + 3] < 128 || Math.abs(D[q] - R) + Math.abs(D[q + 1] - G) + Math.abs(D[q + 2] - B) > tol) break; bwd = s; }
                const v = 1 + (r() - 0.5) * 0.16, wm = (r() - 0.5) * 0.06, len = fwd + bwd;
                const cr = clamp(R * v * (1 + wm), 0, 255) | 0, cg = clamp(G * v, 0, 255) | 0, cb = clamp(B * v * (1 - wm), 0, 255) | 0;
                const x0 = x - dx * bwd, y0 = y - dy * bwd, x1 = x + dx * fwd, y1 = y + dy * fwd, bend = (r() - 0.5) * len * 0.22;
                const mx = (x0 + x1) / 2 - dy * bend, my = (y0 + y1) / 2 + dx * bend;
                g.globalAlpha = 0.86; g.lineWidth = sw; g.strokeStyle = `rgb(${cr},${cg},${cb})`;
                g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1 + 0.01, y1 + 0.01); g.stroke();
                if (o.ridge && sw >= 5) {
                    const ox = -dy * sw * 0.3, oy = dx * sw * 0.3;
                    g.lineWidth = sw * 0.2; g.globalAlpha = 0.26; g.strokeStyle = `rgb(${Math.min(255, cr * 1.12 + 6) | 0},${Math.min(255, cg * 1.12 + 6) | 0},${Math.min(255, cb * 1.1 + 6) | 0})`;
                    g.beginPath(); g.moveTo(x0 + ox, y0 + oy); g.quadraticCurveTo(mx + ox, my + oy, x1 + ox, y1 + oy); g.stroke();
                    g.globalAlpha = 0.2; g.strokeStyle = `rgb(${cr * 0.82 | 0},${cg * 0.82 | 0},${cb * 0.86 | 0})`;
                    g.beginPath(); g.moveTo(x0 - ox, y0 - oy); g.quadraticCurveTo(mx - ox, my - oy, x1 - ox, y1 - oy); g.stroke();
                }
                if (++n % 300 === 0) { g.restore(); yield n; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.lineCap = 'round'; }
            }
        }
        // Keep the paint to the shape it was laid on, its edge a little lost; then the halos again, over the paint.
        g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high'; g.drawImage(under, 0, 0, w, h);
        g.restore();
        o.redo && o.redo();
        return n;
    }

    // ---- Storybook and picture-book ------------------------------------------------
    // Paper: a speckle laid over the paint, kept to the shape.
    let grainTile = null;
    function grain() {
        if (grainTile) return grainTile;
        grainTile = canvas(128, 128);
        const g = grainTile.getContext('2d'), r = L.rng(5);
        for (let i = 0; i < 2600; i++) { const v = r(); g.fillStyle = v < 0.5 ? `rgba(255,250,235,${0.03 + r() * 0.07})` : `rgba(20,16,40,${0.03 + r() * 0.06})`; const s = 1 + r() * 2.2; g.fillRect(r() * 128, r() * 128, s, s * (0.6 + r())); }
        return grainTile;
    }
    class PaperPen extends Pen {
        texture(cv) {
            const g = cv.getContext('2d');
            g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = this.S.grain;
            g.fillStyle = g.createPattern(grain(), 'repeat'); g.fillRect(0, 0, cv.width, cv.height);
            g.restore();
            return null;
        }
    }

    // ---- The styles --------------------------------------------------------------------
    // bright: how far the hour's light is lifted toward plain daylight. wob: how
    // far a corner strays (m). edge: the line's width (m). pool, glow: how
    // much lamplight and halo. snow: how the falling snow is drawn.
    const INKS = ['#10162e', '#1d2a55', '#2f4a8a', '#5f7fc0', '#8fa6d8', '#bccbea', '#dbe4f4', '#f4f6fb', '#f6e7b8', '#f2b63a', '#e0732a', '#b3261e', '#6e1f1f', '#1f5a3a', '#3f8a52', '#8a5a34', '#4a2e1e', '#565a68', '#73788a', '#8d8f98', '#a9adb8', '#c9c2b0', '#7a4636', '#9a8a70'].map(rgb);
    const STYLES = {
        painted: { id: 'painted', Pen: PaintedPen, params: { bright: 0, wob: 0.03, edge: 0, liveWob: 0, grad: 0.16, pool: 0.85, poolBlend: 'color-dodge', glow: 0.9, font: 'Georgia, "Times New Roman", serif', weight: 'bold', snow: 'soft' } },
        storybook: { id: 'storybook', Pen: PaperPen, params: { bright: 0.3, wob: 0.07, liveWob: 0.035, edge: 0.045, edgeCol: '#4a2c20', grad: 0.07, pool: 0.5, poolBlend: 'color-dodge', glow: 0.8, grain: 0.4, font: 'Georgia, "Times New Roman", serif', weight: 'italic bold', snow: 'fluffy' } },
        picturebook: { id: 'picturebook', Pen: PaperPen, params: { bright: 0.42, wob: 0.13, liveWob: 0.05, edge: 0.1, edgeCol: '#0c1228', grad: 0, off: 0.07, inks: INKS, pool: 0, poolBlend: 'screen', glow: 0.45, grain: 0.45, font: '"Arial Rounded MT Bold", "Trebuchet MS", ui-rounded, sans-serif', weight: 'bold', snow: 'bold', lean: 0.07 } },
    };

    // A pen for a new sprite: w × h px, a metre is ppm px, metre (0,0) at (ox, oy).
    function open(styleId, hour, w, h, o) {
        const style = STYLES[styleId] || STYLES.painted, cv = canvas(w, h);
        const pen = new style.Pen(style, cv.getContext('2d'), hour, o);
        pen.canvas = cv;
        return pen.begin();
    }
    // A pen straight onto the frame, for whoever moves. The caller has set the transform to metres, y up.
    function live(styleId, hour, ctx, o = {}) {
        const style = STYLES[styleId] || STYLES.painted;
        const pen = new style.Pen(style, ctx, hour, { ...o, live: true });
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        return pen;
    }

    return { canvas, rgb, css, mul, mix, HOURS, WARM, Pen, PaperPen, STYLES, open, live, halo, brush, nearest };
})();
