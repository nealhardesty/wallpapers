// What the painted wallpapers' managers share (Christmas Village, Torchlight
// Descent, Ice Lanterns, the Reading Room): the canvas and its life, baking a
// painting in slices while the old one stays up (village-plates.js,
// village-bake.js), and lighting it again only where something changed.
// PaintedOutdoors adds the sky over a landscape, falling snow and smoke.
//
// A wallpaper of this kind says what is its own:
//   compose(view)   lays the picture out for the window, fills plates() with
//                   it and hands them to bake()
//   show()          after super.show(): whatever goes with the new painting
//   update(dt), draw(now), tapAt(x, y)
//   wantOf(group)   how lit a group of lights should be now
//   driftSky(now), relight(rect)   when the clouds have moved enough; and the
//                   light step itself, of one rectangle or (null) all of it
// and, to the constructor, its id and its effects: the name here to the name in the catalog.

class PaintedScene {
    constructor(host, id, fxNames) {
        this.host = host;
        this.id = id;
        this.fxNames = fxNames;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.time = 0;
        this.pointerType = 'mouse';
        this.scene = null;          // the painting on show
        this.next = null;           // one being baked: { gen, T, P, L, cam, W, H, bottom }
        this.cast = null;
        this.clouds = [];
        this.stars = [];
        this.lightKey = '';
        this.sun = { alt: -20, x: 0.5 };
        this.moon = { alt: 30, x: 0.5, age: 10, phase: 0.3, illum: 0.5, light: 0 };
        this.dirty = null;          // what the next light step must redo: 'all', or [x, y, w, h]
        this.lastStep = 0;
        this.bakes = 0;
    }

    // ---- Lifecycle ------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = `${this.id}-canvas`;
        Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(canvas);
        this.ctx = canvas.getContext('2d');
        this.cycleBase = this.host.now().getTime();
        this.syncEffects(true);
        this.resize();
        this.listen();
        canvas.addEventListener('contextlost', e => e.preventDefault());
        canvas.addEventListener('contextrestored', () => this.rebuild(true));
        this.last = 0;
        this.frameId = requestAnimationFrame(now => this.frame(now));
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        cancelAnimationFrame(this.frameId);
        for (const off of this.listeners) off();
        this.listeners = [];
        this.canvas.remove();
        this.canvas = this.ctx = this.scene = this.next = this.cast = null;
    }

    listen() {
        const on = (target, type, fn) => { target.addEventListener(type, fn, { passive: true }); this.listeners.push(() => target.removeEventListener(type, fn)); };
        on(window, 'resize', () => this.resize());
        on(document, 'pointerdown', e => { this.pointerType = e.pointerType; });
        this.listeners.push(this.host.gestures({ tap: (x, y) => { if (this.pointerType === 'mouse' || this.config.touch) this.tapAt(x, y); } }));
    }

    onQuality() { this.syncEffects(false); }
    syncEffects(now) {
        this.fxTarget = {};
        for (const [name, effect] of Object.entries(this.fxNames)) this.fxTarget[name] = (this.host.quality?.effects?.includes(effect) ?? true) ? 1 : 0;
        if (now) this.fx = { ...this.fxTarget };
    }
    easeEffects(dt) { for (const k of Object.keys(this.fx)) this.fx[k] += Math.sign(this.fxTarget[k] - this.fx[k]) * Math.min(Math.abs(this.fxTarget[k] - this.fx[k]), dt * 0.6); }
    density() { return this.host.quality?.density ?? 1; }

    // ---- Layout and baking ------------------------------------------------------

    // this.W, this.H and this.bottom are the painting on show's, and
    // everything drawn over it (the cast, the sky, smoke, snow, taps) works
    // in them; the window's own size is this.view. Until a new painting is
    // up, the old one and all that moves on it are scaled to cover the
    // window together (fit), so nothing is ever drawn where the picture is not.
    resize() {
        if (!this.canvas) return;
        const dpr = this.dpr = window.devicePixelRatio || 1;
        const W = window.innerWidth, H = window.innerHeight;
        // No window yet (a saver's web view before its frame is set): wait for a real size.
        if (!(W >= 16 && H >= 16)) return;
        this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
        const bottom = this.host.insets?.bottom || 0, v = this.view;
        if (v && v.W === W && v.H === H && v.bottom === bottom && (this.scene || this.next)) return;
        this.view = { W, H, bottom };
        // A window being dragged sends a resize a frame: paint once it has stopped.
        if (this.scene) this.rebuildAt = performance.now() + 250; else this.rebuild();
    }

    // Start a new painting for this window. With a picture already up (and
    // not lost), it stays until the new one has its broad strokes.
    rebuild(lost) {
        if (!this.running || !this.view) return;
        if (lost) this.scene = null;
        this.compose(this.view);
    }
    repaint() { this.scene = null; this.rebuild(); return '🖌️ Painting it again'; }

    // Empty plates for a layout seen by `cam`. The picture's own size is the
    // screen's, up to what the tier will paint. (The stage has already
    // lowered devicePixelRatio for the tier.)
    plates(cam, seed, glow) {
        const { W, H } = this.view, cap = { low: 0.8e6, medium: 1.4e6 }[this.host.quality?.tier] || 2.5e6, k = Math.sqrt(Math.min(W * H * this.dpr * this.dpr, cap) / (W * H));
        return new VillagePlates.Plates(cam, Math.round(W * k / 2) * 2, Math.round(H * k / 2) * 2, Math.round(W * 7 + H * 13) + seed, glow);
    }

    // Start brushing the filled plates `P` of the layout `L`; `opts` are VillageBake.bake's own extras.
    bake(P, L, opts) {
        const { W, H, bottom } = this.view, tier = this.host.quality?.tier, low = tier === 'low';
        const gen = VillageBake.bake(P, { seed: Math.round(W + H * 3), brush: this.config.brush, passes: low ? 4 : tier === 'medium' ? 5 : 6, ridge: !low, weave: !low, ...opts });
        const T = gen.next().value;
        this.next = { gen, T, P, L, cam: P.cam, W, H, bottom };
        this.day = this.host.now().toDateString();
        this.bakes++;
        // Nothing to show yet: get as far as a lit underpainting before the first frame.
        if (!this.scene) { while (T.progress < 0.04 && !gen.next().done); this.show(); }
    }

    // Put the painting being baked on show.
    show() {
        const n = this.next;
        this.scene = n.T; this.L = n.L; this.cam = n.cam; this.W = n.W; this.H = n.H; this.bottom = n.bottom;
    }

    // One slice of the bake: until `budget` ms are spent.
    bakeSlice(budget) {
        const n = this.next;
        if (!n) return;
        const until = performance.now() + budget;
        let done = false;
        while (!done && performance.now() < until) done = n.gen.next().done;
        if (n.T !== this.scene && (n.T.pass >= 3 || done)) this.show();
        if (n.T === this.scene) this.painting = !done;
        if (done) { this.next = null; this.painting = false; this.dirty = 'all'; this.painted(); }
    }
    // The last stroke is on.
    painted() {}

    // A host that drops every canvas's contents at once (SPEC §10.22): look now and then, and paint it again. True if it was lost.
    recover(dt) {
        if ((this.lostCheck = (this.lostCheck || 0) + dt) <= 2 || this.next) return false;
        this.lostCheck = 0;
        if (!this.paintLost()) return false;
        this.recoveries = (this.recoveries || 0) + 1;
        console.warn(`${this.id}: the painting was lost; painting it again`);
        this.rebuild(true);
        return true;
    }
    // The painting is opaque everywhere: one transparent pixel at its foot means it is gone.
    paintLost() {
        try {
            const g = this.probe ||= VillagePlates.canvas(1, 1).getContext('2d', { willReadFrequently: true }), T = this.scene;
            g.clearRect(0, 0, 1, 1); g.drawImage(T.paint, T.pw >> 1, T.ph - 2, 1, 1, 0, 0, 1, 1);
            return g.getImageData(0, 0, 1, 1).data[3] === 0;
        } catch (e) { return false; }
    }

    // ---- Light ------------------------------------------------------------------

    // Ease every group of lights toward what it should be; whatever moved is the next step's rectangle.
    updateGroups(dt) {
        for (const g of this.scene.groups) {
            g.want = this.wantOf(g);
            if (g.level !== g.want) g.level += (g.want - g.level) * Math.min(1, dt * 2.6);
            if (Math.abs(g.level - g.want) < 0.01) g.level = g.want;
            if (Math.abs(g.level - g.shown) < 0.035 && !(g.level === g.want && g.shown !== g.want)) continue;
            this.showLevel(g);
        }
    }
    // A group's level has moved enough to see: everything its light reaches is stale.
    showLevel(g) {
        g.shown = g.level;
        if (!g.patch && !g.glow) return;
        const { ps } = this.scene, h = ps / 2;
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        if (g.patch) { x0 = g.bx / h; y0 = g.by / h; x1 = x0 + g.patch.width / h; y1 = y0 + g.patch.height / h; }
        if (g.glow) { x0 = Math.min(x0, g.gx / ps); y0 = Math.min(y0, g.gy / ps); x1 = Math.max(x1, (g.gx + g.glow.width * 2) / ps); y1 = Math.max(y1, (g.gy + g.glow.height * 2) / ps); }
        this.smudge([x0, y0, x1 - x0, y1 - y0]);
    }
    // Mark a rectangle (CSS px) of the lit picture as stale.
    smudge(r) {
        if (this.dirty === 'all') return;
        if (!this.dirty) { this.dirty = r.slice(); return; }
        const d = this.dirty, x0 = Math.min(d[0], r[0]), y0 = Math.min(d[1], r[1]), x1 = Math.max(d[0] + d[2], r[0] + r[2]), y1 = Math.max(d[1] + d[3], r[1] + r[3]);
        this.dirty = [x0, y0, x1 - x0, y1 - y0];
    }

    stepLight(now, force) {
        if (!this.scene) return;
        // While it is being painted, show it as it comes; the sky drifts, so it is redone now and then.
        if (this.painting && now - this.lastStep > 170) this.dirty = 'all';
        if (!this.dirty && this.clouds.length) this.driftSky(now);
        if (!this.dirty || (!force && now - this.lastStep < 70)) return;
        this.relight(this.dirty === 'all' ? null : this.dirty);
        this.dirty = null; this.lastStep = now;
        this.steps = (this.steps || 0) + 1;
    }

    // The hour's sky, top to bottom.
    skyGradient(g, l, bottom) {
        const gr = g.createLinearGradient(0, 0, 0, bottom);
        [[0, l.sky0], [0.3, l.sky1], [0.55, l.sky2], [0.78, l.sky3], [1, l.sky4]].forEach(([at, c]) => gr.addColorStop(at, VillagePlates.css(c)));
        return gr;
    }
    // Half strength, as every light is kept (VillageBake).
    halve(g, h) { g.globalCompositeOperation = 'multiply'; g.fillStyle = '#808080'; g.fillRect(0, 0, this.W, h); g.globalCompositeOperation = 'source-over'; }

    // ---- Per frame --------------------------------------------------------------

    frame(now) {
        if (!this.running) return;
        this.frameId = requestAnimationFrame(t => this.frame(t));
        if (!this.scene && !this.next) { this.last = 0; this.resize(); return; }
        const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
        this.last = now;
        if (this.rebuildAt && now >= this.rebuildAt) { this.rebuildAt = 0; this.rebuild(); }
        if (this.next) this.bakeSlice(Math.max(5, Math.min(14, 350 / (this.host.quality?.fps || 60))));
        if (!this.scene) return;
        this.update(dt);
        this.stepLight(now);
        this.draw(now);
    }

    // The lit picture over the whole window; what is drawn next is in its CSS px.
    drawPainting(ctx) {
        const [kx, ky, tx, ty] = this.fit();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingQuality = 'high';
        ctx.setTransform(kx, 0, 0, ky, tx, ty);
        ctx.drawImage(this.scene.lit, 0, 0, this.W, this.H);
    }

    // The painting's CSS px to the canvas's px: by devicePixelRatio; or,
    // while a new painting is coming for a new shape of window, the old one
    // scaled to cover it, its foot on the window's foot, the top cropped.
    fit() {
        const cw = this.canvas.width, ch = this.canvas.height, kx = cw / this.W, ky = ch / this.H;
        if (Math.abs(kx - ky) < 0.01 * kx) return [kx, ky, 0, 0];
        const k = Math.max(kx, ky);
        return [k, k, (cw - this.W * k) / 2, ch - this.H * k];
    }
    // The window's px, as the painting on show's.
    toPainting(x, y) {
        const [kx, ky, tx, ty] = this.fit(), dx = this.canvas.width / this.view.W, dy = this.canvas.height / this.view.H;
        return [(x * dx - tx) / kx, (y * dy - ty) / ky];
    }
}

class PaintedOutdoors extends PaintedScene {
    constructor(host, id, fxNames) {
        super(host, id, fxNames);
        this.wind = 0;
        this.gust = 0;
        this.flakes = [];
        this.puffs = [];
    }

    // ---- The sky ----------------------------------------------------------------

    // The date and hour the sky is painted for: now, a day that goes round
    // in cycleMinutes, or one hour of today, which pinned(mode, now) finds.
    skyDate() {
        const mode = this.config.sky, now = this.host.now();
        if (mode === 'live') return now;
        if (mode === 'cycle') return new Date(this.cycleBase + this.time * 1000 * 86400 / (this.config.cycleMinutes * 60));
        const key = `${now.toDateString()}|${mode}|${this.config.moonPhase}`;
        if (key !== this.pinKey) { this.pinKey = key; this.pinDate = this.pinned(mode, now); }
        return this.pinDate;
    }
    pinAge() { return { full: HarvestSky.SYNODIC / 2, gibbous: 11, half: 7.4, crescent: 3.5 }[this.config.moonPhase]; }
    // So many hours after today's sunset.
    afterSunset(now, hours) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); d.setMinutes(Math.round((HarvestSky.sunTimes(now).set + hours) * 60)); return d; }

    // The hour counted from noon, so that an evening does not wrap at midnight.
    evening() { return this.hour < 12 ? this.hour + 24 : this.hour; }

    driftSky(now) { if (now - this.lastStep > 5000) this.dirty = [0, 0, this.W, this.cam.hor + 14]; }

    // A soft round light or cloud on the sky.
    soft(g, x, y, rx, ry, c, a) {
        const css = VillagePlates.css;
        g.save(); g.translate(x, y); g.scale(1, ry / rx);
        const r = g.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, css(c, a)); r.addColorStop(1, css(c, 0));
        g.fillStyle = r; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
    }
    // The real moon at its phase, `size` design px across, `top` of the way down the picture at its highest. Where it is, or null.
    drawMoon(g, l, size, top) {
        if (!this.config.moon || !(this.moon.alt > -3)) return null;
        const { cam } = this, m = this.moon, R = size * cam.u * (this.config.moonSize || 1), x = m.x * this.W, y = cam.hor - Math.min(60, m.alt) / 62 * (cam.hor - this.H * top), up = VillageLogic.smooth(-3, 3, m.alt), night = 0.45 + 0.55 * l.dark;
        this.soft(g, x, y, R * 7, R * 7, [0.62, 0.72, 1], 0.34 * m.illum * up * l.dark);
        g.save(); g.translate(x, y); g.globalAlpha = up * night;
        const waxing = m.phase < 0.5, k = Math.cos(m.phase * 6.2832);
        if (!waxing) g.scale(-1, 1);
        const disc = g.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R); disc.addColorStop(0, '#fffdf2'); disc.addColorStop(1, '#e8e4d6');
        g.fillStyle = disc; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false); g.ellipse(0, 0, Math.abs(k) * R, R, 0, Math.PI / 2, -Math.PI / 2, k > 0); g.fill();
        g.restore();
        return { x, y, r: R };
    }
    // The clouds, drifting: how solid their tops are, and their undersides (more so near the glow).
    drawClouds(g, l, top, low) {
        const { W } = this, u = this.cam.u, mix = VillagePlates.mixc, gx = this.scene.glowAt.x, drift = this.time * 2.2 * u * (0.4 + this.config.wind);
        for (const c of this.clouds) {
            const span = W + 600 * u, x = ((c.x + drift * c.v) % span + span) % span - 300 * u, near = Math.exp(-(((x - gx) / (W * 0.45)) ** 2));
            this.soft(g, x, c.y - c.h * 0.35, c.w, c.h, mix(l.cloudTop0, l.cloudTop1, near), top);
            this.soft(g, x + c.dx, c.y + c.h * 0.45, c.w * 0.85, c.h * 0.65, mix(l.cloudLow0, l.cloudLow1, near), low + low * near);
        }
    }

    // ---- Wind, snow and smoke -----------------------------------------------------

    // A slow sway, and gusts that pass.
    updateWind(dt) {
        this.gust = Math.max(0, this.gust - dt * 0.25);
        this.wind = this.config.wind * (0.5 + 0.5 * Math.sin(this.time * 0.13) + 0.3 * Math.sin(this.time * 0.41 + 1)) + this.gust * 2.4;
    }
    flurry() { this.gust = 1; return '🌬️ A flurry'; }

    // How many flakes a full picture's snowfall is.
    flakeCount(full = 380) { return Math.round(full * this.config.snowfall * this.density() * Math.min(2.2, this.W * this.H / 1.3e6 + 0.35)); }
    makeFlake(top) {
        const d = Math.random(), u = this.cam.u;
        return { x: Math.random() * (this.W + 200) - 100, y: top ? -10 : Math.random() * this.H, d, r: (0.6 + d * d * 2.4) * u * this.config.flakeSize, v: (26 + d * 60) * u, sway: Math.random() * 6.28, f: 0.6 + Math.random() };
    }
    updateSnow(dt) {
        const { W, H } = this, want = this.flakeCount(), u = this.cam.u;
        while (this.flakes.length < want) this.flakes.push(this.makeFlake(this.flakes.length > want * 0.2 && this.time > 0.5));
        if (this.flakes.length > want) this.flakes.length = Math.max(want, this.flakes.length - Math.ceil(dt * 60));
        for (const f of this.flakes) {
            f.y += f.v * dt; f.x += (this.wind * (22 + 46 * f.d) + Math.sin(this.time * f.f + f.sway) * 7) * u * dt;
            if (f.y > H + 6) Object.assign(f, this.makeFlake(true));
            if (f.x > W + 110) f.x -= W + 210; else if (f.x < -110) f.x += W + 210;
        }
    }
    drawSnow(ctx, far = 0.55, near = 0.82) {
        if (!this.flakes.length) return;
        // Far flakes are one path of squares; near ones a path of discs.
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = far; ctx.beginPath();
        for (const f of this.flakes) if (f.d < 0.5) ctx.rect(f.x, f.y, f.r * 1.7, f.r * 1.7);
        ctx.fill();
        ctx.globalAlpha = near; ctx.beginPath();
        for (const f of this.flakes) if (f.d >= 0.5) { ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 6.2832); }
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    // The most puffs in the air at once.
    puffCap() { return 220 * this.density() + 40; }
    seedSmoke() { if (this.config.smoke) for (let i = 0; i < 260; i++) this.updateSmoke(0.12); }
    updateSmoke(dt) {
        if (!this.config.smoke) { this.puffs.length = 0; return; }
        for (const s of this.scene.smokes) {
            s.t = (s.t ?? Math.random()) + dt * 3.2;
            if (s.t >= 1 && this.puffs.length < this.puffCap()) { s.t = 0; this.puffs.push({ s, x: s.x, y: s.y, age: 0, life: 4.5 + Math.random() * 2.5, k: s.s / 40, wob: Math.random() * 6.28 }); }
        }
        for (let i = this.puffs.length - 1; i >= 0; i--) {
            const p = this.puffs[i];
            p.age += dt;
            const t = p.age / p.life;
            if (t >= 1) { this.puffs[i] = this.puffs[this.puffs.length - 1]; this.puffs.pop(); continue; }
            p.y -= (26 - 10 * t) * p.k * dt;
            p.x += (this.wind * 15 * (0.3 + t) + Math.sin(p.wob + p.age * 1.3) * 3) * p.k * dt;
        }
    }
    smokeSprite(c, a) { const cv = VillagePlates.canvas(48, 48), g = cv.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24); gr.addColorStop(0, VillagePlates.css(c, a)); gr.addColorStop(1, VillagePlates.css(c, 0)); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); return cv; }
    drawSmoke(ctx) {
        if (!this.puffs.length) return;
        if (this.tintSmoke || !this.smokeA) { this.tintSmoke = false; this.smokeA = this.smokeSprite(this.light.smoke0, 0.5); this.smokeB = this.smokeSprite(this.light.smoke1, 0.5); }
        const gx = this.scene.glowAt.x, W = this.W;
        for (const p of this.puffs) {
            const t = p.age / p.life, r = (5 + 26 * t) * p.k, near = Math.exp(-(((p.x - gx) / (W * 0.3)) ** 2));
            ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) ** 1.2 * 0.9;
            ctx.drawImage(near > 0.5 ? this.smokeB : this.smokeA, p.x - r, p.y - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
    }

    // Whether something that happens so often an hour happens in this step.
    chance(perHour, dt) { return Math.random() < perHour * dt / 3600; }

    // ---- Drawing ----------------------------------------------------------------

    draw() {
        const { ctx } = this;
        this.drawPainting(ctx);
        this.drawOpenSky(ctx);
        this.drawClock(ctx);
        if (this.cast) this.cast.draw(ctx);
        this.drawSmoke(ctx);
        this.drawTwinkle(ctx);
        if (this.cast) this.cast.drawOver(ctx);
        this.drawSnow(ctx);
    }

    // A few stars that twinkle, where the sky is open.
    drawOpenSky(ctx) {
        const { openSky } = this.scene, stars = this.light.stars, u = this.cam.u;
        if (!(stars > 0.3) || !openSky) return;
        ctx.fillStyle = '#fff';
        for (let i = 0; i < openSky.length; i += 7) { const s = openSky[i], a = Math.sin(this.time * (1.2 + s.v * 2.4) + s.v * 40); if (a > 0.55) { ctx.globalAlpha = (a - 0.55) * 1.6 * stars; ctx.fillRect(s.x, s.y, 1.6 * u, 1.6 * u); } }
        ctx.globalAlpha = 1;
    }

    // The church's clock keeps the real time.
    drawClock(ctx) {
        const c = this.scene.spots.clock;
        if (!c) return;
        const d = this.sky, h = (d.getHours() % 12 + d.getMinutes() / 60) / 12 * 6.2832, m = d.getMinutes() / 60 * 6.2832;
        ctx.strokeStyle = 'rgba(30,26,34,0.9)'; ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1, c.r * 0.16); ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.sin(h) * c.r * 0.5, c.y - Math.cos(h) * c.r * 0.5); ctx.stroke();
        ctx.lineWidth = Math.max(0.8, c.r * 0.1); ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.sin(m) * c.r * 0.82, c.y - Math.cos(m) * c.r * 0.82); ctx.stroke();
    }
}
