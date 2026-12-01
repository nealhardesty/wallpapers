// Humbug Lane: a Christmas street out of an old London that never was,
// passing by for ever (SPEC §10.45). Houses, shops, taverns and works in a
// terrace that has no end, a back street over their roofs, lit hills behind
// that and mountains behind those; carollers, cabs, cats. One street, four
// ways of drawing it (humbug-pens.js, humbug-bricks.js).
//
// How a frame stays cheap while everything moves:
//   - every lot, lamp, hill and stretch of pavement is a sprite, drawn once
//     as it comes up to the edge of the picture and thrown away behind it
//     (the painted style brushes each a few milliseconds a frame)
//   - a frame is those sprites laid down far to near, each layer passing at
//     its own speed; the lit windows as pieces of a second, lit sprite;
//     then whoever is about (humbug-cast.js), smoke, a few bulbs, the snow
//   - the hour is fixed (dusk or night), so nothing is ever lit again

class HumbugLaneAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.time = 0;
        this.cam = 0;                       // the left edge of the picture, in metres along the street
        this.push = 0;                      // a drag's shove, m/s, dying away
        this.scroll = 0.5; this.scrollNow = 0.5;
        this.pointerType = 'mouse';
        this.seed = Math.floor(Math.random() * 1e9);
        this.items = {};
        this.queue = [];
        this.flakes = []; this.puffs = [];
        this.gust = 0;
        this.bakes = 0;
    }

    // ---- Lifecycle ------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'humbug-lane-canvas';
        Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(canvas);
        this.ctx = canvas.getContext('2d');
        this.resize();
        this.listen();
        canvas.addEventListener('contextlost', e => e.preventDefault());
        canvas.addEventListener('contextrestored', () => this.repaint());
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
        this.canvas = this.ctx = this.cast = null;
        this.items = {}; this.queue = [];
    }

    listen() {
        const on = (target, type, fn) => { target.addEventListener(type, fn, { passive: true }); this.listeners.push(() => target.removeEventListener(type, fn)); };
        on(window, 'resize', () => this.resize());
        on(document, 'pointerdown', e => { this.pointerType = e.pointerType; });
        const hand = () => this.pointerType === 'mouse' || this.config.touch;
        this.listeners.push(this.host.gestures({
            tap: (x, y) => { if (hand()) this.tapAt(x, y); },
            start: x => { this.drag = hand() && this.config.drag && this.host.kind !== 'android' ? { x, at: performance.now(), v: 0 } : null; },
            move: x => { const d = this.drag; if (!d) return; const now = performance.now(), dm = (d.x - x) / this.F.ppm; this.cam += dm; d.v = dm / Math.max(0.004, (now - d.at) / 1000); d.x = x; d.at = now; },
            end: () => { if (this.drag) { this.push = HumbugLogic.clamp(this.drag.v, -30, 30); this.drag = null; } },
        }));
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (!this.running) return;
        const changed = keys => keys.some(k => JSON.stringify(old[k]) !== JSON.stringify(config[k]));
        // Several may change at once (Reset sends everything): each is answered for what it needs.
        if (changed(['cheer', 'shops', 'pubs', 'works', 'setPieces', 'civic', 'books'])) this.newStreet();
        if (changed(['framing'])) { this.view = null; this.resize(); }
        else if (changed(['style', 'hour', 'brush'])) this.repaint();
        if (changed(['moon', 'stars'])) this.newSky();
        if (this.cast && changed(['people', 'carolers', 'traffic', 'cats', 'dogs', 'squirrels', 'bandits', 'robins', 'catSize'])) this.cast.settle();
    }

    // A tier's change: the sprites are drawn again only if their size must change; the snow thins or thickens.
    onQuality() {
        if (!this.running) return;
        if (Math.abs(this.res - this.wantRes()) > 0.01) { this.view = null; this.resize(); }
        else if (this.F) this.trimSnow();
    }
    onScroll(x) { this.scroll = x; }
    density() { return this.host.quality?.density ?? 1; }
    tier() { return this.host.quality?.tier || 'high'; }

    // ---- Layout ------------------------------------------------------------------

    wantRes() {
        const dpr = window.devicePixelRatio || 1, cap = { low: 1.0e6, medium: 1.8e6, high: 3.2e6 }[this.tier()] || 3.2e6;
        return Math.min(dpr, Math.sqrt(cap / (window.innerWidth * window.innerHeight)));
    }
    resize() {
        if (!this.canvas) return;
        const dpr = this.dpr = window.devicePixelRatio || 1, W = window.innerWidth, H = window.innerHeight;
        if (!(W >= 16 && H >= 16)) return;
        this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
        const bottom = this.host.insets?.bottom || 0, v = this.view, res = this.wantRes();
        if (v && v.W === W && v.H === H && v.bottom === bottom && v.res === res) return;
        // (view is cleared to ask for a new layout, so "first" is whether there has been a frame at all.)
        const first = !this.F, sameScale = v && v.H === H && v.bottom === bottom && v.res === res, sameSize = v && v.W === W && v.H === H;
        this.view = { W, H, bottom, res };
        this.res = res;
        this.F = HumbugLogic.frame(W, H, bottom, this.config.framing);
        if (!this.street) this.newStreet(true);
        // A wider or narrower window shows more or less of the same street; anything else is drawn again.
        if (!sameScale && !first) this.repaint();
        this.newSky();
        // The snow keeps falling where it was unless the window itself changed.
        if (!sameSize || !this.flakes.length) this.seedSnow(); else this.trimSnow();
    }
    // The sky again; the one being brushed, if any, is given up.
    newSky() { if (this.skyJob) this.skyJob.dead = true; this.skyJob = null; this.sky = null; }
    trimSnow() { const n = this.flakeCount(); while (this.flakes.length > n) this.flakes.pop(); while (this.flakes.length < n) this.flakes.push({ x: Math.random() * this.F.W, y: -Math.random() * 40, d: Math.random(), ph: Math.random() * 6.28 }); }
    // A new street from here on (the settings that say what is built).
    newStreet(first) {
        const L = HumbugLogic, c = this.config;
        const o = { cheer: c.cheer, shops: c.shops, pubs: c.pubs, works: c.works, setPieces: c.setPieces, civic: c.civic, books: c.books };
        this.street = new L.Street(this.seed, { ...o, start: this.cam - 12 });
        this.backStreet = new L.Street(this.seed + 1, { ...o, far: true, start: this.cam * L.LAYERS.back.p / L.LAYERS.back.s - 12 });
        this.items = {}; this.queue = []; this.kept = this.keptLamps = null;
        if (this.cast) this.cast = new HumbugCast(this);
        if (!first) this.host.idleUntil?.(0);
    }
    // Throw every sprite away and draw the street again as it is (a new look, a new size).
    repaint() {
        // Which windows are lit is kept, and whoever lives at a lot stays as they are (the new sprites are the same lots).
        // (Asked twice before a frame has drawn it again, what the first kept is still what there is to keep.)
        this.kept = this.kept || new Map();
        if (this.items.lot) for (const [i, it] of this.items.lot) this.kept.set(i, it);
        this.keptLamps = new Set([...(this.keptLamps || []), ...(this.items.lamp ? this.items.lamp.keys() : [])]);
        this.items = {}; this.queue = []; this.newSky(); this.bakes++;
    }

    // ---- Sprites -------------------------------------------------------------------

    // The pen's options for this layer and this look.
    penOptions(layer, seed, extra) {
        const tier = this.tier(), F = this.F;
        return { seed, air: { mount: 0.62, hill: 0.4, back: 0.2 }[layer] || 0, far: layer === 'back' || layer === 'hill' || layer === 'mount',
            unit: F.ppm / 37.5 * this.res, quality: { passes: tier === 'low' ? 2 : tier === 'medium' ? 3 : 4, ridge: tier !== 'low', brush: this.config.brush }, ...extra };
    }
    // A sprite: `box` [x0, y0, x1, y1] in the pen's units about the item's origin, `k` px to the unit.
    sprite(layer, seed, box, k, draw, extra) {
        let [x0, y0, x1, y1] = box;
        // A leaning lot (the picture-book's) needs room to lean into.
        const lean = HumbugPens.STYLES[this.config.style]?.params.lean, skew = lean && extra?.lean ? ((seed % 1000) / 1000 - 0.5) * 2 * lean : 0;
        if (skew > 0) x1 += skew * y1; else x0 += skew * y1;
        const o = this.penOptions(layer, seed, { ...extra, ppm: k, ox: -x0 * k, oy: y1 * k });
        if (skew) o.skew = skew;
        const pen = HumbugPens.open(this.config.style, this.config.hour, (x1 - x0) * k, (y1 - y0) * k, o);
        pen.rec = extra?.rec || null;
        draw(pen);
        const work = pen.close();
        const spr = { cv: pen.canvas, x0, y1, k, w: x1 - x0, h: y1 - y0, skew: o.skew || 0, done: !work };
        if (work) this.queue.push({ spr, work });
        return spr;
    }
    // Make whatever has come up to the edge of the picture; forget what is well behind it.
    ensure() {
        const L = HumbugLogic, F = this.F, A = HumbugArt, res = this.res, cam = this.camNow();
        const span = layer => { const l = F.layers[layer], x = cam * l.p / l.s; return [x, x + F.W / l.ppm]; };
        const keep = (layer, key, make) => { const m = this.items[layer] || (this.items[layer] = new Map()); if (!m.has(key)) m.set(key, make()); m.get(key).seen = this.tick; };
        const sweep = layer => { const m = this.items[layer]; if (m) for (const [key, it] of m) if (it.seen !== this.tick) { it.spr.dead = true; if (it.lit) it.lit.dead = true; m.delete(key); } };
        this.tick = (this.tick || 0) + 1;
        // The front street.
        { const [a, b] = span('lot'), ahead = 6, k = F.layers.lot.ppm * res;
            this.street.ensure(b + ahead + 30);
            for (const s of this.street.lots) {
                if (s.x + s.w < a - 14 || s.x > b + ahead) continue;
                keep('lot', s.i, () => {
                    const pad = A.lotPad(s, false), box = [-pad[0], -pad[1], s.w + pad[2], s.top + pad[3]], rec = { bulbs: [], smokes: [] };
                    s.lamps = L.lampsBetween(this.seed, s.x - 5, s.x + s.w + 5).map(l => l.x - s.x);
                    const was = this.kept && this.kept.get(s.i);
                    const it = { s, x: s.x, rec, on: was ? was.on : s.windows.map(w => w.lit), fade: was ? was.fade : s.windows.map(w => w.lit ? 1 : 0), rects: A.litRects(s), peopled: !!(was && was.peopled) };
                    it.spr = this.sprite('lot', s.seed, box, k, g => A.lot(g, s, 'dark'), { rec, lean: true });
                    if (it.rects.length) it.lit = this.sprite('lot', s.seed, box, k, g => A.lot(g, s, 'lit'), { clip: it.rects, lean: true });
                    return it;
                });
            }
            sweep('lot'); this.street.trim(a - F.view * 2 - 40);
        }
        // The back street: its windows as the lot says, for good.
        { const [a, b] = span('back'), k = F.layers.back.ppm * res;
            this.backStreet.ensure(b + 40);
            for (const s of this.backStreet.lots) {
                if (s.x + s.w < a - 4 || s.x > b + 6) continue;
                keep('back', s.i, () => { const rec = { bulbs: [], smokes: [] }, pad = A.lotPad(s, true); return { s, x: s.x, rec, spr: this.sprite('back', s.seed, [-pad[0], -pad[1], s.w + pad[2], s.top + pad[3]], k, g => A.lot(g, s, 'static'), { rec, lean: true }) }; });
            }
            sweep('back'); this.backStreet.trim(a - 80);
        }
        // Hills and mountains, a stretch at a time.
        for (const [layer, size, lo, hi, art] of [['hill', L.HILL_TILE, 6, F.hill.hi + 3.5, A.hills], ['mount', L.MOUNT_TILE, F.hill.lo - 1.5, F.mount.hi + 1, A.mountains]]) {
            const [a, b] = span(layer), l = F.layers[layer], ahead = layer === 'hill' ? 6 : 10;
            for (let i = Math.floor((a - 2) / size); i * size < b + ahead; i++) keep(layer, i, () => {
                // A stretch overlaps the next by a couple of px, so no seam shows between them. (These two are drawn in px, the picture's foot at 0.)
                const e = 2 / l.ppm, t = layer === 'hill' ? L.hillTile(this.seed + 5, i, this.config.cheer) : { i, x: i * size, w: size }, rec = { bulbs: [], smokes: [] };
                t.x -= e; t.w += 2 * e;
                return { s: t, x: t.x, rec, px: true, spr: this.sprite(layer, L.hash(this.seed, i + (layer === 'hill' ? 300 : 900)), [0, lo * F.ppm, t.w * l.ppm, hi * F.ppm], res, g => art(g, t, F, this.seed + (layer === 'hill' ? 5 : 9)), { rec }) };
            });
            sweep(layer);
        }
        // The pavement and the road, with the lamplight that lies on them; the kerb's lamps; the front of the picture.
        { const [a, b] = span('ground'), size = A.GROUND_TILE, k = F.ppm * res;
            for (let i = Math.floor((a - 2) / size); i * size < b + 5; i++) keep('ground', i, () => {
                const x = i * size - 0.06, w = size + 0.12; this.street.ensure(x + w + 14);
                const t = { i, x, w, seed: L.hash(this.seed, i + 4000), lights: this.street.lightsBetween(x, x + w), lamps: L.lampsBetween(this.seed, x - 6, x + w + 6) };
                return { s: t, x, spr: this.sprite('ground', t.seed, [0, -0.6, w, L.GROUND.base + 0.16], k, g => A.ground(g, t)) };
            });
            sweep('ground');
            for (const l of L.lampsBetween(this.seed, a - 14, b + 5)) keep('lamp', l.i, () => ({ s: l, x: l.x, peopled: !!(this.keptLamps && this.keptLamps.has(l.i)), spr: this.sprite('lot', L.hash(this.seed, l.i + 6000), [-1.9, -0.2, 1.9, 4.7], k * L.laneScale(L.GROUND.kerb), g => A.lamp(g, l)) }));
            sweep('lamp');
        }
        { const [a, b] = span('fore'), size = A.FORE_TILE, k = F.layers.fore.ppm * res;
            for (let i = Math.floor((a - 2) / size); i * size < b + 5; i++) keep('fore', i, () => { const t = A.foreTile(this.seed, i), rec = { bulbs: [], smokes: [] }; t.x -= 0.05; t.w += 0.1; for (const th of t.things) th.x += 0.05; return { s: t, x: t.x, rec, spr: this.sprite('fore', t.seed, [0, -1, t.w, 2.6], k, g => A.fore(g, t), { rec }) }; });
            sweep('fore');
        }
        this.kept = this.keptLamps = null;
    }
    // Brush for a few milliseconds: whatever is in the picture first.
    bake(budget) {
        const q = this.queue;
        if (!q.length) return;
        const until = performance.now() + budget;
        while (q.length && performance.now() < until) {
            const job = q[0];
            if (job.spr.dead || job.work.next().done) { job.spr.done = true; q.shift(); }
        }
    }

    // ---- The frame -----------------------------------------------------------------

    camNow() { return this.cam + (this.scrollNow - 0.5) * 10; }
    frame(now) {
        if (!this.running) return;
        this.frameId = requestAnimationFrame(t => this.frame(t));
        const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0.016);
        this.last = now;
        if (!this.F) return;
        const c = this.config;
        this.time += dt;
        // The street passes; a drag shoves it and lets go.
        if (!this.drag) { this.cam += (c.speed * 1.0 + this.push) * dt; this.push *= Math.exp(-dt * 1.6); if (Math.abs(this.push) < 0.01) this.push = 0; }
        if (this.street.lots.length) this.cam = Math.max(this.cam, this.street.lots[0].x + 5);       // a drag back stops where the street it remembers does
        this.scrollNow += (this.scroll - this.scrollNow) * Math.min(1, dt * 8);
        this.camSpeed = this.drag ? 0 : c.speed + this.push;
        this.ensure();
        if (!this.cast && typeof HumbugCast !== 'undefined') this.cast = new HumbugCast(this);
        this.cast && this.cast.update(dt);
        this.windows(dt);
        this.weather(dt);
        this.draw();
        this.bake(HumbugLogic.clamp(1000 / (this.host.quality?.fps || 60) * 0.35, 4, 10));
    }

    // Windows come on and go off of their own accord, slowly.
    windows(dt) {
        const m = this.items.lot;
        if (!m) return;
        const change = this.config.windowsChange && Math.random() < dt * 0.35;
        let pick = change ? Math.floor(Math.random() * m.size) : -1;
        for (const it of m.values()) {
            if (pick-- === 0 && it.s.windows.length) { const i = Math.floor(Math.random() * it.s.windows.length), w = it.s.windows[i]; if (w.kind === 'sash' || w.kind === 'dormer' || w.kind === 'arch') if (!w.mean) it.on[i] = !it.on[i]; }
            for (let i = 0; i < it.on.length; i++) { const want = it.on[i] ? 1 : 0; if (it.fade[i] !== want) it.fade[i] = HumbugLogic.clamp(it.fade[i] + Math.sign(want - it.fade[i]) * dt * 2.5); }
        }
    }

    flakeCount() { const F = this.F; return Math.round(260 * Math.min(2.2, F.W * F.H / 1.3e6) * this.density()); }
    seedSnow() {
        const F = this.F, n = this.flakeCount();
        this.flakes = [];
        for (let i = 0; i < n; i++) this.flakes.push({ x: Math.random() * F.W, y: Math.random() * F.H, d: Math.random(), ph: Math.random() * 6.28 });
    }
    weather(dt) {
        const F = this.F, c = this.config, wind = (c.wind + this.gust * 3) * 26, sp = this.camSpeed * F.ppm;
        this.gust = Math.max(0, this.gust - dt * 0.4);
        for (const f of this.flakes) {
            const k = 0.35 + f.d * 0.9;
            f.y += (26 + 60 * f.d) * dt * (0.7 + 0.3 * c.snowfall);
            f.x += (-wind * k - sp * (0.25 + f.d * 1.1) + Math.sin(this.time * 1.3 + f.ph) * 8 * k) * dt;
            if (f.y > F.H + 4) { f.y = -4; f.x = Math.random() * F.W; }
            if (f.x < -6) f.x += F.W + 12; else if (f.x > F.W + 6) f.x -= F.W + 12;
        }
        // Smoke: a puff from every chimney in the picture, now and then.
        if (c.smoke) {
            this.smokeAt = (this.smokeAt || 0) - dt;
            if (this.smokeAt <= 0) {
                this.smokeAt = 0.22 / Math.max(0.3, this.density());
                for (const layer of ['lot', 'back']) {
                    const m = this.items[layer]; if (!m || !m.size) continue;
                    const its = [...m.values()].filter(it => it.rec && it.rec.smokes.length); if (!its.length) continue;
                    const it = its[Math.floor(Math.random() * its.length)], s = it.rec.smokes[Math.floor(Math.random() * it.rec.smokes.length)];
                    if (this.puffs.length < 90) this.puffs.push({ layer, it, x: s[0], y: s[1], big: s[2], age: 0, life: 3 + Math.random() * 3, r: Math.random() });
                }
            }
        }
        for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i]; p.age += dt; if (p.age > p.life || !this.items[p.layer]?.has(p.it.s.i)) this.puffs.splice(i, 1); }
    }

    // Where a layer's metre x and height y are on the screen (CSS px).
    sx(layer, x) { const l = this.F.layers[layer]; return (x - this.camNow() * l.p / l.s) * l.ppm; }
    put(ctx, layer, it, spr = it.spr) {
        const F = this.F, l = F.layers[layer], res = this.res;
        if (it.px) { ctx.drawImage(spr.cv, this.sx(layer, it.x), F.yb - spr.y1, spr.cv.width / res, spr.cv.height / res); return; }
        const sc = spr.k / (l.ppm * res);                               // a lamp is drawn a little larger than the houses
        ctx.drawImage(spr.cv, this.sx(layer, it.x) + spr.x0 * l.ppm * sc, l.footY - spr.y1 * l.ppm * sc, spr.cv.width / res, spr.cv.height / res);
    }

    draw() {
        const ctx = this.ctx, F = this.F, { W, H } = F, P = HumbugPens, c = this.config, t = this.time;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        if (!this.sky) this.sky = this.paintSky();
        ctx.drawImage(this.sky, 0, 0, W, H);
        const halo = P.halo('#ffc070'), S = P.STYLES[c.style]?.params || P.STYLES.painted.params;
        const twinkle = (layer, it, n) => {
            const b = it.rec && it.rec.bulbs; if (!b || !b.length) return;
            const l = F.layers[layer], ox = this.sx(layer, it.x), k = it.px ? 1 : l.ppm, fy = it.px ? F.yb : l.footY;
            ctx.globalCompositeOperation = 'lighter';
            for (let j = 0; j < n; j++) { const q = b[(Math.floor(t * 2.2 + j * 0.37) * 7919 + j * 104729 + Math.abs(it.s.i) * 31) % b.length], rr = q[3] * (it.px ? F.layers.hill.ppm : 1) * k * 5.5, a = 0.5 + 0.5 * Math.sin(t * 7 + j); ctx.globalAlpha = 0.75 * a * S.glow; ctx.drawImage(P.halo(q[2]), ox + q[0] * k - rr, fy - q[1] * k - rr, rr * 2, rr * 2); }
            ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        };
        for (const layer of ['mount', 'hill', 'back']) {
            const m = this.items[layer]; if (!m) continue;
            for (const it of m.values()) this.put(ctx, layer, it);
            if (layer === 'back') for (const it of m.values()) twinkle(layer, it, 3);
            this.smoke(ctx, layer);
        }
        // The front street: each lot, then its lit windows and their halos.
        const lots = this.items.lot, l = F.layers.lot, res = this.res;
        if (lots) for (const it of lots.values()) {
            this.put(ctx, 'lot', it);
            const ox = this.sx('lot', it.x), spr = it.lit;
            if (spr) for (let i = 0; i < it.rects.length; i++) {
                const a = i < it.fade.length ? it.fade[i] : 1; if (a <= 0) continue;
                const [rx, ry, rw, rh] = it.rects[i], sk = spr.skew * (ry + rh / 2);
                ctx.globalAlpha = a;
                ctx.drawImage(spr.cv, (rx + sk - spr.x0) * spr.k, (spr.y1 - ry - rh) * spr.k, rw * spr.k, rh * spr.k, ox + (rx + sk) * l.ppm, l.footY - (ry + rh) * l.ppm, rw * l.ppm, rh * l.ppm);
                const w = it.s.windows[i], big = w && (w.kind === 'shop' || w.kind === 'bow'), rr = Math.max(rw, rh) * (big ? 1.15 : 1.5) * l.ppm;
                ctx.globalAlpha = a * (w && w.mean ? 0.2 : big ? 0.5 : 0.42) * S.glow; ctx.globalCompositeOperation = 'lighter';
                ctx.drawImage(halo, ox + (rx + sk + rw / 2) * l.ppm - rr, l.footY - (ry + rh / 2) * l.ppm - rr, rr * 2, rr * 2);
                ctx.globalCompositeOperation = 'source-over';
            }
            ctx.globalAlpha = 1;
            twinkle('lot', it, it.spark > t ? 60 : 6);
        }
        this.cast && this.cast.drawBehind(ctx);
        this.smoke(ctx, 'lot');
        const ground = this.items.ground;
        if (ground) for (const it of ground.values()) this.put(ctx, 'ground', it);
        // Whoever is about, and the kerb's lamps among them by how near they stand.
        if (this.cast) this.cast.draw(ctx); else this.lamps(ctx);
        const fore = this.items.fore;
        if (fore) for (const it of fore.values()) { this.put(ctx, 'fore', it); twinkle('fore', it, 2); }
        this.snow(ctx, S);
    }
    lamps(ctx) { const m = this.items.lamp; if (m) for (const it of m.values()) this.lamp(ctx, it); }
    // A kerb's lamp and its flicker.
    lamp(ctx, it) {
        const F = this.F, L = HumbugLogic, G = L.GROUND, sc = L.laneScale(G.kerb), fy = F.y(G.kerb), x = this.sx('lot', it.x), spr = it.spr, res = this.res;
        ctx.drawImage(spr.cv, x + spr.x0 * F.ppm * sc, fy - spr.y1 * F.ppm * sc, spr.cv.width / res, spr.cv.height / res);
        const rr = 2.3 * F.ppm * sc * (0.94 + 0.06 * Math.sin(this.time * 9 + it.s.i * 2.1) + 0.04 * Math.sin(this.time * 23 + it.s.i));
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8 * (HumbugPens.STYLES[this.config.style]?.params.glow ?? 1);
        ctx.drawImage(HumbugPens.halo('#ffc878'), x - rr, fy - 3.45 * F.ppm * sc - rr, rr * 2, rr * 2);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    smoke(ctx, layer) {
        const F = this.F, l = F.layers[layer], img = HumbugPens.halo('#dfe6f6'), wind = this.config.wind + this.gust * 3;
        for (const p of this.puffs) {
            if (p.layer !== layer) continue;
            const k = l.ppm, f = p.age / p.life;
            let x, y;
            x = this.sx(layer, p.it.x) + (p.x - wind * (0.5 + p.r) * p.age * p.age * 0.12 - this.camSpeed * 0.1 * p.age) * k; y = l.footY - (p.y + p.age * (0.55 + p.r * 0.3) * (p.big === 1 ? 1.5 : 1)) * k;
            const size = (0.3 + f * (p.big === 1 ? 2.2 : p.big === 2 ? 0.8 : 1.1)) * k;
            ctx.globalAlpha = 0.34 * Math.sin(Math.min(1, f * 4) * 1.57) * (1 - f) * (layer === 'lot' ? 1 : 0.6);
            ctx.drawImage(img, x - size, y - size, size * 2, size * 2);
        }
        ctx.globalAlpha = 1;
    }
    snow(ctx, S) {
        const c = this.config, n = Math.round(this.flakes.length * Math.min(1, c.snowfall / 2 + (c.snowfall > 0 ? 0.08 : 0)) * 1), u = this.F.ppm / 37.5, size = c.flakeSize || 1;
        if (S.snow === 'soft' || S.snow === 'fluffy') {
            const img = HumbugPens.halo('#ffffff');
            for (let i = 0; i < n; i++) { const f = this.flakes[i], r = (1.2 + f.d * f.d * 4.2) * u * size * (S.snow === 'fluffy' ? 1.25 : 1); ctx.globalAlpha = 0.35 + f.d * 0.5; ctx.drawImage(img, f.x - r * 1.6, f.y - r * 1.6, r * 3.2, r * 3.2); }
        } else {
            ctx.fillStyle = '#ffffff';
            const round = S.snow === 'studs';
            for (let i = 0; i < n; i++) {
                const f = this.flakes[i], r = (1.3 + f.d * f.d * 3.4) * u * size; ctx.globalAlpha = 0.6 + f.d * 0.4;
                if (round && r > 2.2) { ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.3); ctx.fill(); ctx.fillStyle = '#c9d6ee'; ctx.beginPath(); ctx.arc(f.x + r * 0.15, f.y + r * 0.2, r * 0.62, 0, 6.3); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.6, 0, 6.3); ctx.fill(); }
                else if (r > 2) { ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, 6.3); ctx.fill(); } else ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
            }
        }
        ctx.globalAlpha = 1;
    }

    // The sky: painted once a size and a look. It does not pass (the stars are too far).
    paintSky() {
        const F = this.F, P = HumbugPens, c = this.config, hour = P.HOURS[c.hour] || P.HOURS.dusk, res = Math.min(this.res, 1.5), W = F.W, H = F.H, L = HumbugLogic;
        const style = P.STYLES[c.style] || P.STYLES.painted, S = style.params;
        const pen = P.open(c.style, c.hour, W * res, H * res, this.penOptions('sky', 77, { ppm: res, ox: 0, oy: H * res }));
        const g = pen, r = L.rng(this.seed + 3), stops = hour.sky, top = H, low = F.Hu - F.mount.lo * F.ppm;      // the mountains' foot, from the top
        const bands = S.inks ? 9 : S.bricks ? 14 : 36;
        for (let i = 0; i < bands; i++) {
            const f = (i + 0.5) / bands, y0 = H - (i + 1) / bands * low - (i === bands - 1 ? H : 0), y1 = H - i / bands * low, s = f * (stops.length - 1), a = Math.floor(s);
            g.rect(0, Math.max(0, y0) - 0.5, W, y1 - Math.max(0, y0) + 1, P.mix(P.rgb(stops[a]), P.rgb(stops[Math.min(stops.length - 1, a + 1)]), s - a), { emit: true, edge: false, wob: 0 });
        }
        if (c.stars) for (let i = 0, n = Math.round(W * H / 5200 * hour.stars); i < n; i++) { const y = H - r() ** 1.5 * low * 0.9, s = (0.5 + r() * r() * 1.6) * (S.inks || S.bricks ? 1.8 : 1); g.dot(r() * W, y, s, r.pick(['#ffffff', '#dfe8ff', '#fff2d8']), { emit: true, edge: false, a: 0.35 + r() * 0.65 }); }
        if (c.moon) { const mx = W * 0.8, my = H - low * 0.3, mr = Math.min(W, H) * 0.045; g.glow(mx, my, mr * 5, '#cfe0ff', 0.55); g.dot(mx, my, mr, '#f4f1e0', { emit: true }); g.dot(mx - mr * 0.3, my + mr * 0.2, mr * 0.2, '#dcd8c4', { emit: true, edge: false }); g.dot(mx + mr * 0.3, my - mr * 0.3, mr * 0.14, '#dcd8c4', { emit: true, edge: false }); }
        g.glow(W * 0.3, H - low, Math.max(W * 0.55, low * 1.4), hour.glow, 0.5);
        // A few long clouds, low.
        for (let i = 0; i < 7; i++) { const x = r() * W, y = H - low * (0.5 + r() * 0.42), w = (140 + r() * 320) * F.ppm / 37.5; g.ell(x, y, w, w * 0.045 + 3, c.hour === 'night' ? '#2a3a66' : '#7a7aa8', { emit: true, edge: false, a: 0.4 }); }
        const work = pen.close();
        if (work) this.queue.push({ spr: this.skyJob = {}, work });
        return pen.canvas;
    }

    // ---- Hands ------------------------------------------------------------------------

    // A tap: whoever is there first, then the window, door, tree or bell behind them; the sky snows.
    tapAt(px, py) {
        const F = this.F, L = HumbugLogic;
        if (this.cast && this.cast.tap(px, py)) return true;
        const m = this.items.lot, l = F.layers.lot;
        if (m) for (const it of m.values()) {
            const x = (px - this.sx('lot', it.x)) / l.ppm, y = (l.footY - py) / l.ppm, s = it.s;
            if (x < 0 || x > s.w || y < 0 || y > s.top) continue;
            if (this.cast && this.cast.special(it, x, y)) return true;
            for (let i = 0; i < s.windows.length; i++) { if (s.windows[i].kind === 'belfry') continue; const [rx, ry, rw, rh] = it.rects[i]; if (x >= rx - 0.15 && x <= rx + rw + 0.15 && y >= ry - 0.15 && y <= ry + rh + 0.15) { it.on[i] = !it.on[i]; this.cast && this.cast.windowTapped(it, i); return true; } }
            if (this.cast && this.cast.lotTapped(it, x, y)) return true;
        }
        if (py < F.y(L.GROUND.base + 9)) { this.flurry(); return true; }
        return false;
    }
    flurry() { this.gust = 1; for (const f of this.flakes) if (Math.random() < 0.5) f.y -= Math.random() * 60; }
    nextLook() {
        const looks = Object.keys(HumbugPens.STYLES), c = this.config;
        const config = { ...c, style: looks[(looks.indexOf(c.style) + 1) % looks.length] };
        WP.settings.save(config); this.applySettings(config);
        return { painted: '🎨 Painted', bricks: '🧱 Toy bricks', storybook: '📖 Storybook', picturebook: '✏️ Picture-book' }[config.style];
    }
    repaintKey() { this.repaint(); }
    merry() { this.cast && this.cast.merry(); }
    bells() { if (this.cast && !this.cast.bells()) return 'No church in sight'; }
}
