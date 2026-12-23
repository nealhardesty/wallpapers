// Snow Globe (SPEC §10.43): the art. Painted in two steps: an underpainting
// lit by the candle (or sunset) and window light, then brushwork over it
// running along the form until the colour changes (SnowGlobeLogic.run).
// Includes four lighting moods (night, sunset, twilight, blizzard), cozy
// tabletop storytelling props (steaming cocoa mug, brass key, pine sprigs),
// crystal glass + refracted caustics, heirloom bases with brass movement
// window and engraved nameplate, twelve scene-matched grounds, redesigned
// anatomical cats across three cozy poses + refracted peek face, and
// scene-magic particle sprites (petals, stardust, moons, embers, fireflies).

const SnowGlobeArt = (() => {
    const { TAU, clamp, mix, rng, run, FLOOR, FLOOR_R, TILT, project, KINDS } = SnowGlobeLogic;

    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
    const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
    const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
    const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const WARM = [255, 186, 110], COOL = [150, 178, 230], SNOW = [236, 242, 252];
    function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU); }
    function blob(g, x, y, rx, ry, col, a = 1, rot = 0) { g.fillStyle = css(col, a); ell(g, x, y, rx, ry, rot); g.fill(); }
    function poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }

    function light(g, x0, y0, x1, y1, side, o = {}) {
        g.save();
        g.globalCompositeOperation = 'source-atop';
        const gr = g.createLinearGradient(side > 0 ? x0 : x1, 0, side > 0 ? x1 : x0, 0);
        gr.addColorStop(0, `rgba(10,12,30,${o.dark ?? 0.5})`); gr.addColorStop(0.55, 'rgba(10,12,30,0)'); gr.addColorStop(1, css(o.warmCol || WARM, o.warm ?? 0.28));
        g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
        const gv = g.createLinearGradient(0, y0, 0, y1);
        gv.addColorStop(0, css(o.topCol || COOL, o.top ?? 0.16)); gv.addColorStop(0.5, 'rgba(0,0,0,0)'); gv.addColorStop(1, `rgba(8,8,20,${o.foot ?? 0.3})`);
        g.fillStyle = gv; g.fillRect(x0, y0, x1 - x0, y1 - y0);
        g.restore();
    }
    function mottle(g, x0, y0, w, h, cols, n, size, R, a = 0.35) {
        g.save(); g.globalCompositeOperation = 'source-atop';
        for (let i = 0; i < n; i++) { const c = cols[Math.floor(R() * cols.length)]; blob(g, x0 + R() * w, y0 + R() * h, size * (0.5 + R()), size * (0.3 + R() * 0.6), c, a * (0.4 + R() * 0.6), R() * TAU); }
        g.restore();
    }
    function soften(src, factor) {
        const small = canvas(src.width / factor, src.height / factor), out = canvas(src.width, src.height);
        const s = small.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(src, 0, 0, small.width, small.height);
        const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(small, 0, 0, out.width, out.height);
        return out;
    }
    function glow(r, col, core = 0.25) {
        const c = canvas(r * 2, r * 2), g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
        gr.addColorStop(0, css(lerp(col, [255, 255, 255], 0.4), 1)); gr.addColorStop(core, css(col, 0.5)); gr.addColorStop(0.6, css(col, 0.12)); gr.addColorStop(1, css(col, 0));
        g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
        return c;
    }

    // ---- Brushwork generator ------------------------------------------------------------------
    function* strokes(src, o = {}) {
        const w = src.width, h = src.height, out = canvas(w, h), g = out.getContext('2d');
        g.drawImage(src, 0, 0);
        if (w < 8 || h < 8) return out;
        const data = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
        const R = rng((o.seed || 1) * 7919 + 17), widths = o.widths || [12, 6, 3], len = o.len || 2.4, tol = o.tol || 64, jit = o.jit ?? 0.07;
        g.lineCap = 'round';
        let n = 0;
        for (let pass = 0; pass < widths.length; pass++) {
            const bw = widths[pass];
            if (bw < 0.8) continue;
            const step = bw * 0.62, cols = Math.ceil(w / step), rows = Math.ceil(h / step), skip = pass === widths.length - 1 ? (o.fine ?? 0.45) : pass === 0 ? 0.1 : 0;
            for (let gy = 0; gy < rows; gy++) {
                for (let gx = 0; gx < cols; gx++) {
                    if (skip && R() < skip) continue;
                    const x = Math.min(w - 2, Math.max(1, (gx + R()) * step)), y = Math.min(h - 2, Math.max(1, (gy + R()) * step)), i = ((y | 0) * w + (x | 0)) * 4;
                    if (data[i + 3] < 140) continue;
                    let ang = o.dir ? o.dir(x / w, y / h) : null;
                    if (ang == null) {
                        const s = Math.max(1, Math.round(bw * 0.5)), xa = Math.max(0, (x | 0) - s), xb = Math.min(w - 1, (x | 0) + s), ya = Math.max(0, (y | 0) - s), yb = Math.min(h - 1, (y | 0) + s);
                        const L = q => data[q] + data[q + 1] + data[q + 2];
                        const gxv = L(((y | 0) * w + xb) * 4) - L(((y | 0) * w + xa) * 4), gyv = L((yb * w + (x | 0)) * 4) - L((ya * w + (x | 0)) * 4);
                        ang = Math.abs(gxv) + Math.abs(gyv) > 30 ? Math.atan2(gyv, gxv) + Math.PI / 2 : R() * Math.PI;
                    }
                    ang += (R() - 0.5) * 0.45;
                    const dx = Math.cos(ang), dy = Math.sin(ang), max = bw * len * (0.6 + R() * 0.6), st = Math.max(1, bw / 3);
                    const a = run(data, w, h, x, y, -dx, -dy, max, st, tol), b = run(data, w, h, x, y, dx, dy, max, st, tol);
                    const kv = 1 + (R() - 0.5) * 2 * jit, tw = (R() - 0.5) * 2 * jit * 40;
                    const r = clamp((data[i] * kv + tw) / 255), gg = clamp(data[i + 1] * kv / 255), bb = clamp((data[i + 2] * kv - tw) / 255);
                    const x0 = x - dx * a, y0 = y - dy * a, x1 = x + dx * b + 0.01, y1 = y + dy * b + 0.01, bend = (R() - 0.5) * 0.3 * (a + b);
                    g.globalAlpha = 0.9; g.lineWidth = bw * (0.75 + R() * 0.4); g.strokeStyle = `rgb(${r * 255 | 0},${gg * 255 | 0},${bb * 255 | 0})`;
                    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x - dy * bend, y + dx * bend, x1, y1); g.stroke();
                    if (bw >= 5) {
                        const ox = -0.28 * bw, oy = -0.32 * bw;
                        g.lineWidth = bw * 0.2; g.globalAlpha = 0.26; g.strokeStyle = `rgb(${clamp(r * 1.12 + 0.03) * 255 | 0},${clamp(gg * 1.12 + 0.03) * 255 | 0},${clamp(bb * 1.1 + 0.03) * 255 | 0})`;
                        g.beginPath(); g.moveTo(x0 + ox, y0 + oy); g.quadraticCurveTo(x - dy * bend + ox, y + dx * bend + oy, x1 + ox, y1 + oy); g.stroke();
                    }
                    if ((++n & 255) === 0) yield n;
                }
            }
        }
        g.globalAlpha = 1;
        if (o.keep !== false) { g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-over'; }
        if (o.after) o.after(g);
        out.strokes = n;
        return out;
    }
    function paint(src, o) { const it = strokes(src, o); let r; while (!(r = it.next()).done); return r.value; }
    function weave(g, w, h, seed, a = 0.07) {
        const t = canvas(96, 96), tc = t.getContext('2d'), id = tc.createImageData(96, 96), R = rng(seed);
        for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const v = 128 + 24 * Math.sin(x * Math.PI / 1.5) * Math.sin(y * Math.PI / 1.5) + (R() - 0.5) * 40, q = (y * 96 + x) * 4; id.data[q] = id.data[q + 1] = id.data[q + 2] = v; id.data[q + 3] = 255; }
        tc.putImageData(id, 0, 0);
        g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = a; g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
    }

    // ---- Four lighting moods: night, sunset, twilight, blizzard -------------------------------
    const MOODS = {
        night: {
            sky: ['#09102b', '#1a2b56', '#3a4a78'], moon: [244, 240, 222], moonGlow: [150, 174, 236], stars: 95,
            hills: [[84, 102, 144], [120, 138, 178], [164, 180, 214]], windowWash: [148, 176, 230], frost: 0.55,
        },
        sunset: {
            sky: ['#26183e', '#92405a', '#f29f64'], moon: [255, 224, 152], moonGlow: [255, 166, 92], stars: 24,
            hills: [[118, 78, 108], [156, 106, 126], [210, 158, 152]], windowWash: [255, 176, 112], frost: 0.34, sun: true,
        },
        twilight: {
            sky: ['#0f1c42', '#28457c', '#746c9c'], moon: [242, 238, 226], moonGlow: [176, 194, 244], stars: 65,
            hills: [[88, 106, 154], [126, 144, 190], [176, 188, 224]], windowWash: [164, 184, 242], frost: 0.45,
        },
        blizzard: {
            sky: ['#162034', '#31425e', '#627490'], moon: [220, 230, 244], moonGlow: [164, 188, 218], stars: 0,
            hills: [[110, 126, 150], [148, 164, 188], [188, 202, 222]], windowWash: [174, 198, 232], frost: 0.78, storm: true,
        },
    };

    function outside(L, ps, o) {
        const mood = MOODS[o.mood] || MOODS.night;
        const W = L.W * ps, H = L.H * ps, c = canvas(W, H), g = c.getContext('2d'), R = rng(o.seed * 31 + 5), win = L.win;
        g.scale(ps, ps);
        const y0 = win.y, y1 = win.y + win.h;
        const sky = g.createLinearGradient(0, y0, 0, y1);
        sky.addColorStop(0, mood.sky[0]); sky.addColorStop(0.55, mood.sky[1]); sky.addColorStop(1, mood.sky[2]);
        g.fillStyle = sky; g.fillRect(0, 0, L.W, L.H);

        // Celestial body: golden low setting sun in sunset mode, luminous moon otherwise
        const mx = win.x + win.w * (o.side > 0 ? 0.22 : 0.78);
        const my = y0 + win.h * (mood.sun ? 0.56 : 0.22);
        const mr = Math.min(win.w, win.h) * (mood.sun ? 0.085 : 0.06);
        g.drawImage(glow(mr * (mood.sun ? 9 : 7), mood.moonGlow, mood.sun ? 0.14 : 0.08), mx - mr * (mood.sun ? 9 : 7), my - mr * (mood.sun ? 9 : 7));
        if (!mood.storm) {
            blob(g, mx, my, mr, mr, mood.moon, mood.sun ? 0.92 : 1);
            if (!mood.sun) blob(g, mx - mr * 0.3, my - mr * 0.2, mr * 0.25, mr * 0.2, [218, 214, 198], 0.55);
        }
        // Subtle twilight aurora ribbon in night/twilight
        if (o.mood === 'night' || o.mood === 'twilight') {
            g.save();
            const ag = g.createLinearGradient(win.x, y0 + win.h * 0.12, win.x + win.w, y0 + win.h * 0.42);
            ag.addColorStop(0, 'rgba(70,190,170,0)'); ag.addColorStop(0.35, 'rgba(90,220,180,0.14)'); ag.addColorStop(0.65, 'rgba(130,150,255,0.12)'); ag.addColorStop(1, 'rgba(130,150,255,0)');
            g.fillStyle = ag;
            g.beginPath(); g.moveTo(win.x, y0 + win.h * 0.25); g.bezierCurveTo(win.x + win.w * 0.3, y0 + win.h * 0.08, win.x + win.w * 0.65, y0 + win.h * 0.36, win.x + win.w, y0 + win.h * 0.16);
            g.lineTo(win.x + win.w, y0 + win.h * 0.42); g.bezierCurveTo(win.x + win.w * 0.65, y0 + win.h * 0.52, win.x + win.w * 0.3, y0 + win.h * 0.28, win.x, y0 + win.h * 0.44); g.closePath(); g.fill();
            g.restore();
        }
        for (let i = 0; i < mood.stars; i++) {
            const x = win.x + R() * win.w, y = y0 + R() * win.h * 0.55;
            if (Math.hypot(x - mx, y - my) < mr * 3) continue;
            blob(g, x, y, 0.5 + R() * 1.1, 0.5 + R() * 1.1, [234, 240, 255], 0.3 + R() * 0.65);
        }
        const ridge = (base, amp, col, seed) => {
            const r = rng(seed); g.fillStyle = css(col); g.beginPath(); g.moveTo(win.x - 20, y1 + 10);
            for (let x = win.x - 20; x <= win.x + win.w + 20; x += 8) g.lineTo(x, base + Math.sin(x * 0.006 + seed) * amp + Math.sin(x * 0.017 + seed * 2) * amp * 0.4 + (r() - 0.5) * 2);
            g.lineTo(win.x + win.w + 20, y1 + 10); g.closePath(); g.fill();
        };
        ridge(y0 + win.h * 0.66, win.h * 0.05, mood.hills[0], 3);
        ridge(y0 + win.h * 0.76, win.h * 0.04, mood.hills[1], 7);
        for (let i = 0; i < 28; i++) {
            const x = win.x + R() * win.w, y = y0 + win.h * (0.74 + R() * 0.06), s = win.h * (0.03 + R() * 0.035);
            g.fillStyle = css(mood.sun ? [56, 48, 66] : [36, 54, 76]); poly(g, [x, y - s * 2.2, x - s * 0.7, y, x + s * 0.7, y]); g.fill();
            g.fillStyle = css(mood.hills[2], 0.72); poly(g, [x, y - s * 2.2, x - s * 0.25, y - s * 1.4, x + s * 0.25, y - s * 1.4]); g.fill();
        }
        for (let i = 0; i < 7; i++) {
            const x = win.x + win.w * (0.15 + R() * 0.7), y = y0 + win.h * (0.8 + R() * 0.05), s = win.h * 0.035;
            g.fillStyle = css([52, 48, 68]); g.fillRect(x - s, y - s, s * 2, s * 1.2); poly(g, [x - s * 1.2, y - s, x, y - s * 1.9, x + s * 1.2, y - s]); g.fill();
            g.fillStyle = css(mood.hills[2], 0.85); poly(g, [x - s * 1.2, y - s, x, y - s * 1.9, x + s * 1.2, y - s, x, y - s * 1.5]); g.fill();
            blob(g, x - s * 0.45, y - s * 0.4, s * 0.22, s * 0.24, [255, 204, 114]);
            g.drawImage(glow(s * 1.8, [255, 174, 82]), x - s * 0.45 - s * 1.8, y - s * 0.4 - s * 1.8);
        }
        ridge(y0 + win.h * 0.9, win.h * 0.025, mood.hills[2], 11);
        return c;
    }

    // The parts of the room, back to front. `r` is what room() is working with: its canvas,
    // layout, options and dice, and `crisp`, what is drawn sharp over the soft picture.
    function windowFrame(r) {
        const { g, c, L, o, R, kind, mood, side } = r, { win, back } = L;
        const fw = Math.max(6, L.R * 0.082), cols = win.w > win.h * 1.3 ? 3 : 2, rows = 2;
        const frame = [232, 222, 206];
        g.fillStyle = css(shade(frame, 0.52)); g.fillRect(win.x - fw * 1.6, win.y - fw * 1.6, win.w + fw * 3.2, win.h + fw * 2.6);
        g.fillStyle = css(shade(frame, 0.78)); g.fillRect(win.x - fw, win.y - fw, win.w + fw * 2, win.h + fw * 1.6);
        light(g, win.x - fw * 1.6, win.y - fw * 1.6, win.x + win.w + fw * 1.6, win.y + win.h + fw, side, { warm: 0.42, dark: 0.35 });
        const pw = (win.w - fw * (cols - 1)) / cols, ph = (win.h - fw * (rows - 1)) / rows;
        c.panes = [];
        for (let j = 0; j < rows; j++) for (let q = 0; q < cols; q++) c.panes.push({ x: win.x + q * (pw + fw), y: win.y + j * (ph + fw), w: pw, h: ph });
        g.save(); g.globalCompositeOperation = 'destination-out';
        for (const p of c.panes) g.fillRect(p.x, p.y, p.w, p.h);
        g.restore();
        for (const p of c.panes) {
            for (const [fx, fy] of [[p.x, p.y + p.h], [p.x + p.w, p.y + p.h], [p.x, p.y], [p.x + p.w, p.y]]) {
                const fr = Math.min(p.w, p.h) * (fy > p.y + 1 ? 0.48 : 0.28), gr = g.createRadialGradient(fx, fy, 0, fx, fy, fr);
                gr.addColorStop(0, `rgba(224,236,252,${mood.frost})`); gr.addColorStop(0.5, `rgba(210,226,250,${mood.frost * 0.32})`); gr.addColorStop(1, 'rgba(210,226,250,0)');
                g.fillStyle = gr; g.fillRect(p.x, p.y, p.w, p.h);
            }
            for (let i = 0; i < 24; i++) { const x = p.x + R() * p.w, y = p.y + p.h * (0.7 + R() * 0.3); g.strokeStyle = `rgba(232,242,255,${mood.frost * 0.45})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 12, y - R() * 14); g.stroke(); }
        }
        if (o.treeLights) {
            const cols2 = [[255, 90, 70], [255, 200, 90], [90, 200, 120], [110, 150, 255], [255, 140, 200]];
            g.save(); g.globalAlpha = 0.42;
            for (let i = 0; i < 18; i++) {
                const p = c.panes[Math.floor(R() * c.panes.length)], x = p.x + R() * p.w, y = p.y + p.h * (0.45 + R() * 0.5), rr = L.R * (0.025 + R() * 0.03);
                g.drawImage(glow(rr * 2, cols2[i % 5], 0.5), x - rr * 2, y - rr * 2);
            }
            g.restore();
        }
        const gy = t => win.y - fw * 0.5 + Math.sin(t * Math.PI * 3) * fw * 1.2 + Math.abs(Math.sin(t * Math.PI * 3)) * fw * 0.8;
        for (let i = 0; i < 70; i++) {
            const t = i / 69, x = win.x - fw + t * (win.w + fw * 2), y = gy(t);
            blob(g, x, y, fw * 1.1, fw * 0.6, [28 + R() * 20, 68 + R() * 30, 44], 0.95, R() * TAU);
            if (i % 5 === 0) blob(g, x, y + fw * 0.4, fw * 0.28, fw * 0.28, [204, 40, 42]);
        }
        if (o.windowLights) windowBulbs(r, fw, gy);
        for (const s of [-1, 1]) {
            const x0 = s < 0 ? win.x - fw * 1.6 - L.R * 0.55 : win.x + win.w + fw * 1.6 - L.R * 0.1, cw = L.R * 0.65, col = kind === 'desk' ? [44, 66, 56] : [104, 28, 34];
            const gr = g.createLinearGradient(x0, 0, x0 + cw, 0);
            for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, css(shade(col, 0.52 + 0.48 * Math.abs(Math.sin(k * 1.7)))));
            g.fillStyle = gr; g.fillRect(x0, L.top, cw, back - L.top);
            light(g, x0, L.top, x0 + cw, back, side, { warm: 0.32, dark: 0.34 });
        }
    }
    // A string of lights up one side, along the garland and down the other.
    function windowBulbs({ c, L: { win }, crisp }, fw, gy) {
        const wire = [], swag = (x0, y0, x1, y1, n, sag) => { for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; wire.push([x + sag * Math.sin(t * Math.PI) * (y1 !== y0 ? 1 : 0), y + sag * Math.sin(t * Math.PI) * (y1 === y0 ? 1 : 0)]); } };
        const xl = win.x - fw * 1.2, xr = win.x + win.w + fw * 1.2, yb = win.y + win.h - fw;
        for (let k = 0; k < 4; k++) swag(xl, yb - (yb - win.y) * k / 4, xl, yb - (yb - win.y) * (k + 1) / 4, 6, -fw * 0.9);
        for (let i = 0; i <= 40; i++) { const t = i / 40; wire.push([win.x - fw + t * (win.w + fw * 2), gy(t) + fw * 0.7]); }
        for (let k = 0; k < 4; k++) swag(xr, win.y + (yb - win.y) * k / 4, xr, win.y + (yb - win.y) * (k + 1) / 4, 6, fw * 0.9);
        c.bulbs = wire.filter((_, i) => i % 2 === 0).map(([x, y], i) => ({ x, y: y + fw * 0.25, i }));
        crisp.push(gg => { gg.strokeStyle = 'rgba(20,40,26,0.9)'; gg.lineWidth = Math.max(1, fw * 0.12); gg.beginPath(); wire.forEach(([x, y], i) => i ? gg.lineTo(x, y) : gg.moveTo(x, y)); gg.stroke(); });
    }
    function mantelPicture({ g, L, R, side }) {
        const { back } = L;
        const fw = L.R * 2.1, fh = L.R * 1.38, fx = L.cx - fw / 2, fy = L.top + (back - L.top) * 0.1;
        g.fillStyle = css([150, 112, 50]); g.fillRect(fx - L.R * 0.1, fy - L.R * 0.1, fw + L.R * 0.2, fh + L.R * 0.2);
        light(g, fx - L.R * 0.1, fy - L.R * 0.1, fx + fw + L.R * 0.1, fy + fh + L.R * 0.1, side, { warm: 0.5 });
        const gr = g.createLinearGradient(0, fy, 0, fy + fh); gr.addColorStop(0, '#2b3550'); gr.addColorStop(0.6, '#6a7590'); gr.addColorStop(1, '#c8ccd8');
        g.fillStyle = gr; g.fillRect(fx, fy, fw, fh);
        for (let i = 0; i < 14; i++) { const x = fx + R() * fw, y = fy + fh * (0.55 + R() * 0.3), s = fh * 0.08; g.fillStyle = css([40, 56, 60]); poly(g, [x, y - s * 2, x - s * 0.6, y, x + s * 0.6, y]); g.fill(); }
    }
    // Rich darker walnut/stone tabletop surface so the glowing globe and warm lights pop dramatically!
    function tabletop({ g, c, L, o, R, kind }) {
        const top = L.back, bot = L.H;
        const surf = kind === 'desk' ? [76, 46, 30] : kind === 'mantel' ? [128, 116, 106] : [118, 92, 72];
        const sg = g.createLinearGradient(0, top, 0, bot);
        sg.addColorStop(0, css(shade(surf, 0.52))); sg.addColorStop(0.32, css(shade(surf, 0.84))); sg.addColorStop(0.78, css(shade(surf, 0.58))); sg.addColorStop(1, css(shade(surf, 0.32)));
        g.fillStyle = sg; g.fillRect(0, top, L.W, bot - top);
        g.save(); g.globalAlpha = kind === 'desk' ? 0.28 : 0.18;
        for (let i = 0; i < 42; i++) {
            const y = top + R() * (bot - top);
            g.strokeStyle = css(shade(surf, 0.45)); g.lineWidth = 0.8 + R() * 1.8;
            g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(L.W * 0.3, y + (R() - 0.5) * 16, L.W * 0.7, y + (R() - 0.5) * 16, L.W, y + (R() - 0.5) * 8); g.stroke();
        }
        g.restore();
        g.fillStyle = 'rgba(8,6,14,0.58)'; g.fillRect(0, top, L.W, Math.max(2, L.R * 0.032));
        const edge = kind === 'mantel' ? Math.min(L.foot + L.R * 0.26, L.bottom - L.R * 0.65) : L.foot + (L.bottom - L.foot) * 0.55;
        if (edge < L.H - 4) { const eg = g.createLinearGradient(0, edge, 0, L.H); eg.addColorStop(0, css(shade(surf, 0.5))); eg.addColorStop(0.12, css(shade(surf, 0.72))); eg.addColorStop(1, css(shade(surf, 0.24))); g.fillStyle = eg; g.fillRect(0, edge, L.W, L.H - edge); }
        if (kind === 'mantel') {
            for (let i = 0; i < 80; i++) { const t = i / 79, x = t * L.W, y = edge + Math.abs(Math.sin(t * Math.PI * 5)) * L.R * 0.16; blob(g, x, y, L.R * 0.09, L.R * 0.055, [28 + R() * 20, 74 + R() * 30, 48], 0.95, R() * TAU); if (i % 6 === 0) blob(g, x, y + L.R * 0.04, L.R * 0.028, L.R * 0.028, [210, 40, 40]); }
            if (o.windowLights) c.bulbs = Array.from({ length: 36 }, (_, i) => { const t = (i + 0.5) / 36; return { x: t * L.W, y: edge + Math.abs(Math.sin(t * Math.PI * 5)) * L.R * 0.16 + L.R * 0.045, i }; });
        }
    }
    // Cozy tabletop props: pine sprigs by the base, antique brass key, and a steaming stoneware cocoa mug!
    function props({ g, c, L, side }) {
        // Pine sprig tucked near the globe's base
        const px = L.base.x + side * L.base.w * 0.52, py = L.foot + L.R * 0.04;
        for (let k = 0; k < 10; k++) {
            const a = (side > 0 ? 0.2 : Math.PI - 0.2) + (k - 5) * 0.12;
            blob(g, px + Math.cos(a) * L.R * (0.06 + k * 0.022), py + Math.sin(a) * L.R * 0.04, L.R * 0.05, L.R * 0.02, [28, 68 + k * 2, 44], 0.9, a);
        }
        blob(g, px + side * L.R * 0.1, py + L.R * 0.01, L.R * 0.022, L.R * 0.022, [204, 38, 44]);
        blob(g, px + side * L.R * 0.15, py + L.R * 0.03, L.R * 0.019, L.R * 0.019, [186, 32, 38]);
        // Steaming mug of hot cocoa!
        if (L.mug?.show) {
            const M = L.mug, mh = M.h, mw = mh * 0.92, mx = M.x, my = M.y;
            // Handle
            g.strokeStyle = css([148, 52, 54]); g.lineWidth = Math.max(3, mw * 0.11);
            g.beginPath(); g.arc(mx + M.side * mw * 0.46, my - mh * 0.5, mh * 0.24, M.side > 0 ? -Math.PI * 0.45 : Math.PI * 0.55, M.side > 0 ? Math.PI * 0.45 : Math.PI * 1.45); g.stroke();
            // Mug cylinder
            g.fillStyle = css([164, 58, 58]);
            g.beginPath(); g.moveTo(mx - mw / 2, my - mh); g.lineTo(mx - mw * 0.46, my - mh * 0.06);
            g.ellipse(mx, my - mh * 0.06, mw * 0.46, mh * 0.12, 0, Math.PI, 0, true);
            g.lineTo(mx + mw / 2, my - mh); g.closePath(); g.fill();
            // Cream stoneware stripe + snowflake motif
            g.fillStyle = css([238, 228, 208], 0.85); g.fillRect(mx - mw * 0.48, my - mh * 0.65, mw * 0.96, mh * 0.18);
            light(g, mx - mw * 0.55, my - mh, mx + mw * 0.55, my, -M.side, { warm: 0.45, dark: 0.45 });
            // Mug rim & dark cocoa + two tiny marshmallows
            blob(g, mx, my - mh, mw * 0.5, mh * 0.13, [238, 228, 212]);
            blob(g, mx, my - mh, mw * 0.42, mh * 0.095, [64, 34, 22]);
            blob(g, mx - mw * 0.1, my - mh - mh * 0.01, mw * 0.09, mh * 0.045, [252, 248, 242]);
            blob(g, mx + mw * 0.12, my - mh + mh * 0.015, mw * 0.08, mh * 0.04, [246, 240, 232]);
            c.mugSteam = { x: mx, y: my - mh - mh * 0.08, w: mw * 0.65 };
        }
    }
    // Rich beeswax pillar candle in a glazed brass/ceramic dish so it stands out cleanly
    function pillarCandle({ g, c, L: { candle: cand } }) {
        const ch = cand.h, cw = ch * 0.34, x = cand.x, y = cand.y;
        // Brass saucer dish underneath
        blob(g, x, y + ch * 0.01, cw * 0.82, cw * 0.22, [136, 98, 44]);
        blob(g, x, y - ch * 0.01, cw * 0.72, cw * 0.18, [198, 152, 74]);
        // Beeswax pillar with melted drips
        g.fillStyle = css([242, 224, 188]);
        g.beginPath(); g.moveTo(x - cw / 2, y); g.lineTo(x - cw / 2, y - ch);
        g.quadraticCurveTo(x - cw * 0.2, y - ch * 1.05, x, y - ch * 0.99);
        g.quadraticCurveTo(x + cw * 0.2, y - ch * 1.05, x + cw / 2, y - ch);
        g.lineTo(x + cw / 2, y); g.closePath(); g.fill();
        // Melted wax beads running down
        blob(g, x - cw * 0.28, y - ch * 0.82, cw * 0.08, ch * 0.14, [250, 236, 206], 0.9);
        blob(g, x + cw * 0.22, y - ch * 0.87, cw * 0.07, ch * 0.1, [250, 236, 206], 0.85);
        light(g, x - cw / 2, y - ch * 1.06, x + cw / 2, y, -cand.side, { warm: 0.45, dark: 0.38 });
        const gr = g.createLinearGradient(0, y - ch, 0, y - ch * 0.62);
        gr.addColorStop(0, 'rgba(255,196,108,0.72)'); gr.addColorStop(1, 'rgba(255,196,108,0)');
        g.fillStyle = gr; g.fillRect(x - cw / 2, y - ch, cw, ch * 0.38);
        g.strokeStyle = css([40, 28, 22]); g.lineWidth = Math.max(1, ch * 0.02); g.beginPath(); g.moveTo(x, y - ch); g.lineTo(x, y - ch * 1.08); g.stroke();
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, hx = x + Math.cos(a) * cw * 0.78, hy = y - ch * 0.02 + Math.sin(a) * cw * 0.2; blob(g, hx, hy, cw * 0.2, cw * 0.09, [26, 76, 44], 1, a); if (i % 3 === 0) blob(g, hx, hy - cw * 0.05, cw * 0.055, cw * 0.055, [212, 34, 42]); }
        c.flame = { x, y: y - ch * 1.08, h: ch * 0.24 };
    }

    function room(L, ps, o) {
        const mood = MOODS[o.mood] || MOODS.night;
        const W = L.W * ps, H = L.H * ps, c = canvas(W, H), g = c.getContext('2d'), R = rng(o.seed * 17 + 3), win = L.win, side = o.side;
        g.scale(ps, ps);
        const kind = o.room || 'sill', back = L.back, cand = L.candle;
        const wallCol = kind === 'mantel' ? [88, 44, 42] : kind === 'desk' ? [48, 56, 54] : [68, 54, 52];
        g.fillStyle = css(shade(wallCol, 0.65)); g.fillRect(0, 0, L.W, back + 2);
        mottle(g, 0, 0, L.W, back, [shade(wallCol, 0.82), shade(wallCol, 0.56), lerp(wallCol, [120, 90, 70], 0.28)], 260, L.R * 0.3, R, 0.3);
        if (kind === 'mantel') {
            g.save(); g.globalAlpha = 0.18;
            for (let x = 0; x < L.W; x += L.R * 0.5) { g.fillStyle = css([150, 96, 70]); g.fillRect(x, 0, L.R * 0.08, back); for (let y = L.R * 0.2; y < back; y += L.R * 0.45) blob(g, x + L.R * 0.25, y, L.R * 0.06, L.R * 0.1, [170, 120, 80]); }
            g.restore();
        }
        const crisp = [], r = { g, c, L, o, R, kind, mood, side, crisp };
        if (kind === 'desk') shelves(g, L, win, L.R, crisp);
        if (o.candle) {
            const gr = g.createRadialGradient(cand.x, cand.y - cand.h, 0, cand.x, cand.y - cand.h, L.R * 4.2);
            gr.addColorStop(0, css(WARM, 0.6)); gr.addColorStop(0.35, css(WARM, 0.22)); gr.addColorStop(1, css(WARM, 0));
            g.fillStyle = gr; g.fillRect(0, 0, L.W, back);
        }
        const vg = g.createLinearGradient(0, 0, 0, back);
        vg.addColorStop(0, 'rgba(6,4,14,0.62)'); vg.addColorStop(1, 'rgba(6,4,14,0)');
        g.fillStyle = vg; g.fillRect(0, 0, L.W, back);

        if (kind === 'mantel') mantelPicture(r); else windowFrame(r);

        const top = back;
        tabletop(r);

        // Warm pool of candlelight + mood window sheen (and warm golden sunset beams!)
        if (o.candle) {
            const gr = g.createRadialGradient(cand.x, cand.y, 0, cand.x, cand.y, L.R * 3.5);
            gr.addColorStop(0, css(WARM, 0.56)); gr.addColorStop(0.38, css(WARM, 0.18)); gr.addColorStop(1, css(WARM, 0));
            g.save(); g.beginPath(); g.rect(0, top, L.W, L.H - top); g.clip(); g.fillStyle = gr; g.fillRect(0, top, L.W, L.H - top); g.restore();
        }
        if (kind !== 'mantel') {
            const wx = win.x + win.w / 2, wr = win.w * 0.65;
            g.save(); g.beginPath(); g.rect(0, top, L.W, L.H - top); g.clip();
            g.translate(wx, top); g.scale(1, 0.45);
            const gr = g.createRadialGradient(0, 0, 0, 0, 0, wr);
            gr.addColorStop(0, css(mood.windowWash, mood.sun ? 0.44 : 0.25));
            gr.addColorStop(0.6, css(mood.windowWash, mood.sun ? 0.18 : 0.09));
            gr.addColorStop(1, css(mood.windowWash, 0));
            g.fillStyle = gr; g.fillRect(-wr, -wr, wr * 2, wr * 2);
            g.restore();
        }

        // Deep grounded contact shadows + directional cast shadows (cat shadow is drawn live so it moves/fades on peek!)
        g.save(); g.globalCompositeOperation = 'multiply';
        const shadow = (x, y, rx, ry, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, rx); gr.addColorStop(0, `rgba(18,12,24,${a})`); gr.addColorStop(0.65, `rgba(22,16,28,${a * 0.45})`); gr.addColorStop(1, 'rgba(22,16,28,0)'); g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.fillRect(x - rx, y - rx, rx * 2, rx * 2); g.restore(); };
        shadow(L.base.x, L.foot + L.R * 0.01, L.base.w * 0.58, L.R * 0.14, 0.85);
        shadow(L.base.x - side * L.R * 0.52, L.foot + L.R * 0.025, L.R * 1.38, L.R * 0.25, 0.65);
        if (o.candle) shadow(cand.x, cand.y + 2, cand.h * 0.42, cand.h * 0.1, 0.72);
        if (o.props && L.mug?.show) shadow(L.mug.x - side * L.R * 0.08, L.mug.y + 2, L.mug.h * 0.68, L.mug.h * 0.16, 0.76);
        g.restore();

        if (o.props) props(r);
        if (o.deskTree) deskTree(g, L, o, c, side);

        if (o.candle) pillarCandle(r);
        c.crisp = gg => { gg.save(); gg.scale(ps, ps); for (const f of crisp) f(gg); gg.restore(); };
        return c;
    }

    function black(L, ps) { const c = canvas(L.W * ps, L.H * ps), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); c.crisp = () => {}; return c; }

    function shelves(g, L, win, R, crisp) {
        const Rr = rng(911), sh = R * 0.62, inR = R * 0.04;
        const leather = [[120, 40, 36], [40, 70, 60], [150, 110, 60], [44, 50, 90], [110, 80, 60], [90, 30, 50], [60, 90, 110], [170, 140, 90], [70, 40, 30], [130, 120, 100], [30, 50, 40], [160, 70, 40]];
        const spans = [[0, win.x - R * 0.58 - 10], [win.x + win.w + R * 0.58 + 10, L.W]].filter(([a, b]) => b - a > R * 0.2);
        for (let y = L.top + R * 0.25; y + sh * 1.01 <= L.back; y += sh) {
            const floor = y + sh * 0.9;
            for (const [x0, x1] of spans) {
                const rg = g.createLinearGradient(0, y, 0, floor); rg.addColorStop(0, 'rgb(18,12,10)'); rg.addColorStop(1, 'rgb(46,32,24)');
                g.fillStyle = rg; g.fillRect(x0, y, x1 - x0, floor - y);
                let x = x0 + inR;
                while (x < x1 - inR - R * 0.05) {
                    const r = Rr();
                    if (r < 0.08) {
                        let yy = floor, wmax = R * (0.28 + Rr() * 0.12);
                        for (let k = 0, n = 2 + (Rr() * 3 | 0); k < n; k++) {
                            const bw = wmax * (1 - k * 0.1 - Rr() * 0.06), bh = R * (0.035 + Rr() * 0.03), col = leather[(Rr() * leather.length) | 0];
                            spine(g, x + (wmax - bw) * Rr(), yy - bh, bw, bh, col, true, Rr, crisp);
                            yy -= bh;
                        }
                        x += wmax + R * 0.02;
                    } else if (r < 0.15) {
                        const bh = sh * (0.6 + Rr() * 0.22), bw = R * (0.05 + Rr() * 0.05), a = 0.18 + Rr() * 0.22, col = leather[(Rr() * leather.length) | 0];
                        g.save(); g.translate(x + Math.sin(a) * bh, floor); g.rotate(-a); spine(g, -bw, -bh, bw, bh, col, false, Rr, crisp, { x: x + Math.sin(a) * bh, y: floor, a: -a }); g.restore();
                        x += Math.sin(a) * bh + bw * Math.cos(a) + R * 0.01;
                    } else {
                        const bw = R * (0.042 + Math.pow(Rr(), 1.5) * 0.08), bh = sh * (0.56 + Rr() * 0.32), col = leather[(Rr() * leather.length) | 0];
                        if (x + bw > x1 - inR) break;
                        spine(g, x, floor - bh, bw, bh, col, false, Rr, crisp);
                        x += bw + (Rr() < 0.85 ? 0.5 : R * 0.01);
                    }
                }
                const sg = g.createLinearGradient(0, y, 0, y + sh * 0.25); sg.addColorStop(0, 'rgba(0,0,0,0.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
                g.fillStyle = sg; g.fillRect(x0, y, x1 - x0, sh * 0.25);
                g.fillStyle = css([92, 62, 40]); g.fillRect(x0, floor, x1 - x0, sh * 0.035);
                g.fillStyle = css([66, 42, 26]); g.fillRect(x0, floor + sh * 0.035, x1 - x0, sh * 0.075);
                for (const ux of [x0, x1 - inR]) { g.fillStyle = css([70, 46, 30]); g.fillRect(ux, y, inR, floor - y + sh * 0.11); }
            }
        }
    }
    function spine(g, x, y, w, h, col, flat, Rr, crisp, at = null) {
        const gr = flat ? g.createLinearGradient(0, y, 0, y + h) : g.createLinearGradient(x, 0, x + w, 0);
        gr.addColorStop(0, css(shade(col, 0.55))); gr.addColorStop(0.35, css(lerp(col, [255, 240, 220], 0.12))); gr.addColorStop(0.7, css(col)); gr.addColorStop(1, css(shade(col, 0.5)));
        g.fillStyle = gr; g.fillRect(x, y, w, h);
        if (flat) { g.fillStyle = css([226, 218, 196]); g.fillRect(x + w * 0.02, y + h * 0.12, w * 0.03, h * 0.76); return; }
        const band = Rr() < 0.6, gold = Rr() < 0.8 ? [214, 176, 92] : [230, 226, 214], ticks = [];
        if (band) for (const v of [0.08, 0.12, 0.86, 0.9]) ticks.push(['band', v]);
        for (let k = 0, lines = 1 + (Rr() * 3 | 0); k < lines; k++) ticks.push(['title', 0.23 + k * 0.045, 0.3 + Rr() * 0.5]);
        crisp.push(gg => {
            gg.save(); if (at) { gg.translate(at.x, at.y); gg.rotate(at.a); }
            gg.fillStyle = css(gold, 0.72);
            for (const t of ticks) {
                if (t[0] === 'band') gg.fillRect(x + w * 0.06, y + h * t[1], w * 0.88, Math.max(0.6, h * 0.008));
                else gg.fillRect(x + w * (0.5 - t[2] / 2), y + h * t[1], w * t[2], Math.max(0.6, h * 0.012));
            }
            gg.restore();
        });
    }

    function deskTree(g, L, o, c, side) {
        const T = L.tree, h = T.h, x = T.x, y = T.y, ph = h * 0.16, th = h - ph, tw = th * 0.62, Rr = rng(41);
        g.save(); g.globalCompositeOperation = 'multiply'; const sg = g.createRadialGradient(x - side * tw * 0.15, y, 0, x - side * tw * 0.15, y, tw * 0.65); sg.addColorStop(0, 'rgba(20,14,26,0.75)'); sg.addColorStop(1, 'rgba(20,14,26,0)'); g.translate(0, y); g.scale(1, 0.25); g.fillStyle = sg; g.fillRect(x - tw, -tw, tw * 2, tw * 2); g.restore();
        g.fillStyle = css([150, 72, 48]); poly(g, [x - ph * 0.5, y - ph, x + ph * 0.5, y - ph, x + ph * 0.38, y, x - ph * 0.38, y]); g.fill();
        g.fillStyle = css([170, 86, 58]); g.fillRect(x - ph * 0.56, y - ph * 1.05, ph * 1.12, ph * 0.22);
        g.fillStyle = css([190, 30, 40]); g.fillRect(x - ph * 0.5, y - ph * 0.6, ph, ph * 0.12);
        light(g, x - ph * 0.6, y - ph * 1.1, x + ph * 0.6, y, side, { warm: 0.4, dark: 0.45 });
        const top = y - ph - th, tiers = 7;
        for (let k = 0; k < tiers; k++) {
            const u0 = k / tiers, yb = y - ph - th * 0.03 - u0 * th * 0.84, half = tw * 0.5 * (1 - u0 * 0.84), yt = yb - th * 0.24;
            g.fillStyle = css([16, 46, 32]);
            g.beginPath(); g.moveTo(x, yt);
            for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1; g.lineTo(x + t * half, yb + (i % 2 ? -th * 0.02 : th * 0.012) - Math.abs(t) * th * 0.01); }
            g.closePath(); g.fill();
            for (let i = 0; i < 70; i++) {
                const t = Rr() * 2 - 1, v = Rr(), bx = x + t * half * (1 - v * 0.75), by = yb - v * th * 0.2 - th * 0.01;
                const lk = 0.7 + 0.45 * Math.max(0, t * side) + (1 - v) * 0.25 + Rr() * 0.2;
                blob(g, bx, by, tw * 0.045, tw * 0.02, [22 * lk, 72 * lk, 46 * lk], 0.9, Math.PI / 2 + t * 0.9);
            }
            for (let i = 0; i < 6; i++) { const t = Rr() * 2 - 1; blob(g, x + t * half * 0.9, yb - th * 0.01, tw * 0.03, tw * 0.01, [236, 242, 250], 0.7); }
        }
        light(g, x - tw * 0.55, top - th * 0.05, x + tw * 0.55, y - ph, side, { warm: 0.3, dark: 0.45 });
        const bcol = [[200, 30, 40], [230, 190, 80], [60, 100, 190], [190, 190, 210], [150, 40, 120]];
        for (let i = 0; i < 16; i++) { const u = 0.08 + Rr() * 0.78, half = tw * 0.46 * (1 - u * 0.86), bx = x + (Rr() * 2 - 1) * half, by = y - ph - th * (0.06 + u * 0.86), r = tw * 0.032, col = bcol[i % 5]; blob(g, bx, by, r, r, col); blob(g, bx + side * r * 0.35, by - r * 0.35, r * 0.3, r * 0.3, lerp(col, [255, 255, 255], 0.6), 0.8); }
        const ty = top - th * 0.03, s = tw * 0.12;
        if (o.topper === 'star') { g.fillStyle = css([250, 214, 100]); g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * r, ty + Math.sin(a) * r); } g.closePath(); g.fill(); }
        else if (o.topper === 'bow') { g.fillStyle = css([200, 30, 40]); for (const e of [-1, 1]) { g.beginPath(); g.ellipse(x + e * s * 0.55, ty, s * 0.55, s * 0.32, e * 0.4, 0, TAU); g.fill(); } blob(g, x, ty, s * 0.2, s * 0.2, [160, 20, 30]); }
        else if (o.topper === 'cat') {
            g.fillStyle = css([240, 200, 90]); blob(g, x, ty, s * 0.7, s * 0.6, [240, 200, 90]);
            for (const e of [-1, 1]) { poly(g, [x + e * s * 0.62, ty - s * 0.1, x + e * s * 0.55, ty - s * 0.95, x + e * s * 0.1, ty - s * 0.5]); g.fill(); }
            g.fillStyle = css([150, 100, 30]); for (const e of [-1, 1]) blob(g, x + e * s * 0.25, ty - s * 0.05, s * 0.08, s * 0.12, [150, 100, 30]);
        }
        c.treeTop = o.topper && o.topper !== 'none' ? { x, y: ty, r: s * (o.topper === 'star' ? 3.4 : 2.2) } : null;
        c.treeBulbs = [];
        const n = Math.round(46 * (0.7 + 0.3 * (o.treeSize || 1)));
        for (let i = 0; i < n; i++) {
            const u = 0.04 + (i / n) * 0.84, a = u * TAU * 4.6, half = tw * 0.47 * (1 - u * 0.86);
            if (Math.cos(a) < -0.25) continue;
            c.treeBulbs.push({ x: x + Math.sin(a) * half, y: y - ph - th * (0.05 + u * 0.86) + Math.cos(a) * th * 0.02, u, front: Math.cos(a), i });
        }
    }

    // ---- Heirloom Base (with brass movement window & engraved scene nameplate) ----------------
    const BASES = {
        wood: { body: [94, 54, 32], dark: [48, 26, 16], ring: [218, 174, 82], plaque: [224, 184, 96] },
        brass: { body: [196, 150, 66], dark: [106, 70, 28], ring: [244, 210, 124], plaque: [242, 232, 210], feet: true },
        ceramic: { body: [170, 34, 40], dark: [92, 16, 22], ring: [230, 192, 98], plaque: [246, 240, 228], flakes: true },
        silver: { body: [176, 182, 196], dark: [92, 96, 114], ring: [230, 234, 244], plaque: [56, 76, 116], holly: true },
    };
    function base(L, ps, style, side, o = {}) {
        const S = BASES[style] || BASES.wood, R = L.R, bw = L.base.w, bh = L.base.h, cw = R * 1.24, pad = R * 0.1;
        const W = (bw + pad * 2) * ps, H = (bh + R * 0.3 + pad * 2) * ps, ox = L.base.x - bw / 2 - pad, oy = L.base.top - R * 0.15 - pad;
        const mk = () => { const c = canvas(W, H), g = c.getContext('2d'); g.scale(ps, ps); g.translate(-ox, -oy); return [c, g]; };
        const x = L.base.x, yt = L.base.top, yb = L.foot, rim = R * 0.1;
        const [bc, b] = mk();
        blob(b, x, yt, cw / 2, rim, S.dark);
        blob(b, x, yt - rim * 0.15, cw / 2 * 0.96, rim * 0.8, shade(S.ring, 0.65));
        const [fc, g] = mk();
        g.fillStyle = css(S.body);
        g.beginPath(); g.moveTo(x - cw / 2, yt);
        g.bezierCurveTo(x - cw / 2, yt + bh * 0.35, x - bw / 2 * 0.86, yt + bh * 0.45, x - bw / 2, yb - bh * 0.12);
        g.lineTo(x - bw / 2, yb - bh * 0.02); g.ellipse(x, yb - bh * 0.02, bw / 2, rim * 1.2, 0, Math.PI, 0, true);
        g.lineTo(x + bw / 2, yb - bh * 0.12); g.bezierCurveTo(x + bw / 2 * 0.86, yt + bh * 0.45, x + cw / 2, yt + bh * 0.35, x + cw / 2, yt);
        g.ellipse(x, yt, cw / 2, rim, 0, 0, Math.PI, false); g.closePath(); g.fill();
        g.save(); g.globalCompositeOperation = 'source-atop';
        const gr = g.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0), k = side > 0 ? 1 : 0;
        gr.addColorStop(0, `rgba(10,6,10,${0.62 - 0.35 * k})`); gr.addColorStop(0.25, 'rgba(10,6,10,0.12)'); gr.addColorStop(0.42, 'rgba(255,240,220,0.2)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)');
        gr.addColorStop(0.78, css(WARM, 0.14 + 0.3 * k)); gr.addColorStop(0.9, css(WARM, 0.38 * k)); gr.addColorStop(1, `rgba(10,6,10,${0.25 + 0.3 * (1 - k)})`);
        g.fillStyle = gr; g.fillRect(x - bw, yt - R, bw * 2, bh + R * 2);
        const gv = g.createLinearGradient(0, yt, 0, yb); gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(0.5, 'rgba(255,255,255,0.08)'); gv.addColorStop(1, 'rgba(0,0,0,0.38)');
        g.fillStyle = gv; g.fillRect(x - bw, yt - R, bw * 2, bh + R * 2);
        if (style === 'wood') { const Rr = rng(4); g.globalAlpha = 0.24; for (let i = 0; i < 28; i++) { const y = yt + Rr() * bh; g.strokeStyle = css(S.dark); g.lineWidth = 0.6 + Rr() * 1.2; g.beginPath(); g.moveTo(x - bw / 2, y); g.quadraticCurveTo(x, y + (Rr() - 0.5) * bh * 0.3, x + bw / 2, y + (Rr() - 0.5) * 4); g.stroke(); } g.globalAlpha = 1; }
        if (S.flakes) { const Rr = rng(9); for (let i = 0; i < 12; i++) { const fx = x - bw * 0.42 + Rr() * bw * 0.84, fy = yt + bh * (0.25 + Rr() * 0.55), s = R * 0.035; g.strokeStyle = 'rgba(250,246,240,0.85)'; g.lineWidth = Math.max(0.6, s * 0.25); for (let a = 0; a < 3; a++) { const an = a * Math.PI / 3; g.beginPath(); g.moveTo(fx - Math.cos(an) * s, fy - Math.sin(an) * s); g.lineTo(fx + Math.cos(an) * s, fy + Math.sin(an) * s); g.stroke(); } } }
        g.restore();

        // Gold/silver collar & foot molding rings
        const band = (y, rx, ry, w) => {
            g.strokeStyle = css(shade(S.ring, 0.55)); g.lineWidth = w * 1.4; g.beginPath(); g.ellipse(x, y + w * 0.3, rx, ry, 0, 0.05, Math.PI - 0.05); g.stroke();
            g.strokeStyle = css(S.ring); g.lineWidth = w; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0.05, Math.PI - 0.05); g.stroke();
            g.strokeStyle = 'rgba(255,250,234,0.65)'; g.lineWidth = w * 0.32; g.beginPath(); g.ellipse(x, y - w * 0.2, rx * 0.98, ry * 0.95, 0, side > 0 ? 0.3 : 1.7, side > 0 ? 1.4 : 2.8); g.stroke();
        };
        band(yt + bh * 0.04, cw / 2 * 1.01, rim * 1.05, R * 0.042);
        band(yb - bh * 0.04, bw / 2 * 1.01, rim * 1.22, R * 0.036);
        if (S.feet) for (const ex of [-0.42, -0.15, 0.15, 0.42]) blob(g, x + ex * bw, yb + rim * 0.55, R * 0.065, R * 0.05, S.ring);

        // Engraved brass nameplate + optional music-box movement window coordinates!
        const plaqueText = o.plaque || '';
        const winRect = o.musicWindow ? { x: x - bw * 0.21, y: yt + bh * 0.28, w: bw * 0.42, h: bh * 0.4 } : null;
        const after = gg => {
            gg.save(); gg.scale(ps, ps); gg.translate(-ox, -oy);
            if (!o.musicWindow) {
                const pw = bw * 0.38, ph = bh * 0.34, py = yt + bh * 0.54;
                blob(gg, x, py + 1, pw / 2 + 2, ph / 2 + 2, S.dark, 0.8);
                blob(gg, x, py, pw / 2, ph / 2, S.plaque);
                gg.strokeStyle = css(shade(S.plaque, 0.5)); gg.lineWidth = Math.max(0.8, R * 0.008);
                gg.beginPath(); gg.ellipse(x, py, pw * 0.44, ph * 0.42, 0, 0, TAU); gg.stroke();
                if (plaqueText) {
                    gg.fillStyle = style === 'silver' ? 'rgba(240,244,252,0.88)' : 'rgba(54,34,14,0.86)';
                    gg.font = `600 ${Math.max(6, Math.round(R * 0.042))}px Georgia, serif`;
                    gg.textAlign = 'center'; gg.textBaseline = 'middle';
                    gg.fillText(plaqueText, x, py + 0.5, pw * 0.78);
                }
            } else {
                // Engraved slim brass ribbon banner directly below the movement window!
                const py = yt + bh * 0.82, pw = bw * 0.48, ph = bh * 0.19;
                gg.fillStyle = css(S.plaque, 0.95);
                gg.fillRect(x - pw / 2, py - ph / 2, pw, ph);
                gg.strokeStyle = css(shade(S.plaque, 0.55)); gg.lineWidth = Math.max(0.8, R * 0.006);
                gg.strokeRect(x - pw / 2, py - ph / 2, pw, ph);
                if (plaqueText) {
                    gg.fillStyle = style === 'silver' ? 'rgba(240,244,252,0.92)' : 'rgba(50,30,12,0.9)';
                    gg.font = `700 ${Math.max(5.5, Math.round(R * 0.036))}px Georgia, serif`;
                    gg.textAlign = 'center'; gg.textBaseline = 'middle';
                    gg.fillText(plaqueText, x, py + 0.5, pw * 0.88);
                }
            }
            gg.restore();
        };
        const keySide = -side;
        return {
            back: bc, front: fc, x: ox, y: oy,
            key: { x: x + keySide * (bw * 0.44), y: yt + bh * 0.55 },
            winRect,
            frontOpts: { widths: [R * 0.05 * ps, R * 0.025 * ps, R * 0.013 * ps], seed: 19 + style.length, len: 2.8, tol: 44, jit: 0.05, dir: () => 0.03, after },
        };
    }

    function key(g, x, y, s, a, side) {
        const dir = -side, stem = s * 0.75, x1 = x + dir * stem, c = Math.cos(a), sn = Math.sin(a), gl = Math.pow(Math.abs(c), 4);
        g.save();
        g.strokeStyle = 'rgba(40,24,10,0.55)'; g.lineWidth = Math.max(2, s * 0.22); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x - dir * s * 0.08, y + s * 0.04); g.lineTo(x1, y + s * 0.04); g.stroke();
        g.strokeStyle = '#d4a64a'; g.lineWidth = Math.max(1.5, s * 0.16);
        g.beginPath(); g.moveTo(x - dir * s * 0.08, y); g.lineTo(x1, y); g.stroke();
        g.strokeStyle = 'rgba(255,244,200,0.65)'; g.lineWidth = Math.max(0.8, s * 0.05);
        g.beginPath(); g.moveTo(x, y - s * 0.04); g.lineTo(x1, y - s * 0.04); g.stroke();
        const wing = e => {
            const wy = y + e * s * 0.26 * c, ry = Math.max(s * 0.035, Math.abs(c) * s * 0.22), rx = s * 0.22;
            g.strokeStyle = `rgb(${210 + 40 * gl | 0},${166 + 44 * gl | 0},${76 + 50 * gl | 0})`;
            g.lineWidth = Math.max(1.3, s * 0.11);
            g.beginPath(); g.ellipse(x1 + dir * rx * 0.65, wy, rx, ry, 0, 0, TAU); g.stroke();
        };
        if (sn >= 0) { wing(-1); wing(1); } else { wing(1); wing(-1); }
        g.fillStyle = '#e6be6a'; g.beginPath(); g.arc(x1, y, s * 0.11, 0, TAU); g.fill();
        g.restore();
    }

    // ---- Crystal-clear glass + parallax reflection + optical caustic sprite -------------------
    function glass(L, ps, side, o = {}) {
        const R = L.R, D = R * 2, c = canvas(D * ps, D * ps), g = c.getContext('2d');
        g.scale(ps, ps); g.translate(R, R);
        g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
        // Crystal Fresnel rim: ultra-clear center so diorama pops like a jewel, deeper glass thickness at edge
        let gr = g.createRadialGradient(-R * 0.08, -R * 0.12, R * 0.66, 0, 0, R);
        gr.addColorStop(0, 'rgba(180,210,255,0)');
        gr.addColorStop(0.76, 'rgba(160,198,244,0.06)');
        gr.addColorStop(0.92, 'rgba(195,222,255,0.22)');
        gr.addColorStop(0.975, 'rgba(232,244,255,0.48)');
        gr.addColorStop(1, 'rgba(18,24,42,0.55)');
        g.fillStyle = gr; g.fillRect(-R, -R, D, D);
        // Subtle chromatic dispersion arc on the bright rim edge!
        g.lineWidth = Math.max(1.2, R * 0.016);
        g.strokeStyle = 'rgba(120,210,255,0.22)'; g.beginPath(); g.arc(0, 0, R * 0.968, -2.5, -1.2); g.stroke();
        g.strokeStyle = 'rgba(255,190,130,0.22)'; g.beginPath(); g.arc(0, 0, R * 0.982, -2.4, -1.3); g.stroke();
        if (o.black) {
            gr = g.createLinearGradient(0, R * 0.55, 0, R); gr.addColorStop(0, 'rgba(255,220,170,0)'); gr.addColorStop(1, 'rgba(255,220,170,0.14)');
            g.fillStyle = gr; g.fillRect(-R, R * 0.55, D, R * 0.45);
        } else if (o.candle) {
            gr = g.createRadialGradient(side * R * 0.65, -R * 0.08, 0, side * R * 0.65, -R * 0.08, R * 0.46);
            gr.addColorStop(0, 'rgba(255,204,132,0.32)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
            g.fillStyle = gr; g.fillRect(-R, -R, D, D);
            g.lineWidth = R * 0.036; g.strokeStyle = 'rgba(255,206,144,0.38)'; g.beginPath(); g.arc(0, 0, R * 0.955, side > 0 ? -0.85 : Math.PI - 0.5, side > 0 ? 0.5 : Math.PI + 0.85); g.stroke();
            gr = g.createRadialGradient(-side * R * 0.48, R * 0.54, 0, -side * R * 0.48, R * 0.54, R * 0.45);
            gr.addColorStop(0, 'rgba(255,214,154,0.2)'); gr.addColorStop(1, 'rgba(255,214,154,0)');
            g.fillStyle = gr; g.fillRect(-R, -R, D, D);
        }
        g.restore();
        g.lineWidth = Math.max(1.2, R * 0.013); g.strokeStyle = o.black ? 'rgba(200,214,236,0.36)' : 'rgba(18,22,38,0.58)'; g.beginPath(); g.arc(0, 0, R * 0.995, 0, TAU); g.stroke();
        g.lineWidth = Math.max(1, R * 0.008); g.strokeStyle = 'rgba(236,246,255,0.45)'; g.beginPath(); g.arc(0, 0, R * 0.975, -side > 0 ? -2.6 : -1.1, -side > 0 ? -1.4 : 0.1); g.stroke();
        return c;
    }

    // Separate curved window / studio highlight sprite so mouse/tilt parallax slides it across the dome!
    function glassRefl(L, ps, side, o = {}) {
        const R = L.R, D = R * 2, c = canvas(D * ps, D * ps), g = c.getContext('2d');
        g.scale(ps, ps); g.translate(R, R);
        if (o.black) {
            g.save(); g.rotate(-0.35);
            for (const [x, y, w, h, a] of [[-R * 0.42, -R * 0.5, R * 0.34, R * 0.19, 0.24], [R * 0.5, -R * 0.2, R * 0.11, R * 0.28, 0.13]]) {
                const sg = g.createLinearGradient(x - w, 0, x + w, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, `rgba(244,250,255,${a})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
                g.fillStyle = sg; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill();
            }
            g.restore();
            g.drawImage(glow(R * 0.11, [255, 255, 255], 0.2), -R * 0.5 - R * 0.11, -R * 0.6 - R * 0.11);
            return c;
        }
        // Curved window reflection on the upper far quadrant
        const wx = -side * R * 0.44, wy = -R * 0.46;
        g.save(); g.translate(wx, wy); g.rotate(side * 0.36);
        for (const [k, a] of [[1.25, 0.05], [1, 0.11], [0.78, 0.16]]) {
            g.fillStyle = o.mood === 'sunset' ? `rgba(255,216,176,${a})` : `rgba(210,228,255,${a})`;
            for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.ellipse(px * R * 0.1, py * R * 0.088, R * 0.082 * k, R * 0.07 * k, 0, 0, TAU); g.fill(); }
        }
        g.restore();
        // Long glossy crescent sheen along the upper glass curve
        g.save(); g.rotate(-side * 0.48);
        const gr = g.createLinearGradient(0, -R, 0, -R * 0.62);
        gr.addColorStop(0, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, -R * 0.79, R * 0.56, R * 0.17, 0, 0, TAU); g.fill();
        g.restore();
        g.drawImage(glow(R * 0.12, [255, 255, 255], 0.2), -side * R * 0.48 - R * 0.12, -R * 0.6 - R * 0.12);
        return c;
    }

    // Soft, feathered luminous optical caustic projected onto the wooden sill opposite the candle/sun!
    function caustic(R, ps, col = [255, 206, 132]) {
        const w = R * 1.35, h = R * 0.46, c = canvas(w * ps, h * ps), g = c.getContext('2d');
        g.scale(ps, ps); g.translate(w / 2, h / 2);
        // Wide warm refracted glow pool
        let gr = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.46);
        gr.addColorStop(0, css(col, 0.52)); gr.addColorStop(0.45, css(col, 0.2)); gr.addColorStop(1, css(col, 0));
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, w * 0.46, h * 0.44, 0, 0, TAU); g.fill();
        // Focused bright lens-spot heart + subtle feathered prismatic ribbon
        gr = g.createRadialGradient(-w * 0.08, -h * 0.02, 0, -w * 0.08, -h * 0.02, w * 0.22);
        gr.addColorStop(0, 'rgba(255,248,224,0.72)'); gr.addColorStop(0.5, css(col, 0.28)); gr.addColorStop(1, css(col, 0));
        g.fillStyle = gr; g.beginPath(); g.ellipse(-w * 0.08, -h * 0.02, w * 0.24, h * 0.24, -0.1, 0, TAU); g.fill();
        gr = g.createRadialGradient(w * 0.12, h * 0.03, 0, w * 0.12, h * 0.03, w * 0.18);
        gr.addColorStop(0, 'rgba(170,224,255,0.24)'); gr.addColorStop(1, 'rgba(170,224,255,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(w * 0.12, h * 0.03, w * 0.2, h * 0.18, 0.08, 0, TAU); g.fill();
        return soften(c, 2.5);
    }

    // What is seen through the water behind the scene: refracted room blended seamlessly
    // with the diorama's own interior dome atmosphere (starry sky / aurora / twilight depth).
    function behind(L, ps, layers, o = {}) {
        const R = L.R, D = R * 2, c = canvas(D * ps, D * ps), g = c.getContext('2d');
        const sky = o.sky || { top: [14, 22, 48], bot: [38, 50, 84], stars: true };
        if (o.black) {
            const gr = g.createRadialGradient(R * ps, R * 1.28 * ps, 0, R * ps, R * ps, R * ps);
            gr.addColorStop(0, css(sky.bot, 0.95)); gr.addColorStop(0.55, css(sky.top, 0.96)); gr.addColorStop(1, '#04050c');
            g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
        } else {
            g.fillStyle = css(sky.top); g.fillRect(0, 0, c.width, c.height);
            g.save(); g.translate(R * ps, R * ps); g.scale(-1.25, -1.25); g.translate(-L.cx * ps, -(L.cy - R * 0.25) * ps);
            for (const l of layers) if (l) g.drawImage(l, 0, 0);
            g.restore();
            const soft = soften(c, 6);
            g.clearRect(0, 0, c.width, c.height);
            g.drawImage(soft, 0, 0);
            // Rich scene-matched dome atmosphere gradient so miniatures pop dramatically!
            const gr = g.createLinearGradient(0, 0, 0, c.height);
            gr.addColorStop(0, css(sky.top, 0.84));
            gr.addColorStop(0.55, css(sky.bot, 0.68));
            gr.addColorStop(1, css(shade(sky.top, 0.7), 0.78));
            g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
        }
        // Subtle twinkling interior dome stars & aurora ribbon!
        const Rr = rng((o.scene || 'x').length * 97 + 13);
        if (sky.aurora) {
            g.save(); g.scale(ps, ps);
            const ag = g.createLinearGradient(R * 0.2, R * 0.2, R * 1.8, R * 0.7);
            ag.addColorStop(0, 'rgba(60,210,180,0)'); ag.addColorStop(0.35, 'rgba(90,235,190,0.22)'); ag.addColorStop(0.65, 'rgba(140,150,255,0.2)'); ag.addColorStop(1, 'rgba(140,150,255,0)');
            g.fillStyle = ag;
            g.beginPath(); g.moveTo(R * 0.15, R * 0.52); g.bezierCurveTo(R * 0.65, R * 0.18, R * 1.3, R * 0.62, R * 1.85, R * 0.28);
            g.lineTo(R * 1.85, R * 0.62); g.bezierCurveTo(R * 1.3, R * 0.88, R * 0.65, R * 0.48, R * 0.15, R * 0.76); g.closePath(); g.fill();
            g.restore();
        }
        if (sky.stars) {
            g.save(); g.scale(ps, ps);
            for (let i = 0; i < 42; i++) {
                const a = Rr() * TAU, rr = Math.sqrt(Rr()) * R * 0.88;
                const sx = R + Math.cos(a) * rr, sy = R + Math.sin(a) * rr;
                if (sy > R * 1.25) continue;
                blob(g, sx, sy, 0.6 + Rr() * 1.1, 0.6 + Rr() * 1.1, [238, 244, 255], 0.28 + Rr() * 0.55);
            }
            g.restore();
        }
        g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(R * ps, R * ps, R * ps, 0, TAU); g.fill();
        g.globalCompositeOperation = 'source-over';
        return c;
    }

    // ---- Inside: twelve scene-matched grounds -------------------------------------------------
    function ground(L, ps, side, style, o = {}) {
        const R = L.R, D = R * 2, Rr = rng(77 + style.length * 13);
        const fy = project(0, FLOOR, 0).sy * R, fr = FLOOR_R * R, fry = fr * TILT * 0.98;
        const sea = style === 'sea', darkFloor = sea || style === 'lunar' || style === 'crag';
        const c = canvas(D * ps, D * ps), g = c.getContext('2d');
        g.scale(ps, ps); g.translate(R, R);
        g.save(); g.beginPath(); g.arc(0, 0, R * 0.985, 0, TAU); g.clip();
        const gr = g.createLinearGradient(0, fy - fry, 0, R);
        if (sea) { gr.addColorStop(0, '#1e425e'); gr.addColorStop(0.38, '#285672'); gr.addColorStop(1, '#0e1d30'); }
        else if (style === 'lunar') { gr.addColorStop(0, '#8890a4'); gr.addColorStop(0.4, '#6c748a'); gr.addColorStop(1, '#343a4e'); }
        else if (style === 'crag') { gr.addColorStop(0, '#6a6676'); gr.addColorStop(0.4, '#888496'); gr.addColorStop(1, '#363242'); }
        else { gr.addColorStop(0, '#c8d6ee'); gr.addColorStop(0.3, '#eaf0fa'); gr.addColorStop(0.58, '#b6c4e0'); gr.addColorStop(1, '#68789c'); }
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, fy, fr, fry, 0, Math.PI, 0); g.lineTo(R, R); g.lineTo(-R, R); g.closePath(); g.fill();
        light(g, -R, fy - fry, R, R, side, { warm: 0.34, dark: 0.32, foot: 0.42 });
        g.restore();

        const T = canvas(fr * 2 * ps, fr * 2 * ps), t = T.getContext('2d');
        t.scale(ps, ps); t.translate(fr, fr);
        t.save(); t.beginPath(); t.arc(0, 0, fr, 0, TAU); t.clip();
        t.fillStyle = sea ? '#1d4460' : style === 'lunar' ? '#8c94aa' : style === 'crag' ? '#706e7e' : '#e4ecf8';
        t.fillRect(-fr, -fr, fr * 2, fr * 2);
        const pt = (a, r) => [Math.sin(a) * r * fr, Math.cos(a) * r * fr];
        const drifts = (n, cols, a = 0.35) => { for (let i = 0; i < n; i++) { const [x, y] = pt(Rr() * TAU, Math.sqrt(Rr()) * 0.98); blob(t, x, y, fr * (0.06 + Rr() * 0.1), fr * (0.03 + Rr() * 0.05), cols[i % cols.length], a, Rr() * TAU); } };

        if (sea) {
            for (let i = 0; i < 55; i++) {
                const [x, y] = pt(Rr() * TAU, Math.sqrt(Rr()) * 0.96);
                t.strokeStyle = i % 3 ? 'rgba(140,210,230,0.34)' : 'rgba(230,248,255,0.42)';
                t.lineWidth = fr * 0.01; t.beginPath(); t.ellipse(x, y, fr * 0.08, fr * 0.025, Rr() * 3, 0, Math.PI); t.stroke();
            }
            const [lx, ly] = pt(-2.05, 0.46);
            blob(t, lx, ly, fr * 0.24, fr * 0.2, [92, 96, 108]);
            blob(t, lx, ly, fr * 0.16, fr * 0.13, [232, 240, 250], 0.85);
        } else if (style === 'gorge') {
            drifts(55, [[250, 252, 255], [194, 210, 236]]);
            // Winding frozen icy-turquoise alpine stream cutting right under the viaduct!
            t.strokeStyle = '#6da0c8'; t.lineWidth = fr * 0.22; t.lineCap = 'round';
            t.beginPath(); t.moveTo(-fr * 0.95, -fr * 0.25); t.bezierCurveTo(-fr * 0.3, fr * 0.1, fr * 0.3, -fr * 0.18, fr * 0.95, fr * 0.32); t.stroke();
            t.strokeStyle = '#a6d2ee'; t.lineWidth = fr * 0.11; t.stroke();
            t.strokeStyle = 'rgba(244,250,255,0.6)'; t.lineWidth = fr * 0.025; t.stroke();
        } else if (style === 'crag') {
            drifts(40, [[110, 106, 120], [220, 228, 242]], 0.55);
            const eg = t.createRadialGradient(-fr * 0.15, fr * 0.35, 0, -fr * 0.15, fr * 0.35, fr * 0.45);
            eg.addColorStop(0, 'rgba(255,172,72,0.52)'); eg.addColorStop(1, 'rgba(255,140,60,0)');
            t.fillStyle = eg; t.fillRect(-fr, -fr, fr * 2, fr * 2);
        } else if (style === 'astral') {
            t.fillStyle = '#484a66'; t.fillRect(-fr, -fr, fr * 2, fr * 2);
            drifts(35, [[232, 238, 250], [186, 198, 226]], 0.65);
            // Inlaid golden astrolabe ring & compass rose on the observatory courtyard!
            t.strokeStyle = 'rgba(232,196,102,0.72)'; t.lineWidth = fr * 0.016;
            t.beginPath(); t.arc(0, 0, fr * 0.62, 0, TAU); t.stroke();
            t.beginPath(); t.arc(0, 0, fr * 0.48, 0, TAU); t.stroke();
            for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; t.beginPath(); t.moveTo(Math.cos(a) * fr * 0.48, Math.sin(a) * fr * 0.48); t.lineTo(Math.cos(a) * fr * 0.64, Math.sin(a) * fr * 0.64); t.stroke(); }
        } else if (style === 'onsen') {
            drifts(50, [[246, 250, 255], [202, 214, 234]]);
            // Luminous steaming turquoise hot-spring pool at a = 0.35, r = 0.22!
            const [ox, oy] = pt(0.35, 0.22);
            const og = t.createRadialGradient(ox, oy, 0, ox, oy, fr * 0.36);
            og.addColorStop(0, '#9cf0ea'); og.addColorStop(0.55, '#4ec2c6'); og.addColorStop(1, '#266c7c');
            t.fillStyle = og; t.beginPath(); t.arc(ox, oy, fr * 0.34, 0, TAU); t.fill();
            t.strokeStyle = 'rgba(230,255,252,0.55)'; t.lineWidth = fr * 0.012; t.beginPath(); t.arc(ox, oy, fr * 0.2, 0, TAU); t.stroke();
        } else if (style === 'moss') {
            drifts(55, [[238, 246, 252], [110, 148, 114], [190, 212, 226]], 0.5);
            // Winding glowing mossy cobble path from the fairy oak doorway
            for (let i = 0; i < 10; i++) { const [x, y] = pt(0.05 + i * 0.06, 0.2 + i * 0.075); blob(t, x, y, fr * 0.055, fr * 0.04, [138, 148, 134], 0.85, i); }
        } else if (style === 'lunar') {
            drifts(50, [[110, 118, 138], [166, 174, 194]], 0.5);
            for (let i = 0; i < 9; i++) { const [x, y] = pt(Rr() * TAU, 0.25 + Rr() * 0.65); const rr = fr * (0.05 + Rr() * 0.09); blob(t, x, y, rr, rr * 0.88, [96, 102, 120], 0.7); t.strokeStyle = 'rgba(216,224,242,0.55)'; t.lineWidth = fr * 0.01; t.beginPath(); t.arc(x, y, rr, 0, TAU); t.stroke(); }
        } else {
            drifts(60, [[250, 252, 255], [196, 210, 236]]);
            if (style === 'pond') {
                const [px, py] = pt(0.1, 0.28), pr = 0.36;
                const pg = t.createRadialGradient(px - fr * 0.06, py - fr * 0.06, 0, px, py, fr * pr);
                pg.addColorStop(0, '#c0d6f2'); pg.addColorStop(0.7, '#8eaad6'); pg.addColorStop(1, '#6886b8');
                t.fillStyle = pg; t.beginPath(); t.arc(px, py, fr * pr, 0, TAU); t.fill();
                t.strokeStyle = 'rgba(244,250,255,0.75)'; t.lineWidth = fr * 0.01; t.stroke();
            }
            if (style === 'candy') {
                const cols = [[230, 50, 60], [60, 170, 90], [250, 200, 60], [90, 120, 230]];
                for (let i = 1; i < 11; i++) { const [x, y] = pt(0.1 * Math.sin(i), 0.18 + i * 0.072); blob(t, x, y, fr * 0.032, fr * 0.032, cols[i % 4]); }
            }
            if (style === 'paws') for (let i = 0; i < 16; i++) { const u = i / 16, [x, y] = pt(u * 4 - 1.4, 0.35 + u * 0.42); blob(t, x, y, fr * 0.014, fr * 0.014, [150, 166, 200], 0.7); }
            if (style === 'track') {
                const r = 0.64;
                t.strokeStyle = '#6a4a34'; t.lineWidth = fr * 0.012;
                for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, [xa, ya] = pt(a, r - 0.05), [xb, yb] = pt(a, r + 0.05); t.beginPath(); t.moveTo(xa, ya); t.lineTo(xb, yb); t.stroke(); }
                t.strokeStyle = '#9aa0ae'; t.lineWidth = fr * 0.008; for (const rr of [r - 0.032, r + 0.032]) { t.beginPath(); t.arc(0, 0, rr * fr, 0, TAU); t.stroke(); }
            }
            if (style === 'ring') {
                t.fillStyle = '#9a94a0'; t.beginPath(); t.arc(0, 0, fr * 0.56, 0, TAU); t.fill();
                for (let r = 0.1; r < 0.55; r += 0.055) for (let k = 0; k < Math.round(r * 86); k++) { const [x, y] = pt((k + r * 7) / Math.round(r * 86) * TAU, r); blob(t, x, y, fr * 0.02, fr * 0.016, Rr() < 0.5 ? [126, 120, 130] : [160, 156, 166], 0.9, Rr() * 3); }
            }
        }
        t.restore();

        const F = canvas(fr * 2 * ps, fr * 2 * ps), f = F.getContext('2d');
        f.scale(ps, ps); f.translate(fr, fr);
        const fg = f.createRadialGradient(0, 0, fr * 0.2, 0, 0, fr);
        fg.addColorStop(0, 'rgba(252,253,255,0.85)'); fg.addColorStop(0.8, 'rgba(244,248,255,0.85)'); fg.addColorStop(1, 'rgba(240,246,255,0.95)');
        f.fillStyle = fg; f.beginPath(); f.arc(0, 0, fr, 0, TAU); f.fill();
        for (let i = 0; i < 36; i++) { const a = Rr() * TAU, r = (0.7 + Rr() * 0.3) * fr; blob(f, Math.sin(a) * r, Math.cos(a) * r, R * (0.05 + Rr() * 0.07), R * (0.04 + Rr() * 0.04), [255, 255, 255], 0.5); }

        const S2 = canvas(D * ps, D * ps), sh = S2.getContext('2d');
        sh.scale(ps, ps); sh.translate(R, R);
        sh.save(); sh.beginPath(); sh.ellipse(0, fy, fr, fry, 0, 0, TAU); sh.clip();
        light(sh, -fr, fy - fry, fr, fy + fry, side, { warm: 0.32, dark: 0.34, top: 0.0, foot: 0.14 });
        const bg = sh.createLinearGradient(0, fy - fry, 0, fy + fry); bg.addColorStop(0, 'rgba(14,18,40,0.32)'); bg.addColorStop(0.5, 'rgba(14,18,40,0)');
        sh.fillStyle = bg; sh.fillRect(-fr, fy - fry, fr * 2, fry * 2);
        sh.restore();
        return { canvas: c, top: T, fresh: F, shade: S2, fy, fr, fry, darkFloor, opts: { widths: [R * 0.06 * ps, R * 0.03 * ps, R * 0.016 * ps], seed: 31, len: 3.5, tol: 40, jit: 0.04, dir: () => 0.04 }, topOpts: { widths: [R * 0.05 * ps, R * 0.025 * ps, R * 0.013 * ps], seed: 33, len: 3, tol: 36, jit: 0.04 } };
    }

    function thing(kind, L, ps, side, face = 'front') {
        const R = L.R, K = KINDS[kind], u = R, pad = R * 0.04;
        const w = K.w * u * 1.25 + pad * 2, h = K.h * u * 1.12 + pad * 2;
        const c = canvas(w * ps, h * ps), g = c.getContext('2d'), ax = w / 2, ay = h - pad, Rr = rng(kind.length * 131 + (face === 'side' ? 7 : 0));
        g.scale(ps, ps); g.translate(ax, ay);
        const out = { canvas: c, ax, ay, w, h };
        if (kind === 'fir' || kind === 'bigtree') {
            const th = K.h * u, tw = K.w * u, tiers = kind === 'bigtree' ? 6 : 4;
            g.fillStyle = css([70, 46, 34]); g.fillRect(-tw * 0.06, -th * 0.12, tw * 0.12, th * 0.12);
            for (let k = 0; k < tiers; k++) {
                const t0 = k / tiers, y0 = -th * (0.08 + t0 * 0.85), y1 = -th * (0.08 + (k + 1.35) / tiers * 0.85), half = tw * 0.5 * (1 - t0 * 0.78);
                g.fillStyle = css([24 + k * 3, 68 + k * 5, 50]);
                g.beginPath(); g.moveTo(-half, y0); for (let s = 0; s <= 6; s++) g.lineTo(-half + s * half / 3, y0 + (s % 2 ? -th * 0.025 : th * 0.02)); g.lineTo(0, Math.min(y1, -th * 0.98)); g.closePath(); g.fill();
                g.fillStyle = css(SNOW, 0.95); g.beginPath(); g.moveTo(-half * 0.92, y0 - th * 0.02); g.quadraticCurveTo(-half * 0.4, y0 - th * 0.07, 0, y1 * 0.6 + y0 * 0.4); g.quadraticCurveTo(half * 0.4, y0 - th * 0.07, half * 0.92, y0 - th * 0.02); g.quadraticCurveTo(half * 0.4, y0 - th * 0.045, 0, y0 - th * 0.06); g.quadraticCurveTo(-half * 0.4, y0 - th * 0.045, -half * 0.92, y0 - th * 0.02); g.fill();
            }
            mottle(g, -tw / 2, -th, tw, th, [[20, 56, 40], [44, 96, 66], [16, 40, 32]], 70, tw * 0.05, Rr, 0.5);
            light(g, -tw / 2, -th, tw / 2, 0, side, { warm: 0.25, dark: 0.45 });
            if (kind === 'bigtree') { g.fillStyle = css([250, 220, 110]); const sy = -th * 1.02, sr = tw * 0.07; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? sr * 0.45 : sr; g.lineTo(Math.cos(a) * r, sy + Math.sin(a) * r); } g.closePath(); g.fill(); }
        } else if (kind === 'lamp') {
            const lh = K.h * u, lw = lh * 0.12;
            g.fillStyle = css([30, 32, 40]); g.fillRect(-lw * 0.12, -lh * 0.85, lw * 0.24, lh * 0.85); g.fillRect(-lw * 0.5, -lh * 0.06, lw, lh * 0.06);
            g.fillStyle = css([255, 214, 140]); g.fillRect(-lw * 0.45, -lh, lw * 0.9, lh * 0.15);
            g.fillStyle = css([30, 32, 40]); poly(g, [-lw * 0.65, -lh, 0, -lh * 1.1, lw * 0.65, -lh]); g.fill();
            g.fillStyle = css(SNOW); poly(g, [-lw * 0.55, -lh * 1.01, 0, -lh * 1.1, lw * 0.55, -lh * 1.01]); g.fill();
        }
        out.opts = { widths: [R * 0.035 * ps, R * 0.018 * ps, R * 0.009 * ps], seed: kind.length * 13 + (face === 'side' ? 3 : 0), len: 2.4, tol: 46, jit: 0.06, fine: 0.55 };
        return out;
    }

    // ---- REDESIGNED CAT: anatomical silhouettes, 3 cozy poses, articulated paw, peek face ----
    const COATS = {
        'black-fluffy': { base: [34, 30, 38], light: [72, 64, 76], nose: [68, 52, 58], ear: [130, 92, 98] },
        'buff-tabby': { base: [218, 172, 118], light: [246, 214, 168], stripe: [176, 124, 76], chest: [246, 228, 196], nose: [204, 126, 122], ear: [222, 162, 152] },
        holstein: { base: [242, 238, 230], light: [255, 252, 246], patches: [32, 30, 36], nose: [216, 138, 144], ear: [226, 164, 166] },
        tuxedo: { base: [30, 28, 34], light: [66, 62, 72], white: [244, 242, 236], bib: true, nose: [84, 62, 68], ear: [164, 118, 124] },
        'grey-tabby': { base: [138, 140, 148], light: [188, 190, 198], stripe: [82, 84, 94], chest: [206, 208, 214], nose: [184, 120, 122], ear: [198, 148, 150] },
        tortie: { base: [42, 32, 30], light: [84, 64, 52], mottle: [[154, 88, 42], [122, 64, 32], [186, 114, 62]], nose: [110, 74, 64], ear: [158, 110, 102] },
        'grey-mottled': { base: [128, 132, 140], light: [174, 178, 186], mottle: [[94, 98, 108], [156, 160, 170]], nose: [164, 120, 124], ear: [192, 148, 150] },
        'orange-white': { base: [224, 132, 54], light: [248, 176, 98], stripe: [188, 102, 36], white: [248, 242, 232], bib: true, nose: [216, 132, 126], ear: [232, 168, 154] },
        'blue-persian': { base: [138, 148, 170], light: [182, 190, 210], chest: [166, 174, 194], nose: [120, 110, 122], ear: [182, 150, 160] },
    };

    function cat(id, h, ps, side) {
        const C = SnowGlobeLogic.CATS[id], P = COATS[C.coat], R0 = rng(id.length * 97 + 11), fl = C.fluff || 0, s = -side;
        const puff = 1 + fl * 0.11;
        const colAt = (x, y, part) => {
            let col = P.base;
            const n = Math.sin(x * 23 + y * 7) * Math.sin(y * 19 - x * 5);
            if (P.stripe && part !== 'muzzle' && Math.sin(y * (part === 'head' ? 56 : 32) + Math.sin(x * 9) * 2.1) > 0.45) col = P.stripe;
            if (P.patches && (n > 0.34 || (part === 'head' && x * s > 0.02 && y > 0.72))) col = P.patches;
            if (P.mottle) { const m = Math.sin(x * 31 + 2) * Math.sin(y * 27 + x * 13) + Math.sin(x * 11 - y * 17) * 0.6; if (m > 0.2) col = P.mottle[(m * 7 | 0) % P.mottle.length]; }
            // Graceful natural bib & paws (soft curved ruff on chest, clean white mittens, chin/lip blaze — never a surgical mask!)
            if (P.bib && (
                (part === 'body' && x * s > 0.04 && y > 0.28 && y < 0.56 && Math.abs(x - s * 0.11) < 0.085) ||
                (part === 'body' && y < 0.075 && x * s > -0.02) ||
                (part === 'loaf' && x * s > 0.1 && y < 0.2) ||
                (part === 'leg' && y < -0.18) ||
                (part === 'head' && y < -0.045 && Math.abs(x - s * 0.025) < 0.068)
            )) col = P.white;
            if (P.chest && (part === 'body' || part === 'loaf') && x * s > 0.04 && y > 0.26 && y < 0.54) col = P.chest;
            return col;
        };

        const make = (w, hh, ax, ay, shape, part, dirFn, extra) => {
            const W = w * h, H = hh * h, c = canvas(W * ps, H * ps), g = c.getContext('2d'), k = ps * h;
            const path = new Path2D(); shape(path);
            g.setTransform(k, 0, 0, -k, ax * k, ay * k);
            g.fillStyle = css(P.base); g.fill(path);
            g.save(); g.clip(path);
            // Soft painterly fur dabs flowing along the anatomy
            for (let i = 0; i < 950; i++) {
                const x = -ax + R0() * w, y = ay - R0() * hh;
                blob(g, x, y, 0.015 + R0() * 0.019, 0.007 + R0() * 0.009, colAt(x, y + (part === 'head' ? 0.64 : 0), part), 0.85, (dirFn ? dirFn(x, y) : 1.57) + (R0() - 0.5) * 0.35);
            }
            // Subtle anatomical form shading (warm tucked belly/thigh crease & neck shadow)
            if (extra) extra(g);
            g.restore();
            // Soft outward fur tufts breaking silhouette edge
            g.lineCap = 'round';
            for (let i = 0; i < 240 * (0.45 + fl); i++) {
                const x = -ax + R0() * w, y = ay - R0() * hh;
                if (!g.isPointInPath(path, (x + ax) * k, (ay - y) * k)) continue;
                const a = (dirFn ? dirFn(x, y) : 1.57) + Math.PI + (R0() - 0.5) * 0.75, l = 0.01 + R0() * 0.014 * (1 + fl * 0.55);
                g.strokeStyle = css(colAt(x, y + (part === 'head' ? 0.64 : 0), part), 0.72); g.lineWidth = 0.0055 + 0.002 * fl;
                g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
            }
            g.setTransform(1, 0, 0, 1, 0, 0);
            // Warm flickering candle/globe rim light toward the globe, deep velvety shadow away
            g.globalCompositeOperation = 'source-atop';
            const gr = g.createLinearGradient(0, 0, c.width, 0), warmAt = s < 0 ? 0 : 1;
            gr.addColorStop(warmAt, css(WARM, 0.38)); gr.addColorStop(0.48, 'rgba(0,0,0,0)'); gr.addColorStop(1 - warmAt, 'rgba(8,6,18,0.48)');
            g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
            const gv = g.createLinearGradient(0, 0, 0, c.height); gv.addColorStop(0, css(COOL, 0.16)); gv.addColorStop(0.45, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(8,6,18,0.34)');
            g.fillStyle = gv; g.fillRect(0, 0, c.width, c.height);
            g.globalCompositeOperation = 'source-over';
            return {
                canvas: c, ax: ax * h, ay: ay * h, w: W, h: H,
                opts: { widths: [h * 0.042 * ps, h * 0.022 * ps, h * 0.011 * ps], seed: id.length * 7 + part.length, len: 2.3 + fl * 0.4, tol: 66, jit: 0.07, fine: 0.42, dir: dirFn ? (u, v) => -dirFn(u * w - ax, ay - v * hh) : null },
            };
        };

        const furDown = (x, y) => -Math.PI / 2 + x * 1.15 * s;

        // 1. SEATED BODY: one fluid anatomical S-curve silhouette (graceful sloped back,
        // tucked haunch, soft neck bridge, rounded chest, grounded front paws — NO stacked potato ovals!)
        const body = make(0.84 * puff, 0.74, 0.42 * puff, 0.7, p => {
            const X = x => s * x * puff;
            p.moveTo(X(0.16), 0.01);
            // Grounded front paws & slender front chest rising smoothly into the neck
            p.bezierCurveTo(X(0.24), 0.02, X(0.22), 0.1, X(0.18), 0.18);
            p.bezierCurveTo(X(0.22), 0.32, X(0.21), 0.48, X(0.14), 0.58);
            // Smooth neck shoulder crest curving into graceful S-curve spine
            p.bezierCurveTo(X(0.08), 0.65, X(-0.04), 0.64, X(-0.1), 0.54);
            p.bezierCurveTo(X(-0.18), 0.44, X(-0.28), 0.34, X(-0.31), 0.2);
            // Tucked round haunch curving cleanly to the sill
            p.bezierCurveTo(X(-0.34), 0.08, X(-0.26), 0.0, X(-0.12), 0.0);
            p.lineTo(X(0.16), 0.01);
            p.closePath();
        }, 'body', furDown, g => {
            // Subtle tucked-haunch thigh curve shadow + chest ruff highlight + delicate front paw toes
            g.strokeStyle = 'rgba(10,8,18,0.28)'; g.lineWidth = 0.018; g.lineCap = 'round';
            g.beginPath(); g.arc(-s * 0.11 * puff, 0.15, 0.13 * puff, s > 0 ? -0.4 : Math.PI - 1.2, s > 0 ? 1.2 : Math.PI + 0.4); g.stroke();
            if (fl > 0.4) for (let i = 0; i < 40; i++) blob(g, (R0() - 0.5) * 0.42, 0.12 + R0() * 0.46, 0.045, 0.018, P.light, 0.3, R0() * TAU);
        });

        // 2. COZY LOAF BODY: relaxed tucked feline loaf resting warmly on the wood
        const loaf = make(0.86 * puff, 0.56, 0.43 * puff, 0.52, p => {
            const X = x => s * x * puff;
            p.moveTo(X(0.26), 0.0);
            p.bezierCurveTo(X(0.32), 0.06, X(0.3), 0.22, X(0.2), 0.34);
            p.bezierCurveTo(X(0.1), 0.44, X(-0.1), 0.46, X(-0.24), 0.36);
            p.bezierCurveTo(X(-0.36), 0.26, X(-0.36), 0.06, X(-0.24), 0.0);
            p.closePath();
        }, 'loaf', furDown, g => {
            // Tucked front paws peeking neatly under fluffy chest
            blob(g, s * 0.19 * puff, 0.045, 0.075, 0.04, P.bib ? P.white : lerp(P.base, P.light, 0.35), 0.92);
            g.strokeStyle = 'rgba(10,8,18,0.26)'; g.lineWidth = 0.014;
            g.beginPath(); g.moveTo(s * 0.13 * puff, 0.02); g.quadraticCurveTo(s * 0.18 * puff, 0.09, s * 0.25 * puff, 0.06); g.stroke();
        });

        // 3. CURLED DONUT NAP BODY: snug sleeping crescent curled beside the base
        const curl = make(0.86 * puff, 0.46, 0.43 * puff, 0.42, p => {
            const X = x => s * x * puff;
            p.moveTo(X(0.28), 0.01);
            p.bezierCurveTo(X(0.35), 0.08, X(0.32), 0.28, X(0.12), 0.35);
            p.bezierCurveTo(X(-0.08), 0.4, X(-0.28), 0.32, X(-0.34), 0.16);
            p.bezierCurveTo(X(-0.38), 0.04, X(-0.26), 0.0, X(0.0), 0.0);
            p.closePath();
        }, 'loaf', (x, y) => Math.atan2(y - 0.15, x), g => {
            // Subtle coiled back/tail crease
            g.strokeStyle = 'rgba(10,8,18,0.28)'; g.lineWidth = 0.016;
            g.beginPath(); g.arc(0, 0.14, 0.17 * puff, 0.3, Math.PI - 0.3); g.stroke();
        });

        // 4. ARTICULATED BENT PAW (reaches up with a graceful curved forearm + soft paw, NOT a straight board!)
        const leg = make(0.28, 0.36, 0.09, 0.06, p => {
            p.moveTo(-0.032, 0.02);
            p.bezierCurveTo(-0.038, -0.09, s * 0.02, -0.17, s * 0.08, -0.22);
            p.bezierCurveTo(s * 0.14, -0.26, s * 0.16, -0.2, s * 0.11, -0.15);
            p.bezierCurveTo(s * 0.06, -0.1, 0.035, -0.04, 0.032, 0.02);
            p.closePath();
        }, 'leg', () => -Math.PI / 2, g => {
            for (let i = 0; i < 3; i++) blob(g, s * (0.1 + i * 0.014), -0.21 + i * 0.01, 0.013, 0.01, shade(P.nose, 0.9), 0.72);
        });

        // 5. SCULPTED FELINE HEAD: natural rounded cranium, soft cheek puffs, graceful ears,
        // subtle nose bridge, delicate heart nose (NO white beard mask!)
        const flat = C.flat ? 0.72 : 1, earH = C.flat ? 0.175 : 0.225;
        const head = make(0.48 * puff, 0.48, 0.24 * puff, 0.28, p => {
            // Smooth feline skull + soft cheek puffs + gentle chin (single continuous CCW contour!)
            const r = 0.155 * puff;
            p.moveTo(0, -r * 0.86);
            p.bezierCurveTo(r * 0.72, -r * 0.88, r * 1.12, -r * 0.36, r * 1.0, r * 0.18);
            p.bezierCurveTo(r * 0.92, r * 0.72, r * 0.46, r * 0.98, 0, r * 0.96);
            p.bezierCurveTo(-r * 0.46, r * 0.98, -r * 0.92, r * 0.72, -r * 1.0, r * 0.18);
            p.bezierCurveTo(-r * 1.12, -r * 0.36, -r * 0.72, -r * 0.88, 0, -r * 0.86);
            p.closePath();
            // Gently curved feline ears (wound CCW via area check so nonzero fill never punches a hole!)
            for (const e of [-1, 1]) {
                let pts = SnowGlobeLogic.earAt(e, s, puff, earH);
                if (SnowGlobeLogic.area(pts) < 0) pts = pts.slice().reverse();
                p.moveTo(pts[0][0], pts[0][1]);
                p.quadraticCurveTo(pts[0][0] * 0.98, (pts[0][1] + pts[1][1]) * 0.56, pts[1][0], pts[1][1]);
                p.quadraticCurveTo((pts[1][0] + pts[2][0]) * 0.5, pts[1][1] * 0.86, pts[2][0], pts[2][1]);
                p.closePath();
            }
        }, 'head', (x, y) => Math.atan2(y, x), g => {
            // Soft painted inner ears with delicate fur tufts
            for (const e of [-1, 1]) {
                g.fillStyle = css(P.ear, 0.78);
                g.beginPath();
                g.moveTo(e * 0.118 * puff, 0.068);
                g.lineTo(e * 0.106 * puff + s * 0.015, earH - 0.038);
                g.lineTo(e * 0.055, 0.11);
                g.closePath(); g.fill();
            }
            // Subtle warm muzzle cushion (blended softly into coat, never a flat mask!)
            const mz = lerp(P.bib ? P.white : P.base, P.light, 0.45);
            blob(g, s * 0.025 - 0.026, -0.048, 0.036, 0.026 * flat, mz, 0.7);
            blob(g, s * 0.025 + 0.026, -0.048, 0.036, 0.026 * flat, mz, 0.7);
            // Delicate heart-shaped nose + tiny philtrum smile line
            const nx = s * 0.028, ny = -0.028;
            g.fillStyle = css(P.nose);
            g.beginPath(); g.moveTo(nx - 0.017, ny + 0.008); g.quadraticCurveTo(nx, ny + 0.016, nx + 0.017, ny + 0.008); g.lineTo(nx, ny - 0.012); g.closePath(); g.fill();
            g.strokeStyle = 'rgba(28,20,22,0.45)'; g.lineWidth = 0.006; g.lineCap = 'round';
            g.beginPath(); g.moveTo(nx, ny - 0.012); g.lineTo(nx, ny - 0.026);
            g.moveTo(nx, ny - 0.026); g.quadraticCurveTo(nx - 0.018, ny - 0.034, nx - 0.03, ny - 0.022);
            g.moveTo(nx, ny - 0.026); g.quadraticCurveTo(nx + 0.018, ny - 0.034, nx + 0.03, ny - 0.022); g.stroke();
        });

        // 6. REFRACTED PEEK-BEHIND-GLASS FACE (drawn magnified inside the dome water!)
        const peekSz = Math.round(h * 1.15);
        const peek = canvas(peekSz * ps, peekSz * ps), pg = peek.getContext('2d');
        pg.scale(ps, ps); pg.translate(peekSz / 2, peekSz * 0.56);
        const pr = peekSz * 0.34;
        // Soft backlit silhouette of giant curious cat ears & head refracted through water!
        pg.fillStyle = css(lerp(P.base, [18, 22, 38], 0.25), 0.92);
        pg.beginPath(); pg.ellipse(0, 0, pr * 1.12, pr * 0.92, 0, 0, TAU); pg.fill();
        for (const e of [-1, 1]) {
            pg.fillStyle = css(lerp(P.base, [18, 22, 38], 0.25), 0.92);
            pg.beginPath(); pg.moveTo(e * pr * 0.92, -pr * 0.2); pg.lineTo(e * pr * 0.78, -pr * 1.48); pg.lineTo(e * pr * 0.16, -pr * 0.76); pg.closePath(); pg.fill();
            pg.fillStyle = css(P.ear, 0.55);
            pg.beginPath(); pg.moveTo(e * pr * 0.78, -pr * 0.38); pg.lineTo(e * pr * 0.7, -pr * 1.2); pg.lineTo(e * pr * 0.32, -pr * 0.74); pg.closePath(); pg.fill();
        }
        // Subtle coat marks on peek face
        if (P.bib) { blob(pg, 0, pr * 0.36, pr * 0.45, pr * 0.32, P.white, 0.78); }
        if (P.stripe) {
            pg.strokeStyle = css(P.stripe, 0.48); pg.lineWidth = pr * 0.08; pg.lineCap = 'round';
            for (const dx of [-0.22, 0, 0.22]) { pg.beginPath(); pg.moveTo(dx * pr, -pr * 0.75); pg.lineTo(dx * pr * 0.7, -pr * 0.4); pg.stroke(); }
        }
        blob(pg, 0, pr * 0.22, pr * 0.11, pr * 0.08, P.nose, 0.85);
        // Soft water-lens blur so it looks authentically behind the water sphere!
        const peekSoft = soften(peek, 2.2);

        return {
            id, C, P, body, loaf, curl, head, leg, peek: peekSoft, peekSz,
            eyes: hex(C.eyes), s, puff,
            headAt: { x: s * 0.1 * puff, y: 0.67 },
            loafHeadAt: { x: s * 0.17 * puff, y: 0.39 },
            curlHeadAt: { x: s * 0.15 * puff, y: 0.22 },
            shoulder: { x: s * 0.13 * puff, y: 0.44 },
        };
    }

    // ---- Particle & magic sprites -------------------------------------------------------------
    function flake(r, ps, core = 0.55) { return glow(r * ps, [244, 248, 255], core); }
    function star(r, ps, turn) {
        const s = Math.ceil(r * 2.4 * ps), c = canvas(s, s), g = c.getContext('2d'), m = s / 2, R = r * ps;
        g.translate(m, m); g.rotate(turn); g.strokeStyle = 'rgba(248,251,255,0.95)'; g.lineCap = 'round'; g.lineWidth = Math.max(0.9, R * 0.19);
        for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3, cs = Math.cos(a), sn = Math.sin(a);
            g.beginPath(); g.moveTo(0, 0); g.lineTo(cs * R, sn * R); g.stroke();
            for (const f of [0.55, 0.8]) for (const e of [-1, 1]) {
                const bx = cs * R * f, by = sn * R * f, ba = a + e * 0.9, bl = R * (1 - f) * 0.85;
                g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl); g.stroke();
            }
        }
        return c;
    }
    function clump(r, ps) {
        const s = Math.ceil(r * 2.4 * ps), c = canvas(s, s), g = c.getContext('2d'), m = s / 2, R = r * ps;
        for (const [dx, dy, k] of [[-0.28, -0.1, 0.62], [0.25, -0.18, 0.56], [0.05, 0.25, 0.6], [-0.08, 0.04, 0.72]]) {
            const gr = g.createRadialGradient(m + dx * R, m + dy * R, 0, m + dx * R, m + dy * R, R * k);
            gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.55, 'rgba(244,248,255,0.65)'); gr.addColorStop(1, 'rgba(244,248,255,0)');
            g.fillStyle = gr; g.fillRect(0, 0, s, s);
        }
        return c;
    }
    function sequin(r, ps, col, sides) {
        const s = Math.ceil(r * 2.4 * ps), c = canvas(s, s), g = c.getContext('2d'), m = s / 2, R = r * ps;
        const gr = g.createLinearGradient(m - R, m - R, m + R, m + R);
        gr.addColorStop(0, css(lerp(col, [255, 255, 255], 0.6), 0.98)); gr.addColorStop(0.5, css(col, 0.92)); gr.addColorStop(1, css(shade(col, 0.75), 0.88));
        g.fillStyle = gr; g.beginPath();
        for (let k = 0; k < sides; k++) { const a = k / sides * TAU + Math.PI / sides; k ? g.lineTo(m + Math.cos(a) * R, m + Math.sin(a) * R) : g.moveTo(m + Math.cos(a) * R, m + Math.sin(a) * R); }
        g.closePath(); g.fill();
        return c;
    }
    function glint(r, ps, col) {
        const s = Math.ceil(r * 2.8 * ps), c = canvas(s, s), g = c.getContext('2d'), m = s / 2, R = r * ps * 1.25;
        g.drawImage(glow(R * 0.55, col, 0.25), m - R * 0.55, m - R * 0.55);
        g.fillStyle = 'rgba(255,254,246,0.96)';
        for (const [rx, ry] of [[R, R * 0.14], [R * 0.14, R]]) { g.beginPath(); g.ellipse(m, m, rx, ry, 0, 0, TAU); g.fill(); }
        return c;
    }
    function petal(r, ps) {
        const s = Math.ceil(r * 2.8 * ps), c = canvas(s, s), g = c.getContext('2d'), m = s / 2, R = r * ps;
        g.translate(m, m);
        const gr = g.createRadialGradient(-R * 0.2, -R * 0.2, 0, 0, 0, R * 1.1);
        gr.addColorStop(0, 'rgba(255,232,240,0.96)'); gr.addColorStop(0.6, 'rgba(248,166,192,0.9)'); gr.addColorStop(1, 'rgba(228,118,154,0.85)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, -R * 0.85); g.bezierCurveTo(R * 0.9, -R * 0.65, R * 0.85, R * 0.6, 0, R * 0.95);
        g.bezierCurveTo(-R * 0.85, R * 0.6, -R * 0.9, -R * 0.65, 0, -R * 0.85); g.closePath(); g.fill();
        return c;
    }
    function moonFlake(r, ps) {
        const s = Math.ceil(r * 2.8 * ps), c = canvas(s, s), g = c.getContext('2d'), m = s / 2, R = r * ps;
        g.fillStyle = 'rgba(255,236,156,0.96)';
        g.beginPath(); g.arc(m, m, R * 0.88, 0, TAU); g.fill();
        g.globalCompositeOperation = 'destination-out';
        g.beginPath(); g.arc(m + R * 0.36, m - R * 0.14, R * 0.72, 0, TAU); g.fill();
        return c;
    }
    function emberFlake(r, ps) { return glow(r * 1.45 * ps, [255, 134, 48], 0.32); }
    function fireflyFlake(r, ps) { return glow(r * 1.65 * ps, [216, 252, 126], 0.28); }
    function note(size, ps, kind) {
        const c = canvas(size * ps, size * ps), g = c.getContext('2d');
        g.scale(ps, ps); g.fillStyle = '#f6d27a'; g.strokeStyle = '#f6d27a'; g.lineWidth = size * 0.08; g.lineCap = 'round';
        if (kind === 0) {
            g.beginPath(); g.ellipse(size * 0.42, size * 0.72, size * 0.16, size * 0.11, -0.35, 0, TAU); g.fill();
            g.beginPath(); g.moveTo(size * 0.55, size * 0.7); g.lineTo(size * 0.55, size * 0.18); g.quadraticCurveTo(size * 0.82, size * 0.24, size * 0.76, size * 0.45); g.stroke();
        } else {
            for (const x of [0.28, 0.7]) { g.beginPath(); g.ellipse(size * x, size * 0.74, size * 0.13, size * 0.09, -0.35, 0, TAU); g.fill(); g.beginPath(); g.moveTo(size * (x + 0.11), size * 0.72); g.lineTo(size * (x + 0.11), size * 0.24); g.stroke(); }
            g.lineWidth = size * 0.1; g.beginPath(); g.moveTo(size * 0.39, size * 0.25); g.lineTo(size * 0.81, size * 0.19); g.stroke();
        }
        return c;
    }

    // A cat's tail along pts, [x, y, half-width] each, from the i0th: a furred ribbon, banded as the coat is.
    // X and Y place them; h is the cat's height.
    function tail(g, art, pts, i0, X, Y, h) {
        const P = art.P, n = pts.length - 1, left = [], right = [];
        for (let i = i0; i <= n; i++) {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), l = Math.hypot(dx, dy) || 1, r = pts[i][2] * h;
            const x = X(pts[i][0]), y = Y(pts[i][1]);
            left.push([x - dy / l * r, y + dx / l * r]); right.push([x + dy / l * r, y - dx / l * r]);
        }
        const tip = pts[n], tx = X(tip[0]), ty = Y(tip[1]), tr = tip[2] * h;
        const path = new Path2D();
        path.moveTo(left[0][0], left[0][1]);
        for (const q of left) path.lineTo(q[0], q[1]);
        for (let i = right.length - 1; i >= 0; i--) path.lineTo(right[i][0], right[i][1]);
        path.closePath();
        const cap = new Path2D(); cap.arc(tx, ty, tr, 0, Math.PI * 2);
        const col = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        g.fillStyle = col(P.base); g.fill(path); g.fill(cap);
        g.save(); g.clip(path); g.lineCap = 'round';
        const line = (off, w, style) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); for (let i = i0; i <= n; i++) { const p = pts[i], x = X(p[0]), y = Y(p[1]) + off * p[2] * h; i === i0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); };
        line(0.8, h * 0.035, 'rgba(10,8,18,0.34)');
        line(-0.6, h * 0.02, `rgba(${P.light[0]},${P.light[1]},${P.light[2]},0.5)`);
        const band = P.stripe || (P.mottle && P.mottle[0]) || P.patches, cols = [P.base, P.light, P.base, band || P.base];
        for (let i = i0 + 1; i < n; i++) {
            const a = pts[i - 1], b = pts[i + 1], dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), l = Math.hypot(dx, dy) || 1, r = pts[i][2] * h, x = X(pts[i][0]), y = Y(pts[i][1]);
            for (let k = 0; k < 3; k++) {
                const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453, f = q - Math.floor(q), off = (f - 0.5) * 1.6 * r;
                const stripe = band && (P.stripe ? i % 3 === 0 : f > 0.6);
                g.strokeStyle = col(stripe ? band : cols[(i + k) % 3]); g.globalAlpha = stripe ? 0.55 : 0.38; g.lineWidth = r * (stripe ? 0.6 : 0.45);
                g.beginPath(); g.moveTo(x - dy / l * off - dx / l * r, y + dx / l * off - dy / l * r); g.lineTo(x - dy / l * off + dx / l * r * 1.4, y + dx / l * off + dy / l * r * 1.4); g.stroke();
            }
        }
        g.globalAlpha = 1;
        g.restore();
        if (P.white && P.bib) { g.fillStyle = col(P.white); g.beginPath(); g.arc(tx, ty, tr * 1.15, 0, Math.PI * 2); g.fill(); }
        const fl = art.C.fluff || 0;
        g.strokeStyle = `rgba(${P.base[0]},${P.base[1]},${P.base[2]},0.7)`; g.lineWidth = h * (0.006 + 0.006 * fl); g.lineJoin = 'round'; g.stroke(path);
    }

    return {
        canvas, css, shade, lerp, blob, poly, mottle, light, glow, strokes, paint, weave,
        outside, room, black, base, key, glass, glassRefl, caustic, behind, ground, thing, cat, tail,
        flake, star, clump, sequin, glint, petal, moonFlake, emberFlake, fireflyFlake, note,
        WARM, COOL, SNOW, MOODS,
    };
})();
