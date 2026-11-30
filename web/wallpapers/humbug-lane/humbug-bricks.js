// Humbug Lane as one enormous set of toy bricks (SPEC §10.45).
//
// The art asks this pen for the same shapes as any other; it builds them.
// A filled shape is cut into courses of studded bricks (a stud is 0.4 m
// wide, a brick 1.2 studs tall, a thin shape is laid in plates a third of
// that), each course snapped to the studs, so a roof's slope comes out in
// steps and every top that shows has its studs. Glass, lettering and
// anything that is a light are smooth printed pieces. Whoever moves is a
// moulded piece: flat colour with a shine, and people are little figures
// with a peg on their heads.
//
// No brand's name, mark or figure is drawn or named here: bricks with studs
// on, and a round-headed toy figure.

const HumbugBricks = (() => {
    const L = HumbugLogic, P = HumbugPens, { clamp, TAU, hash } = L;
    const LENS = [1, 2, 2, 3, 4, 4, 6, 2];

    class BrickPen extends P.Pen {
        // A stud's width here, in the pen's units: never smaller than 6 px, so the far hills are built of bigger bricks.
        stud() { return Math.max(0.4, 6 / this.ppm); }
        smooth(o) { return this.live || (o && (o.emit || o.mat === 'glass' || o.mat === 'ice' || o.a !== undefined || o.smooth)); }
        // A moulded or printed piece: flat colour, a shine along its top.
        piece(col, o, y0, y1) {
            const ctx = this.ctx, c = this.tone(col, o);
            if (o && o.a !== undefined) ctx.globalAlpha = o.a;
            ctx.fillStyle = P.css(c); ctx.fill();
            if (o && o.a !== undefined) ctx.globalAlpha = 1;
            if (!(o && (o.a !== undefined || o.edge === false)) && y1 - y0 > 0.1) { ctx.save(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(-1e4, y1 - (y1 - y0) * 0.22, 2e4, (y1 - y0) * 0.1); ctx.fillStyle = 'rgba(0,0,20,0.16)'; ctx.fillRect(-1e4, y0, 2e4, (y1 - y0) * 0.16); ctx.restore(); }
        }
        poly(pts, col, o) {
            let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
            for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }
            const S = this.stud();
            if (this.smooth(o) || (x1 - x0 < S * 0.9 && y1 - y0 < S * 0.9)) { this.trace(pts, true, 0); this.piece(col, o, y0, y1); return; }
            this.build(pts, col, o, y0, y1);
        }
        // Courses of bricks through a shape.
        build(pts, col, o, y0, y1) {
            const ctx = this.ctx, S = this.stud(), thin = y1 - y0 < S * 1.9, H = thin ? S * 0.4 : S * 1.2, n = pts.length;
            const base = this.tone(col, o), j0 = Math.round(y0 / H), j1 = Math.max(j0 + 1, Math.round(y1 / H));
            const spansAt = j => {
                const yc = (j + 0.5) * H, xs = [];
                if (yc < y0 || yc > y1) { if (j1 - j0 > 1) return []; }
                const y = clamp(yc, y0 + 1e-4, y1 - 1e-4);
                for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); }
                xs.sort((p, q) => p - q);
                const out = [];
                for (let i = 0; i + 1 < xs.length; i += 2) { let a = Math.round(xs[i] / S) * S, b = Math.round(xs[i + 1] / S) * S; if (b - a < S * 0.5) { if (xs[i + 1] - xs[i] < S * 0.4) continue; a = Math.round((xs[i] + xs[i + 1]) / 2 / S - 0.5) * S; b = a + S; } out.push([a, b]); }
                return out;
            };
            let spans = spansAt(j0);
            const seedBase = Math.round(pts[0][0] * 7 + pts[0][1] * 13) + (this.o.seed || 1);
            for (let j = j0; j < j1; j++) {
                const above = j + 1 < j1 ? spansAt(j + 1) : [], y = j * H;
                for (const [a, b] of spans) {
                    let x = a, i = 0;
                    while (x < b - 1e-6) {
                        let len = LENS[hash(seedBase, j * 31 + i + Math.round(a / S)) % LENS.length] * S;
                        if (i === 0 && (j & 1)) len = S * (1 + hash(seedBase, j) % 2 * 2);
                        len = Math.min(len, b - x);
                        const v = 0.95 + (hash(seedBase, j * 131 + i * 17) % 100) / 1000;
                        ctx.fillStyle = P.css(P.mul(base, v)); ctx.fillRect(x, y, len, H);
                        ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x, y + H * 0.84, len, H * 0.16);
                        ctx.fillStyle = 'rgba(0,0,24,0.2)'; ctx.fillRect(x, y, len, H * 0.12);
                        ctx.fillRect(x + len - S * 0.05, y, S * 0.05, H);
                        x += len; i++;
                    }
                    // Studs wherever nothing of this shape sits on top.
                    ctx.fillStyle = P.css(P.mul(base, 1.06));
                    for (let x = a + S / 2; x < b; x += S) {
                        if (above.some(([p, q]) => x > p && x < q)) continue;
                        ctx.fillStyle = P.css(P.mul(base, 1.04)); ctx.fillRect(x - S * 0.3, y + H, S * 0.6, S * 0.2);
                        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x - S * 0.3, y + H + S * 0.14, S * 0.6, S * 0.06);
                    }
                }
                spans = above;
            }
        }
        ell(cx, cy, rx, ry, col, o) {
            const ctx = this.ctx, S = this.stud();
            if (this.smooth(o) || rx < S * 0.8) {
                // A round piece: a 1 × 1 round plate, a lamp, an eye.
                ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
                const c = this.tone(col, o);
                if (o && o.a !== undefined) ctx.globalAlpha = o.a;
                ctx.fillStyle = P.css(c); ctx.fill();
                if (rx * this.ppm > 2.5 && !(o && o.a !== undefined)) { ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.beginPath(); ctx.ellipse(cx - rx * 0.28, cy + ry * 0.34, rx * 0.34, ry * 0.26, 0, 0, TAU); ctx.fill(); }
                ctx.globalAlpha = 1;
                return;
            }
            const pts = [];
            for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
            this.build(pts, col, o, cy - ry, cy + ry);
        }
        // A bar or a hose; greenery is a row of round plates.
        line(pts, w, col, o) {
            const ctx = this.ctx, c = this.tone(col, o), S = this.stud();
            if (!this.live && o && o.mat === 'leaf' && w > 0.12) {
                const rad = Math.max(w * 0.62, S * 0.3);
                for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / (rad * 1.5))); for (let k = 0; k < n; k++) this.ell(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, rad, rad, col, { ...o, smooth: true }); }
                return;
            }
            this.trace(pts, false, 0);
            if (o && o.a !== undefined) ctx.globalAlpha = o.a;
            ctx.lineWidth = w; ctx.strokeStyle = P.css(c); ctx.stroke();
            if (w * this.ppm > 3 && !(o && o.a !== undefined)) { ctx.lineWidth = w * 0.3; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.stroke(); }
            ctx.globalAlpha = 1;
        }

        // ---- The little figures -----------------------------------------------------
        // p: the cast's person (humbug-cast.js). Legs that swing from the hip, a
        // tapered body, arms that turn at the shoulder, a round head with a peg.
        figure(p, t) {
            const ctx = this.ctx, s = p.size, sw = p.moving ? Math.sin(p.phase * TAU) * 0.5 : 0, up = (p.jump || 0) + (p.sing ? Math.abs(Math.sin(t * 3 + p.seed)) * 0.03 : 0);
            const hip = 0.62 * s + up, sh = 1.2 * s + up, hd = 1.42 * s + up, D = '#1c1f24';
            const part = (x, y, rot, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); fn(); ctx.restore(); };
            if (p.skirt) this.poly([[-0.36 * s, up], [0.36 * s, up], [0.22 * s, hip + 0.04 * s], [-0.22 * s, hip + 0.04 * s]], p.coat, { l: 0.86 });
            else for (const [side, l] of [[-1, 0.84], [1, 1]]) part(0, hip, side * sw, () => { this.rect(-0.13 * s, -hip + up, 0.26 * s, hip - up, p.legs, { l }); this.rect(-0.13 * s, -hip + up, 0.34 * s, 0.14 * s, p.legs, { l: l * 0.9 }); });
            this.rect(-0.26 * s, hip - 0.02 * s, 0.52 * s, 0.1 * s, p.legs, { l: 1.15 });
            part(-0.02 * s, sh - 0.06 * s, -sw * 0.9, () => this.line([[0, 0], [0.04 * s, -0.42 * s]], 0.15 * s, p.coat, { l: 0.82 }));
            this.poly([[-0.25 * s, hip + 0.06 * s], [0.25 * s, hip + 0.06 * s], [0.19 * s, sh], [-0.19 * s, sh]], p.coat, {});
            if (p.scarf) this.rect(-0.2 * s, sh - 0.09 * s, 0.4 * s, 0.09 * s, p.scarf, {});
            this.rect(-0.02 * s, hip + 0.16 * s, 0.04 * s, sh - hip - 0.3 * s, D, { edge: false, a: 0.35 });
            const arm = p.wave ? 2.5 + Math.sin(t * 9) * 0.3 : p.sing || p.carry === 'book' || p.carry === 'parcels' || p.carry === 'basket' || p.carry === 'lantern' || p.carry === 'pole' || p.carry === 'mug' || p.carry === 'fiddle' ? 1.25 : sw * 0.9;
            const hx = 0.02 * s + Math.sin(arm) * 0.42 * s, hy = sh - 0.06 * s - Math.cos(arm) * 0.42 * s;
            part(0.02 * s, sh - 0.06 * s, arm, () => this.line([[0, 0], [0, -0.42 * s]], 0.15 * s, p.coat, { l: 1.08 }));
            this.ell(hx, hy, 0.085 * s, 0.085 * s, p.skin, {});
            this.rect(-0.07 * s, sh, 0.14 * s, 0.06 * s, p.skin, { l: 0.9, edge: false });
            ctx.beginPath(); ctx.roundRect(-0.17 * s, hd - 0.16 * s, 0.34 * s, 0.33 * s, 0.09 * s); this.piece(p.skin, {}, hd - 0.16 * s, hd + 0.17 * s);
            this.ell(0.05 * s, hd + 0.03 * s, 0.022 * s, 0.026 * s, D, { edge: false, a: 1 }); this.ell(0.13 * s, hd + 0.03 * s, 0.022 * s, 0.026 * s, D, { edge: false, a: 1 });
            this.line(p.sing ? [[0.06 * s, hd - 0.07 * s], [0.09 * s, hd - 0.1 * s], [0.12 * s, hd - 0.07 * s], [0.09 * s, hd - 0.04 * s], [0.06 * s, hd - 0.07 * s]] : [[0.03 * s, hd - 0.05 * s], [0.09 * s, hd - 0.085 * s], [0.15 * s, hd - 0.05 * s]], 0.018 * s, D, { a: 1 });
            // What is on the head: a hat, or hair with the peg showing.
            const top = hd + 0.17 * s;
            if (p.hat === 'top') { this.rect(-0.22 * s, top - 0.02 * s, 0.44 * s, 0.05 * s, D, { smooth: true }); this.rect(-0.14 * s, top + 0.03 * s, 0.28 * s, 0.26 * s, D, { smooth: true }); this.rect(-0.14 * s, top + 0.05 * s, 0.28 * s, 0.05 * s, p.scarf || '#b3261e', { smooth: true, edge: false }); }
            else if (p.hat === 'helmet') { ctx.beginPath(); ctx.ellipse(0, top - 0.02 * s, 0.18 * s, 0.24 * s, 0, 0, Math.PI); this.piece('#1c2440', {}, top, top + 0.24 * s); this.ell(0.08 * s, top + 0.08 * s, 0.03 * s, 0.03 * s, '#d8d8e0', {}); }
            else if (p.hat === 'santa') { this.poly([[-0.18 * s, top - 0.03 * s], [0.18 * s, top - 0.03 * s], [-0.16 * s, top + 0.3 * s]], '#1f6a3a', { smooth: true }); this.rect(-0.19 * s, top - 0.05 * s, 0.38 * s, 0.07 * s, '#f1ead6', { smooth: true }); }
            else { ctx.beginPath(); ctx.ellipse(-0.01 * s, top - 0.06 * s, 0.19 * s, 0.13 * s, 0, 0, Math.PI); this.piece(p.bonnet ? p.hatCol : p.hat ? p.hatCol : ['#3a2418', '#1c1816', '#8a5a2a', '#c8a04a'][p.seed % 4], {}, top - 0.06 * s, top + 0.07 * s); if (p.bonnet) this.rect(-0.22 * s, hd - 0.1 * s, 0.1 * s, 0.24 * s, p.hatCol, { smooth: true }); else this.rect(-0.06 * s, top + 0.05 * s, 0.12 * s, 0.05 * s, p.hat ? p.hatCol : p.skin, { smooth: true }); }
            if (p.beard) this.ell(0.06 * s, hd - 0.13 * s, 0.12 * s, 0.08 * s, '#f1ead6', {});
            // In the hand.
            if (p.carry === 'parcels') HumbugArt.present(this, hx + 0.12 * s, hy - 0.04 * s, 0.32 * s, 0.26 * s, p.pcol || '#b3261e');
            else if (p.carry === 'book' || p.sing) this.rect(hx, hy - 0.06 * s, 0.18 * s, 0.15 * s, '#f1ead6', { smooth: true });
            else if (p.carry === 'lantern' || p.carry === 'pole') { const top2 = p.carry === 'pole' ? 2.7 : hy + 0.8 * s; this.line([[hx, hy - 0.2 * s], [hx + (p.carry === 'pole' ? 0.1 : 0), top2]], 0.05, '#3a2a20', {}); this.ell(hx + (p.carry === 'pole' ? 0.1 : 0), top2 + 0.06, 0.11, 0.11, '#ffd27a', { emit: true }); this.glow(hx, top2, 1.3, '#ffc070', 0.9); }
            else if (p.carry === 'tree') { ctx.save(); ctx.translate(0.02 * s, sh); ctx.rotate(1.3); this.poly([[-0.3 * s, -0.3 * s], [0.3 * s, -0.3 * s], [0, 1.2 * s]], '#1f6a3a', { smooth: true }); ctx.restore(); }
            else if (p.carry === 'basket') this.rect(hx - 0.12 * s, hy - 0.26 * s, 0.3 * s, 0.2 * s, '#a8804a', { smooth: true });
            else if (p.carry === 'mug') this.rect(hx - 0.02 * s, hy, 0.12 * s, 0.14 * s, '#8a5a34', { smooth: true });
            else if (p.carry === 'fiddle') { this.ell(hx, hy, 0.08 * s, 0.13 * s, '#a85a2a', {}); this.line([[hx - 0.1 * s, hy + 0.2 * s], [hx + 0.26 * s, hy - 0.1 * s + Math.sin(t * 8) * 0.08 * s]], 0.025, '#3a2418', {}); }
            else if (p.carry === 'sled') { this.line([[-0.1 * s, hip], [-0.9, 0.2]], 0.025, '#8a6a4a', {}); this.rect(-1.5, 0.1, 0.72, 0.1, '#b3261e', { smooth: true }); }
        }
    }

    P.STYLES.bricks = { id: 'bricks', Pen: BrickPen, params: { bricks: true, bright: 0.55, wob: 0, liveWob: 0, edge: 0, grad: 0, pool: 0.4, poolBlend: 'color-dodge', glow: 0.7, face: true, font: '"Arial Black", "Helvetica Neue", Arial, sans-serif', weight: '900', snow: 'studs' } };

    return { BrickPen, LENS };
})();
