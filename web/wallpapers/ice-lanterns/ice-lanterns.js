// Ice Lanterns on the Lake (SPEC §10.52): a frozen lake at night, scattered
// with candles set in hand-carved blocks of ice; skaters glide between them
// and leave scratched trails; at midnight on New Year's Eve the lanterns
// gutter down in a hush, then relight from the shore outward until the whole
// lake glows, and the new year is traced in candles on the ice.
//
// Christmas Village's method (village-plates.js, village-bake.js), as
// Torchlight uses it: the picture is brush strokes laid once and lit by
// arithmetic on canvases, so the hour can turn and each lantern can come and
// go without repainting:
//   - a bake, in slices of a few milliseconds a frame: on a first load the
//     picture paints itself, broad strokes first
//   - a light step, when the hour's colour has moved or a lantern's level
//     has: about a dozen blends and a patch of light for each lantern
//   - a frame: one blit of the lit picture, the lit scratches, then the cast
//     (ice-cast.js): flames, glows and reflections, the skaters, the
//     lamplighter, the sled, the year's candles; the falling snow
// The sun and moon are the real ones (harvest-sky.js, through host.now(),
// so ?date= works), and so is midnight.

class IceLanternsAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.time = 0; this.wind = 0; this.gust = 0;
        this.pointerType = 'mouse';
        this.scene = null; this.next = null; this.cast = null;
        this.flakes = []; this.puffs = []; this.clouds = []; this.stars = [];
        this.light = this.unpinked(VillageLogic.light(-20, 0));
        this.lightKey = '';
        this.sun = { alt: -20, x: 0.5 };
        this.moon = { alt: 30, x: 0.5, age: 10, phase: 0.3, illum: 0.5, light: 0 };
        this.dirty = null; this.lastStep = 0; this.lastSky = 0;
        this.fx = { reflections: 1 }; this.fxTarget = { reflections: 1 };
        this.bakes = 0;
        this.mid = null; this.manual = null; this.candles = null;
        this.bright = this.config.brightness ?? 1;
        this.boot = host.now().getTime();
    }

    // ---- Lifecycle ------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'ice-lanterns-canvas';
        Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(canvas);
        this.ctx = canvas.getContext('2d');
        this.duskBase = this.host.now().getTime();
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

    // Live changes from the panel: what is in the painting means painting it
    // again (the old one stays up meanwhile); the rest takes effect at once.
    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        if (changed(['lanterns', 'kinds', 'cabin', 'horizon', 'brush'])) { this.rebuildAt = performance.now() + 300; return; }
        if (changed(['sky', 'moonPhase'])) { this.pinKey = null; this.duskBase = this.host.now().getTime(); }
        if (changed(['clouds'])) this.buildClouds();
        if (changed(['stars'])) this.buildStars();
        if (changed(['midnight', 'midnightWhen', 'demoMinutes'])) { this.manual = null; this.late = null; }
        this.bright = config.brightness ?? 1;
        if (this.scene) for (const g of this.scene.groups) g.shown = -1;
        this.dirty = 'all';
    }

    onQuality() { this.syncEffects(false); }
    syncEffects(now) {
        const on = name => this.host.quality?.effects?.includes(name) ?? true;
        this.fxTarget = { reflections: on('reflections') ? 1 : 0 };
        if (now) this.fx = { ...this.fxTarget };
    }
    density() { return this.host.quality?.density ?? 1; }

    // ---- Layout and baking ------------------------------------------------------

    resize() {
        if (!this.canvas) return;
        const dpr = this.dpr = window.devicePixelRatio || 1;
        const W = window.innerWidth, H = window.innerHeight;
        if (!(W >= 16 && H >= 16)) return;
        this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
        const bottom = this.host.insets?.bottom || 0, v = this.view;
        if (v && v.W === W && v.H === H && v.bottom === bottom && (this.scene || this.next)) return;
        this.view = { W, H, bottom };
        if (this.scene) this.rebuildAt = performance.now() + 250; else this.rebuild();
    }

    // Lay the lake out for this window and start painting it.
    rebuild(lost) {
        if (!this.running || !this.view) return;
        if (lost) this.scene = null;
        const { W, H, bottom } = this.view, q = this.host.quality || {}, tier = q.tier || 'high', config = this.config;
        const cam = IceLogic.camera(W, H, bottom, config.horizon);
        cam.bands = [1e6];
        const L = IceLogic.layout(cam, config, WP.seededRandom(Math.round(W * 3 + H * 7) + 1231));
        L.glow = { x: 0.3, y: cam.hor - 90 * cam.u };
        const full = W * H * this.dpr * this.dpr, cap = { low: 0.8e6, medium: 1.4e6, high: 2.5e6 }[tier] || 2.5e6, k = Math.sqrt(Math.min(full, cap) / (W * H));
        const pw = Math.round(W * k / 2) * 2, ph = Math.round(H * k / 2) * 2;
        const P = new VillagePlates.Plates(cam, pw, ph, Math.round(W * 7 + H * 13) + 20270101, { x: L.glow.x * W, y: L.glow.y });
        IceArt.compose(P, L, config);
        const gen = VillageBake.bake(P, { seed: Math.round(W + H * 3), brush: config.brush, passes: tier === 'low' ? 4 : tier === 'medium' ? 5 : 6, ridge: tier !== 'low', weave: tier !== 'low', air: IceLantern.AIR });
        const T = gen.next().value;
        this.next = { gen, T, P, L, cam, W, H, bottom };
        this.reach = Math.max(60, ...L.lanterns.map(l => l.wave)) + 6;
        this.day = this.host.now().toDateString();
        this.bakes++;
        if (!this.scene) { while (T.progress < 0.04 && !gen.next().done); this.show(); }
    }

    show() {
        const n = this.next;
        this.scene = n.T; this.L = n.L; this.cam = n.cam; this.W = n.W; this.H = n.H; this.bottom = n.bottom; this.P = n.P;
        this.buildClouds(); this.buildStars();
        const random = WP.seededRandom(417);
        for (const g of this.scene.groups) { g.habit = VillageLogic.windowHabits(random); g.shown = -1; if (g.lantern != null) this.L.lanterns[g.lantern].group = g; }
        this.candles = null; this.candleYear = null;
        this.updateSky();
        this.since = this.sinceLighting();
        this.updateMidnight();
        for (const g of this.scene.groups) { const w = this.wantOf(g); g.level = g.want = w.want; g.flare = 0; }
        this.puffs = []; this.flakes = [];
        this.cast = new IceCast(this);
        this.seedSmoke();
        this.dirty = 'all';
        this.stepLight(performance.now(), true);
    }

    bakeSlice(budget) {
        const n = this.next;
        if (!n) return;
        const until = performance.now() + budget;
        let done = false;
        while (!done && performance.now() < until) done = n.gen.next().done;
        if (n.T !== this.scene && (n.T.pass >= 3 || done)) this.show();
        if (n.T === this.scene) this.painting = !done;
        if (done) { this.next = null; this.painting = false; this.dirty = 'all'; if (this.cast) this.cast.bareGrid(); }
    }

    buildStars() {
        const { W } = this, cam = this.cam, random = WP.seededRandom(88);
        this.stars = [];
        if (!this.config.stars) return;
        const n = Math.round(380 * Math.min(2, W / 1400));
        for (let i = 0; i < n; i++) this.stars.push({ x: random() * W, y: random() ** 1.3 * cam.hor, r: (0.45 + random() * 1.1) * cam.u, a: 0.35 + random() * 0.65, c: ['#ffffff', '#dfe8ff', '#fff2d8'][Math.floor(random() * 3)] });
    }
    buildClouds() {
        const { W } = this, cam = this.cam, random = WP.seededRandom(51);
        this.clouds = [];
        const n = Math.round((this.config.clouds ?? 2) * 16);
        for (let i = 0; i < n; i++) this.clouds.push({ x: random() * (W + 600 * cam.u) - 300 * cam.u, y: 10 * cam.u + random() * (cam.hor * 0.5), w: (90 + random() * 210) * cam.u, h: (10 + random() * 20) * cam.u, dx: (random() - 0.5) * 80 * cam.u, v: 0.6 + random() * 0.8 });
    }

    paintLost() {
        try {
            const g = this.probe ||= VillagePlates.canvas(1, 1).getContext('2d', { willReadFrequently: true }), T = this.scene;
            g.clearRect(0, 0, 1, 1); g.drawImage(T.paint, T.pw >> 1, T.ph - 2, 1, 1, 0, 0, 1, 1);
            return g.getImageData(0, 0, 1, 1).data[3] === 0;
        } catch (e) { return false; }
    }

    // ---- Time and light ---------------------------------------------------------

    // The shared light, with its rose dusks turned amber (or blue).
    unpinked(l, sunAlt = -20) {
        const k = IceLogic.duskK(sunAlt);
        for (const key of ['sky0', 'sky1', 'sky2', 'sky3', 'sky4', 'amb', 'keyA', 'keyB', 'haze0', 'haze1', 'glow', 'glowIn', 'cloudTop0', 'cloudTop1', 'cloudLow0', 'cloudLow1', 'ice', 'smoke0', 'smoke1', 'vignette']) if (l[key]) l[key] = IceLogic.unpink(l[key], k);
        return l;
    }

    skyDate() {
        const mode = this.config.sky, now = this.host.now();
        if (mode === 'live') return now;
        const key = `${now.toDateString()}|${mode}|${this.config.moonPhase}`;
        if (key !== this.pinKey) {
            this.pinKey = key;
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()), set = HarvestSky.sunTimes(now).set;
            if (mode === 'dusk') { d.setMinutes(Math.round((set + 0.55) * 60)); this.pinDate = d; }
            else if (mode === 'evening') { d.setMinutes(21 * 60 + 30); this.pinDate = d; }
            else this.pinDate = HarvestSky.pinned(mode === 'day' ? 'day' : 'night', now, this.pinAge());
        }
        return this.pinDate;
    }
    pinAge() { return { full: HarvestSky.SYNODIC / 2, gibbous: 11, half: 7.4, crescent: 3.5 }[this.config.moonPhase]; }

    updateSky() {
        const date = this.sky = this.skyDate();
        const b = HarvestSky.bodies(date, this.pinAge());
        this.sun = b.sun; this.moon = b.moon;
        if (!this.config.moon) this.moon.light = 0;
        this.light = this.unpinked(VillageLogic.light(this.sun.alt, this.moon.light), this.sun.alt);
        this.hour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
        this.cal = IceLogic.calendar(this.host.now());
        const key = VillageLogic.lightKey(this.light, 3);
        if (key !== this.lightKey) { this.lightKey = key; this.dirty = 'all'; this.tintSmoke = true; }
    }

    // Seconds since the lamplighter set out tonight (Infinity: all long lit).
    sinceLighting() {
        const mode = this.config.sky, now = this.host.now();
        if (mode === 'night' || mode === 'evening') return Infinity;
        if (mode === 'dusk') return (now.getTime() - this.duskBase) / 1000;
        if (this.light.dark < 0.22) return -1;
        // Live: from a little after sunset (yesterday's, in the small hours).
        const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (now.getHours() < 12) base.setDate(base.getDate() - 1);
        const set = HarvestSky.sunTimes(base).set, at = base.getTime() + (set + 0.3) * 3600e3;
        return (now.getTime() - at) / 1000;
    }
    crowd() { return IceLogic.crowd(this.hour, this.light.dark, this.cal.newYear); }

    // ---- Midnight ----------------------------------------------------------------
    // When the next (or the last) midnight is, in ms, and how long its hush
    // is: New Year's Eve's, every night's, every few minutes (the demo), or
    // the one asked for with N. A wallpaper that comes up within three
    // minutes after midnight (Seasonal hands over from Bokeh Christmas's
    // countdown on the minute) still sees the whole wave, from now.
    midnightOrigin() {
        const now = this.host.now(), t = now.getTime(), cfg = this.config;
        if (this.manual) { if ((t - this.manual.at) / 1000 > this.manual.lasts) this.manual = null; else return this.manual; }
        if (cfg.midnight === 'off') return null;
        let at = null, hush = IceLogic.MIDNIGHT.hush, lasts = cfg.midnight === 'year' ? IceLogic.MIDNIGHT.numeralsFor : 120;
        const midnightOf = (date, next) => { const d = new Date(date.getFullYear(), date.getMonth(), date.getDate()); if (next) d.setDate(d.getDate() + 1); return d.getTime(); };
        if (cfg.midnightWhen === 'demo') {
            const P = Math.max(60, (cfg.demoMinutes || 3) * 60) * 1000, first = this.boot + 30e3, n = Math.floor((t - first + 20e3) / P);
            at = first + n * P; hush = 20; lasts = P / 1000 - 26;
        } else if (cfg.midnightWhen === 'nightly' || this.cal.newYear) {
            if (cfg.midnightWhen !== 'nightly' && !this.cal.newYear) return null;
            at = now.getHours() >= 12 ? midnightOf(now, true) : midnightOf(now, false);
        } else return null;
        // Late to it: the wave from now.
        if (cfg.midnightWhen !== 'demo' && this.boot > at && this.boot - at < 180e3) { if (!this.late || this.late.was !== at) this.late = { was: at, at: this.boot + 2500 }; at = this.late.at; }
        return { at, hush, lasts };
    }
    updateMidnight() {
        const o = this.midnightOrigin();
        this.mid = null;
        if (!o) return;
        const tm = (this.host.now().getTime() - o.at) / 1000, style = this.manual ? this.manual.style : this.config.midnight;
        this.mid = IceLogic.midnight(tm, { hush: o.hush, reach: this.reach || 200, lasts: o.lasts });
        if (!this.mid) return;
        this.midAt = o.at;
        if (style === 'year' && this.L) {
            const year = IceLogic.comingYear(new Date(o.at + 1000));
            if (year !== this.candleYear) { this.candleYear = year; this.candles = IceLogic.numerals(this.cam, this.L, year); }
            // They burn down over the last ten minutes (or the demo's last few seconds).
            const left = o.lasts - tm;
            this.candleFade = Math.min(1, left / Math.min(600, o.lasts * 0.15));
        } else this.candles = null;
    }

    wantOf(g) {
        if (g.forced != null) return { want: g.forced ? 1 : 0, flare: g.flare || 0 };
        const d = this.light.dark;
        if (g.kind === 'lantern') {
            const l = this.L.lanterns[g.lantern];
            return IceLogic.lanternWant(l, { dark: d, since: this.since, hour: this.hour, burn: this.config.burn, newYear: this.cal.newYear, mid: this.mid });
        }
        // The cabins: a family's hours; New Year's Eve, nobody goes to bed.
        if (g.kind === 'window') return { want: VillageLogic.windowLit(g.habit, this.hour, d, this.cal.newYear) || (g.far ? false : this.mid && this.mid.tm > -120 && this.mid.tm < 600 && d > 0.3) ? 1 : 0, flare: 0 };
        return { want: 0, flare: 0 };
    }

    updateGroups(dt) {
        const T = this.scene, h = T.ps / 2;
        for (const g of T.groups) {
            const w = this.wantOf(g);
            g.want = w.want; g.flare = Math.max(w.flare, (g.flare || 0) - dt * 0.8);
            // A lantern being lit comes up fast; one guttering goes down slowly.
            const rate = g.kind === 'lantern' ? (g.want > g.level ? 4 : 1.2) : 2.6;
            if (g.level !== g.want) g.level += (g.want - g.level) * Math.min(1, dt * rate);
            if (Math.abs(g.level - g.want) < 0.01) g.level = g.want;
            if (Math.abs(g.level - g.shown) < 0.04 && !(g.level === g.want && g.shown !== g.want)) continue;
            g.shown = g.level;
            if (!g.patch && !g.glow) continue;
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            if (g.patch) { x0 = g.bx / h; y0 = g.by / h; x1 = x0 + g.patch.width / h; y1 = y0 + g.patch.height / h; }
            if (g.glow) { x0 = Math.min(x0, g.gx / T.ps); y0 = Math.min(y0, g.gy / T.ps); x1 = Math.max(x1, (g.gx + g.glow.width * 2) / T.ps); y1 = Math.max(y1, (g.gy + g.glow.height * 2) / T.ps); }
            this.smudge([x0, y0, x1 - x0, y1 - y0]);
        }
    }
    smudge(r) {
        if (this.dirty === 'all') return;
        if (!this.dirty) { this.dirty = r.slice(); return; }
        const d = this.dirty, x0 = Math.min(d[0], r[0]), y0 = Math.min(d[1], r[1]), x1 = Math.max(d[0] + d[2], r[0] + r[2]), y1 = Math.max(d[1] + d[3], r[1] + r[3]);
        this.dirty = [x0, y0, x1 - x0, y1 - y0];
    }

    stepLight(now, force) {
        const T = this.scene;
        if (!T) return;
        if (this.painting && now - this.lastStep > 170) this.dirty = 'all';
        if (!this.dirty && now - this.lastSky > 5000 && this.clouds.length) this.dirty = [0, 0, this.W, this.cam.hor + 14];
        if (!this.dirty || (!force && now - this.lastStep < 70)) return;
        const rect = this.dirty === 'all' ? null : this.dirty;
        T.step(this.light, (g, l) => this.drawSky(g, l), rect, { reflections: this.fx.reflections });
        this.dirty = null; this.lastStep = now; this.lastSky = now;
        this.steps = (this.steps || 0) + 1;
        if (this.cast) this.cast.scratchDirty = true;
    }

    // The sky, into the light plate at half strength: it is its own light.
    drawSky(g, l) {
        const { W } = this, cam = this.cam, u = cam.u, T = this.scene, bottom = cam.hor + 14;
        const css = VillagePlates.css, mix = VillagePlates.mixc;
        const gr = g.createLinearGradient(0, 0, 0, bottom);
        [[0, l.sky0], [0.3, l.sky1], [0.55, l.sky2], [0.78, l.sky3], [1, l.sky4]].forEach(([at, c]) => gr.addColorStop(at, css(c)));
        g.fillStyle = gr; g.fillRect(0, 0, W, bottom);
        const soft = (x, y, rx, ry, c, a) => { g.save(); g.translate(x, y); g.scale(1, ry / rx); const r = g.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, css(c, a)); r.addColorStop(1, css(c, 0)); g.fillStyle = r; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore(); };
        const gx = T.glowAt.x, gy = T.glowAt.y;
        if (l.glowA > 0.01) { soft(gx, gy, 640 * u, 280 * u, l.glow, l.glowA); soft(gx, gy + 6 * u, 280 * u, 120 * u, l.glowIn, Math.min(1, l.glowA * 1.15)); }
        // The stars, brighter in the hush before midnight.
        const hush = this.mid && this.mid.tm < 30 ? this.mid.dim * 0.35 : 0;
        if (l.stars > 0.02) for (const s of this.stars) { g.globalAlpha = Math.min(1, s.a * l.stars * (1 - 0.6 * s.y / cam.hor) * (1 + hush)); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.2832); g.fill(); }
        g.globalAlpha = 1;
        if (this.config.moon && this.moon.alt > -3) {
            const m = this.moon, R = 20 * u * (this.config.moonSize || 1), x = m.x * W, y = cam.hor - Math.min(60, m.alt) / 62 * (cam.hor - this.H * 0.06), up = VillageLogic.smooth(-3, 3, m.alt), night = 0.45 + 0.55 * l.dark;
            soft(x, y, R * 7, R * 7, [0.62, 0.72, 1], 0.34 * m.illum * up * l.dark);
            g.save(); g.translate(x, y); g.globalAlpha = up * night;
            const waxing = m.phase < 0.5, k = Math.cos(m.phase * 6.2832);
            if (!waxing) g.scale(-1, 1);
            const disc = g.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R); disc.addColorStop(0, '#fffdf2'); disc.addColorStop(1, '#e8e4d6');
            g.fillStyle = disc; g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false); g.ellipse(0, 0, Math.abs(k) * R, R, 0, Math.PI / 2, -Math.PI / 2, k > 0); g.fill();
            g.restore();
        }
        const drift = this.time * 2.2 * u * (0.4 + this.config.wind);
        for (const c of this.clouds) {
            const span = W + 600 * u, x = ((c.x + drift * c.v) % span + span) % span - 300 * u, near = Math.exp(-(((x - gx) / (W * 0.45)) ** 2));
            soft(x, c.y - c.h * 0.35, c.w, c.h, mix(l.cloudTop0, l.cloudTop1, near), 0.5);
            soft(x + c.dx, c.y + c.h * 0.45, c.w * 0.85, c.h * 0.65, mix(l.cloudLow0, l.cloudLow1, near), 0.35 + 0.35 * near);
        }
        g.globalCompositeOperation = 'multiply'; g.fillStyle = '#808080'; g.fillRect(0, 0, W, bottom); g.globalCompositeOperation = 'source-over';
    }

    // ---- Per frame ----------------------------------------------------------------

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

    update(dt) {
        const cfg = this.config;
        this.time += dt;
        this.updateSky();
        this.since = this.sinceLighting();
        this.updateMidnight();
        // A new evening: whatever was lit or put out by hand is left to the lamplighter again.
        if (this.host.now().toDateString() !== this.day && !this.next) { this.day = this.host.now().toDateString(); if (this.host.now().getHours() >= 12) for (const g of this.scene.groups) g.forced = null; }
        for (const k of Object.keys(this.fx)) this.fx[k] += Math.sign(this.fxTarget[k] - this.fx[k]) * Math.min(Math.abs(this.fxTarget[k] - this.fx[k]), dt * 0.6);
        this.gust = Math.max(0, this.gust - dt * 0.25);
        this.wind = cfg.wind * (0.5 + 0.5 * Math.sin(this.time * 0.13) + 0.3 * Math.sin(this.time * 0.41 + 1)) + this.gust * 2.4;
        if ((this.lostCheck = (this.lostCheck || 0) + dt) > 2 && !this.next) { this.lostCheck = 0; if (this.paintLost()) { this.recoveries = (this.recoveries || 0) + 1; console.warn('ice-lanterns: the painting was lost; painting it again'); this.rebuild(true); return; } }
        this.updateLighter(dt);
        this.updateGroups(dt);
        this.updateSnow(dt);
        this.updateSmoke(dt);
        if (this.cast) this.cast.update(dt);
    }

    // The lamplighter, walking the route with a taper while the lanterns are being lit.
    updateLighter(dt) {
        const since = this.since, rt = this.L.route;
        this.lighterNow = null;
        if (!this.config.lamplighter || !(since >= 0) || since > rt.total + 2 || this.light.dark < 0.22) return;
        const w = IceLogic.lighter(rt, since);
        if (!w || w.state === 'done') return;
        this.lighterNow = w;
        const f = this.lighterFig ||= { L: [0.3, 0.3, 0.4, 0], lt: 0, look: { coat: [0.24, 0.2, 0.17], legs: [0.12, 0.1, 0.1], hat: [0.34, 0.15, 0.07], scarf: [0.82, 0.62, 0.2], skin: [0.9, 0.72, 0.6], mitts: [0.34, 0.15, 0.07], long: true, bobble: false, fur: true }, fade: 1 };
        // Turning to the next lantern as someone walking does, not on the spot.
        const turn = f.a == null ? 0 : Math.atan2(Math.sin(w.heading - f.a), Math.cos(w.heading - f.a));
        f.a = f.a == null ? w.heading : f.a + Math.sign(turn) * Math.min(Math.abs(turn), dt * 3);
        f.x = w.x; f.d = w.d; f.state = w.state; f.bend = w.bend || 0; f.moving = w.state === 'walk'; f.ph = (w.walked / 1.0) % 1; f.speed = w.state === 'walk' ? IceLogic.WALK : 0;
    }

    flakeCount() { return Math.round(380 * this.config.snowfall * this.density() * Math.min(2.2, this.W * this.H / 1.3e6 + 0.35)); }
    updateSnow(dt) {
        const { W, H } = this, want = this.flakeCount(), u = this.cam.u;
        const make = top => { const d = Math.random(); return { x: Math.random() * (W + 200) - 100, y: top ? -10 : Math.random() * H, d, r: (0.6 + d * d * 2.2) * u, v: (24 + d * 56) * u, sway: Math.random() * 6.28, f: 0.6 + Math.random() }; };
        while (this.flakes.length < want) this.flakes.push(make(this.flakes.length > want * 0.2 && this.time > 0.5));
        if (this.flakes.length > want) this.flakes.length = Math.max(want, this.flakes.length - Math.ceil(dt * 60));
        for (const f of this.flakes) {
            f.y += f.v * dt; f.x += (this.wind * (22 + 46 * f.d) + Math.sin(this.time * f.f + f.sway) * 7) * u * dt;
            if (f.y > H + 6) Object.assign(f, make(true));
            if (f.x > W + 110) f.x -= W + 210; else if (f.x < -110) f.x += W + 210;
        }
    }

    seedSmoke() { if (this.config.smoke) for (let i = 0; i < 240; i++) this.updateSmoke(0.12); }
    updateSmoke(dt) {
        const T = this.scene;
        if (!this.config.smoke) { this.puffs.length = 0; return; }
        for (const s of T.smokes) {
            s.t = (s.t ?? Math.random()) + dt * 2.6;
            if (s.t >= 1 && this.puffs.length < 120 * this.density() + 30) { s.t = 0; this.puffs.push({ s, x: s.x, y: s.y, age: 0, life: 5 + Math.random() * 3, k: s.s / 40, wob: Math.random() * 6.28 }); }
        }
        for (let i = this.puffs.length - 1; i >= 0; i--) {
            const p = this.puffs[i];
            p.age += dt;
            const t = p.age / p.life;
            if (t >= 1) { this.puffs[i] = this.puffs[this.puffs.length - 1]; this.puffs.pop(); continue; }
            p.y -= (24 - 9 * t) * p.k * dt;
            p.x += (this.wind * 14 * (0.3 + t) + Math.sin(p.wob + p.age * 1.3) * 3) * p.k * dt;
        }
    }

    // ---- Drawing ------------------------------------------------------------------

    draw(now) {
        const { ctx } = this, T = this.scene, l = this.light, u = this.cam.u;
        const [kx, ky, tx, ty] = this.fit();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        ctx.imageSmoothingQuality = 'high';
        ctx.setTransform(kx, 0, 0, ky, tx, ty);
        ctx.drawImage(T.lit, 0, 0, this.W, this.H);
        if (l.stars > 0.3 && T.openSky) {
            ctx.fillStyle = '#fff';
            for (let i = 0; i < T.openSky.length; i += 7) { const s = T.openSky[i], a = Math.sin(this.time * (1.2 + s.v * 2.4) + s.v * 40); if (a > 0.55) { ctx.globalAlpha = (a - 0.55) * 1.6 * l.stars; ctx.fillRect(s.x, s.y, 1.6 * u, 1.6 * u); } }
            ctx.globalAlpha = 1;
        }
        if (this.cast) { this.cast.drawScratches(ctx, now); this.cast.draw(ctx, this.time); }
        this.drawSmoke(ctx);
        this.drawSnow(ctx);
    }

    fit() {
        const cw = this.canvas.width, ch = this.canvas.height, kx = cw / this.W, ky = ch / this.H;
        if (Math.abs(kx - ky) < 0.01 * kx) return [kx, ky, 0, 0];
        const k = Math.max(kx, ky);
        return [k, k, (cw - this.W * k) / 2, ch - this.H * k];
    }

    smokeSprite() {
        if (!this.tintSmoke && this.smokeA) return;
        this.tintSmoke = false;
        const make = c => { const cv = VillagePlates.canvas(48, 48), g = cv.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24); gr.addColorStop(0, VillagePlates.css(c, 0.45)); gr.addColorStop(1, VillagePlates.css(c, 0)); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); return cv; };
        this.smokeA = make(this.light.smoke0);
    }
    drawSmoke(ctx) {
        if (!this.puffs.length) return;
        this.smokeSprite();
        for (const p of this.puffs) {
            const t = p.age / p.life, r = (4 + 22 * t) * p.k;
            ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) ** 1.2 * 0.8;
            ctx.drawImage(this.smokeA, p.x - r, p.y - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
    }
    drawSnow(ctx) {
        if (!this.flakes.length) return;
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.5; ctx.beginPath();
        for (const f of this.flakes) if (f.d < 0.5) ctx.rect(f.x, f.y, f.r * 1.7, f.r * 1.7);
        ctx.fill();
        ctx.globalAlpha = 0.78; ctx.beginPath();
        for (const f of this.flakes) if (f.d >= 0.5) { ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, 6.2832); }
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    // ---- Taps and keys ---------------------------------------------------------------

    tapAt(x, y) {
        const T = this.scene;
        if (!T) return;
        const [kx, ky, tx, ty] = this.fit(), dx = this.canvas.width / this.view.W, dy = this.canvas.height / this.view.H;
        x = (x * dx - tx) / kx; y = (y * dy - ty) / ky;
        if (this.cast && this.cast.tap(x, y)) return;
        // Nearest hit first: a lantern (light it, or put it out), a cabin's windows.
        for (let i = T.hits.length - 1; i >= 0; i--) {
            const h = T.hits[i];
            if (x < h.x0 || x > h.x1 || y < h.y0 || y > h.y1) continue;
            const g = h.group;
            if (!g) continue;
            const lit = g.level > 0.5;
            g.forced = !lit;
            if (!lit) g.flare = 1;
            else if (h.lantern != null && this.cast) { const o = this.cast.lanternOcc.find(o => o.l.i === h.lantern); if (o) this.cast.puff(o); }
            return;
        }
        // Open ice: somebody skates out to it.
        if (y > this.cam.hor + 4 && this.cast) {
            const z = this.cam.zAt(y), d = z * this.cam.zm, xm = this.cam.xAt(x, z);
            if (!this.L.onLand(xm, d)) this.cast.send(xm, d);
        }
    }

    // N: midnight now, with a short hush.
    midnightNow() {
        const style = this.config.midnight === 'off' ? 'year' : this.config.midnight;
        this.manual = { at: this.host.now().getTime() + 7000, hush: 7, lasts: style === 'year' ? 600 : 90, style };
        return style === 'year' ? '🕛 Midnight: hush… then the lake relights, and the year on the ice' : '🕛 Midnight: hush… then the lake relights from the shore';
    }
    lightAll() {
        const T = this.scene;
        if (!T) return null;
        const lanterns = T.groups.filter(g => g.kind === 'lantern'), on = lanterns.filter(g => g.level > 0.5).length < lanterns.length / 2;
        for (const g of lanterns) { g.forced = on; if (on) g.flare = 1; }
        return on ? '🕯️ Every lantern lit' : '🌑 Every lantern out';
    }
    sendSkater() { if (!this.cast) return null; const s = this.cast.addSkater(false); s.fade = 0; return '⛸️ A skater'; }
    flurry() { this.gust = 1; return '🌬️ A flurry'; }
    repaint() { this.scene = null; this.rebuild(); return '🖌️ Painting it again'; }
    report() {
        const d = this.sky, pad = n => String(n).padStart(2, '0'), lit = this.scene ? this.scene.groups.filter(g => g.kind === 'lantern' && g.level > 0.5).length : 0, all = this.L ? this.L.lanterns.length : 0;
        const when = this.cal.newYear ? 'New Year’s Eve' : HarvestSky.moonTitle(d, this.moon.age);
        const mid = this.mid ? (this.mid.tm < 0 ? ' · the hush before midnight' : this.mid.front < this.reach ? ' · the lake relighting' : this.candles ? ` · ${this.candleYear} on the ice` : '') : '';
        const who = this.cast ? this.cast.skaters.filter(s => !s.leaving).length : 0;
        return `🕯️ ${d.getHours()}:${pad(d.getMinutes())} · ${when} · ${lit} of ${all} lanterns lit · ${who} on the ice${this.lighterNow ? ' · the lamplighter is out' : ''}${mid}`;
    }
}
