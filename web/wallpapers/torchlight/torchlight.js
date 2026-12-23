// Torchlight Descent: an alpine valley at nightfall, as a painting, and a
// line of skiers with flaming torches snaking down the mountain in
// switchbacks, every torch lighting the snow it passes (SPEC §10.42).
//
// Christmas Village's method, on a mountain (village-plates.js,
// village-bake.js): the picture is brush strokes laid once and lit by
// arithmetic on canvases, so the hour can turn without repainting:
//   - a bake, in slices of a few milliseconds a frame: on a first load the
//     picture paints itself, broad strokes first
//   - a light step, when the hour's colour has moved or a window has gone
//     on or off: about a dozen blends, no pixel read
//   - a frame: one blit of the lit picture, then the cast (torch-cast.js):
//     every torch's pool of light at once, the skiers, cats, the dog, the
//     snowcat, the lift, fireworks; smoke, a few bulbs, the falling snow
// The sun and moon are the real ones (harvest-sky.js, through host.now(),
// so ?date= works); New Year's Eve and Christmas come from the same clock.

class TorchlightAnimationManager extends PaintedOutdoors {
    constructor(host) {
        super(host, 'torchlight', { glints: 'moving-lights' });
        this.light = VillageLogic.light(-20, 0);
        this.cal = TorchLogic.calendar(host.now());
    }

    // ---- Settings -------------------------------------------------------------

    // Live changes from the panel: what is in the painting means painting it
    // again (the old one stays up meanwhile); the rest takes effect at once.
    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        if (changed(['horizon', 'chalets', 'chapel', 'inn', 'innName', 'tree', 'treeLights', 'nearLights', 'lamps', 'candles', 'wreaths', 'snowcat', 'lift', 'brush'])) { this.rebuildAt = performance.now() + 300; return; }
        if (changed(['sky', 'moonPhase', 'cycleMinutes'])) { this.pinKey = null; this.cycleBase = this.host.now().getTime() - this.time * 1000 * 86400 / (config.cycleMinutes * 60); }
        if (changed(['clouds'])) this.buildClouds();
        if (changed(['stars'])) this.buildStars();
        if (this.cast && changed(['cats', 'windowCat', 'dog', 'catSize'])) this.cast.build();
        this.dirty = 'all';
    }

    descentsAllowed() { return this.config.descents !== 'tap' && this.config.descents !== 'newyear'; }

    // ---- Layout and baking ------------------------------------------------------

    // Lay the valley out for this window and start painting it.
    compose({ W, H, bottom }) {
        this.cal = TorchLogic.calendar(this.host.now());
        const config = this.paintConfig();
        const cam = TorchLogic.camera(W, H, bottom, config.horizon);
        cam.bands = TorchLogic.BANDS;
        const L = TorchLogic.layout(cam, config);
        const P = this.plates(cam, 20261231, { x: L.glow.x * W, y: L.glow.y });
        TorchArt.compose(P, L, config);
        this.bake(P, L);
    }
    // What the painting needs to know beyond the settings: whether it is the season for candles.
    paintConfig() {
        const c = this.config, cal = this.cal;
        return { ...c, candlesOn: c.candles === 'always' || (c.candles === 'season' && cal.season), tree: c.tree === 'always' || (c.tree === 'season' && cal.season) ? undefined : false };
    }

    show() {
        super.show();
        this.scene.track = this.L.track;
        this.buildClouds(); this.buildStars();
        const random = WP.seededRandom(417);
        for (const g of this.scene.groups) { g.habit = VillageLogic.windowHabits(random); if (g.upstairs) { g.habit.dusk = Math.min(0.9, g.habit.dusk + 0.18); g.habit.bed += 0.7; } g.shown = -1; }
        this.updateSky();
        for (const g of this.scene.groups) g.level = g.want = this.wantOf(g);
        this.puffs = []; this.flakes = [];
        const keep = this.cast;
        this.cast = new TorchCast(this);
        // A new painting of the same valley keeps whoever was coming down.
        if (keep && keep.proc && !keep.proc.done && keep.T.track.length === this.scene.track.length) { this.cast.proc = keep.proc; this.cast.spots = keep.spots; this.cast.figure = keep.figure; this.cast.planted = keep.planted; }
        this.seedSmoke();
        this.dirty = 'all';
        this.stepLight(performance.now(), true);
    }

    // A quarter-size copy of the painting, for the fireworks' flash.
    painted() {
        const T = this.scene, c = VillagePlates.canvas(Math.ceil(T.pw / 4), Math.ceil(T.ph / 4));
        c.getContext('2d').drawImage(T.paint, 0, 0, c.width, c.height);
        T.paintHalf = c;
    }

    buildStars() {
        const { W } = this, cam = this.cam, random = WP.seededRandom(88);
        this.stars = [];
        if (!this.config.stars) return;
        const n = Math.round(320 * Math.min(2, W / 1400));
        for (let i = 0; i < n; i++) this.stars.push({ x: random() * W, y: random() ** 1.2 * cam.hor, r: (0.5 + random() * 1.1) * cam.u, a: 0.4 + random() * 0.6, c: ['#ffffff', '#dfe8ff', '#fff2d8'][Math.floor(random() * 3)] });
    }
    buildClouds() {
        const { W } = this, cam = this.cam, random = WP.seededRandom(51);
        this.clouds = [];
        const n = Math.round((this.config.clouds ?? 3) * 18);
        for (let i = 0; i < n; i++) this.clouds.push({ x: random() * (W + 600 * cam.u) - 300 * cam.u, y: 10 * cam.u + random() * (cam.hor * 0.55), w: (90 + random() * 210) * cam.u, h: (10 + random() * 22) * cam.u, dx: (random() - 0.5) * 80 * cam.u, v: 0.6 + random() * 0.8 });
    }

    // ---- Time and light ---------------------------------------------------------

    // Dusk is the paintings' hour, and the torches': the sun gone, the peaks still alight.
    pinned(mode, now) { return mode === 'dusk' ? this.afterSunset(now, 0.5) : HarvestSky.pinned(mode, now, this.pinAge()); }

    updateSky() {
        const date = this.sky = this.skyDate();
        const b = HarvestSky.bodies(date, this.pinAge());
        this.sun = b.sun; this.moon = b.moon;
        if (!this.config.moon) this.moon.light = 0;
        this.light = VillageLogic.light(this.sun.alt, this.moon.light);
        this.hour = this.config.sky === 'night' || this.config.sky === 'dusk' ? 19.5 : date.getHours() + date.getMinutes() / 60;
        const key = VillageLogic.lightKey(this.light, 3) + '|' + Math.round(this.lightsOn() * 20);
        if (key !== this.lightKey) { this.lightKey = key; this.dirty = 'all'; this.tintSmoke = true; }
    }
    lightsOn() { return Math.min(1, this.light.dark * 2.5); }

    wantOf(g) {
        if (g.forced != null) return g.forced ? 1 : 0;
        const d = this.light.dark, h = this.evening(), cal = this.cal, late = cal.newYear || cal.christmas;
        switch (g.kind) {
            case 'window': return this.config.windows === false ? 0 : VillageLogic.windowLit(g.habit, this.hour, d, late) ? 1 : 0;
            // The inn keeps late hours; the floors above go to bed first. New Year's Eve, nobody does.
            case 'inn': return d > 0.12 && (late || h < (g.floor ? 23.4 : 24.5) || h >= 30) ? 1 : 0;
            case 'chapel': return d > 0.3 && (h < 21.5 || (cal.christmas && h < 25.5) || (cal.newYear && h < 24.6)) ? 1 : 0;
            case 'hut': return d > 0.25 || (this.cast?.proc && !this.cast.proc.done) ? 1 : 0;
            case 'porch': case 'lamp': return d > 0.3 ? 1 : 0;
            case 'tree': return this.lightsOn();
            default: return 0;
        }
    }

    relight(rect) {
        const on = this.lightsOn(), sets = { tree: on, trees: on, string: on, candle: this.light.dark > 0.3 ? 1 : 0 };
        this.scene.step(this.light, (g, l) => this.drawSky(g, l), rect, { reflections: 0, sets, palette: this.palette() });
    }

    palette() {
        const sets = { classic: ['#ff3d2e', '#2fd05a', '#3f8cff', '#ffd23f', '#ff8a1e'], warm: ['#ffd28a', '#ffc46a', '#ffe0a8'], ice: ['#bfe4ff', '#8fc8ff', '#e8f6ff'] }, list = sets[this.config.treeColors] || sets.warm;
        const key = list.join(), hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
        if (key !== this.paletteKey) { this.paletteKey = key; this.paletteRGB = list.map(hex); }
        return this.paletteRGB;
    }

    // The sky, into the light plate at half strength: it is its own light.
    drawSky(g, l) {
        const { W } = this, cam = this.cam, u = cam.u, T = this.scene, bottom = cam.hor + 14;
        g.fillStyle = this.skyGradient(g, l, bottom); g.fillRect(0, 0, W, bottom);
        const gx = T.glowAt.x, gy = T.glowAt.y;
        if (l.glowA > 0.01) { this.soft(g, gx, gy, 640 * u, 300 * u, l.glow, l.glowA); this.soft(g, gx, gy + 6 * u, 280 * u, 130 * u, l.glowIn, Math.min(1, l.glowA * 1.15)); }
        if (l.stars > 0.02) for (const s of this.stars) { g.globalAlpha = s.a * l.stars * (1 - 0.6 * s.y / cam.hor); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.2832); g.fill(); }
        g.globalAlpha = 1;
        this.drawMoon(g, l, 22, 0.06);
        this.drawClouds(g, l, 0.55, 0.4);
        this.halve(g, bottom);
    }

    // ---- Per frame ----------------------------------------------------------------

    update(dt) {
        this.time += dt;
        this.cal = TorchLogic.calendar(this.host.now());
        this.updateSky();
        if (this.host.now().toDateString() !== this.day && !this.next) { for (const g of this.scene.groups) g.forced = null; this.rebuild(); }
        this.easeEffects(dt);
        this.updateWind(dt);
        if (this.recover(dt)) return;
        this.updateGroups(dt);
        this.updateSnow(dt);
        this.updateSmoke(dt);
        if (this.cast) this.cast.update(dt);
    }

    // ---- Drawing ------------------------------------------------------------------

    drawTwinkle(ctx) {
        const T = this.scene, on = this.lightsOn();
        if (on < 0.05 || !T.bulbs.length) return;
        const pal = this.palette();
        ctx.globalCompositeOperation = 'lighter';
        for (const b of T.bulbs) {
            if (b.set === 'candle') continue;
            const a = Math.sin(this.time * 1.6 * (1.4 + b.phase * 2.2) + b.phase * 40);
            if (a < 0.72) continue;
            const c = pal[b.i % pal.length];
            ctx.globalAlpha = (a - 0.72) * 3 * on; ctx.fillStyle = `rgb(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0})`;
            ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.6, 0, 6.2832); ctx.fill();
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    // ---- Taps and keys ---------------------------------------------------------------

    tapAt(x, y) {
        const T = this.scene;
        if (!T) return;
        // The window's px, as the painting on show's.
        [x, y] = this.toPainting(x, y);
        if (this.cast && this.cast.tap(x, y)) return;
        for (let i = T.hits.length - 1; i >= 0; i--) {
            const h = T.hits[i];
            if (x < h.x0 || x > h.x1 || y < h.y0 || y > h.y1) continue;
            const groups = h.groups || (h.group ? [h.group] : []);
            if (h.kind === 'hut') { this.descend(); return; }
            if (!groups.length) continue;
            const lit = groups.some(g => g.level > 0.5);
            for (const g of groups) g.forced = !lit;
            return;
        }
        // The mountain: send them down; the night sky: a rocket.
        const sl = T.spots.slope;
        if (sl && x > sl[0] && x < sl[2] && y > sl[1] && y < sl[3] && !this.inSky(x, y)) { this.descend(); return; }
        if (y < this.cam.hor * 0.9 && this.light.dark > 0.4 && this.config.fireworks !== 'never' && this.cast) this.cast.rocket(x, y);
    }
    // Whether (x, y) is open sky (above the mountain's outline there).
    inSky(x, y) {
        const o = this.L.outline;
        if (!o) return y < this.cam.hor;
        for (let i = 0; i < o.length - 1; i++) if (x >= o[i][0] && x <= o[i + 1][0]) return y < o[i][1] + (o[i + 1][1] - o[i][1]) * (x - o[i][0]) / (o[i + 1][0] - o[i][0]);
        return y < this.cam.hor;
    }

    descend() {
        if (!this.cast) return null;
        if (this.cast.proc && !this.cast.proc.done) return '🔥 They are on their way down';
        this.cast.start();
        return this.light.dark > 0.3 ? '🔥 Torches lit: here they come' : '🔥 Torches lit (they are brighter after dark)';
    }
    rockets() { if (!this.cast) return null; this.cast.volley(6); return '🎆 Fireworks'; }
    spellYear() { return this.cast ? this.cast.spell() : null; }
    groom() { const c = this.cast?.snowcat; if (!c) return '🚜 The snowcat is not out tonight'; if (c.state === 'parked') { c.t = 0; c.state = 'out'; c.s = this.scene.track.pts[Math.max(0, this.scene.track.faceEnd)].m + 4; c.dir = 1; return '🚜 Out to groom the run'; } c.state = 'home'; return '🚜 Back to the shed'; }
    report() {
        const d = this.sky, pad = n => String(n).padStart(2, '0'), cal = this.cal, p = this.cast?.proc;
        const when = cal.newYear ? 'New Year’s Eve' : cal.christmas ? 'Christmas' : HarvestSky.moonTitle(d, this.moon.age);
        const doing = p && !p.done ? (p.phase === 'gather' ? 'torches being lit at the hut' : p.phase === 'down' ? `${p.sk.filter(k => k.state === 'ski').length} torches on the mountain` : 'torches planted at the bottom') : 'nobody on the mountain';
        return `🕯️ ${d.getHours()}:${pad(d.getMinutes())} · ${when} · ${doing}`;
    }
}
