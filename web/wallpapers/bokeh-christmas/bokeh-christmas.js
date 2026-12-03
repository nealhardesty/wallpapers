// Bokeh Christmas (SPEC §10.47). Christmas lights, and nothing else, all
// out of focus: soft discs of colour on a dark night. But there really is a
// picture: each seed builds a hidden scene in metres (a porch hung with
// icicle lights, a tree in the yard, a street of festoons, the neighbours'
// houses through a window, a mantel), and it is photographed through a thin
// lens focused just in front of the camera, so every bulb is a disc the
// size its distance makes it. The eye finds rows and curves and near and
// far, and never the thing itself. Every few minutes the focus creeps
// toward the lights ("Almost"), close enough to tease, and backs off. It
// never resolves: no disc is ever smaller than a floor.
//
// Drag to sway the camera (near lights move more than far ones); tap to
// pull the focus a little toward that light.
//
// One canvas: a baked background (the night, a vague dark shape of the
// place, the lights' haze), then every disc from baked sprites
// (bokeh-optics.js) added with 'lighter', then snow or rain on the glass
// in front, out of focus too. The pure parts are bokeh-logic.js.

const BOKEH_FOCAL = 0.05;        // a 50 mm lens
const BOKEH_FNUMBER = 0.7;       // wide open, at blur 1 (a very fast fifty)
const BOKEH_REST = 2;            // where it's focused at rest, m, unless the scene says (on nothing: between us and the lights)
const BOKEH_FLOOR = 0.016;       // the smallest disc, as a share of the screen's diagonal

class BokehChristmasAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.lights = [];
        this.fore = [];
        this.t = 0;              // animation time (dt clamped)
        this.clock = 0;          // schedule time (real elapsed)
        this.seed = Math.floor(Math.random() * 1e9);
        this.patternIndex = 0;
        this.drag = { x: 0, y: 0, active: false };
        this.scroll = 0.5;
        this.tap = null;
        this.trans = null;
        this.foreFade = 1;
        this.stats = { frames: 0, drawn: 0, scenes: 0, rebakes: 0, minR: Infinity };
    }

    density() { return (this.quality || this.host.quality)?.density ?? 1; }
    wants(name) { return (this.quality || this.host.quality)?.effects?.includes(name) ?? true; }

    // ---- Lifecycle --------------------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        this.canvas = document.createElement('canvas');
        Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');
        this.grainPattern = null;
        this.checkOccasion(true);
        this.resize();
        this.seedForeground();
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
        this.canvas.remove();
        this.canvas = this.ctx = null;
    }

    listen() {
        const on = (target, type, fn) => { target.addEventListener(type, fn); this.listeners.push(() => target.removeEventListener(type, fn)); };
        on(window, 'resize', () => this.resize());
        if (this.host.params.thumb) return;
        on(document, 'pointerdown', e => { this.pointerType = e.pointerType; });
        const ok = () => this.config.touch || this.pointerType === 'mouse';
        this.listeners.push(this.host.gestures({
            tap: (x, y) => { if (ok()) this.tapAt(x, y); },
            start: (x, y) => { if (ok()) this.drag = { ...this.drag, active: true, lx: x, ly: y }; },
            move: (x, y) => {
                if (!this.drag.active) return;
                this.drag.x += x - this.drag.lx; this.drag.y += y - this.drag.ly;
                this.drag.lx = x; this.drag.ly = y;
                this.wake();
            },
            end: () => { this.drag.active = false; this.wake(); },
        }));
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        if (changed(['scene', 'lights'])) this.buildScene();
        else if (changed(['palette', 'myColors', 'warmth'])) this.bakeBackground();
        if (changed(['aperture', 'bladeRotation', 'fringe', 'onion', 'bubble'])) this.makeBaker();
        if (changed(['blur'])) this.crowd();
        if (changed(['foreground', 'foregroundAmount'])) this.seedForeground();
        if (changed(['almostMinutes'])) this.clock = 0;
        this.wake();
    }

    onQuality(quality) { this.quality = quality; this.wake(); }     // lights and the foreground follow it gradually, in the frame
    onScroll(x) { this.scroll = x; this.wake(); }
    wake() { this.host.idleUntil(0); }

    // ---- The calendar ------------------------------------------------------------------------

    checkOccasion(first) {
        const next = this.config.festive ? BokehLogic.occasion(this.host.now()) : null;
        const was = this.occasion?.name || null, now = next?.name || null;
        this.occasion = next;
        if (first || was === now) return;
        // A change of night: colours and perhaps the aperture's shape.
        this.makeBaker();
        this.bakeBackground();
        if (now === 'new-year') this.seedForeground();
        if (now === 'silent-night' || now === 'new-year') this.host.toast?.(now === 'new-year' ? '🥂 Happy New Year' : '🕯️ Silent night');
    }
    colours() { return BokehLogic.colours(this.config, this.occasion?.name); }
    aperture() {
        // Christmas Eve's evening and Christmas Day: the round lens dresses up in stars.
        if (this.config.aperture === 'round' && this.occasion && ['christmas', 'silent-night'].includes(this.occasion.name)) return 'star';
        return this.config.aperture;
    }
    pattern() {
        const o = this.occasion?.name;
        if (o === 'silent-night') return 'slow-fade';
        if (o === 'new-year') return 'sparkle';
        const p = this.config.pattern;
        if (this.host.reducedMotion && (p === 'chase' || p === 'sparkle')) return 'glow';
        return p;
    }

    // ---- Layout -------------------------------------------------------------------------------

    resize() {
        if (!this.canvas) return;
        const dpr = this.dpr = window.devicePixelRatio || 1;
        const W = this.W = innerWidth, H = this.H = innerHeight;
        this.canvas.width = Math.round(W * dpr);
        this.canvas.height = Math.round(H * dpr);
        this.diag = Math.hypot(W, H);
        this.fpx = BokehOptics.focalPx(BOKEH_FOCAL, W, H);
        this.floor = BOKEH_FLOOR * this.diag;
        if (!this.baker || this.baker.dpr !== dpr) this.makeBaker();
        this.buildScene(true);
        this.wake();
    }

    rest() { return this.scene?.rest || BOKEH_REST; }
    lens(focus = this.focus ?? this.rest()) {
        return { focus, focal: BOKEH_FOCAL, fnumber: BOKEH_FNUMBER / Math.max(0.2, this.config.blur) };
    }

    makeBaker() {
        const c = this.config;
        this.baker = new BokehOptics.Baker({ shape: this.aperture(), rotation: c.bladeRotation * Math.PI / 180, bubble: c.bubble, onion: c.onion, fringe: c.fringe });
        this.baker.dpr = this.dpr;
        this.stats.rebakes++;
    }

    // The hidden scene: the same seed gives the same place, refitted to the
    // screen's shape. keep: a resize, so the lights keep their warmth.
    buildScene(keep) {
        const c = this.config, area = Math.sqrt(this.W * this.H) / Math.sqrt(1280 * 800);
        const count = Math.round(170 * c.lights * (['star', 'snowflake', 'tree'].includes(c.aperture) ? 0.7 : 1) * Math.max(0.6, Math.min(1.5, area)));
        const old = keep ? this.lights : null;
        this.scene = BokehLogic.scene(this.seed, { aspect: this.W / this.H, kind: c.scene === 'any' ? null : c.scene, count, focal: BOKEH_FOCAL });
        this.lights = this.scene.lights;
        const d = this.density();
        for (const [i, l] of this.lights.entries()) {
            l.f = old?.[i]?.f ?? 1;
            l.vis = l.rank < d ? 1 : 0;
            l.base = l.base ?? l.gain;
        }
        this.crowd();
        this.stats.scenes++;
        this.bakeBackground();
    }

    // Where many discs pile on one another, light adding up would clip to a
    // white blot (a sensor does; a photographer exposes for it). Each light
    // is dimmed by how many others its disc covers at rest.
    crowd() {
        const lens = this.lens(this.rest()), W = this.W, H = this.H, cx = W / 2, cy = H / 2;
        const pts = this.lights.map(l => ({ x: cx + this.fpx * l.x / l.z, y: cy - this.fpx * l.y / l.z, r: BokehOptics.discRadius(l.z, lens, W, H, this.floor) }));
        for (let i = 0; i < pts.length; i++) {
            let n = 0;
            const p = pts[i];
            for (let j = 0; j < pts.length; j++) {
                if (i === j) continue;
                const q = pts[j], d = Math.hypot(p.x - q.x, p.y - q.y), reach = (p.r + q.r) * 0.85;
                if (d < reach) n += 1 - d / reach;
            }
            this.lights[i].gain = this.lights[i].base * Math.min(1, 2.2 / (1 + 0.45 * n));
        }
    }

    // ---- The background ------------------------------------------------------------------------

    // The night behind the lights, painted once per scene and size: a deep
    // blue going warm toward the foot, a vague dark shape of the place (as a
    // photo has: a roofline, a wall, a mantel), the lights' own haze, a
    // vignette, and a whisper of grain so the dark never bands.
    bakeBackground() {
        if (!this.canvas) return;
        const W = this.W, H = this.H, dpr = this.dpr, c = this.config, warmth = c.warmth;
        const q = 0.25, sw = Math.max(8, Math.ceil(W * q)), sh = Math.max(8, Math.ceil(H * q));
        const mk = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };
        const rgb = BokehOptics.rgb, mix = BokehOptics.mix, css = (v, a = 1) => `rgba(${v[0]},${v[1]},${v[2]},${a})`;
        const sharp = mk(sw, sh), s = sharp.getContext('2d');
        s.scale(q, q);
        const top = [5, 8, 20], low = mix([9, 11, 22], [34, 20, 12], warmth);
        const g = s.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, css(top)); g.addColorStop(0.55, css(mix(top, low, 0.45))); g.addColorStop(1, css(low));
        s.fillStyle = g; s.fillRect(0, 0, W, H);
        const kind = this.scene?.kind;
        const shade = (a, warm = 0) => css(mix([2, 3, 8], [40, 24, 14], warm), a);
        if (kind === 'porch' || kind === 'houses') {
            s.fillStyle = shade(0.55); s.fillRect(0, 0, W, H * 0.16);                              // the porch roof, overhead
            s.fillStyle = shade(0.4); for (const u of [0.08, 0.5, 0.92]) s.fillRect(W * u - W * 0.02, H * 0.15, W * 0.04, H);
        } else if (kind === 'street') {
            s.fillStyle = css(mix([14, 12, 16], [44, 30, 20], warmth), 0.8);
            s.fillRect(0, H * 0.1, W * 0.2, H); s.fillRect(W * 0.8, H * 0.14, W * 0.2, H);         // the buildings either side
            s.fillStyle = shade(0.3, 0.2); s.fillRect(0, H * 0.82, W, H * 0.18);                    // the street
        } else if (kind === 'window') {
            s.fillStyle = css(mix([18, 13, 12], [48, 30, 20], warmth), 0.9);                        // the room's wall round the glass
            s.fillRect(0, 0, W, H * 0.06); s.fillRect(0, H * 0.92, W, H); s.fillRect(0, 0, W * 0.05, H); s.fillRect(W * 0.95, 0, W, H);
        } else if (kind === 'mantel') {
            s.fillStyle = css(mix([9, 7, 8], [30, 18, 11], warmth), 0.9); s.fillRect(0, 0, W, H);       // a warm room, in the dark
            s.fillStyle = shade(0.6, 0.3); s.fillRect(0, H * 0.62, W, H * 0.06);                    // the shelf
            const fire = s.createRadialGradient(W * 0.5, H, 0, W * 0.5, H, H * 0.45);
            fire.addColorStop(0, `rgba(255,120,40,${0.08 + 0.12 * warmth})`); fire.addColorStop(1, 'rgba(255,120,40,0)');
            s.fillStyle = fire; s.fillRect(0, 0, W, H);
        } else {
            s.fillStyle = shade(0.35); s.fillRect(0, H * 0.84, W, H * 0.16);                        // the ground
        }
        // The lights' haze: where many are, the night glows their colour.
        const colours = this.colours(), cx = W / 2, cy = H / 2;
        s.globalCompositeOperation = 'lighter';
        for (const l of this.lights) {
            if (!l.vis && l.rank > 0.6) continue;
            const x = cx + this.fpx * l.x / l.z, y = cy - this.fpx * l.y / l.z;
            if (x < -W * 0.2 || x > W * 1.2 || y < -H * 0.2 || y > H * 1.2) continue;
            const col = rgb(this.colourOf(l, colours)), r = this.diag * (0.05 + 0.4 / (1 + l.z));
            const h = s.createRadialGradient(x, y, 0, x, y, r);
            h.addColorStop(0, css(col, 0.03 * (l.gain || 1))); h.addColorStop(1, css(col, 0));
            s.fillStyle = h; s.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
        s.globalCompositeOperation = 'source-over';
        // Up to full size, blurred: nothing in the background is in focus either.
        const bg = this.bg = this.bg || document.createElement('canvas');
        bg.width = this.canvas.width; bg.height = this.canvas.height;
        const b = bg.getContext('2d');
        b.filter = `blur(${Math.round(Math.min(60, 0.02 * this.diag) * dpr)}px)`;
        b.drawImage(sharp, -0.06 * bg.width, -0.06 * bg.height, bg.width * 1.12, bg.height * 1.12);
        b.filter = 'none';
        const v = b.createRadialGradient(bg.width / 2, bg.height / 2, Math.min(bg.width, bg.height) * 0.3, bg.width / 2, bg.height / 2, Math.hypot(bg.width, bg.height) / 2);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
        b.fillStyle = v; b.fillRect(0, 0, bg.width, bg.height);
        b.globalCompositeOperation = 'lighter';
        b.fillStyle = b.createPattern(this.grain(), 'repeat');
        b.fillRect(0, 0, bg.width, bg.height);
        b.globalCompositeOperation = 'source-over';
        this.bgDirty = true;
    }

    // A tile of faint grain, made once.
    grain() {
        if (this.grainTile) return this.grainTile;
        const n = 128, c = document.createElement('canvas');
        c.width = c.height = n;
        const g = c.getContext('2d'), img = g.createImageData(n, n), random = WP.seededRandom(1225);
        for (let i = 0; i < img.data.length; i += 4) { const v = Math.floor(random() * random() * 9); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
        g.putImageData(img, 0, 0);
        return (this.grainTile = c);
    }

    colourOf(l, colours) {
        if (l.colour === -1) return this.occasion?.name === 'new-year' ? '#fff4d8' : BokehLogic.STAR;
        if (l.colour === -2) return BokehLogic.CANDLE;
        return colours[((l.colour % colours.length) + colours.length) % colours.length];
    }

    // ---- The foreground: snow, or rain on the glass, out of focus too ---------------------------

    seedForeground() {
        this.fore = [];
        if (!this.W) return;
        const want = this.foreWant();
        for (let i = 0; i < want; i++) this.fore.push(this.particle(true));
    }
    foreKind() { return this.occasion?.name === 'new-year' ? 'bubbles' : this.config.foreground; }
    foreWant() {
        const k = this.foreKind();
        if (k === 'none' || this.host.reducedMotion && k !== 'drops') return 0;
        const base = k === 'bubbles' ? 40 : k === 'drops' ? 18 : 22;
        return Math.round(base * (k === 'bubbles' ? 1 : this.config.foregroundAmount) * this.density() * Math.sqrt(this.W * this.H / (1280 * 800)));
    }
    particle(anywhere) {
        const k = this.foreKind(), W = this.W, H = this.H, R = Math.random;
        if (k === 'drops') {
            const colours = this.colours();
            return { kind: k, x: R() * W, y: R() * H, z: 0.26 + R() * 0.14, vy: 0, slide: 20 + R() * 120, colour: colours[Math.floor(R() * colours.length)], a: 0.06 + R() * 0.07, born: anywhere ? 1 : 0 };
        }
        if (k === 'bubbles') return { kind: k, x: R() * W, y: anywhere ? R() * H : H + 60, z: 0.3 + R() * 0.3, vy: -(30 + R() * 50), w: 1 + R() * 2, p: R() * 6, colour: R() < 0.5 ? '#ffc860' : '#ffe8b8', a: 0.22 + R() * 0.16, born: 1 };
        const z = 0.24 + R() * 0.3;
        return { kind: 'snow', x: R() * W, y: anywhere ? R() * H : -0.2 * H, z, vy: (10 + R() * 9) / z * (H / 900), w: 0.3 + R() * 0.6, p: R() * 6, sway: (10 + R() * 22) / z * 0.12, colour: R() < 0.7 ? '#dfe8f8' : '#fff0dc', a: 0.035 + R() * 0.05, born: 1 };
    }

    stepForeground(dt) {
        const want = this.foreWant(), W = this.W, H = this.H;
        // Density follows gently: extra flakes leave by falling out, new ones come in from above.
        if (this.fore.length < want && Math.random() < dt * 4) this.fore.push(this.particle(false));
        for (const f of this.fore) {
            f.born = Math.min(1, f.born + dt / 2);
            if (f.kind === 'drops') {
                // A drop on the glass sits, then now and then runs down it.
                if (!f.vy && Math.random() < dt / 40) f.vy = f.slide;
                f.y += f.vy * dt;
            } else {
                f.y += f.vy * dt;
                f.x += Math.sin(this.t * f.w + f.p) * (f.sway || 8) * dt;
            }
        }
        const r = this.diag * 0.2;
        const out = f => f.y > H + r || f.y < -r * 2 || f.x < -r || f.x > W + r;
        for (let i = this.fore.length - 1; i >= 0; i--) {
            if (!out(this.fore[i])) continue;
            if (this.fore.length > want) this.fore.splice(i, 1);
            else this.fore[i] = this.particle(false);
        }
        if (this.fore.length > want && Math.random() < dt) {
            const drop = this.fore.find(f => f.kind === 'drops' && !f.vy);
            if (drop) drop.vy = drop.slide;
        }
    }

    // ---- Focus ----------------------------------------------------------------------------------

    // Where the focus is now: at rest just past the lens; pulled toward the
    // lights by Almost or a tap; never so far that anything resolves.
    focusNow() {
        const sc = this.scene, period = this.config.almostMinutes * 60;
        let k = 0, target = sc.median;
        if (this.config.almost && period > 0 && !this.host.params.thumb) k = BokehLogic.almost(this.clock, period);
        if (this.rack !== undefined && this.rack !== null) {
            const u = this.clock - this.rack;
            if (u >= BokehLogic.PULL) this.rack = null;
            else k = Math.max(k, BokehLogic.pull(u));
        }
        if (this.tap) {
            const u = this.clock - this.tap.at, tk = u < 1.6 ? u / 1.6 : u < 6 ? 1 : 1 - (u - 6) / 3.5;
            if (tk <= 0) this.tap = null;
            else if (tk * 0.6 > k) { k = 0.6 * tk * tk * (3 - 2 * tk); target = this.tap.depth; }
        }
        this.almostK = k;
        const rest = this.rest();
        return BokehLogic.focusAt(rest, Math.max(rest * 1.2, target), k);
    }

    tapAt(x, y) {
        // The light whose disc is under the finger (the nearest, if none).
        let best = null, bd = Infinity;
        for (const l of this.lights) {
            if (!l.vis || l.sx === undefined) continue;
            const d = Math.hypot(l.sx - x, l.sy - y) / Math.max(1, l.r);
            if (d < bd) { bd = d; best = l; }
        }
        if (!best) return;
        this.tap = { depth: best.z, at: this.clock };
        this.wake();
    }

    // ---- Keys -----------------------------------------------------------------------------------

    newScene() {
        if (this.trans) return;
        this.trans = { t: 0, swapped: false };
        this.wake();
        return '✨ Somewhere else';
    }
    nextPattern() {
        const keys = Object.keys(BokehLogic.PATTERNS);
        this.config = { ...this.config, pattern: keys[(keys.indexOf(this.config.pattern) + 1) % keys.length] };
        WP.settings.save(this.config);
        this.wake();
        return BokehLogic.PATTERNS[this.config.pattern];
    }
    nextPalette() {
        const keys = [...BokehLogic.PICKABLE, 'custom'];
        this.config = { ...this.config, palette: keys[(keys.indexOf(this.config.palette) + 1) % keys.length] };
        WP.settings.save(this.config);
        this.bakeBackground();
        this.seedForeground();
        this.wake();
        return this.config.palette === 'custom' ? '🎨 My colours' : BokehLogic.PALETTES[this.config.palette].name;
    }
    nextAperture() {
        const shapes = BokehOptics.SHAPES;
        this.config = { ...this.config, aperture: shapes[(shapes.indexOf(this.config.aperture) + 1) % shapes.length] };
        WP.settings.save(this.config);
        this.makeBaker();
        this.wake();
        return BOKEH_APERTURE_NAMES[this.config.aperture];
    }
    rackFocus() {
        this.rack = this.clock;
        this.wake();
        return '🔍 Almost…';
    }

    // ---- The frame loop -------------------------------------------------------------------------

    frame(now) {
        if (!this.running) return;
        const raw = this.lastNow ? Math.max(0, (now - this.lastNow) / 1000) : 0;
        this.lastNow = now;
        const dt = Math.min(0.1, raw);
        this.t += dt * this.config.speed * (this.occasion?.name === 'silent-night' ? 0.5 : 1);
        this.clock += raw;
        this.stats.frames++;
        // The calendar, a few times a second.
        if (!this.occasionAt || this.clock - this.occasionAt > 0.25 || this.clock < this.occasionAt) { this.occasionAt = this.clock; this.checkOccasion(); }
        // A new hidden scene now and then: the focus slides far out, the
        // place changes in the blur, and the focus comes back.
        const every = this.config.sceneMinutes * 60;
        if (every > 0 && !this.trans && !this.host.params.thumb) {
            this.sceneT = (this.sceneT || 0) + raw;
            if (this.sceneT >= every) { this.sceneT = 0; this.newScene(); }
        }
        let tr = 0;
        if (this.trans) {
            this.trans.t += dt;
            const half = 2.2, u = this.trans.t / half;
            if (u >= 1 && !this.trans.swapped) { this.trans.swapped = true; this.seed = Math.floor(Math.random() * 1e9); this.buildScene(); }
            tr = u < 1 ? u : 2 - u;
            tr = tr * tr * (3 - 2 * tr);
            if (u >= 2) { this.trans = null; tr = 0; }
        }
        this.focus = this.focusNow();
        this.foreFade += ((this.wants('foreground') ? 1 : 0) - this.foreFade) * Math.min(1, dt / 1.5);
        if (this.foreFade > 0.01 || this.fore.length) this.stepForeground(dt);
        const busy = this.draw(dt, tr);
        this.baker.pump(this.host.params.thumb ? 50 : 2);
        // Nothing moving: no frames until the next Almost, scene or night.
        if (!busy) {
            const period = this.config.almostMinutes * 60;
            let wait = 60;
            if (this.config.almost && period > 0) wait = Math.min(wait, BokehLogic.almostWait(this.clock, period));
            if (every > 0) wait = Math.min(wait, every - (this.sceneT || 0));
            this.host.idleUntil(Math.max(0, wait * 1000 - (performance.now() - now)));
        }
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    // The camera, held by hand: a slow sway in yaw and pitch, a breath of
    // roll, a little travel (parallax), plus a drag and Android's pages.
    camera(dt) {
        const reduced = this.host.reducedMotion, t = this.clock;
        let a = this.config.drift * (reduced ? 0 : 1) * (this.occasion?.name === 'silent-night' ? 0.5 : 1);
        const n = (f1, f2, f3, p) => 0.55 * Math.sin(t * f1 + p) + 0.3 * Math.sin(t * f2 + p * 2.1) + 0.15 * Math.sin(t * f3 + p * 3.7);
        if (!this.drag.active) { const k = Math.exp(-dt / 0.55); this.drag.x *= k; this.drag.y *= k; if (Math.hypot(this.drag.x, this.drag.y) < 0.3) this.drag.x = this.drag.y = 0; }
        const zRef = this.scene.median;
        return {
            yaw: a * 0.0035 * n(0.11, 0.27, 0.71, 0.3),
            pitch: a * 0.0025 * n(0.09, 0.23, 0.63, 1.7),
            roll: a * 0.0025 * n(0.07, 0.19, 0.41, 4.1),
            tx: a * 0.03 * n(0.06, 0.17, 0.39, 2.9) - this.drag.x * zRef / this.fpx + (this.scroll - 0.5) * 0.8,
            ty: a * 0.015 * n(0.05, 0.13, 0.37, 5.3) + this.drag.y * zRef / this.fpx,
            moving: a > 0 || this.drag.x !== 0 || this.drag.y !== 0,
        };
    }

    // Draw every disc; returns whether anything is still moving.
    draw(dt, tr) {
        const g = this.ctx, dpr = this.dpr, W = this.W, H = this.H, c = this.config;
        const cam = this.camera(dt), lens = this.lens(this.focus);
        const colours = this.colours(), pattern = this.pattern(), occ = this.occasion?.name;
        const cx = W / 2, cy = H / 2, fpx = this.fpx;
        const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
        const floor = this.floor, rRef = floor * 2.2, eye = c.catsEye;
        const grow = 1 + 1.3 * tr, master = c.brightness * (1 - 0.88 * tr);
        const density = this.density();
        const cd = occ === 'countdown' ? BokehLogic.countdownLevel(this.occasion.left) : null;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'copy';
        g.drawImage(this.bg, 0, 0);
        // 'screen': a soft shoulder, so where discs pile up they bloom toward
        // a warm white instead of clipping (a photo's highlights roll off).
        g.globalCompositeOperation = 'screen';
        let unsettled = false, drawn = 0, minR = Infinity;
        for (const l of this.lights) {
            // Density in or out, over a second and a half.
            const want = l.rank < density ? 1 : 0;
            if (l.vis !== want) { l.vis += Math.sign(want - l.vis) * Math.min(Math.abs(want - l.vis), dt / 1.5); unsettled = true; }
            // The controller, then the filament's lag.
            let power;
            if (cd !== null) power = cd;
            else if (l.kind === 'candle') power = BokehLogic.candle(this.t, l);
            else power = BokehLogic.level(BokehLogic.patternFor(pattern, this.t, l.strand), this.t, l);
            if (occ === 'silent-night') power = 0.55 + 0.45 * power;     // breathing, never dark
            l.f = BokehLogic.filament(l.f, power, dt);
            if (Math.abs(l.f - power) > 0.004) unsettled = true;
            if (!l.vis) { l.sx = undefined; continue; }
            // Where it lands, and how big its disc is.
            const z = l.z, px = cx + fpx * ((l.x - cam.tx) / z + cam.yaw), py = cy - fpx * ((l.y - cam.ty) / z - cam.pitch);
            const dx = px - cx, dy = py - cy, x = cx + dx * cr - dy * sr, y = cy + dx * sr + dy * cr;
            const r = BokehOptics.discRadius(z, lens, W, H, floor) * grow;
            l.sx = x; l.sy = y; l.r = r;
            if (x < -r || x > W + r || y < -r || y > H + r) continue;
            if (r < minR) minR = r;
            const a = master * l.gain * l.vis * BokehLogic.glow(l.f) * BokehOptics.energy(r, rRef, 0.9, 0.12) * BokehOptics.falloff(x, y, W, H);
            this.baker.draw(g, this.colourOf(l, colours), x * dpr, y * dpr, r * dpr, a, BokehOptics.side(z, lens.focus), eye > 0 ? BokehOptics.catsEye(x, y, W, H, eye) : null);
            drawn++;
        }
        // The foreground: out of focus in front, so bigger, dimmer, fringed warm.
        const ff = this.foreFade;
        if (ff > 0.01) {
            for (const f of this.fore) {
                const r = BokehOptics.discRadius(f.z, lens, W, H, floor) * grow;
                const x = f.x - fpx * cam.tx / f.z * 0.25, y = f.y + fpx * cam.ty / f.z * 0.25;
                if (x < -r || x > W + r || y < -r || y > H + r) continue;
                const a = master * f.a * ff * f.born * BokehOptics.energy(r, rRef * 2.2, 0.8);
                this.baker.draw(g, f.colour, x * dpr, y * dpr, r * dpr, a, -1, eye > 0 ? BokehOptics.catsEye(x, y, W, H, eye) : null);
            }
        }
        // Grain over everything, as film or a sensor at night has it.
        g.globalAlpha = 0.9;
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = this.grainPattern || (this.grainPattern = g.createPattern(this.grain(), 'repeat'));
        g.fillRect(0, 0, this.canvas.width, this.canvas.height);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        this.stats.drawn = drawn;
        if (drawn) this.stats.minR = Math.min(this.stats.minR, minR);
        this.minR = minR;
        const foreMoving = ff > 0.01 && this.fore.length > 0;
        return BokehLogic.moving(pattern) || cd !== null || this.lights.some(l => l.kind === 'candle' && l.vis) || cam.moving || foreMoving
            || unsettled || this.almostK > 0 || !!this.tap || !!this.rack || !!this.trans || this.baker.queue.size > 0;
    }

    // For tests.
    debugState() {
        const strands = {};
        for (const s of this.scene.strands) strands[s.kind] = (strands[s.kind] || 0) + 1;
        return { kind: this.scene.kind, seed: this.seed, lights: this.lights.length, visible: this.lights.filter(l => l.vis > 0).length, drawn: this.stats.drawn,
            strands, focus: +this.focus.toFixed(3), almostK: +(this.almostK || 0).toFixed(3), floor: +this.floor.toFixed(2), minR: +this.minR.toFixed(2), everMinR: +this.stats.minR.toFixed(2),
            pattern: this.pattern(), palette: this.config.palette, aperture: this.aperture(), occasion: this.occasion?.name || null, fore: this.fore.length, foreKind: this.foreKind(),
            trans: !!this.trans, tap: !!this.tap, sprites: this.baker.sprites.size, queued: this.baker.queue.size, frames: this.stats.frames, scenes: this.stats.scenes };
    }
}

const BOKEH_APERTURE_NAMES = { round: '⚪ Round', hexagon: '⬡ Six blades', octagon: '🛑 Eight blades', snowflake: '❄️ Snowflake', star: '⭐ Star', tree: '🎄 Little tree' };
