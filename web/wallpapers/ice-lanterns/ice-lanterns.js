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

class IceLanternsAnimationManager extends PaintedOutdoors {
    constructor(host) {
        super(host, 'ice-lanterns', { reflections: 'reflections' });
        this.light = this.unpinked(VillageLogic.light(-20, 0));
        this.mid = null; this.manual = null; this.candles = null;
        this.bright = this.config.brightness ?? 1;
        this.boot = host.now().getTime();
    }

    // ---- Settings -------------------------------------------------------------

    // Live changes from the panel: what is in the painting means painting it
    // again (the old one stays up meanwhile); the rest takes effect at once.
    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        if (changed(['lanterns', 'kinds', 'cabin', 'horizon', 'brush'])) { this.rebuildAt = performance.now() + 300; return; }
        if (changed(['sky', 'moonPhase'])) { this.pinKey = null; this.cycleBase = this.host.now().getTime(); }
        if (changed(['clouds'])) this.buildClouds();
        if (changed(['stars'])) this.buildStars();
        if (changed(['midnight', 'midnightWhen', 'demoMinutes'])) { this.manual = null; this.late = null; }
        this.bright = config.brightness ?? 1;
        if (this.scene) for (const g of this.scene.groups) g.shown = -1;
        this.dirty = 'all';
    }

    // ---- Layout and baking ------------------------------------------------------

    // Lay the lake out for this window and start painting it.
    compose({ W, H, bottom }) {
        const config = this.config, cam = IceLogic.camera(W, H, bottom, config.horizon);
        cam.bands = [1e6];
        const L = IceLogic.layout(cam, config, WP.seededRandom(Math.round(W * 3 + H * 7) + 1231));
        L.glow = { x: 0.3, y: cam.hor - 90 * cam.u };
        const P = this.plates(cam, 20270101, { x: L.glow.x * W, y: L.glow.y });
        IceArt.compose(P, L, config);
        this.reach = Math.max(60, ...L.lanterns.map(l => l.wave)) + 6;
        this.bake(P, L, { air: IceLantern.AIR });
    }

    show() {
        super.show();
        this.P = this.next.P;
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

    painted() { if (this.cast) this.cast.bareGrid(); }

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

    // ---- Time and light ---------------------------------------------------------

    // The shared light, with its rose dusks turned amber (or blue).
    unpinked(l, sunAlt = -20) {
        const k = IceLogic.duskK(sunAlt);
        for (const key of ['sky0', 'sky1', 'sky2', 'sky3', 'sky4', 'amb', 'keyA', 'keyB', 'haze0', 'haze1', 'glow', 'glowIn', 'cloudTop0', 'cloudTop1', 'cloudLow0', 'cloudLow1', 'ice', 'smoke0', 'smoke1', 'vignette']) if (l[key]) l[key] = IceLogic.unpink(l[key], k);
        return l;
    }

    pinned(mode, now) {
        if (mode === 'dusk') return this.afterSunset(now, 0.55);
        if (mode === 'evening') return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 21, 30);
        return HarvestSky.pinned(mode === 'day' ? 'day' : 'night', now, this.pinAge());
    }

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
        if (mode === 'dusk') return (now.getTime() - this.cycleBase) / 1000;      // since it came up, or was set to dusk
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
        let at, hush = IceLogic.MIDNIGHT.hush, lasts = cfg.midnight === 'year' ? IceLogic.MIDNIGHT.numeralsFor : 120;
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
        for (const g of this.scene.groups) {
            const w = this.wantOf(g);
            g.want = w.want; g.flare = Math.max(w.flare, (g.flare || 0) - dt * 0.8);
            // A lantern being lit comes up fast; one guttering goes down slowly.
            const rate = g.kind === 'lantern' ? (g.want > g.level ? 4 : 1.2) : 2.6;
            if (g.level !== g.want) g.level += (g.want - g.level) * Math.min(1, dt * rate);
            if (Math.abs(g.level - g.want) < 0.01) g.level = g.want;
            if (Math.abs(g.level - g.shown) < 0.04 && !(g.level === g.want && g.shown !== g.want)) continue;
            this.showLevel(g);
        }
    }

    relight(rect) {
        this.scene.step(this.light, (g, l) => this.drawSky(g, l), rect, { reflections: this.fx.reflections });
        if (this.cast) this.cast.scratchDirty = true;
    }

    // The sky, into the light plate at half strength: it is its own light.
    drawSky(g, l) {
        const { W } = this, cam = this.cam, u = cam.u, T = this.scene, bottom = cam.hor + 14;
        g.fillStyle = this.skyGradient(g, l, bottom); g.fillRect(0, 0, W, bottom);
        const gx = T.glowAt.x, gy = T.glowAt.y;
        if (l.glowA > 0.01) { this.soft(g, gx, gy, 640 * u, 280 * u, l.glow, l.glowA); this.soft(g, gx, gy + 6 * u, 280 * u, 120 * u, l.glowIn, Math.min(1, l.glowA * 1.15)); }
        // The stars, brighter in the hush before midnight.
        const hush = this.mid && this.mid.tm < 30 ? this.mid.dim * 0.35 : 0;
        if (l.stars > 0.02) for (const s of this.stars) { g.globalAlpha = Math.min(1, s.a * l.stars * (1 - 0.6 * s.y / cam.hor) * (1 + hush)); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.2832); g.fill(); }
        g.globalAlpha = 1;
        this.drawMoon(g, l, 20, 0.06);
        this.drawClouds(g, l, 0.5, 0.35);
        this.halve(g, bottom);
    }

    // ---- Per frame ----------------------------------------------------------------

    update(dt) {
        this.time += dt;
        this.updateSky();
        this.since = this.sinceLighting();
        this.updateMidnight();
        // A new evening: whatever was lit or put out by hand is left to the lamplighter again.
        if (this.host.now().toDateString() !== this.day && !this.next) { this.day = this.host.now().toDateString(); if (this.host.now().getHours() >= 12) for (const g of this.scene.groups) g.forced = null; }
        this.easeEffects(dt);
        this.updateWind(dt);
        if (this.recover(dt)) return;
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

    makeFlake(top) {
        const d = Math.random(), u = this.cam.u;
        return { x: Math.random() * (this.W + 200) - 100, y: top ? -10 : Math.random() * this.H, d, r: (0.6 + d * d * 2.2) * u, v: (24 + d * 56) * u, sway: Math.random() * 6.28, f: 0.6 + Math.random() };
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
        const { ctx } = this;
        this.drawPainting(ctx);
        this.drawOpenSky(ctx);
        if (this.cast) { this.cast.drawScratches(ctx, now); this.cast.draw(ctx, this.time); }
        this.drawSmoke(ctx);
        this.drawSnow(ctx);
    }

    drawSmoke(ctx) {
        if (!this.puffs.length) return;
        if (this.tintSmoke || !this.smokeA) { this.tintSmoke = false; this.smokeA = this.smokeSprite(this.light.smoke0, 0.45); }
        for (const p of this.puffs) {
            const t = p.age / p.life, r = (4 + 22 * t) * p.k;
            ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) ** 1.2 * 0.8;
            ctx.drawImage(this.smokeA, p.x - r, p.y - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
    }
    drawSnow(ctx) { super.drawSnow(ctx, 0.5, 0.78); }

    // ---- Taps and keys ---------------------------------------------------------------

    tapAt(x, y) {
        const T = this.scene;
        if (!T) return;
        [x, y] = this.toPainting(x, y);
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
    report() {
        const d = this.sky, pad = n => String(n).padStart(2, '0'), lit = this.scene ? this.scene.groups.filter(g => g.kind === 'lantern' && g.level > 0.5).length : 0, all = this.L ? this.L.lanterns.length : 0;
        const when = this.cal.newYear ? 'New Year’s Eve' : HarvestSky.moonTitle(d, this.moon.age);
        const mid = this.mid ? (this.mid.tm < 0 ? ' · the hush before midnight' : this.mid.front < this.reach ? ' · the lake relighting' : this.candles ? ` · ${this.candleYear} on the ice` : '') : '';
        const who = this.cast ? this.cast.skaters.filter(s => !s.leaving).length : 0;
        return `🕯️ ${d.getHours()}:${pad(d.getMinutes())} · ${when} · ${lit} of ${all} lanterns lit · ${who} on the ice${this.lighterNow ? ' · the lamplighter is out' : ''}${mid}`;
    }
}
