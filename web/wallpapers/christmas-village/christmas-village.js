// Christmas Village: Evergreen Hollow from the hill above the pond, as a
// painting. The rink at our feet, the green and its grand tree, Main
// Street's shops, the meetinghouse and the rows of houses, the mill on the
// brook, the tree farm up the left and the sledding hill in front of it,
// the woods with their glades, the mountain and the house on it, and every
// window and lamp lighting the snow in front of it (SPEC §10.41).
//
// The picture is brush strokes, laid once (village-bake.js) and lit by
// arithmetic on canvases, so the hour can turn without repainting:
//   - a bake, in slices of a few milliseconds a frame: on a first load the
//     picture paints itself, broad strokes first
//   - a light step, when the hour's colour has moved or a window has gone
//     on or off: about a dozen blends, no pixel read; only the rectangle
//     that changed, for a window
//   - a frame: one blit of the lit picture, then the cast (village-cast.js),
//     smoke, a few bulbs twinkling, the falling snow
// The sun and moon are the real ones for the date and hour (harvest-sky.js,
// through host.now(), so ?date= works).

class ChristmasVillageAnimationManager extends PaintedOutdoors {
    constructor(host) {
        super(host, 'christmas-village', { reflections: 'reflections', glints: 'moving-lights', aurora: 'aurora' });
        this.light = VillageLogic.light(-20, 0);
        this.aurora = 0;
        this.auroraWant = 0;
    }

    // ---- Settings -------------------------------------------------------------

    // Live changes from the panel. What is in the painting means painting it
    // again (the old one stays up meanwhile); the rest takes effect where it stands.
    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        if (changed(['village', 'houses', 'church', 'bridge', 'pond', 'bonfire', 'cabin', 'horizon', 'townTree', 'townTreeSize', 'lights', 'decorate', 'snowman', 'lamps', 'candles', 'style', 'brush', 'mice', 'cardinal', 'rabbits', 'treeFarm', 'bandstand', 'cocoa',
            'townName', 'townSign', 'houseStyles', 'housePaint', 'shops', 'store', 'inn', 'school', 'mill', 'trail', 'train', 'deer']) || !old.sledders !== !config.sledders || !old.bears !== !config.bears) { this.rebuildAt = performance.now() + 300; return; }      // once a slider has stopped moving
        if (changed(['sky', 'moonPhase', 'cycleMinutes'])) { this.pinKey = null; this.cycleBase = this.host.now().getTime() - this.time * 1000 * 86400 / (config.cycleMinutes * 60); }
        if (changed(['clouds'])) this.buildClouds();
        if (changed(['stars'])) this.buildStars();
        if (changed(['aurora'])) this.auroraWant = 0;
        if (this.cast) this.cast.settings(old, config);
        this.dirty = 'all';
    }

    onQuality() { super.onQuality(); if (this.cast) this.cast.trim(); }

    // ---- Layout and baking ------------------------------------------------------

    // Lay the town out for this window and start painting it.
    compose({ W, H, bottom }) {
        const config = this.config, cam = VillageLogic.camera(W, H, bottom, config.horizon);
        cam.bands = VillageLogic.BANDS;
        const L = VillageLogic.layout(cam, config, WP.seededRandom(Math.round(W * 3 + H * 17)));
        const P = this.plates(cam, 20261119, { x: L.glow.x * W, y: L.glow.y });
        this.season = VillageLogic.season(this.host.now());
        P.share = config.decorate === 'advent' ? this.season.advent : 1;
        VillageArt.compose(P, L, config);
        this.bake(P, L, { style: VillageLogic.LOOKS.includes(config.style) ? config.style : 'painted' });
    }

    show() {
        super.show();
        this.buildClouds(); this.buildStars();
        const random = WP.seededRandom(417);
        for (const g of this.scene.groups) {
            g.habit = VillageLogic.windowHabits(random);
            if (g.upstairs) { g.habit.dusk = Math.min(0.9, g.habit.dusk + 0.18); g.habit.bed += 0.7; }
            g.shown = -1;
        }
        this.updateSky();
        this.lampsStart();
        for (const g of this.scene.groups) g.level = g.want = this.wantOf(g);
        this.puffs = []; this.flakes = [];
        this.cast = typeof VillageCast === 'function' ? new VillageCast(this) : null;
        this.seedSmoke();
        this.dirty = 'all';
        this.stepLight(performance.now(), true);
    }

    buildStars() {
        const { W } = this, cam = this.cam, random = WP.seededRandom(88);
        this.stars = [];
        if (!this.config.stars) return;
        const n = Math.round(260 * Math.min(2, W / 1400));
        for (let i = 0; i < n; i++) this.stars.push({ x: random() * W, y: random() ** 1.3 * cam.hor, r: (0.5 + random() * 1.1) * cam.u, a: 0.4 + random() * 0.6, c: ['#ffffff', '#dfe8ff', '#fff2d8'][Math.floor(random() * 3)] });
    }
    buildClouds() {
        const { W } = this, cam = this.cam, random = WP.seededRandom(51);
        this.clouds = [];
        const n = Math.round((this.config.clouds ?? 4) * 22);
        for (let i = 0; i < n; i++) this.clouds.push({ x: random() * (W + 600 * cam.u) - 300 * cam.u, y: 10 * cam.u + random() * (cam.hor - 80 * cam.u), w: (90 + random() * 210) * cam.u, h: (10 + random() * 24) * cam.u, dx: (random() - 0.5) * 80 * cam.u, v: 0.6 + random() * 0.8 });
    }

    // ---- Time and light ---------------------------------------------------------

    // Dusk is the paintings' hour: the sun a little under the hill, the sky still alight.
    pinned(mode, now) { return mode === 'dusk' ? this.afterSunset(now, 0.31) : HarvestSky.pinned(mode, now, this.pinAge()); }

    updateSky() {
        const date = this.sky = this.skyDate();
        const b = HarvestSky.bodies(date, this.pinAge());
        this.sun = b.sun; this.moon = b.moon;
        if (!this.config.moon) this.moon.light = 0;
        this.light = VillageLogic.light(this.sun.alt, this.moon.light);
        // A pinned night or dusk is an evening as far as the town goes: people up, the store open.
        this.hour = this.config.sky === 'night' ? 19.75 : date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
        const key = VillageLogic.lightKey(this.light, 3) + '|' + Math.round(this.lightsOn() * 20);
        if (key !== this.lightKey) { this.lightKey = key; this.dirty = 'all'; this.tintSmoke = true; }
    }

    lightsOn() { return this.config.lights ? Math.max(this.config.lightsByDay ? 0.3 : 0, Math.min(1, this.light.dark * 2.5)) : 0; }

    // Whether a group of lights should be on.
    wantOf(g) {
        if (g.forced != null) return g.forced ? 1 : 0;
        const d = this.light.dark, cfg = this.config, eve = this.season?.eve, h = this.evening();
        switch (g.kind) {
            case 'window':
                if (!cfg.windows) return 0;
                if (g.church) return d > 0.3 && (h < 21.5 || (eve && h < 25)) ? 1 : 0;
                if (g.shop) return d > 0.12 && h < 21.2 ? 1 : 0;
                if (g.small) return d > 0.4 ? 1 : 0;
                return VillageLogic.windowLit(g.habit, this.hour, d, eve) ? 1 : 0;
            case 'porch': return d > 0.3 ? 1 : 0;
            case 'lamp': return cfg.lamps === false ? 0 : g.bridge ? (d > 0.33 ? 1 : 0) : (g.lit ? 1 : 0);
            case 'tree': return this.lightsOn();
            case 'fire': return this.fireOn() ? 1 : 0;
            default: return 0;
        }
    }
    // The fire burns while anyone might be skating by it.
    fireOn() { const h = this.evening(); return this.config.bonfire !== false && this.light.dark > 0.12 && (h < 23.6 || this.config.nightLife !== 'sleeps'); }

    // The street lamps: lit already if we arrive after dark; otherwise the
    // lamplighter's to light (the cast), with a fallback if he is not about.
    lampsStart() { for (const g of this.scene.groups) if (g.kind === 'lamp' && !g.bridge) g.lit = this.light.dark > 0.36; }
    updateLamps() {
        const d = this.light.dark, walk = this.config.lamplighter && this.cast?.lamplighterAbout();
        for (const g of this.scene.groups) {
            if (g.kind !== 'lamp' || g.bridge) continue;
            if (d < 0.25) g.lit = false;
            else if (!g.lit && g.forced == null && d > 0.36 && !walk) g.lit = true;
        }
    }

    relight(rect) {
        const on = this.lightsOn(), sets = { tree: on, trees: on, string: on, candle: this.config.candles !== false && this.light.dark > 0.3 ? 1 : 0 };
        this.scene.step(this.light, (g, l) => this.drawSky(g, l), rect, { reflections: this.config.reflections === false ? 0 : this.fx.reflections, sets, palette: this.palette() });
        if (this.cast) this.cast.stepped(rect);
    }

    palette() {
        const c = this.config, hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
        const sets = { classic: ['#ff3d2e', '#2fd05a', '#3f8cff', '#ffd23f', '#ff8a1e'], warm: ['#ffd28a', '#ffc46a', '#ffe0a8'], ice: ['#bfe4ff', '#8fc8ff', '#e8f6ff'], candy: ['#ff3d3d', '#ffffff'], jewel: ['#e0115f', '#0f9d6b', '#2a52be', '#f4c430', '#9966cc'] };
        const list = c.lightColors === 'custom' && c.lightPalette?.length ? c.lightPalette : sets[c.lightColors] || sets.classic;
        const key = list.join();
        if (key !== this.paletteKey) { this.paletteKey = key; this.paletteRGB = list.map(hex); }
        return this.paletteRGB;
    }

    // The sky, drawn into the light plate at half strength: it is its own
    // light, and the brushwork over it is the painting's.
    drawSky(g, l) {
        const { W } = this, cam = this.cam, u = cam.u, T = this.scene, bottom = cam.hor + 14;
        g.fillStyle = this.skyGradient(g, l, bottom); g.fillRect(0, 0, W, bottom);
        const gx = T.glowAt.x, gy = T.glowAt.y;
        if (l.glowA > 0.01) { this.soft(g, gx, gy, 640 * u, 300 * u, l.glow, l.glowA); this.soft(g, gx, gy + 6 * u, 280 * u, 130 * u, l.glowIn, Math.min(1, l.glowA * 1.15)); }
        // Stars, then the moon, then the clouds across both.
        if (l.stars > 0.02) for (const s of this.stars) { g.globalAlpha = s.a * l.stars * (1 - 0.6 * s.y / cam.hor); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.2832); g.fill(); }
        g.globalAlpha = 1;
        if (this.aurora > 0.01 && this.fx.aurora > 0.01) this.drawAurora(g, l);
        this.moonXY = this.drawMoon(g, l, 24, 0.07);
        this.drawClouds(g, l, 0.55, 0.4);
        this.halve(g, bottom);
    }

    drawAurora(g, l) {
        const { W } = this, cam = this.cam, u = cam.u, a = this.aurora * this.fx.aurora * l.stars;
        g.save(); g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 26; i++) {
            const k = i / 25, x = W * (0.08 + 0.84 * k) + 40 * u * Math.sin(this.time * 0.11 + k * 9), top = cam.hor * (0.16 + 0.12 * Math.sin(k * 7 + this.time * 0.07)), h = cam.hor * (0.42 + 0.2 * Math.sin(k * 13 + this.time * 0.05));
            const gr = g.createLinearGradient(0, top, 0, top + h), s = a * (0.5 + 0.5 * Math.sin(k * 21 + this.time * 0.23)) * 0.34;
            gr.addColorStop(0, `rgba(120,80,220,0)`); gr.addColorStop(0.35, `rgba(90,230,170,${s})`); gr.addColorStop(1, 'rgba(60,220,140,0)');
            g.fillStyle = gr; g.fillRect(x - 46 * u, top, 92 * u, h);
        }
        g.restore();
    }

    // ---- Per frame ----------------------------------------------------------------

    update(dt) {
        const cfg = this.config;
        this.time += dt;
        this.updateSky();
        if (this.host.now().toDateString() !== this.day && !this.next) { for (const g of this.scene.groups) g.forced = null; this.rebuild(); }
        this.easeEffects(dt);
        this.updateWind(dt);
        // Northern lights, on a dark night, now and then.
        if (cfg.aurora === 'always') this.auroraWant = 1;
        else if (cfg.aurora === 'never') this.auroraWant = 0;
        else if (this.light.stars > 0.9 && this.chance(1.5, dt)) this.auroraWant = this.auroraWant ? 0 : 1;
        const was = this.aurora;
        this.aurora += Math.sign(this.auroraWant - this.aurora) * Math.min(Math.abs(this.auroraWant - this.aurora), dt * 0.12);
        if ((this.aurora > 0.01 || was > 0.01) && this.light.stars > 0.05 && this.fx.aurora > 0.01 && performance.now() - this.lastStep > 220) this.smudge([0, 0, this.W, this.cam.hor + 14]);
        if (this.recover(dt)) return;
        this.updateLamps();
        this.updateGroups(dt);
        this.updateSnow(dt);
        this.updateSmoke(dt);
        if (this.cast) this.cast.update(dt);
    }

    flakeCount() { return super.flakeCount(430); }
    puffCap() { return 260 * this.density() + 40; }

    // ---- Drawing ------------------------------------------------------------------

    // Now and then a bulb burns brighter.
    drawTwinkle(ctx) {
        const T = this.scene, on = this.lightsOn(), speed = this.config.twinkle;
        if (on < 0.05 || !(speed || this.cast?.jingle) || !T.bulbs.length) return;
        const pal = this.palette(), jingle = this.cast ? this.cast.jingle : 0;
        ctx.globalCompositeOperation = 'lighter';
        for (const b of T.bulbs) {
            if (b.set === 'candle') continue;
            // A shaken tree flashes all over for a moment.
            const a = jingle > 0 && b.set === 'tree' ? 0.72 + 0.28 * Math.sin(this.time * 16 + b.phase * 40) * Math.min(1, jingle) : Math.sin(this.time * speed * (1.4 + b.phase * 2.2) + b.phase * 40);
            if (a < 0.72) continue;
            const c = pal[b.i % pal.length];
            ctx.globalAlpha = (a - 0.72) * 3 * on;
            ctx.fillStyle = `rgb(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0})`;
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
        // The nearest thing under the finger: hits were recorded far to near.
        for (let i = T.hits.length - 1; i >= 0; i--) {
            const h = T.hits[i];
            if (x < h.x0 || x > h.x1 || y < h.y0 || y > h.y1) continue;
            if (h.kind === 'tree') { if (this.cast) this.cast.shake(); return; }
            if (h.kind === 'snowman') { if (this.cast) this.cast.caught(); return; }
            const groups = h.groups || (h.group ? [h.group] : []);
            if (!groups.length) continue;
            const lit = groups.some(g => g.level > 0.5);
            for (const g of groups) { g.forced = !lit; if (g.kind === 'lamp') g.lit = !lit; }
            return;
        }
        if (y < this.cam.hor * 0.8 && this.light.stars > 0.5 && this.cast) this.cast.shoot(x, y);
    }

    callAurora() { this.auroraWant = this.auroraWant ? 0 : 1; return this.light.stars > 0.5 ? (this.auroraWant ? '🌌 Northern lights' : '🌌 The lights fade') : '🌌 Northern lights: after dark'; }
    callSleigh() { return this.cast ? this.cast.callSleigh() : null; }
    callCarollers() { return this.cast ? this.cast.callCarollers() : null; }
    callHorse() { return this.cast ? this.cast.callHorse() : null; }
    callLamplighter() { return this.cast ? this.cast.callLamplighter() : null; }
    callBears() { return this.cast ? this.cast.callBears() : null; }
    // The next look: the same town drawn another way. Saved, as the panel would.
    nextLook() {
        const looks = VillageLogic.LOOKS, style = looks[(looks.indexOf(this.config.style) + 1) % looks.length], config = { ...this.config, style };
        WP.settings.save(config); this.applySettings(config);
        return { painted: '🎨 A painting', bricks: '🧱 Toy bricks', storybook: '📖 A storybook', picturebook: '✏️ A picture-book' }[style];
    }

    report() {
        const d = this.sky, s = this.season, pad = n => String(n).padStart(2, '0');
        const when = s.eve ? 'Christmas Eve' : s.day ? 'Christmas Day' : s.daysTo > 0 ? `${s.daysTo} day${s.daysTo === 1 ? '' : 's'} to Christmas` : `${-s.daysTo} days since Christmas`;
        return `🕰️ ${d.getHours()}:${pad(d.getMinutes())} in ${String(this.config.townName || '').trim() || 'the village'} · ${when} · ${HarvestSky.moonTitle(d, this.moon.age)}`;
    }
}
