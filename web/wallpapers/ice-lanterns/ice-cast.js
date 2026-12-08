// Ice Lanterns on the Lake: whatever moves (SPEC §10.52).
//
// The skaters: bodies of joints in metres (IceLogic.pose), turned to their
// heading and put on the screen through the camera joint by joint, so that a
// skater going away is seen from behind and one crossing is seen side on;
// limbs drawn far side first. A push to the side and a glide, the arms
// swinging, or hands clasped behind the back; couples hand in hand; the
// odd child, arms out. Each is lit as the painting is (Painting.lightAt: the
// sky and whichever lanterns are near and lit), so a skater warms as they
// pass a lantern, and the ice shows them upside down where it is bare. Their
// blades cut the ice: every blade on the ice scores a line into a canvas of
// scratches that builds up over the evening and fades slowly, lit by the
// painting's own light.
//
// The lanterns' life: each one's flame, its glow from within (a sprite the
// shape of the lantern), its halo and its reflection, flickering on its own;
// a skater behind a lantern has the lantern put back over them. The
// lamplighter at dusk with a taper; someone pulling a child on a sled. At
// midnight, the light running out across the ice, and the year in candles.

class IceCast {
    constructor(m) {
        this.m = m;
        const T = this.T = m.scene, L = this.L = m.L, cam = this.cam = m.cam;
        this.skaters = []; this.sled = null; this.puffs = [];
        this.random = WP.seededRandom(m.host.params?.seed ? 4242 : Math.floor(Math.random() * 1e9));
        this.sprites();
        this.occluders(m.next ? m.next.P : m.P);
        this.scratch = VillagePlates.canvas(m.W, m.H); this.sc = this.scratch.getContext('2d');
        this.scratchLit = VillagePlates.canvas(m.W, m.H); this.slc = this.scratchLit.getContext('2d');
        this.scratchDirty = true; this.scratchAt = 0; this.fadeAt = 0;
        this.tmp = VillagePlates.canvas(8, 8); this.tc = this.tmp.getContext('2d');
        this.bareGrid();
        // Look alive on frame one: the evening already under way.
        for (let i = 0; i < 30; i++) this.populate(1, true);
        for (const s of this.skaters) for (let k = 0; k < 40; k++) this.steer(s, 0.05);
    }
    rr(a, b) { return a + (b - a) * this.random(); }
    pick(a) { return a[Math.floor(this.random() * a.length)]; }

    // ---- Sprites, once ------------------------------------------------------------------
    sprites() {
        const C = VillagePlates.canvas, rad = (n, stops) => { const c = C(n, n), g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); for (const [t, col] of stops) gr.addColorStop(t, col); g.fillStyle = gr; g.fillRect(0, 0, n, n); return c; };
        this.halo = rad(64, [[0, 'rgba(255,196,120,0.9)'], [0.18, 'rgba(255,160,80,0.42)'], [0.5, 'rgba(255,120,50,0.12)'], [1, 'rgba(255,100,40,0)']]);
        this.core = rad(32, [[0, 'rgba(255,250,225,1)'], [0.35, 'rgba(255,214,140,0.9)'], [0.7, 'rgba(255,150,60,0.35)'], [1, 'rgba(255,120,40,0)']]);
        // A flame: a teardrop, white at its root, amber at its tip.
        { const c = this.flame = C(24, 48), g = c.getContext('2d'), gr = g.createRadialGradient(12, 34, 1, 12, 30, 20); gr.addColorStop(0, 'rgba(255,252,236,1)'); gr.addColorStop(0.35, 'rgba(255,214,130,0.95)'); gr.addColorStop(0.8, 'rgba(255,140,50,0.5)'); gr.addColorStop(1, 'rgba(255,110,30,0)');
            g.fillStyle = gr; g.beginPath(); g.moveTo(12, 2); g.bezierCurveTo(16, 16, 22, 26, 20, 36); g.bezierCurveTo(18, 46, 6, 46, 4, 36); g.bezierCurveTo(2, 26, 8, 16, 12, 2); g.fill(); }
        // A reflection: a column of light that runs down and fades.
        { const c = this.streak = C(32, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,190,110,0.9)'); gr.addColorStop(0.3, 'rgba(255,150,70,0.35)'); gr.addColorStop(1, 'rgba(255,120,50,0)');
            g.fillStyle = gr; g.beginPath(); g.ellipse(16, 0, 14, 128, 0, 0, Math.PI); g.fill(); g.globalCompositeOperation = 'destination-in'; const sg = g.createLinearGradient(0, 0, 32, 0); sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.5, '#000'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(0, 0, 32, 128); }
    }

    // Each lantern's (and each near spruce's) silhouette, from the
    // underpainting, for putting the lantern back over whoever is behind it;
    // and each lantern's glow from within, the same shape.
    occluders(P) {
        const { L, cam } = this, out = this.occ = [];
        const sil = (solid, box, scale) => {
            const w = Math.max(2, Math.ceil((box[2] - box[0]) * scale)), h = Math.max(2, Math.ceil((box[3] - box[1]) * scale)), c = VillagePlates.canvas(w, h), g = c.getContext('2d');
            g.setTransform(scale, 0, 0, scale, -box[0] * scale, -box[1] * scale);
            P.sil = g; solid.draw(); P.sil = null;
            return c;
        };
        // Cut a silhouette down to what it covers.
        const trim = (mask, box, scale) => {
            const g = mask.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, mask.width, mask.height).data;
            let x0 = mask.width, y0 = mask.height, x1 = -1, y1 = -1;
            for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) if (d[(y * mask.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            if (x1 < 0) return null;
            const c = VillagePlates.canvas(x1 - x0 + 1, y1 - y0 + 1);
            c.getContext('2d').drawImage(mask, -x0, -y0);
            return { mask: c, box: [box[0] + x0 / scale, box[1] + y0 / scale, box[0] + (x1 + 1) / scale, box[1] + (y1 + 1) / scale] };
        };
        for (const l of L.lanterns) {
            const solid = P.solids[l.solid], sp = l.spot;
            if (!solid || !sp) continue;
            const box = l.box, scale = Math.min(2, Math.max(1, 40 / Math.max(4, box[2] - box[0])));
            const mask = sil(solid, box, scale);
            let glow = null;
            if (box[2] - box[0] > 7) {
                glow = VillagePlates.canvas(mask.width, mask.height);
                const g = glow.getContext('2d'), cx = (sp.x - box[0]) * scale, cy = (sp.glow - box[1]) * scale, r = Math.max(4, (sp.half * 1.25 + (sp.y - sp.top) * 0.5) * scale);
                g.drawImage(mask, 0, 0);
                g.globalCompositeOperation = 'source-in';
                const gr = g.createRadialGradient(cx, cy + r * 0.25, 0, cx, cy, r);
                gr.addColorStop(0, 'rgba(255,214,140,1)'); gr.addColorStop(0.3, 'rgba(255,168,72,0.8)'); gr.addColorStop(0.7, 'rgba(230,128,48,0.32)'); gr.addColorStop(1, 'rgba(160,110,70,0.06)');
                g.fillStyle = gr; g.fillRect(0, 0, glow.width, glow.height);
            }
            out.push({ kind: 'lantern', l, d: l.d, box, mask, glow, scale, level: 0, flare: 0, flick: 1, drawnOver: false });
        }
        for (const s of P.solids) {
            // The near spruces: whatever is tall and close.
            if (L.lanterns.some(l => P.solids[l.solid] === s)) continue;
            if (s.z * cam.zm > L.bankD * 1.15) continue;
            const full = [0, 0, this.m.W, s.fy + 2], t = trim(sil(s, full, 0.5), full, 0.5);
            if (t) out.push({ kind: 'tree', d: s.z * cam.zm, box: t.box, mask: t.mask, scale: 0.5 });
        }
        this.lanternOcc = out.filter(o => o.kind === 'lantern');
    }

    // Where the ice is bare (and shows a reflection), on a coarse grid, from the bake's ice mask.
    bareGrid() {
        const I = this.T.ice;
        this.bare = null;
        if (!I || !I.mask) return;
        const gw = 96, gh = 54, c = VillagePlates.canvas(gw, gh).getContext('2d', { willReadFrequently: true });
        c.drawImage(I.mask, 0, 0, gw, gh);
        const d = c.getImageData(0, 0, gw, gh).data, g = new Float32Array(gw * gh);
        for (let i = 0; i < g.length; i++) g[i] = d[i * 4 + 3] / 255;
        this.bare = { g, gw, gh, x: I.x, y: I.y, w: I.mask.width * 2 / this.T.ps, h: I.mask.height * 2 / this.T.ps };
    }
    // The gloss on the bare ice, once the painting is done (and again as the
    // moon moves): a sheen that brightens toward the far shore, as polished
    // ice does at a low angle; the moon's broken path down the ice; the
    // brighter stars, glinting in it. Kept to where the ice is bare (the
    // bake's mask), and laid over the frame in one blit.
    buildGloss(t) {
        const I = this.T.ice, m = this.m, cam = this.cam;
        this.glossAt = t;
        if (!I || !I.mask) return;
        if (!this.glossBuilt) { this.bareGrid(); this.glossBuilt = true; }
        const w = I.mask.width, h = I.mask.height, k = this.T.ps / 2, u = cam.u;
        if (!this.gloss) { this.gloss = VillagePlates.canvas(w, h); this.gc = this.gloss.getContext('2d'); }
        const g = this.gc, Y = y => (y - I.y) * k, X = x => (x - I.x) * k, hor = Y(cam.hor), bot = Y(cam.Hu), l = m.light;
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
        const sky = (l.sky1 || [0.3, 0.4, 0.6]).map(c => Math.round(Math.min(1, c * 0.6 + 0.4 * 0.9) * 255)), css = a => `rgba(${sky[0]},${sky[1]},${sky[2]},${a})`;
        const gr = g.createLinearGradient(0, hor, 0, bot); gr.addColorStop(0, css(0.42)); gr.addColorStop(0.18, css(0.2)); gr.addColorStop(0.55, css(0.08)); gr.addColorStop(1, css(0.03));
        g.fillStyle = gr; g.fillRect(0, hor, w, bot - hor);
        // The moon's path: broken bars of light, wider and fainter as they come near.
        const mo = m.moon, up = m.config.moon ? VillageLogic.smooth(0, 8, mo.alt) * (0.35 + 0.65 * (mo.illum ?? 0.6)) : 0;
        if (up > 0.02) {
            const rnd = WP.seededRandom(7331), mx = X(mo.x * cam.W);
            for (let i = 0; i < 70; i++) {
                const tt = (i + rnd()) / 70, y = hor + (bot - hor) * tt ** 1.7, half = (5 + 110 * tt ** 1.3) * u * k * (0.4 + 0.6 * rnd());
                g.fillStyle = `rgba(232,238,255,${0.5 * up * (1 - tt) ** 1.3})`;
                g.beginPath(); g.ellipse(mx + (rnd() - 0.5) * half * 0.5, y, half, Math.max(0.6, (0.8 + 2.6 * tt) * u * k), 0, 0, Math.PI * 2); g.fill();
            }
        }
        // The brighter stars, glinting in the far ice.
        if (m.config.stars !== false && l.dark > 0.4) {
            const rnd = WP.seededRandom(1213);
            for (let i = 0; i < 160; i++) {
                const y = hor + (bot - hor) * 0.5 * rnd() ** 2.2, x = rnd() * w, r = (0.5 + rnd() * 0.8) * k;
                g.fillStyle = `rgba(225,232,255,${(0.35 + 0.5 * rnd()) * l.dark})`; g.fillRect(x - r / 2, y - r / 2, r, r);
            }
        }
        g.globalCompositeOperation = 'destination-in'; g.drawImage(I.mask, 0, 0); g.globalCompositeOperation = 'source-over';
    }
    drawGloss(ctx, t, refl) {
        if (!this.T.done) return;
        if (!this.glossBuilt || t - this.glossAt > 20 || t < this.glossAt) this.buildGloss(t);
        if (!this.gloss || refl < 0.02) return;
        const I = this.T.ice, k = this.T.ps / 2;
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = refl;
        ctx.drawImage(this.gloss, I.x, I.y, this.gloss.width / k, this.gloss.height / k);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    bareAt(x, y) {
        const B = this.bare;
        if (!B) return 0.5;
        const i = Math.floor((x - B.x) / B.w * B.gw), j = Math.floor((y - B.y) / B.h * B.gh);
        return i < 0 || j < 0 || i >= B.gw || j >= B.gh ? 0 : B.g[j * B.gw + i];
    }

    // ---- Who is on the ice ------------------------------------------------------------------
    static COATS = [[0.13, 0.17, 0.28], [0.34, 0.14, 0.06], [0.2, 0.25, 0.19], [0.42, 0.32, 0.2], [0.12, 0.13, 0.14], [0.4, 0.39, 0.37], [0.5, 0.36, 0.12], [0.16, 0.26, 0.34], [0.26, 0.16, 0.1]];
    static ACCENTS = [[0.68, 0.2, 0.07], [0.84, 0.64, 0.2], [0.18, 0.44, 0.4], [0.9, 0.88, 0.8], [0.17, 0.31, 0.55], [0.86, 0.42, 0.12], [0.3, 0.5, 0.24]];
    static STEP = 1 / 60;
    static SKINS = [[0.93, 0.76, 0.64], [0.78, 0.58, 0.44], [0.55, 0.38, 0.27], [0.88, 0.7, 0.56]];
    dress(k) {
        const C = IceCast.COATS, A = IceCast.ACCENTS;
        return { coat: this.pick(C), legs: this.random() < 0.6 ? [0.1, 0.1, 0.12] : this.pick([[0.2, 0.18, 0.17], [0.16, 0.2, 0.3]]), hat: this.random() < 0.5 ? this.pick(A) : this.pick(C), scarf: this.pick(A), skin: this.pick(IceCast.SKINS), mitts: this.pick([...A, [0.15, 0.12, 0.1]]),
            long: k > 0.9 && this.random() < 0.45, bobble: this.random() < 0.6, fur: this.random() < 0.15 };
    }

    want() {
        const m = this.m;
        return Math.round(m.config.skaters * m.density() * m.crowd());
    }
    populate(dt, seed) {
        const m = this.m, cfg = m.config, want = this.want();
        const active = this.skaters.filter(s => !s.leaving && !s.follows).length;
        if (active < want && (seed || this.random() < dt * 0.35)) this.addSkater(seed);
        if (active > want && this.random() < dt * 0.12) { const s = this.skaters.find(s => !s.leaving && !s.follows && !s.goto); if (s) this.leave(s); }
        // Someone pulling a child on a sled, now and then, after dark.
        if (cfg.sled && !this.sled && m.light.dark > 0.3 && (seed ? this.random() < 0.6 : this.random() < dt / 90) && !(m.mid && m.mid.still > 0.2)) this.addSled(seed);
    }
    addSkater(seed, target) {
        const { L, cam } = this, k = this.random() < 0.16 ? this.rr(0.58, 0.72) : this.rr(0.94, 1.06);
        const modes = ['rink', 'rink', 'trail', 'trail', 'free', 'free'], mode = target ? 'goto' : this.pick(modes);
        const s = { x: 0, d: 0, a: 0, v: this.rr(3, 5.2) * (k < 0.9 ? 0.72 : 1), ph: this.random(), k, mode, want: this.rr(0.5, 0.85), turn: this.random() < 0.7 ? 1 : -1, look: this.dress(k), fade: seed ? 1 : 0, L: [0.3, 0.3, 0.4, 0], lt: 0,
            arms: k < 0.9 ? 'balance' : this.pick(['swing', 'swing', 'behind', 'behind', 'pockets']), blades: [null, null], trailDir: 1, ts: 0, goto: target || null, speed: 0, w: 0, held: false, coast: 0, roll: 0, pk: 1, rest: 0, wp: null, wpAge: 0 };
        s.speed = s.v * this.rr(0.8, 1);
        if (seed) {
            if (mode === 'rink') { const R = L.rink, t = this.rr(0, 6.28), r = this.rr(0.3, 0.85); s.x = R.x + Math.cos(t) * R.rx * r; s.d = R.d + Math.sin(t) * R.rd * r; s.a = t + s.turn * Math.PI / 2; }
            else if (mode === 'trail') { s.ts = this.rr(4, L.trail.length - 6); s.trailDir = this.random() < 0.5 ? 1 : -1; const p = L.trail.at(s.ts); s.x = p.x; s.d = p.d; s.a = p.heading + (s.trailDir < 0 ? Math.PI : 0); }
            else { for (let i = 0; i < 40; i++) { const d = L.bankD + 3 + this.random() ** 1.5 * 90, x = cam.at(this.rr(0.08, 0.92), d / cam.zm); if (!L.onLand(x, d, 3)) { s.x = x; s.d = d; break; } } s.a = this.rr(0, 6.28); }
            if (!s.d) { s.x = L.rink.x; s.d = L.rink.d; s.mode = 'rink'; }
        } else {
            // In from the side, or out from the bank onto the ice.
            const fromBank = this.random() < 0.35, d = fromBank ? L.bankD + 0.5 : L.bankD + 6 + this.random() ** 1.4 * 60, side = this.random() < 0.5 ? -1 : 1;
            s.d = d; s.x = fromBank ? cam.at(this.rr(0.25, 0.75), d / cam.zm) : side * (cam.half(d / cam.zm) + 2.5);
            if (L.onLand(s.x, s.d, 0.5)) { s.d = L.bankD + 8; s.x = side * (cam.half(s.d / cam.zm) + 2.5); }
            s.a = fromBank ? Math.PI / 2 + this.rr(-0.4, 0.4) : side < 0 ? this.rr(-0.3, 0.5) : Math.PI - this.rr(-0.3, 0.5);
        }
        this.skaters.push(s);
        // A couple: someone to hold hands with.
        if (this.m.config.couples && k > 0.9 && !target && this.random() < 0.3) {
            const f = { ...s, look: this.dress(1), wp: null, k: this.rr(0.94, 1.04), follows: s, arms: 'hold', holdSide: -1, blades: [null, null], L: s.L.slice() };
            s.arms = 'hold'; s.holdSide = 1; s.partner = f;
            this.skaters.push(f);
        }
        return s;
    }
    addSled(seed) {
        const { L, cam } = this, d = L.bankD + this.rr(5, 14), dir = this.random() < 0.5 ? 1 : -1, x = seed ? cam.at(this.rr(0.2, 0.8), d / cam.zm) : -dir * (cam.half(d / cam.zm) + 3);
        this.sled = { x, d, a: dir > 0 ? 0 : Math.PI, dir, v: 1.05, ph: 0, look: this.dress(1), child: this.dress(0.6), sx: x - dir * 2.4, sd: d, L: [0.3, 0.3, 0.4, 0], lt: 0, fade: seed ? 1 : 0, blades: [null, null], wob: this.rr(0, 6) };
    }
    leave(s) { s.leaving = true; s.leaveSide = s.x < 0 ? -1 : 1; if (s.partner) s.partner.leaving = true; }
    send(x, d) {
        // A tap on open ice: somebody skates out to it.
        const s = this.addSkater(false, { x, d });
        s.v = 4.6; s.fade = 0;
        return s;
    }

    // ---- Per frame: moving ---------------------------------------------------------------------
    update(dt) {
        const m = this.m;
        this.populate(dt, false);
        for (const s of this.skaters) if (!s.follows) this.steer(s, dt);
        for (const s of this.skaters) if (s.spin) this.spin(s, dt);
        for (let i = this.skaters.length - 1; i >= 0; i--) {
            const s = this.skaters[i];
            if (s.follows) continue;
            if (s.leaving && s.fade <= 0 && (Math.abs(s.x) > this.cam.half(s.d / this.cam.zm) + 1.5 || s.mode !== 'gone')) {
                this.skaters.splice(i, 1);
                if (s.partner) { const j = this.skaters.indexOf(s.partner); if (j >= 0) this.skaters.splice(j, 1); }
            }
        }
        for (const s of this.skaters) if (s.follows) this.follow(s);
        if (this.sled) this.moveSled(dt);
        // The scratches fade, slowly: a share every so often (canvas alpha is coarse).
        if ((this.fadeAt += dt) > 12) {
            this.fadeAt = 0;
            const g = this.sc; g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.03; g.fillStyle = '#000'; g.fillRect(0, 0, this.scratch.width, this.scratch.height); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
            this.scratchDirty = true;
        }
        for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i]; p.t += dt; if (p.t > 2.5) this.puffs.splice(i, 1); }
    }

    // Where they mean to go and how fast; IceLogic.glide moves them: momentum, arcs, pushes and glides.
    steer(s, dt) {
        const { L, cam } = this, m = this.m, still = m.mid ? m.mid.still : 0;
        const z = s.d / cam.zm, half = cam.half(z);
        let target = null, pace = s.v;
        if (s.leaving) {
            s.fade = Math.max(0, s.fade - dt * 0.6 * (Math.abs(s.x) > half ? 3 : 0.25));
            target = { x: (s.leaveSide || 1) * (half + 6), d: s.d + 4 };
        } else s.fade = Math.min(1, s.fade + dt * 0.8);
        if (!target && s.mode === 'goto') {
            target = s.goto;
            const r = Math.hypot(s.x - target.x, s.d - target.d);
            // Coasting in to the spot, then off again wherever.
            pace *= Math.max(0.4, Math.min(1, r / 8));
            if (r < 2.5) { s.mode = 'free'; s.goto = null; target = null; }
        }
        let want = s.a;
        if (target) want = Math.atan2(target.d - s.d, target.x - s.x);
        else if (s.mode === 'rink') {
            // Laps: the heading that circles at this spot (Village's pond skating), steered toward, not taken.
            const R = L.rink, e = { cx: R.x, cy: R.d, rx: R.rx, ry: R.rd };
            want = VillageLogic.pondR(e, s.x, s.d) > 1.6 ? Math.atan2(R.d - s.d, R.x - s.x) : VillageLogic.skate(e, s.x, s.d, s.a, s.want, s.turn, 1, 50);
            if (this.random() < dt / 70) s.mode = this.pick(['trail', 'free']);
        } else if (s.mode === 'trail') {
            const T = L.trail;
            // Back onto the trail if off it; along it, keeping to the right.
            const ahead = T.at(s.ts + s.trailDir * 6), off = 0.9 * s.trailDir;
            const tx = ahead.x + ahead.ny * off, td = ahead.d - ahead.nx * off;
            want = Math.atan2(td - s.d, tx - s.x);
            // How far along: wherever we are nearest, near where we were.
            let best = s.ts, bd = Infinity;
            for (let q = s.ts - 3; q <= s.ts + 6; q += 0.5) { const r = T.at(q), e = Math.hypot(r.x - s.x, r.d - s.d); if (e < bd) { bd = e; best = q; } }
            s.ts = Math.max(0, Math.min(T.length, best));
            // At either end, round in a wide loop (the turning circle sees to it) and back.
            if (s.trailDir > 0 && s.ts > T.length - 8) s.trailDir = -1;
            if (s.trailDir < 0 && s.ts < 4) { s.trailDir = 1; if (this.random() < 0.5) s.mode = this.pick(['rink', 'free']); }
        } else {
            // Free: from one spot on the open ice to the next, picking the next before reaching this one.
            s.wpAge += dt;
            if (!s.wp || Math.hypot(s.wp.x - s.x, s.wp.d - s.d) < 6) this.waypoint(s);
            const ax = s.x + Math.cos(s.a) * 7, ad = s.d + Math.sin(s.a) * 7;
            if (s.wpAge > 2.5 && (L.onLand(ax, ad, 2) || !L.inView(ax, ad, -2) || ad > 150)) this.waypoint(s, true);
            want = Math.atan2(s.wp.d - s.d, s.wp.x - s.x);
            if (this.random() < dt / 50) { s.mode = this.pick(['rink', 'trail']); s.wp = null; }
        }
        // Room for the lanterns, each other and the bank: nudges added to the way they want to go, each
        // growing with nearness and passing on the side they are already turning toward, so a dodge
        // never flips from one side to the other.
        let wx = Math.cos(want), wd = Math.sin(want);
        const ca = Math.cos(s.a), sa = Math.sin(s.a), bias = 0.25 * Math.sign(s.w);
        const dodge = (dx, dd, r, R, k) => {
            const ahead = (dx * ca + dd * sa) / r;
            if (ahead <= 0) return 0;
            const f = k * (1 - r / R) ** 2 * Math.min(1, ahead * 2), side = (-dx * sa + dd * ca) < bias ? 1 : -1;
            wx -= side * f * sa; wd += side * f * ca;
            return f;
        };
        for (const l of L.lanterns) {
            const dx = l.x - s.x, dd = l.d - s.d;
            if (Math.abs(dx) > 3.5 || Math.abs(dd) > 3.5) continue;
            const r = Math.hypot(dx, dd);
            if (r < 3.5 && r > 0.01) dodge(dx, dd, r, 3.5, 1.6);
        }
        let slow = 1;
        for (const o of this.skaters) {
            if (o === s || o.follows === s || s.follows === o || o.fade < 0.05) continue;
            const dx = o.x - s.x, dd = o.d - s.d;
            if (Math.abs(dx) > 2.8 || Math.abs(dd) > 2.8) continue;
            const r = Math.hypot(dx, dd);
            if (r > 2.8 || r < 0.01) continue;
            const push = 0.7 * (1 - r / 2.8) ** 2;
            wx -= dx / r * push; wd -= dd / r * push;
            if (dodge(dx, dd, r, 2.8, 1.1) > 0.2) slow = Math.min(slow, 0.7 + 0.3 * r / 2.8);
        }
        const bank = s.d - L.bankD;
        if (bank < 4 && !s.leaving) wd += 2.2 * (1 - Math.max(0, bank) / 4) ** 2;
        // The move itself by the frame's time, cut into steps no longer than a 60th of a second: the same
        // arcs at 10 fps as at 120, and every frame moves them (a fixed step would move them on some
        // frames and not others at 120 Hz, a stutter).
        const n = Math.ceil(dt / IceCast.STEP - 1e-6), go = { want: Math.atan2(wd, wx), pace: pace * slow * (1 - still) };
        for (let i = 0; i < n; i++) IceLogic.glide(s, go, dt / n, this.random);
        if (s.d < L.bankD + 0.3 && !s.leaving) s.d = L.bankD + 0.3;
        s.standing = s.rest > 0.5;
    }
    // The next spot on the open ice, on the lake and in the picture, a good way off (nearer the
    // middle when turning `back` from an edge).
    waypoint(s, back) {
        const { L, cam } = this;
        s.wpAge = 0;
        for (let i = 0; i < 24; i++) {
            const d = L.bankD + 4 + this.random() ** 1.3 * (back ? 45 : 75), x = cam.at(back ? this.rr(0.3, 0.7) : this.rr(0.1, 0.9), d / cam.zm);
            if (!L.onLand(x, d, 3) && Math.hypot(x - s.x, d - s.d) > 10) { s.wp = { x, d }; return; }
        }
        s.wp = { x: cam.at(0.5, 40 / cam.zm), d: 40 };
    }
    // A tap's spin: one turn of the body where they glide, easing in and out; their line stays.
    spin(s, dt) {
        s.spinT += dt;
        const t = Math.min(1, s.spinT / 1.4);
        s.yaw = s.spin * IceLogic.ease(t);
        if (t >= 1) { s.spin = 0; s.yaw = 0; }
    }
    follow(s) {
        const p = s.follows;
        s.a = p.a; s.ph = (p.ph + 0.02) % 1; s.speed = p.speed; s.standing = p.standing; s.fade = p.fade; s.leaving = p.leaving;
        s.w = p.w; s.roll = p.roll; s.pk = p.pk; s.rest = p.rest; s.held = p.held;
        s.x = p.x - Math.sin(p.a) * 0.72; s.d = p.d + Math.cos(p.a) * 0.72;
    }
    moveSled(dt) {
        const S = this.sled, still = this.m.mid ? this.m.mid.still : 0, cam = this.cam, half = cam.half(S.d / cam.zm);
        const v = S.v * (1 - still);
        S.x += Math.cos(S.a) * v * dt; S.d += Math.sin(S.a) * v * dt;
        S.ph = (S.ph + dt * v / (2 * 0.5)) % 1;
        S.moving = v > 0.1;
        // The sled follows on its rope.
        const dx = S.x - S.sx, dd = S.d - S.sd, r = Math.hypot(dx, dd);
        if (r > 2.3) { S.sx += dx / r * (r - 2.3); S.sd += dd / r * (r - 2.3); }
        S.fade = Math.min(1, S.fade + dt * 0.7);
        if ((S.dir > 0 && S.x > half + 4) || (S.dir < 0 && S.x < -half - 4)) this.sled = null;
    }

    // ---- Per frame: drawing ----------------------------------------------------------------------
    // The light on a figure, a few times a second.
    relight(a, dt, y = 1) {
        if ((a.lt -= dt) > 0) return;
        a.lt = 0.2 + this.random() * 0.1;
        const l = this.m.light, z = a.d / this.cam.zm;
        this.T.lightAt(l, a.x, z, y, a.L);
        a.air = Math.max(0, 1 - Math.exp(-(z - 1) / IceLantern.AIR)) * 0.85;
        a.hz = l.haze0;
        a.tones = null;
    }
    tone(a, c, k = 1) {
        const L = a.L, t = a.air || 0, h = a.hz || [0, 0, 0];
        return `rgb(${(Math.min(1, c[0] * L[0] * k) * (1 - t) + h[0] * t) * 255 | 0},${(Math.min(1, c[1] * L[1] * k) * (1 - t) + h[1] * t) * 255 | 0},${(Math.min(1, c[2] * L[2] * k) * (1 - t) + h[2] * t) * 255 | 0})`;
    }
    tint(a, key, c, k = 1) { const t = (a.tones ||= {}); return t[key] ||= this.tone(a, c, k); }

    // A body on the screen: each joint through the camera, turned to the heading.
    project(p, x, d, a, mirror) {
        const cam = this.cam, ca = Math.cos(a), sa = Math.sin(a), out = {};
        const pr = j => { const X = x + j[0] * ca - j[2] * sa, D = d + j[0] * sa + j[2] * ca, q = cam.pd(X, mirror ? -j[1] : j[1], Math.max(0.5, D)); q.push(D); return q; };
        for (const key of ['pelvis', 'chest', 'neck', 'head']) out[key] = pr(p[key]);
        for (const key of ['hips', 'knees', 'ankles', 'feet', 'sh', 'elbows', 'hands']) out[key] = p[key].map(pr);
        out.blades = p.blades.map(b => b.map(pr));
        return out;
    }
    // Draw a figure. `a` the actor (its light), `q` the projected joints, `s` pixels per metre there.
    figure(ctx, a, q, s, p, look, mirror) {
        const T = (key, c, k) => mirror ? this.tone(a, c, (k || 1) * 0.55) : this.tint(a, key, c, k);
        // A limb: a soft edge first (a wider, fainter stroke), then the limb, so it sits in the paint.
        const soft = s > 30 && !mirror, ga = ctx.globalAlpha;
        const seg = (A, B, w, col) => {
            const lw = Math.max(0.7, w * s);
            ctx.strokeStyle = col;
            if (soft) { ctx.globalAlpha = ga * 0.3; ctx.lineWidth = lw * 1.35; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.globalAlpha = ga; }
            ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
            if (soft && lw > 2.5) {
                const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, ox = -dy / L * lw * 0.24, oy = dx / L * lw * 0.24;
                ctx.strokeStyle = 'rgba(205,216,245,0.16)'; ctx.lineWidth = lw * 0.3;
                ctx.beginPath(); ctx.moveTo(A[0] + ox + dx * 0.1, A[1] + oy + dy * 0.1); ctx.lineTo(B[0] + ox - dx * 0.12, B[1] + oy - dy * 0.12); ctx.stroke();
            }
        };
        const k = p.k, near = q.hips[0][2] < q.hips[1][2] ? 0 : 1, far = 1 - near;
        const legs = i => {
            seg(q.hips[i], q.knees[i], 0.14 * k, T('legs' + (i === near ? 'n' : 'f'), look.legs, i === near ? 1 : 0.8));
            seg(q.knees[i], q.ankles[i], 0.105 * k, T('legs' + (i === near ? 'n' : 'f'), look.legs, i === near ? 1 : 0.8));
            const bootCol = T('boot', [0.08, 0.07, 0.07]);
            seg(q.ankles[i], q.feet[i], 0.1 * k, bootCol);
            const b = q.blades[i];
            seg(b[0], b[1], 0.05 * k, bootCol);
            ctx.strokeStyle = mirror ? 'rgba(160,170,190,0.35)' : this.tint(a, 'blade', [0.85, 0.88, 0.95], 1.2); ctx.lineWidth = Math.max(0.5, 0.018 * s);
            ctx.beginPath(); ctx.moveTo(b[0][0], b[0][1] + (mirror ? -1 : 1) * 0.03 * s * k); ctx.lineTo(b[1][0], b[1][1] + (mirror ? -1 : 1) * 0.03 * s * k); ctx.stroke();
        };
        const arm = i => {
            const col = T('coat' + (i === near ? 'n' : 'f'), look.coat, i === near ? 1 : 0.78);
            seg(q.sh[i], q.elbows[i], 0.1 * k, col);
            seg(q.elbows[i], q.hands[i], 0.08 * k, col);
            ctx.fillStyle = T('mitt', look.mitts); ctx.beginPath(); ctx.arc(q.hands[i][0], q.hands[i][1], Math.max(0.6, 0.05 * k * s), 0, 6.2832); ctx.fill();
        };
        const torso = () => {
            const P = q.pelvis, N = q.neck, dx = N[0] - P[0], dy = N[1] - P[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
            const spread = (A, B) => Math.abs((A[0] - B[0]) * nx + (A[1] - B[1]) * ny) / 2;
            const ws = Math.max(0.13 * k * s, spread(q.sh[0], q.sh[1]) + 0.05 * k * s), wh = Math.max(0.12 * k * s, spread(q.hips[0], q.hips[1]) + 0.06 * k * s);
            const hemL = (look.long ? 0.42 : 0.16) * k * s, ux = -dx / L, uy = -dy / L, hx = P[0] + ux * hemL, hy = P[1] + uy * hemL, flare = look.long ? 1.32 : 1.08;
            // Shoulders, a waist, the coat's skirt flaring to its hem; lighter at the shoulders, falling into shade at the hem.
            const W0 = [(q.chest[0] + P[0]) / 2, (q.chest[1] + P[1]) / 2], wa = wh * 0.84;
            const fill = mirror ? T('coat', look.coat) : (() => { const gr = ctx.createLinearGradient(N[0], N[1], hx, hy); gr.addColorStop(0, T('coatHi', look.coat, 1.18)); gr.addColorStop(1, T('coatLo', look.coat, 0.66)); return gr; })();
            const body = () => {
                ctx.beginPath();
                ctx.moveTo(N[0] + nx * ws * 0.55, N[1] + ny * ws * 0.55);
                ctx.quadraticCurveTo(q.chest[0] + nx * ws * 1.1, q.chest[1] + ny * ws * 1.1, W0[0] + nx * wa, W0[1] + ny * wa);
                ctx.quadraticCurveTo(P[0] + nx * wh * 0.95, P[1] + ny * wh * 0.95, hx + nx * wh * flare, hy + ny * wh * flare);
                ctx.quadraticCurveTo(hx, hy + uy * 0.03 * s, hx - nx * wh * flare, hy - ny * wh * flare);
                ctx.quadraticCurveTo(P[0] - nx * wh * 0.95, P[1] - ny * wh * 0.95, W0[0] - nx * wa, W0[1] - ny * wa);
                ctx.quadraticCurveTo(q.chest[0] - nx * ws * 1.1, q.chest[1] - ny * ws * 1.1, N[0] - nx * ws * 0.55, N[1] - ny * ws * 0.55);
                ctx.closePath();
            };
            ctx.fillStyle = fill;
            if (soft) { body(); ctx.globalAlpha = ga * 0.35; ctx.strokeStyle = T('coat', look.coat); ctx.lineWidth = 0.05 * s; ctx.stroke(); ctx.globalAlpha = ga; }
            body(); ctx.fill();
            if (soft) {
                const B = a.brush ||= Array.from({ length: 32 }, () => this.random()), lw = Math.max(1, 0.032 * k * s);
                const stroke = (x0, y0, x1, y1, col, al, w) => { ctx.globalAlpha = ga * al; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) * 0.08, (y0 + y1) / 2 - (x1 - x0) * 0.08, x1, y1); ctx.stroke(); };
                ctx.save(); body(); ctx.clip();
                // Dabs across the body, a little lighter and darker than the coat, as a brush leaves them.
                for (let i = 0; i < 9; i++) {
                    const t = B[i], v = (B[i + 9] - 0.5) * 1.6, cx = N[0] + (hx - N[0]) * t + nx * ws * v * 0.8, cy = N[1] + (hy - N[1]) * t + ny * ws * v * 0.8;
                    stroke(cx - nx * lw * 2.5, cy - ny * lw * 2.5 - lw, cx + nx * lw * 2.5, cy + ny * lw * 2.5 + lw, T(B[i + 18] > 0.5 ? 'coatHi' : 'coatLo', look.coat, B[i + 18] > 0.5 ? 1.18 : 0.66), 0.45, lw * 1.5);
                }
                // Folds: from the waist down to the hem, in shade, with light on their ridges.
                for (let i = 0; i < 5; i++) {
                    const tt = ((i + 0.5) / 5) * 2 - 1 + (B[i + 27] - 0.5) * 0.25;
                    const x0 = W0[0] + nx * wa * tt * 0.7, y0 = W0[1] + ny * wa * tt * 0.7, x1 = hx + nx * wh * flare * tt * 1.02 + ux * lw, y1 = hy + ny * wh * flare * tt * 1.02 + uy * lw;
                    stroke(x0, y0, x1, y1, T('coatLo', look.coat, 0.66), 0.6, lw * (0.7 + B[i] * 0.6));
                    stroke(x0 + nx * lw * 1.4, y0 + ny * lw * 1.4, x1 + nx * lw * 1.6, y1 + ny * lw * 1.6, T('coatHi', look.coat, 1.18), 0.32, lw * 0.6);
                }
                // A crease at the waist where it is belted or bent.
                stroke(W0[0] - nx * wa, W0[1] - ny * wa, W0[0] + nx * wa, W0[1] + ny * wa, T('coatLo', look.coat, 0.66), 0.5, lw * 0.8);
                // Light along the tops of the shoulders.
                stroke(N[0] - nx * ws * 0.9 - ux * lw, N[1] - ny * ws * 0.9 - uy * lw, N[0] + nx * ws * 0.9 - ux * lw, N[1] + ny * ws * 0.9 - uy * lw, T('coatHi', look.coat, 1.35), 0.55, lw * 2);
                ctx.restore();
                ctx.globalAlpha = ga;
                // The moon down the flank away from the lanterns.
                const cool = a.L[3] ? -Math.sign(a.L[3]) * (nx >= 0 ? 1 : -1) : -1, md = this.m.light.dark;
                ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(150,170,225,${0.22 * md})`; ctx.lineWidth = Math.max(0.6, 0.03 * k * s);
                ctx.beginPath(); ctx.moveTo(N[0] + cool * nx * ws * 0.7, N[1] + cool * ny * ws * 0.7); ctx.quadraticCurveTo(q.chest[0] + cool * nx * ws * 1.05, q.chest[1] + cool * ny * ws * 1.05, W0[0] + cool * nx * wa, W0[1] + cool * ny * wa); ctx.stroke();
                ctx.globalCompositeOperation = 'source-over';
            }
            // The warm side: whichever way the nearest lit lantern is.
            if (!mirror && a.L[3] && Math.abs(a.L[3]) > 0.02) {
                const side = Math.sign(a.L[3]) * (nx >= 0 ? 1 : -1), r = Math.min(0.5, Math.abs(a.L[3]) * 0.6);
                ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,150,70,${r})`; ctx.lineWidth = Math.max(0.6, 0.04 * k * s);
                ctx.beginPath(); ctx.moveTo(N[0] + side * nx * ws * 0.75, N[1] + side * ny * ws * 0.75); ctx.quadraticCurveTo(q.chest[0] + side * nx * ws, q.chest[1] + side * ny * ws, hx + side * nx * wh * flare * 0.95, hy + side * ny * wh * flare * 0.95); ctx.stroke();
                ctx.globalCompositeOperation = 'source-over';
            }
            // A scarf, its ends flying behind.
            ctx.strokeStyle = T('scarf', look.scarf); ctx.lineWidth = Math.max(0.7, 0.07 * k * s);
            ctx.beginPath(); ctx.moveTo(N[0] - nx * ws * 0.6, N[1] - ny * ws * 0.6 + 0.02 * s); ctx.lineTo(N[0] + nx * ws * 0.6, N[1] + ny * ws * 0.6 + 0.02 * s); ctx.stroke();
            if (a.tail) { ctx.lineWidth = Math.max(0.6, 0.055 * k * s); ctx.beginPath(); ctx.moveTo(N[0], N[1] + 0.03 * s); ctx.quadraticCurveTo(N[0] + a.tail[0] * 0.5, N[1] + 0.08 * s, N[0] + a.tail[0], N[1] + a.tail[1]); ctx.stroke(); }
        };
        const head = () => {
            const H = q.head, r = Math.max(0.9, p.headR * s), facing = a.facing ?? 0;
            ctx.fillStyle = T('skin', look.skin, 0.95); ctx.beginPath(); ctx.ellipse(H[0], H[1], r * 0.86, r, 0, 0, 6.2832); ctx.fill();
            // Hair or the back of a hat, where we see the back of the head.
            // (Grown in as they turn away, so nothing pops.)
            const back = IceLogic.smooth(0.3, 0.05, facing);
            if (back > 0) { ctx.globalAlpha = ga * back; ctx.fillStyle = T('hat', look.hat); ctx.beginPath(); ctx.ellipse(H[0] - (a.side || 0) * r * 0.2, H[1], r * 0.88, r * (0.7 + 0.32 * IceLogic.smooth(0, -0.5, facing)), 0, 0, 6.2832); ctx.fill(); ctx.globalAlpha = ga; }
            ctx.fillStyle = T('hat', look.hat);
            ctx.beginPath();
            if (look.fur) { ctx.rect(H[0] - r * 1.0, H[1] - r * 1.45, r * 2.0, r * 0.95); }
            else { ctx.ellipse(H[0], H[1] - r * 0.35, r * 0.98, r * 0.92, 0, Math.PI, 0); ctx.closePath(); }
            ctx.fill();
            if (!look.fur) { ctx.fillStyle = T('scarf', look.scarf); ctx.fillRect(H[0] - r * 0.98, H[1] - r * 0.5, r * 1.96, r * 0.32); }
            if (look.bobble && !look.fur) { ctx.fillStyle = T('scarf', look.scarf, 1.1); ctx.beginPath(); ctx.arc(H[0] - (a.side || 0) * r * 0.2, H[1] - r * 1.32, r * 0.34, 0, 6.2832); ctx.fill(); }
        };
        // Far to near: the far leg and arm, the body, the head, the near leg and arm.
        const away = a.facing < -0.2;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        legs(far); arm(far);
        if (away) { arm(near); }
        torso();
        legs(near);
        head();
        if (!away) arm(near);
    }

    // One skater (or a puller, or the lamplighter): their reflection first, if asked, then them.
    drawActor(ctx, a, kind, o = {}) {
        const cam = this.cam, z = a.d / cam.zm, s = cam.sc(z);
        if (!o.reflection) this.relight(a, 1 / 30, 1);
        let p;
        if (kind === 'skate') {
            // Pushing, leaning forward into it; gliding, a little taller; into a turn, tipped over the blades;
            // slowing to a stand, eased into standing.
            const r = a.rest || 0, go = r < 1 ? IceLogic.pose('skate', a.ph, { arms: a.arms, k: a.k, holdSide: a.holdSide, roll: a.roll, lean: ((a.pk ?? 1) - 1) * 0.14 }) : null;
            p = r > 0.01 ? IceLogic.blend(go, IceLogic.pose('stand', a.ph, { arms: a.arms === 'swing' || a.arms === 'balance' ? 'pockets' : a.arms, k: a.k, holdSide: a.holdSide }), r) : go;
        }
        else if (kind === 'walk') p = IceLogic.pose(a.moving === false ? 'stand' : 'walk', a.ph, { arms: o.arms || 'swing', k: 1 });
        else p = IceLogic.pose('stoop', a.ph, { arms: 'taper', bend: a.bend, k: 1 });
        // Which way they face us: -1 away, +1 toward; and which side is lit.
        const h = a.a + (a.yaw || 0);
        a.facing = -Math.sin(h); a.side = Math.cos(h);
        a.tail = [-Math.cos(h) * 0.38 * s * (a.speed ?? 1) / 4, (0.02 - Math.sin(h) * 0.04) * s];
        const q = this.project(p, a.x, a.d, h, !!o.reflection);
        ctx.globalAlpha = (o.alpha ?? 1) * (a.fade ?? 1);
        this.figure(ctx, a, q, s, p, a.look, !!o.reflection);
        ctx.globalAlpha = 1;
        // The blades' lines in the ice.
        if (!o.reflection && kind === 'skate' && this.m.config.scratches && !a.standing) this.cut(a, q, p, s);
        const ys = q.head[1] - p.headR * s * 2.6, yb = Math.max(q.feet[0][1], q.feet[1][1]) + 2;
        return o.reflection ? [q.pelvis[0] - 1.1 * s, Math.min(q.feet[0][1], q.feet[1][1]) - 2, 2.2 * s, (q.head[1] - q.feet[0][1]) + p.headR * s * 3] : [q.pelvis[0] - 1.1 * s, ys, 2.2 * s, yb - ys];
    }
    cut(a, q, p, s) {
        const g = this.sc;
        for (const i of [0, 1]) {
            if (!p.onIce[i]) { a.blades[i] = null; continue; }
            const b = q.blades[i], x = (b[0][0] + b[1][0]) / 2, y = (b[0][1] + b[1][1]) / 2, last = a.blades[i];
            if (last && Math.hypot(x - last[0], y - last[1]) < 40 * this.cam.u) {
                g.strokeStyle = 'rgba(255,255,255,0.42)'; g.lineWidth = Math.max(0.5, 0.012 * s); g.lineCap = 'round';
                g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke();
                this.scratchDirty = true;
            }
            a.blades[i] = [x, y];
        }
    }

    // A sled, its runners and its rider: a child sitting up, mittens on the rope.
    drawSled(ctx, S, mirror) {
        const cam = this.cam, z = S.sd / cam.zm, s = cam.sc(z), a = Math.atan2(S.d - S.sd, S.x - S.sx), ca = Math.cos(a), sa = Math.sin(a);
        const P = (bx, by, bz) => cam.pd(S.sx + bx * ca - bz * sa, mirror ? -by : by, S.sd + bx * sa + bz * ca);
        if (!mirror) { this.relight(S, 1 / 30, 0.5); S.childTones = null; }
        const col = (c, k = 1) => this.tone(S, c, mirror ? k * 0.55 : k);
        ctx.lineCap = 'round';
        // Runners and slats.
        for (const side of [-0.22, 0.22]) {
            const a0 = P(-0.55, 0.04, side), a1 = P(0.55, 0.04, side), tip = P(0.72, 0.18, side);
            ctx.strokeStyle = col([0.2, 0.16, 0.13]); ctx.lineWidth = Math.max(0.6, 0.04 * s);
            ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.quadraticCurveTo(tip[0], a1[1], tip[0], tip[1]); ctx.stroke();
        }
        const deck = [P(-0.55, 0.16, -0.26), P(0.5, 0.16, -0.26), P(0.5, 0.16, 0.26), P(-0.55, 0.16, 0.26)];
        ctx.fillStyle = col([0.46, 0.3, 0.17]); ctx.beginPath(); ctx.moveTo(deck[0][0], deck[0][1]); for (const p of deck) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fill();
        // The child: sitting, legs out in front, mittens on the rope, a big hat.
        const ch = S.child, hip = P(-0.25, 0.22, 0), knee = P(0.18, 0.3, 0), foot = P(0.4, 0.2, 0), chest = P(-0.2, 0.62, 0), hd = P(-0.17, 0.82, 0);
        ctx.strokeStyle = col(ch.legs); ctx.lineWidth = Math.max(0.7, 0.13 * s); ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(knee[0], knee[1]); ctx.lineTo(foot[0], foot[1]); ctx.stroke();
        ctx.strokeStyle = col(ch.coat); ctx.lineWidth = Math.max(0.8, 0.28 * s); ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(chest[0], chest[1]); ctx.stroke();
        const hand = P(0.15, 0.42, 0); ctx.lineWidth = Math.max(0.6, 0.09 * s); ctx.beginPath(); ctx.moveTo(chest[0], chest[1]); ctx.lineTo(hand[0], hand[1]); ctx.stroke();
        ctx.fillStyle = col(ch.skin, 0.95); ctx.beginPath(); ctx.arc(hd[0], hd[1], Math.max(0.8, 0.1 * s), 0, 6.2832); ctx.fill();
        ctx.fillStyle = col(ch.hat); ctx.beginPath(); ctx.ellipse(hd[0], hd[1] - 0.04 * s, 0.11 * s, 0.1 * s, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(hd[0], hd[1] - 0.16 * s, Math.max(0.5, 0.04 * s), 0, 6.2832); ctx.fill();
        return { x0: Math.min(deck[0][0], deck[2][0], hd[0]) - 0.3 * s, y0: hd[1] - 0.25 * s, x1: Math.max(deck[1][0], deck[3][0]) + 0.4 * s, y1: Math.max(deck[0][1], deck[2][1]) + 2 };
    }

    // Put a lantern back over anything drawn behind it.
    restore(ctx, o) {
        const m = this.m, T = this.T, ps = T.ps, [x0, y0, x1, y1] = o.box, w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
        if (w < 2 || h < 2) return;
        const dpr = m.dpr, sw = Math.ceil(w * dpr), sh = Math.ceil(h * dpr), c = this.tmp, g = this.tc;
        if (c.width < sw || c.height < sh) { c.width = Math.max(c.width, sw); c.height = Math.max(c.height, sh); }
        g.globalCompositeOperation = 'copy'; g.drawImage(T.lit, x0 * ps, y0 * ps, w * ps, h * ps, 0, 0, sw, sh);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(o.mask, 0, 0, sw, sh);
        ctx.drawImage(c, 0, 0, sw, sh, x0, y0, w, h);
    }

    // The lit scratches: the canvas of lines, coloured by the painting's light there.
    drawScratches(ctx, now) {
        if (!this.m.config.scratches) return;
        const T = this.T, m = this.m;
        if (this.scratchDirty && now - this.scratchAt > 260) {
            this.scratchAt = now; this.scratchDirty = false;
            const g = this.slc, w = this.scratchLit.width, h = this.scratchLit.height;
            g.globalCompositeOperation = 'copy'; g.drawImage(T.lc, 0, 0, T.lc.width, T.lc.height, 0, 0, w, h);
            g.globalCompositeOperation = 'destination-in'; g.drawImage(this.scratch, 0, 0, w, h);
            g.globalCompositeOperation = 'source-over';
        }
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75;
        ctx.drawImage(this.scratchLit, 0, 0, m.W, m.H);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    draw(ctx, t) {
        const m = this.m, cam = this.cam, L = this.L, fx = m.fx, dark = m.light.dark, refl = fx.reflections;
        // Lantern states: their group's level, their flicker.
        for (const o of this.lanternOcc) {
            const g = o.l.group, lv = g ? g.level : 0, ph = o.l.phase * 50;
            o.level = lv;
            o.flick = 0.86 + 0.07 * Math.sin(t * 7.3 + ph) + 0.05 * Math.sin(t * 17.9 + ph * 1.7) + 0.03 * Math.sin(t * 31 + ph * 0.3) - (Math.sin(t * 0.7 + ph) > 0.96 ? 0.12 : 0);
            o.flare = Math.max(g?.flare || 0, 0);
            o.drawnOver = false;
        }
        const drawn = [];
        this.drawGloss(ctx, t, refl);
        // On the ice: reflections of the flames, then of the figures.
        ctx.globalCompositeOperation = 'lighter';
        if (refl > 0.02) for (const o of this.lanternOcc) {
            if (o.level < 0.02) continue;
            const sp = o.l.spot, bare = this.bareAt(sp.x, sp.y + 2);
            if (bare < 0.05) continue;
            const w = Math.max(3, sp.half * 1.6), len = Math.max(10, sp.s * 1.6 + 30 * cam.u * Math.min(1, sp.s / 40));
            ctx.globalAlpha = Math.min(1, o.level * (0.55 + 0.6 * o.flare) * o.flick * bare * refl * 0.7);
            ctx.drawImage(this.streak, sp.x - w / 2, sp.y - 1, w, len);
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        const actors = [];
        for (const s of this.skaters) if (s.fade > 0.01) actors.push({ kind: 'skate', a: s, d: s.d });
        if (this.sled) actors.push({ kind: 'puller', a: this.sled, d: this.sled.d }, { kind: 'sled', a: this.sled, d: this.sled.sd });
        if (m.lighterNow && m.lighterNow.state !== 'done') actors.push({ kind: 'lighter', a: m.lighterFig, d: m.lighterFig.d });
        if (refl > 0.02) for (const it of actors) {
            const a = it.a, sp = cam.pd(a.x, 0, it.kind === 'sled' ? a.sd : a.d), bare = this.bareAt(sp[0], sp[1] + 2);
            if (bare < 0.08) continue;
            const alpha = 0.32 * bare * refl;
            let box;
            if (it.kind === 'sled') { const b = this.drawSled(ctx, a, true); box = [b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0]; }
            else box = this.drawActor(ctx, a, it.kind === 'skate' ? 'skate' : it.kind === 'lighter' ? (a.state === 'stoop' ? 'stoop' : 'walk') : 'walk', { reflection: true, alpha, arms: it.kind === 'puller' ? 'rope' : it.kind === 'lighter' ? 'taper' : undefined });
            drawn.push({ d: it.d, box });
        }
        // Then everything standing, far to near.
        const items = actors.map(it => ({ ...it, actor: true }));
        for (const o of this.lanternOcc) items.push({ kind: 'lantern', o, d: o.d });
        for (const o of this.occ) if (o.kind === 'tree') items.push({ kind: 'tree', o, d: o.d });
        items.sort((p, q) => q.d - p.d);
        for (const it of items) {
            if (it.kind === 'lantern' || it.kind === 'tree') {
                const o = it.o, b = o.box;
                if (drawn.some(r => r.d > o.d && r.box[0] < b[2] && r.box[0] + r.box[2] > b[0] && r.box[1] < b[3] && r.box[1] + r.box[3] > b[1])) this.restore(ctx, o);
                if (it.kind === 'lantern') this.drawLantern(ctx, o, dark);
                continue;
            }
            const a = it.a;
            let box;
            if (it.kind === 'sled') { const b = this.drawSled(ctx, a, false); box = [b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0]; }
            else if (it.kind === 'puller') box = this.drawActor(ctx, a, 'walk', { arms: 'rope' });
            else if (it.kind === 'lighter') { box = this.drawActor(ctx, a, a.state === 'stoop' ? 'stoop' : 'walk', { arms: 'taper' }); this.drawTaper(ctx, a); }
            else box = this.drawActor(ctx, a, 'skate');
            drawn.push({ d: it.d, box });
        }
        // The rope from the puller's hand to the sled.
        if (this.sled) this.drawRope(ctx, this.sled);
        this.drawCandles(ctx, t);
        this.drawWave(ctx);
        // Puffs where a lantern was put out.
        for (const p of this.puffs) { ctx.globalAlpha = (1 - p.t / 2.5) * 0.35; ctx.fillStyle = '#cfd6e6'; ctx.beginPath(); ctx.arc(p.x, p.y - p.t * 14 * cam.u, (3 + p.t * 6) * cam.u * p.k, 0, 6.2832); ctx.fill(); }
        ctx.globalAlpha = 1;
    }

    drawLantern(ctx, o, dark) {
        const sp = o.l.spot, lv = o.level;
        if (lv < 0.01) return;
        const f = o.flick, fl = o.flare, cam = this.cam;
        ctx.globalCompositeOperation = 'lighter';
        // The glow from within, the lantern's own shape.
        if (o.glow) { ctx.globalAlpha = Math.min(1, lv * (0.5 + 0.28 * f + 0.4 * fl) * this.m.bright); ctx.drawImage(o.glow, o.box[0], o.box[1], o.box[2] - o.box[0], o.box[3] - o.box[1]); }
        // The halo in the frosty air round it.
        const hr = Math.max(5 * cam.u, sp.s * (0.85 + 0.5 * fl) + 3 * cam.u);
        ctx.globalAlpha = Math.min(1, lv * (0.26 + 0.12 * f + 0.5 * fl) * (0.6 + 0.4 * dark) * this.m.bright);
        ctx.drawImage(this.halo, sp.x - hr, sp.glow - hr, hr * 2, hr * 2);
        // The flame, seen through the ice: small, bright, alive.
        const fh = Math.max(2.2 * cam.u, sp.s * 0.09) * (0.85 + 0.3 * f), fw = fh * 0.5;
        ctx.globalAlpha = Math.min(1, lv * (0.7 + 0.3 * f));
        if (sp.s > 18) ctx.drawImage(this.flame, sp.x - fw / 2 + Math.sin(this.m.time * 3 + o.l.phase * 9) * fw * 0.08, sp.flame - fh, fw, fh);
        else { const r = Math.max(1.4 * cam.u, sp.s * 0.12); ctx.drawImage(this.core, sp.x - r, sp.flame - r * 1.2, r * 2, r * 2); }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    drawTaper(ctx, a) {
        const cam = this.cam, s = cam.sc(a.d / cam.zm);
        // The taper's tip, ahead of the right hand.
        const ca = Math.cos(a.a), sa = Math.sin(a.a), reach = a.state === 'stoop' ? 0.7 : 0.62, hgt = a.state === 'stoop' ? 0.55 + 0.4 * (1 - a.bend) : 1.55;
        const hand = cam.pd(a.x + ca * 0.36 + sa * 0.2, hgt - 0.2, a.d + sa * 0.36 - ca * 0.2), tip = cam.pd(a.x + ca * reach + sa * 0.2, hgt + (a.state === 'stoop' ? -0.25 : 0.22), a.d + sa * reach - ca * 0.2);
        ctx.strokeStyle = this.tone(a, [0.5, 0.42, 0.3]); ctx.lineWidth = Math.max(0.6, 0.02 * s); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.lineTo(tip[0], tip[1]); ctx.stroke();
        const r = Math.max(4 * cam.u, 0.5 * s), f = 0.85 + 0.15 * Math.sin(this.m.time * 13);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5 * f; ctx.drawImage(this.halo, tip[0] - r, tip[1] - r, r * 2, r * 2);
        const fh = Math.max(3 * cam.u, 0.08 * s); ctx.globalAlpha = 0.95; ctx.drawImage(this.flame, tip[0] - fh * 0.25, tip[1] - fh * 0.9, fh * 0.5, fh);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    drawRope(ctx, S) {
        const cam = this.cam, ca = Math.cos(S.a), sa = Math.sin(S.a);
        const hand = cam.pd(S.x - ca * 0.24 - sa * -0.27, 0.78, S.d - sa * 0.24 + ca * -0.27), sled = cam.pd(S.sx + Math.cos(Math.atan2(S.d - S.sd, S.x - S.sx)) * 0.7, 0.18, S.sd + Math.sin(Math.atan2(S.d - S.sd, S.x - S.sx)) * 0.7);
        ctx.globalAlpha = S.fade; ctx.strokeStyle = this.tone(S, [0.5, 0.4, 0.28]); ctx.lineWidth = Math.max(0.5, 0.012 * cam.sc(S.d / cam.zm));
        ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.quadraticCurveTo((hand[0] + sled[0]) / 2, Math.max(hand[1], sled[1]) + 3 * cam.u, sled[0], sled[1]); ctx.stroke();
        ctx.globalAlpha = 1;
    }

    // The year, in candles on the ice: each lights as the trace reaches it.
    drawCandles(ctx, t) {
        const m = this.m, mid = m.mid;
        if (!mid || !m.candles || mid.numerals <= 0) return;
        const cam = this.cam, fadeOut = m.candleFade ?? 1;
        ctx.globalCompositeOperation = 'lighter';
        for (const c of m.candles) {
            if (c.t > mid.numerals) continue;
            const age = (mid.numerals - c.t) * IceLogic.MIDNIGHT.trace, s = cam.sc(c.z), fl = Math.exp(-age * 1.8), f = 0.85 + 0.12 * Math.sin(t * 9 + c.seed * 40) + 0.05 * Math.sin(t * 23 + c.seed * 90);
            const r = Math.max(2.2 * cam.u, s * 0.4) * (1 + fl * 1.2);
            ctx.globalAlpha = Math.min(1, (0.42 + 0.9 * fl) * f * fadeOut); ctx.drawImage(this.halo, c.sx - r, c.sy - r * 0.9, r * 2, r * 2);
            const k = Math.max(0.9 * cam.u, s * 0.05);
            ctx.globalAlpha = Math.min(1, (0.85 + fl) * fadeOut); ctx.drawImage(this.core, c.sx - k * 1.6, c.sy - k * 2.2, k * 3.2, k * 3.2);
            if (m.fx.reflections > 0.02) { ctx.globalAlpha = 0.35 * f * fadeOut * m.fx.reflections; ctx.drawImage(this.streak, c.sx - k * 1.5, c.sy, k * 3, k * 9); }
        }
        // The spark running ahead of the trace.
        if (mid.numerals < 1) {
            let lead = null;
            for (const c of m.candles) if (c.t <= mid.numerals && (!lead || c.t > lead.t)) lead = c;
            if (lead) { const r = 9 * cam.u; ctx.globalAlpha = 0.9; ctx.drawImage(this.core, lead.sx - r, lead.sy - r * 1.2, r * 2, r * 2); }
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    // At midnight, the light running out through the ice from the bank: a
    // soft ring on the ice at the wave's front.
    drawWave(ctx) {
        const m = this.m, mid = m.mid, cam = this.cam, L = this.L;
        if (!mid || mid.tm < 0 || mid.front > m.reach + 40) return;
        const R = mid.front, O = L.origin, fade = 1 - IceLogic.smooth(m.reach * 0.75, m.reach + 40, R);
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        // The front, a soft warm line across the ice, one stroke; it thins out toward its ends, where it meets the bank and the trees.
        const pts = [];
        for (let i = 0; i <= 64; i++) {
            const th = Math.PI * i / 64, x = O.x + Math.cos(th) * R, d = O.d + Math.sin(th) * R;
            pts.push(d < L.bankD + 3 ? null : cam.pd(x, 0, d));
        }
        const on = pts.filter(Boolean);
        if (on.length < 2) { ctx.globalCompositeOperation = 'source-over'; return; }
        const x0 = Math.max(0, Math.min(...on.map(p => p[0]))), x1 = Math.min(cam.W, Math.max(...on.map(p => p[0]))), lw = cam.sc(Math.max(1, (O.d + R) / cam.zm));
        for (const [w, a] of [[1.6, 0.1], [0.6, 0.2]]) {
            const gr = ctx.createLinearGradient(x0, 0, x1 + 1, 0), c = k => `rgba(255,190,110,${a * fade * k})`;
            gr.addColorStop(0, c(0)); gr.addColorStop(0.2, c(0.75)); gr.addColorStop(0.5, c(1)); gr.addColorStop(0.8, c(0.75)); gr.addColorStop(1, c(0));
            ctx.strokeStyle = gr; ctx.lineWidth = Math.max(1.5, w * lw);
            ctx.beginPath();
            let pen = false;
            for (const p of pts) { if (!p) { pen = false; continue; } if (pen) ctx.lineTo(p[0], p[1]); else { ctx.moveTo(p[0], p[1]); pen = true; } }
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
    }

    // ---- Taps --------------------------------------------------------------------------------------
    // A tap on a skater: a little spin. Returns whether it was one.
    tap(x, y) {
        const cam = this.cam;
        for (const s of this.skaters) {
            const z = s.d / cam.zm, sc = cam.sc(z), px = cam.sx(s.x, z), py = cam.sy(z);
            if (Math.abs(x - px) < 0.6 * sc && y < py + 4 && y > py - 1.9 * sc * s.k) { if (!s.spin) { s.spin = Math.PI * 2 * (this.random() < 0.5 ? 1 : -1); s.spinT = 0; } return true; }
        }
        return false;
    }
    puff(o) { const sp = o.l.spot; this.puffs.push({ x: sp.x, y: sp.top, t: 0, k: Math.max(0.5, Math.min(2, sp.s / 40)) }); }
}

// Depth units over which the air thickens on this lake (the bake's `air`).
const IceLantern = { AIR: 40 };
