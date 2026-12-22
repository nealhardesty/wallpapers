// Aurora Cabin (SPEC §10.53). A lone log cabin in deep snow under the
// northern lights: its windows warm, their light lying in pools on the snow,
// smoke from the stone chimney drifting off over the frozen lake, the aurora's
// rayed curtains in green and teal over the open ridge beyond, and now and
// then reindeer along that ridge against it, a fox mousing in the meadow, a
// raccoon at the porch or a red squirrel in the day.
//
// One canvas. The painting (cabin-art.js) is four layers in plates (the
// sky's light, the lamps', the decorations', the aurora's), brushed over the
// first seconds; they are composited into three canvases only when a light's
// level or the page's scroll moves. A frame is the sky, the aurora (drawn
// every frame as ribbons, in WebGL by cabin-aurora.js or in 2D), its reflection in
// the ice, the land, the lights and the smoke, the visitors, the drift in
// front, and the snow.

class AuroraCabinAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.t = 0;              // animation time (dt clamped)
        this.clock = 0;          // real elapsed time
        this.scroll = 0.5;
        this.flakes = [];
        this.smoke = [];
        this.sparks = [];
        this.fade = null;
        this.surge = { k: 0, f: 0.5, local: 0, rise: 0 };   // rise: what a surge has still to add (it comes up over a second, not in a frame)
        this.aurBuf = [];
        this.flurry = 0;
        this.house = { level: 1, want: 1 };     // the lamps: on, or switched off by a tap
        this.stats = { frames: 0, composites: 0, builds: 0, aurora: 0 };
        this.animals = [];
        this.prints = [];
        this.nextAnimalAt = CabinAnimals.nextVisit(this.config.animals, true, Math.random);
        const stored = Number(host.storage.get('seed'));
        this.seed = Number.isFinite(stored) && stored > 0 ? stored : 1;
        if (host.params.seed) this.seed = Number(host.params.seed) || this.seed;
    }

    q() { return this.quality || this.host.quality || {}; }
    density() { return this.q().density ?? 1; }
    look() {
        const s = this.config.sky;
        if (s === 'night' || s === 'day') return s;
        if (s === 'blue-hour') return 'dusk';
        return CabinLogic.lookAt(this.host.now());
    }
    festive() { return this.config.festive ? CabinLogic.festive(this.host.now()) : null; }
    decor() {
        const set = CabinLogic.decorFor(this.config, this.host.now());
        if (this.festive() === 'eve') set.add('candles');        // a candle in every window on Christmas Eve
        return set;
    }
    decorKey() { return [...this.decor()].sort().join(','); }

    // ---- Lifecycle --------------------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        this.canvas = document.createElement('canvas');
        Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');
        this.build();
        this.seedFlakes();
        this.planLightUp(true);
        this.listen();
        this.lastNow = 0;
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        cancelAnimationFrame(this.frameId);
        clearTimeout(this.resizeTimer);
        for (const off of this.listeners) off();
        this.listeners = [];
        this.canvas.remove();
        this.canvas = this.ctx = null;
        this.aurGL?.destroy(); this.aurGL = undefined;
    }

    listen() {
        const on = (target, type, fn) => { target.addEventListener(type, fn); this.listeners.push(() => target.removeEventListener(type, fn)); };
        on(window, 'resize', () => { clearTimeout(this.resizeTimer); this.resizeTimer = setTimeout(() => { this.build(); this.seedFlakes(); this.wake(); }, 250); });
        if (this.host.params.thumb) return;
        on(document, 'pointerdown', e => { this.pointerType = e.pointerType; });
        this.listeners.push(this.host.gestures({
            tap: (x, y) => { if (this.config.touch || this.pointerType === 'mouse') this.tapAt(x, y); },
        }));
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        if (changed(['sky', 'moon', 'festive']) || this.scene.decor !== this.decorKey()) this.rebuild();
        if (changed(['lights'])) this.tintDeco();
        if (changed(['animals'])) this.nextAnimalAt = this.clock + CabinAnimals.nextVisit(config.animals, true, Math.random);
        this.dirty = true;
        this.wake();
    }

    onQuality(quality) { this.quality = quality; this.auroraSize(); this.dirty = true; this.wake(); }
    onScroll(x) { this.scroll = x; this.dirty = true; this.wake(); }
    wake() { this.host.idleUntil(0); }

    // ---- The picture ----------------------------------------------------------------------------

    paintScale(W, H) {
        const cap = { low: 0.8, medium: 1.4, high: 2.6 }[this.q().tier] || 2.6;
        return Math.min(window.devicePixelRatio || 1, Math.sqrt(cap * 1e6 / (W * H)));
    }

    build() {
        if (!this.canvas) return;
        const dpr = this.dpr = window.devicePixelRatio || 1;
        const W = this.W = innerWidth, H = this.H = innerHeight;
        this.canvas.width = Math.round(W * dpr);
        this.canvas.height = Math.round(H * dpr);
        for (const k of ['skyC', 'landC', 'nearC', 'beast']) this[k] = this.surface(this[k]);
        this.scene = this.paint();
        this.fade = null;
        this.pending = null;
        this.afterScene();
        this.auroraSize();
        this.stats.builds++;
        this.dirty = true;
    }
    surface(c) { c = c || document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; return c; }

    // A scene for the current seed, look, day and decorations: the
    // underpainting now, the brushwork queued (the land first).
    paint() {
        const W = this.W, H = this.H, bottom = this.host.insets?.bottom || 0, now = this.host.now();
        const cam = CabinLogic.camera(W, H, bottom, { k: this.seed % 7 });
        const lay = CabinLogic.layout(this.seed, cam);
        const look = this.look(), festive = this.festive(), decor = this.decor(), ps = this.paintScale(W, H);
        const masks = Object.keys(AC_PATHS).map(kind => {
            const c = LoneArt.canvas(W * 0.5, H * 0.5), g = c.getContext('2d');
            g.setTransform(0.5, 0, 0, 0.5, 0, 0);
            return { kind, z: AC_PATHS[kind], c, g };
        });
        const pic = CabinArt.underpaint(cam, lay, { look, ps, moon: this.config.moon, phase: CabinLogic.moonPhase(now), decor, festive, morning: festive === 'day', masks });
        const scene = { cam, lay, look, festive, decor: [...decor].sort().join(','), decorSet: decor, ps, ...pic, gens: [], done: false, masks: Object.fromEntries(masks.map(m => [m.kind, m.c])) };
        const sizeK = H / 900;
        for (const name of ['land', 'near', 'hills', 'sky']) {
            const L = scene.layers[name];
            if (name === 'sky' && look === 'day') continue;      // a grey sky brushed is only noise
            scene.gens.push({ L, it: LoneArt.brush(L, { widths: CabinArt.WIDTHS[name].map(w => w * sizeK), seed: this.seed + name.length, tol: name === 'sky' ? 34 : name === 'hills' ? 52 : 64, jit: name === 'sky' ? 0.05 : 0.11 }) });
        }
        this.tintScene(scene);
        return scene;
    }
    // The weave of the canvas, worked into a brushed layer once: soft-light
    // grain, its alpha put back as it was.
    canvasGrain(L) {
        const c = L.amb; if (!c) return;
        this.grain = this.grain || LoneArt.grainTile(51);
        const keep = LoneArt.canvas(c.width, c.height); keep.getContext('2d').drawImage(c, 0, 0);
        const g = c.getContext('2d');
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'soft-light'; g.globalAlpha = L.name === 'sky' ? 0.12 : 0.2;
        g.fillStyle = g.createPattern(this.grain, 'repeat'); g.fillRect(0, 0, c.width, c.height);
        g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(keep, 0, 0);
        g.restore();
    }
    // The plates' lights in their colours, baked: the lamps amber, the
    // decorations the string lights' own, the aurora's light green.
    tintScene(sc) {
        const land = sc.layers.land;
        sc.warmT = this.tinted(land.warm || land.warmU, CabinLogic.LAMP, sc.warmT);
        sc.warmCut = this.cut(land.warm || land.warmU, [30, 105, 175], sc.warmCut);
        sc.decoT = land.decoU ? this.tinted(land.decoU, this.pool(), sc.decoT) : null;
        sc.decoCut = land.decoU && this.warmPalette() ? this.cut(land.decoU, [15, 70, 130], sc.decoCut) : null;
        for (const L of Object.values(sc.layers)) if (L.skyU) L.skyT = this.tinted(L.skyU, CabinLogic.AURORA_LIGHT, L.skyT);
    }
    pool() { return (CabinLogic.PALETTES[this.config.lights] || CabinLogic.PALETTES.warm).pool; }
    warmPalette() { return this.config.lights === 'warm' || this.config.lights === 'gold'; }
    // Where a warm light falls the cold light is drowned out: white, less
    // (plate × rgb), for multiplying over the land before the light is
    // added, so lamplit snow is gold rather than a pale mix of gold and blue.
    cut(src, rgb, into) {
        const t = this.tinted(src, rgb);
        if (!t) return null;
        const c = into && into.width === t.width && into.height === t.height ? into : LoneArt.canvas(t.width, t.height), g = c.getContext('2d');
        g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.globalCompositeOperation = 'difference'; g.drawImage(t, 0, 0);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0, c.width, c.height);
        g.globalCompositeOperation = 'source-over';
        return c;
    }
    // A plate × a colour, over black, cut back to the plate's own alpha (Lone Tree's tintLayer).
    tinted(src, rgb, into) {
        if (!src) return null;
        const c = into && into.width === src.width && into.height === src.height ? into : LoneArt.canvas(src.width, src.height), g = c.getContext('2d');
        g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(src, 0, 0);
        g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${rgb.join(',')})`; g.fillRect(0, 0, c.width, c.height);
        g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0);
        g.globalCompositeOperation = 'source-over';
        return c;
    }
    tintDeco() {
        for (const sc of [this.scene, this.pending]) if (sc?.layers.land.decoU) {
            sc.decoT = this.tinted(sc.layers.land.decoU, this.pool(), sc.decoT);
            sc.decoCut = this.warmPalette() ? this.cut(sc.layers.land.decoU, [15, 70, 130], sc.decoCut) : null;
        }
        this.makeSprites();
        this.dirty = true;
    }

    // After a scene goes up: where its lights are on the screen, the sprites.
    afterScene() {
        const sc = this.scene, cam = sc.cam, lay = sc.lay, P = (x, y, z) => CabinLogic.project(cam, x, y, z);
        const decor = sc.decorSet, cab = cam.cabin;
        const bulb = (b, i, set) => { const [x, y] = P(b.x, b.y, b.z); return { ...b, sx: x, sy: y, f: 1, set, i }; };
        this.bulbs = [
            ...(decor.has('eaves') ? lay.eaves.map((b, i) => bulb(b, i, 'eaves')) : []),
            ...(decor.has('porch') ? lay.porch.map((b, i) => bulb(b, i, 'porch')) : []),
            ...(decor.has('tree') ? lay.treeBulbs.map((b, i) => bulb(b, i, 'tree')) : []),
        ];
        this.bulbs.forEach((b, n) => { if (b.order === undefined) b.order = n / this.bulbs.length * 0.95; });
        // The windows' glass (for halos and taps) and the candles on their sills.
        this.windows = lay.ops.windows.map(w => {
            const at = (a, h) => w.wall === 'front' ? CabinLogic.cabinPoint(cab, a, 0, h) : CabinLogic.cabinPoint(cab, 0, a, h);
            const a0 = w.wall === 'front' ? w.u0 : w.v0, a1 = w.wall === 'front' ? w.u1 : w.v1;
            const c = at((a0 + a1) / 2, (w.h0 + w.h1) / 2), lo = at((a0 + a1) / 2, w.h0 + 0.02), e0 = at(a0, w.h0), e1 = at(a1, w.h1);
            const [x0, y1] = P(e0.x, e0.y, e0.z), [x1, y0] = P(e1.x, e1.y, e1.z);
            return { c: P(c.x, c.y, c.z), sill: P(lo.x, lo.y, lo.z), box: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], z: c.z, world: c };
        });
        // The flue's mouth, standing out of the cap's snow: smoke and sparks leave from it, not the chimney's face.
        const ch = lay.ops.chimney, top = CabinLogic.cabinPoint(cab, -ch.out / 2, (ch.v0 + ch.v1) / 2, ch.top + CabinArt.FLUE_TOP);
        this.chimney = { world: top, px: P(top.x, top.y, top.z), s: cam.fpx / top.z };
        const ln = CabinArt.lanternAt(cab, lay.ops);
        this.lantern = decor.has('lantern') ? { px: P(ln.x, ln.y, ln.z), s: cam.fpx / ln.z } : null;
        // The cabin's box on the screen (for taps).
        const pts = [[0, 0, 0], [cab.L, 0, 0], [0, cab.D, 0], [0, 0, CabinLogic.cabinRidge(cab)], [cab.L, 0, cab.hw], [0, -2.2, 0], [cab.L, -2.2, 0]].map(([u, v, h]) => { const q = CabinLogic.cabinPoint(cab, u, v, h); return P(q.x, q.y, q.z); });
        this.cabinBox = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
        this.treePx = decor.has('tree') ? { x: P(lay.tree.x, lay.tree.y, lay.tree.z)[0], foot: P(lay.tree.x, lay.tree.y, lay.tree.z)[1], top: P(lay.tree.x, lay.tree.y + lay.tree.h, lay.tree.z)[1] } : null;
        // Glints in the snow of the foreground: ice crystals catching the light as the eye moves.
        const dtop = sc.layers.near.top || (() => cam.Hu * 0.95), R = CabinLogic.rng(this.seed * 13 + 5), mix = CabinLogic.mix;
        this.glints = [];
        for (let i = 0; i < Math.round(60 * this.density()); i++) {
            const x = R() * this.W, y0 = cam.hY + (cam.H - cam.hY) * 0.62, y = R() < 0.5 ? mix(y0, dtop(x) - 4, R()) : mix(dtop(x) + 8, cam.H, R());
            this.glints.push({ x, y, ph: R() * 6.28, rate: 0.3 + R() * 0.9, r: 0.8 + R() * 1.4 });
        }
        this.curtains = CabinLogic.curtains(this.seed + new Date(this.host.now().getTime() - 12 * 3600e3).getDate(), 3);
        this.aurClock = this.aurClock || { t: (this.seed * 37.7) % 400, m: (this.seed * 53.3) % 400, pace: 0.5 };
        this.makeSprites();
    }

    makeSprites() {
        const dpr = this.dpr || 1, hex = CabinLogic.hexRgb, look = CabinArt.LOOKS[this.scene?.look || 'night'];
        this.halos = new Map();
        for (const c of [...this.colours(), '#fff2d6']) this.halos.set(c, LoneArt.glow(Math.ceil(7 * dpr), hex(c), 0.12, 0.08));
        this.flare = LoneArt.starburst(Math.ceil(26 * dpr), [255, 236, 200], 6);
        this.lampGlow = LoneArt.glow(64, CabinLogic.LAMP, 0.1, 0.18);
        this.flame = LoneArt.glow(24, [255, 200, 120], 0.25, 0.2);
        this.flakeSprite = this.scene?.look === 'day' ? CabinArt.dayFlake(16) : LoneArt.glow(16, look.flake, 0.3, 0.2);
        this.nearFlake = this.scene?.look === 'day' ? CabinArt.dayFlake(24, true) : this.flakeSprite;
        this.sparkSprite = LoneArt.glow(8, [255, 170, 80], 0.3, 0.1);
        // Smoke in three tones: lit by the sky, warmer near the flue, cooler and thinner high up.
        const sm = look.smoke;
        this.puffs = [LoneArt.lerp(sm, [150, 120, 96], 0.35), sm, LoneArt.lerp(sm, look.snow, 0.3)].map((c, i) => CabinArt.smokePuff(48, c, 7 + i));
        // The aurora's strips and veils, per teal mix, on an ordinary night and a strong one (its violet top).
        this.auroraSprites = [0.6, 1.4].map(a => [0, 0.5, 1].map(t => [CabinArt.auroraSprite(t, a), CabinArt.auroraSprite(t, a, true)]));
        this.under = CabinArt.underSprite();
    }
    colours() { return (CabinLogic.PALETTES[this.config.lights] || CabinLogic.PALETTES.warm).colours; }
    colourOf(b) { if (b.colour < 0) return '#fff2d6'; const cs = this.colours(); return cs[b.colour % cs.length]; }

    rebuild() {
        if (!this.canvas) return;
        this.pending = this.paint();
        this.wake();
    }

    pump(ms) {
        const until = performance.now() + ms;
        for (const sc of [this.pending, this.scene]) {
            if (!sc || sc.done) continue;
            while (sc.gens.length && performance.now() < until) {
                const g = sc.gens[0], r = g.it.next();
                if (r.done) { sc.gens.shift(); this.canvasGrain(g.L); if (g.L.name === 'land') this.tintScene(sc); if (sc === this.scene) this.dirty = true; }
            }
            if (!sc.gens.length) sc.done = true;
            if (sc === this.scene && performance.now() - (this.shownAt || 0) > 300) { this.shownAt = performance.now(); this.dirty = true; }
            return;
        }
    }

    // ---- The lights -----------------------------------------------------------------------------

    // The first evening look each day: the lamps are lit, then the string
    // lights come on bulb by bulb (U, or Lone Tree's way).
    planLightUp(first) {
        if (this.config.sky !== 'live' || this.host.params.thumb) return;
        const now = this.host.now();
        if (!CabinLogic.isEveningDusk(now)) return;
        const today = CabinLogic.dayKey(now);
        if (this.host.storage.get('lit') === today) return;
        this.host.storage.set('lit', today);
        this.lightUp = { at: this.clock + (first ? 2.5 : 1) };
    }
    litOf(b) {
        if (!this.lightUp) return 1;
        return CabinLogic.smooth((this.clock - this.lightUp.at - 3 - b.order * 14) / 0.5);
    }
    // The lamps' level now: the hour, the tap's switch, the light-up.
    houseLevel() {
        let k = CabinLogic.houseLevel(this.scene.look) * this.house.level;
        if (this.lightUp) k *= CabinLogic.smooth((this.clock - this.lightUp.at) / 2.2);
        return k;
    }
    decoLevel() {
        if (!this.bulbs.length && !this.lantern) return 0;
        let k = CabinLogic.decoLevel(this.scene.look);
        if (this.lightUp) { let s = 0; for (const b of this.bulbs) s += this.litOf(b); k *= this.bulbs.length ? s / this.bulbs.length : CabinLogic.smooth((this.clock - this.lightUp.at - 3) / 1); }
        return k;
    }

    // ---- The aurora -----------------------------------------------------------------------------

    // Its canvas, as a share of the screen's width: in WebGL big enough for
    // fine rays (the shader is cheap per pixel), less on a software
    // renderer; in 2D small, as a soft thing needs few pixels. Its columns
    // a curtain: enough that a fold's turn stays round.
    auroraSize() {
        if (!this.canvas) return;
        const tier = this.q().tier, gl = this.glOk();
        let k = gl ? ({ low: 0.4, medium: 0.55 }[tier] || 0.75) * Math.min(window.devicePixelRatio || 1, 1.5) * (this.aurGL.software ? 0.6 : 1)
            : ({ low: 0.22, medium: 0.32 }[tier] || 0.45);
        this.aurCols = gl ? ({ low: 110, medium: 150 }[tier] || 200) : Math.max(60, Math.round(this.W * k / 1.6));
        // In WebGL at least 300 px across (three or more to a ray, so sliding rays don't shimmer), whatever the render scale.
        if (gl) k = Math.max(k, Math.min(1.5, 300 / this.W));
        const w = Math.max(32, Math.round(this.W * k)), h = Math.max(16, Math.round(this.scene.cam.hY * k));
        this.aur = this.aur || document.createElement('canvas');
        if (this.aur.width !== w || this.aur.height !== h) { this.aur.width = w; this.aur.height = h; }
    }
    glOk() {
        if (this.aurGL === undefined) this.aurGL = new CabinAurora.Renderer();
        return !!this.aurGL?.ok;
    }
    // The activity now (0 by day; faint at the blue hour), the night's strength × the setting.
    activity() {
        const look = this.scene.look;
        if (look === 'day' || this.config.aurora <= 0) return 0;
        const now = this.host.now(), night = CabinLogic.auroraNight(now);
        const hour = this.config.sky === 'live' ? now.getHours() + now.getMinutes() / 60 : 22.5;
        const k = look === 'dusk' ? 0.22 : 1;
        return CabinLogic.auroraActivity(night, hour, now.getTime() / 1000, this.surge.k) * this.config.aurora * k;
    }
    // The aurora's clocks: t plain seconds, m the motion clock (pace × dt,
    // the pace eased over a second and a half so a surge speeds it up, not
    // jumps it). Small numbers from a seeded start, so the shader's floats
    // keep their precision.
    stepAurora(dt, act) {
        const ck = this.aurClock;
        ck.pace += (CabinLogic.auroraPace(act) - ck.pace) * Math.min(1, dt / 1.5);
        ck.t += dt; ck.m += dt * ck.pace;
    }
    // Draw the curtains into the aurora canvas, every frame: each a ribbon of
    // columns from curtainAt, in WebGL (rays per pixel) or, without it, as
    // baked strips in 2D. Restrained: a quiet glow most of the time (lvl
    // saturates, so a storm or a surge is brighter but never blazes), rays
    // that shade the sheet, and a fold turned edge-on brighter (at most 2.5×).
    drawAurora(act) {
        const c = this.aur, g = c.getContext('2d'), w = c.width, h = c.height;
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        g.clearRect(0, 0, w, h);
        this.stats.aurora++;
        if (act <= 0.01) return;
        const lvl = 0.2 + 0.65 * (1 - Math.exp(-act * 1.4)), ck = this.aurClock, sk = this.surge;
        const n = this.aurCols, span = CabinLogic.clamp(this.W / (this.H * 1.4), 0.4, 1), nominal = w * 1.3 / n;
        const ribbons = this.curtains.map((cu, ci) => {
            const cols = this.aurBuf[ci] = this.aurBuf[ci]?.x.length === n + 1 ? this.aurBuf[ci]
                : Object.fromEntries(['x', 'yb', 'yt', 'yp', 'b', 'reach', 'f', 'cl'].map(k => [k, new Float32Array(n + 1)]));
            for (let i = 0; i <= n; i++) {
                // A narrow (portrait) screen sees the middle of the display, not all of it squeezed in.
                const f = 0.5 + (i / n * 1.3 - 0.65) * span, s = CabinLogic.curtainAt(cu, f, ck.m, ck.t, act);
                const focus = 1 + 0.6 * sk.local * Math.exp(-Math.pow(((f - 0.5) / span + 0.5 - sk.f) / 0.12, 2));
                cols.f[i] = f; cols.x[i] = (0.5 + (s.x - 0.5) / span) * w;
                cols.yb[i] = h * (1 - s.lo); cols.yt[i] = h * (1 - s.lo - cu.tall * 1.25); cols.yp[i] = h * (1 - s.lo + 0.16);
                cols.reach[i] = (s.hi - s.lo) / cu.tall; cols.cl[i] = s.cluster;
                cols.b[i] = s.sheet * lvl * focus * 1.25;
            }
            // Where the sheet turns edge-on it crowds into fewer pixels and brightens (eased, capped).
            let prev = cols.x[0];
            for (let i = 0; i <= n; i++) {
                const next = cols.x[Math.min(n, i + 1)], dx = (next - prev) / (i === 0 || i === n ? 1 : 2);
                prev = cols.x[i];
                cols.b[i] *= Math.min(1.8, nominal / Math.sqrt(dx * dx + 0.0625 * nominal * nominal)) * (0.4 + 0.6 * cols.cl[i]);
            }
            const tk = CabinLogic.clamp((act - 0.6) / 0.8, 0, 1), row = (Math.min(2, Math.round(cu.teal * 2)) * 2 + 0.5 + tk) / 8;
            return { cu, cols, pad: 0.16 / cu.tall, top: 1.25, phase: CabinLogic.rayPhases(cu, ck.m, ck.t).map(v => ((v % 289) + 289) % 289), k: [cu.rayF, row, cu.tall / 0.05, 0.3] };
        });
        if (this.glOk() && this.aurGL.render(w, h, n, ribbons)) {
            g.globalCompositeOperation = 'copy';
            g.drawImage(this.aurGL.canvas, 0, 0);
        } else this.drawAurora2D(g, w, h, n, nominal, act, ribbons);
        // A broad glow low over the hills, the light of the whole display.
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1;
        const glow = g.createLinearGradient(0, h, 0, h * 0.4);
        glow.addColorStop(0, `rgba(110,200,150,${Math.min(0.1, 0.06 * act)})`); glow.addColorStop(1, 'rgba(100,180,150,0)');
        g.fillStyle = glow; g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'source-over';
    }
    // Without WebGL: each column a baked strip (overlapping its neighbours,
    // so there's no comb), its alpha from the rays at its place, over a
    // soft veil every few columns and the glow under the hem.
    drawAurora2D(g, w, h, n, nominal, act, ribbons) {
        g.globalCompositeOperation = 'lighter';
        const set = this.auroraSprites[act > 1 ? 1 : 0];
        for (const { cu, cols } of ribbons) {
            const [spr, veil] = set[Math.min(2, Math.round(cu.teal * 2))], ph = CabinLogic.rayPhases(cu, this.aurClock.m, this.aurClock.t);
            for (let i = 1; i <= n; i++) {
                const x = cols.x[i], px = cols.x[i - 1];
                if (x < -12 || x > w + 12) continue;
                const spacing = Math.max(0.5, Math.abs(x - px)), xc = (x + px) / 2, yb = cols.yb[i];
                const ray = CabinLogic.rays(cu, cols.f[i], ph), yt = yb - (yb - cols.yt[i]) / 1.25 * cols.reach[i] * (0.55 + 0.45 * ray), b = cols.b[i];
                const kx = (xc / w - 0.5) * 0.2;
                g.setTransform(1, 0, kx, 1, -kx * yb, 0);
                if (i % 5 === 0) { g.globalAlpha = Math.min(1, b * 0.4); g.drawImage(veil, xc - nominal * 6, yt, nominal * 12, yb - yt + 1); }
                const a = b * (0.2 + 0.7 * ray);
                if (a > 0.006) { g.globalAlpha = Math.min(1, a * 0.5); g.drawImage(spr, xc - spacing * 1.6, yt, spacing * 3.2, yb - yt); }
                g.setTransform(1, 0, 0, 1, 0, 0);
                if (i % 3 === 0) { const hh = h * 0.16; g.globalAlpha = Math.min(1, b * 0.7); g.drawImage(this.under, xc - nominal * 3, yb - hh * 0.05, nominal * 6, hh); }
            }
        }
        g.globalAlpha = 1;
    }

    // ---- Taps and keys --------------------------------------------------------------------------

    tapAt(x, y) {
        const sc = this.scene, cam = sc.cam, panL = this.pan('land');
        const ch = this.chimney.px, b = this.cabinBox;
        if (Math.hypot(x - panL - ch[0], y - ch[1]) < Math.max(18, this.chimney.s * 0.9)) return this.addLog();
        const t = this.treePx;
        if (t && y > t.top - 6 && y < t.foot + 4 && Math.abs(x - panL - t.x) < (t.foot - t.top) * 0.4) return this.nextPattern();
        if (x - panL > b[0] && x - panL < b[2] && y > b[1] && y < b[3]) return this.toggleLights();
        if (y < CabinLogic.crestPx(cam, x, sc.lay.seed) && y < cam.hY) return this.auroraSurge(x / this.W);
        return null;
    }
    auroraSurge(f = 0.3 + Math.random() * 0.4) {
        Object.assign(this.surge, { rise: 0.7 - this.surge.k, f, local: 1 });
        this.wake();
        return this.scene.look === 'day' ? '🌌 The aurora: after dark' : '🌌 The aurora surges';
    }
    toggleLights() {
        this.house.want = this.house.want > 0.5 ? 0 : 1;
        this.wake();
        return this.house.want ? '💡 Lamps lit' : '🌙 Lamps out';
    }
    addLog() {
        // A log on the fire: a billow of smoke and a few sparks.
        for (let i = 0; i < 6; i++) this.smoke.push(this.puff(i * 0.12));
        for (let i = 0; i < 14; i++) this.sparks.push({ x: 0, y: 0, vx: (Math.random() - 0.5) * 0.8, vy: 1.4 + Math.random() * 1.8, age: 0, life: 0.8 + Math.random() * 1.2 });
        this.wake();
        return '🔥 Another log on the fire';
    }
    callFlurry() { this.flurry = 1; this.wake(); return '🌨️ A flurry'; }
    nextPattern() {
        const keys = CabinLogic.PATTERN_ORDER;
        this.config = { ...this.config, pattern: keys[(keys.indexOf(this.config.pattern) + 1) % keys.length] };
        WP.settings.save(this.config);
        this.wake();
        return CabinLogic.PATTERNS[this.config.pattern];
    }
    nextDecorations() {
        const order = ['none', 'simple', 'festive'], cur = order.indexOf(this.config.decorations);
        this.config = { ...this.config, decorations: order[(cur + 1) % order.length] };
        WP.settings.save(this.config);
        this.rebuild();
        return { none: '🚫 No decorations', simple: '🕯️ Simple decorations', festive: '🎄 Festive' }[this.config.decorations];
    }
    newScene() {
        this.seed = 2 + Math.floor(Math.random() * 1e6);
        this.host.storage.set('seed', this.seed);
        this.rebuild();
        return '🖌️ Painted again';
    }
    report() {
        const now = this.host.now(), n = CabinLogic.auroraNight(now), ph = CabinLogic.moonPhase(now), lit = Math.round((1 - Math.cos(ph * Math.PI * 2)) / 2 * 100);
        const moon = lit < 4 ? 'new moon' : `${ph < 0.5 ? 'waxing' : 'waning'} moon ${lit}%`;
        return `🌌 Tonight's aurora: ${n.word} (Kp ${n.kp}) · 🌙 ${moon}`;
    }

    // ---- Snow -----------------------------------------------------------------------------------

    flakeWant() {
        if (this.host.reducedMotion) return 0;
        const area = this.W * this.H / (1280 * 800), snow = Math.min(1, this.config.snow + this.flurry * 0.7);
        return Math.round(snow * 340 * this.density() * Math.max(0.5, Math.min(1.6, area)) * (this.scene?.look === 'day' ? 1.3 : 1));
    }
    seedFlakes() { this.flakes = []; const n = this.flakeWant(); for (let i = 0; i < n; i++) this.flakes.push(this.flake(true)); }
    flake(anywhere) {
        const R = Math.random, z = R() < 0.85 ? 4 * Math.pow(15, R()) : 1.2 * Math.pow(3.3, R());
        return { z, x: R() * this.W, y: anywhere ? R() * this.H : -10 - R() * 40, vy: (34 + R() * 18) * Math.pow(z, -0.35) * (this.H / 800), p: R() * 6.28, w: 0.4 + R() * 0.8, born: anywhere ? 1 : 0 };
    }
    stepFlakes(dt) {
        const want = this.flakeWant(), W = this.W, H = this.H, wind = this.config.wind * (1 + this.flurry);
        const rate = Math.max(want, 40) * 0.25 * (1 + this.flurry * 3);
        if (this.flakes.length < want) { let k = rate * dt; while (k > 0 && this.flakes.length < want) { if (k >= 1 || Math.random() < k) this.flakes.push(this.flake(false)); k -= 1; } }
        const gust = wind * (0.6 + 0.4 * Math.sin(this.t * 0.17) * Math.sin(this.t * 0.07 + 1));
        for (const f of this.flakes) {
            f.born = Math.min(1, f.born + dt * 1.5);
            const k = Math.pow(f.z, -0.35);
            f.y += f.vy * dt;
            f.x += (Math.sin(this.t * f.w + f.p) * 14 * k - gust * 200 * k) * dt * (H / 800);
        }
        for (let i = this.flakes.length - 1; i >= 0; i--) {
            const f = this.flakes[i];
            if (f.y < H + 20 && f.x > -30 && f.x < W + 30) continue;
            if (this.flakes.length > want) { this.flakes.splice(i, 1); continue; }
            const n = this.flake(false);
            if (f.x <= -30) { n.x = W + 20; n.y = Math.random() * H * 0.8; }
            else if (f.x >= W + 30) { n.x = -20; n.y = Math.random() * H * 0.8; }
            this.flakes[i] = n;
        }
        this.flurry = Math.max(0, this.flurry - dt / 22);
    }

    // ---- Smoke ----------------------------------------------------------------------------------

    puff(age = 0) { return { x: (Math.random() - 0.5) * 0.15, y: 0, age, seed: Math.random() * 100, life: 9 + Math.random() * 5, r: 0.2, a: 0, tone: Math.random() }; }
    stepSmoke(dt) {
        if (this.host.reducedMotion) return;
        const want = 7 * (0.5 + 0.5 * this.density());
        this.smokeDue = (this.smokeDue || 0) + dt * want;
        while (this.smokeDue >= 1) { this.smokeDue -= 1; this.smoke.push(this.puff()); }
        const wind = 0.3 + this.config.wind * 1.6;
        this.smoke = this.smoke.filter(p => CabinLogic.smokeStep(p, dt, wind, this.t));
        for (const s of this.sparks) { s.age += dt; s.vy -= 1.2 * dt; s.x += (s.vx - wind * 0.4) * dt; s.y += s.vy * dt; }
        this.sparks = this.sparks.filter(s => s.age < s.life);
    }

    // ---- Visitors -------------------------------------------------------------------------------

    viewAt(z) {
        const cam = this.scene.cam, m = CabinArt.PAN.land * this.W * 0.5;
        return [CabinLogic.worldX(cam, -m, z), CabinLogic.worldX(cam, this.W + m, z)];
    }
    callAnimal(kind) {
        if (this.animals.length) return null;
        const z = AC_PATHS[kind], [x0, x1] = this.viewAt(z), cab = this.scene.cam.cabin;
        // The raccoon heads for the front windows; the fox mouses in the meadow.
        const win = this.windows[Math.random() < 0.5 ? 0 : 1];
        const targetX = kind === 'raccoon' ? win.world.x : kind === 'fox' ? CabinLogic.mix(x0, x1, 0.3 + Math.random() * 0.4) : undefined;
        const group = CabinAnimals.make(kind, { z, x0, x1, R: Math.random, targetX });
        for (const a of group) a.spawnX = a.x;
        this.animals.push(...group);
        void cab;
        this.wake();
        return group[0];
    }
    callReindeer() {
        if (this.animals.length) return '🦌 Someone is already about';
        this.callAnimal('reindeer');
        return '🦌 Reindeer crossing by the lake';
    }
    stepAnimals(dt) {
        const thumb = this.host.params.thumb, ok = this.config.animals !== 'off' && !thumb && !this.host.reducedMotion;
        if (ok && !this.animals.length && this.clock >= this.nextAnimalAt) this.callAnimal(CabinAnimals.pickKind(Math.random, this.scene.look));
        for (const a of this.animals) {
            [a.x0, a.x1] = this.viewAt(a.z);
            for (const p of CabinAnimals.step(a, dt, Math.random)) { p.age = 0; this.prints.push(p); }
        }
        if (this.animals.length && this.animals.every(a => a.done)) {
            this.animals = [];
            this.nextAnimalAt = this.clock + CabinAnimals.nextVisit(this.config.animals, false, Math.random);
        }
        const fill = this.printFill = 300 / (0.5 + this.config.snow + this.flurry);
        for (const p of this.prints) p.age += dt;
        if (this.prints.length && this.prints[0].age > fill) this.prints = this.prints.filter(p => p.age < fill);
        if (this.prints.length > 600) this.prints.splice(0, this.prints.length - 600);
    }
    // The light a visitor stands in: the sky's, the lamps' and decorations'
    // nearby, the aurora's from above.
    lightAt(a, act, house) {
        const sc = this.scene, look = CabinArt.LOOKS[sc.look], cab = sc.cam.cabin;
        let warm = 0;
        for (const w of this.windows) { const d = Math.hypot(a.x - w.world.x, (a.z - w.world.z) * 0.8); warm += 0.55 / (1 + d * d / 7); }
        warm *= house;
        if (this.lantern) { const q = CabinArt.lanternAt(cab, sc.lay.ops), d = Math.hypot(a.x - q.x, a.z - q.z); warm += 0.4 / (1 + d * d / 5) * this.decoLevel(); }
        return {
            amb: look.snow.map(v => v / 215), warm: Math.min(1, warm), warmTint: CabinLogic.LAMP.map(v => v / 255), aurora: Math.min(1, act) * 0.22, auroraTint: CabinLogic.AURORA_LIGHT.map(v => v / 255),
            toward: Math.sign(cab.x - a.x) || 1, coolRim: `rgb(${look.snowLit.map(v => Math.round(Math.min(255, v * 0.95))).join(',')})`, day: sc.look === 'day',
            eyeShine: a.kind === 'raccoon' ? Math.min(1, warm * 1.6) : 0,
        };
    }
    // The ground under a visitor (screen y).
    footY(a) { return CabinLogic.groundY(this.scene.cam, a.x, a.z); }
    // One visitor, cut by everything nearer than its path, out of its own sprite.
    drawAnimal(g, a, act, house) {
        const sc = this.scene, cam = sc.cam, dpr = this.dpr, W = this.W, H = this.H;
        const pan = this.pan('land'), panMask = pan;
        const s = cam.fpx / a.z, ax = CabinLogic.sx(cam, a.x, a.z) + pan, ay = this.footY(a);
        const sp = CabinAnimals.sprite(a, s, dpr, this.lightAt(a, act, house));
        const x0 = ax - sp.ox / dpr, y0 = ay - sp.oy / dpr, w = sp.W / dpr, h = sp.H / dpr;
        if (x0 > W || x0 + w < 0 || y0 > H || y0 + h < 0) return;
        const E = CabinAnimals.extent(a);
        if (!a.seen) { const l = ax - E.back * s, r = ax + E.front * s; if (r > 0 && l < W) a.seen = { x0: Math.min(l, r), x1: Math.max(l, r), W, state: a.state }; }
        const bx = Math.max(0, Math.floor(x0)), by = Math.max(0, Math.floor(y0)), bx1 = Math.min(W, Math.ceil(x0 + w)), by1 = Math.min(H, Math.ceil(y0 + h));
        if (bx1 <= bx || by1 <= by) return;
        const bw = bx1 - bx, bh = by1 - by, B = this.beast, bg = B.getContext('2d');
        bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalAlpha = 1; bg.globalCompositeOperation = 'source-over';
        bg.clearRect(bx * dpr, by * dpr, bw * dpr, bh * dpr);
        const tilt = Math.atan2(CabinLogic.groundY(cam, a.x + 0.5, a.z) - CabinLogic.groundY(cam, a.x - 0.5, a.z), s);
        bg.translate(ax * dpr, ay * dpr); bg.rotate(tilt * 0.6);
        bg.drawImage(sp.c, 0, 0, sp.W, sp.H, -sp.ox, -sp.oy, sp.W, sp.H);
        bg.setTransform(1, 0, 0, 1, 0, 0);
        bg.globalCompositeOperation = 'destination-out';
        bg.drawImage(sc.masks[a.kind], (bx - panMask) * 0.5, by * 0.5, bw * 0.5, bh * 0.5, bx * dpr, by * dpr, bw * dpr, bh * dpr);
        bg.globalCompositeOperation = 'source-over';
        g.drawImage(B, bx * dpr, by * dpr, bw * dpr, bh * dpr, bx * dpr, by * dpr, bw * dpr, bh * dpr);
    }
    drawPrints(g, far) {
        if (!this.prints.length) return;
        const sc = this.scene, cam = sc.cam, look = CabinArt.LOOKS[sc.look], dpr = this.dpr;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.fillStyle = LoneArt.css(LoneArt.lerp(look.shadow, look.snow, 0.3));
        for (const p of this.prints) {
            if ((p.kind === 'reindeer') !== far) continue;
            const f = 1 - p.age / this.printFill;
            g.globalAlpha = Math.max(0, f * f) * 0.75;
            const x = CabinLogic.sx(cam, p.x, p.z) + this.pan('land'), y = CabinLogic.groundY(cam, p.x, p.z);
            CabinAnimals.drawPrint(g, p, x, y, cam.fpx / p.z);
        }
        g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
    }

    // ---- The frame ------------------------------------------------------------------------------

    pan(name) { return -(this.scroll - 0.5) * CabinArt.PAN[name] * this.W; }

    frame(now) {
        if (!this.running) return;
        const raw = this.lastNow ? Math.max(0, (now - this.lastNow) / 1000) : 0;
        this.lastNow = now;
        const dt = Math.min(0.1, raw);
        this.t += dt;
        this.clock += raw;
        this.stats.frames++;
        if (!this.checkedAt || this.clock - this.checkedAt > 15) { this.checkedAt = this.clock; this.checkHour(); }
        const thumb = this.host.params.thumb, fps = this.q().fps || 60;
        this.pump(thumb ? 80 : Math.max(4, 300 / fps));
        if (this.pending?.done) {
            this.fade = { from: this.copyOf(this.canvas), t: 0, dur: thumb ? 0.01 : 5 };
            this.scene = this.pending; this.pending = null;
            this.afterScene();
            this.auroraSize();
            this.dirty = true;
            if (this.scene.look === 'dusk') this.planLightUp(false);
        }
        // The lamps ease toward on or off; a surge dies away.
        this.house.level += (this.house.want - this.house.level) * Math.min(1, dt * 1.6);
        const rise = this.surge.rise * Math.min(1, dt / 0.6);
        this.surge.rise -= rise; this.surge.k = (this.surge.k + rise) * Math.exp(-dt / 14); this.surge.local *= Math.exp(-dt / 9);
        if (this.lightUp && this.clock - this.lightUp.at > 22) this.lightUp = null;
        const act = this.activity(), house = this.houseLevel(), deco = this.decoLevel();
        this.composite(house, deco, act);
        // The aurora every frame, at this frame's time: it moves continuously.
        this.stepAurora(dt, act);
        if (act > 0.01 || this.aurAct > 0) { this.drawAurora(act); this.aurAct = act > 0.01 ? act : 0; }
        if (this.flakes.length || this.flakeWant()) this.stepFlakes(dt);
        this.stepSmoke(dt);
        this.stepAnimals(dt);
        this.draw(dt, house, deco, act);
        if (this.fade) { this.fade.t += raw; if (this.fade.t >= this.fade.dur) this.fade = null; }
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }
    copyOf(c) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); return o; }

    checkHour() {
        const sc = this.pending || this.scene;
        if (sc.look !== this.look() || sc.festive !== this.festive() || sc.decor !== this.decorKey()) this.rebuild();
    }

    // The painting's plates at their levels, into skyC, landC and nearC:
    // only when a light or the scroll has moved.
    composite(house, deco, act) {
        const sc = this.scene, last = this.last;
        const moved = this.dirty || !last || Math.abs(house - last.house) > 0.004 || Math.abs(deco - last.deco) > 0.004 || Math.abs(act - last.act) > 0.025 || last.scroll !== this.scroll;
        if (!moved) return;
        this.last = { house, deco, act, scroll: this.scroll };
        this.dirty = false;
        this.stats.composites++;
        const dpr = this.dpr, wash = Math.min(0.6, act * 0.22);
        const put = (g, L, src, name, alpha = 1, box = false) => {
            if (!src || alpha <= 0.002) return;
            const pan = this.pan(name);
            g.globalAlpha = Math.min(1, alpha);
            if (box) g.drawImage(src, (L.wx0 + pan) * dpr, L.wy0 * dpr, L.ww * dpr, L.wh * dpr);
            else g.drawImage(src, (L.x0 + pan) * dpr, L.y0 * dpr, L.w * dpr, L.h * dpr);
            g.globalAlpha = 1;
        };
        const reset = (c, opaque) => { const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (opaque) { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); } else g.clearRect(0, 0, c.width, c.height); return g; };
        const { sky, hills, land, near } = sc.layers;
        let g = reset(this.skyC, true);
        put(g, sky, sky.amb || sky.ambU, 'sky');
        g = reset(this.landC, false);
        put(g, hills, hills.amb || hills.ambU, 'hills');
        g.globalCompositeOperation = 'lighter'; put(g, hills, hills.skyT, 'hills', wash); g.globalCompositeOperation = 'source-over';
        put(g, land, land.amb || land.ambU, 'land');
        g.globalCompositeOperation = 'multiply';
        put(g, land, sc.warmCut, 'land', house, true);
        put(g, land, sc.decoCut, 'land', deco, true);
        g.globalCompositeOperation = 'lighter';
        put(g, land, sc.warmT, 'land', house, true);
        put(g, land, sc.warmT, 'land', house * 0.3, true);
        put(g, land, sc.decoT, 'land', deco * 0.85, true);
        put(g, land, land.skyT, 'land', wash);
        g.globalCompositeOperation = 'source-over';
        g = reset(this.nearC, false);
        put(g, near, near.amb || near.ambU, 'near');
        g.globalCompositeOperation = 'lighter'; put(g, near, near.skyT, 'near', wash * 0.6); g.globalCompositeOperation = 'source-over';
    }

    draw(dt, house, deco, act) {
        const g = this.ctx;
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
        g.globalCompositeOperation = 'copy'; g.drawImage(this.skyC, 0, 0);
        if (this.aurAct > 0.01) this.layAurora(g);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        g.drawImage(this.landC, 0, 0);
        // Reindeer on the ridge, then the lights, the smoke and the near visitors.
        this.drawPrints(g, true);
        for (const a of this.animals) if (a.kind === 'reindeer' && !a.done) this.drawAnimal(g, a, act, house);
        g.globalCompositeOperation = 'lighter';
        this.drawLamps(g, house, deco);
        if (deco > 0.01) this.drawBulbs(g, deco, dt);
        this.drawSmoke(g, house, act);
        g.globalAlpha = 1;
        // The near visitors and their prints, then the drift in front of them.
        this.drawPrints(g, false);
        for (const a of this.animals) if (a.kind !== 'reindeer' && !a.done) this.drawAnimal(g, a, act, house);
        g.drawImage(this.nearC, 0, 0);
        if (!this.host.reducedMotion) this.drawGlints(g);
        if (this.fade) { g.globalAlpha = 1 - CabinLogic.smooth(this.fade.t / this.fade.dur); g.drawImage(this.fade.from, 0, 0); g.globalAlpha = 1; }
        this.drawFlakes(g);
    }

    // The aurora over the sky, and in the ice upside down.
    layAurora(g) {
        const { dpr, W, H, scene: sc } = this, cam = sc.cam;
        g.globalCompositeOperation = 'lighter';
        const ps = this.pan('sky') * dpr, hY = cam.hY * dpr;
        g.drawImage(this.aur, ps, 0, W * dpr, hY);
        if (sc.lakeTop < cam.H) {
            g.save(); g.beginPath(); g.rect(0, sc.lakeTop * dpr, W * dpr, (H - sc.lakeTop) * dpr); g.clip();
            g.globalAlpha = 0.5; g.translate(0, hY * 2); g.scale(1, -1);
            g.drawImage(this.aur, ps, 0, W * dpr, hY);
            g.restore();
        }
    }

    // The windows' glow in the air round them, flickering with the fire.
    drawLamps(g, house, deco) {
        const { dpr, scene: sc } = this, panL = this.pan('land');
        const fire = 0.92 + 0.05 * Math.sin(this.t * 7.3) + 0.03 * Math.sin(this.t * 17.1 + 1);
        if (house > 0.01) for (const w of this.windows) {
            const r = (w.box[2] - w.box[0]) * 1.6;
            g.globalAlpha = Math.min(1, 0.4 * house * fire);
            g.drawImage(this.lampGlow, (w.c[0] + panL - r) * dpr, (w.c[1] - r) * dpr, r * 2 * dpr, r * 2 * dpr);
        }
        if (sc.decorSet.has('candles') && sc.look !== 'day') for (const w of this.windows) {
            const r = Math.max(3, (w.box[2] - w.box[0]) * 0.18), fl = 0.85 + 0.15 * Math.sin(this.t * 11 + w.c[0]);
            g.globalAlpha = Math.min(1, 0.9 * fl);
            g.drawImage(this.flame, (w.sill[0] + panL - r) * dpr, (w.sill[1] - r * 1.6) * dpr, r * 2 * dpr, r * 2 * dpr);
        }
        if (this.lantern && deco > 0.01) {
            const r = this.lantern.s * 0.35, fl = 0.85 + 0.1 * Math.sin(this.t * 9.1) + 0.05 * Math.sin(this.t * 23);
            g.globalAlpha = Math.min(1, deco * fl);
            g.drawImage(this.flame, (this.lantern.px[0] + panL - r) * dpr, (this.lantern.px[1] - r) * dpr, r * 2 * dpr, r * 2 * dpr);
            g.globalAlpha = Math.min(1, deco * 0.3 * fl);
            g.drawImage(this.lampGlow, (this.lantern.px[0] + panL - r * 4) * dpr, (this.lantern.px[1] - r * 4) * dpr, r * 8 * dpr, r * 8 * dpr);
        }
    }

    // The string lights and the lit spruce's bulbs.
    drawBulbs(g, deco, dt) {
        const { dpr, H, scene: sc } = this, panL = this.pan('land');
        const pattern = this.host.reducedMotion && this.config.pattern !== 'steady' ? 'slow-fade' : this.config.pattern;
        const eve = sc.festive === 'eve' || sc.festive === 'day';
        for (const b of this.bulbs) {
            b.f = CabinLogic.filament(b.f, b.star ? 1 : CabinLogic.twinkle(pattern, this.t, b), dt);
            const lit = this.litOf(b) * b.f * deco;
            if (lit < 0.01) continue;
            const colour = this.colourOf(b), hr = (b.star ? 9 : 5) * (b.set === 'tree' ? 1 : 0.85), x = b.sx + panL, y = b.sy;
            const hidden = b.front !== undefined && b.front < -0.2 ? 0.35 : 1;
            g.globalAlpha = Math.min(1, lit * hidden);
            g.drawImage(this.halos.get(colour), (x - hr) * dpr, (y - hr) * dpr, hr * 2 * dpr, hr * 2 * dpr);
            if (b.star) {
                const fr = (eve ? 26 : 16) * Math.max(0.6, H / 900);
                g.globalAlpha = Math.min(1, (eve ? 0.9 : 0.5) * lit * (0.9 + 0.1 * Math.sin(this.t * 1.3)));
                g.drawImage(this.flare, (x - fr) * dpr, (y - fr) * dpr, fr * 2 * dpr, fr * 2 * dpr);
            }
        }
    }

    // Sparks from the chimney, and its smoke.
    drawSmoke(g, house, act) {
        const { dpr, W, scene: sc } = this, panL = this.pan('land');
        const ch = this.chimney, cs = ch.s;
        for (const s of this.sparks) {
            const a = 1 - s.age / s.life, x = ch.px[0] + panL + s.x * cs, y = ch.px[1] - s.y * cs, r = Math.max(1.2, cs * 0.05);
            g.globalAlpha = a; g.drawImage(this.sparkSprite, (x - r) * dpr, (y - r) * dpr, r * 2 * dpr, r * 2 * dpr);
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        // Smoke: puffs that rise, spread, drift and thin; warmer near the
        // flue when the fire is lit, catching the aurora a little higher up.
        const smokeA = sc.look === 'day' ? 0.32 : 0.36;
        for (const p of this.smoke) {
            const r = p.r * cs * 1.3, x = ch.px[0] + panL + p.x * cs, y = ch.px[1] - p.y * cs;
            if (x < -r || x > W + r || y < -r) continue;
            const tone = p.y < 0.8 && house > 0.3 ? 0 : p.y > 5 ? 2 : 1;
            g.globalAlpha = Math.min(1, p.a * smokeA * (1 + 1.6 * Math.exp(-p.age / 1.4)));      // dense as it leaves the flue
            g.drawImage(this.puffs[tone], (x - r) * dpr, (y - r) * dpr, r * 2 * dpr, r * 2 * dpr);
        }
        if (act > 0.15) {
            g.globalCompositeOperation = 'lighter';
            for (const p of this.smoke) if (p.y > 2) {
                const r = p.r * cs * 1.6, x = ch.px[0] + panL + p.x * cs, y = ch.px[1] - p.y * cs;
                g.globalAlpha = Math.min(0.5, p.a * act * 0.12);
                g.drawImage(this.puffs[2], (x - r) * dpr, (y - r) * dpr, r * 2 * dpr, r * 2 * dpr);
            }
            g.globalCompositeOperation = 'source-over';
        }
    }

    // Glints in the near snow, each a brief sparkle now and then.
    drawGlints(g) {
        const { dpr, scene: sc } = this;
        g.globalCompositeOperation = 'lighter';
        const k = sc.look === 'day' ? 0.45 : 0.8, pn = this.pan('near');
        for (const p of this.glints) {
            const v = Math.sin(this.t * p.rate + p.ph); if (v < 0.93) continue;
            const a = Math.pow((v - 0.93) / 0.07, 2) * k, r = p.r * 2.2;
            g.globalAlpha = a; g.drawImage(this.flakeSprite, (p.x + pn - r) * dpr, (p.y - r) * dpr, r * 2 * dpr, r * 2 * dpr);
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    // Falling snow, the near flakes big and soft.
    drawFlakes(g) {
        const { dpr, W, H, scene: sc } = this;
        g.globalCompositeOperation = sc.look === 'day' ? 'source-over' : 'screen';
        const fa = CabinArt.LOOKS[sc.look].flakeA;
        // By day the flakes are a little bigger and opaque at the core, with a
        // grey rim, so they read on the bright sky and the bright snow alike,
        // drawn a little long as the eye sees them falling; the nearest are
        // out of focus.
        const day = sc.look === 'day', tall = day ? 1.3 : 1;
        for (const f of this.flakes) {
            const near = f.z < 3, r = (day ? (1.2 + 4.2 / Math.pow(f.z, 0.62)) * (H / 800) : Math.max(0.6, 2.4 / Math.pow(f.z, 0.62) * (H / 800))) * (near ? (day ? 2.4 : 2.2) : 1), x = f.x - (this.scroll - 0.5) * W * 0.06 / f.z;
            g.globalAlpha = Math.min(1, f.born * fa * (near ? (day ? 0.75 : 0.45) : 1) * (day ? 1.3 : 1));
            g.drawImage(near ? this.nearFlake : this.flakeSprite, (x - r) * dpr, (f.y - r * tall) * dpr, r * 2 * dpr, r * 2 * tall * dpr);
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    // For tests.
    debugState() {
        const sc = this.scene;
        return {
            seed: this.seed, look: sc.look, festive: sc.festive, decor: sc.decor, done: sc.done, pending: !!this.pending,
            house: +this.houseLevel().toFixed(3), houseWant: this.house.want, deco: +this.decoLevel().toFixed(3), act: +this.activity().toFixed(3), lightUp: !!this.lightUp,
            bulbs: this.bulbs.length, flakes: this.flakes.length, want: this.flakeWant(), smoke: this.smoke.length,
            frames: this.stats.frames, composites: this.stats.composites, builds: this.stats.builds, auroraDraws: this.stats.aurora,
            windows: this.windows.map(w => ({ x: +w.c[0].toFixed(1), y: +w.c[1].toFixed(1), box: w.box.map(v => +v.toFixed(1)) })),
            chimney: this.chimney.px.map(v => +v.toFixed(1)), cabinBox: this.cabinBox.map(v => +v.toFixed(1)), lakeTop: +sc.lakeTop.toFixed(1), hY: +sc.cam.hY.toFixed(1),
            lights: this.config.lights, pattern: this.config.pattern, surge: +(this.surge.k + this.surge.rise).toFixed(3), gl: this.glOk(), aurW: this.aur?.width,
            animals: this.animals.map(a => ({ kind: a.kind, state: a.state, x: +a.x.toFixed(2), z: a.z, spawnX: a.spawnX, x0: a.x0, x1: a.x1, seen: a.seen || null, done: !!a.done })),
            prints: this.prints.length,
        };
    }
}

// The visitors' paths: the depth (m) each walks at. The reindeer along the
// open ridge's crest, the raccoon just in front of the porch, the fox across
// the meadow, the squirrel nearer still.
const AC_PATHS = { reindeer: 40, raccoon: 22.6, fox: 18.5, squirrel: 17.5 };
