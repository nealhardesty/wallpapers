// ============================================================================
// Nine Lives Run (SPEC §10.50): an endless, side-scrolling pixel stroll in
// the spirit of Pixel Quest and Im-paw-sible Tower. A hero (a cat, unless
// you say otherwise) ambles from the garden over the fences and the
// rooftops, through the park, the market and the town at night, out into
// Pixel Quest's lands and round again: sniffing flowers, napping in
// sunbeams, bonking crates of treats, hopping critters, curling up for a nap
// at the end of every stretch. Arrows or WASD and Space (or a tap, a drag,
// or the on-screen controller) take over at once and it plays at a proper
// platformer's pace; ten quiet seconds and the stroll resumes.
//
// The game is drawn at its own pixel size into a small canvas and blown up
// by a whole number in one copy. The rules are run-logic.js and run-game.js
// (no DOM, unit-tested); the art is run-art.js over Pixel Quest's heroes,
// hats, friends and monsters and the tower's treats and palettes.
// ============================================================================

class NineLivesRunAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.keys = new Set();
        this.jumpKeys = new Set();      // jump keys held down (any of them keeps the jump held)
        this.acc = 0;
        this.time = 0;
        this.frames = 0;
        this.paused = false;
        this.scroll = 0;
        this.quality = host.quality;
        this.dens = host.quality.density;        // eased towards the tier's density
        this.critters = [];
        this.weather = [];
        this.chunkArt = new Map();
        this.layerArt = new Map();
        this.carrierT = 25 + Math.random() * 30;
        this.fishT = 4;
    }

    // ---- Lifecycle ------------------------------------------------------------------------
    start() {
        if (this.running) return;
        this.running = true;
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'nine-lives-canvas';
        Object.assign(this.canvas.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none', imageRendering: 'pixelated' });
        document.body.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.low = document.createElement('canvas');
        this.g = this.low.getContext('2d');
        this.bank = new NineArt.Bank(this.config.palette);
        this.touch = new NineTouch({
            pad: d => { if (!this.game) return; if (this.paused && (d.left || d.right || d.up || d.down)) { this.paused = false; this.touch.sync(); } const dir = (d.right ? 1 : 0) - (d.left ? 1 : 0); this.game.input({ dir }); if (d.up && !this.padUp) this.game.input({ jump: true, hold: true }); if (!d.up && this.padUp) this.game.input({ hold: false }); if (d.down && !this.padDown) this.game.input({ down: true }); this.padUp = d.up; this.padDown = d.down; },
            jump: () => { if (this.paused) { this.paused = false; this.touch.sync(); } this.game?.input({ jump: true, hold: true }); },
            jumpUp: () => this.game?.input({ hold: false }),
            run: on => this.game?.input({ run: on }),
            auto: () => { this.keys.clear(); this.game?.release(); this.paused = false; this.touch.sync(); },
            pause: () => { this.paused = !this.paused; },
            settings: () => WP.stage?.openPanel?.(),
            paused: () => this.paused,
        });
        if (!this.host.params.thumb) this.touch.mount(this.config, this.host.insets.bottom || 0);
        this.layout();
        this.newGame(true);
        this.listen();
        this.last = 0;
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        cancelAnimationFrame(this.frameId);
        for (const off of this.listeners) off();
        this.listeners = [];
        this.touch.destroy();
        this.canvas.remove();
        this.canvas = this.ctx = null;
    }

    heroTable() {
        const out = {};
        for (const [key, h] of Object.entries(QuestArt.HEROES)) out[key] = { speed: h.speed, currency: h.currency, variants: h.variants.length, name: h.name };
        return out;
    }

    newGame(first = false) {
        const seed = (Math.random() * 4294967296) >>> 0;
        const names = {};
        for (const [k, c] of Object.entries(QuestArt.COMPANIONS)) names[k] = c.name;
        this.game = new NineGame({ W: this.W, H: this.playH, config: this.config, date: this.host.now(), seed, heroes: this.heroTable(), names, density: this.dens });
        this.chunkArt.clear();
        this.critters = [];
        if (first) {
            // Alive on the first frame: a few seconds already strolled
            for (let i = 0; i < 60 * 3; i++) this.game.step();
            this.game.snapCamera();
            this.seedCritters();
            // The thumbnail: a few friends already trailing along
            if (this.host.params.thumb) { for (const k of ['kittenOrange', 'chick', 'kittenTux']) this.game.addFriend(k); this.game.bubbles = []; for (let i = 0; i < 60 * 3; i++) this.game.step(); this.game.snapCamera(); }
            const B = NineLogic.BIOMES[this.game.biome];
            this.game.banner = { text: B.name.toUpperCase(), sub: 'A STROLL BEGINS', t: 3.6 };
            this.overcast = null;
        }
    }

    // ---- Size: whole-number pixels; portrait gets a taller view -----------------------
    layout() {
        const dpr = window.devicePixelRatio || 1;
        const cw = Math.max(1, Math.round(innerWidth * dpr)), ch = Math.max(1, Math.round(innerHeight * dpr));
        const reserve = Math.max(this.host.insets.bottom || 0, this.touch?.height() || 0);
        const inset = Math.round(reserve * dpr);
        const portrait = this.portrait = innerWidth < innerHeight * 0.85;
        // Zoom (cozy: big pixels, the default; chunky: bigger still, Pixel Quest's): [game px across a phone held upright, game px tall on a wide screen]
        const Z = { chunky: [120, 128], cozy: [148, 164], classic: [184, 208], roomy: [228, 256] }[this.config.zoom] || [148, 164];
        const s = Math.max(1, portrait ? Math.round(cw / Z[0]) : Math.round((ch - inset) / Z[1]));
        const T = NineLogic.TILE, R = NineLogic.ROWS;
        this.s = s;
        this.canvas.width = cw; this.canvas.height = ch;
        this.W = Math.ceil(cw / s); this.lowH = Math.ceil(ch / s);
        this.playH = Math.floor((ch - inset) / s);             // nothing to stand on below this
        // Where the world sits: on a wide screen its foot on the bottom of the play area; held
        // upright, the usual ground (four tiles up) about 62% of the way down, sky and scenery
        // above, soil below
        const groundY = portrait ? Math.round(this.lowH * 0.62) : this.playH - 4 * T;
        this.baseTop = Math.min(this.playH - R * T, groundY - (R - 4) * T);
        this.camY = 0;
        this.worldTop = this.baseTop;
        this.low.width = this.W; this.low.height = this.lowH;
        this.g.imageSmoothingEnabled = false;
        this.ctx.imageSmoothingEnabled = false;
        this.skyKey = null;
        if (this.game) this.game.resize(this.W, this.playH);
    }

    // ---- Input --------------------------------------------------------------------------------
    listen() {
        const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); this.listeners.push(() => target.removeEventListener(type, fn, opts)); };
        on(window, 'resize', () => { clearTimeout(this.resizeTimer); this.resizeTimer = setTimeout(() => this.running && this.layout(), 200); });
        if (this.host.params.thumb) return;
        const MAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', ArrowDown: 'down', a: 'left', d: 'right', w: 'jump', s: 'down', ' ': 'jump', Shift: 'run', x: 'run', z: 'jump' };
        const push = () => { const k = this.keys; this.game.input({ dir: (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), run: k.has('run') }); };
        on(document, 'keydown', e => {
            if (!this.config.keyboard || e.metaKey || e.ctrlKey || e.altKey || e.target?.closest?.('input, select, textarea')) return;
            if (e.key === 'Escape') { this.keys.clear(); this.game.release(); return; }
            const k = MAP[e.key] || MAP[e.key.toLowerCase?.()];
            if (!k) return;
            e.preventDefault();
            if (k === 'jump') { if (!e.repeat) { this.jumpKeys.add(e.key.toLowerCase()); this.game.input({ jump: true, hold: true }); } return; }
            if (k === 'down') { if (!e.repeat) this.game.input({ down: true }); return; }
            this.keys.add(k);
            push();
        });
        on(document, 'keyup', e => {
            const k = MAP[e.key] || MAP[e.key.toLowerCase?.()];
            // Let go of the jump: the rise is cut short (a tap hops, a hold leaps)
            if (k === 'jump') { this.jumpKeys.delete(e.key.toLowerCase()); if (!this.jumpKeys.size) this.game.input({ hold: false }); return; }
            if (!k || !this.keys.has(k)) return;
            this.keys.delete(k);
            push();
        });
        on(window, 'blur', () => { if (this.jumpKeys.size) { this.jumpKeys.clear(); this.game.input({ hold: false }); } if (this.keys.size) { this.keys.clear(); push(); } });
        // Taps jump, drags steer (never Android's page swipes)
        let from = null;
        const steer = (x, y) => {
            const dx = x - from.x, dy = y - from.y, dead = 14;
            this.game.input({ dir: Math.abs(dx) > dead ? Math.sign(dx) : 0 });
            if (dy < -dead * 2 && !from.jumped) { from.jumped = true; this.game.input({ jump: true, hold: true }); }      // a swipe up jumps; held up, higher
            if (dy > dead * 2 && !from.down) { from.down = true; this.game.input({ down: true }); }
        };
        this.listeners.push(this.host.gestures({
            tap: () => { if (this.config.touch) this.game.input({ jump: true }); },
            start: (x, y) => { if (this.config.touch) from = { x, y }; },
            move: (x, y) => { if (this.config.touch && from) steer(x, y); },
            end: () => { if (from) { this.game.input(from.jumped ? { dir: 0, hold: false } : { dir: 0 }); from = null; } },
        }));
    }

    // ---- Settings and keys ---------------------------------------------------------------------
    applySettings(config) {
        const before = this.config;
        this.config = config;
        if (!this.game) return;
        this.game.config = config;
        const changed = keys => keys.some(k => JSON.stringify(before[k]) !== JSON.stringify(config[k]));
        if (changed(['palette'])) { this.bank = new NineArt.Bank(config.palette); this.chunkArt.clear(); this.layerArt.clear(); this.fgArt = null; this.skyKey = null; }
        if (changed(['zoom'])) this.layout();
        if (changed(['touchControls', 'touchScale', 'touchPosition', 'touchSwap'])) { if (!this.host.params.thumb) this.touch.mount(config, this.host.insets.bottom || 0); this.layout(); }
        if (changed(['seasonal'])) { this.chunkArt.clear(); this.layerArt.clear(); }
        if (changed(['hero', 'heroVariant', 'route', 'difficulty', 'enemyDensity'])) { this.newGame(true); }
    }
    save() { WP.settings.save(this.config); }

    nextHero() {
        const keys = Object.keys(QuestArt.HEROES);
        const pool = TowerLogic.heroPool(this.config.hero, keys);
        const list = pool.length > 1 ? pool : keys;
        const next = list[(list.indexOf(this.game.heroKey) + 1) % list.length];
        if (pool.length <= 1) { this.config = { ...this.config, hero: next, heroVariant: 0 }; this.save(); this.game.config = this.config; }
        this.game.setHero(next, 0);
        const h = QuestArt.HEROES[next];
        return `${h.icon} ${h.name}${TowerLogic.MOVES[next]?.note ? `: ${TowerLogic.MOVES[next].note}` : ''}`;
    }
    nextLook() {
        const looks = QuestArt.HEROES[this.game.heroKey].variants;
        const v = (this.game.variant + 1) % looks.length;
        if (this.config.hero !== 'cats' && this.config.hero !== 'everyone') { this.config = { ...this.config, heroVariant: v }; this.save(); this.game.config = this.config; }
        this.game.variant = v;
        return looks[v].name;
    }
    nextHat() {
        const keys = Object.keys(QuestArt.HATS);
        const next = keys[(keys.indexOf(this.config.hat) + 1) % keys.length];
        this.config = { ...this.config, hat: next };
        this.game.config = this.config;
        this.save();
        return QuestArt.HATS[next].name;
    }
    nextPalette() {
        const keys = Object.keys(TowerArt.FILTERS);
        const next = keys[(keys.indexOf(this.config.palette) + 1) % keys.length];
        this.applySettings({ ...this.config, palette: next });
        this.save();
        return TowerArt.FILTERS[next].name;
    }
    nextBiome() { return `On to ${this.game.nextBiome()}`; }
    newJourney() { this.game.newJourney(); this.game.snapCamera(); this.chunkArt.clear(); return 'A new journey begins'; }

    // ---- Quality, scroll, pause -----------------------------------------------------------------
    onQuality(q) { this.quality = q; if (this.game) this.game.density = q.density; }
    onScroll(x) { this.scroll = x; }
    onResume() { this.last = 0; }

    // ---- The loop ---------------------------------------------------------------------------
    frame(now) {
        if (!this.running) return;
        this.frameId = requestAnimationFrame(t => this.frame(t));
        const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
        this.last = now;
        this.time += dt;
        // Density eases to the tier's (Auto changes it live): trim and add gradually
        this.dens += (this.quality.density - this.dens) * Math.min(1, dt * 0.5);
        const G = this.game;
        G.date = this.host.now();
        G.dark = this.darkNow();
        if (!this.paused) {
            this.acc += dt * (this.config.gameSpeed || 1);
            let n = 0;
            while (this.acc >= NineLogic.STEP && n++ < 20) { this.snap(); G.step(); this.acc -= NineLogic.STEP; }
            if (n >= 20) this.acc = 0;
            this.stepCritters(dt);
            this.stepWeather(dt);
            for (const e of G.takeEvents()) if (e.k === 'fish') this.jumpFish(e.x);
        }
        // Drawn between the last two fixed steps, so 30, 90 or 120 fps all glide
        const undo = this.lerp(this.paused ? 1 : Math.min(1, this.acc / NineLogic.STEP));
        this.draw(dt);
        undo();
        this.frames++;
    }
    // Where things were before a step...
    snap() {
        const G = this.game, h = G.hero;
        h.px = h.x; h.py = h.y; G.pcamX = G.camX;
        for (const f of G.foes) { f.px = f.x; f.py = f.y; }
    }
    // ...and, for drawing, a moment between then and now (never across a jump in place: a respawn, a warp)
    lerp(a) {
        const G = this.game, saved = [];
        if (a >= 1 || G.pcamX == null) return () => {};
        const mix = (o, k, p) => { const v = o[k], from = o[p]; if (from == null || Math.abs(v - from) > 24) return; saved.push(o, k, v); o[k] = from + (v - from) * a; };
        mix(G.hero, 'x', 'px'); mix(G.hero, 'y', 'py'); mix(G, 'camX', 'pcamX');
        for (const f of G.foes) { mix(f, 'x', 'px'); mix(f, 'y', 'py'); }
        return () => { for (let i = 0; i < saved.length; i += 3) saved[i][saved[i + 1]] = saved[i + 2]; };
    }

    // ---- Time of day -----------------------------------------------------------------------
    clockHour() { return NineLogic.hourOf(this.host.now()); }
    skyHourAt(biome) { return NineLogic.skyHour(this.clockHour(), biome, this.config.sky); }
    darkNow() {
        const b = this.blend();
        const d1 = NineLogic.darkness(this.skyHourAt(b.a)), d2 = NineLogic.darkness(this.skyHourAt(b.b));
        return d1 + (d2 - d1) * b.k;
    }
    season() { return this.config.seasonal ? NineLogic.season(this.host.now()) : 'summer'; }

    // Which biomes the view is between, and how far: { a, b, k }
    blend() {
        const G = this.game, x = G.camX + this.W / 2;
        const ch = G.world.chunkAt(Math.floor(x / NineLogic.TILE));
        if (!ch) return { a: G.biome || 'garden', b: G.biome || 'garden', k: 0 };
        if (!ch.from) return { a: ch.biome, b: ch.biome, k: 0 };
        const t = (x / NineLogic.TILE - ch.x0) / ch.w;
        const k = Math.max(0, Math.min(1, (t - 0.15) / 0.7));
        return { a: ch.from, b: ch.biome, k: k * k * (3 - 2 * k) };
    }

    // ---- Drawing ------------------------------------------------------------------------------------
    px(c, x, y, w, h) { const g = this.g; g.fillStyle = this.bank.css(c); g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
    text(str, x, y, color = '#fcfcfc', align, shadow = true) { return TowerArt.text(this.bank, this.g, str, x, y, color, { align, shadow }); }

    layersFor(biome) {
        const key = `${biome}:${this.season()}`;
        let L = this.layerArt.get(key);
        if (!L) { L = NineArt.paintLayers(this.bank, biome, this.season(), this.lowH); this.layerArt.set(key, L); }
        return L;
    }
    horizon() { return this.worldTop + (NineLogic.ROWS - 3) * NineLogic.TILE; }

    draw(dt) {
        const g = this.g, G = this.game, t = this.time;
        // Follow the hero up when it climbs above the top of a cozy view; ease back down
        const want = Math.max(0, 14 - (G.hero.y - 26 + this.baseTop));
        this.camY += (want - this.camY) * Math.min(1, dt * 4 || 1);
        this.worldTop = this.baseTop + Math.round(this.camY);
        const b = this.blend();
        const dark = G.dark;
        this.drawSky(b, dark, t);
        if (dark > 0.02) { g.globalAlpha = this.nightShade(); this.px('#0c1030', 0, 0, this.W, this.lowH); g.globalAlpha = 1; }
        this.drawStars(b, dark, t);
        this.drawLayers(b, t);
        this.drawWorld(t);
        this.drawCritters(t, 'back');
        this.drawThings(t);
        this.drawFoes(t);
        this.drawFriends(t);
        this.drawHero(t);
        this.drawPits(t, 'front');
        this.drawCritters(t, 'front');
        this.drawForeground();

        this.drawParticles();
        this.drawWeather(t);
        // Night: what glows in front of everything
        if (dark > 0.02) this.drawGlowFront(dark, t);
        this.drawWords(t);
        this.drawHud();
        if (G.phase === 'nap') this.drawTally();
        if (G.phase === 'restart') this.drawRestart();
        if (this.paused) { g.globalAlpha = 0.5; this.px('#140c1c', 0, 0, this.W, this.lowH); g.globalAlpha = 1; this.text('PAUSED', this.W / 2, this.lowH * 0.4, '#fcfcfc', 'center'); }
        this.ctx.drawImage(this.low, 0, 0, this.W * this.s, this.lowH * this.s);
    }

    drawSky(b, dark, t) {
        const g = this.g, H = this.lowH;
        const h1 = Math.round(this.skyHourAt(b.a) * 10) / 10, h2 = Math.round(this.skyHourAt(b.b) * 10) / 10;
        const key = `${b.a}:${h1}:${b.b}:${h2}:${H}:${this.config.palette}`;
        if (this.skyKey !== key) {
            this.skyKey = key;
            this.skyA = NineArt.skyStrip(this.bank, h1, b.a, H);
            this.skyB = b.a === b.b && h1 === h2 ? null : NineArt.skyStrip(this.bank, h2, b.b, H);
        }
        g.drawImage(this.skyA, 0, 0, this.W, H);
        if (this.skyB && b.k > 0.01) { g.globalAlpha = b.k; g.drawImage(this.skyB, 0, 0, this.W, H); g.globalAlpha = 1; }
        // Rain clouds over: a grey wash comes and goes with the weather
        const wet = this.config.weather !== false && this.game.weatherHere() === 'rain' ? 1 : 0;
        this.overcast = this.overcast == null ? wet : this.overcast + (wet - this.overcast) * 0.02;
        if (this.overcast > 0.02) { g.globalAlpha = this.overcast * 0.45; this.px('#8c94a8', 0, 0, this.W, H); g.globalAlpha = 1; }
        // The sun by day, arcing with the clock
        const hr = this.skyHourAt(b.k > 0.5 ? b.b : b.a);
        if (dark < 0.6 && hr > 6 && hr < 20 && (this.overcast || 0) < 0.5) {
            const k = (hr - 6) / 14, sx = this.W * (0.12 + k * 0.76), sy = this.horizon() - 30 - Math.sin(k * Math.PI) * Math.min(110, this.horizon() * 0.6);
            const warm = hr > 17 || hr < 8;
            g.globalAlpha = 0.25; this.disc(sx, sy, 11, warm ? '#fcb858' : '#fcf0a8'); g.globalAlpha = 1;
            this.disc(sx, sy, 6, warm ? '#fc9838' : '#fce878');
            this.disc(sx - 1, sy - 1, 3, '#fcfcd8');
        }
        // Clouds drifting, at their own pace
        const n = Math.round((2 + 4 * Math.min(1, this.dens + 0.2) + (this.overcast || 0) * 4) * Math.max(1, this.horizon() / 150));
        for (let i = 0; i < n; i++) {
            const w = 26 + (i * 37) % 30, cl = NineArt.cloudSprite(this.bank, w, i + 3);
            const span = this.W + 120;
            const x = ((i * 173 - this.game.camX * 0.06 - t * (2 + i % 3) - this.scroll * 30) % span + span) % span - 60;
            const y = 14 + (i * 29) % Math.max(20, this.horizon() - 90);
            g.globalAlpha = 0.9 - dark * 0.5;
            g.drawImage(cl, Math.round(x), Math.round(y));
        }
        g.globalAlpha = 1;
        this.drawSkyLife(dark, t);
    }
    // Up in a tall sky, by day: a flock going over, a kite on the wind, a
    // hot-air balloon drifting (more of it the more sky there is)
    drawSkyLife(dark, t) {
        if (dark > 0.55 || this.config.critters === false) return;
        const g = this.g, room = this.horizon() - 70;
        if (room < 20) return;
        g.globalAlpha = 1 - dark;
        // a flock in a loose V, flapping
        const span = this.W + 160, fx = ((t * 9 - this.game.camX * 0.04) % span + span) % span - 80, fy = 18 + room * 0.3 + Math.sin(t * 0.3) * 6;
        for (let i = 0; i < 7; i++) {
            const k = Math.abs(i - 3), x = fx - k * 7, y = fy + k * 4 + (i < 3 ? 0 : 1), up = Math.floor(t * 6 + i) % 2;
            this.px('#3c3c58', x - 2, y - up, 2, 1); this.px('#3c3c58', x, y, 1, 1); this.px('#3c3c58', x + 1, y - up, 2, 1);
        }
        if (room > 90) {
            // a kite, its tail streaming
            const kx = this.W * 0.72 + Math.sin(t * 0.4) * 14, ky = 26 + room * 0.15 + Math.sin(t * 0.9) * 5;
            for (let k = 0; k < 5; k++) { this.px('#e83030', kx - k, ky + k, k * 2 + 1, 1); this.px('#fcd800', kx - k, ky + 10 - k, k * 2 + 1, 1); }
            this.px('#fcfcfc', kx, ky, 1, 10);
            for (let k = 0; k < 9; k++) this.px(k % 3 ? '#3c78d8' : '#fcfcfc', kx + Math.round(Math.sin(t * 3 + k * 0.7) * 2), ky + 11 + k * 2, 2, 1);
            // a hot-air balloon, drifting slowly across
            const bb = this.bank.get('balloonbig', () => NineArt.balloonBig(this.bank));
            const bspan = this.W + 60, bx = ((t * 3 + 40 - this.game.camX * 0.03) % bspan + bspan) % bspan - 30, by = 30 + room * 0.45 + Math.sin(t * 0.5) * 4;
            g.drawImage(bb, Math.round(bx), Math.round(by));
        }
        g.globalAlpha = 1;
    }
    disc(cx, cy, r, c) { for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); this.px(c, cx - w, cy + y, w * 2, 1); } }

    // The strips, far to near. Between two biomes the new one sweeps in from
    // the right behind a ragged edge (the near strips first), never a double exposure.
    drawLayers(b, t) {
        const LA = this.layersFor(b.a), LB = b.b !== b.a && b.k > 0.001 ? this.layersFor(b.b) : null;
        for (let li = 0; li < 3; li++) {
            if (!LB || this.edge(li, b.k) > 0) this.drawLayer(LA, LA.layers[li], b.a, t);
            if (LB) this.clipped(li, b.k, true, () => this.drawLayer(LB, LB.layers[li], b.b, t));
        }
    }
    edge(li, k) { return Math.round(this.W * (1 - k) * 1.1 - this.W * 0.05 + (1 - li) * 24); }
    // Run draw() clipped to one side of a strip's ragged edge
    clipped(li, k, right, draw) {
        const g = this.g, bx = this.edge(li, k);
        if (right && bx >= this.W) return;
        if (!right && bx <= 0) return;
        if (!right && bx >= this.W) { draw(); return; }
        g.save(); g.beginPath();
        const side = right ? this.W + 1 : -1;
        g.moveTo(side, -1);
        for (let y = 0; y <= this.lowH + 6; y += 6) g.lineTo(bx + ((y * 7919 + li * 31) % 11) - 5, y);
        g.lineTo(side, this.lowH + 6); g.closePath(); g.clip();
        draw();
        g.restore();
    }
    drawLayer(L, l, biome, t) {
        const g = this.g, hz = this.horizon();
        const off = ((this.game.camX * l.k + this.scroll * 60 * (l.li + 1)) % NineArt.LW + NineArt.LW) % NineArt.LW;
        const y = Math.round(hz - l.base + [-10, -4, 2][l.li]);
        if (l.fillTop && y > 0) { this.px(l.fillTop, 0, 0, this.W, y + 1); if (this.game.dark > 0.02) { g.globalAlpha = this.nightShade(); this.px('#0c1030', 0, 0, this.W, y + 1); g.globalAlpha = 1; } }       // the woods' canopy goes all the way up
        const cv = this.darkCopy(l.cv, l);
        for (let x = -off; x < this.W; x += NineArt.LW) { g.drawImage(cv, Math.round(x), y); this.drawLayerLights(L, l, Math.round(x), y, t); this.drawBulbs(L, l, Math.round(x), y, t, this.game.dark > 0.3); }
        this.drawLayerLife(L, l, biome, -off, y, t);
    }

    // The foreground: tall grass, flowers, posts sliding by fast at the foot of
    // the picture, partly in front of the hero, for depth
    drawForeground() {
        const G = this.game, b = this.blend();
        if (this.portrait) return;          // held upright the soil sits below; the foot of the picture isn't near
        const biome = b.k > 0.5 ? b.b : b.a;
        const key = `${biome}:${this.season()}`;
        this.fgArt = this.fgArt || new Map();
        let img = this.fgArt.get(key);
        if (!img) { img = NineArt.paintForeground(this.bank, biome, this.season()); this.fgArt.set(key, img); }
        const off = ((G.camX * 1.35 + this.scroll * 200) % NineArt.LW + NineArt.LW) % NineArt.LW;
        const y = this.worldTop + NineLogic.ROWS * NineLogic.TILE - img.height + (this.portrait ? 4 : 10);
        for (let x = -off; x < this.W; x += NineArt.LW) this.g.drawImage(img, Math.round(x), Math.round(y));
    }

    // Christmas lights on the houses: twinkling, and glowing once it's dark
    drawBulbs(L, l, x0, y0, t, glowing = false) {
        const COL = ['#fc5838', '#58e858', '#fce878', '#58b8fc'], DIM = ['#8c2c1c', '#2c7c2c', '#8c7c2c', '#2c5c8c'];
        for (const bl of L.lights.bulbs) {
            if (bl.li !== l.li) continue;
            const x = x0 + bl.x, y = y0 + bl.y;
            if (x < -2 || x > this.W) continue;
            const on = Math.sin(t * 2.2 + bl.x * 0.7 + bl.c) > -0.35;
            if (glowing && on) { this.g.globalAlpha = 0.3; this.px(COL[bl.c], x - 1, y - 1, 4, 4); this.g.globalAlpha = 1; }
            this.px('#2c3c2c', x, y - 1, 2, 1);
            this.px(on ? COL[bl.c] : DIM[bl.c], x, y, 2, 2);
        }
    }

    // Things that move on a strip: the washing on the lines
    drawLayerLife(L, l, biome, x0, y0, t) {
        // Chimney smoke, curling up and drifting
        if (L.lights.smoke) for (const sm of L.lights.smoke) {
            if (sm.li !== l.li) continue;
            for (let x = x0; x < this.W; x += NineArt.LW) {
                const sx = x + sm.x, sy = y0 + sm.y;
                if (sx < -20 || sx > this.W + 20) continue;
                for (let i = 0; i < 4; i++) {
                    const k = ((t * 0.35 + i / 4) % 1), r = 1 + Math.round(k * 2.5);
                    this.g.globalAlpha = 0.5 * (1 - k);
                    this.disc(sx + Math.sin(t + i * 2) * 2 + k * 10, sy - k * 22, r, '#e8e8f0');
                }
                this.g.globalAlpha = 1;
            }
        }
        // A cat on the garden fence, watching you go by
        if (biome === 'garden' && l.li === 1) {
            const art = this.bank.friend('kittenGray');
            for (let x = x0; x < this.W; x += NineArt.LW) {
                const cx = Math.round(x + NineArt.LW * 0.62), cy = y0 + l.base - 18;
                if (cx < -12 || cx > this.W + 12) continue;
                const img = this.game.hero.x - this.game.camX > cx ? art.frames[0] : art.flipped[0];
                this.g.drawImage(img, cx - 5, cy);
                if (Math.floor(t * 0.5) % 6 === 0) this.px('#3c3c4c', cx - 3 + (img === art.frames[0] ? 6 : 0), cy + 2, 1, 1);
            }
        }
        if (biome !== 'fences' || l.li !== 1) return;
        for (let x = x0; x < this.W; x += NineArt.LW) {
            for (let i = 0; i < 3; i++) {
                const lx = x + (i + 0.4) * NineArt.LW / 3, ly = y0 + l.base - 28;
                for (let k = 0; k < 5; k++) {
                    const flap = Math.round(Math.sin(t * 3 + i + k * 1.3) * 1.5);
                    this.px(['#e83030', '#fcfcfc', '#3c78d8', '#fcd800', '#58d838'][(i + k) % 5], lx + 4 + k * 8 + flap, ly, 5, 6 + (k % 2) * 3);
                }
            }
        }
    }

    // The terrain chunks in view, the water in the gaps, crates
    drawWorld(t) {
        const g = this.g, G = this.game, W = G.world, T = NineLogic.TILE, camX = Math.round(G.camX);
        const season = this.season();
        this.drawSoil();
        this.drawPits(t, 'back');
        for (const ch of W.chunks) {
            const x = ch.x0 * T - camX;
            if (x > this.W || x + ch.w * T < 0) continue;
            let art = this.chunkArt.get(ch);
            if (!art) { art = NineArt.paintChunk(this.bank, ch, W, season); this.chunkArt.set(ch, art); }
            g.drawImage(this.darkCopy(art, art), x, this.worldTop);
        }
        for (const ch of [...this.chunkArt.keys()]) if (!W.chunks.includes(ch)) this.chunkArt.delete(ch);
    }

    // Under the world: soil, stones and roots, all the way down (under a phone's
    // gesture bar and the controller too), sliding with the ground
    drawSoil() {
        const top = this.worldTop + NineLogic.ROWS * NineLogic.TILE;
        if (top >= this.lowH) return;
        const img = NineArt.soilTile(this.bank, this.game.biome || 'garden'), w = img.width;
        const off = ((Math.round(this.game.camX) % w) + w) % w;
        for (let y = top; y < this.lowH; y += img.height) for (let x = -off; x < this.W; x += w) this.g.drawImage(img, x, y);
        if (this.game.dark > 0.02) { this.g.globalAlpha = this.nightShade(); this.px('#0c1030', 0, top, this.W, this.lowH - top); this.g.globalAlpha = 1; }
    }

    // Gaps. Behind the ground, the far bank of soil (or a yard, or an alley);
    // in front of the hero, the water at a sensible depth, so a fall goes in with
    // a splash. A gap column is one with no ground at the foot of the world;
    // stepping stones stand in the water.
    drawPits(t, part) {
        const g = this.g, G = this.game, W = G.world, T = NineLogic.TILE, R = NineLogic.ROWS, camX = Math.round(G.camX), top = this.worldTop;
        const c0 = Math.floor(camX / T) - 1, c1 = c0 + Math.ceil(this.W / T) + 2;
        const bottom = top + R * T;
        const open = c => W.tile(c, R - 1) !== NineLogic.GROUND;
        for (let c = c0; c <= c1; c++) {
            if (!open(c)) continue;
            let z = c;
            while (z + 1 <= c1 + 8 && open(z + 1)) z++;
            const sl = W.surface(c - 1), sr = W.surface(z + 1);
            const bank = Math.max(sl < R ? sl : 0, sr < R ? sr : 0), high = Math.min(sl, sr);
            const b = NineArt.styleOf(W.chunkAt(c) || { biome: G.biome }, c), L = NineArt.LOOK[b];
            const kind = L.pitKind;
            const lvl = Math.min(bottom - 5, top + (bank + 2) * T - 2);
            const night = this.nightShade();
            for (let cc = c; cc <= z; cc++) {
                const x = cc * T - camX;
                if (x < -T || x > this.W) continue;
                if (night > 0.01 && part === 'front' && kind !== 'yard' && kind !== 'alley') { g.globalAlpha = night * 0.9; this.px('#0c1030', x, lvl - 2, T, bottom - lvl + 2); g.globalAlpha = 1; }
                if (night > 0.01 && part === 'back') { /* shaded below, after it's drawn */ }
                if (part === 'back') {
                    const y0 = top + high * T + 2;
                    if (kind === 'yard') {
                        // A backyard far below the fence: boards, a lawn, now and then a kennel
                        this.px('#94603a', x, y0, T, bottom - y0); this.px('#7c4c2c', x + (cc % 2) * 4, y0, 1, bottom - y0);
                        this.px(L.pit[0], x, bottom - 10, T, 10); this.px(L.pit[2], x, bottom - 10, T, 1);
                        if (cc % 9 === 0) { this.px('#a84830', x, bottom - 18, 8, 3); this.px('#c87848', x + 1, bottom - 15, 6, 6); this.px('#140c1c', x + 3, bottom - 12, 2, 3); }
                    } else if (kind === 'alley') {
                        this.px(L.pit[0], x, y0, T, bottom - y0);
                        this.px('#2c2840', x + 2, y0 + 6 + (cc % 3) * 9, 4, 5);
                        if (cc % 7 === 3 && Math.floor(t * 0.7 + cc) % 5) { this.px('#fce800', x + 2, bottom - 14, 1, 1); this.px('#fce800', x + 5, bottom - 14, 1, 1); }
                    } else {
                        // the far bank: soil, darker, its own stones
                        const img = NineArt.soilTile(this.bank, b, true);
                        g.save(); g.beginPath(); g.rect(x, y0, T, bottom - y0); g.clip();
                        for (let y = y0 - ((y0 - top) % img.height); y < bottom; y += img.height) g.drawImage(img, x - (((cc * T) % img.width) + img.width) % img.width, y);
                        g.restore();
                        this.px(L.edge, x, y0, T, 1);
                    }
                    if (night > 0.01) { g.globalAlpha = night; this.px('#0c1030', x, top + high * T + 2, T, bottom - (top + high * T + 2)); g.globalAlpha = 1; }
                    continue;
                }
                if (kind === 'yard' || kind === 'alley') continue;
                if (kind === 'mist' || kind === 'ravine') {
                    g.globalAlpha = 0.85; this.px(L.pit[1], x, lvl, T, bottom - lvl); g.globalAlpha = 1;
                    for (let i = 0; i < 2; i++) { const mx = x + ((t * 6 + cc * 5 + i * 4) % 10) - 2; this.px(L.pit[2], mx, lvl - 1 - i * 2, 4, 1); }
                    if (kind === 'ravine' && cc % 3 === 0) { this.px('#2c5c28', x + 1, lvl - 3, 3, 3); this.px('#e83030', x + 2, lvl - 3, 1, 1); }
                    continue;
                }
                g.globalAlpha = 0.88;
                this.px(L.pit[1], x, lvl + 2, T, bottom - lvl - 2);
                this.px(L.pit[0], x, lvl, T, 2);
                g.globalAlpha = 1;
                // ripples, and the bank's edge in the water
                const wave = Math.floor(t * 3 + cc * 1.7) % 10;
                if (wave < 7) this.px(L.pit[2], x + wave, lvl, 2, 1);
                if (Math.floor(t * 1.3 + cc * 0.9) % 4 === 0) this.px(L.pit[0], x + (cc * 5) % 6, lvl + 4, 2, 1);
                if (cc === c) this.px(L.edge, x, lvl, 1, bottom - lvl);
                if (cc === z) this.px(L.edge, x + T - 1, lvl, 1, bottom - lvl);
                if (kind === 'pond' && cc % 3 === 1) { this.px('#38a838', x + 1, lvl - 1, 5, 2); this.px('#78d858', x + 2, lvl - 1, 2, 1); if (cc % 6 === 1) this.px('#fcfcfc', x + 4, lvl - 2, 1, 1); }
                if ((kind === 'sea' || kind === 'stream') && Math.floor(t * 2 + cc) % 6 === 0) this.px('#fcfcfc', x + 3, lvl - 1, 3, 1);
                if (kind === 'quicksand' && Math.floor(t * 1.5 + cc) % 4 === 0) this.px(L.pit[1], x + (cc * 3) % 6, lvl + 3, 2, 1);
            }
            c = z;
        }
    }

    // A shaft of sunlight, slanting down to a sunny spot (baked once per height)
    sunbeam(h) {
        return this.bank.get(`beam:${h}`, () => {
            const cv = NineArt.canvas(40, h), b = cv.getContext('2d');
            for (let y = 0; y < h; y++) {
                const k = y / h, w = Math.round(26 - k * 14), x = Math.round((1 - k) * 14);
                b.fillStyle = (y % 2) ? '#fcf0b0' : '#fce890';
                b.globalAlpha = 0.25 + k * 0.75;
                b.fillRect(x, y, w, 1);
            }
            return this.bank.fix(cv);
        });
    }

    // Crates, treats, power-ups waiting, the balloon ride
    drawThings(t) {
        const G = this.game, W = G.world, T = NineLogic.TILE, camX = Math.round(G.camX), top = this.worldTop, g = this.g;
        // Sunbeams by day, over the sunny spots and the naps
        if (G.dark < 0.45 && (this.overcast || 0) < 0.4) {
            g.globalAlpha = 0.16 * (1 - G.dark * 2);
            for (const ch of W.chunks) {
                const spots = ch.pois.filter(p => p.k === 'sunbeam').concat(ch.nap && G.biome !== 'woods' ? [ch.nap] : []);
                for (const p of spots) {
                    const x = p.x - camX, y = p.y + top;
                    if (x < -40 || x > this.W + 40) continue;
                    const img = this.sunbeam(Math.max(8, Math.round(y)));
                    g.drawImage(img, Math.round(x - 26), 0);
                }
            }
            g.globalAlpha = 1;
        }
        for (const ch of W.chunks) {
            if (ch.x0 * T - camX > this.W || (ch.x0 + ch.w) * T - camX < 0) continue;
            const crateKind = NineLogic.BIOMES[ch.biome].crate;
            for (const { c, r, cr } of ch.crateList) {
                const x = c * T - camX, y = r * T + top;
                if (x < -8 || x > this.W) continue;
                const used = W.tile(c, r) === NineLogic.USED;
                let name = used ? 'crate_used' : 'crate_' + (crateKind === 'gift' && (c % 2) ? 'giftb' : crateKind);
                if (!used && this.season() === 'christmas' && NineLogic.BIOMES[ch.biome].group === 'home') name = c % 2 ? 'crate_gift' : 'crate_giftb';
                const img = this.bank.spr(name);
                const bump = cr.t && G.time - cr.t < 0.2 ? -Math.round(Math.sin((G.time - cr.t) / 0.2 * Math.PI) * 3) : 0;
                g.drawImage(img, x - 1, y - 1 + bump);
                if (!used && cr.power && Math.floor(t * 3 + c) % 4 === 0) this.px('#fcfcfc', x + 6, y + 1, 1, 1);
            }
            for (const it of ch.items) {
                if (it.got) continue;
                const x = it.x - camX;
                if (x < -8 || x > this.W + 8) continue;
                const s = this.bank.sprite(it.kind);
                g.drawImage(s, Math.round(x - s.width / 2), Math.round(it.y + top - s.height / 2 + Math.sin(t * 3 + it.bob) * 1.2));
            }
        }
        for (const d of G.drops) {
            const s = this.bank.spr('p_' + d.k);
            g.drawImage(s, Math.round(d.x - camX - s.width / 2), Math.round(d.y + top - s.height + Math.sin(t * 5) * (d.ground ? 1 : 0)));
            if (Math.floor(t * 6) % 2) this.px('#fcfcfc', d.x - camX + 4, d.y + top - s.height, 1, 1);
        }
        // Down-arrows over a way about, when someone is steering
        if (G.manual.active) {
            const w = G.warpHere();
            if (w && Math.floor(t * 3) % 2) this.text('V', G.hero.x - camX, G.hero.y + top - 30, '#fcd800', 'center');
        }
    }

    drawFoes(t) {
        const G = this.game, camX = Math.round(G.camX), top = this.worldTop, g = this.g;
        for (const f of G.foes) {
            const x = f.x - camX;
            if (x < -16 || x > this.W + 16) continue;
            const d = NineLogic.FOES[f.k];
            // Something that peeks out of a pot: the critter rises out of it, the pot in front
            if (f.m === 'peek') { this.drawPeek(f, d, x, top, t); continue; }
            if (!f.out) {
                if (f.m === 'pop') { this.px('#c08448', x - 4, f.y + top - 2, 8, 2); this.px('#e8b878', x - 2, f.y + top - 3, 4, 1); }
                continue;
            }
            // A shell: hiding in it, or sliding (spinning) after a kick
            if (f.m === 'shell' && (f.st === 'shell' || f.st === 'slide') && !f.dead) {
                const img = this.bank.spr(`${d.art}_shell`);
                const spin = f.st === 'slide' && Math.floor(t * 16) % 2;
                if (spin) g.drawImage(this.bank.sprFlip(`${d.art}_shell`), Math.round(x - img.width / 2), Math.round(f.y + top - img.height + 1));
                else g.drawImage(img, Math.round(x - img.width / 2), Math.round(f.y + top - img.height + 1));
                if (f.st === 'shell' && f.stT > 5 && Math.floor(t * 8) % 2) this.px('#140c1c', x - 1, f.y + top - 2, 1, 1);      // peeking out again
                continue;
            }
            const art = this.bank.foe(f.k);
            const still = f.dead || (f.m === 'charge' && f.st !== 'walk' && f.st !== 'dash') || (f.m === 'dangle' && f.st !== 'climb');
            const n = art.left.length, fr = still ? 0 : Math.floor(t * (f.m === 'walk' || f.st === 'dash' ? 6 : 5) * (f.st === 'dash' ? 2 : 1) + (f.s % 5)) % n;
            const img = (art.q ? art.left : f.dir > 0 ? art.right : art.left)[fr];
            let y = f.y + top - img.height + (art.q ? 2 : 1);
            // A dangler's thread, from the branch it hangs off
            if (f.m === 'dangle' && !f.dead) { const ty = Math.round(f.top + top - 30); this.px('#e8e8f0', x, ty, 1, Math.round(y - ty + 1)); y = f.y + top - img.height + 3; }
            const wob = f.m === 'charge' && f.st === 'wind' ? Math.round(Math.sin(t * 60)) : 0;        // winding up to charge: a shiver
            if (f.dead === 'pounced') {
                // Squashed flat where it stood
                const sq = Math.max(2, Math.round(img.height * 0.35));
                g.drawImage(img, Math.round(x - img.width / 2), Math.round(f.y + top - sq + 1), img.width, sq);
            } else if (f.dead) {
                g.save(); g.translate(Math.round(x), Math.round(y + img.height / 2)); g.scale(1, -1); g.drawImage(img, -Math.round(img.width / 2), -Math.round(img.height / 2)); g.restore();
            } else g.drawImage(img, Math.round(x - img.width / 2) + wob, Math.round(y));
            if (f.m === 'charge' && f.st === 'dash' && Math.floor(t * 12) % 2) this.px('#c8b898', x - f.dir * (img.width / 2 + 2), f.y + top - 1, 2, 1);
            if (f.m === 'charge' && f.st === 'wind') this.text('!', x, y - 6, '#fc5838', 'center');
            if (f.booped && G.time - f.booped < 0.6) this.text('!', x, y - 6, '#fcd800', 'center');
        }
        // Thrown things, spinning
        for (const s of G.shots) {
            const img = this.bank.spr(s.k);
            const sx = Math.round(s.x - camX - img.width / 2), sy = Math.round(s.y + top - img.height / 2);
            if (Math.floor(s.t * 10) % 2) g.drawImage(this.bank.sprFlip(s.k), sx, sy); else g.drawImage(img, sx, sy);
        }
    }
    drawPeek(f, d, x, top, t) {
        const g = this.g, pot = this.bank.spr(d.pot), art = this.bank.foe(f.k);
        const ground = Math.round(f.y + top) + 1, mouth = ground - pot.height + 2;
        if (!f.dead && f.pop > 0) {
            const img = (f.dir > 0 ? art.right : art.left)[f.st === 'up' ? Math.floor(t * 4 + (f.s % 3)) % art.left.length : 0];
            const vis = Math.max(1, Math.round(img.height * f.pop));
            g.drawImage(img, 0, 0, img.width, vis, Math.round(x - img.width / 2), mouth - vis, img.width, vis);
        } else if (f.dead === 'pounced') {
            const img = art.left[0];
            g.drawImage(img, Math.round(x - img.width / 2), mouth - 2, img.width, 2);
        }
        g.drawImage(pot, Math.round(x - pot.width / 2), ground - pot.height);
    }

    drawFriends(t) {
        const G = this.game, g = this.g, camX = Math.round(G.camX), top = this.worldTop;
        for (let i = G.friends.length - 1; i >= 0; i--) {
            let p = G.friendAt(i);
            if (!p) continue;
            // At a nap, the friends curl up round the cushion
            if (G.phase === 'nap') p = { x: G.hero.x + (i % 2 ? 1 : -1) * (12 + Math.floor(i / 2) * 9), y: G.hero.y, face: i % 2 ? -1 : 1 };
            const art = this.bank.friend(G.friends[i].kind);
            const napping = G.phase === 'nap' && G.phaseT > 1;
            const fr = napping ? 0 : Math.floor((t * 6 + i) % art.frames.length);
            const img = p.face < 0 ? art.flipped[fr] : art.frames[fr];
            const hop = G.phase === 'oops' ? 0 : Math.abs(G.hero.vx) > 1 && !art.fly ? Math.abs(Math.sin(t * 9 + i)) * 1.5 : 0;
            const fly = art.fly ? 7 + Math.sin(t * 3 + i) * 2 : 0;
            if (napping && !art.fly) g.drawImage(img, Math.round(p.x - camX - 5), Math.round(p.y + top - 7), 10, 7);
            else g.drawImage(img, Math.round(p.x - camX - 5), Math.round(p.y + top - 10 - hop - fly));
            if (napping && i === 0 && Math.floor(t * 1.5) % 2) this.text('z', p.x - camX + 4, p.y + top - 14, '#fcfcfc');
        }
    }

    drawHero(t) {
        const G = this.game, h = G.hero, g = this.g, camX = Math.round(G.camX), top = this.worldTop;
        const set = this.bank.heroSet(G.heroKey, G.variant, this.config.hat || 'none');
        const hx = Math.round(h.x - camX), hy = Math.round(h.y + top);
        if (h.splash) { if (G.phaseT < 0.4) { const img = set.down[0]; g.drawImage(img, hx - 8, hy - 19 + Math.round(G.phaseT * 60)); } return; }
        if ((h.invuln > 0 && G.phase === 'play' && Math.floor(t * 12) % 2) || (h.flash > 0 && Math.floor(t * 20) % 2)) return;
        const w = h.warp;
        let img;
        const moving = Math.abs(h.vx) > 1;
        if (w && (w.k === 'balloon')) img = set.down[0];
        else if (G.phase === 'nap' || h.act === 'curl' || h.act === 'nap') img = set.down[0];
        else if (!h.ground) img = set[h.face < 0 ? 'left' : 'right'][1];
        else if (h.act === 'watch' || h.act === 'moon') img = set.up[0];
        else if (h.act === 'sniff' || h.act === 'peer') img = set[h.face < 0 ? 'left' : 'right'][0];
        else if (h.act === 'look') img = Math.floor(t * 0.8) % 2 ? set.up[0] : set.down[0];
        else if (moving) img = set[h.face < 0 ? 'left' : 'right'][Math.floor(h.x / 5) & 1];
        else img = set.down[0];
        // A skid: kicking up dust at the heels
        if (h.skid && h.ground) { const fx = hx + Math.sign(h.vx) * 4, k = Math.floor(t * 15) % 3; this.px('#e8dcc0', fx - k, hy - 2 - (k & 1), 2, 2); this.px('#fcfcfc', fx + k + 1, hy - 1, 1, 1); }
        // A warp: into the hole (small), out the other end
        if (w && (w.k === 'mousehole' || w.k === 'log' || w.k === 'chute')) {
            const k = w.t / w.dur;
            if (k > 0.35 && k < 0.65) return;
            const s = k < 0.5 ? 1 - k / 0.35 : (k - 0.65) / 0.35;
            const sz = Math.max(0.2, Math.min(1, s));
            g.drawImage(img, Math.round(hx - 8 * sz), Math.round(hy - 19 * sz), Math.round(16 * sz), Math.round(19 * sz) + 1);
            return;
        }
        if (w && w.k === 'balloon') {
            const bb = this.bank.get('balloonbig', () => NineArt.balloonBig(this.bank));
            g.drawImage(img, hx - 8, hy - 19 - 4);
            g.drawImage(bb, hx - 11, hy - bb.height + 6);
            return;
        }
        // Catnip: afterimages along the trail
        if (G.power?.k === 'catnip') {
            g.globalAlpha = 0.35;
            for (const k of [5, 10]) { const p = G.trail[k]; if (p) g.drawImage(img, Math.round(p.x - camX - 8), Math.round(p.y + top - 19)); }
            g.globalAlpha = 1;
        }
        if (G.power?.k === 'balloon') {
            const bl = this.bank.spr('p_balloon');
            this.px('#3c3c4c', hx, hy - 30, 1, 12);
            g.drawImage(bl, hx - 3, hy - 42 + Math.round(Math.sin(t * 2) * 1.5));
        }
        if (h.flat) { g.drawImage(img, hx - 10, hy - 7, 20, 7); this.drawStars(hx, hy - 10, t); return; }
        if (G.phase === 'nap' || h.act === 'nap') {
            // Curled up in a loaf, breathing (on the cushion, at a nap)
            const breathe = Math.round((Math.sin(t * 2) + 1) / 2);
            const lift = G.phase === 'nap' ? 3 : 0;
            g.drawImage(img, hx - 9, hy - 12 - lift - breathe, 18, 12 + breathe);
            if (G.phase === 'nap' || h.act === 'nap') for (let i = 0; i < 3; i++) { const k = ((t * 0.6 + i / 3) % 1); g.globalAlpha = 1 - k; this.text('Z', hx + 6 + k * 8, hy - 14 - k * 14, '#fcfcfc'); } g.globalAlpha = 1;
        } else {
            const bob = h.act === 'sniff' ? Math.round(Math.abs(Math.sin(t * 9))) : 0;
            g.drawImage(img, hx - 8, hy - 19 + bob);
            if (h.snow > 0.5) this.drawSnowCap(set, img, hx - 8, hy - 19 + bob, h.snow);
        }
        if (h.act === 'sniff' && Math.floor(t * 4) % 2) this.px('#fcd800', hx + h.face * 9, hy - 6 - Math.floor(t * 4) % 3, 1, 1);
        if (h.act === 'watch' && this.butterflyOn) { /* the butterfly is a critter */ }
        // The box: worn as armour, the head poking out
        if (G.box) { const bx = this.bank.spr('box_worn'); g.drawImage(bx, hx - Math.round(bx.width / 2), hy - bx.height + 2); }
        if (G.power?.k === 'laser') {
            const lx = hx + h.face * (16 + Math.sin(t * 5) * 6), ly = hy - 2 - Math.abs(Math.sin(t * 3)) * 5;
            g.globalAlpha = 0.45; this.px('#f83818', lx - 2, ly - 1, 5, 3); this.px('#f83818', lx - 1, ly - 2, 3, 5); g.globalAlpha = 1;
            this.px('#f80000', lx - 1, ly - 1, 3, 3); this.px('#fcfcfc', lx, ly, 1, 1);
        }
        if (G.power?.k === 'magnet') { const m = this.bank.spr('p_magnet'); g.drawImage(m, hx - 4, hy - 32 + Math.round(Math.sin(t * 4))); }
        if (G.power?.k === 'bell') {
            const bl = this.bank.spr('p_bell'); g.drawImage(bl, hx - 4 + h.face * 2, hy - 10);
            const k = (t * 0.8) % 1; g.globalAlpha = 1 - k; g.drawImage(this.bank.spr('note'), hx + 6 + k * 6, hy - 18 - k * 12); g.globalAlpha = 1;
        }
    }
    drawSnowCap(set, img, x, y, amount) {
        const top = set.tops.get(img);
        if (!top) return;
        const n = Math.round(amount);
        for (let i = 3; i < top.length - 3; i++) {
            if (top[i] < 0) continue;
            const hgt = Math.min(n, Math.round(n * (1 - Math.abs(i - top.length / 2) / (top.length / 2)) * 1.4));
            if (hgt > 0) this.px('#fcfcfc', x + i, y + top[i] - hgt, 1, hgt);
        }
    }
    drawStars(x, y, t) { for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; this.px('#fcd800', x + Math.cos(a) * 7, y + Math.sin(a) * 2, 1, 1); } }

    drawParticles() {
        const G = this.game, g = this.g, camX = Math.round(G.camX), top = this.worldTop;
        const COL = {
            spark: ['#fcfcfc', '#fce878'], star: ['#fcd800', '#fcfcfc'], dust: ['#d8d0c0', '#a8a090'], drop: ['#a8e4fc', '#fcfcfc'], heart: ['#e83030'],
            confetti: ['#e83030', '#fcd800', '#38d838', '#3cbcfc', '#a858d8', '#f88818'], pollen: ['#fcd800', '#fce878'], snow: ['#fcfcfc'],
        };
        for (const p of G.particles) {
            const x = p.x - camX, y = p.y + top;
            if (p.k === 'treat') { const s = this.bank.sprite(p.kind); g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height / 2)); continue; }
            if (p.k === 'boxoff') { const s = this.bank.spr('p_box'); g.drawImage(s, Math.round(x - 4), Math.round(y - 4)); continue; }
            if (p.k === 'heart') { g.drawImage(this.bank.spr('heart'), Math.round(x - 2), Math.round(y - 2)); continue; }
            const cols = COL[p.k] || COL.spark;
            this.px(cols[(p.c || 0) % cols.length], x, y, p.k === 'confetti' ? 2 : 1, 1);
        }
    }

    // ---- The living world: birds, butterflies, ducks, fish, the mail carrier, bats ----------
    seedCritters() { for (let i = 0; i < 40; i++) this.stepCritters(0.25, true); }
    stepCritters(dt, seeding = false) {
        const G = this.game, W = G.world, T = NineLogic.TILE, camX = G.camX, B = NineLogic.BIOMES[G.biome] || NineLogic.BIOMES.garden;
        const on = this.config.critters !== false;
        const cap = on ? Math.round(10 * this.dens) : 0;
        const dark = G.dark;
        // Spawn ahead
        if (this.critters.length < cap && Math.random() < dt * 0.9) {
            const kind = B.critters[Math.floor(Math.random() * B.critters.length)];
            const x = camX + this.W * (seeding ? Math.random() : 1) + 10 + Math.random() * 40;
            const c = Math.floor(x / T), s = W.surface(c);
            if (kind === 'bird' && s < NineLogic.ROWS && dark < 0.6) this.critters.push({ k: 'bird', x, y: s * T, st: 'perch', t: Math.random() * 3, blue: Math.random() < 0.4, face: Math.random() < 0.5 ? -1 : 1 });
            else if (kind === 'butterfly' && dark < 0.5) this.critters.push({ k: 'butterfly', x, y: (s < NineLogic.ROWS ? s * T : 150) - 14 - Math.random() * 20, t: Math.random() * 9, blue: Math.random() < 0.4, home: x });
            else if (kind === 'bat' && dark > 0.35) this.critters.push({ k: 'bat', x, y: 20 + Math.random() * 60, t: 0, v: -18 - Math.random() * 14 });
            else if (kind === 'fireflies' && dark > 0.45) for (let i = 0; i < 3; i++) this.critters.push({ k: 'firefly', x: x - Math.random() * this.W, y: (s < NineLogic.ROWS ? s * T : 150) - 6 - Math.random() * 30, t: Math.random() * 6 });
        }
        // Fireflies anywhere warm at night
        if (on && dark > 0.55 && !['winter', 'desert', 'islands', 'rooftops'].includes(G.biome) && this.critters.filter(c => c.k === 'firefly').length < 8 * this.dens && Math.random() < dt * 2) {
            const x = camX + Math.random() * this.W, s = W.surface(Math.floor(x / T));
            this.critters.push({ k: 'firefly', x, y: (s < NineLogic.ROWS ? s * T : 150) - 6 - Math.random() * 36, t: Math.random() * 6 });
        }
        // The mail carrier, by day, at home
        if (on && B.group === 'home' && dark < 0.4 && G.biome !== 'rooftops' && (this.carrierT -= dt) <= 0) {
            this.carrierT = 60 + Math.random() * 60;
            this.critters.push({ k: 'carrier', x: camX + this.W + 12, y: 0, t: 0, said: false });
        }
        const hero = G.hero;
        for (const c of this.critters) {
            c.t += dt;
            if (c.k === 'bird') {
                if (c.st === 'perch') {
                    if (Math.abs(hero.x - c.x) < 34 && Math.abs(hero.y - c.y) < 40) { c.st = 'fly'; c.vx = (c.x > hero.x ? 1 : -1) * (40 + Math.random() * 20); c.vy = -50; c.face = Math.sign(c.vx); }
                } else { c.x += c.vx * dt; c.y += c.vy * dt; c.vy -= 6 * dt; }
            } else if (c.k === 'butterfly') {
                if (hero.act === 'watch' && Math.abs(hero.x - c.x) < 90) { c.x += (hero.x + Math.cos(c.t * 2) * 10 - c.x) * Math.min(1, dt * 2); c.y += (hero.y - 24 + Math.sin(c.t * 3) * 5 - c.y) * Math.min(1, dt * 2); }
                else { c.x = c.home + Math.sin(c.t * 0.7) * 18; c.y += Math.sin(c.t * 2.3) * 0.3; }
            } else if (c.k === 'bat') { c.x += c.v * dt; c.y += Math.sin(c.t * 4) * 0.4; }
            else if (c.k === 'firefly') { c.x += Math.sin(c.t * 0.9 + c.y) * 4 * dt; c.y += Math.cos(c.t * 1.3) * 3 * dt; }
            else if (c.k === 'carrier') {
                c.x -= 16 * dt;
                const s = W.surface(Math.floor(c.x / T));
                if (s < NineLogic.ROWS) c.y = s * T; else c.y = c.y || 150;
                if (!c.said && Math.abs(hero.x - c.x) < 30) { c.said = true; c.say = 2; }
                if (c.say) c.say -= dt;
            } else if (c.k === 'fish') { c.vy += 260 * dt; c.x += c.vx * dt; c.y += c.vy * dt; }
        }
        this.critters = this.critters.filter(c => c.x > camX - 60 && c.x < camX + this.W + 120 && c.y > -60 && !(c.k === 'fish' && c.vy > 0 && c.y > c.y0 + 2) && !(c.k === 'firefly' && c.t > 14) && !(c.k === 'bird' && (G.dark > 0.75) && c.st === 'perch'));
        // Fish jump in the pond and the sea now and then
        if (on && ['park', 'garden', 'islands', 'meadow'].includes(G.biome) && (this.fishT -= dt) <= 0) {
            this.fishT = 3 + Math.random() * 5;
            const c0 = Math.floor(camX / T);
            for (let i = 0; i < 6; i++) { const c = c0 + 4 + Math.floor(Math.random() * (this.W / T - 8)); if (NineLogic.isGap(W, c)) { this.jumpFish(c * T + 4); break; } }
        }
    }
    jumpFish(x) {
        const G = this.game, c = Math.floor(x / NineLogic.TILE);
        let cc = c;
        for (let i = 0; i < 6 && !NineLogic.isGap(G.world, cc); i++) cc += i % 2 ? -i : i;
        if (!NineLogic.isGap(G.world, cc)) return;
        const y0 = (NineLogic.ROWS - 1) * NineLogic.TILE + 2;
        this.critters.push({ k: 'fish', x: cc * NineLogic.TILE + 4, y: y0, y0, vx: (Math.random() < 0.5 ? -1 : 1) * 14, vy: -92, t: 0 });
    }
    drawCritters(t, layer) {
        const G = this.game, g = this.g, camX = Math.round(G.camX), top = this.worldTop;
        for (const c of this.critters) {
            const x = Math.round(c.x - camX), y = Math.round(c.y + top);
            if (layer === 'back' && (c.k === 'fish' || c.k === 'bird' || c.k === 'carrier')) {
                if (c.k === 'bird') {
                    const name = c.blue ? 'bluebird' : 'bird';
                    const fr = c.st === 'perch' ? 0 : 1 + Math.floor(t * 10) % 2;
                    const img = c.face > 0 ? this.bank.sprFlip(name, fr) : this.bank.spr(name, fr);
                    g.drawImage(img, x - 3, y - img.height + 1 - (c.st === 'perch' && Math.floor(c.t * 2) % 5 === 0 ? 1 : 0));
                } else if (c.k === 'fish') {
                    const img = c.vx > 0 ? this.bank.sprFlip('fish') : this.bank.spr('fish');
                    g.drawImage(img, x - 5, y - 3);
                    if (c.t < 0.15 || c.vy > 80) this.px('#d8f8fc', x - 3, c.y0 + top - 1, 6, 1);
                } else if (c.k === 'carrier') {
                    const img = this.bank.spr('carrier', Math.floor(t * 4) % 2);
                    g.drawImage(img, x - 5, y - img.height + 1);
                    if (c.say > 0) this.bubble('MORNING!', c.x, c.y - 14, '#283c78');
                }
            }
            if (layer === 'front') {
                if (c.k === 'butterfly') { const img = this.bank.spr(c.blue ? 'butterfly2' : 'butterfly', Math.floor(t * 8 + c.home) & 1); g.drawImage(img, x - 3, y - 2); }
                else if (c.k === 'bat') { const f = Math.floor(t * 8) % 2; this.px('#2c1c3c', x, y, 3, 2); this.px('#2c1c3c', x - 2, y - f, 2, 1); this.px('#2c1c3c', x + 3, y - f, 2, 1); }
            }
        }
    }

    // ---- Weather: light rain, snow, petals, leaves, sand, sprinkles, mist ------------------------
    stepWeather(dt) {
        const kind = this.config.weather === false ? 'clear' : this.game.weatherHere();
        if (kind !== this.wkind) { this.wkind = kind; }
        const want = { rain: 50, snow: 60, petals: 18, leaves: 16, sand: 30, sprinkles: 24, mist: 5, clear: 0 }[kind] || 0;
        const cap = Math.round(want * this.dens);
        const W = this.W, H = this.lowH;
        while (this.weather.length < cap) this.weather.push({ x: Math.random() * W, y: Math.random() * H, k: kind, t: Math.random() * 9, s: 0.6 + Math.random() * 0.8 });
        // Trim gradually: one at a time, and only off the bottom of the screen
        let excess = this.weather.length - cap;
        for (const p of this.weather) {
            p.t += dt;
            const v = { rain: [-30, 220], snow: [Math.sin(p.t) * 8, 18], petals: [14 + Math.sin(p.t * 2) * 10, 16], leaves: [18 + Math.sin(p.t * 1.5) * 14, 22], sand: [80, 6 + Math.sin(p.t * 3) * 6], sprinkles: [Math.sin(p.t) * 6, 30], mist: [5, 0] }[p.k] || [0, 30];
            p.x += (v[0] * p.s - (this.game.hero.vx || 0) * 0.15) * dt; p.y += v[1] * p.s * dt;
            if (p.y > H || p.x < -20 || p.x > W + 20) {
                if (excess > 0 || p.k !== kind) { p.dead = true; excess--; continue; }
                p.y = p.k === 'mist' ? Math.random() * H : -4; p.x = p.k === 'sand' ? -10 : Math.random() * W; if (p.k === 'mist') p.x = -60;
            }
        }
        this.weather = this.weather.filter(p => !p.dead);
    }
    drawWeather(t) {
        const g = this.g;
        for (const p of this.weather) {
            switch (p.k) {
                case 'rain': this.px('#a8c8f0', p.x, p.y, 1, 4); break;
                case 'snow': this.px('#fcfcfc', p.x, p.y, p.s > 1 ? 2 : 1, p.s > 1 ? 2 : 1); break;
                case 'petals': this.px(Math.floor(p.t * 3) % 2 ? '#fcfcfc' : '#fcf0c0', p.x, p.y, 2, 1); break;
                case 'leaves': this.px(['#e8a020', '#c86018', '#fcd060'][Math.floor(p.s * 3) % 3], p.x, p.y, 2, Math.floor(p.t * 4) % 2 + 1); break;
                case 'sand': this.px('#f0d0a0', p.x, p.y, 3, 1); break;
                case 'sprinkles': this.px(['#e83030', '#58d838', '#fcd800', '#3c78d8', '#fcfcfc'][Math.floor(p.s * 5) % 5], p.x, p.y, 1, 2); break;
                case 'mist': g.globalAlpha = 0.1; for (let k = 0; k < 4; k++) { const w = 70 - k * 14, d = Math.round(Math.sin(p.t * 0.5 + k) * 6); this.px('#d8c8f0', p.x + k * 7 + d, p.y - k * 2, w, 2); this.px('#d8c8f0', p.x + k * 5 - d, p.y + 2 + k * 2, w + 8, 2); } g.globalAlpha = 1; break;
            }
        }
    }

    // What glows after dark: windows coming on one by one, lamps, lights, fireflies, stars, the moon
    // Night, in depth. The sky and each strip are darkened (each strip from a
    // copy made once per step of darkness), and what glows on a strip is drawn
    // right after it, so nearer strips hide it; the world and its sprites get
    // the wash after, then fireflies and a glint round the hero.
    nightShade() { return Math.min(0.52, this.game.dark * 0.52); }
    darkCopy(cv, owner) {
        const a = this.nightShade(), key = Math.round(a * 40);
        if (!key) return cv;
        if (owner.darkKey !== key || !owner.darkCv) {
            const c = owner.darkCv && owner.darkCv.width === cv.width ? owner.darkCv : NineArt.canvas(cv.width, cv.height);
            const d = c.getContext('2d');
            d.globalCompositeOperation = 'copy'; d.drawImage(cv, 0, 0);
            d.globalCompositeOperation = 'source-atop'; d.globalAlpha = key / 40; d.fillStyle = this.bank.css('#0c1030'); d.fillRect(0, 0, c.width, c.height);
            d.globalAlpha = 1; d.globalCompositeOperation = 'source-over';
            owner.darkCv = c; owner.darkKey = key;
        }
        return owner.darkCv;
    }
    drawStars(b, dark, t) {
        const g = this.g, hz = this.horizon();
        if (dark <= 0.45) return;
        g.globalAlpha = Math.min(1, (dark - 0.45) * 3);
        for (let i = 0; i < 40; i++) {
            const x = (i * 97 + 13) % this.W, y = (i * 53 + 7) % Math.max(10, hz - 40);
            if (Math.sin(t * 2 + i * 1.7) > -0.6) this.px(i % 7 ? '#fcfcfc' : '#fce890', x, y, 1, 1);
        }
        const hr = this.skyHourAt(b.k > 0.5 ? b.b : b.a), k = ((hr + 4) % 24) / 12;
        const mx = this.W * (0.15 + Math.min(1, k) * 0.7), my = 22 + Math.abs(k - 0.5) * 50;
        this.disc(mx, my, 6, '#fcf4c8'); this.disc(mx + 3, my - 2, 5, this.skyShadeColour || '#0c1030'); this.disc(mx - 3, my - 2, 1, '#e8e0b0');
        g.globalAlpha = 1;
    }
    drawLayerLights(L, l, x0, y0, t) {
        const g = this.g, dark = this.game.dark;
        if (dark <= 0.02) return;
        const glow = (x, y, r) => { g.globalAlpha = 0.16 * Math.min(1, dark * 1.6); this.disc(x, y, r, '#fce890'); this.disc(x, y, Math.round(r * 0.6), '#fce890'); g.globalAlpha = 1; };
        for (const w of L.lights.windows) if (w.li === l.li && dark >= w.on) {
            const x = x0 + w.x, y = y0 + w.y;
            if (x < -6 || x > this.W) continue;
            this.px(w.warm ? '#fce890' : '#c8e0fc', x, y, w.w, w.h);
            if (w.w > 3) this.px('#f8c848', x, y + w.h - 2, w.w, 2);
        }
        for (const lp of L.lights.lamps) if (lp.li === l.li && lp.r) { const x = x0 + lp.x, y = y0 + lp.y; if (x > -20 && x < this.W + 20) glow(x, y, lp.r); }
    }
    drawGlowFront(dark, t) {
        const g = this.g;
        for (const c of this.critters) if (c.k === 'firefly' && Math.sin(c.t * 2.5) > 0) { const x = c.x - this.game.camX, y = c.y + this.worldTop; g.globalAlpha = 0.35; this.px('#d8fc68', x - 1, y - 1, 3, 3); g.globalAlpha = 1; this.px('#f8fcb0', x, y, 1, 1); }
        const h = this.game.hero;
        if (dark > 0.6 && !h.splash) { g.globalAlpha = 0.25; this.disc(h.x - this.game.camX, h.y + this.worldTop - 9, 9, '#fce8b0'); g.globalAlpha = 1; }
    }

    // ---- Words: bubbles, floaters, the biome's name ------------------------------------------------
    bubble(str, x, y, ink = '#140c1c') {
        const camX = Math.round(this.game.camX), top = this.worldTop;
        const words = String(str).toUpperCase().split(' ');
        const lines = []; let line = '';
        for (const w of words) { if ((line + ' ' + w).trim().length > 18 && line) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
        if (line) lines.push(line);
        const w = Math.max(...lines.map(l => l.length)) * 4 + 5, h = lines.length * 7 + 3;
        const sx = x - camX, sy = y + top;
        let bx = Math.round(Math.max(2, Math.min(this.W - w - 2, sx - w / 2))), by = Math.round(sy - h - 4);
        if (by < 2) by = 2;
        this.px('#140c1c', bx - 1, by - 1, w + 2, h + 2);
        this.px('#fcfcfc', bx, by, w, h);
        const tx = Math.max(bx + 2, Math.min(bx + w - 4, Math.round(sx)));
        if (by + h + 3 <= sy) { this.px('#fcfcfc', tx, by + h, 2, 2); this.px('#140c1c', tx + 2, by + h, 1, 2); this.px('#140c1c', tx, by + h + 2, 2, 1); }
        lines.forEach((l, i) => this.text(l, bx + 3, by + 2 + i * 7, ink, undefined, false));
    }
    drawWords(t) {
        const G = this.game, h = G.hero, camX = Math.round(G.camX), top = this.worldTop;
        if (this.config.bubbles !== false) for (const bb of G.bubbles) if (bb.who === 'hero' && !h.splash) this.bubble(bb.text, h.x, h.y - (G.phase === 'nap' ? 14 : 22));
        if (!this.host.params.thumb) for (const f of G.floaters) this.text(f.text, f.x - camX, f.y + top, '#fce878', 'center');
        if (G.banner && this.config.hud !== 'off' && !this.host.params.thumb) {
            const y = Math.round(Math.min(this.lowH * 0.22, 46));
            const w = Math.max(G.banner.text.length, (G.banner.sub || '').length) * 4 + 12;
            const a = Math.min(1, G.banner.t * 1.5);
            this.g.globalAlpha = 0.8 * a;
            this.px('#140c1c', this.W / 2 - w / 2, y - 4, w, G.banner.sub ? 20 : 13);
            this.g.globalAlpha = a;
            this.text(G.banner.text, this.W / 2, y, '#fcfcfc', 'center');
            if (G.banner.sub) this.text(G.banner.sub, this.W / 2, y + 8, '#fcd800', 'center');
            this.g.globalAlpha = 1;
        }
    }

    drawHud() {
        const G = this.game, mode = this.config.hud, g = this.g;
        if (mode === 'off' || this.host.params.thumb) return;
        const treat = this.bank.sprite(G.treatKinds[0]);
        const lives = String(G.lives), treats = String(G.treats).padStart(2, '0');
        const w = 12 + lives.length * 4 + 4 + treat.width + treats.length * 4 + 4;
        g.globalAlpha = mode === 'subtle' ? 0.5 : 0.75;
        this.px('#140c1c', 1, 1, w, 11);
        g.globalAlpha = mode === 'subtle' ? 0.85 : 1;
        g.drawImage(this.bank.sprite('icon:heart'), 1, 1);
        this.text(lives, 12, 4, '#fcfcfc', undefined, false);
        const tx = 12 + lives.length * 4 + 3;
        g.drawImage(treat, tx, 1);
        this.text(treats, tx + treat.width, 4, '#fcfcfc', undefined, false);
        // A power-up in hand: its picture and the time left
        const P = G.power || (G.box ? { k: 'box' } : null);
        if (P) {
            const icon = this.bank.spr('p_' + P.k), k = P.secs ? P.t / P.secs : 1, px = w + 3;
            g.globalAlpha = mode === 'subtle' ? 0.5 : 0.75; this.px('#140c1c', px, 1, icon.width + 16, 11); g.globalAlpha = mode === 'subtle' ? 0.85 : 1;
            g.drawImage(icon, px + 1, Math.max(0, 6 - icon.height / 2));
            this.px('#3c3c4c', px + icon.width + 2, 5, 11, 3);
            this.px(k > 0.3 || Math.floor(this.time * 6) % 2 ? '#fcd800' : '#e83030', px + icon.width + 3, 6, Math.max(1, Math.round(9 * k)), 1);
        }
        if (mode === 'full') {
            const B = NineLogic.BIOMES[G.biome];
            this.text(B ? B.name : '', this.W - 4, 4, '#fcfcfc', 'right');
            this.text(`STRETCH ${G.stats.stretches + 1}`, this.W - 4, 11, '#fcd800', 'right');
            this.text(`STEPS ${G.stats.distance}`, this.W - 4, 18, '#fcfcfc', 'right');
            if (G.friends.length) { let fx = 2; for (const f of G.friends) { g.drawImage(this.bank.friend(f.kind).frames[0], fx, 13); fx += 11; } }
        }
        g.globalAlpha = 1;
    }

    // The nap at the end of a stretch: the tally counts up while the hero dozes
    drawTally() {
        const G = this.game, T = G.napTally, k = G.phaseT;
        if (!T || k < 0.8 || this.host.params.thumb) return;
        const lines = [[`STRETCH ${T.stretch}`, '', '#fcd800'], ['TREATS', T.treats], ['CRATES', T.crates], ['POUNCES', T.pounces], ['NEW FRIENDS', T.friends]];
        const w = 92, h = 12 + lines.length * 8, x = Math.round(this.W / 2 - w / 2), y = Math.round(Math.min(this.lowH * 0.18, 40));
        this.g.globalAlpha = 0.85; this.px('#140c1c', x, y, w, h); this.g.globalAlpha = 1;
        this.px('#fcd800', x, y, w, 1); this.px('#fcd800', x, y + h - 1, w, 1);
        lines.forEach(([label, v, col], i) => {
            const at = 0.8 + i * 0.5;
            if (k < at) return;
            const shown = typeof v === 'number' ? Math.min(v, Math.floor((k - at) * 30)) : v;
            this.text(label, x + 6, y + 6 + i * 8, col || '#fcfcfc');
            if (v !== '') this.text(String(shown), x + w - 6, y + 6 + i * 8, '#fcfcfc', 'right');
        });
        if (k > 4.5) this.text('ZZZ... OFF WE GO!', this.W / 2, y + h + 4, '#fcfcfc', 'center');
    }
    drawRestart() {
        const w = Math.min(150, this.W - 4), h = 34, x = Math.round(this.W / 2 - w / 2), y = Math.round(this.lowH * 0.3);
        this.g.globalAlpha = 0.9; this.px('#140c1c', x, y, w, h); this.g.globalAlpha = 1;
        this.text('NINE NEW LIVES!', this.W / 2, y + 8, '#fcd800', 'center');
        this.text('THE TRIP BEGINS AGAIN', this.W / 2, y + 20, '#fcfcfc', 'center');
    }

    // For the smoke test and the curious
    debugState() {
        const G = this.game;
        return { ...G.debug(), W: this.W, H: this.playH, lowH: this.lowH, s: this.s, worldTop: this.worldTop, dark: G.dark, critters: this.critters.length, weather: this.weather.length, sky: this.config.sky, season: this.season() };
    }
}

if (typeof module !== 'undefined') module.exports = NineLivesRunAnimationManager;
