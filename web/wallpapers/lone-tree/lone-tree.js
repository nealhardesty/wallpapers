// Lone Tree (SPEC §10.48). Night in a snowy, hilly evergreen forest, and one
// fir in a clearing on the middle slope very brightly lit with Christmas
// lights. Its light makes it real: a warm pool on the snow falling off into
// blue shadow, the near sides of the neighbouring firs, glints in the snow,
// flakes catching it as they fall through, a haze round it and a glow on
// the low cloud. A single line of footprints leads up to it and stops.
//
// It is photographed: a lens focused on the tree (the boughs in front and
// the nearest flakes dissolve into soft shapes and discs), on the
// foreground (the tree melts into a cluster of bokeh discs, drawn with the
// shared BokehOptics), or breathing between them; a tap focuses where you
// tap, as a phone camera does.
//
// One canvas. The painting (lone-art.js) is four depth layers, each baked
// at a few blur steps; while the focus is still, they are composited once
// into two canvases (behind the bulbs, and the boughs in front), and a
// frame is two blits, the bulbs, the glints and the snow as sprites.

class LoneTreeAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        // Animals was on or off before it was often, rare or off (SPEC §10.48.7).
        const animals = LoneAnimals.mode(this.config.animals);
        if (animals !== this.config.animals) { this.config.animals = animals; this.migrated = true; }
        this.running = false;
        this.listeners = [];
        this.t = 0;              // animation time (dt clamped)
        this.clock = 0;          // real elapsed time
        this.scroll = 0.5;
        this.flakes = [];
        this.tap = null;
        this.fade = null;        // the old picture fading out over a new one
        this.stats = { frames: 0, composites: 0, builds: 0, drawn: 0 };
        this.animals = [];       // visitors on the slope (one at a time)
        this.prints = [];        // their footprints, filling with snow
        this.nextAnimalAt = LoneAnimals.nextVisit(this.config.animals, true, Math.random);
        const stored = Number(host.storage.get('seed'));
        this.seed = Number.isFinite(stored) && stored > 0 ? stored : 1;
    }

    density() { return (this.quality || this.host.quality)?.density ?? 1; }
    wants(name) { return (this.quality || this.host.quality)?.effects?.includes(name) ?? true; }
    look() {
        const s = this.config.sky;
        if (s === 'night' || s === 'day') return s;
        if (s === 'blue-hour') return 'dusk';
        return LoneLogic.lookAt(this.host.now());
    }
    festive() { return this.config.festive ? LoneLogic.festive(this.host.now()) : null; }

    // ---- Lifecycle --------------------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        if (this.migrated) { this.migrated = false; WP.settings.save(this.config); }
        this.canvas = document.createElement('canvas');
        Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');
        this.grain = LoneArt.grainTile();
        this.makeBaker();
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
        if (changed(['sky', 'moon', 'festive'])) this.rebuild();
        if (changed(['aperture'])) this.bakeAllSteps();
        if (changed(['shape'])) this.makeBaker();
        if (changed(['lights'])) this.tintWarm();
        if (changed(['focus', 'breathMinutes'])) this.tap = null;
        if (changed(['animals'])) this.nextAnimalAt = this.clock + LoneAnimals.nextVisit(config.animals, true, Math.random);
        this.dirty = true;
        this.wake();
    }

    onQuality(quality) { this.quality = quality; this.wake(); }     // flakes and glints follow it gradually, in the frame
    onScroll(x) { this.scroll = x; this.dirty = true; this.wake(); }
    wake() { this.host.idleUntil(0); }

    // ---- The picture ----------------------------------------------------------------------------

    // Paint scale: device px per CSS px for the painting, capped by tier.
    paintScale(W, H) {
        const tier = (this.quality || this.host.quality)?.tier || 'high';
        const cap = { low: 0.8, medium: 1.4, high: 2.6 }[tier] || 2.6;
        return Math.min(window.devicePixelRatio || 1, Math.sqrt(cap * 1e6 / (W * H)));
    }

    // A whole new picture for the window as it is: the underpainting now
    // (frame one is a lit picture), the brushwork over the next seconds.
    build() {
        if (!this.canvas) return;
        const dpr = this.dpr = window.devicePixelRatio || 1;
        const W = this.W = innerWidth, H = this.H = innerHeight;
        this.canvas.width = Math.round(W * dpr);
        this.canvas.height = Math.round(H * dpr);
        this.back = this.surface(this.back);
        this.beast = this.surface(this.beast);
        this.front = this.surface(this.front);
        this.tmp = this.surface(this.tmp);
        this.scene = this.paint();
        this.fade = null;
        this.pending = null;
        this.afterScene();
        this.focus = this.focusTarget();
        this.stats.builds++;
        this.dirty = true;
    }
    surface(c) { c = c || document.createElement('canvas'); c.width = this.canvas.width; c.height = this.canvas.height; return c; }

    // Paint a scene for the current seed, look and day: underpainting,
    // blur steps from it, and the brushwork queued.
    paint() {
        const W = this.W, H = this.H, bottom = this.host.insets?.bottom || 0;
        const cam = LoneLogic.camera(W, H, bottom, { k: this.seed % 7 });
        const area = Math.sqrt(W * H) / Math.sqrt(1280 * 800);
        const lay = LoneLogic.layout(this.seed, cam, { bulbs: Math.round(150 * Math.max(0.6, Math.min(1.4, area))) });
        const look = this.look(), festive = this.festive();
        const ps = this.paintScale(W, H);
        // A mask per visitors' path: everything standing nearer than it.
        const masks = Object.entries(LONE_PATHS).map(([kind, z]) => {
            const c = LoneArt.canvas(W * 0.5, H * 0.5), g = c.getContext('2d');
            g.setTransform(0.5, 0, 0, 0.5, 0, 0);
            return { kind, z, c, g };
        });
        const pic = LoneArt.underpaint(cam, lay, { look, ps, moon: this.config.moon, phase: LoneLogic.moonPhase(this.host.now()), festive, masks });
        const scene = { cam, lay, look, festive, ps, ...pic, gens: [], done: false, masks: Object.fromEntries(masks.map(m => [m.kind, m.c])) };
        for (const L of Object.values(scene.layers)) this.bakeSteps(L, scene);
        // Brushwork, the tree's layer first.
        const sizeK = H / 900;
        for (const name of ['mid', 'fore', 'near', 'far']) {
            const L = scene.layers[name];
            scene.gens.push({ L, it: LoneArt.brush(L, { widths: LoneArt.WIDTHS[name].map(w => w * sizeK), seed: this.seed + name.length, tol: name === 'far' ? 50 : 58 }) });
        }
        scene.tint = LoneLogic.poolTint(this.config.lights);
        for (const L of Object.values(scene.layers)) this.tintLayer(L, scene.tint);
        this.alphaMaps(scene);
        return scene;
    }

    // Bake a layer's blur steps for the aperture as set.
    bakeSteps(L, scene) {
        const rmax = LoneLogic.layerMaxBlur(scene.cam, L.depth, this.config.aperture);
        const tier = (this.quality || this.host.quality)?.tier;
        LoneArt.bakeSteps(L, LoneLogic.blurSteps(rmax, tier === 'low' ? 3 : 4), L.name === 'far');
        if (scene.tint) this.tintLayer(L, scene.tint);
    }
    bakeAllSteps() {
        for (const sc of [this.scene, this.pending]) if (sc) for (const L of Object.values(sc.layers)) this.bakeSteps(L, sc);
        this.dirty = true;
    }
    // The lights' colour on what they light: the warm plates tinted, once.
    tintLayer(L, tint) {
        for (const lv of L.levels || []) {
            if (!lv.warm) continue;
            const c = lv.warmT && lv.warmT.width === lv.warm.width && lv.warmT.height === lv.warm.height ? lv.warmT : LoneArt.canvas(lv.warm.width, lv.warm.height);
            const g = c.getContext('2d');
            // Over black, multiplied, then cut back to the plate's own alpha
            // (multiplying a soft edge over nothing would brighten it to
            // the tint: a halo round every blurred shape).
            g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
            g.drawImage(lv.warm, 0, 0);
            g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${tint.map(v => Math.round(v * 255)).join(',')})`; g.fillRect(0, 0, c.width, c.height);
            g.globalCompositeOperation = 'destination-in'; g.drawImage(lv.warm, 0, 0);
            g.globalCompositeOperation = 'source-over';
            lv.warmT = c;
        }
    }
    tintWarm() {
        for (const sc of [this.scene, this.pending]) {
            if (!sc) continue;
            sc.tint = LoneLogic.poolTint(this.config.lights);
            for (const L of Object.values(sc.layers)) this.tintLayer(L, sc.tint);
        }
        this.makeSprites();
        this.dirty = true;
    }
    // Small maps of where the boughs and the bank are, for taps.
    alphaMaps(scene) {
        for (const name of ['fore', 'near']) {
            const L = scene.layers[name], w = 96, h = Math.max(8, Math.round(96 * L.h / L.w));
            const c = LoneArt.canvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(L.ambU, 0, 0, w, h);
            L.alpha = { w, h, data: g.getImageData(0, 0, w, h).data };
        }
    }

    // After a scene goes up: the bulbs' screen places, the sprites.
    afterScene() {
        const sc = this.scene, cam = sc.cam;
        this.bulbs = sc.lay.bulbs.map((b, i) => {
            const [x, y] = LoneLogic.project(cam, b.x, b.y, b.z);
            const old = this.bulbs?.[i];
            return { ...b, sx: x, sy: y, f: old?.f ?? 1 };
        });
        const T = cam.tree;
        this.treePx = { x: LoneLogic.sx(cam, T.x, T.z), foot: LoneLogic.sy(cam, T.y, T.z), top: LoneLogic.sy(cam, T.y + T.h, T.z), r: cam.fpx * T.r / T.z };
        this.glints = sc.lay.glints.map(gl => ({ ...gl, sx: LoneLogic.sx(cam, gl.x, gl.z), sy: LoneLogic.groundY(cam, gl.x, gl.z) })).filter(gl => gl.sy > sc.crestTop);
        this.makeSprites();
    }

    makeBaker() {
        this.baker = new BokehOptics.Baker({ shape: this.config.shape, rotation: 15 * Math.PI / 180, bubble: 0.35, onion: 0.2, fringe: 0.45, halo: 0.6 });
        this.dirty = true;
    }
    colours() { return LoneLogic.PALETTES[this.config.lights]?.colours || LoneLogic.PALETTES.warm.colours; }
    colourOf(b) { if (b.colour < 0) return '#fff2d6'; const cs = this.colours(); return cs[b.colour % cs.length]; }
    // Glows for sharp bulbs (one per colour), the star's flare, the haze.
    makeSprites() {
        const dpr = this.dpr || 1, hex = LoneLogic.hexRgb;
        this.halos = new Map();
        for (const c of [...this.colours(), '#fff2d6']) this.halos.set(c, LoneArt.glow(Math.ceil(9 * dpr), hex(c), 0.12, 0.08));
        this.flare = LoneArt.starburst(Math.ceil(46 * dpr), [255, 236, 200], 6);
        const tint = (this.scene?.tint || LoneLogic.poolTint(this.config.lights)).map(v => v * 255);
        this.hazeSprite = LoneArt.glow(128, tint, 0.05, 0.25);
        // Flake colours: cool white to the lights' own colour.
        const cool = LoneArt.LOOKS[this.scene?.look || 'night'].flake;
        this.flakeColours = [0, 0.33, 0.66, 1].map(t => '#' + LoneArt.lerp(cool, LoneArt.lerp(tint, [255, 255, 255], 0.15), t).map(v => Math.round(Math.min(255, v)).toString(16).padStart(2, '0')).join(''));
    }

    // A new picture painted in the background (a new look, a new forest,
    // Christmas Eve): the old stays up until the new is brushed, then fades.
    rebuild() {
        if (!this.canvas) return;
        this.pending = this.paint();
        this.wake();
    }

    // Run the brushwork for up to `ms`; a layer finished is blurred again.
    pump(ms) {
        const until = performance.now() + ms;
        for (const sc of [this.pending, this.scene]) {
            if (!sc || sc.done) continue;
            while (sc.gens.length && performance.now() < until) {
                const g = sc.gens[0], r = g.it.next();
                if (r.done) {
                    sc.gens.shift();
                    this.bakeSteps(g.L, sc);
                    if (sc === this.scene) this.dirty = true;
                }
            }
            if (!sc.gens.length) sc.done = true;
            if (sc === this.scene && performance.now() - (this.shownAt || 0) > 300) { this.shownAt = performance.now(); this.dirty = true; }
            return;   // one scene at a time
        }
    }

    // ---- The light ------------------------------------------------------------------------------

    // The lights come on at dusk: the first time it's seen at dusk each
    // day, bulb by bulb (and on U).
    planLightUp(first) {
        if (this.config.sky !== 'live' || this.host.params.thumb) return;
        const now = this.host.now();
        if (!LoneLogic.isEveningDusk(now)) return;
        const today = LoneLogic.dayKey(now);
        if (this.host.storage.get('lit') === today) return;
        this.host.storage.set('lit', today);
        this.lightUp = { at: this.clock + (first ? 2.5 : 1), from: 0 };
    }
    replayLightUp() {
        this.lightUp = { at: this.clock + 0.8, from: 0 };
        this.wake();
        return '💡 Lights on';
    }
    // A bulb's share of its light now (0..1).
    litOf(b) {
        if (!this.lightUp) return 1;
        return LoneLogic.mix(this.lightUp.from, 1, LoneLogic.lightUp(this.clock - this.lightUp.at, b.order));
    }
    // The light's level on the snow: brightness, the hour, how many are on.
    level() {
        const look = LoneArt.LOOKS[this.scene.look];
        let lit = 1;
        if (this.lightUp) { let s = 0; for (const b of this.bulbs) s += this.litOf(b); lit = s / this.bulbs.length; }
        const eve = this.scene.festive === 'eve' ? 1.08 : 1;
        return this.config.brightness * look.warm * lit * eve;
    }

    // ---- Focus ----------------------------------------------------------------------------------

    focusTarget() {
        const T = this.scene.cam.tree.z, near = LoneLogic.NEAR_FOCUS;
        if (this.tap && this.clock < this.tap.until) return this.tap.depth;
        const mode = this.config.focus;
        if (mode === 'foreground') return near;
        if (mode === 'breathing') return LoneLogic.focusAt(T, near, LoneLogic.breath(this.clock + (this.host.params.thumb ? 0 : 0), this.config.breathMinutes * 120));
        return T;
    }
    lens(focus = this.focus) { return LoneLogic.lens(this.scene.cam, focus, this.config.aperture); }

    // What is under a point, and how far: the boughs, the bank, the tree,
    // the slope, or the hills.
    depthAt(x, y) {
        const sc = this.scene, cam = sc.cam, d = LoneLogic.layerDepths(cam);
        for (const name of ['fore', 'near']) {
            const L = sc.layers[name], a = L.alpha, pan = this.pan(name);
            const u = (x - pan - L.x0) / L.w, v = (y - L.y0) / L.h;
            if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
            if (a.data[((Math.floor(v * a.h) * a.w) + Math.floor(u * a.w)) * 4 + 3] > 110) return { depth: d[name], what: name };
        }
        const t = this.treePx, px = x - this.pan('mid');
        if (y > t.top - 6 && y < t.foot + 4 && Math.abs(px - t.x) < t.r * 1.15 * (y - t.top) / (t.foot - t.top) + 8) return { depth: cam.tree.z, what: 'tree' };
        const z = LoneLogic.groundDepthAt(cam, px, y);
        if (z) return { depth: LoneLogic.clamp(z, 18, sc.lay.zCrest), what: 'slope' };
        return { depth: d.far, what: 'far' };
    }
    tapAt(x, y) {
        const hit = this.depthAt(x, y);
        this.tap = { ...hit, x, y, at: this.clock, until: this.clock + 45 };
        this.wake();
    }

    // ---- Keys -----------------------------------------------------------------------------------

    nextFocus() {
        const modes = ['tree', 'foreground', 'breathing'];
        this.config = { ...this.config, focus: modes[(modes.indexOf(this.config.focus) + 1) % modes.length] };
        WP.settings.save(this.config);
        this.tap = null;
        this.wake();
        return { tree: '🎄 Focus on the tree', foreground: '🌲 Focus on the foreground', breathing: '🫧 Focus breathing' }[this.config.focus];
    }
    nextShape() {
        const shapes = BokehOptics.SHAPES;
        this.config = { ...this.config, shape: shapes[(shapes.indexOf(this.config.shape) + 1) % shapes.length] };
        WP.settings.save(this.config);
        this.makeBaker();
        this.wake();
        return LONE_SHAPE_NAMES[this.config.shape];
    }
    nextLights() {
        const keys = LoneLogic.PALETTE_ORDER;
        this.config = { ...this.config, lights: keys[(keys.indexOf(this.config.lights) + 1) % keys.length] };
        WP.settings.save(this.config);
        this.tintWarm();
        this.wake();
        return LoneLogic.PALETTES[this.config.lights].name;
    }
    nextPattern() {
        const keys = LoneLogic.PATTERN_ORDER;
        this.config = { ...this.config, pattern: keys[(keys.indexOf(this.config.pattern) + 1) % keys.length] };
        WP.settings.save(this.config);
        this.wake();
        return LoneLogic.PATTERNS[this.config.pattern];
    }
    newForest() {
        this.seed = 2 + Math.floor(Math.random() * 1e6);
        this.host.storage.set('seed', this.seed);
        this.rebuild();
        return '🌲 Another hillside';
    }

    // ---- Snow -----------------------------------------------------------------------------------

    flakeWant() {
        if (this.host.reducedMotion) return 0;
        const area = this.W * this.H / (1280 * 800);
        return Math.round(this.config.snow * 380 * this.density() * Math.max(0.5, Math.min(1.6, area)));
    }
    seedFlakes() { this.flakes = []; const n = this.flakeWant(); for (let i = 0; i < n; i++) this.flakes.push(this.flake(true)); }
    flake(anywhere) {
        const R = Math.random, z = R() < 0.84 ? 3 * Math.pow(23, R()) : 0.5 * Math.pow(6, R()), cam = this.scene.cam;
        const vy = 0.11 * cam.fpx * Math.pow(z, -0.2) * (0.75 + R() * 0.5) * (this.H / 800) / (cam.fpx / 1600);
        return { z, x: R() * this.W, y: anywhere ? R() * this.H : -this.H * 0.06 - R() * 40, vy, p: R() * 6.28, w: 0.4 + R() * 0.8, born: anywhere ? 1 : 0, s: 0.6 + R() * 0.8 };
    }
    stepFlakes(dt) {
        const want = this.flakeWant(), W = this.W, H = this.H, wind = this.config.wind;
        // More or fewer, gradually: new ones from above, extras fall out.
        const rate = Math.max(want, 40) * 0.25;
        if (this.flakes.length < want) { let k = rate * dt; while (k > 0 && this.flakes.length < want) { if (k >= 1 || Math.random() < k) this.flakes.push(this.flake(false)); k -= 1; } }
        const gust = wind * (0.6 + 0.4 * Math.sin(this.t * 0.17) * Math.sin(this.t * 0.07 + 1));
        for (const f of this.flakes) {
            f.born = Math.min(1, f.born + dt * 1.5);
            const k = Math.pow(f.z, -0.35);
            f.y += f.vy * dt;
            f.x += (Math.sin(this.t * f.w + f.p) * 14 * k + gust * 220 * k) * dt * (H / 800);
        }
        const r = Math.min(W, H) * 0.12;
        for (let i = this.flakes.length - 1; i >= 0; i--) {
            const f = this.flakes[i];
            if (f.y < H + r && f.x > -r && f.x < W + r) continue;
            if (this.flakes.length > want) { this.flakes.splice(i, 1); continue; }
            const n = this.flake(false);
            if (f.x >= W + r) n.x = -r * 0.5 + Math.random() * W * 0.2, n.y = Math.random() * H * 0.8;
            else if (f.x <= -r) n.x = W + r * 0.5 - Math.random() * W * 0.2, n.y = Math.random() * H * 0.8;
            this.flakes[i] = n;
        }
    }

    // ---- Visitors ------------------------------------------------------------------------------
    // Now and then a deer, a fox or a young black bear comes in from beyond
    // the edge of the picture, crosses the slope with its pauses, and goes
    // out the other side. One at a time, often or rarely (the setting);
    // never in a thumbnail.

    viewAt(z) {
        const cam = this.scene.cam, m = LoneLogic.PAN.mid * this.W * 0.5;
        return [LoneLogic.worldX(cam, -m, z), LoneLogic.worldX(cam, this.W + m, z)];
    }
    callAnimal(kind) {
        if (this.animals.length) return null;
        const z = LONE_PATHS[kind], [x0, x1] = this.viewAt(z);
        const a = LoneAnimals.make(kind, z, x0, x1, Math.random);
        a.spawnX = a.x;
        a.treeX = this.scene.cam.tree.x;
        this.animals.push(a);
        this.wake();
        return a;
    }
    stepAnimals(dt) {
        const thumb = this.host.params.thumb, ok = this.config.animals !== 'off' && !thumb && !this.host.reducedMotion;
        if (ok && !this.animals.length && this.clock >= this.nextAnimalAt) this.callAnimal(LoneAnimals.pickKind(Math.random));
        for (const a of this.animals) {
            [a.x0, a.x1] = this.viewAt(a.z);
            for (const p of LoneAnimals.step(a, dt, Math.random)) this.prints.push(p);
            a.prints.length = 0;
        }
        if (this.animals.some(a => a.done)) {
            this.animals = this.animals.filter(a => !a.done);
            this.nextAnimalAt = this.clock + LoneAnimals.nextVisit(this.config.animals, false, Math.random);
        }
        // Footprints fill: faster the harder it snows.
        const fill = this.printFill = 300 / (0.5 + this.config.snow);
        for (const p of this.prints) p.age += dt;
        if (this.prints.length && this.prints[0].age > fill) this.prints = this.prints.filter(p => p.age < fill);
        if (this.prints.length > 500) this.prints.splice(0, this.prints.length - 500);
    }

    // The colours a visitor's coat takes here: the night's light, the tree's if it is near.
    beastColours(a, level) {
        const sc = this.scene, look = LoneArt.LOOKS[sc.look], T = sc.cam.tree, tint = sc.tint;
        const amb = look.snow.map(v => v / 215);
        const w = LoneLogic.warmAt(Math.hypot(a.x - T.x, a.z - T.z)) * Math.min(1.3, level);
        const ALB = {
            deer: { coat: [0.46, 0.37, 0.29], dark: [0.07, 0.06, 0.06], belly: [0.7, 0.64, 0.55], white: [0.92, 0.92, 0.9] },
            fox: { coat: [0.62, 0.3, 0.13], dark: [0.07, 0.06, 0.06], belly: [0.9, 0.88, 0.84], white: [0.9, 0.9, 0.88] },
            // Black, with a brown sheen where light rounds over the fur; a tan muzzle (white).
            bear: { coat: [0.085, 0.075, 0.068], dark: [0.02, 0.018, 0.018], belly: [0.035, 0.032, 0.03], white: [0.5, 0.37, 0.24], sheen: [0.34, 0.23, 0.14] },
        }[a.kind];
        const lit = (alb, k = 1) => `rgb(${alb.map((v, i) => Math.round(Math.min(255, 255 * v * k * (amb[i] + tint[i] * w * 0.45)))).join(',')})`;
        const rgba = (rgb, al) => rgb.replace('rgb', 'rgba').replace(')', `,${al})`);
        if (a.kind === 'bear') return {
            coat: lit(ALB.coat), far: lit(ALB.coat, 0.55), dark: lit(ALB.dark), white: lit(ALB.white),
            back: rgba(lit(ALB.sheen, 0.5), 0.5), belly: rgba(lit(ALB.belly), 0.7), sheen: rgba(lit(ALB.sheen), 0.3 + Math.min(0.35, w * 0.6)),
            eye: w > 0.05 ? `rgba(${tint.map(v => Math.round(255 * v)).join(',')},${Math.min(0.8, w * 1.4).toFixed(2)})` : null,
            warm: w, warmRim: `rgb(${tint.map(v => Math.round(255 * v * Math.min(1, 0.45 + w * 1.4))).join(',')})`,
            coolRim: `rgb(${look.snowLit.map(v => Math.round(Math.min(255, v * 1.15))).join(',')})`,
        };
        return {
            coat: lit(ALB.coat), far: lit(ALB.coat, 0.6), back: lit(ALB.coat, 0.55).replace('rgb', 'rgba').replace(')', ',0.85)'), dark: lit(ALB.dark), belly: lit(ALB.belly).replace('rgb', 'rgba').replace(')', ',0.8)'),
            white: lit(ALB.white), inner: lit([0.72, 0.68, 0.6]),
            warm: w, warmRim: `rgb(${tint.map(v => Math.round(255 * v * Math.min(1, 0.45 + w * 1.4))).join(',')})`,
            coolRim: `rgb(${look.snowLit.map(v => Math.round(Math.min(255, v * 1.15))).join(',')})`,
        };
    }

    // Paint a visitor now: rims first (the moon along its back, the tree's
    // light on the side toward it), then the coat, then a painted texture.
    beastSprite(a, s, level) {
        const K = LoneAnimals.KINDS[a.kind], P = LoneAnimals.pose(a), dpr = this.dpr, pad = 0.3;
        const k = s * dpr, W = Math.ceil((K.length + pad * 2) * k), H = Math.ceil(((K.box || K.height) + pad) * k);
        const c = this.spriteC = this.spriteC && this.spriteC.width >= W && this.spriteC.height >= H ? this.spriteC : LoneArt.canvas(W + 8, H + 8);
        const g = c.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, c.width, c.height);
        const ox = W / 2, oy = H - 2 * dpr, col = this.beastColours(a, level);
        const toward = Math.sign(this.scene.cam.tree.x - a.x) || 1, rim = Math.max(1, 0.8 * dpr);
        const at = (dx, dy) => g.setTransform(k * a.dir, 0, 0, -k, ox + dx, oy + dy);
        // Two passes a little apart, so the rim is a brushed edge, not a line.
        if (col.warm > 0.03) for (const [k, o] of [[0.6, 1.7], [1, 1]]) { g.globalAlpha = Math.min(1, col.warm * 3) * k; at(toward * rim * o, -rim * 0.4 * o); LoneAnimals.draw(g, P, col, col.warmRim); }
        for (const [k, o] of [[0.45, 1.8], [1, 1]]) { g.globalAlpha = (this.scene.look === 'day' ? 0.35 : 0.8) * k; at(-toward * rim * 0.3 * o, -rim * o); LoneAnimals.draw(g, P, col, col.coolRim); }
        g.globalAlpha = 1; at(0, 0); LoneAnimals.draw(g, P, col, null);
        // The painted texture: dabs of lighter and darker coat.
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.45;
        g.fillStyle = g.createPattern(this.furTile(), 'repeat'); g.fillRect(0, 0, W, H);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        return { c, W, H, ox, oy };
    }
    // A bear's print, seen low across the snow: a broad pad (the hind's
    // long, heel to toe; the fore's short and wide) and five toes in a row
    // ahead of it. p.x is where the toes were.
    bearPrint(g, p, x, y, s) {
        const d = p.dir, fs = 0.45, len = p.fore ? 0.05 : 0.085, wid = p.fore ? 0.055 : 0.045;
        g.beginPath(); g.ellipse(x - d * (len + 0.02) * s, y, Math.max(0.8, len * s), Math.max(0.5, wid * s * fs), 0, 0, Math.PI * 2); g.fill();
        const tr = Math.max(0.45, 0.014 * s);
        g.globalAlpha *= 0.7;
        g.beginPath();
        for (let i = 0; i < 5; i++) {
            const q = (i - 2) / 2, tx = x + d * (0.012 - Math.abs(q) * 0.007) * s, ty = y + q * wid * 1.15 * s * fs;
            g.moveTo(tx + tr, ty); g.arc(tx, ty, tr, 0, Math.PI * 2);
        }
        g.fill();
    }
    furTile() {
        if (this.fur) return this.fur;
        const n = 48, c = LoneArt.canvas(n, n), g = c.getContext('2d'), R = LoneLogic.rng(77);
        g.lineCap = 'round';
        for (let i = 0; i < 260; i++) {
            const x = R() * n, y = R() * n, a = (R() - 0.5) * 0.5, l = 1 + R() * 1.8, light = R() < 0.5;
            g.strokeStyle = light ? `rgba(255,240,220,${0.08 + R() * 0.1})` : `rgba(0,0,0,${0.1 + R() * 0.14})`;
            g.lineWidth = 0.6 + R() * 0.6;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
        }
        return (this.fur = c);
    }

    // A kind's prints and the visitor itself, cut by everything nearer
    // than its path, out of focus as its depth is.
    drawKind(g, kind, lens) {
        const a = this.animals.find(b => b.kind === kind), prints = this.prints.filter(p => p.kind === kind);
        if (!a && !prints.length) return;
        const sc = this.scene, cam = sc.cam, dpr = this.dpr, z = LONE_PATHS[kind], panMid = this.pan('mid'), W = this.W, H = this.H;
        const s = cam.fpx / z, look = LoneArt.LOOKS[sc.look], K = LoneAnimals.KINDS[kind];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        const grow = (x, y, rx, up, down) => { x0 = Math.min(x0, x - rx); x1 = Math.max(x1, x + rx); y0 = Math.min(y0, y - up); y1 = Math.max(y1, y + down); };
        const pts = prints.map(p => ({ p, x: LoneLogic.sx(cam, p.x, p.z) + panMid, y: LoneLogic.groundY(cam, p.x, p.z) }));
        const pr = kind === 'bear' ? 3 + 0.2 * s : 3;
        for (const q of pts) grow(q.x, q.y, pr, 3, 3);
        let ax = 0, ay = 0;
        if (a) { ax = LoneLogic.sx(cam, a.x, z) + panMid; ay = LoneLogic.groundY(cam, a.x, z); grow(ax, ay, (K.length / 2 + 0.3) * s, ((K.box || K.height) + 0.3) * s, 4); }
        const bx = Math.max(0, Math.floor(x0)), by = Math.max(0, Math.floor(y0)), bx1 = Math.min(W, Math.ceil(x1)), by1 = Math.min(H, Math.ceil(y1));
        if (bx1 <= bx || by1 <= by) return;
        const bw = bx1 - bx, bh = by1 - by, B = this.beast, bg = B.getContext('2d');
        bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalAlpha = 1; bg.globalCompositeOperation = 'source-over';
        bg.clearRect(bx * dpr, by * dpr, bw * dpr, bh * dpr);
        // Prints: little dents, shadowed, fading as the snow fills them.
        bg.setTransform(dpr, 0, 0, dpr, 0, 0);
        bg.fillStyle = LoneArt.css(LoneArt.lerp(look.shadow, look.snow, 0.3));
        const r0 = Math.max(0.7, s * (kind === 'deer' ? 0.05 : 0.035));
        for (const { p, x, y } of pts) {
            const f = 1 - p.age / this.printFill;
            bg.globalAlpha = Math.max(0, f * f) * 0.8;
            if (kind === 'bear') { this.bearPrint(bg, p, x, y, s); continue; }
            bg.beginPath(); bg.ellipse(x, y, r0, r0 * 0.45, 0, 0, Math.PI * 2); bg.fill();
        }
        bg.globalAlpha = 1;
        if (a) {
            const sp = this.beastSprite(a, s, this.level());
            bg.setTransform(1, 0, 0, 1, 0, 0);
            const tilt = Math.atan2(LoneLogic.groundY(cam, a.x + 0.5, z) - LoneLogic.groundY(cam, a.x - 0.5, z), s);
            bg.translate(ax * dpr, ay * dpr); bg.rotate(tilt * 0.6);
            bg.drawImage(sp.c, 0, 0, sp.W, sp.H, -sp.ox, -sp.oy, sp.W, sp.H);
            bg.setTransform(1, 0, 0, 1, 0, 0);
            // Where it first shows on the screen (for the smoke test: at an edge, never popping in).
            const sx0 = ax - (K.length / 2) * s, sx1 = ax + (K.length / 2) * s;
            if (!a.seen && sx1 > 0 && sx0 < W) a.seen = { x0: sx0, x1: sx1, W, state: a.state };
        }
        // Everything nearer than its path in front of it.
        bg.setTransform(1, 0, 0, 1, 0, 0); bg.globalCompositeOperation = 'destination-out';
        bg.drawImage(sc.masks[kind], (bx - panMid) * 0.5, by * 0.5, bw * 0.5, bh * 0.5, bx * dpr, by * dpr, bw * dpr, bh * dpr);
        bg.globalCompositeOperation = 'source-over';
        // Out of focus as its depth is.
        const r = LoneLogic.cocR(cam, z, lens) * dpr;
        if (r > 1.2) {
            const k = Math.max(0.06, Math.min(1, 1.6 / r)), t = this.blurC = this.blurC || LoneArt.canvas(8, 8);
            const tw = Math.max(1, Math.ceil(bw * dpr * k)), th = Math.max(1, Math.ceil(bh * dpr * k));
            if (t.width < tw || t.height < th) { t.width = Math.max(t.width, tw); t.height = Math.max(t.height, th); }
            const tg = t.getContext('2d'); tg.clearRect(0, 0, tw, th); tg.imageSmoothingQuality = 'high';
            tg.drawImage(B, bx * dpr, by * dpr, bw * dpr, bh * dpr, 0, 0, tw, th);
            g.imageSmoothingQuality = 'high';
            g.drawImage(t, 0, 0, tw, th, bx * dpr, by * dpr, bw * dpr, bh * dpr);
        } else g.drawImage(B, bx * dpr, by * dpr, bw * dpr, bh * dpr, bx * dpr, by * dpr, bw * dpr, bh * dpr);
    }


    // ---- The frame ------------------------------------------------------------------------------

    pan(name) { return -(this.scroll - 0.5) * LoneLogic.PAN[name] * this.W; }

    frame(now) {
        if (!this.running) return;
        const raw = this.lastNow ? Math.max(0, (now - this.lastNow) / 1000) : 0;
        this.lastNow = now;
        const dt = Math.min(0.1, raw);
        this.t += dt;
        this.clock += raw;
        this.stats.frames++;
        // The hour and the day, now and then.
        if (!this.checkedAt || this.clock - this.checkedAt > 15) { this.checkedAt = this.clock; this.checkHour(); }
        // Brushwork, a share of the frame.
        const thumb = this.host.params.thumb, fps = (this.quality || this.host.quality)?.fps || 60;
        this.pump(thumb ? 80 : Math.max(4, 300 / fps));
        // A new picture brushed: fade the old one out over it.
        if (this.pending?.done) {
            this.fade = { back: this.copyOf(this.back), front: this.copyOf(this.front), t: 0, dur: thumb ? 0.01 : 6 };
            this.scene = this.pending; this.pending = null;
            this.afterScene();
            this.dirty = true;
            if (this.scene.look === 'dusk') this.planLightUp(false);
        }
        // Focus: rack toward the target in log distance.
        const target = this.focusTarget();
        if (this.tap && this.clock >= this.tap.until) this.tap = null;
        this.focus = thumb ? target : LoneLogic.rackStep(this.focus, target, dt, this.tap ? 0.32 : 0.9);
        if (this.lightUp && this.clock - this.lightUp.at > 24 + 2) this.lightUp = null;
        const level = this.level();
        this.composite(level);
        this.foreFlakes = this.wants('glints');
        if (this.flakes.length || this.flakeWant()) this.stepFlakes(dt);
        this.stepAnimals(dt);
        this.draw(dt, level);
        if (this.fade) { this.fade.t += raw; if (this.fade.t >= this.fade.dur) this.fade = null; }
        this.baker.pump(thumb ? 40 : 2);
        if (!this.moving()) this.host.idleUntil(15000);
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }
    copyOf(c) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); return o; }

    checkHour() {
        const sc = this.pending || this.scene;
        if (sc.look !== this.look() || sc.festive !== this.festive()) this.rebuild();
    }

    moving() {
        return this.flakes.length > 0 || this.animals.length > 0 || LoneLogic.moving(this.config.pattern) || this.wants('glints') && this.glints.length > 0
            || !!this.lightUp || !!this.tap || !!this.fade || !!this.pending || !this.scene.done || this.baker.queue.size > 0
            || Math.abs(Math.log(this.focus / this.focusTarget())) > 0.002 || this.config.focus === 'breathing';
    }

    // The painting at the focus, into `back` (far, mid, near) and `front`
    // (the boughs): redone only when the blur or the light has moved.
    composite(level) {
        const sc = this.scene, lens = this.lens();
        const radii = {};
        let moved = this.dirty || !this.last || Math.abs(level - this.last.level) > 0.003 || this.last.scroll !== this.scroll || this.last.grain !== this.config.grain;
        for (const L of Object.values(sc.layers)) {
            radii[L.name] = LoneLogic.cocR(sc.cam, L.depth, lens);
            if (this.last && Math.abs(radii[L.name] - this.last.radii[L.name]) > Math.max(0.06, radii[L.name] * 0.015)) moved = true;
        }
        if (!moved) return;
        this.last = { level, radii, scroll: this.scroll, grain: this.config.grain };
        this.dirty = false;
        this.stats.composites++;
        const dpr = this.dpr, b = this.back.getContext('2d'), f = this.front.getContext('2d');
        b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
        b.fillStyle = '#000'; b.fillRect(0, 0, this.back.width, this.back.height);
        f.setTransform(1, 0, 0, 1, 0, 0); f.globalAlpha = 1; f.globalCompositeOperation = 'source-over';
        f.clearRect(0, 0, this.front.width, this.front.height);
        for (const name of ['far', 'mid', 'near']) this.layerInto(b, sc.layers[name], radii[name], level);
        // The haze round the tree, and its glow on the low cloud.
        const t = this.treePx, mx = t.x + this.pan('mid'), my = (t.top + t.foot) / 2, hh = (t.foot - t.top);
        b.globalCompositeOperation = 'lighter';
        b.globalAlpha = Math.min(1, 0.2 * level);
        b.drawImage(this.hazeSprite, (mx - hh * 1.1) * dpr, (my - hh * 1.05) * dpr, hh * 2.2 * dpr, hh * 2.1 * dpr);
        b.globalAlpha = Math.min(1, 0.07 * level);
        b.drawImage(this.hazeSprite, (mx - this.W * 0.35) * dpr, (t.top - hh * 1.6) * dpr, this.W * 0.7 * dpr, hh * 1.5 * dpr);
        b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
        this.layerInto(f, sc.layers.fore, radii.fore, level);
        // A vignette and the film's grain over the back.
        const W = this.back.width, H = this.back.height;
        const v = b.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.hypot(W, H) * 0.62);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,8,${sc.look === 'day' ? 0.25 : 0.5})`);
        b.fillStyle = v; b.fillRect(0, 0, W, H);
        if (this.config.grain > 0) {
            b.globalCompositeOperation = 'overlay'; b.globalAlpha = Math.min(1, this.config.grain * 0.35);
            b.fillStyle = b.createPattern(this.grain, 'repeat'); b.fillRect(0, 0, W, H);
            b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
        }
    }
    // One layer at blur radius r: the two baked steps either side, cross-faded; its warm plate added at the light's level.
    layerInto(g, L, r, level) {
        const dpr = this.dpr, [i, t] = LoneLogic.stepMix(L.steps, r), pan = this.pan(L.name);
        // Boughs out of focus in front of the lens are seen round as much as
        // seen: the lens looks past their needles, so they thin to a veil.
        const veil = L.name === 'fore' ? 1 - 0.6 * LoneLogic.smooth(r / Math.max(1, L.steps[L.steps.length - 1])) : 1;
        g.globalAlpha = veil;
        const x = (L.x0 + pan) * dpr, y = L.y0 * dpr, w = L.w * dpr, h = L.h * dpr;
        const a = L.levels[i], bb = L.levels[Math.min(i + 1, L.levels.length - 1)];
        // During the brushwork the sharp step is the canvas being painted.
        const ambOf = lv => lv.r <= 0.01 ? (L.amb || L.ambU) : lv.amb;
        if (t < 0.01 || a === bb) g.drawImage(ambOf(a), x, y, w, h);
        else if (t > 0.99) g.drawImage(ambOf(bb), x, y, w, h);
        else if (L.name === 'far') { g.drawImage(ambOf(a), x, y, w, h); g.globalAlpha = t; g.drawImage(ambOf(bb), x, y, w, h); }
        else {
            // Exact for a layer with holes: (1 − t)·A + t·B, added in a scratch canvas.
            const s = this.tmp.getContext('2d');
            s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.globalAlpha = 1;
            s.clearRect(0, 0, this.tmp.width, this.tmp.height);
            s.globalAlpha = 1 - t; s.drawImage(ambOf(a), x, y, w, h);
            s.globalCompositeOperation = 'lighter'; s.globalAlpha = t; s.drawImage(ambOf(bb), x, y, w, h);
            s.globalAlpha = 1; s.globalCompositeOperation = 'source-over';
            g.drawImage(this.tmp, 0, 0);
        }
        g.globalAlpha = 1;
        if (!L.warmU || level <= 0.002) return;
        const wx = (L.wx0 + pan) * dpr, wy = L.wy0 * dpr, ww = L.ww * dpr, wh = L.wh * dpr;
        const warmOf = lv => lv.r <= 0.01 && L.warm && !lv.warmT ? L.warm : (lv.warmT || lv.warm);
        g.globalCompositeOperation = 'lighter';
        for (let k = level; k > 0.002; k -= 1) {
            const lv = Math.min(1, k);
            if (t < 0.01 || a === bb) { g.globalAlpha = lv; g.drawImage(warmOf(a), wx, wy, ww, wh); }
            else { g.globalAlpha = lv * (1 - t); g.drawImage(warmOf(a), wx, wy, ww, wh); g.globalAlpha = lv * t; g.drawImage(warmOf(bb), wx, wy, ww, wh); }
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    draw(dt, level) {
        const g = this.ctx, dpr = this.dpr, sc = this.scene, cam = sc.cam, lens = this.lens(), W = this.W, H = this.H;
        const look = LoneArt.LOOKS[sc.look], day = sc.look === 'day';
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
        g.globalCompositeOperation = 'copy';
        g.drawImage(this.back, 0, 0);
        g.globalCompositeOperation = 'source-over';
        if (this.fade) { g.globalAlpha = 1 - LoneLogic.smooth(this.fade.t / this.fade.dur); g.drawImage(this.fade.back, 0, 0); g.globalAlpha = 1; }
        g.globalCompositeOperation = 'screen';
        const panMid = this.pan('mid'), eyeK = 0.45;
        const eye = (x, y, r) => r > 6 ? BokehOptics.catsEye(x, y, W, H, eyeK) : null;
        let drawn = 0;
        // Glints in the pool: points of snow catching the light, twinkling as the eye moves.
        if (this.wants('glints') && level > 0.05) {
            const r0 = LoneLogic.cocR(cam, cam.tree.z, lens), col = this.flakeColours[3];
            const dens = this.density();
            for (let i = 0; i < this.glints.length; i++) {
                if (i / this.glints.length > dens) break;
                const gl = this.glints[i], tw = Math.pow(Math.max(0, Math.sin(this.t * gl.rate + gl.phase * 6.28)), 12);
                if (tw < 0.02) continue;
                const r = Math.hypot(r0, 0.7), x = gl.sx + panMid, y = gl.sy;
                this.baker.draw(g, col, x * dpr, y * dpr, r * dpr, Math.min(1, tw * level * 0.9 * Math.min(1, 1.6 / r)), 1, null);
                drawn++;
            }
        }
        // A visitor behind the tree passes behind its bulbs too.
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        for (const kind of Object.keys(LONE_PATHS)) if (LONE_PATHS[kind] >= cam.tree.z) this.drawKind(g, kind, lens);
        g.globalCompositeOperation = 'screen';
        // The bulbs: sharp points with a glow when the tree is in focus,
        // discs the size their distance makes them when it isn't.
        const pattern = this.host.reducedMotion && this.config.pattern !== 'steady' ? 'slow-fade' : this.config.pattern;
        const bright = this.config.brightness * (day ? 0.55 : 1);
        const eve = sc.festive === 'eve' || sc.festive === 'day';
        // Where the tree's discs pile on one another, light adding up would
        // clip to a white blot: each is dimmed by about how many it overlaps.
        const tr = Math.hypot(LoneLogic.cocR(cam, cam.tree.z, lens), 1.5), tA = this.treePx.r * (this.treePx.foot - this.treePx.top);
        const crowd = Math.min(1, Math.pow(4 / Math.max(1, this.bulbs.length * Math.PI * tr * tr / Math.max(1, tA)), 0.42));
        for (const b of this.bulbs) {
            const power = b.star ? 1 : LoneLogic.level(pattern, this.t, b);
            b.f = LoneLogic.filament(b.f, power, dt);
            const lit = this.litOf(b) * b.f;
            if (lit < 0.003) continue;
            const x = b.sx + panMid, y = b.sy;
            const core = b.star ? 2.6 : 1.5 * b.size;
            const r = Math.hypot(LoneLogic.cocR(cam, b.z, lens), core);
            const hidden = b.front < -0.25 ? 0.28 : b.front < 0 ? 0.6 : 1;
            const colour = this.colourOf(b);
            const a = bright * lit * hidden * Math.pow(Math.min(1, 1.6 * core / r), 0.55) * (b.star ? 1 : crowd) * (b.star && eve ? 1.6 : 1);
            this.baker.draw(g, colour, x * dpr, y * dpr, r * dpr, Math.min(1, a * 1.15), BokehOptics.side(b.z, lens.focus), eye(x, y, r));
            // The glow a sharp bulb has, fading as it goes out of focus.
            const sharp = 1 - LoneLogic.smooth((r - core) / 7);
            if (sharp > 0.02) {
                const halo = this.halos.get(colour), hr = (b.star ? 16 : 9) * b.size * (eve && b.star ? 1.5 : 1);
                g.globalAlpha = Math.min(1, 0.7 * sharp * lit * hidden * bright);
                g.drawImage(halo, (x - hr) * dpr, (y - hr) * dpr, hr * 2 * dpr, hr * 2 * dpr);
            }
            if (b.star && sharp > 0.02) {
                const fr = (eve ? 46 : 22) * Math.max(0.6, this.H / 900);
                g.globalAlpha = Math.min(1, (eve ? 0.95 : 0.45) * sharp * lit * bright * (0.9 + 0.1 * Math.sin(this.t * 1.3)));
                g.drawImage(this.flare, (x - fr) * dpr, (y - fr) * dpr, fr * 2 * dpr, fr * 2 * dpr);
            }
            drawn++;
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        for (const kind of Object.keys(LONE_PATHS)) if (LONE_PATHS[kind] < cam.tree.z) this.drawKind(g, kind, lens);
        // Snow behind the boughs, then the boughs, then the snow in front of them.
        const T = cam.tree, tc = { x: this.treePx.x + panMid, y: (this.treePx.top + this.treePx.foot) / 2 }, th = this.treePx.foot - this.treePx.top;
        const foreZ = LoneLogic.layerDepths(cam).fore;
        const flakes = (front) => {
            g.globalCompositeOperation = day ? 'source-over' : 'screen';
            for (const f of this.flakes) {
                if ((f.z < foreZ) !== front) continue;
                const s0 = Math.max(0.55, cam.fpx * 0.0035 * f.s / f.z), r = Math.hypot(LoneLogic.cocR(cam, f.z, lens), s0);
                const x = f.x - (this.scroll - 0.5) * W * 0.07 / f.z, y = f.y;
                if (x < -r || x > W + r || y < -r || y > H + r) continue;
                // The tree's light on it: near it in the world, or between us and it, backlit.
                const wy = cam.camH - (y - cam.hY) * f.z / cam.fpx, wx = LoneLogic.worldX(cam, x - panMid, f.z);
                let warm = LoneLogic.warmAt(Math.hypot(wx - T.x, wy - T.y - 3, f.z - T.z)) * 1.6;
                if (f.z < T.z) { const s = Math.hypot(x - tc.x, y - tc.y) / th; warm += 0.9 * Math.exp(-s * s * 2.2) * (1 - f.z / T.z); }
                warm = Math.min(1, warm * Math.min(1.4, level));
                const q = Math.round(warm * 3);
                // The same light spread over a bigger disc is dimmer: out in the
                // cool shadow a big one is barely there; in the tree's light it
                // takes its colour and glows.
                const e = Math.min(1, Math.pow(2 * s0 / r, 1.3));
                const a = f.born * (look.flakeA * e * (r > 5 ? 0.4 : 1) + warm * 0.9 * Math.max(e, 0.14)) * (day ? 1.1 : 1);
                if (a < 0.004) continue;
                this.baker.draw(g, this.flakeColours[q], x * dpr, y * dpr, r * dpr, Math.min(1, a), BokehOptics.side(f.z, lens.focus), eye(x, y, r));
                drawn++;
            }
            g.globalCompositeOperation = 'source-over';
        };
        flakes(false);
        g.globalAlpha = 1;
        g.drawImage(this.front, 0, 0);
        if (this.fade) { g.globalAlpha = 1 - LoneLogic.smooth(this.fade.t / this.fade.dur); g.drawImage(this.fade.front, 0, 0); g.globalAlpha = 1; }
        flakes(true);
        // The focus square, as a phone shows it.
        if (this.tap && this.clock - this.tap.at < 1.6) {
            const u = (this.clock - this.tap.at) / 1.6, s = (34 - 8 * LoneLogic.smooth(u * 3)) * dpr, x = this.tap.x * dpr, y = this.tap.y * dpr;
            g.globalAlpha = (1 - LoneLogic.smooth((u - 0.6) / 0.4)) * 0.9;
            g.strokeStyle = '#ffd36a'; g.lineWidth = 1.5 * dpr;
            g.strokeRect(x - s, y - s, s * 2, s * 2);
            g.globalAlpha = 1;
        }
        this.stats.drawn = drawn;
    }

    // For tests.
    debugState() {
        const sc = this.scene, lens = this.lens();
        const radii = {};
        for (const L of Object.values(sc.layers)) radii[L.name] = +LoneLogic.cocR(sc.cam, L.depth, lens).toFixed(2);
        const tree = this.bulbs.filter(b => !b.star);
        const meanR = tree.reduce((s, b) => s + LoneLogic.cocR(sc.cam, b.z, lens), 0) / tree.length;
        return {
            seed: this.seed, look: sc.look, festive: sc.festive, focus: +this.focus.toFixed(3), target: +this.focusTarget().toFixed(3), mode: this.config.focus,
            radii, bulbR: +meanR.toFixed(2), tap: this.tap ? { depth: +this.tap.depth.toFixed(2), what: this.tap.what } : null,
            treeZ: sc.cam.tree.z, treePx: this.treePx, level: +this.level().toFixed(3), lightUp: !!this.lightUp,
            lit: +(this.bulbs.reduce((s, b) => s + this.litOf(b), 0) / this.bulbs.length).toFixed(3),
            done: sc.done, pending: !!this.pending, flakes: this.flakes.length, want: this.flakeWant(), bulbs: this.bulbs.length,
            frames: this.stats.frames, composites: this.stats.composites, builds: this.stats.builds, drawn: this.stats.drawn,
            shape: this.config.shape, lights: this.config.lights, pattern: this.config.pattern, glints: this.glints.length,
            animals: this.animals.map(a => ({ kind: a.kind, state: a.state, x: +a.x.toFixed(2), sx: +(LoneLogic.sx(sc.cam, a.x, a.z) + this.pan('mid')).toFixed(1), spawnX: a.spawnX, x0: a.x0, x1: a.x1, seen: a.seen || null, stops: a.stops, rear: +(a.rear || 0).toFixed(2), reared: !!a.reared })),
            prints: this.prints.length,
        };
    }
}

// The visitors' paths: the depth (m) each walks across the slope at. The
// deer behind the tree, the fox in front of it, the bear just in front of
// it, through its pool of light.
const LONE_PATHS = { deer: 46, fox: 30, bear: 34 };
const LONE_SHAPE_NAMES = { round: '⚪ Round', hexagon: '⬡ Six blades', octagon: '🛑 Eight blades', snowflake: '❄️ Snowflake', star: '⭐ Star', tree: '🎄 Little tree' };
