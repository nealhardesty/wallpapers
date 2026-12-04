// ============================================================================
// Im-paw-sible Tower (SPEC §10.49): a single-screen climbing game in a
// giant house, in the spirit of Pixel Quest. A villain has run off with the
// treats and climbed to the top of something tall; a hero climbs after it,
// collecting treats, and every treat brings a friend to the trail behind.
// It plays itself; arrows or WASD and Space, a tap and a drag, or Pixel
// Quest's on-screen controller take over at once, and the autoplay comes
// back after ten quiet seconds. Enter or the controller's button pauses.
//
// The game is drawn at its own pixel size (a few hundred pixels across) into
// a small canvas and blown up by a whole number in one copy. The rules are
// tower-logic.js and tower-game.js (no DOM, unit-tested); the art is
// tower-art.js over Pixel Quest's heroes, hats and companions.
// ============================================================================

class ImpawsibleTowerAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.listeners = [];
        this.keys = new Set();
        this.acc = 0;
        this.time = 0;
        this.frames = 0;
        this.paused = false;
        this.touch = null;
    }

    // ---- Lifecycle ------------------------------------------------------------------------
    start() {
        if (this.running) return;
        this.running = true;
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'tower-canvas';
        Object.assign(this.canvas.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none', imageRendering: 'pixelated' });
        document.body.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.low = document.createElement('canvas');
        this.g = this.low.getContext('2d');
        this.bank = new TowerArt.Bank(this.config.palette);
        this.setupTouch();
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
        this.destroyTouch();
        this.canvas.remove();
        this.canvas = this.ctx = null;
    }

    // The heroes Pixel Quest has, as the game needs them
    heroTable() {
        const out = {};
        for (const [key, h] of Object.entries(QuestArt.HEROES)) out[key] = { speed: h.speed, currency: h.currency, variants: h.variants.length, name: h.name };
        return out;
    }

    newGame(first = false) {
        const seed = (Math.random() * 4294967296) >>> 0;
        this.game = new TowerGame({ W: this.W, H: this.playH, config: this.config, date: this.host.now(), seed, heroes: this.heroTable(), density: this.host.quality.density });
        this.stageKey = null;
        if (first) {
            // Alive on the first frame: a few seconds already played
            this.game.phase = 'play';
            for (let i = 0; i < 60 * 5; i++) this.game.step();
            this.game.banner = { text: this.game.level.name, sub: TowerLogic.ROOMS[this.game.room].name, t: 3 };
        }
    }

    // ---- Size: whole-number pixels --------------------------------------------------------
    layout() {
        const dpr = window.devicePixelRatio || 1;
        const cw = Math.max(1, Math.round(innerWidth * dpr)), ch = Math.max(1, Math.round(innerHeight * dpr));
        // The controller at the bottom sits over the floor, below the ground
        const inset = Math.round(Math.max(this.host.insets.bottom || 0, this.touchReserve()) * dpr);
        const portrait = innerWidth < innerHeight * 0.85;
        const s = Math.max(1, portrait ? Math.round(cw / 190) : Math.round((ch - inset) / 240));
        this.s = s;
        this.canvas.width = cw; this.canvas.height = ch;
        this.W = Math.ceil(cw / s); this.lowH = Math.ceil(ch / s);
        this.playH = Math.max(120, Math.floor((ch - inset) / s));
        this.low.width = this.W; this.low.height = this.lowH;
        this.g.imageSmoothingEnabled = false;
        this.ctx.imageSmoothingEnabled = false;
        this.stageKey = null;
        if (this.game) this.game.resize(this.W, this.playH);
    }

    // ---- Input --------------------------------------------------------------------------------
    listen() {
        const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); this.listeners.push(() => target.removeEventListener(type, fn, opts)); };
        on(window, 'resize', () => { clearTimeout(this.resizeTimer); this.resizeTimer = setTimeout(() => this.running && this.layout(), 200); });
        if (this.host.params.thumb) return;
        const MAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', ' ': 'jump' };
        const push = () => {
            const k = this.keys;
            this.game.input({ dir: (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), up: k.has('up'), down: k.has('down') });
        };
        on(document, 'keydown', e => {
            if (!this.config.keyboard || e.metaKey || e.ctrlKey || e.altKey || e.target?.closest?.('input, select, textarea')) return;
            if (e.key === 'Escape') { this.keys.clear(); this.game.release(); this.setPaused(false); return; }
            if (e.key === 'Enter') { e.preventDefault(); this.setPaused(!this.paused); return; }
            const k = MAP[e.key] || MAP[e.key.toLowerCase?.()];
            if (!k) return;
            e.preventDefault();
            this.setPaused(false);
            if (k === 'jump') { if (!e.repeat) this.game.input({ jump: true }); return; }
            this.keys.add(k);
            push();
        });
        on(document, 'keyup', e => {
            const k = MAP[e.key] || MAP[e.key.toLowerCase?.()];
            if (!k || k === 'jump' || !this.keys.has(k)) return;
            this.keys.delete(k);
            push();
        });
        on(window, 'blur', () => { if (this.keys.size) { this.keys.clear(); push(); } });
        // Taps and drags (never Android's page swipes): tap to jump, drag to steer
        let from = null;
        const steer = (x, y) => {
            const dx = x - from.x, dy = y - from.y, dead = 14;
            this.game.input({ dir: Math.abs(dx) > dead && Math.abs(dx) > Math.abs(dy) * 0.6 ? Math.sign(dx) : 0, up: dy < -dead && Math.abs(dy) > Math.abs(dx) * 0.6, down: dy > dead && Math.abs(dy) > Math.abs(dx) * 0.6 });
        };
        this.listeners.push(this.host.gestures({
            tap: () => { if (this.config.touch) { this.setPaused(false); this.game.input({ jump: true }); } },
            start: (x, y) => { if (this.config.touch) { from = { x, y }; this.setPaused(false); } },
            move: (x, y) => { if (this.config.touch && from) steer(x, y); },
            end: () => { if (from) { from = null; this.game.input({ dir: 0, up: false, down: false }); } },
        }));
    }

    // ---- Settings and keys ---------------------------------------------------------------------
    applySettings(config) {
        const before = this.config;
        this.config = config;
        if (!this.game) return;
        this.game.config = config;
        const changed = keys => keys.some(k => JSON.stringify(before[k]) !== JSON.stringify(config[k]));
        if (changed(['palette'])) { this.bank = new TowerArt.Bank(config.palette); this.stageKey = null; }
        if (changed(['seasonal'])) this.stageKey = null;
        if (changed(['touchControls', 'touchScale', 'touchPosition', 'touchSwap'])) { this.setupTouch(); this.layout(); }
        if (changed(['hero', 'heroVariant', 'villain', 'room', 'levels', 'xmasTree'])) this.newGame(true);
    }

    // ---- The on-screen controller (Pixel Quest's, quest/quest-touch.js) ------------------------
    // The pad walks and climbs (up only climbs where there's something to
    // climb; down drops through a shelf); the big button jumps; the paw
    // gives the hero back to the autoplay; pause and settings sit above.
    setupTouch() {
        this.destroyTouch();
        const c = this.config;
        if (!c.touchControls || this.host.params.thumb) return;
        const game = () => this.game;
        const take = () => this.setPaused(false);
        const ctl = QuestTouch.create({
            id: 'tower-touch',
            settings: c,
            isolate: true,                        // a thumb on the pad is never also a tap or a drag
            bottom: this.host.insets.bottom || 0, // and never on Android's gesture bar
            pad: {
                press: take,
                move: () => {},
                set: d => game().input({ dir: (d.right ? 1 : 0) - (d.left ? 1 : 0), up: d.up, down: d.down }),
                release: () => { const m = game().manual; m.dir = 0; m.up = m.down = false; },
            },
            rows: [
                [
                    { name: 'pause', cls: 'qt-mini', glyph: '\u23f8\ufe0f', label: 'Pause', press: () => this.setPaused(!this.paused) },
                    { cls: 'qt-mini', glyph: '\u2699\ufe0f', label: 'Settings', press: () => WP.stage.openPanel() },
                ],
                [
                    { name: 'auto', cls: 'qt-mini qt-auto', glyph: '\ud83d\udc3e', label: 'Let it play (the autoplay takes over)', press: () => { this.keys.clear(); game().release(); take(); } },
                    { name: 'jump', cls: 'qt-act qt-jump', glyph: '\u2b06\ufe0f', label: 'Jump', press: () => { take(); game().input({ jump: true }); } },
                ],
            ],
        });
        this.touch = { root: ctl.root, pad: ctl.root.querySelector('.qt-pad'), acts: ctl.root.querySelector('.qt-acts'), buttons: ctl.buttons, destroy: ctl.destroy };
        this.syncTouchPause();
    }
    destroyTouch() { if (this.touch) { this.touch.destroy(); this.touch = null; } }

    // CSS px the controller covers along the bottom (0 unless it sits there)
    touchReserve() {
        if (!this.touch || (this.config.touchPosition || 'bottom') !== 'bottom') return 0;
        const top = Math.min(this.touch.pad.getBoundingClientRect().top, this.touch.acts.getBoundingClientRect().top);
        return Math.max(0, innerHeight - top + 4);
    }
    // CSS px it covers along the top, where the HUD lives
    touchTop() {
        if (!this.touch || this.config.touchPosition !== 'top') return 0;
        return Math.max(this.touch.pad.getBoundingClientRect().bottom, this.touch.acts.getBoundingClientRect().bottom) + 2;
    }

    // Enter and the pause button share one flag. Paused, nothing steps and
    // no frames come; anything that takes over resumes.
    setPaused(on) {
        if (this.paused === on) return;
        this.paused = on;
        this.last = 0;
        if (!on) this.host.idleUntil(0);
        this.syncTouchPause();
    }
    syncTouchPause() {
        const b = this.touch?.buttons.pause;
        if (!b) return;
        b.textContent = this.paused ? '\u25b6\ufe0f' : '\u23f8\ufe0f';
        const label = this.paused ? 'Resume' : 'Pause';
        b.title = label;
        b.setAttribute('aria-label', label);
    }
    save() { WP.settings.save(this.config); }

    nextVillain() {
        // In turn through the villains in rotation now (the seasonal ones in season)
        const order = this.config.villain === 'rotate' ? this.game.villainsNow() : TowerLogic.VILLAIN_ORDER;
        const i = (order.indexOf(this.game.villainKey) + 1) % order.length;
        if (this.config.villain !== 'rotate') { this.config = { ...this.config, villain: order[i] }; this.save(); this.game.config = this.config; }
        this.game.villainTurn = i;
        this.game.newGame();
        return TowerLogic.VILLAINS[this.game.villainKey].name;
    }
    nextHero() {
        const keys = Object.keys(QuestArt.HEROES);
        const pool = TowerLogic.heroPool(this.config.hero, keys);
        const list = pool.length > 1 ? pool : keys;
        const next = list[(list.indexOf(this.game.heroKey) + 1) % list.length];
        if (pool.length <= 1) { this.config = { ...this.config, hero: next, heroVariant: 0 }; this.save(); this.game.config = this.config; }
        this.game.heroKey = next;
        this.game.variant = 0;
        this.game.M = TowerLogic.moves(next, QuestArt.HEROES[next].speed);
        this.game.treatKinds = TowerLogic.treatsFor(next, QuestArt.HEROES[next].currency);
        this.game.shrug = this.game.M.shrug;
        this.game.ai.route = null;
        const h = QuestArt.HEROES[next];
        return `${h.icon} ${h.name}${TowerLogic.MOVES[next]?.note ? `: ${TowerLogic.MOVES[next].note}` : ''}`;
    }
    nextPalette() {
        const keys = Object.keys(TowerArt.FILTERS);
        const next = keys[(keys.indexOf(this.config.palette) + 1) % keys.length];
        this.applySettings({ ...this.config, palette: next });
        this.save();
        return TowerArt.FILTERS[next].name;
    }
    nextRoom() {
        const rooms = ['tour', ...TowerLogic.HOUSE, 'tree'];
        const next = rooms[(rooms.indexOf(this.config.room) + 1) % rooms.length];
        this.applySettings({ ...this.config, room: next });
        this.save();
        return next === 'tour' ? 'Up through the house' : TowerLogic.ROOMS[next].name;
    }
    nextHat() {
        const keys = Object.keys(QuestArt.HATS);
        const next = keys[(keys.indexOf(this.config.hat) + 1) % keys.length];
        this.config = { ...this.config, hat: next };
        this.game.config = this.config;
        this.save();
        return QuestArt.HATS[next].name;
    }
    laser() { this.game.laserNow(); return 'A laser pointer!'; }
    newGameKey() { this.game.newGame(); return `${TowerLogic.VILLAINS[this.game.villainKey].name} has the treats!`; }

    // ---- Quality and pause ------------------------------------------------------------------
    onQuality(q) { if (this.game) this.game.density = q.density; }
    onResume() { this.last = 0; }
    onPause() { this.last = 0; }

    // ---- The loop ---------------------------------------------------------------------------
    frame(now) {
        if (!this.running) return;
        this.frameId = requestAnimationFrame(t => this.frame(t));
        if (this.paused) {
            // Paint once with the overlay, then no frames until something resumes
            this.draw();
            this.host.idleUntil();
            return;
        }
        const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
        this.last = now;
        this.time += dt;
        this.acc += dt * (this.config.gameSpeed || 1);
        let n = 0;
        while (this.acc >= TowerLogic.STEP && n++ < 24) { this.game.step(TowerLogic.STEP); this.acc -= TowerLogic.STEP; }
        if (n >= 24) this.acc = 0;
        if (this.game.best) this.keepBest(this.game.best), this.game.best = null;
        this.draw();
        this.frames++;
    }

    keepBest({ hero, score }) {
        const best = this.host.storage.get('best') || {};
        if (score > (best[hero] || 0)) { best[hero] = score; this.host.storage.set('best', best); }
    }

    // ---- Drawing --------------------------------------------------------------------------------
    stage() {
        const G = this.game, L = G.level;
        const season = this.config.seasonal ? TowerLogic.season(this.host.now()) : 'plain';
        const key = `${L.seed}:${L.W}:${L.H}:${this.lowH}:${this.config.palette}:${season}:${G.room}`;
        if (this.stageKey !== key) {
            this.stageKey = key;
            this.painted = TowerArt.paintStage(this.bank, L, season, this.lowH);
            this.bats = [];
            const n = Math.round(5 * this.host.quality.density);
            if (this.painted.deco.bats || this.painted.deco.butterflies) for (let i = 0; i < n; i++) this.bats.push({ x: Math.random() * L.W, y: 10 + Math.random() * L.H * 0.6, p: Math.random() * 6, v: 8 + Math.random() * 8 });
            this.flakes = [];
        }
        return this.painted;
    }

    draw() {
        const G = this.game, g = this.g, b = this.bank, t = this.time;
        if (G.phase === 'intermission') { this.drawIntermission(); this.blit(); return; }
        const P = this.stage();
        g.drawImage(P.bg, 0, 0);
        this.drawDeco(P.deco, t);
        const L = G.level;
        // Treats and power-ups
        for (const tr of L.treats) if (!tr.got) { const s = b.sprite(tr.kind); g.drawImage(s, Math.round(tr.x - s.width / 2), Math.round(tr.y - s.height / 2 + Math.sin(t * 3 + tr.bob) * 1.5)); }
        for (const p of L.powerups) if (!p.got) {
            const s = b.sprite(p.kind); g.drawImage(s, Math.round(p.x - s.width / 2), Math.round(p.y - s.height / 2 + Math.sin(t * 4) * 1.5));
            if (Math.floor(t * 4) % 2) this.px('#fcfcfc', p.x + 4, p.y - 5, 1, 1);
        }
        this.drawVillain(t);
        for (const z of G.hazards) this.drawHazard(z, t);
        this.drawFriends(t);
        this.drawHero(t);
        this.drawParticles();
        this.drawWords(t);
        this.drawHud();
        if (G.phase === 'card') this.drawCard();
        if (this.paused) this.drawPaused();
        this.blit();
    }

    drawPaused() {
        const L = this.game.level, g = this.g;
        g.globalAlpha = 0.55; this.px('#140c1c', 0, 0, this.W, this.lowH); g.globalAlpha = 1;
        const y = Math.round(L.H * 0.42);
        this.bankText('PAUSED', L.W / 2, y, '#fcfcfc', 'center');
        this.bankText(this.touch ? 'TAP PLAY TO RESUME' : 'ENTER TO RESUME', L.W / 2, y + 9, '#a8a8b4', 'center');
    }

    blit() {
        this.ctx.drawImage(this.low, 0, 0, this.W * this.s, this.lowH * this.s);
    }

    px(c, x, y, w, h) { const g = this.g; g.fillStyle = this.bank.css(c); g.fillRect(Math.round(x), Math.round(y), w, h); }

    drawDeco(d, t) {
        const L = this.game.level;
        for (const w of d.windows) {
            if (w.snow) for (let i = 0; i < 7; i++) { const x = w.x + ((i * 13 + Math.floor(t * 3) * (i % 3 ? 1 : 0)) % w.w), y = w.y + ((t * (6 + i % 3 * 3) + i * 9) % (w.h - 7)); this.px('#fcfcfc', x, y, 1, 1); }
            if (w.leaves) for (let i = 0; i < 3; i++) { const x = w.x + ((t * 9 + i * 11) % w.w), y = w.y + ((t * 5 + i * 13) % (w.h - 7)); this.px(i % 2 ? '#e85818' : '#fcb818', x, y, 2, 1); }
            if (w.petals) for (let i = 0; i < 3; i++) { const x = w.x + ((t * 7 + i * 11) % w.w), y = w.y + ((t * 4 + i * 13) % (w.h - 7)); this.px('#fcfcfc', x, y, 1, 1); }
            if (w.bats) { const x = w.x + ((t * 6) % (w.w + 10)) - 5, y = w.y + 8 + Math.sin(t * 3) * 3; if (x > w.x && x < w.x + w.w - 3) { this.px('#140c1c', x, y, 3, 1); this.px('#140c1c', x + (Math.floor(t * 8) % 2 ? 0 : 1), y - 1, 1, 1); } }
        }
        for (const l of d.lights) this.px(['#e83030', '#fcd800', '#38d838', '#3cbcfc'][(l.c + Math.floor(t * 1.5)) % 4], l.x, l.y, 2, 2);
        const BULB = ['#fce878', '#fc5838', '#58e858', '#58b8fc', '#fcfcfc'], DIM = ['#7c6418', '#7c2418', '#1c6c1c', '#1c4c7c', '#787878'];
        for (const k of d.twinkles) {
            const on = Math.sin(t * 2.2 + k.p) > -0.25;
            if (k.bulb) { this.px('#2c2c2c', k.x, k.y - 1, 1, 1); this.px(on ? BULB[k.c] : DIM[k.c], k.x - 1, k.y, 2, 2); if (on) this.px('#fcfcfc', k.x - 1, k.y, 1, 1); }
            else this.px(on ? BULB[k.c] : DIM[k.c], k.x, k.y, 1, 1);
        }
        if (d.star) {
            // The star: a soft glow that breathes, five points, a glint going round
            const s = d.star, k = Math.floor(t * 4) % 4, glow = 0.5 + 0.5 * Math.sin(t * 2);
            for (const [rr, a] of [[16, 0.08], [12, 0.12], [8, 0.18]]) {
                this.g.globalAlpha = a * (0.6 + 0.4 * glow);
                this.px('#fce878', s.x - rr, s.y - rr * 0.6, rr * 2, rr * 1.2); this.px('#fce878', s.x - rr * 0.6, s.y - rr, rr * 1.2, rr * 2);
            }
            this.g.globalAlpha = 1;
            this.px('#c88800', s.x - 1, s.y - 7, 3, 15); this.px('#c88800', s.x - 7, s.y - 1, 15, 3);
            this.px('#fcd800', s.x - 1, s.y - 6, 3, 13); this.px('#fcd800', s.x - 6, s.y - 1, 13, 3);
            this.px('#fcd800', s.x - 3, s.y - 3, 7, 7); this.px('#fce878', s.x - 2, s.y - 2, 5, 5); this.px('#fcfcfc', s.x - 1, s.y - 1, 2, 2);
            this.px('#fcd800', s.x - 4, s.y + 3, 2, 3); this.px('#fcd800', s.x + 3, s.y + 3, 2, 3);
            const glint = [[0, -9], [9, 0], [0, 9], [-9, 0]][k];
            this.px('#fcfcfc', s.x + glint[0], s.y + glint[1], 1, 1);
        }
        for (const f of d.fires) {
            if (f.kind === 'spin') { const a = t * 6; this.px('#fcfcfc', f.x + Math.cos(a) * 4, f.y + Math.sin(a) * 4, 2, 2); this.px('#e83030', f.x + Math.cos(a + 3) * 4, f.y + Math.sin(a + 3) * 4, 2, 2); continue; }
            for (let i = 0; i < 6; i++) {
                const x = f.x - f.w / 2 + (i + 0.5) * f.w / 6, h = 4 + Math.abs(Math.sin(t * 7 + i * 1.7)) * 7;
                this.px('#e83818', x - 1, f.y - h, 3, h); this.px('#fcb818', x, f.y - h * 0.6, 1, h * 0.6);
            }
        }
        for (const dr of d.drips) {
            const k = (t * 1.4) % 1;
            const below = TowerLogic.segBelow(L, dr.x, dr.y + 1);
            const yEnd = below ? TowerLogic.segY(below, dr.x) : dr.y + 30;
            this.px('#a8e4fc', dr.x, dr.y + (yEnd - dr.y) * k * k, 1, 2);
        }
        for (const bt of this.bats) {
            bt.x += bt.v * 0.016; if (bt.x > L.W + 6) bt.x = -6;
            const y = bt.y + Math.sin(t * 2 + bt.p) * 4, flap = Math.floor(t * 8 + bt.p) % 2;
            if (d.bats) { this.px('#2c1c3c', bt.x, y, 3, 2); this.px('#2c1c3c', bt.x - 2, y - flap, 2, 1); this.px('#2c1c3c', bt.x + 3, y - flap, 2, 1); }
            else { this.px(['#fcd800', '#fcfcfc', '#a858d8'][Math.floor(bt.p) % 3], bt.x - flap, y, 2, 2); this.px(['#fcd800', '#fcfcfc', '#a858d8'][Math.floor(bt.p) % 3], bt.x + 2 + flap, y, 2, 2); this.px('#2c2838', bt.x + 1, y, 1, 2); }
        }
    }

    drawHero(t) {
        const G = this.game, h = G.hero, g = this.g;
        const set = this.bank.hero(G.heroKey, G.variant, this.config.hat || 'none');
        if (h.invuln > 0 && G.phase === 'play' && Math.floor(t * 12) % 2) return;
        let img;
        const moving = Math.abs(h.vx) > 1;
        if (G.phase === 'clear' || G.phase === 'victory') img = set.down[Math.floor(t * 4) % 2];
        else if (h.state === 'climb') img = set.up[Math.floor(h.y / 4) % 2];
        else if (h.state === 'air') img = set[h.face < 0 ? 'left' : 'right'][1];
        else if (h.act === 'stare') img = set.up[0];
        else if (h.act === 'groom') img = set.down[Math.floor(t * 3) % 2];
        else if (h.act === 'bat' || h.distracted > 0) img = set[Math.floor(t * 8) % 2 ? 'left' : 'right'][Math.floor(t * 8) % 2];
        else if (moving) img = set[h.face < 0 ? 'left' : 'right'][Math.floor(h.x / 5) % 2];
        else img = set.down[0];
        const x = Math.round(h.x - 8), y = Math.round(h.y - 19);
        // Catnip: afterimages along the trail
        if (G.power.catnip > 0) {
            g.globalAlpha = 0.35;
            for (const k of [6, 12]) { const p = G.trail[k]; if (p) g.drawImage(img, Math.round(p.x - 8), Math.round(p.y - 19)); }
            g.globalAlpha = 1;
        }
        if (h.flat > 0) { g.drawImage(img, x - 2, y + 13, 20, 7); this.drawStars(h.x, h.y - 10, t); return; }
        if (h.slide) { g.drawImage(img, x - 1, y + 5, 18, 15); }
        else g.drawImage(img, x, y);
        if (h.stun > 0) this.drawStars(h.x, h.y - 18, t);
        if (h.sneeze > 0) this.px('#fcfcfc', h.x + h.face * 6, h.y - 9 + Math.sin(t * 20), 2, 1);
        if (h.slipT > 0) for (let i = 0; i < 3; i++) this.px('#fcfcfc', h.x - h.face * (8 + i * 3), h.y - 3 - i * 2, 2, 1);
        if (h.act === 'groom' && Math.floor(t * 3) % 2) this.px('#f8a8a8', h.x + 1, h.y - 9, 1, 1);
        // The laser's red dot, just ahead
        if (G.power.laser > 0) {
            const dx = h.face * (10 + Math.sin(t * 5) * 4), dy = -Math.abs(Math.sin(t * 3)) * 4;
            const lx = h.x + dx, ly = h.y - 3 + dy;
            this.g.globalAlpha = 0.45; this.px('#f83818', lx - 2, ly - 1, 5, 3); this.px('#f83818', lx - 1, ly - 2, 3, 5); this.g.globalAlpha = 1;
            this.px('#f80000', lx - 1, ly - 1, 3, 3); this.px('#fcfcfc', lx, ly, 1, 1);
        }
        if (h.act === 'bat' || h.distracted > 0) this.px('#fcfcfc', h.x + (Math.floor(t * 8) % 2 ? 6 : -7), h.y - 6, 1, 2);
    }

    drawStars(x, y, t) {
        for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; this.px('#fcd800', x + Math.cos(a) * 6, y + Math.sin(a) * 2, 1, 1); }
    }

    drawFriends(t) {
        const G = this.game, g = this.g;
        const n = Math.min(G.friends.length, 40);
        for (let i = n - 1; i >= 0; i--) {
            const p = G.friendAt(i);
            if (!p) continue;
            const art = this.bank.friend(G.friends[i]);
            const fr = Math.floor((t * 6 + i) % art.frames.length);
            const img = p.face < 0 ? art.flipped[fr] : art.frames[fr];
            const hop = G.phase === 'victory' || G.phase === 'clear' ? Math.abs(Math.sin(t * 8 + i)) * 4 : 0;
            g.drawImage(img, Math.round(p.x - 5), Math.round(p.y - 10 - hop - (art.fly ? 6 + Math.sin(t * 3 + i) * 2 : 0)));
        }
        if (G.friends.length > n) this.bankText(`+${G.friends.length - n}`, G.friendAt(n - 1).x, G.friendAt(n - 1).y - 16, '#fcfcfc', 'center');
    }

    drawVillain(t) {
        const G = this.game, v = G.villain, art = this.bank.villain(G.villainKey), g = this.g;
        const L = G.level;
        let x = v.x, y = v.y, face = v.face;
        const throwing = v.throwing > 0;
        if (v.mode === 'swoop') {
            // Off on a swoop: an empty perch and the sack alone
            this.drawSack(L.goal.x + L.goal.side * 10, v.y, t, false);
            return;
        }
        let img = face > 0 ? (throwing ? art.throwL : art.idleL) : (throwing ? art.throw : art.idle);
        let bob = Math.floor(t * 3) % 2;
        let look = null, rot = 0;
        if (v.mode === 'flee') {
            const k = G.phaseT, side = L.goal.side;
            const toward = side > 0 ? art.idleL : art.idle;
            switch (TowerLogic.VILLAINS[G.villainKey].gag) {
                case 'disguise': x = v.flee.x + side * k * 22; bob = Math.floor(k * 8) % 2; break;
                case 'battery': x = v.flee.x + side * Math.max(0, k - 0.8) * 12; if (Math.floor(k * 4) % 2) this.px('#f83838', x, y - 22, 3, 3); break;
                case 'monocle': x = v.flee.x + side * Math.max(0, k - 0.6) * 40; y -= 7; break;
                case 'insideout': if (k > 0.7) img = this.bank.sprite('sock'); x = v.flee.x + side * Math.max(0, k - 1.2) * 18; break;
                case 'raspberry': x = v.flee.x + side * k * 40; y = v.flee.y - Math.max(0, 90 * k - 60 * k * k); break;
                case 'shiny': x = v.flee.x + side * k * 30; y = v.flee.y - k * k * 40; img = this.bank.sprite('swoop', Math.floor(k * 8) % 2); break;
                case 'poof': if (k > 0.6) { img = null; } break;
                case 'sink': y = v.flee.y + Math.max(0, k - 0.6) * 16; if (k > 2.4) img = null; break;
                case 'popup': y = v.flee.y - Math.max(0, k - 0.8) ** 2 * 140; break;
                case 'wobble': x = v.flee.x + Math.sin(k * 28) * 2 * Math.min(1, k) + side * Math.max(0, k - 1.2) * 34; y = v.flee.y + Math.max(0, k - 1.9) ** 2 * 120; break;
                case 'statue': if (k < 1.6) look = 'stone'; else { img = toward; x = v.flee.x + side * (k - 1.6) * 26; y = v.flee.y - Math.abs(Math.sin(k * 9)) * 2; } break;
                case 'boil': x = v.flee.x + Math.sin(k * 30) * Math.min(1, k); y = v.flee.y - Math.max(0, k - 1) ** 2 * 50; break;
                case 'lamp': x = v.flee.x + Math.sin(k * 5) * 12; y = v.flee.y - k * k * 14; img = Math.floor(k * 8) % 2 ? art.throw : art.idle; break;
                case 'march': img = Math.floor(k * 4) % 2 ? (side > 0 ? art.throwL : art.throw) : toward; x = v.flee.x + side * Math.max(0, k - 0.3) * 16; bob = Math.floor(k * 6) % 2; break;
                case 'melt': look = 'melt'; break;
                case 'cartwheel': x = v.flee.x + side * k * 34; y = v.flee.y - 9; rot = k * 9 * side; break;
            }
            this.drawFleeGag(x, y, k, t);
        }
        if (img && rot) {
            // Head over heels
            g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(rot); g.drawImage(img, -img.width / 2, -img.height / 2); g.restore();
        } else if (img && look === 'melt') {
            // Down and down into a puddle: a carrot and two coals left on top
            const m = Math.min(1, G.phaseT / 2.4), h = Math.max(2, Math.round(img.height * (1 - m * 0.9))), w = Math.round(img.width + m * 8);
            this.px('#a8c8e8', x - 6 - m * 6, y - 1, 12 + m * 12, 2);
            g.drawImage(img, Math.round(x - w / 2), Math.round(y - h + 1), w, h);
            if (m >= 1) { this.px('#f88818', x - 3, y - 3, 3, 1); this.px('#2c2838', x + 1, y - 3, 1, 1); this.px('#2c2838', x + 3, y - 2, 1, 1); }
        } else if (img) {
            g.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height + 1 - (bob && v.mode !== 'flee' ? 1 : 0)));
            // Stock still: just a garden ornament, honest
            if (look === 'stone') {
                const stone = this.bank.get(`stone:${G.villainKey}`, () => this.bank.fix(QuestArt.silhouette(art.idle, '#a8a8b8')));
                g.globalAlpha = Math.min(0.75, G.phaseT * 1.5); g.drawImage(stone, Math.round(x - img.width / 2), Math.round(y - img.height + 1)); g.globalAlpha = 1;
            }
        }
        if (!v.burst) this.drawSack(L.goal.x + L.goal.side * 12, L.goal.seg !== undefined ? TowerLogic.segY(L.segs[L.goal.seg], L.goal.x) : v.y, t, true);
    }

    drawFleeGag(x, y, k, t) {
        const G = this.game, gag = TowerLogic.VILLAINS[G.villainKey].gag;
        if (gag === 'disguise') { this.px('#140c1c', x - 4, y - 11, 8, 1); this.px('#140c1c', x - 3, y - 9, 6, 2); this.px('#fcfcfc', x - 3, y - 12, 2, 1); this.px('#fcfcfc', x + 1, y - 12, 2, 1); }
        if (gag === 'battery' && Math.floor(k * 3) % 2) this.bankText('LOW BATTERY', x, y - 30, '#f83838', 'center');
        if (gag === 'monocle') { const s = this.bank.sprite('cheese', Math.floor(k * 8) % 2); this.g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - 1)); this.px('#fcc800', x + 3, y - 14 + Math.min(20, k * k * 30), 2, 2); }
        if (gag === 'raspberry') this.bankText('PBBBT!', x, y - 26, '#e83030', 'center');
        const v = G.villain;
        if (gag === 'sink' && k > 0.6) {
            for (let i = 0; i < 4; i++) this.px('#a8e4fc', x - 5 + i * 3, y - 16 - ((k * 18 + i * 5) % 16), 1, 1);
            if (k < 1.6) this.bankText('SQUEAK!', x, y - 28, '#fcd800', 'center');
        }
        if (gag === 'popup' && k > 0.8) {
            // The spring it left behind, and a boing
            for (let i = 0; i < 4; i++) this.px('#a8a8b8', v.flee.x - 3 + (i % 2) * 4, v.flee.y - 2 - i * 2, 3, 1);
            if (k < 1.8) this.bankText('BOING!', v.flee.x, v.flee.y - 26, '#fcfcfc', 'center');
        }
        if (gag === 'wobble' && k > 1.9 && k < 2.8) this.bankText('BLORP!', v.flee.x, v.flee.y - 20, '#d83020', 'center');
        if (gag === 'boil') {
            for (let i = 0; i < 3; i++) this.px('#e8e8f0', x - 9 - i * 2, y - 14 - i * 3 - ((k * 12) % 3), 2, 2);
            if (k > 0.5 && k < 2) this.bankText('WHEEEE!', x, y - 28, '#fcfcfc', 'center');
        }
        if (gag === 'lamp') {
            // The lamp she just can't resist, glowing above
            const lx = v.flee.x, ly = Math.max(6, v.flee.y - 54);
            this.g.globalAlpha = 0.25 + 0.15 * Math.sin(t * 6); this.px('#fce878', lx - 7, ly - 4, 14, 10); this.g.globalAlpha = 1;
            this.px('#5c5040', lx, ly - 8, 1, 4); this.px('#e8c048', lx - 3, ly - 4, 7, 3); this.px('#fcfcfc', lx - 1, ly - 1, 3, 2);
        }
        if (gag === 'cartwheel' && Math.floor(k * 8) % 2) { this.px('#fcd800', x - 8, y - 6, 1, 1); this.px('#fcd800', x + 8, y - 12, 1, 1); this.bankText('JINGLE!', x, y - 22, '#fcd800', 'center'); }
        if (gag === 'poof') {
            if (k > 0.6 && k < 0.7 && !this.poofed) { this.poofed = true; G.burst(x, y - 8, 'dust', 16); }
            if (k < 0.5) this.poofed = false;
            if (k > 0.6) { const crown = this.bank.sprite('cap'); this.g.drawImage(crown, Math.round(x - 3), Math.round(Math.min(y - 5, y - 30 + k * k * 30))); }
        }
    }

    drawSack(x, y, t, full) {
        const s = this.bank.sprite('sack');
        this.g.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height + 1));
        if (full && Math.floor(t * 2) % 3 === 0) this.px('#fcfcfc', x + 3, y - 10, 1, 1);
    }

    drawHazard(z, t) {
        const b = this.bank, g = this.g;
        const n = b.frames(z.k);
        const fr = n > 1 ? (z.m === 'roll' ? Math.floor(Math.abs(z.x) / 4) : Math.floor(t * 8)) % n : 0;
        let img = b.sprite(z.k, fr);
        if (z.dir > 0 && ['train', 'windup', 'henchvac', 'swoop', 'stinksock'].includes(z.k)) img = b.get(`flip:${z.k}:${fr}`, () => QuestArt.flipCanvas(img));
        // A snowball grows as it rolls
        const grow = TowerLogic.HAZARDS[z.k].grow && z.m === 'roll' ? z.r / TowerLogic.HAZARDS[z.k].r : 1;
        const w = Math.round(img.width * grow), h = Math.round(img.height * grow);
        if (grow !== 1) { g.drawImage(img, Math.round(z.x - w / 2), Math.round(z.y - h / 2), w, h); return; }
        let y = z.y;
        if (z.m === 'peel' || z.rest >= 0) y = z.y + z.r - h / 2 + 1;
        g.drawImage(img, Math.round(z.x - w / 2), Math.round(y - h / 2));
        if (z.k === 'stinksock' && Math.floor(t * 4) % 2) this.px('#78c838', z.x - 2, z.y - 8, 1, 2);
    }

    drawParticles() {
        const G = this.game;
        const COL = {
            spark: ['#fcfcfc', '#fce878'], star: ['#fcd800', '#fcfcfc'], dust: ['#c8c8d4', '#a8a8b8'], glitter: ['#fcd800', '#fcfcfc', '#78c8fc', '#e83030', '#78e878', '#fcfcfc'],
            confetti: ['#e83030', '#fcd800', '#38d838', '#3cbcfc', '#a858d8', '#f88818'], crumb: ['#d8a868'], drop: ['#a8e4fc'], leaf: ['#58d838', '#38a838'], fluff: ['#fcfcfc', '#e8e0d0'],
        };
        for (const p of G.particles) {
            if (p.k === 'swatted') {
                const img = this.bank.sprite(p.kind);
                this.g.drawImage(img, Math.round(p.x - img.width / 2), Math.round(p.y - img.height / 2));
                continue;
            }
            const cols = COL[p.k] || COL.spark;
            this.px(cols[p.c % cols.length], p.x, p.y, p.k === 'confetti' ? 2 : 1, 1);
        }
    }

    bankText(str, x, y, color, align) { return TowerArt.text(this.bank, this.g, str, x, y, color, { align }); }

    // A speech bubble that stays on the screen
    bubble(str, x, y, ink = '#140c1c') {
        const L = this.game.level;
        const words = String(str).toUpperCase().split(' ');
        const lines = []; let line = '';
        for (const w of words) { if ((line + ' ' + w).trim().length > 16 && line) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
        if (line) lines.push(line);
        const w = Math.max(...lines.map(l => l.length)) * 4 + 5, h = lines.length * 7 + 3;
        let bx = Math.round(Math.max(2, Math.min(L.W - w - 2, x - w / 2))), by = Math.round(y - h - 4);
        if (by < 2) by = 2;
        this.px('#140c1c', bx - 1, by - 1, w + 2, h + 2);
        this.px('#fcfcfc', bx, by, w, h);
        const tx = Math.max(bx + 2, Math.min(bx + w - 4, Math.round(x)));
        if (by + h + 3 <= y) { this.px('#fcfcfc', tx, by + h, 2, 2); this.px('#140c1c', tx + 2, by + h, 1, 2); this.px('#140c1c', tx, by + h + 2, 2, 1); }
        lines.forEach((l, i) => TowerArt.text(this.bank, this.g, l, bx + 3, by + 2 + i * 7, ink, { shadow: false }));
    }

    drawWords(t) {
        const G = this.game, h = G.hero, v = G.villain;
        for (const bb of G.bubbles) {
            if (bb.who === 'hero') this.bubble(bb.text, h.x, h.y - 20);
            else if (bb.who === 'villain' && v.mode !== 'swoop') {
                // On the tree, the bubble stands aside so the star still shows
                const aside = G.room === 'tree' && G.level.treeCone ? (v.x < G.level.treeCone.cx ? -40 : 40) : 0;
                this.bubble(bb.text, v.x + aside, v.y - (aside ? 6 : 20), '#6c2c98');
            }
        }
        for (const f of G.floaters) this.bankText(f.text, f.x, f.y, '#fce878', 'center');
        if (G.banner && G.phase !== 'card') {
            const L = G.level, y = Math.round(Math.min(L.H * 0.3, 52));
            const w = Math.max(G.banner.text.length, (G.banner.sub || '').length) * 4 + 10;
            this.g.globalAlpha = 0.82;
            this.px('#140c1c', L.W / 2 - w / 2, y - 4, w, G.banner.sub ? 20 : 13);
            this.g.globalAlpha = 1;
            this.bankText(G.banner.text, L.W / 2, y, '#fcfcfc', 'center');
            if (G.banner.sub) this.bankText(G.banner.sub, L.W / 2, y + 8, '#fcd800', 'center');
        }
    }

    drawHud() {
        const G = this.game, mode = this.config.hud;
        if (mode === 'off' || this.host.params.thumb) return;
        const g = this.g;
        // Below the controller, when it sits at the top
        const top = Math.ceil(this.touchTop() * (window.devicePixelRatio || 1) / this.s);
        g.save();
        g.translate(0, top);
        // A little dark tab behind the counts, so the digits read on any wall
        const treat = this.bank.sprite(G.treatKinds[0]);
        const lives = String(G.lives), friends = String(G.friends.length);
        const w = 12 + lives.length * 4 + 4 + treat.width + friends.length * 4 + 4;
        g.globalAlpha = mode === 'subtle' ? 0.55 : 0.75;
        this.px('#140c1c', 1, 1, w, 11);
        g.globalAlpha = mode === 'subtle' ? 0.85 : 1;
        g.drawImage(this.bank.sprite('icon:heart'), 1, 1);
        TowerArt.text(this.bank, g, lives, 12, 4, '#fcfcfc', { shadow: false });
        const tx = 12 + lives.length * 4 + 3;
        g.drawImage(treat, tx, 1);
        TowerArt.text(this.bank, g, friends, tx + treat.width, 4, '#fcfcfc', { shadow: false });
        // The bowl: how close the next friend is
        if (G.friends.length < TowerGame.CAP) {
            const every = G.friendRate.every, bw = w - 2;
            this.px('#140c1c', 1, 12, w, 2);
            this.px('#fcd800', 2, 12, Math.round(bw * Math.min(1, G.bowl / every)), 1);
        }
        if (mode === 'full') {
            const best = (this.host.storage.get('best') || {})[G.heroKey] || 0;
            this.bankText(`SCORE ${G.score}`, G.level.W - 4, 4, '#fcfcfc', 'right');
            this.bankText(`BEST ${Math.max(best, G.score)}`, G.level.W - 4, 11, '#fcd800', 'right');
            this.bankText(`STAGE ${G.stageNo + 1}/${G.stages.length}`, 3, 16, '#fcfcfc');
        }
        g.globalAlpha = 1;
        g.restore();
    }

    // A new game: the villain, big, with the sack, and what it said
    drawCard() {
        const G = this.game, L = G.level, g = this.g, V = TowerLogic.VILLAINS[G.villainKey];
        const w = Math.min(L.W - 12, 170), h = 62, x = Math.round(L.W / 2 - w / 2), y = Math.round(L.H * 0.32 - h / 2);
        g.globalAlpha = 0.9; this.px('#140c1c', x, y, w, h); g.globalAlpha = 1;
        this.px('#fcd800', x, y, w, 1); this.px('#fcd800', x, y + h - 1, w, 1);
        const art = this.bank.villain(G.villainKey).idle;
        g.drawImage(art, Math.round(L.W / 2 - art.width), y + 4, art.width * 2, art.height * 2);
        const sack = this.bank.sprite('sack'); g.drawImage(sack, Math.round(L.W / 2 + art.width + 2), y + 24);
        const words = V.intro.split(' '), lines = []; let line = '';
        for (const wd of words) { if ((line + ' ' + wd).trim().length * 4 > w - 8) { lines.push(line); line = wd; } else line = (line + ' ' + wd).trim(); }
        lines.push(line);
        lines.forEach((l, i) => this.bankText(l, L.W / 2, y + 46 + i * 7 - (lines.length - 1) * 4, '#fcfcfc', 'center'));
    }

    // Between stages: the house at night, from the garden (SPEC §10.49.5).
    // The villain's shadow climbs from the room just cleared to the next,
    // each window lighting as it passes behind, until it leans out of the
    // last one with the sack to gloat (out of the round attic window before
    // the last room). The hero and the friends wait on the porch, looking up.
    drawIntermission() {
        const G = this.game, g = this.g, W = this.W, H = this.lowH, t = this.time;
        const season = this.config.seasonal ? TowerLogic.season(this.host.now()) : 'plain';
        const key = `${G.gameNo}:${W}:${H}:${this.config.palette}:${season}:${G.stages.join()}`;
        if (this.houseKey !== key) { this.houseKey = key; this.house = TowerArt.paintHouse(this.bank, W, H, G.stages, season); }
        const P = this.house;
        g.drawImage(P.cv, 0, 0);
        // The night moving: stars, chimney smoke, the porch lamp
        for (const s of P.stars) {
            const v = Math.sin(t * 2.3 + s.p * 3);
            if (v > 0.55) this.px('#fcfcfc', s.x, s.y, 1, 1);
            if (s.big && v > 0.85) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) this.px('#a8b8e8', s.x + dx, s.y + dy, 1, 1);
        }
        for (let i = 0; i < 4; i++) {
            const k = (t * 0.3 + i / 4) % 1, s = 1 + Math.round(k * 3);
            g.globalAlpha = 0.5 * (1 - k);
            this.px('#b8b8c8', P.chimney.x - s / 2 + Math.sin(k * 5 + i) * 2 + k * 8, P.chimney.y - k * 28, s, s);
        }
        g.globalAlpha = 0.16 + 0.05 * Math.sin(t * 11) * Math.sin(t * 3);
        this.px('#fce878', P.lamp.x - 5, P.lamp.y - 4, 11, 10);
        g.globalAlpha = 1;
        // The season: lights along the eaves, flickering jack-o'-lanterns, bats about the moon
        for (const l of P.lights) this.px(['#e83030', '#fcd800', '#38d838', '#3cbcfc'][(l.c + Math.floor(t * 1.5)) % 4], l.x, l.y, 1, 1);
        for (const [i, l] of P.lanterns.entries()) { const c = Math.sin(t * 9 + i * 2) > -0.3 ? '#fce040' : '#f8a838'; this.px(c, l.x - 1, l.y - 1, 1, 1); this.px(c, l.x + 1, l.y - 1, 1, 1); this.px(c, l.x - 1, l.y + 1, 3, 1); }
        if (P.bats) for (let i = 0; i < 3; i++) {
            const a = t * 0.8 + i * 2.1, x = P.moon.x + Math.cos(a) * (16 + i * 5), y = P.moon.y + 4 + Math.sin(a) * 8, f = Math.floor(t * 8 + i) % 2;
            this.px('#140c1c', x, y, 2, 1); this.px('#140c1c', x - 2, y - f, 2, 1); this.px('#140c1c', x + 2, y - f, 2, 1);
        }
        // The swing, the owl, the cat on the weather vane
        const sw = P.swing, ang = Math.sin(t * 1.5) * 0.22, sx = Math.sin(ang), sy = Math.cos(ang);
        for (let i = 0; i < sw.len; i++) { this.px('#a89878', sw.x - 3 + sx * i, sw.y + sy * i, 1, 1); this.px('#a89878', sw.x + 3 + sx * i, sw.y + sy * i, 1, 1); }
        this.px('#8c5c30', sw.x - 4 + sx * sw.len, sw.y + sy * sw.len, 9, 2);
        const o = P.owl, blink = (t * 1.1) % 4 < 0.15;
        this.px('#6c4c30', o.x - 2, o.y - 5, 5, 6); this.px('#a88858', o.x - 1, o.y - 4, 3, 3); this.px('#6c4c30', o.x - 2, o.y - 6, 1, 1); this.px('#6c4c30', o.x + 2, o.y - 6, 1, 1);
        this.px(blink ? '#6c4c30' : '#fcd800', o.x - 1, o.y - 4, 1, 1); this.px(blink ? '#6c4c30' : '#fcd800', o.x + 1, o.y - 4, 1, 1);
        const vf = Math.floor(t / 6) % 2 ? 1 : -1, vx0 = P.vane.x;
        this.px('#2c2838', vx0 - 2, P.vane.y - 2, 5, 2); this.px('#2c2838', vx0 + vf * 3, P.vane.y - 4, 2, 2); this.px('#2c2838', vx0 + vf * 3 + (vf > 0 ? 1 : 0), P.vane.y - 5, 1, 1); this.px('#2c2838', vx0 - vf * 3 - (vf > 0 ? 1 : 0), P.vane.y - 4, 1, 2);

        // The villain's climb: from the room just cleared to the next
        const n = G.stages.length, from = G.stageNo, to = Math.min(from + 1, n - 1);
        const k = Math.min(1, G.phaseT / 3.4);
        const route = P.windows.filter(w => w.storey === to).sort((a, b) => a.x - b.x);
        if (to === n - 1 || !route.length) route.push(P.round);
        const startW = P.windows.filter(w => w.storey === from).sort((a, b) => a.x - b.x)[0] || route[0];
        const across = Math.max(0, Math.min(1, (k - 0.3) / 0.45));
        const foot = w => ({ x: w.x + w.w / 2, y: w.y + w.h });
        let at;
        if (k < 0.3) { const a = foot(startW), b = foot(route[0]), f = k / 0.3; at = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
        else { const pos = across * (route.length - 1), i = Math.floor(pos), f = pos - i, a = foot(route[i]), b = foot(route[Math.min(i + 1, route.length - 1)]); at = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }; }
        const passed = k < 0.3 ? 0 : 1 + Math.floor(across * (route.length - 1) + 1e-6);
        // Lit: every room climbed, and the next one window by window
        const lit = P.windows.filter(w => w.storey <= from).concat(route.slice(0, passed));
        for (const w of lit) g.drawImage(w.lit, w.x, w.y);
        this.litWindows = lit.length;
        // Someone inside twitches a curtain
        const others = lit.filter(w => w.storey < from && w.kind !== 'turret');
        if (others.length && (t % 2.2) < 0.45) { const w = others[Math.floor(t / 2.2) % others.length]; this.px('#c86818', w.x + 1 + (Math.floor(t * 8) % 2), w.y + 1, 1, w.h - 2); }
        const art = this.bank.villain(G.villainKey);
        if (k < 0.78) {
            // Its shadow, seen only through the windows
            const shadow = this.bank.get(`shadow:${G.villainKey}`, () => this.bank.fix(QuestArt.silhouette(art.idle, '#3c1c08')));
            g.save(); g.beginPath();
            for (const w of lit.concat(startW)) g.rect(w.x, w.y, w.w, w.h);
            g.clip();
            g.drawImage(shadow, Math.round(at.x - shadow.width / 2), Math.round(at.y - shadow.height + 3 - Math.abs(Math.sin(G.phaseT * 10)) * 2));
            g.restore();
        } else {
            // Leaning out of the last window with the sack, gloating
            const w = route[route.length - 1], rise = Math.min(1, (k - 0.78) / 0.1), f = foot(w);
            const img = P.porch.x + P.porch.w / 2 < f.x ? art.idle : art.idleL, sack = this.bank.sprite('sack');
            g.save(); g.beginPath(); g.rect(w.x - 9, 0, w.w + 18, w.y + w.h); g.clip();
            g.drawImage(img, Math.round(f.x - img.width / 2), Math.round(f.y + 18 - rise * 9 - img.height));
            g.drawImage(sack, Math.round(f.x + 5), Math.round(f.y + 14 - rise * 9 - sack.height));
            g.restore();
            if (k > 0.84 && this.config.bubbles !== false) { const V = TowerLogic.VILLAINS[G.villainKey]; this.bubble(V.taunts[(G.gameNo + G.stageNo) % V.taunts.length], f.x, w.y - 6, '#6c2c98'); }
        }
        // The hero and the friends on the porch, looking up
        const hero = this.bank.hero(G.heroKey, G.variant, this.config.hat || 'none');
        const hx = P.porch.x + P.porch.w - 9, deck = P.porch.y;
        g.drawImage(hero.up[Math.floor(G.phaseT * 2) % 2 && k > 0.78 ? 1 : 0], Math.round(hx - 8), Math.round(deck - 19));
        for (let i = 0; i < G.friends.length; i++) {
            const fr = this.bank.friend(G.friends[i]), x = hx - 14 - i * 9;
            const onDeck = x > P.porch.x + 2, y = onDeck ? deck : P.porch.y + 6 + (i % 2) * 2;
            g.drawImage(fr.frames[Math.floor(G.phaseT * 5 + i) % fr.frames.length], Math.round(onDeck ? x - 5 : P.porch.door.x - 12 - (i - Math.floor((hx - 14 - P.porch.x) / 9)) * 9), Math.round(y - 10 - (fr.fly ? 5 : 0)));
        }
        const next = TowerLogic.ROOMS[G.stages[to]].name;
        this.bankText(`${TowerLogic.VILLAINS[G.villainKey].short} FLEES TO`, W / 2, 6, '#fcfcfc', 'center');
        this.bankText(`${next}!`, W / 2, 14, '#fcd800', 'center');
    }

    // For the smoke test and the curious
    debugState() {
        const G = this.game;
        return { phase: G.phase, room: G.room, stage: G.stageNo, villain: G.villainKey, hero: G.heroKey, friends: G.friends.length, treats: G.stats.treats, clears: G.stats.clears, manual: G.manual.active, paused: this.paused, touch: !!this.touch, bowl: G.bowl, lives: G.lives, heroX: G.hero.x, heroY: G.hero.y, W: this.W, H: this.playH, s: this.s, floors: G.level.F, towers: G.level.towers.length };
    }
}

if (typeof module !== 'undefined') module.exports = ImpawsibleTowerAnimationManager;
