// Snow Globe (SPEC §10.43): a painted heirloom snow globe on a windowsill,
// mantel, or desk (or alone on black) across four lighting moods, housing
// twelve living 3D dioramas on a solid turntable. Features trapped crown air
// bubble physics, animated curved optical caustics, base collar uplighting &
// warm snowflake glow, recessed live brass music-box movement window & engraved
// nameplate, mouse/tilt 3D parallax, tap-inside-globe scene reactions, circular
// drag vortex swirl, eight scene-matched melodies, and a redesigned anatomical
// companion cat (three cozy poses plus peeking magnified behind the glass).

const SNOW_GLOBE_CAP = { low: 0.8, medium: 1.4, high: 2.5 };
const SNOW_GLOBE_LIGHTS = {
    warm: [[255, 190, 100], [255, 214, 150], [255, 176, 86]],
    multi: [[255, 70, 60], [255, 200, 80], [80, 210, 110], [90, 140, 255], [255, 120, 200]],
    cool: [[150, 190, 255], [226, 238, 255], [120, 160, 255]],
    gold: [[255, 206, 110], [255, 230, 168]],
};
const LIVE_SCENES = new Set(['viaduct', 'dragon', 'observatory', 'onsen', 'ship', 'moon', 'market', 'catbakery', 'gingerbread']);

class SnowGlobeAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.jobs = [];
        this.notes = [];
        this.outside = [];
        this.ripples = [];
        this.sparks = [];
        this.cocoaSteam = [];
        this.lightPoints = [];
        this.time = 0;
        this.liveT = 0;
        this.scenePulse = 0;
        this.noteFlash = 0;
        this.cam = { yaw: 0, tilt: 0 };
        this.camTo = { yaw: 0, tilt: 0 };
        this.wob = { a: 0, v: 0, x: 0, y: 0, vx: 0, vy: 0 };
        this.stats = { frames: 0, shakes: 0, catShakes: 0, taps: 0, winds: 0, notes: 0, bakes: 0, inner: 0, strokes: 0, peeks: 0, reactions: 0 };
    }

    get L() { return this.layout; }
    density() { return this.host.quality?.density ?? 1; }
    wants(name) { return this.host.quality?.effects?.includes(name) ?? true; }
    flakeCount() { return Math.max(60, Math.round(700 * this.config.snow * this.density())); }
    resolvedFlakes() { return SnowGlobeLogic.flakesFor(this.config.flakes, this.scene); }

    // ---- Lifecycle --------------------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        const layer = () => {
            const c = document.createElement('canvas');
            Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
            document.body.appendChild(c);
            return c;
        };
        this.skyCanvas = layer();
        this.snowCanvas = layer();
        this.roomCanvas = layer();
        this.canvas = layer();
        this.ctx = this.canvas.getContext('2d');
        this.snowCtx = this.snowCanvas.getContext('2d');
        const now = this.host.now();
        this.festive = SnowGlobeLogic.festive(now);
        this.music = SnowGlobeLogic.musicBox();
        this.bubble = SnowGlobeLogic.makeBubble();
        this.pickScene();
        const prof = this.catId ? SnowGlobeLogic.CATS[this.catId] : null;
        const initPose = this.config.catPose !== 'auto' ? this.config.catPose : (prof?.posePref || 'sit');
        this.catState = SnowGlobeLogic.makeCat(initPose);
        this.sim = SnowGlobeLogic.makeSim(this.flakeCount(), { rand: Math.random, settleSeconds: this.config.settle, kind: this.resolvedFlakes() });
        SnowGlobeLogic.scatter(this.sim, 0.7, Math.random);
        if (this.festive) this.wind(true);
        this.resize();
        this.listen();
        this.lastNow = 0;
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        cancelAnimationFrame(this.frameId);
        for (const off of this.listeners) off();
        this.listeners = [];
        for (const c of [this.skyCanvas, this.snowCanvas, this.roomCanvas, this.canvas]) c.remove();
        this.audio?.close?.();
        this.audio = null;
    }

    onPause() { this.audio?.suspend?.(); }
    onResume() { this.audio?.resume?.(); this.lastNow = 0; }

    pickScene() {
        const now = this.host.now();
        this.scene = SnowGlobeLogic.sceneFor(this.config.scene, now);
        this.catId = SnowGlobeLogic.catFor(this.config.cat, now);
    }

    listen() {
        const on = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); this.listeners.push(() => target.removeEventListener(type, fn, opt)); };
        on(window, 'resize', () => this.resize());
        if (this.host.params.thumb) return;
        on(document, 'pointerdown', e => { this.pointerType = e.pointerType; this.unlockAudio(); });
        on(document, 'pointermove', e => {
            if (!this.config.parallax || this.drag || e.pointerType === 'touch') return;
            const nx = (e.clientX / Math.max(1, this.W)) * 2 - 1;
            const ny = (e.clientY / Math.max(1, this.H)) * 2 - 1;
            this.camTo.yaw = SnowGlobeLogic.clamp(nx * 0.16, -0.18, 0.18);
            this.camTo.tilt = SnowGlobeLogic.clamp(-ny * 0.065, -0.07, 0.07);
            this.host.idleUntil(0);
        }, { passive: true });
        if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
            on(window, 'deviceorientation', e => {
                if (!this.config.parallax || e.gamma == null || e.beta == null) return;
                this.camTo.yaw = SnowGlobeLogic.clamp((e.gamma / 45) * 0.16, -0.18, 0.18);
                this.camTo.tilt = SnowGlobeLogic.clamp(((e.beta - 45) / 45) * 0.065, -0.07, 0.07);
            }, { passive: true });
        }
        const ok = () => this.config.touch || this.pointerType === 'mouse';
        this.listeners.push(this.host.gestures({
            tap: (x, y) => { if (ok()) this.tap(x, y); },
            start: (x, y) => { if (ok()) this.drag = { x0: x, y0: y, x, y, ang: Math.atan2(y - this.L.cy, x - this.L.cx), at: performance.now() }; },
            move: (x, y) => { if (this.drag) this.dragTo(x, y); },
            end: () => { this.drag = null; },
        }));
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        const oldFlakeKind = this.resolvedFlakes();
        if (changed(['scene', 'cat'])) this.pickScene();
        if (changed(['catPose']) && config.catPose !== 'auto' && this.catState) this.catState.pose = config.catPose;
        if (!config.parallax) { this.camTo.yaw = 0; this.camTo.tilt = 0; }
        const newFlakeKind = this.resolvedFlakes();
        if (changed(['flakes']) || oldFlakeKind !== newFlakeKind) {
            this.sim = SnowGlobeLogic.makeSim(this.flakeCount(), { rand: Math.random, settleSeconds: config.settle, kind: newFlakeKind });
            SnowGlobeLogic.scatter(this.sim, 0.6, Math.random);
        }
        if (changed(['snow'])) SnowGlobeLogic.resize(this.sim, this.flakeCount(), Math.random);
        this.sim.settleSeconds = config.settle;
        if (changed(['scene', 'cat', 'catSide', 'room', 'mood', 'base', 'size', 'candle', 'props', 'treeLights', 'lights', 'background', 'windowLights', 'deskTree', 'deskTreeSize', 'deskTreeTopper', 'musicWindow'])) this.resize();
        if (changed(['snowOutside', 'mood'])) this.outside = [];
        if (!config.sound && this.audio) { this.audio.close?.(); this.audio = null; }
        this.innerDirty = true;
        this.host.idleUntil(0);
    }

    onQuality(q) {
        SnowGlobeLogic.resize(this.sim, this.flakeCount(), Math.random);
        this.outside = [];
        if (q && Math.abs((window.devicePixelRatio || 1) - (this.dpr || 1)) > 0.01) this.resize();
        this.host.idleUntil(0);
    }

    // ---- Layout and painting ------------------------------------------------------------------

    resize() {
        if (!this.canvas) return;
        const W = this.W = innerWidth, H = this.H = innerHeight, dpr = this.dpr = window.devicePixelRatio || 1;
        for (const c of [this.skyCanvas, this.snowCanvas, this.roomCanvas, this.canvas]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        const c = this.config, A = SnowGlobeArt, M = SnowGlobeModels, S = SnowGlobeLogic, side = c.catSide === 'left' ? -1 : 1;
        const black = this.black = c.background === 'black', catId = black ? null : this.catId;
        const month = this.host.now().getMonth();
        this.treeOn = !black && (c.deskTree === 'on' || (c.deskTree === 'december' && month === 11));
        this.candleOn = !black && c.candle;
        this.propsOn = !black && c.props !== false;
        this.windowLightsOn = !black && c.windowLights !== 'off';
        const L = this.layout = S.layout(W, H, { insets: this.host.insets || {}, size: c.size, catSide: c.catSide, cat: !!catId, treeSize: c.deskTreeSize, room: c.room });
        this.side = catId ? side : 1;
        const cap = SNOW_GLOBE_CAP[this.host.quality?.tier] || SNOW_GLOBE_CAP.high;
        const ps = this.ps = Math.max(0.5, Math.min(dpr, Math.sqrt(cap * 1e6 / (W * H))));
        const seed = 7, R = L.R;
        const meta = S.SCENE_META[this.scene] || S.SCENE_META.viaduct;
        this.jobs = [];
        const brush = (name, src, opts, done) => { this.jobs.push({ name, it: A.strokes(src, opts), done }); };

        this.sky = black ? null : A.outside(L, ps, { side: -this.side, seed, mood: c.mood });
        this.room = black ? A.black(L, ps) : A.room(L, ps, {
            room: c.room, mood: c.mood, candle: this.candleOn, props: this.propsOn,
            treeLights: c.treeLights, windowLights: this.windowLightsOn,
            deskTree: this.treeOn, topper: c.deskTreeTopper, treeSize: c.deskTreeSize,
            side: -this.side, cat: !!catId, seed,
        });
        const keepOf = r => ({ flame: r.flame, mugSteam: r.mugSteam || null, panes: r.panes || [], bulbs: r.bulbs || [], treeBulbs: r.treeBulbs || [], treeTop: r.treeTop || null, crisp: r.crisp });
        this.roomKeep = keepOf(this.room);
        this.flame = this.roomKeep.flame;
        this.showRoom();

        this.baseArt = A.base(L, ps, c.base, this.side, { musicWindow: c.musicWindow !== false, plaque: meta.plaque });
        this.glassArt = A.glass(L, ps, -this.side, { candle: this.candleOn, black, mood: c.mood });
        this.glassReflArt = A.glassRefl(L, ps, -this.side, { black, mood: c.mood });
        this.causticArt = black ? null : A.caustic(R, ps, c.mood === 'sunset' ? [255, 192, 118] : [255, 210, 138]);
        this.behindArt = A.behind(L, ps, black ? [] : [this.sky, c.room === 'mantel' ? null : this.room], { black, sky: meta.sky, scene: this.scene });

        const list = S.SCENES[this.scene] || S.SCENES.viaduct;
        this.groundArt = A.ground(L, ps, -this.side, S.GROUND[this.scene] || 'gorge');
        this.inner = A.canvas(R * 2 * ps, R * 2 * ps);

        this.kit = M.kit(R, ps, -this.side, { lights: c.lights, black });
        const sprites = {};
        const art = { fir: kind => sprites[kind] || (sprites[kind] = (() => { const t = A.thing(kind, L, ps, -this.side), hold = { c: t.canvas, w: t.w, h: t.h, ax: t.ax, ay: t.ay }; brush(`thing:${kind}`, t.canvas, t.opts, out => { hold.c = out; }); return hold; })()) };
        this.models = list.map(o => (S.KINDS[o.kind].flat ? null : M.build(o.kind, o.v || 0, this.kit, art)));
        for (const j of this.kit.jobs) brush(j.name, j.src, j.opts, j.done);
        this.smoke = [];
        this.sparks = [];
        this.ripples = [];
        this.cocoaSteam = [];

        const hues = [[255, 236, 160], [214, 230, 255], [255, 170, 200], [170, 255, 210], [190, 200, 255], [255, 210, 130]];
        this.sprites = {
            flake: A.flake(R * 0.022, ps), soft: A.flake(R * 0.034, ps, 0.12), clump: A.clump(R * 0.03, ps),
            warmFlake: A.glow(R * 0.032 * ps, [255, 206, 120], 0.4),
            stars: Array.from({ length: 6 }, (_, k) => A.star(R * 0.028, ps, k * Math.PI / 18)),
            sequins: [6, 4].map(n => hues.map(col => A.sequin(R * 0.022, ps, col, n))),
            glints: hues.map(col => A.glint(R * 0.03, ps, col)),
            petal: A.petal(R * 0.026, ps),
            moon: A.moonFlake(R * 0.028, ps),
            ember: A.emberFlake(R * 0.024, ps),
            firefly: A.fireflyFlake(R * 0.026, ps),
            notes: [A.note(R * 0.16, ps, 0), A.note(R * 0.16, ps, 1)],
            glow: A.glow(R * 0.2 * ps, [255, 200, 120]),
            uplight: A.glow(R * 0.85 * ps, meta.uplight || [255, 200, 130], 0.14),
            flameGlow: A.glow(R * 1.2 * ps, [255, 170, 90], 0.1),
            lampGlow: A.glow(R * 0.12 * ps, [255, 210, 140], 0.2),
            outside: A.flake(2.2, ps),
            puff: A.glow(R * 0.06 * ps, [206, 212, 224], 0.2),
            emberPuff: A.glow(R * 0.065 * ps, [255, 152, 62], 0.28),
            beam: A.glow(R * 0.5 * ps, [255, 240, 190], 0.15),
            bulbs: {},
        };

        this.catArt = catId ? A.cat(catId, L.cat.h, ps, this.side) : null;
        if (this.catArt) for (const part of ['body', 'loaf', 'curl', 'head', 'leg']) { const p = this.catArt[part]; brush(`cat-${part}`, p.canvas, p.opts, out => { p.canvas = out; }); }
        brush('base', this.baseArt.front, this.baseArt.frontOpts, out => { this.baseArt.front = out; this.reflection = null; });
        brush('ground', this.groundArt.canvas, this.groundArt.opts, out => { this.groundArt.canvas = out; });
        brush('floor', this.groundArt.top, this.groundArt.topOpts, out => { this.groundArt.top = out; });

        const u = R * ps, backV = L.back / L.H;
        if (!black) {
            brush('room', this.room, {
                widths: [u * 0.22, u * 0.11, u * 0.055, u * 0.03], seed: 3, len: 3, tol: 50, jit: 0.05, keep: true, fine: 0.55,
                dir: (x, y) => (y > backV + 0.01 ? 0.015 * Math.sin(x * 7) : null),
                after: g => { this.roomKeep.crisp?.(g); A.weave(g, this.room.width, this.room.height, 5); },
            }, out => { this.room = out; this.showRoom(); });
            brush('sky', this.sky, {
                widths: [u * 0.2, u * 0.1, u * 0.05], seed: 9, len: 4, tol: 40, jit: 0.05, keep: false,
                dir: (x, y) => (y < 0.55 ? -0.1 + 0.25 * Math.sin(x * 9 + y * 6) : null),
            }, out => {
                this.sky = out; this.showRoom();
                this.behindArt = A.behind(this.layout, this.ps, [this.sky, this.config.room === 'mantel' ? null : this.room], { black: false, sky: meta.sky, scene: this.scene });
                this.innerDirty = true;
            });
        }
        this.reflection = null;
        this.jobsTotal = this.jobs.length;
        this.innerDirty = true;
        this.outside = [];
        this.stats.bakes++;
    }

    showRoom() {
        const draw = (cv, src) => { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); if (src) g.drawImage(src, 0, 0, cv.width, cv.height); };
        draw(this.skyCanvas, this.config.room === 'mantel' || this.black ? null : this.sky);
        draw(this.roomCanvas, this.room);
    }

    pump(ms) {
        const t0 = performance.now();
        while (this.jobs.length && performance.now() - t0 < ms) {
            const j = this.jobs[0], r = j.it.next();
            if (r.done) { this.jobs.shift(); this.stats.strokes += r.value.strokes || 0; j.done(r.value); this.innerDirty = true; }
        }
    }
    painted() { return this.jobsTotal ? 1 - this.jobs.length / this.jobsTotal : 1; }

    // ---- Hands, taps, swirls, and keys --------------------------------------------------------

    tap(x, y) {
        const L = this.L, R = L.R;
        this.stats.taps++;
        if (this.catArt && this.catState.peek < 0.3 && Math.abs(x - L.cat.x) < L.cat.h * 0.36 && y > L.cat.y - L.cat.h && y < L.cat.y + 8) {
            SnowGlobeLogic.pet(this.catState);
            this.host.toast(`${this.catArt.C.name} purrs`, 1600);
        } else if (Math.abs(x - L.base.x) < L.base.w / 2 && y > L.base.top - R * 0.05 && y < L.foot + R * 0.1) {
            this.wind();
        } else if (Math.hypot(x - L.cx, y - L.cy) < R) {
            this.tapInside(x, y);
        }
        this.host.idleUntil(0);
    }

    tapInside(x, y) {
        const L = this.L, R = L.R;
        this.shake(x - L.cx, y - L.cy, 0.38);
        this.wob.v += Math.sign(L.cx - x || 1) * 0.11;
        this.scenePulse = 1;
        this.stats.reactions++;
        if (this.config.sound) this.glassTink();
        // Water ripple ring & whimsical scene burst particles!
        const lx = x - L.cx, ly = y - L.cy;
        this.ripples.push({ x: lx, y: ly, age: 0, life: 0.85 });
        const meta = SnowGlobeLogic.SCENE_META[this.scene];
        const burstCol = meta?.uplight || [255, 220, 140];
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2 + Math.random() * 0.3, sp = R * (0.12 + Math.random() * 0.22);
            this.sparks.push({ x: lx, y: ly, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - R * 0.08, age: 0, life: 0.9 + Math.random() * 0.5, col: burstCol });
        }
        if (meta?.tap) this.host.toast(meta.tap, 1500);
        this.innerDirty = true;
    }

    dragTo(x, y) {
        const d = this.drag, now = performance.now(), dt = Math.max(0.008, (now - d.at) / 1000), dx = x - d.x, dy = y - d.y, R = this.L.R;
        const ang = Math.atan2(y - this.L.cy, x - this.L.cx);
        let dAng = ang - d.ang;
        if (dAng > Math.PI) dAng -= Math.PI * 2;
        if (dAng < -Math.PI) dAng += Math.PI * 2;
        d.x = x; d.y = y; d.ang = ang; d.at = now;

        const speed = Math.hypot(dx, dy) / dt;
        const strength = Math.min(1.2, Math.hypot(dx, dy) / R * 1.4) * Math.min(1.5, speed / (R * 3));
        if (strength > 0.01) this.shake(dx, dy, strength, true);
        // Circular drag around the globe creates a swirling snow-galaxy vortex!
        const dist = Math.hypot(x - this.L.cx, y - this.L.cy);
        if (dist > R * 0.2 && dist < R * 1.35 && Math.abs(dAng) > 0.06) {
            SnowGlobeLogic.swirl(this.sim, Math.sign(dAng), Math.min(1.2, Math.abs(dAng) * 2.2), Math.random);
        }
        this.wob.x = Math.max(-0.1, Math.min(0.1, (x - d.x0) / R * 0.12)) * R;
        this.wob.y = Math.max(-0.06, Math.min(0.06, (y - d.y0) / R * 0.08)) * R;
        this.wob.v += Math.max(-0.4, Math.min(0.4, dx / R * 0.6));
        this.host.idleUntil(0);
    }

    shake(dx, dy, strength, quiet = false) {
        SnowGlobeLogic.shake(this.sim, dx, dy, strength, Math.random);
        SnowGlobeLogic.bubbleKick(this.bubble, Math.sign(dx || 1) * strength * 0.9, strength, Math.random);
        if (strength > 0.65) this.scenePulse = Math.max(this.scenePulse, Math.min(1, strength * 0.7));
        if (!quiet) this.wob.v += Math.sign(dx || 1) * 0.15 * strength;
        this.stats.shakes++;
        this.innerDirty = true;
    }

    wind(silent) {
        const was = this.music.wind > 0;
        SnowGlobeLogic.wind(this.music);
        if (!was) this.tune = SnowGlobeLogic.tuneFor(this.config.tune, this.scene, this.stats.winds);
        this.stats.winds++;
        if (this.config.sound && !silent) this.clickRatchet();
        if (!silent) this.host.toast(`♪ ${SnowGlobeLogic.TUNES[this.tune].name}`, 1800);
        this.host.idleUntil(0);
    }

    keyShake() { const a = Math.random() * Math.PI * 2; this.shake(Math.cos(a), Math.sin(a) - 0.5, 1.1); this.wob.v += 0.3; this.host.idleUntil(0); return 'Shake, shake'; }
    keyWind() { this.wind(true); return `♪ ${SnowGlobeLogic.TUNES[this.tune].name}`; }
    keyBat() {
        if (!this.catArt) { this.keyShake(); return 'No cat today: shaken by hand'; }
        this.catState.state = 'bat'; this.catState.t = 0; this.catState.hit = false; this.catState.peek = 0; this.host.idleUntil(0);
        return `${this.catArt.C.name} takes a swipe`;
    }
    keyPeek() {
        if (!this.catArt) return 'No cat today';
        SnowGlobeLogic.triggerPeek(this.catState, 6.5);
        this.stats.peeks++;
        this.innerDirty = true;
        this.host.idleUntil(0);
        return `${this.catArt.C.name} peeks behind the glass`;
    }
    keyScene() {
        const order = SnowGlobeLogic.SCENE_ORDER, next = order[(order.indexOf(this.scene) + 1) % order.length];
        this.config.scene = next;
        WP.settings.save(this.config);
        this.pickScene();
        if (this.config.flakes === 'auto') {
            this.sim = SnowGlobeLogic.makeSim(this.flakeCount(), { rand: Math.random, settleSeconds: this.config.settle, kind: this.resolvedFlakes() });
        }
        this.resize();
        SnowGlobeLogic.scatter(this.sim, 0.45, Math.random);
        return SnowGlobeLogic.SCENE_NAMES[next];
    }

    // ---- WebAudio: music box + winding clicks + glass tink ------------------------------------
    unlockAudio() {
        if (!this.config.sound || this.audio || this.host.params.thumb) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        try { this.audio = new Ctx(); this.master = this.audio.createGain(); this.master.gain.value = 0.16 * this.config.volume; this.master.connect(this.audio.destination); } catch { this.audio = null; }
    }
    pluck(midi) {
        const a = this.audio;
        if (!a || a.state !== 'running') return;
        this.master.gain.value = 0.16 * this.config.volume;
        const f = SnowGlobeLogic.hz(midi + 12), t = a.currentTime;
        for (const [k, g0, dec] of [[1, 1, 1.8], [2, 0.32, 0.9], [3.01, 0.12, 0.5], [5.4, 0.05, 0.12]]) {
            const o = a.createOscillator(), g = a.createGain();
            o.type = 'sine'; o.frequency.value = f * k;
            g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(g0, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + dec);
            o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dec + 0.05);
        }
    }
    clickRatchet() {
        const a = this.audio;
        if (!a || a.state !== 'running') return;
        const t = a.currentTime;
        for (let i = 0; i < 4; i++) {
            const o = a.createOscillator(), g = a.createGain(), t0 = t + i * 0.065;
            o.type = 'triangle'; o.frequency.value = 1100 + i * 140;
            g.gain.setValueAtTime(0.001, t0); g.gain.linearRampToValueAtTime(0.28, t0 + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.025);
            o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.03);
        }
    }
    glassTink() {
        const a = this.audio;
        if (!a || a.state !== 'running') return;
        const t = a.currentTime;
        for (const [f, amp, dec] of [[2420, 0.25, 0.22], [3890, 0.12, 0.12]]) {
            const o = a.createOscillator(), g = a.createGain();
            o.type = 'sine'; o.frequency.value = f;
            g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(amp, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + dec);
            o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dec + 0.02);
        }
    }

    // ---- Frame loop & updates -----------------------------------------------------------------

    frame(now) {
        if (!this.running) return;
        const dt = this.lastNow ? Math.min(0.1, Math.max(0, (now - this.lastNow) / 1000)) : 0;
        this.lastNow = now;
        this.pump(this.host.params.thumb ? 40 : 6);
        this.update(dt);
        this.draw();
        this.pace();
        this.stats.frames++;
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    update(dt) {
        const L = this.L, S = SnowGlobeLogic, c = this.config, m = this.music;
        this.time += dt;
        const liveAnim = c.lights && LIVE_SCENES.has(this.scene);
        if (liveAnim) { this.liveT += dt; this.innerDirty = true; }

        // Smooth 3D tilt parallax easing
        const camDiff = Math.abs(this.camTo.yaw - this.cam.yaw) + Math.abs(this.camTo.tilt - this.cam.tilt);
        if (camDiff > 1e-4) {
            const ek = 1 - Math.exp(-dt * 7);
            this.cam.yaw += (this.camTo.yaw - this.cam.yaw) * ek;
            this.cam.tilt += (this.camTo.tilt - this.cam.tilt) * ek;
            this.innerDirty = true;
        } else { this.cam.yaw = this.camTo.yaw; this.cam.tilt = this.camTo.tilt; }

        if (this.scenePulse > 0) { this.scenePulse = Math.max(0, this.scenePulse - dt * 0.55); this.innerDirty = true; }
        if (this.noteFlash > 0) this.noteFlash = Math.max(0, this.noteFlash - dt * 5);

        // Music box & turntable
        const turning = m.omega;
        S.musicStep(m, dt, { seconds: c.musicSeconds, turning: c.turning });
        if (m.omega || turning) this.innerDirty = true;
        for (const n of S.notesDue(m, dt, this.tune || 'silent')) {
            this.stats.notes++;
            this.noteFlash = 1;
            if (c.sound) this.pluck(n.midi);
            if (this.notes.length < 16) this.notes.push({ x: L.base.x + (Math.random() - 0.5) * L.R * 0.9, y: L.base.top, age: 0, kind: n.beats < 1 ? 1 : 0, sway: Math.random() * 6 });
        }
        for (const n of this.notes) { n.age += dt; n.y -= dt * L.R * 0.35; n.x += Math.sin(n.age * 2 + n.sway) * dt * L.R * 0.12; }
        this.notes = this.notes.filter(n => n.age < 2.6);

        // Diorama placements & snow physics
        this.sim.theta = m.theta;
        if (m.tempo > 0.05) this.spinT = (this.spinT || 0) + dt * m.tempo;
        this.placed = S.placed(this.scene, m.theta, this.spinT || 0, this.liveT);
        this.loose = S.step(this.sim, dt, this.placed);
        if (this.loose > 0) this.innerDirty = true;

        // Trapped crown air bubble physics
        S.bubbleStep(this.bubble, dt, this.wob.a + this.cam.yaw * 0.6);

        // Water ripples & tap sparks inside the globe
        for (const rp of this.ripples) rp.age += dt;
        this.ripples = this.ripples.filter(rp => rp.age < rp.life);
        for (const sp of this.sparks) { sp.age += dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy -= L.R * 0.06 * dt; }
        this.sparks = this.sparks.filter(sp => sp.age < sp.life);
        if (this.ripples.length || this.sparks.length) this.innerDirty = true;

        // The cat
        if (this.catArt) {
            const swirl = Math.min(1, this.loose / Math.max(30, this.sim.flakes.length * 0.25)) * 0.7 + Math.min(0.3, S.stir(this.sim) * 0.2);
            const auto = c.autoShake === 'cat', wasPeek = this.catState.peek;
            const prevState = this.catState.state;
            for (const e of S.catStep(this.catState, dt, {
                rand: Math.random, swirl, calmFor: this.sim.calmFor, mischief: c.mischief,
                byCat: auto, every: c.shakeMinutes * 60, headTo: this.headTo(),
                profile: this.catArt.C, poseLock: c.catPose,
            })) {
                const s = -this.side;
                if (e === 'tap') { this.shake(s, -0.4, 0.3, true); this.wob.v += s * 0.12; }
                if (e === 'bat') { this.shake(s, -0.6, 1.15, true); this.wob.v += s * 0.45; this.stats.catShakes++; }
            }
            if (prevState !== 'peek' && this.catState.state === 'peek') this.stats.peeks++;
            if (this.catState.peek > 0.005 || wasPeek > 0.005) this.innerDirty = true;
        }
        if (c.autoShake === 'timer' && this.sim.calmFor > c.shakeMinutes * 60) { this.keyShake(); this.stats.catShakes++; }

        // Globe wobble spring
        const w = this.wob, k = 1 - Math.exp(-dt * 6);
        w.v += (-38 * w.a - 3.2 * w.v) * dt; w.a += w.v * dt;
        if (Math.abs(w.a) < 1e-4 && Math.abs(w.v) < 1e-3) { w.a = 0; w.v = 0; }
        w.a = Math.max(-0.12, Math.min(0.12, w.a));
        if (!this.drag) { w.x -= w.x * k; w.y -= w.y * k; if (Math.abs(w.x) < 0.05) w.x = 0; if (Math.abs(w.y) < 0.05) w.y = 0; }

        this.stepOutside(dt);
        this.stepSmoke(dt);
        this.stepCocoaSteam(dt);
    }

    stepSmoke(dt) {
        const S = SnowGlobeLogic, R = this.L.R, playing = this.music.tempo > 0.05;
        for (const p of this.smoke) { p.age += dt; p.y -= dt * R * (p.ember ? 0.095 : 0.07); p.x += dt * R * (0.024 + 0.02 * Math.sin(p.age * 1.5 + p.ph)); }
        this.smoke = this.smoke.filter(p => p.age < p.life);
        if (!this.placed || !this.config.lights) return;
        this.placed.forEach((pl, i) => {
            const m = this.models[i];
            if (!m?.smoke || (m.smokeMoving && !playing)) return;
            m.puffT = (m.puffT || 0) - dt;
            if (m.puffT > 0 || this.smoke.length > 36) return;
            m.puffT = m.emberSmoke ? (this.scenePulse > 0.2 ? 0.14 : 0.55) : 0.42 + Math.random() * 0.28;
            const v = S.view(pl, this.cam), q = S.at(v, ...m.smoke);
            this.smoke.push({ x: q[0] * R, y: q[1] * R, age: 0, life: m.steam ? 3.4 : 2.8 + Math.random(), ph: Math.random() * 6, k: v.k, ember: !!m.emberSmoke });
        });
        if (this.smoke.length) this.innerDirty = true;
    }

    stepCocoaSteam(dt) {
        const ms = this.roomKeep?.mugSteam;
        if (!this.propsOn || !ms) { this.cocoaSteam = []; return; }
        for (const p of this.cocoaSteam) { p.age += dt; p.y -= dt * this.L.R * 0.09; p.x += Math.sin(this.time * 1.4 + p.ph) * dt * this.L.R * 0.035; }
        this.cocoaSteam = this.cocoaSteam.filter(p => p.age < p.life);
        this.cocoaT = (this.cocoaT || 0) - dt;
        if (this.cocoaT <= 0 && this.cocoaSteam.length < 10) {
            this.cocoaT = 0.55 + Math.random() * 0.35;
            this.cocoaSteam.push({ x: ms.x + (Math.random() - 0.5) * ms.w * 0.45, y: ms.y, age: 0, life: 2.6 + Math.random() * 0.8, ph: Math.random() * 6 });
        }
    }

    ambient() {
        const c = this.config;
        return this.candleOn || this.outside.length > 0 || this.smoke.length > 0
            || (this.propsOn && !!this.roomKeep?.mugSteam)
            || (c.lights && LIVE_SCENES.has(this.scene))
            || ((this.windowLightsOn || this.treeOn) && c.twinkle !== 'steady');
    }
    headTo() { return 0.85; }

    stepOutside(dt) {
        const c = this.config, L = this.L, win = L.win;
        if (c.room === 'mantel' || c.snowOutside <= 0 || this.black) { this.outside = []; return; }
        const storm = c.mood === 'blizzard';
        const want = Math.round((storm ? 260 : 160) * c.snowOutside * this.density());
        while (this.outside.length < want) this.outside.push({ x: win.x + Math.random() * win.w, y: win.y + Math.random() * win.h * (this.outside.length < want * 0.9 && this.stats.frames < 2 ? 1 : 0) - 4, z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 });
        if (this.outside.length > want) this.outside.length = want;
        for (const f of this.outside) {
            f.y += dt * (storm ? 42 + 95 * f.z : 14 + 40 * f.z);
            f.x += dt * (storm ? 80 + 130 * f.z : Math.sin(this.time * 0.6 + f.ph) * 8 * f.z + 5);
            if (f.y > win.y + win.h + 4) { f.y = win.y - 4; f.x = win.x + Math.random() * win.w; }
            if (f.x > win.x + win.w + 4) f.x = win.x - 4;
        }
    }

    pace() {
        const m = this.music, w = this.wob;
        const camMoving = Math.abs(this.camTo.yaw - this.cam.yaw) + Math.abs(this.camTo.tilt - this.cam.tilt) > 1e-4;
        const bubbleMoving = Math.abs(this.bubble.vx) > 0.01 || this.bubble.sats.length > 0;
        const busy = this.loose > 0 || m.omega > 0.001 || m.wind > 0 || w.a || w.v || w.x || w.y || this.drag
            || this.notes.length || this.jobs.length || this.ripples.length || this.sparks.length || this.scenePulse > 0
            || camMoving || bubbleMoving
            || (this.catArt && (this.catState.state === 'tap' || this.catState.state === 'bat' || this.catState.paw > 0.01 || this.catState.peek > 0.01));
        this.calm = !busy;
        if (busy) return;
        const cat = !this.catArt ? 'none' : this.catState.state === 'sleep' ? 'asleep' : 'awake';
        this.restMs = SnowGlobeLogic.restWait({ busy, cat, ambient: this.ambient() });
        this.host.idleUntil(this.restMs);
    }

    // ---- Drawing ------------------------------------------------------------------------------

    draw() {
        const g = this.ctx, L = this.L, dpr = this.dpr;
        const sg = this.snowCtx;
        sg.setTransform(dpr, 0, 0, dpr, 0, 0);
        sg.clearRect(L.win.x - 8, L.win.y - 8, L.win.w + 16, L.win.h + 16);
        for (const f of this.outside) { const r = 0.6 + f.z * 1.6; sg.globalAlpha = 0.35 + 0.55 * f.z; sg.drawImage(this.sprites.outside, f.x - r * 1.6, f.y - r * 1.6, r * 3.2, r * 3.2); }
        sg.globalAlpha = 1;

        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, this.canvas.width, this.canvas.height);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.drawCaustic(g);
        this.drawCocoaSteam(g);
        this.drawCandle(g);
        this.drawLights(g);
        if (this.innerDirty || this.scene === 'ship') { this.drawInner(); this.innerDirty = false; }
        this.drawGlobe(g);
        if (this.catArt) this.drawCat(g);
        for (const n of this.notes) { const a = Math.min(1, n.age * 4) * Math.max(0, 1 - n.age / 2.6), s = this.sprites.notes[n.kind], wd = s.width / this.ps; g.globalAlpha = a; g.drawImage(s, n.x - wd / 2, n.y - wd / 2, wd, wd); }
        g.globalAlpha = 1;
    }
    put(g, c, x, y, w = c.width / this.ps, h = c.height / this.ps) { g.drawImage(c, x, y, w, h); }

    // Animated curved glass caustic projected across the wooden sill opposite the candle/sun!
    drawCaustic(g) {
        if (this.black || !this.causticArt || (!this.candleOn && this.config.mood !== 'sunset')) return;
        const L = this.L, R = L.R, t = this.time, stir = SnowGlobeLogic.stir(this.sim);
        const flick = this.config.mood === 'sunset' ? 0.95 : (0.82 + 0.14 * Math.sin(t * 9.7) * Math.sin(t * 5.9));
        const shimmer = Math.sin(t * 6.5) * Math.min(1, stir) * R * 0.035;
        const cx = L.base.x + this.side * R * 0.92 + this.wob.a * R * 0.45 + shimmer;
        const cy = L.foot + R * 0.015;
        const w = this.causticArt.width / this.ps, h = this.causticArt.height / this.ps;
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = (this.config.mood === 'sunset' ? 0.62 : 0.46) * flick * (1 - Math.min(0.35, stir * 0.15));
        g.drawImage(this.causticArt, cx - w / 2, cy - h / 2, w, h);
        g.restore();
    }

    drawCocoaSteam(g) {
        if (!this.cocoaSteam.length) return;
        const s = this.sprites.puff, R = this.L.R;
        for (const p of this.cocoaSteam) {
            const u = p.age / p.life, r = R * (0.04 + u * 0.12);
            g.globalAlpha = Math.sin(u * Math.PI) * 0.26;
            g.drawImage(s, p.x - r, p.y - r, r * 2, r * 2);
        }
        g.globalAlpha = 1;
    }

    drawCandle(g) {
        if (!this.candleOn || !this.flame) return;
        const f = this.flame, t = this.time, flick = 0.85 + 0.1 * Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.06 * Math.sin(t * 23.7);
        const s = this.sprites.flameGlow, gw = s.width / this.ps * (0.9 + 0.12 * flick);
        g.globalAlpha = 0.34 * flick; g.drawImage(s, f.x - gw / 2, f.y - gw / 2, gw, gw); g.globalAlpha = 1;
        const h = f.h * (0.9 + 0.2 * flick), lean = Math.sin(t * 1.7) * 0.15 + Math.sin(t * 5.3) * 0.05;
        g.save(); g.translate(f.x, f.y); g.rotate(lean);
        const gr = g.createRadialGradient(0, -h * 0.35, 0, 0, -h * 0.35, h * 0.6);
        gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.35, 'rgba(255,220,130,0.95)'); gr.addColorStop(0.8, 'rgba(255,140,50,0.6)'); gr.addColorStop(1, 'rgba(255,100,30,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, -h); g.bezierCurveTo(h * 0.32, -h * 0.5, h * 0.26, 0, 0, h * 0.08); g.bezierCurveTo(-h * 0.26, 0, -h * 0.32, -h * 0.5, 0, -h); g.fill();
        g.fillStyle = 'rgba(80,120,255,0.35)'; g.beginPath(); g.ellipse(0, -h * 0.05, h * 0.09, h * 0.12, 0, 0, Math.PI * 2); g.fill();
        g.restore();
    }

    lightCols(name) { return SNOW_GLOBE_LIGHTS[name] || SNOW_GLOBE_LIGHTS.multi; }
    bulbGlow(col) { const k = col.join(','); return this.sprites.bulbs[k] || (this.sprites.bulbs[k] = SnowGlobeArt.glow(this.L.R * 0.09 * this.ps, col, 0.3)); }
    bright(i, u, mode) {
        const t = this.time;
        if (mode === 'steady') return 1;
        if (mode === 'chase') return 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(u * 26 - t * 3.2)), 2);
        if (mode === 'fade') return 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.9 + (i % 3) * 2.09));
        const q = Math.sin(i * 91.7) * 43758.5453, f = q - Math.floor(q);
        return 0.55 + 0.45 * Math.sin(t * (1.3 + f * 2.2) + f * 40) * (f > 0.75 ? 1.4 : 0.8);
    }
    drawBulbs(g, list, cols, mode, size, n) {
        const R = this.L.R;
        for (const b of list) {
            const col = cols[b.i % cols.length], k = Math.max(0, Math.min(1, this.bright(b.i, b.u ?? b.i / n, mode))) * (b.front != null ? 0.55 + 0.45 * b.front : 1), r = R * size;
            g.fillStyle = `rgb(${col[0] * (0.45 + 0.55 * k) | 0},${col[1] * (0.45 + 0.55 * k) | 0},${col[2] * (0.45 + 0.55 * k) | 0})`;
            g.beginPath(); g.ellipse(b.x, b.y, r * 0.55, r * 0.8, 0, 0, Math.PI * 2); g.fill();
            if (k > 0.08) {
                const s = this.bulbGlow(col), gr = R * size * 5;
                g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6 * k; g.drawImage(s, b.x - gr, b.y - gr, gr * 2, gr * 2);
                g.globalAlpha = 0.9 * k; g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(b.x, b.y - r * 0.15, r * 0.3, 0, Math.PI * 2); g.fill();
                g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
            }
        }
    }
    drawLights(g) {
        const c = this.config, K = this.roomKeep;
        if (this.windowLightsOn && K.bulbs.length) this.drawBulbs(g, K.bulbs, this.lightCols(c.windowLights), c.twinkle, 0.022, K.bulbs.length);
        if (this.treeOn && K.treeBulbs.length) {
            const T = this.L.tree;
            this.drawBulbs(g, K.treeBulbs, this.lightCols(c.deskTreeLights), c.twinkle, 0.016 * Math.min(1.3, T.h / (this.L.R * 1.45)), K.treeBulbs.length);
            if (K.treeTop) { const s = this.sprites.flameGlow, r = K.treeTop.r * (0.9 + 0.1 * Math.sin(this.time * 2)); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; g.drawImage(s, K.treeTop.x - r, K.treeTop.y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
        }
    }

    // ---- Inside the water sphere --------------------------------------------------------------
    drawInner() {
        const S = SnowGlobeLogic, M = SnowGlobeModels, L = this.L, R = L.R, ps = this.ps, c = this.inner, g = c.getContext('2d'), sim = this.sim, t = this.time, G = this.groundArt, theta = this.music.theta;
        this.stats.inner++;
        this.lightPoints.length = 0;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(this.behindArt, 0, 0, c.width, c.height);

        // Refracted giant curious cat peeking behind the globe through the water!
        if (this.catArt && this.catState.peek > 0.01) this.drawCatPeek(g);

        // Soft collar uplight glowing up into the dome from the base!
        if (this.config.uplight && this.sprites.uplight) {
            g.save();
            g.globalCompositeOperation = 'lighter';
            g.globalAlpha = 0.36 + 0.08 * Math.sin(t * 2.1);
            const ul = this.sprites.uplight;
            g.drawImage(ul, c.width / 2 - ul.width * 0.55, c.height * 0.38, ul.width * 1.1, ul.height * 0.9);
            g.restore();
        }

        g.drawImage(G.canvas, 0, 0, c.width, c.height);
        const placed = this.placed || [], cover = S.cover(sim, placed);
        g.setTransform(ps, 0, 0, ps, R * ps, R * ps);

        // Floor disk turning with the turntable + parallax tilt!
        const floorTilt = S.clamp(S.TILT + this.cam.tilt, 0.14, 0.44);
        g.save(); g.beginPath(); g.arc(0, 0, R * 0.985, 0, Math.PI * 2); g.clip();
        g.translate(0, G.fy); g.scale(1, floorTilt * 0.98); g.rotate(-(theta + this.cam.yaw));
        g.drawImage(G.top, -G.fr, -G.fr, G.fr * 2, G.fr * 2);
        const fresh = Math.min(0.45, cover.ground * 0.65);
        if (fresh > 0.01) { g.globalAlpha = fresh * (G.darkFloor ? 0.45 : 0.9); g.drawImage(G.fresh, -G.fr, -G.fr, G.fr * 2, G.fr * 2); g.globalAlpha = 1; }
        g.restore();
        g.drawImage(G.shade, -R, -R, R * 2, R * 2);

        // Settled glitter glinting on the floor
        const glints = this.sprites.glints, twinkle = this.wants('glints');
        for (const f of sim.flakes) {
            if (!f.glitter || f.state !== 1 || f.on >= 0) continue;
            const d = theta - (f.th || 0), x = f.x * Math.cos(d) + f.z * Math.sin(d), z = f.z * Math.cos(d) - f.x * Math.sin(d), p = S.project(x, S.FLOOR, z, this.cam);
            const a = twinkle ? Math.pow(Math.abs(Math.sin(t * 1.3 + f.phase)), 8) : 0.4;
            if (a < 0.05) continue;
            const sp = glints[Math.floor(f.hue * 5.99)], r = R * 0.02 * f.size;
            g.globalAlpha = a; g.drawImage(sp, p.sx * R - r, p.sy * R - r, r * 2, r * 2);
        }
        g.globalAlpha = 1;

        this.drawFlakes(g, -2, -0.15);
        const D = { R, Ld: this.kit.Ld, time: t, spin: this.spinT || 0, lights: this.config.lights, glow: this.sprites.glow, cover: 0, cam: this.cam, pulse: this.scenePulse, stir: S.stir(sim), lightPoints: this.config.uplight ? this.lightPoints : null };
        const order = placed.filter(p => !p.flat).sort((a, b) => a.depth - b.depth);
        for (const p of order) {
            const m = this.models[p.i];
            if (!m) continue;
            D.cover = cover.on[p.i] || 0;
            M.draw(g, m, p, D);
            if (m.cone) this.drawTreeLights(g, p, m.cone);
        }
        this.drawSmoke(g);
        for (const p of order) if (this.models[p.i]?.beam && this.config.lights) this.drawBeam(g, p, this.models[p.i].beam);
        this.drawFlakes(g, -0.15, 2);
        this.drawSparksAndRipples(g);
        g.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Giant lens-magnified cat face peering right through the back of the water sphere!
    drawCatPeek(g) {
        const A = this.catArt, c = this.catState, ps = this.ps, R = this.L.R, pk = c.peek;
        g.save();
        g.scale(ps, ps); g.translate(R, R);
        g.beginPath(); g.arc(0, 0, R * 0.97, 0, Math.PI * 2); g.clip();
        const sz = R * 1.42, yOff = (1 - pk) * R * 1.25 - R * 0.34, xOff = c.peekLook * R * 0.12;
        g.globalAlpha = Math.min(0.92, pk * 1.15);
        g.drawImage(A.peek, xOff - sz / 2, yOff - sz / 2, sz, sz);
        // Giant luminous lens-magnified curious eyes peering right OVER the miniature scene!
        const er = R * 0.14, ey = yOff - R * 0.02, open = Math.max(0, Math.min(1.25, c.eyes));
        for (const e of [-1, 1]) {
            const ex = xOff + e * R * 0.24;
            if (open < 0.15) {
                g.strokeStyle = 'rgba(20,16,24,0.8)'; g.lineWidth = Math.max(2, R * 0.018);
                g.beginPath(); g.arc(ex, ey, er * 0.8, 0.25, Math.PI - 0.25); g.stroke();
                continue;
            }
            const ig = g.createRadialGradient(ex - er * 0.15, ey - er * 0.15, er * 0.1, ex, ey, er);
            ig.addColorStop(0, `rgb(${Math.min(255, A.eyes[0] + 45)},${Math.min(255, A.eyes[1] + 45)},${Math.min(255, A.eyes[2] + 30)})`);
            ig.addColorStop(0.75, `rgb(${A.eyes[0]},${A.eyes[1]},${A.eyes[2]})`);
            ig.addColorStop(1, `rgb(${A.eyes[0] * 0.48 | 0},${A.eyes[1] * 0.48 | 0},${A.eyes[2] * 0.48 | 0})`);
            g.fillStyle = ig;
            g.beginPath(); g.ellipse(ex, ey, er, er * 0.88 * Math.min(1, open), e * -0.06, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#0a0910';
            g.beginPath(); g.ellipse(ex + c.peekLook * er * 0.22, ey, er * 0.56, er * 0.68, 0, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,248,236,0.85)';
            g.beginPath(); g.arc(ex - er * 0.28, ey - er * 0.28, er * 0.2, 0, Math.PI * 2); g.fill();
        }
        // Moofy's legendary Cheshire grin shining faintly through the water!
        if (A.C.grin) {
            g.strokeStyle = 'rgba(248,244,232,0.72)'; g.lineWidth = Math.max(2, R * 0.016); g.lineCap = 'round';
            g.beginPath(); g.arc(xOff, yOff + R * 0.24, R * 0.2, 0.28, Math.PI - 0.28); g.stroke();
        }
        g.restore();
    }

    drawSmoke(g) {
        const R = this.L.R;
        for (const p of this.smoke) {
            const u = p.age / p.life, r = R * (p.ember ? 0.042 : 0.036) * p.k * (0.6 + u * 2.1);
            const s = p.ember ? this.sprites.emberPuff : this.sprites.puff;
            if (p.ember) g.globalCompositeOperation = 'lighter';
            g.globalAlpha = Math.min(1, u * 6) * (1 - u) * (p.ember ? 0.62 : 0.45);
            g.drawImage(s, p.x - r, p.y - r, r * 2, r * 2);
            if (p.ember) g.globalCompositeOperation = 'source-over';
        }
        g.globalAlpha = 1;
    }

    drawSparksAndRipples(g) {
        const R = this.L.R;
        for (const rp of this.ripples) {
            const u = rp.age / rp.life, rad = R * (0.04 + u * 0.36);
            g.strokeStyle = `rgba(230,244,255,${(1 - u) * 0.55})`; g.lineWidth = Math.max(1, R * 0.012 * (1 - u));
            g.beginPath(); g.arc(rp.x, rp.y, rad, 0, Math.PI * 2); g.stroke();
        }
        if (this.sparks.length) {
            g.globalCompositeOperation = 'lighter';
            for (const sp of this.sparks) {
                const u = sp.age / sp.life, r = R * 0.022 * (1 - u * 0.5);
                g.globalAlpha = Math.sin(u * Math.PI) * 0.9;
                g.drawImage(this.sprites.warmFlake, sp.x - r, sp.y - r, r * 2, r * 2);
            }
            g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        }
    }

    drawBeam(g, pl, lamp) {
        const S = SnowGlobeLogic, R = this.L.R, v = S.view(pl, this.cam), b = this.time * 0.9, dir = [Math.sin(b), -0.06, Math.cos(b)];
        const a = S.at(v, ...lamp), e = S.at(v, lamp[0] + dir[0] * 0.85, lamp[1] + dir[1] * 0.85, lamp[2] + dir[2] * 0.85), f = S.facing(v, ...dir);
        const ax = a[0] * R, ay = a[1] * R, ex = e[0] * R, ey = e[1] * R, dx = ex - ax, dy = ey - ay, l = Math.hypot(dx, dy) || 1, w = R * 0.11 * v.k;
        g.globalCompositeOperation = 'lighter';
        if (l > R * 0.05) {
            const gr = g.createLinearGradient(ax, ay, ex, ey); gr.addColorStop(0, `rgba(255,244,200,${0.42 * (0.4 + 0.6 * (1 - Math.abs(f)))})`); gr.addColorStop(1, 'rgba(255,244,200,0)');
            g.fillStyle = gr; g.beginPath(); g.moveTo(ax - dy / l * w * 0.1, ay + dx / l * w * 0.1); g.lineTo(ex - dy / l * w, ey + dx / l * w); g.lineTo(ex + dy / l * w, ey - dx / l * w); g.lineTo(ax + dy / l * w * 0.1, ay - dx / l * w * 0.1); g.closePath(); g.fill();
        }
        const flash = Math.pow(Math.max(0, f), 6), s = this.sprites.beam, r = R * (0.12 + 0.45 * flash) * v.k;
        g.globalAlpha = 0.25 + 0.75 * flash; g.drawImage(s, ax - r, ay - r, r * 2, r * 2);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    drawFlakes(g, d0, d1) {
        const S = SnowGlobeLogic, R = this.L.R, t = this.time, sp = this.sprites, twinkle = this.wants('glints'), playing = this.music.tempo > 0.05;
        const lps = this.config.uplight && this.lightPoints.length ? this.lightPoints : null;
        for (const f of this.sim.flakes) {
            if (f.state !== 0) continue;
            const p = S.project(f.x, f.y, f.z, this.cam);
            if (p.depth < d0 || p.depth >= d1) continue;
            const k = 1 + 0.32 * p.depth, x = p.sx * R, y = p.sy * R;
            if (f.ptype === 'petal') {
                const r = R * 0.022 * f.size * k, sq = Math.max(0.28, Math.abs(Math.cos(f.tum)));
                g.globalAlpha = 0.78;
                g.save(); g.translate(x, y); g.rotate(f.rot); g.scale(1, sq);
                g.drawImage(sp.petal, -r, -r, r * 2, r * 2); g.restore();
            } else if (f.ptype === 'moon') {
                const r = R * 0.024 * f.size * k;
                g.globalAlpha = 0.75 + 0.25 * Math.sin(t * 2 + f.phase);
                g.save(); g.translate(x, y); g.rotate(f.rot * 0.4);
                g.drawImage(sp.moon, -r, -r, r * 2, r * 2); g.restore();
            } else if (f.ptype === 'ember' || f.ptype === 'firefly') {
                const pulse = 0.45 + 0.55 * Math.sin(t * (f.ptype === 'firefly' ? 3.2 : 5.4) + f.phase);
                const r = R * 0.026 * f.size * k * (0.85 + 0.35 * pulse);
                g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.5 * pulse;
                g.drawImage(f.ptype === 'ember' ? sp.ember : sp.firefly, x - r, y - r, r * 2, r * 2);
                g.globalCompositeOperation = 'source-over';
            } else if (f.glitter) {
                const r = R * 0.019 * f.size * k, c = Math.cos(f.tum), sq = Math.max(0.12, Math.abs(c)), img = sp.sequins[f.shape === 4 ? 1 : 0][Math.floor(f.hue * 5.99)];
                g.globalAlpha = 0.55 + 0.4 * sq;
                if (f.i & 1) g.drawImage(img, x - r, y - r * sq, r * 2, r * 2 * sq); else g.drawImage(img, x - r * sq, y - r, r * 2 * sq, r * 2);
                if (twinkle) {
                    const flash = Math.pow(Math.max(0, Math.abs(c) - 0.9) * 10, 3) * (playing ? 1.2 : 1);
                    if (flash > 0.04) { const gr = r * (2.2 + flash * 1.6); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, flash); g.drawImage(sp.glints[Math.floor(f.hue * 5.99)], x - gr, y - gr, gr * 2, gr * 2); g.globalCompositeOperation = 'source-over'; }
                }
            } else {
                const near = p.depth > 0.45, far = p.depth < -0.35, r = R * 0.02 * f.size * k * (near ? 1.5 : 1);
                g.globalAlpha = near ? 0.45 : far ? 0.5 + 0.2 * (p.depth + 1) : 0.85;
                const img = near ? sp.soft : f.shape === 1 ? sp.stars[Math.floor(((f.rot % 1.0472) + 1.0472) % 1.0472 / 0.17454) % 6] : f.shape === 2 ? sp.clump : sp.flake;
                const rr = f.shape === 1 && !near ? r * 1.25 : r;
                g.drawImage(img, x - rr, y - rr, rr * 2, rr * 2);
                // Snowflakes drifting near glowing windows/lanterns catch warm amber illumination!
                if (lps && !near && (f.i & 1) === 0) {
                    for (let j = 0; j < lps.length; j++) {
                        const lp = lps[j], dx = x - lp.x, dy = y - lp.y;
                        if (dx * dx + dy * dy < lp.r * lp.r) {
                            g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55;
                            g.drawImage(sp.warmFlake, x - rr * 1.35, y - rr * 1.35, rr * 2.7, rr * 2.7);
                            g.globalCompositeOperation = 'source-over';
                            break;
                        }
                    }
                }
            }
        }
        g.globalAlpha = 1;
    }

    drawTreeLights(g, pl, cone) {
        const S = SnowGlobeLogic, v = S.view(pl, this.cam), R = this.L.R, t = this.time, cols = [[255, 90, 70], [255, 210, 100], [100, 220, 130], [120, 160, 255], [255, 150, 220]], glow = this.sprites.glow;
        for (let i = 0; i < 46; i++) {
            const u = 0.1 + (i * 0.618 % 1) * 0.82, a = i * 2.39996, half = cone.w * 0.5 * (1 - u * 0.85) * 0.95, f = S.facing(v, Math.sin(a), 0.2, Math.cos(a));
            if (f < -0.1) continue;
            const q = S.at(v, Math.sin(a) * half, cone.h * (0.06 + u * 0.88), Math.cos(a) * half), x = q[0] * R, y = q[1] * R;
            const col = cols[i % 5], tw = this.config.lights ? 0.55 + 0.45 * Math.sin(t * 2.5 + i * 1.7) : 0;
            g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; g.globalAlpha = 0.6 + 0.4 * Math.max(0, f); g.beginPath(); g.arc(x, y, R * 0.009 * v.k, 0, Math.PI * 2); g.fill();
            if (tw > 0.05) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = tw * 0.5 * (0.5 + 0.5 * Math.max(0, f)); const r = R * 0.05 * v.k; g.drawImage(glow, x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; }
        }
        g.globalAlpha = 1;
    }

    // ---- Globe assembly: refraction, air bubble, parallax glass, live music-box window --------
    drawGlobe(g) {
        const L = this.L, R = L.R, w = this.wob, B = this.baseArt, inner = this.inner;
        g.save();
        g.translate(L.base.x + w.x, L.foot + w.y); g.rotate(w.a); g.translate(-L.base.x, -L.foot);
        this.put(g, B.back, B.x, B.y);
        g.save(); g.beginPath(); g.arc(L.cx, L.cy, R, 0, Math.PI * 2); g.clip();
        g.drawImage(inner, L.cx - R, L.cy - R, R * 2, R * 2);
        if (this.wants('refraction')) {
            for (let i = 0; i < 5; i++) {
                const r0 = R * (0.8 + i * 0.04), r1 = r0 + R * 0.042, s = 1 - 0.035 * Math.pow(i + 1, 1.25);
                g.save(); g.beginPath(); g.arc(L.cx, L.cy, r1, 0, Math.PI * 2); g.arc(L.cx, L.cy, r0, 0, Math.PI * 2, true); g.clip();
                g.drawImage(inner, L.cx - R * s, L.cy - R * s, R * 2 * s, R * 2 * s);
                g.restore();
            }
        }
        this.drawLightsInWater(g);
        if (this.config.airBubble !== false) this.drawAirBubble(g);
        // Parallax-shifting curved glass reflection!
        const rx = -this.cam.yaw * R * 0.36, ry = this.cam.tilt * R * 0.36;
        this.put(g, this.glassReflArt, L.cx - R + rx, L.cy - R + ry, R * 2, R * 2);
        g.restore();

        this.put(g, this.glassArt, L.cx - R, L.cy - R, R * 2, R * 2);
        if (this.candleOn) {
            const t = this.time, flick = 0.5 + 0.5 * Math.sin(t * 9.1) * Math.sin(t * 5.3), s = this.sprites.glow, r = R * 0.35;
            g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.1 + 0.08 * flick;
            g.drawImage(s, L.cx - this.side * R * 0.6 - r, L.cy - R * 0.15 - r, r * 2, r * 2);
            g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        }
        this.put(g, B.front, B.x, B.y);
        if (B.winRect && this.config.musicWindow !== false) this.drawMusicWindow(g, B.winRect);
        SnowGlobeArt.key(g, B.key.x, B.key.y, R * 0.18, this.music.theta * 3, this.side);
        g.restore();
        if (this.black && this.config.reflection) this.drawReflection(g);
    }

    // Trapped air bubble floating at the crown of the dome (sloshes & splits on hard shakes!)
    drawAirBubble(g) {
        const L = this.L, R = L.R, b = this.bubble;
        const drawOne = (bx, rad, a = 1) => {
            const ang = bx * 1.25, x = L.cx + Math.sin(ang) * R * 0.905, y = L.cy - Math.cos(ang) * R * 0.905;
            const rx = rad * R * 1.48, ry = rad * R * 0.58;
            g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = a;
            // Soft photographic meniscus & glossy crown highlight
            g.fillStyle = 'rgba(16,24,44,0.22)'; g.beginPath(); g.ellipse(0, ry * 0.22, rx * 1.04, ry * 1.02, 0, 0, Math.PI * 2); g.fill();
            const gr = g.createRadialGradient(-rx * 0.15, -ry * 0.2, 0, 0, 0, rx * 1.05);
            gr.addColorStop(0, 'rgba(255,255,255,0.52)'); gr.addColorStop(0.55, 'rgba(190,218,248,0.12)'); gr.addColorStop(0.88, 'rgba(235,246,255,0.34)'); gr.addColorStop(1, 'rgba(180,210,245,0)');
            g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
            g.strokeStyle = 'rgba(240,248,255,0.42)'; g.lineWidth = Math.max(0.6, R * 0.0035);
            g.beginPath(); g.ellipse(0, 0, rx * 0.96, ry * 0.94, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
            g.fillStyle = 'rgba(255,255,255,0.82)'; g.beginPath(); g.ellipse(-rx * 0.28, -ry * 0.2, rx * 0.3, ry * 0.22, 0, 0, Math.PI * 2); g.fill();
            g.restore();
        };
        drawOne(b.x, b.r, 0.95);
        for (const s of b.sats) drawOne(s.x, s.r, Math.max(0, 1 - s.age / s.life) * 0.85);
    }

    // Recessed brass music-box movement window inside the front of the base!
    drawMusicWindow(g, rect) {
        const { x, y, w, h } = rect, r = Math.min(w, h) * 0.22;
        g.save();
        g.beginPath();
        g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
        g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
        g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
        g.fillStyle = '#140f12'; g.fill();
        g.save(); g.clip();
        // Horizontal rotating golden pinned brass drum
        const cy = y + h * 0.42, ch = h * 0.42;
        const cg = g.createLinearGradient(0, cy - ch / 2, 0, cy + ch / 2);
        cg.addColorStop(0, '#6e4e18'); cg.addColorStop(0.32, '#f5d47a'); cg.addColorStop(0.65, '#c69232'); cg.addColorStop(1, '#4a3210');
        g.fillStyle = cg; g.fillRect(x + w * 0.08, cy - ch / 2, w * 0.84, ch);
        // Gleaming pins gliding vertically across the turning cylinder!
        const spin = this.music.theta * 3.2;
        g.fillStyle = 'rgba(255,248,210,0.88)';
        for (let i = 0; i < 16; i++) {
            const px = x + w * (0.12 + (i / 15) * 0.76);
            const ph = ((spin + i * 1.17) % Math.PI);
            const py = cy + Math.cos(ph) * ch * 0.44;
            g.fillRect(px - 0.8, py - 0.8, 1.8, 1.6);
        }
        // Steel comb teeth below, glinting when a note plucks!
        const combY = y + h * 0.68;
        for (let i = 0; i < 14; i++) {
            const tx = x + w * (0.12 + (i / 13) * 0.76);
            const active = this.noteFlash > 0.1 && ((this.stats.notes + i) % 14 === 0);
            g.strokeStyle = active ? '#fff8d4' : '#aeb4c4';
            g.lineWidth = Math.max(0.8, w * 0.025);
            g.beginPath(); g.moveTo(tx, combY + (active ? -1.4 : 0)); g.lineTo(tx, y + h); g.stroke();
        }
        // Tiny bevel glass sheen across window
        const gg = g.createLinearGradient(x, y, x + w, y + h);
        gg.addColorStop(0, 'rgba(255,255,255,0.22)'); gg.addColorStop(0.45, 'rgba(255,255,255,0)'); gg.addColorStop(1, 'rgba(255,230,190,0.12)');
        g.fillStyle = gg; g.fillRect(x, y, w, h);
        g.restore();
        g.strokeStyle = '#d8ae56'; g.lineWidth = Math.max(1.2, h * 0.08); g.stroke();
        g.restore();
    }

    drawLightsInWater(g) {
        const c = this.config, K = this.roomKeep, L = this.L, R = L.R;
        if (!(this.windowLightsOn || this.treeOn)) return;
        const put = (list, cols) => {
            for (const b of list) {
                const x = L.cx - 1.25 * (b.x - L.cx), y = L.cy - 1.25 * (b.y - (L.cy - R * 0.25));
                if (Math.hypot(x - L.cx, y - L.cy) > R * 0.95) continue;
                const col = cols[b.i % cols.length], k = Math.max(0, this.bright(b.i, b.u ?? 0, c.twinkle)), s = this.bulbGlow(col), r = R * 0.1;
                g.globalAlpha = 0.28 * k; g.drawImage(s, x - r, y - r, r * 2, r * 2);
            }
        };
        g.globalCompositeOperation = 'lighter';
        if (this.windowLightsOn) put(K.bulbs, this.lightCols(c.windowLights));
        if (this.treeOn) put(K.treeBulbs, this.lightCols(c.deskTreeLights));
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }

    drawReflection(g) {
        const L = this.L, R = L.R, B = this.baseArt, w = this.wob, h = Math.min(L.H - L.foot, R * 1.4);
        if (h < 4) return;
        g.save();
        g.beginPath(); g.rect(0, L.foot, L.W, h); g.clip();
        g.translate(L.base.x + w.x, L.foot); g.rotate(-w.a); g.scale(1, -0.9); g.translate(-L.base.x, -L.foot);
        g.globalAlpha = 0.24;
        this.put(g, B.front, B.x, B.y);
        g.save(); g.beginPath(); g.arc(L.cx, L.cy, R, 0, Math.PI * 2); g.clip(); g.drawImage(this.inner, L.cx - R, L.cy - R, R * 2, R * 2); g.restore();
        g.globalAlpha = 1;
        g.restore();
        const gr = g.createLinearGradient(0, L.foot, 0, L.foot + h); gr.addColorStop(0, 'rgba(0,0,0,0.15)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = gr; g.fillRect(0, L.foot, L.W, h);
    }

    // ---- Redesigned Cat Rendering (3 cozy poses, articulated paw, painterly eyes) -------------
    drawCat(g) {
        const A = this.catArt, c = this.catState, L = this.L, h = L.cat.h, x0 = L.cat.x, y0 = L.cat.y, s = A.s, t = this.time, puff = A.puff;
        // When slipping behind the globe to peek, smoothly step off the sill!
        const vis = Math.max(0, 1 - c.peek * 1.45);
        if (vis <= 0.01) return;

        g.save();
        g.globalAlpha = vis;
        const slideX = -s * c.peek * h * 0.22;
        const X = x => x0 + slideX + x * h, Y = y => y0 - y * h;
        const breathe = 1 + 0.014 * Math.sin(t * (c.state === 'sleep' ? 1.3 : 2.1));
        const pose = (c.state === 'tap' || c.state === 'bat' || c.paw > 0.02) ? 'sit' : (c.pose || 'sit');

        // Live pose-matched ground shadow under the cat (moves & fades smoothly when it peeks behind the globe!)
        g.save();
        g.globalCompositeOperation = 'multiply';
        const shRx = h * (pose === 'sit' ? 0.34 : 0.39), shRy = h * 0.068, shX = x0 + slideX - s * h * 0.03, shY = y0 + h * 0.012;
        const sg = g.createRadialGradient(shX, shY, 0, shX, shY, shRx);
        sg.addColorStop(0, `rgba(18,12,24,${0.72 * vis})`); sg.addColorStop(0.65, `rgba(22,16,28,${0.32 * vis})`); sg.addColorStop(1, 'rgba(22,16,28,0)');
        g.translate(shX, shY); g.scale(1, shRy / shRx); g.translate(-shX, -shY);
        g.fillStyle = sg; g.fillRect(shX - shRx, shY - shRx, shRx * 2, shRx * 2);
        g.restore();

        // Tail wrapping naturally behind haunch and curling around the paws
        const sway = Math.sin(c.tail * 1.7) * (c.state === 'watch' ? 0.07 : 0.03) + (c.state === 'tap' || c.state === 'bat' ? 0.05 * Math.sin(t * 14) : 0);
        const lift = pose === 'curl' ? -0.01 : (c.state === 'watch' ? 0.045 + 0.025 * Math.sin(c.tail * 2.3) : 0.01);
        const tail = SnowGlobeLogic.tailLine(s, puff, sway, lift);
        if (pose !== 'curl') this.drawTail(g, tail.pts, 0, X, Y, h);

        // Pose-specific body sprite (seated S-curve, cozy loaf, or curled donut!)
        const B = pose === 'curl' ? A.curl : pose === 'loaf' ? A.loaf : A.body;
        const bw = B.canvas.width / this.ps, bh = B.canvas.height / this.ps;
        g.save(); g.translate(X(0), Y(0)); g.scale(1, breathe); g.drawImage(B.canvas, -B.ax, -B.ay, bw, bh); g.restore();

        // Articulated bent paw only lifts when tapping/batting/grooming (in seated pose!)
        const groom = (pose === 'sit' && c.state === 'groom') ? 0.55 + 0.1 * Math.sin(t * 6) : 0;
        const paw = Math.max(c.paw, groom);
        if (paw > 0.01) {
            const Lg = A.leg, sh = A.shoulder, lw = Lg.canvas.width / this.ps, lh = Lg.canvas.height / this.ps;
            g.save();
            g.translate(X(sh.x), Y(sh.y * breathe));
            g.rotate(-s * paw * (c.state === 'bat' ? 1.55 : 1.25));
            g.drawImage(Lg.canvas, -Lg.ax, -Lg.ay, lw, lh);
            g.restore();
        }
        // Tail foreground sweep
        this.drawTail(g, tail.pts, pose === 'curl' ? Math.round(tail.pts.length * 0.45) : tail.front, X, Y, h);

        // Sculpted head positioned naturally for the current pose!
        const sleep = c.sleep, look = c.head, H = A.head, hw = H.canvas.width / this.ps, hh = H.canvas.height / this.ps;
        const anchor = pose === 'curl' ? A.curlHeadAt : pose === 'loaf' ? A.loafHeadAt : A.headAt;
        const hx = X(anchor.x + s * look * 0.016);
        const hy = Y(anchor.y * breathe - 0.04 * sleep - 0.03 * groom + 0.005 * Math.sin(t * 2.1));
        const earTwitch = c.ear * 0.05 * Math.sin(t * 26);
        const tilt = s * (look * 0.11 - 0.14 * sleep + 0.22 * groom) + 0.05 * Math.sin(t * 0.7) * (c.state === 'sit' ? 1 : 0) + earTwitch;
        g.save(); g.translate(hx, hy); g.rotate(tilt);
        g.drawImage(H.canvas, -H.ax, -H.ay, hw, hh);

        // Painterly shaded eyes (soft iris gradient, dark limbal ring, warm candle catchlight!)
        const open = Math.max(0, Math.min(1.25, c.eyes)), ex = s * (0.025 + look * 0.018), er = 0.031 * h;
        for (const e of [-1, 1]) {
            const x = (e * 0.058 + ex) * h, y = -0.018 * h;
            if (open < 0.14) {
                g.strokeStyle = 'rgba(26,20,24,0.82)'; g.lineWidth = Math.max(1.1, h * 0.006); g.lineCap = 'round';
                g.beginPath(); g.arc(x, y - er * 0.28, er * 0.85, 0.32, Math.PI - 0.32); g.stroke();
                continue;
            }
            const ry = er * 0.76 * Math.min(1.06, open);
            g.save();
            g.beginPath(); g.ellipse(x, y, er, ry, e * -0.1, 0, Math.PI * 2); g.clip();
            const ig = g.createRadialGradient(x - er * 0.15, y - er * 0.18, er * 0.08, x, y, er);
            ig.addColorStop(0, `rgb(${Math.min(255, A.eyes[0] + 42)},${Math.min(255, A.eyes[1] + 42)},${Math.min(255, A.eyes[2] + 28)})`);
            ig.addColorStop(0.72, `rgb(${A.eyes[0]},${A.eyes[1]},${A.eyes[2]})`);
            ig.addColorStop(1, `rgb(${A.eyes[0] * 0.44 | 0},${A.eyes[1] * 0.44 | 0},${A.eyes[2] * 0.44 | 0})`);
            g.fillStyle = ig; g.fillRect(x - er, y - er, er * 2, er * 2);
            // Pupil: narrow feline slit at rest, wide round saucer while watching flying snow!
            const pr = er * (open > 1.05 ? 0.62 : 0.25);
            g.fillStyle = '#0d0a10';
            g.beginPath(); g.ellipse(x + s * look * er * 0.22, y, pr, er * 0.72, 0, 0, Math.PI * 2); g.fill();
            // Dual catchlights: cool window highlight + warm amber candle glint!
            g.fillStyle = 'rgba(255,252,246,0.9)'; g.beginPath(); g.arc(x - er * 0.28, y - er * 0.28, er * 0.19, 0, Math.PI * 2); g.fill();
            g.fillStyle = 'rgba(255,210,136,0.65)'; g.beginPath(); g.arc(x + s * er * 0.28, y + er * 0.18, er * 0.11, 0, Math.PI * 2); g.fill();
            g.restore();
            // Soft upper lash-line shading for feline warmth
            g.strokeStyle = 'rgba(22,16,20,0.68)'; g.lineWidth = Math.max(1, h * 0.0055); g.lineCap = 'round';
            g.beginPath(); g.ellipse(x, y, er * 1.02, ry * 1.02, e * -0.1, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
        }
        // Delicate curved whiskers with gentle alpha (never harsh white wires!)
        g.strokeStyle = 'rgba(244,238,228,0.48)'; g.lineWidth = Math.max(0.6, h * 0.0022); g.lineCap = 'round';
        for (const e of [-1, 1]) for (const d of [-0.01, 0.004, 0.018]) {
            g.beginPath(); g.moveTo((s * 0.025 + e * 0.042) * h, (0.045 + d * 0.25) * h);
            g.quadraticCurveTo((s * 0.025 + e * 0.12) * h, (0.042 + d * 0.8) * h, (s * 0.025 + e * 0.19) * h, (0.062 + d * 1.4) * h);
            g.stroke();
        }
        if (A.C.grin) { g.strokeStyle = 'rgba(235,226,210,0.62)'; g.lineWidth = Math.max(0.9, h * 0.0045); g.beginPath(); g.arc(s * 0.028 * h, 0.062 * h, 0.034 * h, 0.3, Math.PI - 0.3); g.stroke(); }
        if (this.festive) {
            const hx0 = s * 0.005 * h, hy0 = -0.105 * h;
            g.fillStyle = '#c4262e'; g.beginPath(); g.moveTo(hx0 - 0.088 * h, hy0); g.quadraticCurveTo(hx0 + s * 0.01 * h, hy0 - 0.2 * h, hx0 + s * 0.14 * h, hy0 - 0.125 * h); g.lineTo(hx0 + 0.088 * h, hy0); g.closePath(); g.fill();
            g.fillStyle = '#f4f0ea'; g.beginPath(); g.ellipse(hx0, hy0, 0.102 * h, 0.026 * h, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(hx0 + s * 0.14 * h, hy0 - 0.125 * h, 0.023 * h, 0, Math.PI * 2); g.fill();
        }
        g.restore();

        if (c.sleep > 0.5) for (let i = 0; i < 3; i++) { const u = (t * 0.25 + i / 3) % 1; g.globalAlpha = Math.sin(u * Math.PI) * 0.8 * vis; g.fillStyle = '#e8ecf8'; g.font = `italic ${Math.round(h * (0.06 + u * 0.05))}px Georgia, serif`; g.fillText('z', hx - s * h * (0.12 + u * 0.12), hy - h * (0.12 + u * 0.22)); }
        if (c.purr > 0.3) { g.strokeStyle = `rgba(255,230,200,${0.5 * c.purr * vis})`; g.lineWidth = Math.max(1, h * 0.005); for (let i = 0; i < 3; i++) { const r = h * (0.05 + ((t * 0.8 + i / 3) % 1) * 0.08); g.beginPath(); g.arc(X(s * 0.08), Y(pose === 'sit' ? 0.5 : 0.28), r, -0.6, 0.6); g.stroke(); g.beginPath(); g.arc(X(s * 0.08), Y(pose === 'sit' ? 0.5 : 0.28), r, Math.PI - 0.6, Math.PI + 0.6); g.stroke(); } }
        g.restore();
    }

    drawTail(g, pts, i0, X, Y, h) {
        const A = this.catArt, P = A.P, n = pts.length - 1, left = [], right = [];
        for (let i = i0; i <= n; i++) {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), l = Math.hypot(dx, dy) || 1, r = pts[i][2] * h;
            const x = X(pts[i][0]), y = Y(pts[i][1]);
            left.push([x - dy / l * r, y + dx / l * r]); right.push([x + dy / l * r, y - dx / l * r]);
        }
        const tip = pts[n], tx = X(tip[0]), ty = Y(tip[1]), tr = tip[2] * h;
        const path = new Path2D();
        path.moveTo(left[0][0], left[0][1]);
        for (const q of left) path.lineTo(q[0], q[1]);
        for (let i = right.length - 1; i >= 0; i--) path.lineTo(right[i][0], right[i][1]);
        path.closePath();
        const cap = new Path2D(); cap.arc(tx, ty, tr, 0, Math.PI * 2);
        const col = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
        g.fillStyle = col(P.base); g.fill(path); g.fill(cap);
        g.save(); g.clip(path); g.lineCap = 'round';
        const line = (off, w, style) => { g.strokeStyle = style; g.lineWidth = w; g.beginPath(); for (let i = i0; i <= n; i++) { const p = pts[i], x = X(p[0]), y = Y(p[1]) + off * p[2] * h; i === i0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); };
        line(0.8, h * 0.035, 'rgba(10,8,18,0.34)');
        line(-0.6, h * 0.02, `rgba(${P.light[0]},${P.light[1]},${P.light[2]},0.5)`);
        const band = P.stripe || (P.mottle && P.mottle[0]) || P.patches, cols = [P.base, P.light, P.base, band || P.base];
        for (let i = i0 + 1; i < n; i++) {
            const a = pts[i - 1], b = pts[i + 1], dx = X(b[0]) - X(a[0]), dy = Y(b[1]) - Y(a[1]), l = Math.hypot(dx, dy) || 1, r = pts[i][2] * h, x = X(pts[i][0]), y = Y(pts[i][1]);
            for (let k = 0; k < 3; k++) {
                const q = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453, f = q - Math.floor(q), off = (f - 0.5) * 1.6 * r;
                const stripe = band && (P.stripe ? i % 3 === 0 : f > 0.6);
                g.strokeStyle = col(stripe ? band : cols[(i + k) % 3]); g.globalAlpha = stripe ? 0.55 : 0.38; g.lineWidth = r * (stripe ? 0.6 : 0.45);
                g.beginPath(); g.moveTo(x - dy / l * off - dx / l * r * 1.0, y + dx / l * off - dy / l * r * 1.0); g.lineTo(x - dy / l * off + dx / l * r * 1.4, y + dx / l * off + dy / l * r * 1.4); g.stroke();
            }
        }
        g.globalAlpha = 1;
        g.restore();
        if (P.white && P.bib) { g.fillStyle = col(P.white); g.beginPath(); g.arc(tx, ty, tr * 1.15, 0, Math.PI * 2); g.fill(); }
        const fl = A.C.fluff || 0;
        g.strokeStyle = `rgba(${P.base[0]},${P.base[1]},${P.base[2]},0.7)`; g.lineWidth = h * (0.006 + 0.006 * fl); g.lineJoin = 'round'; g.stroke(path);
    }

    // ---- Test hooks ---------------------------------------------------------------------------
    centres() { const L = this.L; return { globe: { x: L.cx, y: L.cy, r: L.R }, base: { x: L.base.x, y: (L.base.top + L.foot) / 2 }, cat: this.catArt ? { x: L.cat.x, y: L.cat.y - L.cat.h * 0.38 } : null }; }
    debugState() {
        const sim = this.sim, cover = SnowGlobeLogic.cover(sim, this.placed || []);
        return {
            scene: this.scene, cat: this.catArt ? this.catId : null, catState: this.catState.state, catPose: this.catState.pose, catPeek: +this.catState.peek.toFixed(3),
            festive: this.festive, loose: SnowGlobeLogic.count(sim), flakes: sim.flakes.length, flakeKind: this.resolvedFlakes(),
            ground: +cover.ground.toFixed(3), roofs: cover.on.filter(Boolean).length, calm: !!this.calm, calmFor: +sim.calmFor.toFixed(2), stir: +SnowGlobeLogic.stir(sim).toFixed(3),
            bubble: { x: +this.bubble.x.toFixed(3), sats: this.bubble.sats.length },
            music: { wind: +this.music.wind.toFixed(3), omega: +this.music.omega.toFixed(3), theta: +this.music.theta.toFixed(3), tempo: +this.music.tempo.toFixed(3), played: this.music.played, tune: this.tune || null },
            black: !!this.black, mood: this.config.mood, bulbs: this.windowLightsOn ? this.roomKeep.bulbs.length : 0, treeBulbs: this.treeOn ? this.roomKeep.treeBulbs.length : 0, models: this.models.filter(Boolean).length, smoke: this.smoke.length,
            wobble: +this.wob.a.toFixed(4), painted: +this.painted().toFixed(3), notes: this.notes.length, outside: this.outside.length, ps: this.ps, stats: { ...this.stats },
        };
    }
}
