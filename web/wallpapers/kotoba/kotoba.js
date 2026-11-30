// Kotoba (言葉, "words"): Japanese flashcards as a wallpaper (SPEC §10.46).
// A card shows its question, turns over to its answer, and the next one is
// dealt. The rules are KotobaLogic's and the drawing KotobaArt's; this file
// keeps the time.
//
// Cost model. Every face of a card is baked to its own canvas when the card
// is dealt. A turn moves those bitmaps for under a second; between turns
// nothing is drawn and the stage sends no frames (host.idleUntil). The timer
// line under the card is one element the compositor shrinks by a CSS
// transition, so it costs no frames either.
class KotobaAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.random = () => Math.random();       // the stage seeds it for ?seed=
        this.running = false;
        this.animationId = null;
        this.history = [];
        this.loading = new Set();
        this.held = false;
        // For the smoke test and the HUD.
        this.stats = { frames: 0, bakes: 0, cards: 0, turns: 0, grounds: 0 };
    }

    // ---- Life cycle ------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        this.ground = this.makeCanvas();
        this.canvas = this.makeCanvas();
        this.ctx = this.canvas.getContext('2d');
        this.timer = document.createElement('div');
        Object.assign(this.timer.style, { position: 'fixed', zIndex: '-1', pointerEvents: 'none', transformOrigin: 'left center', borderRadius: '99px', opacity: '0' });
        document.body.appendChild(this.timer);

        this.progress = this.host.storage.get('progress') || {};
        this.savedProgress = JSON.stringify(this.progress);
        if (!KotobaArt.hasJapanese(KotobaLogic.jpFont(this.config))) this.host.toast('This device has no Japanese font, so the cards cannot be written', 8000);

        this.stopGestures = this.host.gestures({ tap: () => { if (this.config.tapToFlip) this.next(); } });
        this.onResize = () => this.resize();
        window.addEventListener('resize', this.onResize);
        this.measure();
        this.paintGround();
        this.rebuild();
        // Look alive at once: a card already on the table, part way through its question.
        this.current = this.pick();
        this.hold(performance.now() / 1000, 0.25 + this.random() * 0.35);
        this.animationId = requestAnimationFrame(() => this.frame());
    }

    stop() {
        this.running = false;
        cancelAnimationFrame(this.animationId);
        window.removeEventListener('resize', this.onResize);
        this.stopGestures?.();
        this.ground?.remove();
        this.canvas?.remove();
        this.timer?.remove();
    }

    makeCanvas() {
        const canvas = document.createElement('canvas');
        Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(canvas);
        return canvas;
    }

    // The card's size, and the space it may sit in.
    measure() {
        const { top = 0, right = 0, bottom = 0, left = 0 } = this.host.insets || {};
        this.dpr = window.devicePixelRatio || 1;
        this.width = innerWidth;
        this.height = innerHeight;
        this.view = { x: left, y: top, w: Math.max(50, innerWidth - left - right), h: Math.max(50, innerHeight - top - bottom) };
        const scale = Math.max(0.6, Math.min(1.7, Math.min(this.view.w, this.view.h) / 800));
        let w = Math.min(this.view.w * 0.92, 620 * scale * this.config.cardSize), h = w * 0.62;
        if (h > this.view.h * 0.8) { h = this.view.h * 0.8; w = h / 0.62; }
        this.card = { w, h, margin: h * 0.22 };
        this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
        this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    }

    paintGround() {
        KotobaArt.background(this.ground, this.config, this.width, this.height, this.dpr);
        this.stats.grounds++;
    }

    resize() {
        if (!this.running) return;
        this.measure();
        this.paintGround();
        if (this.state?.name === 'turn') this.state = { name: 'hold', until: 0 };
        this.place(this.current);
        this.bake(this.current);
        this.draw();
        this.kick();
    }

    // Something changed while idling: end the idle and ask for a frame.
    kick() {
        if (!this.running) return;
        this.host.idleUntil(0);
        requestAnimationFrame(() => {});
    }

    onQuality() {
        // The tier may have changed the pixel ratio: bake again at the new one.
        this.resize();
    }

    onResume() {
        if (this.state?.name === 'hold') this.runTimer(this.state.until - performance.now() / 1000);
    }

    // ---- Decks -----------------------------------------------------------------

    // The decks the settings ask for, and a fresh scheduler over them. JLPT
    // levels arrive when their file has loaded, and rebuild again.
    rebuild() {
        for (const level of KotobaLogic.levelsWanted(this.config)) {
            if (KotobaData.levels[level] || this.loading.has(level)) continue;
            this.loading.add(level);
            const script = document.createElement('script');
            script.src = `wallpapers/kotoba/data/${level}.js`;
            script.onload = () => { this.loading.delete(level); if (this.running) { this.rebuild(); this.dropStale(); } };
            script.onerror = () => this.loading.delete(level);
            document.head.appendChild(script);
        }
        let decks = KotobaLogic.buildDecks(this.config, KotobaData);
        if (!decks.length) {
            decks = [{ id: 'none', jp: 'ことば', en: 'Kotoba', seal: '言', weight: 1,
                cards: [{ kind: 'phrase', jp: 'カード_が ありません', kana: 'カード_が ありません', en: 'No deck is switched on. Open the settings to choose some.' }] }];
        }
        this.decks = decks;
        this.scheduler = KotobaLogic.scheduler({
            decks, order: this.config.order, focusSize: this.config.focusSize, focusRepeats: this.config.focusRepeats,
            progress: this.progress, random: this.random,
        });
    }

    // A card from a deck that is no longer in the mix (switched off, or the
    // "no deck" notice once a level has loaded) gives way at once.
    dropStale() {
        if (!this.current || this.decks.some(deck => deck.id === this.current.deck.id)) return false;
        this.next(true);
        return true;
    }

    // The next card, with its faces baked and a place on the screen.
    pick() {
        const entry = this.scheduler.next();
        entry.direction = this.config.direction === 'mixed' ? (this.random() < 0.5 ? 'ja-en' : 'en-ja') : this.config.direction;
        entry.fontPick = this.random();
        entry.seed = Math.floor(this.random() * 1e6);
        entry.drift = [this.random() - 0.5, this.random() - 0.5];
        entry.face = 0;
        this.place(entry);
        this.bake(entry);
        this.stats.cards++;
        if (this.config.order !== 'shuffle') {
            const text = JSON.stringify(this.progress);
            if (text !== this.savedProgress) this.host.storage.set('progress', this.progress);
            this.savedProgress = text;
        }
        return entry;
    }

    // Where a card sits: its anchor, moved a little each card so nothing
    // rests on the same pixels all day.
    place(entry) {
        const { x, y, w, h } = this.view, card = this.card;
        const [ax, ay] = { center: [0.5, 0.5], top: [0.5, 0.28], bottom: [0.5, 0.72], left: [0.3, 0.5], right: [0.7, 0.5] }[this.config.position] || [0.5, 0.5];
        const reach = Math.min(w, h) * this.config.drift / 100;
        const clamp = (v, lo, hi) => hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
        const pad = card.h * 0.12;
        entry.x = clamp(x + w * ax + entry.drift[0] * 2 * reach, x + card.w / 2 + pad, x + w - card.w / 2 - pad);
        entry.y = clamp(y + h * ay + entry.drift[1] * 2 * reach, y + card.h / 2 + pad, y + h - card.h / 2 - pad * 1.6);
    }

    bake(entry) {
        const c = this.config, deck = entry.deck;
        entry.faces = KotobaLogic.faces(entry.card, {
            direction: entry.direction, reveal: c.reveal, romaji: c.romaji, style: c.romajiStyle, spaces: c.spaces,
            examples: c.examples, readings: c.readings, signArt: c.signArt,
        });
        entry.face = Math.min(entry.face, entry.faces.length - 1);
        entry.holds = KotobaLogic.holds(entry.card, entry.faces.length, c);
        const jpFont = KotobaLogic.jpFont(c, entry.fontPick), latinFont = KotobaLogic.latinFont(c);
        entry.bitmaps = entry.faces.map(face => {
            this.stats.bakes++;
            return KotobaArt.face({
                width: this.card.w, height: this.card.h, margin: this.card.margin, dpr: this.dpr, config: c, lines: face.lines, sign: face.sign,
                label: `${deck.jp}  ·  ${deck.en}`, seal: deck.seal, seed: entry.seed, jpFont, latinFont,
                count: c.order !== 'shuffle' && deck.id !== 'none' ? `${entry.index + 1} / ${entry.of}` : '',
            });
        });
    }

    // ---- Settings and keys -------------------------------------------------------

    applySettings(config) {
        const before = this.config;
        this.config = { ...config };
        if (!this.running) return;
        const changed = keys => keys.some(key => JSON.stringify(config[key]) !== JSON.stringify(before[key]));
        const deckKeys = [...KotobaLogic.DECKS.map(deck => deck.key), 'kanaSets', 'basics', 'order', 'focusSize', 'focusRepeats'];
        if (changed(deckKeys)) {
            this.rebuild();
            if (this.dropStale()) return;
        }
        if (changed(['cardSize'])) this.measure();
        if (changed(['theme', 'pattern'])) this.paintGround();
        this.refresh();
    }

    // Bake the card on the table again and show it, restarting its hold.
    refresh() {
        if (this.state.name === 'turn') this.state = { name: 'hold', until: 0 };
        this.place(this.current);
        this.bake(this.current);
        this.hold(performance.now() / 1000);
        this.kick();
    }

    // N, or a tap: turn the card over now, or deal the next one.
    next(force) {
        if (!this.running || (this.state.name === 'turn' && !force)) return;
        this.held = false;
        this.state = { name: 'hold', until: 0, skip: force };
        this.kick();
    }

    // B: the card before this one, from its question.
    back() {
        const previous = this.history.pop();
        if (!previous) return 'This is the first card';
        this.held = false;
        previous.face = 0;
        this.place(previous);
        this.bake(previous);
        const from = this.current;
        this.current = previous;
        this.turn('fade', from, from.face, previous, 0);
    }

    // H: keep this card up until H or N.
    toggleHold() {
        this.held = !this.held;
        this.hold(performance.now() / 1000);
        this.kick();
        return this.held ? 'Holding this card' : 'Moving on';
    }

    // R: romaji with the answer, with the question too, or never.
    cycleRomaji() {
        const modes = ['answer', 'question', 'never'];
        this.config.romaji = modes[(modes.indexOf(this.config.romaji) + 1) % modes.length];
        WP.settings.save(this.config);
        this.refresh();
        return { answer: 'Romaji with the answer', question: 'Romaji with the question', never: 'No romaji' }[this.config.romaji];
    }

    // ---- The timeline ------------------------------------------------------------

    // Show the current face and wait. `elapsed` (0 to 1) starts part way in.
    hold(now, elapsed = 0) {
        const entry = this.current;
        const seconds = entry.holds[entry.face] * (1 - elapsed);
        this.state = { name: 'hold', until: this.held ? Infinity : now + seconds };
        this.draw();
        this.runTimer(this.held ? 0 : seconds);
    }

    turn(kind, from, fromFace, to, toFace) {
        const seconds = this.host.reducedMotion ? Math.min(0.3, this.config.turnSeconds) : this.config.turnSeconds;
        to.face = toFace;
        this.state = {
            name: 'turn', start: performance.now() / 1000, seconds, kind: this.host.reducedMotion ? 'fade' : kind,
            from: { bitmap: from.bitmaps[fromFace], x: from.x, y: from.y }, to: { bitmap: to.bitmaps[toFace], x: to.x, y: to.y },
        };
        this.stats.turns++;
        this.runTimer(0);
        this.kick();
    }

    advance(skip) {
        const entry = this.current;
        if (entry.face < entry.faces.length - 1 && !skip) return this.turn(this.config.turn, entry, entry.face, entry, entry.face + 1);
        this.history.push(entry);
        if (this.history.length > 30) this.history.shift().bitmaps = null;
        this.current = this.pick();
        this.turn(this.config.turn === 'fade' ? 'fade' : 'deal', entry, entry.face, this.current, 0);
    }

    frame() {
        if (!this.running) return;
        this.animationId = requestAnimationFrame(() => this.frame());
        this.stats.frames++;
        const now = performance.now() / 1000;
        if (this.state.name === 'hold' && now >= this.state.until) this.advance(this.state.skip);
        if (this.state.name === 'turn') {
            const p = this.state.seconds > 0 ? Math.min(1, (now - this.state.start) / this.state.seconds) : 1;
            if (p >= 1) this.hold(now);
            else this.drawTurn(this.state, p);
        }
        if (this.state.name === 'hold') {
            const wait = this.state.until - now;
            if (wait > 0) this.host.idleUntil(wait === Infinity ? undefined : wait * 1000);
        }
    }

    // ---- Drawing -----------------------------------------------------------------

    stamp(side, alpha = 1, dx = 0, dy = 0, sx = 1, sy = 1, turn = 0) {
        if (!side.bitmap || alpha <= 0) return;
        const { ctx, card } = this, w = card.w + card.margin * 2, h = card.h + card.margin * 2;
        ctx.setTransform(this.dpr, 0, 0, this.dpr, (side.x + dx) * this.dpr, (side.y + dy) * this.dpr);
        if (turn) ctx.rotate(turn);
        ctx.scale(sx, sy);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(side.bitmap, -w / 2, -h / 2, w, h);
    }

    clear() {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.globalAlpha = 1;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    draw() {
        const entry = this.current;
        this.clear();
        this.stamp({ bitmap: entry.bitmaps[entry.face], x: entry.x, y: entry.y });
    }

    drawTurn(state, p) {
        const { from, to, kind } = state, e = p * p * (3 - 2 * p);
        this.clear();
        if (kind === 'flip') {
            // Edge on at the half: the old face narrows away, the new one opens.
            const c = Math.cos(e * Math.PI), lift = 1 + 0.04 * Math.sin(e * Math.PI);
            this.stamp(e < 0.5 ? from : to, 1, 0, 0, Math.max(0.002, Math.abs(c)) * lift, lift);
        } else if (kind === 'slide') {
            const d = this.card.h * 0.5;
            this.stamp(from, 1 - e * 1.6, 0, -d * e);
            this.stamp(to, e * 1.6 - 0.6, 0, d * (1 - e));
        } else if (kind === 'deal') {
            // The old card is swept off to the left; the new one is dealt from the right.
            const d = this.card.w * 0.75;
            this.stamp(from, 1 - e * 1.5, -d * e, 0, 1, 1, -0.07 * e);
            this.stamp(to, e * 1.5 - 0.5, d * (1 - e), 0, 1, 1, 0.07 * (1 - e));
        } else {
            this.stamp(from, 1 - e);
            this.stamp(to, e);
        }
    }

    // The line under the card that runs out as the face's time does.
    runTimer(seconds) {
        const style = this.timer.style, entry = this.current, card = this.card;
        style.transition = 'none';
        style.opacity = '0';
        if (!this.config.timer || !(seconds > 0) || !entry) return;
        const width = card.w * 0.36, thick = Math.max(2, card.h * 0.008);
        Object.assign(style, {
            left: `${entry.x - width / 2}px`, top: `${entry.y + card.h / 2 + card.h * 0.075}px`, width: `${width}px`, height: `${thick}px`,
            background: KotobaArt.theme(this.config).accent, transform: 'scaleX(1)', opacity: '0.6',
        });
        void this.timer.offsetWidth;        // the start is laid out before the transition is set
        style.transition = `transform ${seconds}s linear`;
        style.transform = 'scaleX(0)';
    }
}
