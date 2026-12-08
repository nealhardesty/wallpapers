// First Light (SPEC §10.51): the real midnight rolling round the planet. The
// night side of the Earth turns slowly under a camera that keeps the next
// midnight in front; the midnight line runs along the time zones' own jagged
// borders, and as it reaches each zone the zone lights gold, its cities ring
// and champagne-gold sparks rise from them. On New Year's Eve and Day (from
// a day before UTC+14's midnight to half a day after UTC−12's) it is the New
// Year arriving: zones rung in keep a warm afterglow, the ones still waiting
// stay cool, and the corner keeps count of the zones and the people already
// in the new year. The rest of the year the line still sweeps every day, a
// quieter silver midnight, and the corner counts down to the next New Year;
// the Preview setting (or D) plays the New Year sped up, any day.
//
// Cost: the globe is a picture baked pixel by pixel (first-light-globe.js) in
// slices of a few milliseconds, again only when it has turned half a pixel
// (every fifteen seconds or so, live) or a zone has struck; a frame is a few
// copies of it and the sprites. Between celebrations it draws once a second.
// Everything that depends on the time reads host.now().
//
// The close view: the globe much bigger than the screen, its limb a curved
// horizon, seen as from low orbit; the camera follows the midnight from zone
// to zone (FirstLightLogic.follow), and the bake covers only the screen, with
// the land, the lights and the line drawn finer (first-light-globe.js).

const FIRST_LIGHT_LOOKS = { painted: '🖌️ Painted night', enamel: '🏺 Lapis and gold' };
const FIRST_LIGHT_TILTS = { north: 22, level: 4, south: -26 };    // 'auto' follows the people under the midnight meridian
const FIRST_LIGHT_SPEEDS = { brisk: 6, steady: 15, slow: 40 };     // real seconds to a simulated hour
const FIRST_LIGHT_LEAD = -14;       // degrees: the camera a little west of midnight, where the next zones wait
const FIRST_LIGHT_CAP = { high: 1100, medium: 760, low: 480 };     // the baked disc's size, device px, at most
const FIRST_LIGHT_BUDGET = { high: 1e6, medium: 5e5, low: 2e5 };   // the close view's baked pixels, at most
const FIRST_LIGHT_VIEWS = { globe: '🌍 The whole globe', close: '🔭 Close: from low orbit' };
// The close view's camera, in real seconds: it lingers on a zone that has
// struck, then glides to the next and drifts west with the midnight.
const FIRST_LIGHT_FOLLOW = { linger: 45, glide: 75, drift: 5 };
const FIRST_LIGHT_GOLD = '255,200,110';
const FIRST_LIGHT_SILVER = '215,228,255';
// Offsets no listed city keeps.
const FIRST_LIGHT_NAMES = { '-720': 'Baker Island', '-660': 'Pago Pago', '-570': 'the Marquesas', 525: 'Eucla', 825: 'the Chatham Islands' };
const FIRST_LIGHT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FIRST_LIGHT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

class FirstLightAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.quality = host.quality;
        this.globe = new FirstLightGlobe();
        this.cities = this.buildCities();
        this.tilts = this.buildTilts();
        this.demo = this.config.demo ? { started: performance.now() } : null;
        this.drag = null;           // { lon: offset while held, release: when it lets go }
        this.spin = 0;              // the drag's offset, easing back to 0
        this.scroll = 0;            // Android's pages, degrees
        this.motes = [];
        this.rings = [];
        this.glints = [];
        this.emitters = [];
        this.flash = null;          // { q, start (performance.now()), quiet, group }
        this.caption = null;
        this.card = null;
        this.fade = null;
        this.front = 0;
        this.lastSim = null;
        this.offsetsKey = null;
        this.second = -1;
        this.dirty = true;
        this.running = false;
        this.state = null;
    }

    fx(name) { return !!this.quality?.effects?.includes(name); }
    get density() { return this.quality?.density ?? 1; }
    get calm() { return this.host.reducedMotion; }

    // ---- Cities ---------------------------------------------------------------------

    // World Clock's atlas cities (with their populations) and its listed ones
    // (with their zones), merged by name.
    buildCities() {
        const list = [];
        const byName = new Map();
        for (const [name, lon, lat, pop, flags] of (typeof WORLD_PLACES === 'undefined' ? [] : WORLD_PLACES)) {
            const c = { name, lon: lon / 10, lat: lat / 10, pop, capital: !!(flags & 2), zone: null };
            list.push(c);
            if (!byName.has(name)) byName.set(name, c);
        }
        for (const w of (typeof WORLD_CITIES === 'undefined' ? [] : WORLD_CITIES)) {
            const c = byName.get(w.name);
            if (c && Math.abs(c.lat - w.lat) < 1.5) Object.assign(c, { zone: w.zone, country: w.country, lat: w.lat, lon: w.lon });
            else list.push({ name: w.name, lon: w.lon, lat: w.lat, pop: 150, capital: false, zone: w.zone, country: w.country });
        }
        const R = Math.PI / 180;
        for (const c of list) {
            c.zoneIndex = FirstLightLogic.zoneAt(c.lat, c.lon);
            c.v = [Math.cos(c.lat * R) * Math.cos(c.lon * R), Math.cos(c.lat * R) * Math.sin(c.lon * R), Math.sin(c.lat * R)];
        }
        return list.sort((a, b) => b.pop - a.pop);
    }

    // The camera's latitude for 'auto', by the longitude it looks at: where
    // the people are within about 30° of it (each city weighed by the square
    // root of its size), pulled toward the equator and kept within 24°S to
    // 28°N. Over the Pacific at first light it dips south for New Zealand
    // and Australia; over Asia, Europe and the Americas it looks from the north.
    buildTilts() {
        const out = new Float32Array(360), R = Math.PI / 180;
        for (let l = 0; l < 360; l++) {
            let sum = 0, weight = 0;
            for (const c of this.cities) {
                const near = Math.cos(FirstLightLogic.wrap(c.lon - (l - 180)) * R);
                if (near <= 0) continue;
                const w = Math.sqrt(c.pop) * near ** 6;
                sum += w * c.lat;
                weight += w;
            }
            out[l] = FirstLightLogic.clamp((weight ? sum / weight : 15) * 0.8, -24, 28);
        }
        return out;
    }

    // The camera's latitude now: the setting, or 'auto' by the longitude, to half a degree.
    tiltAt(ms) {
        // Close up: low enough that the place in view sits centre stage, its horizon above.
        if (this.close) return this.focus(ms).lat - this.lift;
        const fixed = FIRST_LIGHT_TILTS[this.config.tilt];
        if (fixed !== undefined) return fixed;
        const lon = FirstLightLogic.wrap(FirstLightLogic.meridian(ms) + FIRST_LIGHT_LEAD + this.scroll) + 180;
        const i = Math.floor(lon) % 360, f = lon - Math.floor(lon);
        return Math.round((this.tilts[i] * (1 - f) + this.tilts[(i + 1) % 360] * f) * 2) / 2;
    }

    // ---- Time -----------------------------------------------------------------------

    // The moment shown: now, or the demo's.
    simNow() {
        if (!this.demo) return this.host.now().getTime();
        return FirstLightLogic.demoAt(performance.now() - this.demo.started, this.demoYear(), FIRST_LIGHT_SPEEDS[this.config.demoSpeed] || 15);
    }

    demoYear() { return FirstLightLogic.season(this.host.now().getTime()).year; }

    // Offsets, strikes and groups for the moment `ms` (cached: they change
    // with the year, or the hour the rest of the year).
    context(ms) {
        const season = this.demo ? { newYear: true, year: this.demoYear() } : FirstLightLogic.season(ms);
        const key = season.newYear ? `ny${season.year}` : `d${Math.floor(ms / FirstLightLogic.HOUR)}`;
        if (key === this.offsetsKey && this.ctx) return this.ctx;
        this.offsetsKey = key;
        const L = FirstLightLogic, names = L.zoneGrid().names, Y = season.year;
        const offsets = season.newYear ? L.newYearOffsets(Y) : L.offsetsAt(ms);
        const zoneOffset = new Map();
        const offsetOfZone = zone => {
            if (!zoneOffset.has(zone)) zoneOffset.set(zone, season.newYear ? Math.round((Date.UTC(Y, 0, 1) - L.newYearIn(zone, Y)) / L.MINUTE) : L.offsetOf(zone, ms));
            return zoneOffset.get(zone);
        };
        const groups = new Map();
        const group = offset => {
            if (!groups.has(offset)) groups.set(offset, { offset, q: Math.round(offset / 15) + FIRST_LIGHT_Q0, cities: [], name: '' });
            return groups.get(offset);
        };
        for (const o of offsets) group(o);
        for (const c of this.cities) {
            c.offset = c.zone ? offsetOfZone(c.zone) : offsets[c.zoneIndex];
            group(c.offset).cities.push(c);
        }
        for (const g of groups.values()) {
            g.name = g.cities.slice(0, 2).map(c => c.name).join(' · ') || FIRST_LIGHT_NAMES[g.offset] || L.offsetLabel(g.offset);
            g.pop = L.population(g.offset);
            // Where its people are, for the close view: the cities' middle,
            // each weighed by the square root of its size (or, with none
            // listed, the offset's own meridian).
            let x = 0, y = 0, lat = 0, w = 0;
            for (const c of g.cities) {
                const k = Math.sqrt(c.pop) + 0.01;
                x += k * Math.cos(c.lon * Math.PI / 180); y += k * Math.sin(c.lon * Math.PI / 180); lat += k * c.lat; w += k;
            }
            g.lon = w ? Math.atan2(y, x) * 180 / Math.PI : L.wrap(g.offset / 4);
            g.lat = w ? L.clamp(lat / w * 0.9, -40, 50) : 0;
        }
        if (this.globe.setOffsets(offsets)) this.needBake = true;
        this.ctx = { season, newYear: season.newYear, year: Y, offsets, groups,
            strikes: season.newYear ? L.strikes(Y, offsets) : null, names };
        return this.ctx;
    }

    // Each quarter-hour offset's state at `ms`, for the bake: seconds since
    // its midnight (tau), whether it has struck (lit), its warmth and its chill.
    tables(ms, ctx) {
        const L = FirstLightLogic, N = FIRST_LIGHT_QN;
        const tau = new Float32Array(N), lit = new Uint8Array(N), warm = new Float32Array(N), cool = new Float32Array(N);
        const midnight = Date.UTC(ctx.year, 0, 1);
        for (let q = 0; q < N; q++) {
            const o = (q - FIRST_LIGHT_Q0) * 15;
            let t;
            if (ctx.newYear) t = (ms - (midnight - o * L.MINUTE)) / 1000;
            else {
                const since = L.sinceMidnight(o, ms) / 1000;
                t = since < 20 * 3600 ? since : since - 86400;
            }
            tau[q] = t;
            lit[q] = t >= 0 ? 1 : 0;
            if (ctx.newYear) { warm[q] = t >= 0 ? 0.55 + 0.45 * Math.exp(-t / 2400) : 0; cool[q] = t >= 0 ? 0 : 1; } else { warm[q] = t >= 0 ? 0.75 * L.midnightGlow(t * 1000) : 0; cool[q] = 0.45; }
        }
        return { tau, lit, warm, cool };
    }

    // ---- Lifecycle ------------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        this.canvas = document.createElement('canvas');
        Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(this.canvas);
        this.g = this.canvas.getContext('2d');
        this.onResize = () => this.resize();
        window.addEventListener('resize', this.onResize);
        this.listen();
        this.resize();
        this.last = performance.now();
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    stop() {
        this.running = false;
        cancelAnimationFrame(this.frameId);
        window.removeEventListener('resize', this.onResize);
        this.stopGestures?.();
        this.stopGestures = null;
        this.canvas?.remove();
        this.canvas = this.g = null;
    }

    listen() {
        this.stopGestures?.();
        this.stopGestures = this.config.touch && !this.host.params.thumb ? this.host.gestures({
            tap: (x, y) => this.tap(x, y),
            start: x => { this.drag = { x, from: this.spin }; this.wake(); },
            move: x => { if (this.drag) { this.spin = this.drag.from - (x - this.drag.x) / this.R * 180 / Math.PI; this.wake(); } },
            end: () => { this.drag = null; this.release = performance.now() + 6000; this.wake(); },
        }) : null;
    }

    resize() {
        if (!this.canvas) return;
        const dpr = window.devicePixelRatio || 1;
        this.W = innerWidth;
        this.H = innerHeight;
        this.canvas.width = Math.round(this.W * dpr);
        this.canvas.height = Math.round(this.H * dpr);
        this.dpr = this.canvas.width / this.W;
        const ins = this.host.insets;
        this.safe = { top: ins.top, left: ins.left, right: this.W - ins.right, bottom: this.H - ins.bottom };
        const sw = this.safe.right - this.safe.left, sh = this.safe.bottom - this.safe.top;
        this.portrait = sh > sw * 1.15;
        this.k = FirstLightLogic.clamp(Math.min(this.W, this.H) / 800, 0.72, 1.8);
        this.close = this.config.view === 'close';
        const d = this.dpr;
        let BW, BH;
        if (this.close) {
            // A globe wider than the screen, its limb a horizon across the
            // top, the place in view centre stage below it. Size zooms.
            this.R = Math.max(sw * 1.04, sh * 0.9) * this.config.size;
            this.cx = this.safe.left + sw / 2;
            this.limb = this.safe.top + sh * (this.portrait ? 0.2 : 0.17);
            this.cy = this.limb + this.R;
            this.stageY = this.safe.top + sh * 0.6;
            this.lift = Math.asin(FirstLightLogic.clamp((this.cy - this.stageY) / this.R, 0, 1)) * 180 / Math.PI;
            // The bake covers the screen below the horizon, at most the tier's pixels.
            const top = Math.max(0, Math.floor(this.limb * d) - 2), rw = this.canvas.width, rh = this.canvas.height - top;
            const budget = FIRST_LIGHT_BUDGET[this.quality?.tier] || FIRST_LIGHT_BUDGET.medium, bs = Math.min(1, Math.sqrt(budget / (rw * rh)));
            BW = Math.max(16, Math.round(rw * bs));
            BH = Math.max(16, Math.round(rh * bs));
            const Rd = this.R * d, s = rw / BW / Rd;
            this.rect = { x: 0, y: top, w: rw, h: BH * rw / BW };
            this.view = { W: BW, H: BH, x0: -this.cx * d / Rd, y0: (this.cy * d - top) / Rd, s, detail: true };
            this.pxPerRad = 1 / s;
        } else {
            this.R = Math.min(sw * (this.portrait ? 0.45 : 0.4), sh * (this.portrait ? 0.36 : 0.38)) * this.config.size;
            this.cx = this.safe.left + sw / 2 + (this.portrait ? 0 : sw * 0.06);
            this.cy = this.safe.top + sh * (this.portrait ? 0.58 : 0.55);
            const cap = FIRST_LIGHT_CAP[this.quality?.tier] || FIRST_LIGHT_CAP.medium;
            this.D = BW = BH = Math.max(64, Math.min(cap, Math.round(2 * this.R * d)));
            const Rd = this.R * d;
            this.rect = { x: this.cx * d - Rd, y: this.cy * d - Rd, w: 2 * Rd, h: 2 * Rd };
            this.view = this.D;
            this.pxPerRad = this.D / 2;
        }
        this.discs = [FirstLightGlobe.canvas(BW, BH), FirstLightGlobe.canvas(BW, BH)];
        this.lineCanvas = FirstLightGlobe.canvas(BW, BH);
        this.flashCanvas = FirstLightGlobe.canvas(BW, BH);
        this.lineGlow = FirstLightGlobe.canvas(BW / 5, BH / 5);
        this.lineHalo = FirstLightGlobe.canvas(BW / 18, BH / 18);
        this.flashGlow = FirstLightGlobe.canvas(BW / 8, BH / 8);
        const Rd = this.R * d;
        this.skyCanvas = FirstLightArt.sky(this.canvas.width, this.canvas.height, this.density, FirstLightGlobe.rng(7));
        if (this.close) FirstLightArt.horizon(this.skyCanvas, this.cx * d, this.cy * d, Rd);
        else {
            this.rimSprite = FirstLightArt.rim(Rd);
            this.dawnSprite = FirstLightArt.dawn(Rd);
        }
        const m = Math.max(6, Math.round(14 * this.k * this.dpr * (this.close ? 1.3 : 1)));
        this.sprites = { gold: FirstLightArt.mote(m, FIRST_LIGHT_GOLD), silver: FirstLightArt.mote(m, FIRST_LIGHT_SILVER),
            glint: FirstLightArt.glint(m * 3, FIRST_LIGHT_GOLD), glintSilver: FirstLightArt.glint(m * 3, FIRST_LIGHT_SILVER) };
        this.fade = null;
        this.baked = false;
        // The first picture now, whole: look alive on the first frame.
        this.startBake(this.simNow());
        this.globe.step(Infinity);
        this.finishBake();
        this.dirty = true;
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        const changed = key => JSON.stringify(old[key]) !== JSON.stringify(config[key]);
        if (changed('touch')) this.listen();
        if (changed('demo')) this.setDemo(config.demo);
        if (changed('demoSpeed') && this.demo) this.demo = { started: performance.now() };
        if (changed('size') || changed('tilt') || changed('view')) this.resize();
        else if (changed('look')) this.needBake = 'fade';
        this.wake();
    }

    onQuality(quality) {
        const before = this.quality;
        this.quality = quality;
        if (before?.dpr !== quality.dpr || before?.renderScale !== quality.renderScale || before?.tier !== quality.tier) this.resize();
        this.wake();
    }

    onScroll(x) {
        this.scroll = (FirstLightLogic.clamp(x, 0, 1) - 0.5) * 24;
        this.wake();
    }

    onResume() { this.lastSim = null; this.wake(); }

    wake() {
        this.dirty = true;
        if (this.running) this.host.idleUntil(0);
    }

    setDemo(on) {
        this.demo = on ? { started: performance.now() } : null;
        this.lastSim = null;
        this.offsetsKey = null;
        this.motes.length = this.rings.length = this.glints.length = this.emitters.length = 0;
        this.flash = this.caption = null;
        this.needBake = 'fade';
    }

    // ---- The camera -----------------------------------------------------------------

    cameraLon(ms) { return FirstLightLogic.wrap((this.close ? this.focus(ms).lon : FirstLightLogic.meridian(ms) + FIRST_LIGHT_LEAD) + this.spin + this.scroll); }

    // The close view's place: { lon, lat } between the zone that struck
    // last and the next (the 'Seen From' setting fixes the latitude).
    focus(ms) {
        if (this.focused?.ms === ms) return this.focused.at;
        const ctx = this.context(ms), L = FirstLightLogic, { prev, next } = this.around(ms, ctx);
        const sim = this.demo ? 3600 / (FIRST_LIGHT_SPEEDS[this.config.demoSpeed] || 15) : 1, F = FIRST_LIGHT_FOLLOW;
        const at = L.follow(ms, prev, next, { linger: F.linger * 1000 * sim, glide: F.glide * 1000 * sim, drift: F.drift });
        const fixed = FIRST_LIGHT_TILTS[this.config.tilt];
        if (fixed !== undefined) at.lat = fixed;
        this.focused = { ms, at };
        return at;
    }

    // The zones that struck last and strike next: { prev, next }, each { at, lon, lat, group } or null.
    around(ms, ctx) {
        const L = FirstLightLogic, pick = (offset, at) => {
            const g = ctx.groups.get(offset);
            return g ? { at, lon: g.lon, lat: g.lat, group: g } : null;
        };
        let prev = null, next = null;
        if (ctx.newYear) {
            for (const s of ctx.strikes) {
                if (s.at <= ms) prev = s; else if (!next) next = s;
            }
            return { prev: prev && pick(prev.offset, prev.at), next: next && pick(next.offset, next.at) };
        }
        for (const g of ctx.groups.values()) {
            const since = L.sinceMidnight(g.offset, ms);
            if (!prev || ms - since > prev.at) prev = { offset: g.offset, at: ms - since };
            if (!next || ms - since + L.DAY < next.at) next = { offset: g.offset, at: ms - since + L.DAY };
        }
        return { prev: prev && pick(prev.offset, prev.at), next: next && pick(next.offset, next.at) };
    }

    // Is the close view's camera on its way somewhere? (degrees a second)
    gliding(ms) {
        if (!this.close) return false;
        const a = this.focus(ms), b = this.focus(ms + 1000 * (this.demo ? 3600 / (FIRST_LIGHT_SPEEDS[this.config.demoSpeed] || 15) : 1));
        this.focused = null;
        const deg = Math.hypot(FirstLightLogic.wrap(b.lon - a.lon) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat);
        return deg * Math.PI / 180 * this.pxPerRad > 0.4;
    }

    // A city's place on screen with the globe turned to `lon`: { x, y, z } in
    // CSS px (z: toward the eye, 1 at the centre, < 0 behind).
    project(v, lon) {
        const R = Math.PI / 180, c = Math.cos(-lon * R), s = Math.sin(-lon * R);
        const X = v[0] * c - v[1] * s, Y = v[0] * s + v[1] * c, Z = v[2];
        const tilt = this.shownTilt() * R, sp = Math.sin(tilt), cp = Math.cos(tilt);
        const sx = Y, sy = -X * sp + Z * cp, sz = X * cp + Z * sp;
        return { x: this.cx + sx * this.R, y: this.cy - sy * this.R, z: sz };
    }

    // The longitude the picture on screen shows (between two bakes while they crossfade).
    shownLon() {
        if (!this.fade) return this.bakedLon;
        const t = this.fadeT();
        return this.fade.fromLon + FirstLightLogic.wrap(this.bakedLon - this.fade.fromLon) * t;
    }

    // The camera's latitude on screen: close up, between two bakes too.
    shownTilt() {
        const tilt = this.tiltShown ?? 22;
        if (!this.close || !this.fade || this.fade.fromTilt === undefined) return tilt;
        return this.fade.fromTilt + (tilt - this.fade.fromTilt) * this.fadeT();
    }

    // Is a point (from project()) on the screen, give or take a margin?
    onScreen(p, margin = 40) { return p.x > -margin && p.y > -margin && p.x < this.W + margin && p.y < this.H + margin; }

    fadeT() { return this.fade ? FirstLightLogic.clamp((performance.now() - this.fade.start) / this.fade.ms, 0, 1) : 1; }

    // ---- Baking ---------------------------------------------------------------------

    startBake(ms) {
        const ctx = this.context(ms);
        const lon = this.cameraLon(ms), date = new Date(ms), tilt = this.tiltAt(ms);
        this.globe.layout(this.view, tilt);
        const flashing = this.flash && this.flashLevel() > 0.01 ? this.flash.q : -1;
        this.globe.begin({ lon, sun: WorldClockMath.subsolar(date), moon: WorldClockMath.sublunar(date), look: this.config.look,
            quiet: !ctx.newYear, flashQ: flashing, ...this.tables(ms, ctx) });
        this.baking = { lon, ms, tilt, flashQ: flashing, at: performance.now(), fade: this.needBake };
        this.needBake = false;
    }

    finishBake() {
        const pics = this.globe.pics, b = this.baking;
        const back = this.discs[this.front ^ 1];
        back.getContext('2d').putImageData(pics.globe, 0, 0);
        const moving = this.demo || this.drag || this.spin !== 0 || this.gliding(b.ms);
        const fromLon = this.bakedLon, fromTilt = this.tiltShown;
        this.front ^= 1;
        if (this.baked && (moving || b.fade)) {
            const ms = b.fade === 'fade' || (!moving && b.fade) ? 900 : Math.max(120, Math.min(600, performance.now() - (this.lastBakeAt || 0)));
            this.fade = { start: performance.now(), ms, fromLon, fromTilt };
        } else this.fade = null;
        this.bakedLon = b.lon;
        this.tiltShown = b.tilt;
        this.bakedMs = b.ms;
        this.bakedFlash = b.flashQ;
        this.lastBakeAt = performance.now();
        const line = this.lineCanvas.getContext('2d');
        line.putImageData(pics.line, 0, 0);
        const lg = this.lineGlow.getContext('2d');
        lg.clearRect(0, 0, this.lineGlow.width, this.lineGlow.height);
        lg.drawImage(this.lineCanvas, 0, 0, this.lineGlow.width, this.lineGlow.height);
        const lh = this.lineHalo.getContext('2d');
        lh.clearRect(0, 0, this.lineHalo.width, this.lineHalo.height);
        lh.drawImage(this.lineGlow, 0, 0, this.lineHalo.width, this.lineHalo.height);
        if (b.flashQ >= 0) {
            this.flashCanvas.getContext('2d').putImageData(pics.flash, 0, 0);
            const fg = this.flashGlow.getContext('2d');
            fg.clearRect(0, 0, this.flashGlow.width, this.flashGlow.height);
            fg.drawImage(this.flashCanvas, 0, 0, this.flashGlow.width, this.flashGlow.height);
        }
        this.baking = null;
        this.baked = true;
        this.dirty = true;
    }

    // Should a new bake start? When the globe has turned half a pixel at its
    // rim, a zone has struck, or the light has had twenty seconds to move.
    wantBake(ms) {
        if (this.baking) return false;
        if (this.needBake) return true;
        const flashing = this.flash && this.flashLevel() > 0.01 ? this.flash.q : -1;
        if (flashing !== this.bakedFlash) return true;
        const turn = Math.abs(FirstLightLogic.wrap(this.cameraLon(ms) - this.bakedLon)) * Math.PI / 180 * this.pxPerRad;
        const tilt = this.tiltAt(ms);
        if (turn > 0.5 || (this.close ? Math.abs(tilt - this.tiltShown) * Math.PI / 180 * this.pxPerRad > 0.5 : tilt !== this.tiltShown)) return true;
        return Math.abs(ms - this.bakedMs) > 20000 && performance.now() - this.lastBakeAt > 1000;
    }

    // ---- Celebrations -----------------------------------------------------------------

    // Zones whose midnight fell between the last frame's moment and this one's.
    strikesBetween(prev, ms, ctx) {
        const out = [];
        if (ctx.newYear) {
            for (const s of ctx.strikes) if (s.at > prev && s.at <= ms) out.push({ offset: s.offset, at: s.at });
        } else {
            const D = FirstLightLogic.DAY, M = FirstLightLogic.MINUTE;
            for (const g of ctx.groups.values()) {
                const a = Math.floor((prev + g.offset * M) / D), b = Math.floor((ms + g.offset * M) / D);
                if (b > a) out.push({ offset: g.offset, at: b * D - g.offset * M });
            }
        }
        return out.sort((a, b) => a.at - b.at);
    }

    // Seconds of real time since `at` (a simulated moment), for the demo's sake.
    realAge(at, ms) {
        const speed = this.demo ? 3600 / (FIRST_LIGHT_SPEEDS[this.config.demoSpeed] || 15) : 1;
        return (ms - at) / speed;
    }

    celebrate(strike, ms, ctx) {
        const g = ctx.groups.get(strike.offset);
        if (!g) return;
        const age = this.realAge(strike.at, ms), now = performance.now(), quiet = !ctx.newYear;
        this.flash = { q: g.q, start: now - age, quiet, group: g };
        if (!quiet && this.config.countdown) this.caption = { group: g, start: now - age, year: ctx.year };
        if (age > 8000 || this.calm) return;
        const lon = this.cameraLon(ms), cities = g.cities.filter(c => { const p = this.project(c.v, lon); return p.z > 0.08 && (!this.close || this.onScreen(p)); });
        const many = Math.max(2, Math.round((quiet ? 4 : 12) * (0.4 + 0.6 * this.density)));
        const top = cities.slice(0, many), sparkle = this.config.sparkle;
        top.forEach((c, i) => {
            const delay = i * 140 + Math.random() * 200;
            const reach = 1.6 + Math.min(3.2, Math.sqrt(c.pop) / 30);
            for (let k = 0; k < (quiet ? 1 : 2); k++) this.rings.push({ city: c, t0: now - age + delay + k * 700, ms: 3600, reach: reach * (1 - k * 0.25), quiet });
            if (sparkle > 0) {
                const rate = (quiet ? 3 : 10 + Math.sqrt(c.pop) / 6) * sparkle * (0.35 + 0.65 * this.density);
                this.emitters.push({ city: c, t0: now - age + delay, ms: quiet ? 2500 : 4500, rate, carry: 0, quiet });
            }
        });
        this.needBake = 'fade';
    }

    flashLevel(now = performance.now()) {
        if (!this.flash) return 0;
        return FirstLightLogic.flash((now - this.flash.start) / 1000) * (this.flash.quiet ? 0.5 : 1);
    }

    // ---- Input and keys -----------------------------------------------------------------

    tap(x, y) {
        const lon = this.shownLon();
        let best = null, bestD = 26 * Math.max(1, this.k);
        for (const c of this.cities) {
            const p = this.project(c.v, lon);
            if (p.z < 0.05) continue;
            const d = Math.hypot(p.x - x, p.y - y) - Math.min(6, Math.sqrt(c.pop) / 20);
            if (d < bestD) { bestD = d; best = c; }
        }
        this.card = best ? { city: best, until: performance.now() + 12000 } : null;
        this.wake();
        return !!best;
    }

    change(values) {
        const next = { ...this.config, ...values };
        WP.settings.save(next);
        this.applySettings(next);
    }

    toggleDemo() {
        this.change({ demo: !this.config.demo });
        return this.config.demo ? `⏩ Preview: the New Year at an hour every ${FIRST_LIGHT_SPEEDS[this.config.demoSpeed] || 15} s` : '🌍 Live: the real midnight';
    }

    nextLook() {
        const looks = Object.keys(FIRST_LIGHT_LOOKS), look = looks[(looks.indexOf(this.config.look) + 1) % looks.length];
        this.change({ look });
        return FIRST_LIGHT_LOOKS[look];
    }

    toggleView() {
        const views = Object.keys(FIRST_LIGHT_VIEWS), view = views[(views.indexOf(this.config.view) + 1) % views.length];
        this.change({ view });
        return FIRST_LIGHT_VIEWS[view];
    }

    toggleLabels() {
        this.change({ labels: !this.config.labels });
        return this.config.labels ? '🏷️ City names on' : '🏷️ City names off';
    }

    // The next zone to strike: { group, at, left (ms) }.
    nextStrike(ms = this.simNow()) {
        const ctx = this.context(ms), L = FirstLightLogic;
        if (ctx.newYear) {
            const p = L.progress(ctx.strikes, ms);
            return p.next ? { group: ctx.groups.get(p.next.offset), at: p.next.at, left: p.toNext } : null;
        }
        let best = null;
        for (const g of ctx.groups.values()) {
            const left = L.DAY - L.sinceMidnight(g.offset, ms);
            if (!best || left < best.left) best = { group: g, at: ms + left, left };
        }
        return best;
    }

    nextZone() {
        const ms = this.simNow(), next = this.nextStrike(ms), ctx = this.context(ms);
        if (!next) return `🥂 Every zone is in ${ctx.year}`;
        const top = next.group.cities[0];
        if (top) this.card = { city: top, until: performance.now() + 12000 };
        this.wake();
        const when = new Date(next.at), hm = `${String(when.getUTCHours()).padStart(2, '0')}:${String(when.getUTCMinutes()).padStart(2, '0')} UTC`;
        return `${ctx.newYear ? '🎆' : '🌙'} Next: ${next.group.name} (${FirstLightLogic.offsetLabel(next.group.offset)}) at ${hm}, in ${FirstLightLogic.duration(next.left)}`;
    }

    report() {
        const ms = this.simNow(), ctx = this.context(ms), L = FirstLightLogic;
        if (ctx.newYear) {
            const p = L.progress(ctx.strikes, ms);
            if (!p.done) return `⏳ First light in ${L.duration(p.toNext)}: ${p.next && ctx.groups.get(p.next.offset).name}`;
            return `🥂 ${this.percent(p.share)} of the world is in ${ctx.year}: ${p.done} of ${p.total} zones${p.next ? `; ${ctx.groups.get(p.next.offset).name} next` : ''}`;
        }
        const s = L.season(ms);
        return `🌍 New Year ${s.year} in ${L.duration(s.window.first - ms)}, first light at Kiritimati`;
    }

    // 41%, 7.4%, 0.07%: as many places as a small share needs.
    percent(share) {
        const p = share * 100;
        return `${p >= 10 || p === 0 ? Math.round(p) : p >= 1 ? p.toFixed(1) : p >= 0.01 ? p.toFixed(2) : '<0.01'}%`;
    }

    // ---- Frames ---------------------------------------------------------------------

    frame(t) {
        if (!this.running) return;
        const now = performance.now(), dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
        this.last = t;
        const ms = this.simNow(), ctx = this.context(ms);
        // Zones that struck since the last frame (on the first, the last two minutes).
        if (this.lastSim === null || ms < this.lastSim || ms - this.lastSim > 10 * 60000) {
            if (this.close && this.lastSim !== null && this.baked) this.needBake = 'fade';
            this.lastSim = ms - (this.demo ? 0 : 120000);
        }
        for (const s of this.strikesBetween(this.lastSim, ms, ctx)) this.celebrate(s, ms, ctx);
        this.lastSim = ms;
        // The drag lets go, and the globe eases back to its place.
        if (!this.drag && this.spin && now > (this.release || 0)) {
            this.spin *= Math.exp(-dt * 1.6);
            if (Math.abs(this.spin) < 0.05) this.spin = 0;
        }
        if (this.wantBake(ms)) this.startBake(ms);
        if (this.baking && this.globe.step(this.drag || this.demo ? 7 : 4)) this.finishBake();
        this.step(dt, now, ms, ctx);
        const second = Math.floor(ms / 1000);
        if (second !== this.second) { this.second = second; this.dirty = true; }
        const busy = this.busy(now, ms);
        if (busy || this.dirty) this.draw(now, ms, ctx);
        this.dirty = false;
        if (this.card && now > this.card.until) { this.card = null; this.dirty = true; }
        if (busy === 'ambient') this.host.idleUntil(80);
        else if (!busy) this.host.idleUntil(1000 - (this.host.now().getTime() % 1000) + 8);
        this.frameId = requestAnimationFrame(x => this.frame(x));
    }

    // true: every frame; 'ambient': about 12 a second; false: the next second.
    busy(now, ms) {
        if (this.baking || this.fade || this.drag || this.spin || this.demo || this.gliding(ms)) return true;
        if (this.motes.length || this.rings.length || this.emitters.length) return true;
        const next = this.ctx?.newYear && this.config.countdown ? this.nextStrike(ms) : null;
        if (next && next.left < 11000) return true;
        if (this.caption && now - this.caption.start < 9000) return true;
        if (this.glints.length || this.flashLevel(now) > 0.01) return this.calm ? false : 'ambient';
        return false;
    }

    // Particles, rings and glints.
    step(dt, now, ms, ctx) {
        const lon = this.shownLon();
        // Emitters spawn champagne motes from their city.
        for (let i = this.emitters.length - 1; i >= 0; i--) {
            const e = this.emitters[i], age = now - e.t0;
            if (age > e.ms) { this.emitters.splice(i, 1); continue; }
            if (age < 0) continue;
            const p = this.project(e.city.v, lon);
            if (p.z < 0.05) continue;
            e.carry += e.rate * dt * (1 - age / e.ms * 0.6);
            const cap = Math.round(500 * this.density * Math.max(0.3, this.config.sparkle));
            while (e.carry >= 1 && this.motes.length < cap) {
                e.carry -= 1;
                const k = this.k * (0.7 + 0.3 * p.z);
                this.motes.push({ x: p.x + (Math.random() - 0.5) * 6 * k, y: p.y + (Math.random() - 0.5) * 4 * k, vx: (Math.random() - 0.5) * 18 * k,
                    vy: -(22 + Math.random() * 46) * k, life: 0, max: 2.4 + Math.random() * 2.8, size: 0.45 + Math.random() * 0.75,
                    phase: Math.random() * 6.28, quiet: e.quiet });
            }
            if (e.carry > 1) e.carry = 1;
        }
        for (let i = this.motes.length - 1; i >= 0; i--) {
            const m = this.motes[i];
            m.life += dt;
            if (m.life > m.max) { this.motes[i] = this.motes[this.motes.length - 1]; this.motes.pop(); continue; }
            m.x += (m.vx + Math.sin(m.phase + m.life * 2.6) * 7 * this.k) * dt;
            m.y += m.vy * dt;
            m.vy *= 1 - 0.18 * dt;
            m.vx *= 1 - 0.5 * dt;
        }
        for (let i = this.rings.length - 1; i >= 0; i--) if (now - this.rings[i].t0 > this.rings[i].ms) this.rings.splice(i, 1);
        // Glints: rung-in cities twinkling, now and then.
        for (let i = this.glints.length - 1; i >= 0; i--) if (now - this.glints[i].t0 > this.glints[i].ms) this.glints.splice(i, 1);
        if (this.calm || this.config.sparkle <= 0) { this.glints.length = 0; return; }
        if (!this.litCities || now - this.litAt > 1000) this.litCities = this.lit(ms, ctx, lon), this.litAt = now;
        const list = this.litCities, cap = Math.round(26 * this.density * this.config.sparkle);
        if (list.length && this.glints.length < cap) {
            const rate = (ctx.newYear ? 7 : 2) * this.config.sparkle * (0.4 + 0.6 * this.density);
            if (Math.random() < rate * dt) {
                // Bigger cities twinkle more often.
                const c = list[Math.floor(Math.pow(Math.random(), 1.8) * list.length)];
                this.glints.push({ city: c, t0: now, ms: 700 + Math.random() * 900, size: 0.5 + Math.random() * 0.6 + Math.min(0.6, Math.sqrt(c.pop) / 80), quiet: !ctx.newYear });
            }
        }
    }

    // Cities in view that have rung in (or, the rest of the year, whose
    // midnight was within the hour), biggest first.
    lit(ms, ctx, lon) {
        const L = FirstLightLogic, out = [];
        for (const c of this.cities) {
            const ok = ctx.newYear ? ms >= Date.UTC(ctx.year, 0, 1) - c.offset * L.MINUTE : L.sinceMidnight(c.offset, ms) < L.HOUR;
            if (ok && this.project(c.v, lon).z > 0.12) out.push(c);
        }
        return out;
    }

    // ---- Drawing --------------------------------------------------------------------

    draw(now, ms, ctx) {
        const g = this.g, d = this.dpr;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        g.drawImage(this.skyCanvas, 0, 0);
        const lon = this.shownLon(), date = new Date(ms);
        const { x: x0, y: y0, w: bw, h: bh } = this.rect;
        // The sun behind the globe: where on the rim its light scatters
        // (close up, the horizon's glow is in the sky already).
        const sun = WorldClockMath.subsolar(date), sp = this.project(this.vec(sun.lat, sun.lon), lon);
        const behind = this.close ? 0 : FirstLightLogic.clamp(-sp.z * 1.3 + 0.15, 0, 1), angle = Math.atan2(sp.y - this.cy, sp.x - this.cx);
        if (!this.close) g.drawImage(this.rimSprite.canvas, this.cx * d - this.rimSprite.S, this.cy * d - this.rimSprite.S);
        if (behind > 0.01) {
            g.save();
            g.translate(this.cx * d, this.cy * d);
            g.rotate(angle);
            g.globalAlpha = 0.25 + 0.75 * behind * (0.6 + 0.4 * Math.hypot(sp.x - this.cx, sp.y - this.cy) / this.R);
            g.globalCompositeOperation = 'lighter';
            g.drawImage(this.dawnSprite.canvas, -this.dawnSprite.S, -this.dawnSprite.S);
            g.restore();
        }
        // The globe: the last bake, crossfading from the one before.
        g.imageSmoothingEnabled = true;
        if (this.fade) {
            g.drawImage(this.discs[this.front ^ 1], x0, y0, bw, bh);
            g.globalAlpha = this.fadeT();
        }
        g.drawImage(this.discs[this.front], x0, y0, bw, bh);
        g.globalAlpha = 1;
        if (this.fade && this.fadeT() >= 1) this.fade = null;
        // The midnight line, breathing on New Year's Eve, and its glow.
        g.globalCompositeOperation = 'lighter';
        const breathe = ctx.newYear && !this.calm ? 0.78 + 0.22 * Math.sin(now / 700) : 0.85;
        if (this.fx('bloom')) {
            g.globalAlpha = 0.8 * breathe;
            g.drawImage(this.lineGlow, x0, y0, bw, bh);
            g.globalAlpha = breathe;
            g.drawImage(this.lineHalo, x0, y0, bw, bh);
        }
        g.globalAlpha = breathe;
        g.drawImage(this.lineCanvas, x0, y0, bw, bh);
        // The zone that has just struck.
        const fl = this.flashLevel(now);
        if (fl > 0.005 && this.bakedFlash === this.flash?.q) {
            g.globalAlpha = Math.min(1, fl);
            g.drawImage(this.flashCanvas, x0, y0, bw, bh);
            if (this.fx('bloom')) {
                g.globalAlpha = Math.min(1, fl * 1.2);
                if (this.close) g.drawImage(this.flashGlow, x0, y0, bw, bh);
                else g.drawImage(this.flashGlow, x0 - bw * 0.02, y0 - bh * 0.02, bw * 1.04, bh * 1.04);
            }
        }
        g.globalAlpha = 1;
        g.setTransform(d, 0, 0, d, 0, 0);
        this.drawRings(g, now, lon);
        this.drawGlints(g, now, lon);
        this.drawMotes(g);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        // A thumbnail is the globe alone: words would only be specks.
        if (this.host.params.thumb) return;
        if (this.config.labels) this.drawLabels(g, now, ms, ctx, lon);
        if (this.config.hud) this.drawHud(g, now, ms, ctx);
        this.drawCountdown(g, now, ms, ctx);
        if (this.card) this.drawCard(g, now, ms, ctx, lon);
    }

    vec(lat, lon) {
        const R = Math.PI / 180;
        return [Math.cos(lat * R) * Math.cos(lon * R), Math.cos(lat * R) * Math.sin(lon * R), Math.sin(lat * R)];
    }

    // Rings spreading over the globe's surface from each city that strikes.
    drawRings(g, now, lon) {
        const R = Math.PI / 180;
        for (const r of this.rings) {
            const t = (now - r.t0) / r.ms;
            if (t < 0 || t > 1) continue;
            const rho = r.reach * (1 - Math.pow(1 - t, 2.4)) * R, a = Math.pow(1 - t, 1.6) * (r.quiet ? 0.5 : 0.85);
            const c = r.city.v, e1 = Math.abs(c[2]) < 0.9 ? this.norm(this.cross(c, [0, 0, 1])) : this.norm(this.cross(c, [1, 0, 0])), e2 = this.cross(c, e1);
            g.beginPath();
            let started = false;
            for (let k = 0; k <= 36; k++) {
                const th = k / 36 * 2 * Math.PI, cs = Math.cos(th) * Math.sin(rho), sn = Math.sin(th) * Math.sin(rho), cr = Math.cos(rho);
                const p = this.project([c[0] * cr + e1[0] * cs + e2[0] * sn, c[1] * cr + e1[1] * cs + e2[1] * sn, c[2] * cr + e1[2] * cs + e2[2] * sn], lon);
                if (p.z < 0) { started = false; continue; }
                if (started) g.lineTo(p.x, p.y); else { g.moveTo(p.x, p.y); started = true; }
            }
            g.strokeStyle = `rgba(${r.quiet ? FIRST_LIGHT_SILVER : FIRST_LIGHT_GOLD},${a})`;
            g.lineWidth = (0.8 + 1.4 * (1 - t)) * this.k;
            g.stroke();
        }
    }

    cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

    norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }

    drawGlints(g, now, lon) {
        for (const gl of this.glints) {
            const t = (now - gl.t0) / gl.ms, p = this.project(gl.city.v, lon);
            if (t < 0 || t > 1 || p.z < 0.05) continue;
            const s = Math.sin(t * Math.PI), sprite = gl.quiet ? this.sprites.glintSilver : this.sprites.glint;
            const w = sprite.width / this.dpr * gl.size * (0.4 + 0.6 * s) * (0.6 + 0.4 * p.z);
            g.globalAlpha = s * (gl.quiet ? 0.55 : 0.95);
            g.save();
            g.translate(p.x, p.y);
            g.rotate(t * 0.6);
            g.drawImage(sprite, -w / 2, -w / 2, w, w);
            g.restore();
        }
        g.globalAlpha = 1;
    }

    drawMotes(g) {
        for (const m of this.motes) {
            const f = m.life / m.max, a = Math.min(1, m.life * 4) * (1 - f * f) * (0.55 + 0.45 * Math.sin(m.phase + m.life * 9));
            const sprite = m.quiet ? this.sprites.silver : this.sprites.gold, w = sprite.width / this.dpr * m.size * (1 - 0.4 * f);
            g.globalAlpha = a;
            g.drawImage(sprite, m.x - w / 2, m.y - w / 2, w, w);
        }
        g.globalAlpha = 1;
    }

    font(px, weight = 400, family = FirstLightArt.SANS) { return `${weight} ${Math.round(px)}px ${family}`; }

    // The next zone's biggest cities (cool), and the one that has just struck (gold).
    drawLabels(g, now, ms, ctx, lon) {
        const next = this.nextStrike(ms), k = this.k * (this.close ? 1.15 : 1), shown = [], many = this.close ? 6 : 3;
        const label = (c, gold, alpha) => {
            const p = this.project(c.v, lon);
            if (p.z < 0.2 || alpha <= 0.02 || (this.close && !this.onScreen(p, -10))) return;
            if (shown.some(s => Math.abs(s.x - p.x) < 90 * k && Math.abs(s.y - p.y) < 18 * k)) return;
            shown.push(p);
            g.globalAlpha = alpha * FirstLightLogic.clamp((p.z - 0.2) * 4, 0, 1);
            g.fillStyle = gold ? 'rgba(255,214,140,1)' : 'rgba(200,215,255,1)';
            g.beginPath();
            g.arc(p.x, p.y, 1.8 * k, 0, 2 * Math.PI);
            g.fill();
            g.font = this.font(11.5 * k, 500);
            g.textBaseline = 'middle';
            g.textAlign = p.x > (this.close ? this.safe.right - 150 * k : this.cx + this.R * 0.55) ? 'right' : 'left';
            const dx = g.textAlign === 'right' ? -7 * k : 7 * k;
            g.fillStyle = 'rgba(0,0,0,0.55)';
            g.fillText(c.name, p.x + dx + 1, p.y + 1);
            g.fillStyle = gold ? 'rgba(255,224,170,1)' : 'rgba(214,226,255,0.92)';
            g.fillText(c.name, p.x + dx, p.y);
        };
        if (this.flash && !this.flash.quiet) {
            const age = (now - this.flash.start) / 1000, a = age < 90 ? 1 : Math.max(0, 1 - (age - 90) / 20);
            for (const c of this.flash.group.cities.slice(0, many)) label(c, true, a);
        }
        if (next) for (const c of next.group.cities.slice(0, many)) label(c, false, ctx.newYear ? 0.95 : 0.7);
        g.globalAlpha = 1;
    }

    drawHud(g, now, ms, ctx) {
        const L = FirstLightLogic, k = this.k, x = this.safe.left + 26 * k, top = this.safe.top + 26 * k;
        const next = this.nextStrike(ms);
        let small, big, sub, bar = null, foot = null;
        if (ctx.newYear) {
            const p = L.progress(ctx.strikes, ms);
            if (!p.done) {
                small = `FIRST LIGHT · ${ctx.year}`;
                big = `in ${L.clock(p.toNext)}`;
                sub = `${next.group.name} is first, at ${String(new Date(next.at).getUTCHours()).padStart(2, '0')}:00 UTC`;
            } else if (p.next) {
                small = `${ctx.year} · ${p.done} OF ${p.total} ZONES · ${this.percent(p.share)} OF THE WORLD`;
                big = next.group.name;
                sub = `midnight in ${L.clock(next.left)}`;
                bar = p.share;
            } else {
                small = `${ctx.year} · ALL ${p.total} ZONES`;
                big = `The whole world is in ${ctx.year}`;
                sub = `Kiritimati has had it ${L.duration(ms - ctx.strikes[0].at)}`;
                bar = 1;
            }
            if (this.demo) foot = `⏩ Preview · an hour every ${FIRST_LIGHT_SPEEDS[this.config.demoSpeed] || 15} s · D for live`;
        } else {
            const s = L.season(ms);
            small = 'MIDNIGHT ROLLS WEST';
            big = next ? next.group.name : '';
            sub = next ? `midnight in ${L.clock(next.left)}` : '';
            foot = `New Year ${s.year} in ${L.duration(s.window.first - ms)} · D to preview`;
        }
        g.textAlign = 'left';
        g.textBaseline = 'alphabetic';
        const sizes = [11 * k, 30 * k, 14 * k, 11.5 * k];
        let y = top + sizes[0];
        g.font = this.font(sizes[0], 600);
        if ('letterSpacing' in g) g.letterSpacing = `${(1.8 * k).toFixed(1)}px`;
        g.fillStyle = 'rgba(255,214,150,0.82)';
        g.fillText(small, x, y);
        if ('letterSpacing' in g) g.letterSpacing = '0px';
        y += sizes[1] * 1.25;
        g.font = this.font(sizes[1], 400, FirstLightArt.SERIF);
        g.fillStyle = ctx.newYear ? 'rgba(255,236,200,0.97)' : 'rgba(226,232,250,0.95)';
        g.fillText(big, x, y);
        y += sizes[2] * 1.6;
        g.font = this.font(sizes[2], 400);
        g.fillStyle = 'rgba(210,220,240,0.8)';
        g.fillText(sub, x, y);
        if (bar !== null) {
            y += 12 * k;
            const w = 220 * k;
            g.fillStyle = 'rgba(255,255,255,0.12)';
            g.fillRect(x, y, w, 2 * k);
            g.fillStyle = 'rgba(255,205,120,0.95)';
            g.fillRect(x, y, w * bar, 2 * k);
        }
        if (foot) {
            g.font = this.font(sizes[3], 400);
            g.fillStyle = 'rgba(200,210,235,0.6)';
            g.fillText(foot, x, this.portrait ? y + 26 * k : this.safe.bottom - 24 * k);
        }
    }

    // The last ten seconds before a zone strikes, then its moment.
    drawCountdown(g, now, ms, ctx) {
        if (!ctx.newYear || !this.config.countdown) return;
        const next = this.nextStrike(ms), k = this.k, cx = this.cx;
        // Close up, in the sky above the horizon (below the corner, upright).
        const sky = this.portrait && this.config.hud ? this.safe.top + 125 * k : this.safe.top;
        const y = this.close ? sky + (this.limb - sky) * 0.4
            : this.portrait ? this.cy - this.R - 70 * k : Math.max(this.safe.top + 44 * k, (this.safe.top + this.cy - this.R * 1.12) / 2 - 8 * k);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        if (next && next.left <= 10000 && (!this.caption || now - this.caption.start > 7000)) {
            const n = Math.ceil(next.left / 1000), f = 1 - (next.left / 1000 - (n - 1));
            g.globalAlpha = Math.min(1, (1 - f) * 2.4) * 0.92;
            g.font = this.font((54 + 26 * (1 - f)) * k, 300, FirstLightArt.SERIF);
            g.fillStyle = 'rgba(255,230,180,1)';
            g.fillText(String(n), cx, y);
            g.globalAlpha = 0.7;
            g.font = this.font(13 * k, 500);
            g.fillText(next.group.name, cx, y + 46 * k);
            g.globalAlpha = 1;
        }
        const c = this.caption;
        if (c) {
            const t = (now - c.start) / 1000;
            if (t > 9) { this.caption = null; return; }
            const a = Math.min(1, t * 1.5) * Math.min(1, (9 - t) / 1.5);
            g.globalAlpha = a;
            g.font = this.font(46 * k, 300, FirstLightArt.SERIF);
            g.fillStyle = 'rgba(255,224,160,1)';
            g.fillText(String(c.year), cx, y);
            g.font = this.font(14 * k, 500);
            if ('letterSpacing' in g) g.letterSpacing = `${(2 * k).toFixed(1)}px`;
            g.fillStyle = 'rgba(255,236,205,0.95)';
            g.fillText(`HAPPY NEW YEAR, ${c.group.name.toUpperCase()}`, cx, y + 40 * k);
            if ('letterSpacing' in g) g.letterSpacing = '0px';
            g.globalAlpha = 1;
        }
    }

    // A tapped city: its time, and its New Year (or its midnight).
    cardText(city, ms, ctx) {
        const L = FirstLightLogic, local = new Date(ms + city.offset * L.MINUTE);
        const two = n => String(n).padStart(2, '0');
        const time = `${two(local.getUTCHours())}:${two(local.getUTCMinutes())}:${two(local.getUTCSeconds())}`;
        const day = `${FIRST_LIGHT_DAYS[local.getUTCDay()]} ${local.getUTCDate()} ${FIRST_LIGHT_MONTHS[local.getUTCMonth()]}`;
        let status;
        if (ctx.newYear) {
            const at = Date.UTC(ctx.year, 0, 1) - city.offset * L.MINUTE;
            status = ms < at ? `${ctx.year} in ${L.duration(at - ms)}` : `In ${ctx.year} · rang in ${L.ago(ms - at)}`;
        } else {
            const left = L.DAY - L.sinceMidnight(city.offset, ms), s = L.season(ms);
            status = `Midnight in ${L.duration(left)} · New Year in ${L.duration(Date.UTC(s.year, 0, 1) - city.offset * L.MINUTE - ms)}`;
        }
        return { title: city.name, line: `${time} · ${day} · ${L.offsetLabel(city.offset)}`, status };
    }

    drawCard(g, now, ms, ctx, lon) {
        const c = this.card.city, p = this.project(c.v, lon);
        if (p.z < 0.02) return;
        const k = this.k, text = this.cardText(c, ms, ctx);
        this.card.text = text;
        g.font = this.font(15 * k, 600);
        const w1 = g.measureText(text.title).width;
        g.font = this.font(12.5 * k, 400);
        const w = Math.max(w1, g.measureText(text.line).width, g.measureText(text.status).width) + 26 * k, h = 72 * k;
        let x = p.x + 14 * k, y = p.y - h - 12 * k;
        if (x + w > this.safe.right - 8) x = p.x - w - 14 * k;
        if (y < this.safe.top + 8) y = p.y + 14 * k;
        const fade = Math.min(1, (this.card.until - now) / 600);
        g.globalAlpha = fade;
        g.strokeStyle = 'rgba(255,214,150,0.5)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(x < p.x ? x + w : x, y < p.y ? y + h : y);
        g.stroke();
        g.fillStyle = 'rgba(255,230,180,1)';
        g.beginPath();
        g.arc(p.x, p.y, 3 * k, 0, 2 * Math.PI);
        g.fill();
        FirstLightArt.panel(g, x, y, w, h, 9 * k, 0.62);
        g.textAlign = 'left';
        g.textBaseline = 'alphabetic';
        g.font = this.font(15 * k, 600);
        g.fillStyle = 'rgba(255,236,205,1)';
        g.fillText(text.title, x + 13 * k, y + 23 * k);
        g.font = this.font(12.5 * k, 400);
        g.fillStyle = 'rgba(214,224,244,0.88)';
        g.fillText(text.line, x + 13 * k, y + 43 * k);
        g.fillStyle = 'rgba(255,214,150,0.95)';
        g.fillText(text.status, x + 13 * k, y + 61 * k);
        g.globalAlpha = 1;
    }
}
