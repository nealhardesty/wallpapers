// Flip Clock (SPEC §10.54): a split-flap desk clock on a black screen, with
// seven other faces (an LED, a VFD, an LCD, Nixie tubes, a dot-matrix, a
// CRT, a station board), the date, the weather and the headlines as small
// retro lines, a noise machine, chimes, timers and a stopwatch, a dimmer
// for the night, burn-in care for OLED screens, and a cat that drops by.
//
// The rules (what the cards say, the dimmer, timers, headlines) are
// flip-logic.js; the art is flip-art.js; the sound is flip-sound.js.
//
// Everything wears the clock's face: AM and PM are a little card of their
// own (or the face's glyphs), and with lines in the clock's own style the
// date, the weather (its icon too), the timer and the headlines are rows of
// small flaps that flip, or riffle like a station board, as they change.
//
// Cost: nothing moves between flips, so the stage idles to the next
// second or minute (host.idleUntil). A flip runs at full rate for half a
// second; the cat, a riffling headline or confetti only while they last.
// Cards and glyphs are baked once per value and palette; lines once per
// text.

const FLIP_FACES = ['flip', 'solari', 'segment', 'vfd', 'lcd', 'nixie', 'dots', 'crt'];
const FLIP_FACE_NAMES = { flip: 'Flip cards', solari: 'Station board', segment: 'LED', vfd: 'VFD', lcd: 'LCD', nixie: 'Nixie tubes', dots: 'Dot matrix', crt: 'CRT terminal' };
const FLIP_CARD_FACES = ['flip', 'solari'];
const FLIP_RIFFLE = '0123456789';
// A station board's drum: a flap riffles forward through these to its letter.
const FLIP_DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
// A tile's width, and the gap after it, per unit of its height, on a card face.
const FLIP_TILE = 0.7, FLIP_TILE_GAP = 0.06;
const FLIP_MIN = 60000;

class FlipClockAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.density = host.quality.density;
        this.locale = navigator.language || 'en-US';
        this.place = null;
        this.slots = new Map();         // key → { text, target, queue, anim, rect, role }
        this.bakes = new Map();         // baked cards and glyphs
        this.lines = new Map();         // baked lines of text
        this.layoutKey = '';
        this.nightShown = 0;
        this.wakeUntil = 0;
        this.lastInput = Date.now();
        this.forced = null;             // the D key: { state: 'night'|'day', until }
        this.timer = null;
        this.ringing = null;            // { until, next }
        this.cat = null;
        this.nextCatAt = 0;
        this.weather = null;            // { lat, lon, forecast }
        this.weatherState = 'off';
        this.news = null;               // { at, wiki: [stories], hn: [titles] }
        this.newsState = 'off';
        this.fetching = {};
        this.retryAt = {};
        this.reveal = new Map();        // line key → { text, start }
        this.newsIndex = 0;
        this.newsTurnAt = 0;
        this.strip = null;              // { until, chips }
        this.confetti = [];
        this.wipe = null;
        this.drifted = { x: 0, y: 0, from: null, start: 0, slot: -1 };
        this.lastMinute = -1;
        this.lastSecond = -1;
        this.hapticLog = [];
        this.sound = new FlipSound();
        this.noiseOnAt = Date.now();
        this.running = false;
    }

    async init() {
        this.place = await this.host.location();
        const w = this.host.storage.get('weather');
        if (w && this.place && w.lat === this.place.lat && w.lon === this.place.lon && w.forecast?.hours?.length) this.weather = w;
        const n = this.host.storage.get('news');
        if (n && Array.isArray(n.wiki) && Array.isArray(n.hn)) this.news = n;
        const t = this.host.storage.get('timer');
        if (t && (t.mode === 'timer' || t.mode === 'stopwatch')) this.timer = t;
        // A timer that ran out long ago, while nobody was looking, doesn't ring now.
        if (this.timer && FlipLogic.timer.done(this.timer, Date.now() - FLIP_MIN)) { this.timer = null; this.host.storage.set('timer', null); }
        this.nextCatAt = Date.now() + (this.host.params.thumb ? 0 : 15000 + Math.random() * 20000);
    }

    // ---- Lifecycle ---------------------------------------------------------------------

    start() {
        if (this.running) return;
        this.running = true;
        this.canvas = document.createElement('canvas');
        Object.assign(this.canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
        document.body.appendChild(this.canvas);
        this.ctx = this.canvas.getContext('2d');
        this.scratch = document.createElement('canvas');
        this.onResize = () => this.resize();
        window.addEventListener('resize', this.onResize);
        // Any key, click or touch can start the sound (browsers want a gesture
        // first); a key or the mouse moving lifts the dimmer for a moment.
        this.sound.onchange = () => { this.say(); this.host.idleUntil(0); };
        this.onInput = e => {
            if (e.type !== 'pointermove' && this.wantsSound()) { this.sound.unlock(); this.host.idleUntil(0); }
            if (e.type === 'pointerdown' && e.pointerType !== 'mouse' && !this.config.tapControls) return;
            if (e.type === 'pointermove' && e.pointerType !== 'mouse') return;
            this.input();
        };
        for (const type of ['pointerdown', 'pointermove', 'keydown']) document.addEventListener(type, this.onInput, true);
        this.listen();
        if (this.host.params.thumb) this.thumbCat = true;
        this.resize();
        this.say();
        this.last = performance.now();
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    stop() {
        this.running = false;
        cancelAnimationFrame(this.frameId);
        window.removeEventListener('resize', this.onResize);
        for (const type of ['pointerdown', 'pointermove', 'keydown']) document.removeEventListener(type, this.onInput, true);
        this.stopGestures?.();
        for (const c of Object.values(this.fetching)) c?.abort();
        this.fetching = {};
        this.sound.close();
        this.canvas?.remove();
        this.canvas = this.ctx = null;
    }

    onPause() {
        this.sound.pause();
        for (const c of Object.values(this.fetching)) c?.abort();
        this.fetching = {};
    }

    onResume() {
        this.sound.resume();
        this.host.idleUntil(0);
    }

    onQuality(quality) {
        this.density = quality.density;
    }

    listen() {
        this.stopGestures?.();
        this.stopGestures = this.config.tapControls && !this.host.params.thumb ? this.host.gestures({ tap: (x, y) => this.tap(x, y) }) : null;
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (config.tapControls !== old.tapControls) this.listen();
        if (config.noiseOn !== old.noiseOn || config.noise !== old.noise || config.sleepMinutes !== old.sleepMinutes) this.noiseOnAt = Date.now();
        if (config.weather && !old.weather) this.retryAt.weather = 0;
        if (config.news && (!old.news || config.newsSource !== old.newsSource)) this.retryAt.news = 0;
        this.bakes.clear();
        this.lines.clear();
        this.layoutKey = '';
        this.say();
        this.host.idleUntil(0);
    }

    save() {
        WP.settings.save(this.config);
    }

    resize() {
        if (!this.canvas) return;
        const dpr = window.devicePixelRatio || 1;
        this.W = innerWidth;
        this.H = innerHeight;
        this.canvas.width = Math.round(this.W * dpr);
        this.canvas.height = Math.round(this.H * dpr);
        this.dpr = this.canvas.width / this.W;
        this.bakes.clear();
        this.lines.clear();
        this.layoutKey = '';
        this.host.idleUntil(0);
    }

    input() {
        this.lastInput = Date.now();
        if (this.config.wakeSeconds > 0) this.wakeUntil = Date.now() + this.config.wakeSeconds * 1000;
        this.host.idleUntil(0);
    }

    // ---- Keys --------------------------------------------------------------------------

    set(key, value) {
        this.config = { ...this.config, [key]: value };
        this.save();
        this.applySettings(this.config);
    }

    toggleSeconds() {
        this.set('seconds', !this.config.seconds);
        return this.config.seconds ? '⏱️ Seconds on' : 'Seconds off';
    }

    toggle12() {
        const twelve = FlipLogic.use12(this.config, this.locale);
        this.set('hour12', twelve ? '24' : '12');
        return twelve ? '24-hour clock' : '12-hour clock';
    }

    nextFace(back = false) {
        const i = FLIP_FACES.indexOf(this.config.face);
        const face = FLIP_FACES[(i + (back ? -1 : 1) + FLIP_FACES.length) % FLIP_FACES.length];
        this.set('face', face);
        return `🕰️ ${FLIP_FACE_NAMES[face]}`;
    }

    timerKey(shift) {
        if (this.ringing) return this.dismiss();
        if (shift) {
            this.setTimer(null);
            return 'Timer cleared';
        }
        if (this.timer && this.timer.mode === 'timer') {
            this.setTimer(FlipLogic.timer.toggle(this.timer, Date.now()));
            return FlipLogic.timer.running(this.timer) ? '▶ Timer running' : '⏸ Timer paused';
        }
        return this.startTimer(this.config.timerMinutes);
    }

    startTimer(minutes) {
        const pomodoro = this.config.pomodoro && minutes === 25 ? { phase: 'work', done: 0 } : null;
        this.setTimer(FlipLogic.timer.start(minutes * FLIP_MIN, Date.now(), pomodoro));
        return `⏳ ${minutes} minute${minutes === 1 ? '' : 's'}${pomodoro ? ' · focus' : ''}`;
    }

    stopwatchKey(shift) {
        if (this.ringing) return this.dismiss();
        if (shift) {
            this.setTimer(null);
            return 'Stopwatch cleared';
        }
        if (this.timer && this.timer.mode === 'stopwatch') {
            this.setTimer(FlipLogic.timer.toggle(this.timer, Date.now()));
            return FlipLogic.timer.running(this.timer) ? '▶ Stopwatch running' : `⏸ ${FlipLogic.clockText(FlipLogic.timer.value(this.timer, Date.now()), true)}`;
        }
        this.setTimer(FlipLogic.timer.stopwatch(Date.now()));
        return '⏱️ Stopwatch';
    }

    setTimer(t) {
        this.timer = t;
        this.host.storage.set('timer', t);
        this.host.idleUntil(0);
    }

    dismiss() {
        this.ringing = null;
        const next = FlipLogic.timer.next(this.timer, Date.now());
        this.setTimer(next);
        return next ? (next.pomodoro.phase === 'break' ? '☕ Break' : '🎯 Focus') : 'Alarm off';
    }

    noiseKey(shift) {
        if (shift) {
            const kinds = FlipNoise.KINDS, i = kinds.indexOf(this.config.noise);
            this.config = { ...this.config, noise: kinds[(i + 1) % kinds.length], noiseOn: true };
            this.save();
            this.applySettings(this.config);
        } else this.set('noiseOn', !this.config.noiseOn);
        this.sound.unlock();
        if (!this.config.noiseOn) return '🔇 Sound off';
        return `🔊 ${FlipNoise.NAMES[this.config.noise] || this.config.noise}`;
    }

    dimKey() {
        const night = this.targetNight() > 0.5;
        this.forced = { state: night ? 'day' : 'night', until: Date.now() + 8 * 3600000 };
        this.wakeUntil = 0;
        this.host.idleUntil(0);
        return night ? '☀️ Bright' : '🌙 Dim';
    }

    catNow() {
        if (this.host.reducedMotion) return 'No cats with reduced motion';
        if (!this.config.neko) return 'The cat is off in settings';
        if (this.cat) { this.bolt(); return '🐈 Shoo'; }
        this.visit();
        this.host.idleUntil(0);
        return '🐈';
    }

    refreshNow() {
        this.retryAt = {};
        this.weatherDue = this.newsDue = true;
        this.host.idleUntil(0);
        return this.config.weather || this.config.news ? '🔄 Checking' : 'Weather and news are off';
    }

    // ---- Taps (tap controls only) --------------------------------------------------------

    tap(x, y) {
        this.input();
        if (this.ringing) { this.dismiss(); return; }
        const inside = r => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
        if (this.strip && Date.now() < this.strip.until) {
            const chip = this.strip.chips.find(c => inside(c.rect));
            if (chip) { this.chip(chip.id); this.strip.until = Date.now() + 6000; return; }
        }
        if (this.cat && inside(this.cat.rect)) { this.bolt(); return; }
        if (this.timer && inside(this.block)) { this.setTimer(FlipLogic.timer.toggle(this.timer, Date.now())); return; }
        this.strip = this.strip && Date.now() < this.strip.until ? null : { until: Date.now() + 6000, chips: [] };
        this.host.idleUntil(0);
    }

    chip(id) {
        if (id === 'stopwatch') this.stopwatchKey(false);
        else if (id === 'clear') this.setTimer(null);
        else if (id === 'noise') this.noiseKey(false);
        else if (id === 'dim') this.dimKey();
        else if (id.startsWith('t')) {
            const m = Number(id.slice(1));
            if (this.timer?.mode === 'timer' && this.timer.ms === m * FLIP_MIN) this.setTimer(FlipLogic.timer.toggle(this.timer, Date.now()));
            else this.startTimer(m);
        }
        this.host.idleUntil(0);
    }

    chips() {
        const t = this.timer, out = [];
        for (const m of this.config.timerPresets) out.push({ id: 't' + m, label: `${m}m${this.config.pomodoro && m === 25 ? ' 🍅' : ''}`, on: t?.mode === 'timer' && t.ms === m * FLIP_MIN });
        out.push({ id: 'stopwatch', label: '⏱️', on: t?.mode === 'stopwatch' });
        if (t) out.push({ id: 'clear', label: '✕' });
        out.push({ id: 'noise', label: this.config.noiseOn ? '🔊' : '🔇', on: this.config.noiseOn });
        out.push({ id: 'dim', label: this.targetNight() > 0.5 ? '☀️' : '🌙' });
        return out;
    }

    // ---- The dimmer -----------------------------------------------------------------------

    targetNight() {
        const now = Date.now(), c = this.config;
        if (this.forced && now < this.forced.until) return this.forced.state === 'night' ? 1 : 0;
        this.forced = null;
        let n = FlipLogic.night(this.host.now(), c, this.place);
        if (c.idleMinutes > 0 && now - this.lastInput > c.idleMinutes * FLIP_MIN) n = 1;
        return n;
    }

    nightTarget() {
        const n = this.targetNight();
        return Date.now() < this.wakeUntil ? 0 : n;
    }

    // ---- The model: what the cards say ----------------------------------------------------

    model(date) {
        const c = this.config, now = Date.now();
        const night = this.nightShown > 0.5;
        const hide = k => night && c.nightHide.includes(k);
        const cfg = hide('seconds') ? { ...c, seconds: false } : c;
        let m;
        const t = this.timer;
        // New Year's Eve counts down on the cards themselves, then wishes it.
        if (this.countdown) m = { kind: 'digits', groups: [String(this.countdown)], small: [], ampm: '' };
        else if (this.happy) m = { kind: 'words', groups: ['HAPPY', String(this.happy)], small: [], ampm: '' };
        else if (this.ringing) m = { kind: 'digits', groups: ['00', '00'], small: [], ampm: '' };
        else if (t && c.timerShow === 'cards') {
            const v = FlipLogic.timer.value(t, now);
            m = { kind: 'digits', groups: FlipLogic.clockGroups(v, t.mode === 'stopwatch'), small: [], ampm: '' };
        } else m = FlipLogic.face(date, cfg, this.locale);
        m.date = c.datePlace === 'cards' && !hide('date') ? FlipLogic.dateCards(date, this.locale) : null;
        return m;
    }

    // ---- Layout ----------------------------------------------------------------------------

    cardFace() { return FLIP_CARD_FACES.includes(this.config.face); }

    colon() {
        const c = this.config.colon;
        return c === 'auto' ? (this.cardFace() ? 'off' : 'blink') : c;
    }

    // Width of a card for `template`, per unit of height.
    cardWidth(template, single) {
        const c = this.config;
        if (single) return 0.66;
        const n = template.length;
        let textW;
        if (c.font === 'pixel') textW = (n * 6 - 1) / 7 * 0.6;
        else if (c.font === 'segment') textW = n * 0.42 * 0.72;
        else {
            const g = this.ctx;
            g.font = `${c.weight} 100px ${FlipArt.fontFor(c.font)}`;
            textW = g.measureText(template).width / 100 * 0.72;
        }
        return Math.max(n <= 2 ? 1 : 0.7, textW + 0.3);
    }

    // Rows of groups, each { items: [{ key, text, w (per unit h), single }], scale }, plus gaps.
    plan(m) {
        const c = this.config, card = this.cardFace(), face = c.face;
        const aspect = card ? 0 : FlipArt.ASPECT[face];
        const twelve = FlipLogic.use12(c, this.locale);
        const template = (role, gi, text) => {
            if (role === 'date') return text.length <= 2 ? '00' : 'WWW';
            if (m.kind === 'words') return text;
            if (m.kind === 'roman') return gi === 0 && role === 'main' ? (twelve ? 'VIII' : 'XVIII') : 'XXXVIII';
            return text.length <= 2 ? '00' : text.replace(/./g, '0');
        };
        const group = (role, gi, text, scale = 1) => {
            const items = [];
            const single = card && c.cardSplit === 'single' && m.kind === 'digits' && role !== 'date';
            if (card && !single) items.push({ key: `${role}:${gi}`, text, w: this.cardWidth(template(role, gi, text), false), single: false });
            else {
                const chars = [...text];
                chars.forEach((ch, ci) => items.push({ key: `${role}:${gi}:${ci}`, text: ch, w: card ? 0.66 : aspect, single: true }));
            }
            return { items, scale, role, gi };
        };
        const rows = [];
        const colon = m.kind !== 'words' && this.colon() !== 'off';
        const gapBetween = colon ? 0.3 : card ? 0.08 : 0.18;
        if (m.kind === 'words') {
            // Words wrap onto up to three rows of about equal width.
            const groups = m.groups.map((w, i) => group('main', i, w));
            const total = groups.reduce((s, g) => s + g.items.reduce((a, it) => a + it.w, 0) + 0.08, 0);
            const per = Math.max(total / 3, Math.max(...groups.map(g => g.items.reduce((a, it) => a + it.w, 0))));
            let row = [], width = 0;
            for (const g of groups) {
                const w = g.items.reduce((a, it) => a + it.w, 0);
                if (row.length && width + w > per * 1.05) { rows.push({ groups: row, gap: 0.08 }); row = []; width = 0; }
                row.push(g); width += w + 0.08;
            }
            if (row.length) rows.push({ groups: row, gap: 0.08 });
        } else {
            const main = m.groups.map((t, i) => group('main', i, t));
            const small = m.small.map((t, i) => group('small', i, t, 0.36));
            const stack = c.orientation === 'stack' || (c.orientation === 'auto' && this.W / this.H < 1.05);
            // Room for AM or PM at the hours' left: a little card of its own, or a bedside clock's glyphs.
            const lead = m.ampm ? (card ? 0.36 : 0.42) : 0;
            if (stack) {
                main.forEach((g, i) => rows.push({ groups: [g], gap: gapBetween, small: i === main.length - 1 ? small : [], lead: i ? 0 : lead, stack: true }));
            } else rows.push({ groups: main, gap: gapBetween, small, colon, lead });
        }
        if (m.date) rows.push({ groups: m.date.map((t, i) => group('date', i, t, 0.3)), gap: 0.12, scale: 0.3, date: true });
        return rows;
    }

    // Place everything: the rows, scaled to fit with the lines, centred, drifted, shifted.
    layout(m, lines) {
        const c = this.config, W = this.W, H = this.H, ins = this.host.insets;
        const rows = this.plan(m);
        const rowScale = r => r.scale || 1;
        const rowWidth = r => {
            const groups = r.groups.reduce((s, g, i) => s + g.items.reduce((a, it) => a + it.w, 0) * g.scale + (g.items.length - 1) * (this.cardFace() ? 0.04 : 0.06) * g.scale + (i ? r.gap * g.scale : 0), 0);
            const small = (r.small || []).reduce((s, g) => s + 0.08 + g.items.reduce((a, it) => a + it.w, 0) * g.scale + (g.items.length - 1) * 0.04 * g.scale, 0);
            return groups + small + (r.lead || 0);
        };
        // Rows are centred on their cards: AM or PM hangs off to the left, the small seconds to the right.
        const centred = r => rowWidth({ ...r, small: [], lead: 0 });
        const availW = (W - ins.left - ins.right) * c.size, availH = (H - ins.top - ins.bottom) * c.size;
        const lineH = Math.round(Math.max(12, Math.min(36, Math.min(W, H) * (W < H ? 0.045 : 0.032))) * c.lineSize);
        // An LCD's glass and a CRT's screen reach a little past the digits.
        const pane = c.face === 'lcd' || c.face === 'crt' ? 0.14 : 0;
        const above = lines.filter(l => l.above), below = lines.filter(l => !l.above);
        const linesH = [...above, ...below].reduce((s, l) => s + lineH * (l.size || 1) * 1.45, 0) + (above.length ? lineH * 0.6 : 0) + (below.length ? lineH * 0.6 : 0);
        const units = rows.reduce((s, r) => s + rowScale(r), 0) + (rows.length - 1) * 0.1 + 2 * pane;
        // Centred, a row needs its cards and twice the wider of what hangs off either side.
        const widest = Math.max(...rows.map(r => centred(r) + 2 * Math.max(r.lead || 0, rowWidth({ ...r, lead: 0 }) - centred(r))), 0.1) + 2 * pane;
        let h = Math.min((availH - linesH) / units, availW / widest);
        h = Math.max(8, Math.min(h, H * 0.9));
        const blockW = widest * h, blockH = units * h + linesH;
        // Where: centre, upper or lower third; then the drift and the orbit.
        const top0 = ins.top + ((H - ins.top - ins.bottom) - blockH) * ({ upper: 0.22, lower: 0.78 }[c.position] ?? 0.5);
        const slackX = Math.max(0, (W - blockW) / 2 - 16), slackY = Math.max(0, Math.min(top0 - ins.top, H - ins.bottom - top0 - blockH) - 8);
        const d = this.driftNow(), o = FlipLogic.orbit(Math.floor(this.host.now().getTime() / FLIP_MIN), c.shiftPx);
        const ox = Math.round(d.x * slackX * 0.85 + o.x), oy = Math.round(d.y * slackY * 0.85 + o.y);
        let y = top0 + oy;
        const placed = { lines: [], rows: [], h, lineH };
        for (const l of above) { placed.lines.push({ ...l, y: y + lineH * 0.2, cx: W / 2 + ox }); y += lineH * (l.size || 1) * 1.45; }
        if (above.length) y += lineH * 0.6;
        y += pane * h;
        const block = { x: Infinity, y, w: 0, h: 0, right: -Infinity };
        const keep = new Set();
        rows.forEach((r, ri) => {
            const rh = rowScale(r) * h, rw = rowWidth(r) * h;
            let x = W / 2 - centred(r) * h / 2 + ox - (r.lead || 0) * h;
            const row = { y, h: rh, x, w: rw, colons: [], date: !!r.date };
            if (r.lead) { this.placeAmpm(x, y, rh, r.lead * h, m.ampm, keep); x += r.lead * h; }
            r.groups.forEach((g, gi) => {
                if (gi) {
                    const gap = r.gap * g.scale * h;
                    if (r.colon) row.colons.push({ x: x + gap / 2, y: y + rh / 2, size: rh });
                    x += gap;
                }
                g.items.forEach((it, ii) => {
                    if (ii) x += (this.cardFace() ? 0.04 : 0.06) * g.scale * h;
                    const w = it.w * g.scale * h, ih = g.scale * h;
                    this.slot(it.key, it.text, { x, y: y + (rh - ih), w, h: ih }, g.role, it.single);
                    keep.add(it.key);
                    x += w;
                });
            });
            for (const g of r.small || []) {
                x += 0.08 * h;
                g.items.forEach((it, ii) => {
                    if (ii) x += 0.04 * g.scale * h;
                    const w = it.w * g.scale * h, ih = g.scale * h;
                    this.slot(it.key, it.text, { x, y: y + rh - ih, w, h: ih }, 'small', it.single);
                    keep.add(it.key);
                    x += w;
                });
            }
            placed.rows.push(row);
            if (!r.date) {
                block.x = Math.min(block.x, row.x); block.right = Math.max(block.right, row.x + row.w);
                block.h = y + rh - block.y;
            }
            y += rh + (ri < rows.length - 1 ? 0.1 * h : 0);
        });
        block.w = block.right - block.x;
        this.block = block;
        y += pane * h;
        if (below.length) y += lineH * 0.6;
        for (const l of below) { placed.lines.push({ ...l, y, cx: W / 2 + ox }); y += lineH * (l.size || 1) * 1.45; }
        placed.bottom = y;
        if (c.lineFont === 'face') for (const l of placed.lines) this.placeTiles(l, lineH, keep);
        for (const key of [...this.slots.keys()]) if (!keep.has(key)) this.slots.delete(key);
        this.placed = placed;
    }

    // AM or PM in the room left of the hours: a little flip card sitting on
    // the cards' baseline, or two glyphs at the top, as a bedside clock has.
    placeAmpm(x, y, rh, room, text, keep) {
        if (this.cardFace()) {
            const h = rh * 0.19, w = room - rh * 0.04;
            this.slot('ampm', text, { x, y: y + rh - h, w, h }, 'ampm', false);
            keep.add('ampm');
            return;
        }
        const h = rh * 0.2, w = h * FlipArt.ASPECT[this.config.face], gap = h * 0.08;
        [...text].forEach((ch, i) => {
            this.slot(`ampm:${i}`, ch, { x: x + i * (w + gap), y: y + rh * 0.04, w, h }, 'ampm', true);
            keep.add(`ampm:${i}`);
        });
    }

    // A line as a row of small flaps (or the face's glyphs), one a character;
    // its parts apart by a gap, an icon on a flap of its own.
    placeTiles(l, lineH, keep) {
        const card = this.cardFace(), aspect = card ? FLIP_TILE : FlipArt.ASPECT[this.config.face];
        const gap = card ? FLIP_TILE_GAP : 0.05;
        const tokens = this.tokens(l.parts);
        const unit = t => t.gap ? aspect * 0.3 : t.icon ? Math.max(1, aspect) : aspect;
        let h = lineH * (l.size || 1) * 1.25;
        const total = tokens.reduce((s, t, i) => s + unit(t) + (t.gap || i === tokens.length - 1 || tokens[i + 1].gap ? 0 : gap), 0);
        if (total * h > this.W * 0.94) h = this.W * 0.94 / total;
        let x = l.cx - total * h / 2;
        l.tiles = [];
        tokens.forEach((t, i) => {
            const w = unit(t) * h;
            if (!t.gap) {
                const key = `line:${l.key}:${i}`;
                l.tiles.push(this.slot(key, t.text, { x, y: l.y, w, h }, 'line', true, { col: i, reveal: !!l.reveal, dim: !!l.dim, from: ' ' }));
                keep.add(key);
            }
            x += w + (t.gap || tokens[i + 1]?.gap ? 0 : gap * h);
        });
    }

    // A line's parts as tiles: a character each, upper case as a station
    // board's; icons as tokens ('\u0001i:rain:0', '\u0001m:0.42'); between
    // parts a gap, and a dot on a flap of its own after words.
    tokens(parts) {
        const out = [], words = this.config.weatherIcons === 'text';
        const chars = s => { for (const ch of String(s).normalize('NFC').toUpperCase()) out.push({ text: ch }); };
        for (const p of parts) {
            if (out.length && !out[out.length - 1].icon) out.push({ gap: true }, { text: '·' }, { gap: true });
            else if (out.length) out.push({ gap: true });
            if (typeof p === 'string') chars(p);
            else if (p?.icon && words) chars(FlipArt.labelOf(p.icon));
            else if (p?.icon) out.push({ text: `\u0001i:${p.icon}:${p.night ? 1 : 0}`, icon: true });
            else if (p && p.moon !== undefined) out.push({ text: `\u0001m:${p.moon.toFixed(2)}`, icon: true });
        }
        return out;
    }

    static iconOf(text) {
        if (text[0] !== '\u0001') return null;
        const [kind, a, b] = text.slice(1).split(':');
        return kind === 'i' ? { icon: a, night: b === '1' } : { moon: Number(a) };
    }

    // The weather icons' style just now: in the ink at night or as outlines.
    iconStyle() {
        const c = this.config, pal = this.pal;
        const mono = c.weatherIcons === 'mono' || pal?.outline || (this.nightShown > 0.5 && c.dimStyle !== 'plain');
        return mono && c.weatherIcons === 'pixel' ? 'mono' : c.weatherIcons;
    }

    // A slot (a card or a glyph cell) wants to show `text` in `rect`. A new
    // one with meta.from starts from that (a blank flap) and flips in, once
    // the clock has drawn its first frame.
    slot(key, text, rect, role, single, meta) {
        let s = this.slots.get(key);
        if (!s) {
            const start = meta?.from !== undefined && this.settled ? meta.from : text;
            s = { text: start, target: start, queue: [], anim: null, role, single };
            this.slots.set(key, s);
        }
        if (meta) Object.assign(s, meta);
        s.rect = rect;
        s.role = role;
        s.single = single;
        if (text !== s.target) this.change(s, text);
        return s;
    }

    // A flap's way from one character to the next on the drum: forward,
    // the last few letters before it, as a station board settles.
    drum(from, to) {
        const D = FLIP_DRUM, j = D.indexOf(to);
        if (j < 0) return [to];
        let i = Math.max(0, D.indexOf(from));
        const n = (j - i + D.length) % D.length, keep = 5 + Math.floor(Math.random() * 7);
        i = (i + Math.max(0, n - keep)) % D.length;
        const out = [];
        while (i !== j) { i = (i + 1) % D.length; out.push(D[i]); }
        return out.length ? out : [to];
    }

    // A new value: a flip (cards) or a change (glyphs), riffling through the
    // digits between on a station board or, on the hour, a Nixie's roll.
    change(s, text) {
        s.target = text;
        const c = this.config, motion = !this.host.reducedMotion;
        if (!motion || this.host.params.thumb) { s.text = text; s.queue = []; s.anim = null; return; }
        if (s.role === 'line') {
            // A wave from the left; headlines arrive as the panel says.
            const mode = s.reveal ? c.newsReveal : 'flip';
            if (mode === 'none') { s.text = text; s.queue = []; s.anim = null; return; }
            s.queue = mode === 'riffle' ? this.drum(s.text, text) : [text];
            if (!s.anim) this.next(s, mode === 'type' ? this.typed++ * 30 : s.col * 22);
            return;
        }
        let steps = [text];
        const riffle = (c.face === 'solari' && s.single && FLIP_RIFFLE.includes(text) && FLIP_RIFFLE.includes(s.text)) ||
            (c.face === 'nixie' && this.nixieRoll);
        if (riffle && s.text !== text) {
            steps = [];
            let i = FLIP_RIFFLE.indexOf(s.text);
            const end = FLIP_RIFFLE.indexOf(text);
            const loops = c.face === 'nixie' ? 10 : 0;
            for (let n = 0; n < loops + 10 && (n < loops || i !== end); n++) { i = (i + 1) % 10; steps.push(FLIP_RIFFLE[i]); }
            if (steps[steps.length - 1] !== text) steps.push(text);
        }
        s.queue = steps;
        if (!s.anim) this.next(s, this.stagger++ * (c.stagger ? 70 : 0));
    }

    next(s, delay = 0) {
        const to = s.queue.shift();
        if (to === undefined) { s.anim = null; return; }
        const c = this.config, quick = s.queue.length > 0;
        const base = FLIP_CARD_FACES.includes(c.face) ? 460 : c.face === 'lcd' ? 340 : 180;
        const dur = (quick ? Math.min(base, 90) : base) / c.flipSpeed;
        const sticky = c.stickyFlap && !quick && FLIP_CARD_FACES.includes(c.face) && s.role !== 'line' && Math.random() < 0.012;
        s.anim = { from: s.text, to, start: performance.now() + delay, dur, sticky, bounce: c.bounce && !quick && FLIP_CARD_FACES.includes(c.face) };
        s.text = to;
        if (!quick && FLIP_CARD_FACES.includes(c.face) && s.role === 'main') this.clack(delay / 1000 + dur * 0.0009);
        if (this.cat?.perched && s.role !== 'line') this.cat.startled = performance.now() + delay + 700;
    }

    driftNow() {
        const c = this.config;
        if (!(c.driftMinutes > 0)) return { x: 0, y: 0 };
        const slot = Math.floor(this.host.now().getTime() / (c.driftMinutes * FLIP_MIN));
        const target = FlipLogic.drift(slot), d = this.drifted;
        if (d.slot !== slot) {
            d.from = d.slot < 0 || this.host.reducedMotion ? target : { x: d.x, y: d.y };
            d.slot = slot;
            d.start = performance.now();
        }
        const t = Math.min(1, (performance.now() - d.start) / 4000), e = t * t * (3 - 2 * t);
        d.x = d.from.x + (target.x - d.from.x) * e;
        d.y = d.from.y + (target.y - d.from.y) * e;
        d.moving = t < 1;
        return d;
    }

    // ---- Lines -------------------------------------------------------------------------------

    lineParts(date, m) {
        const c = this.config, out = [], now = Date.now();
        const night = this.nightShown > 0.5, hide = k => night && c.nightHide.includes(k);
        const twelve = FlipLogic.use12(c, this.locale);
        // The date, with the time beside it while the cards count a timer down.
        if ((c.datePlace === 'above' || c.datePlace === 'below') && !hide('date')) {
            const parts = [];
            if (this.timer && c.timerShow === 'cards') parts.push(this.timeText(date, twelve));
            parts.push(FlipLogic.dateText(date, c.dateFormat, this.locale));
            if (c.dateExtras.includes('moon')) { const mo = FlipLogic.moon(date.getTime()); parts.push({ moon: mo.phase }); }
            if (c.dateExtras.includes('week')) parts.push(`Week ${FlipLogic.isoWeek(date)}`);
            if (c.dateExtras.includes('dayOfYear')) parts.push(`Day ${FlipLogic.dayOfYear(date)}`);
            if (c.dateExtras.includes('countdown')) { const cd = FlipLogic.countdown(date); if (cd) parts.push(cd); }
            out.push({ key: 'date', parts, above: c.datePlace === 'above', size: 1.1 });
        } else if (this.timer && c.timerShow === 'cards') out.push({ key: 'date', parts: [this.timeText(date, twelve)], above: true, size: 1.1 });
        // A timer or stopwatch.
        if (this.ringing) out.push({ key: 'timer', parts: [`Time's up · ${c.tapControls ? 'tap' : 'press T'}`], size: 1.2, blink: true });
        else if (this.timer) {
            const t = this.timer, v = FlipLogic.timer.value(t, now), run = FlipLogic.timer.running(t);
            const label = t.mode === 'stopwatch' ? 'Stopwatch' : t.pomodoro ? (t.pomodoro.phase === 'work' ? `Focus ${t.pomodoro.done + 1}` : 'Break') : 'Timer';
            const text = c.timerShow === 'cards' ? `${label}${run ? '' : ' · paused'}` : `${label} ${FlipLogic.clockText(v, t.mode === 'stopwatch')}${run ? '' : ' · paused'}`;
            out.push({ key: 'timer', parts: [text], size: c.timerShow === 'cards' ? 1 : 1.3 });
        }
        // The weather.
        if (c.weather && !hide('weather')) {
            if (this.weather) {
                const f = this.weather.forecast;
                const placeMs = WeatherData.placeNow(this.host.now().getTime(), f.utcOffsetSeconds);
                const units = c.weatherUnits === 'auto' ? WeatherData.unitsFor(this.locale) : c.weatherUnits;
                const parts = FlipLogic.weatherLine(WeatherData, f, placeMs, { units, details: c.weatherDetails, twelve, label: this.place?.label?.split(',')[0] });
                const age = WeatherData.age(f.fetchedAt, now);
                if (age && (this.weatherState === 'offline' || now - f.fetchedAt > 3 * 3600000)) parts.push(age);
                out.push({ key: 'weather', parts, size: 1 });
            } else {
                out.push({ key: 'weather', parts: [this.place ? 'Getting the weather…' : 'Set a place under Location in settings for the weather'], size: 0.85, dim: true });
            }
        }
        // The headlines.
        if (c.news && !hide('news')) {
            const items = this.headlines();
            if (!items.length) out.push({ key: 'news0', parts: [this.newsState === 'error' ? 'No headlines: offline' : this.news ? 'No headlines to show' : 'Getting the headlines…'], size: 0.85, dim: true });
            else {
                const shown = c.newsMode === 'cycle' ? [items[this.newsIndex % items.length]] : items;
                const width = this.W * 0.92;
                shown.forEach((it, i) => {
                    for (const [j, text] of this.wrap(it.text, width).entries()) out.push({ key: `news${i}.${j}`, parts: [text], size: 0.95, news: true, reveal: true });
                });
            }
        }
        return out;
    }

    timeText(date, twelve) {
        const h = date.getHours(), m = String(date.getMinutes()).padStart(2, '0');
        return twelve ? `${(h % 12) || 12}:${m} ${h < 12 ? 'AM' : 'PM'}` : `${String(h).padStart(2, '0')}:${m}`;
    }

    headlines() {
        const c = this.config, n = this.news;
        if (!n) return [];
        const o = { count: c.newsCount, max: c.newsLength, skipGrim: c.newsGrim };
        const wiki = FlipLogic.wikiHeadlines({ news: n.wiki.map(story => ({ story })) }, o);
        const hn = FlipLogic.hnHeadlines(n.hn.map(title => ({ title, type: 'story' })), o);
        if (c.newsSource === 'hn') return hn;
        if (c.newsSource === 'both') return FlipLogic.interleave(wiki, hn, c.newsCount);
        return wiki;
    }

    // A headline over two lines at most, on a narrow screen.
    wrap(text, width) {
        const lh = this.placed?.lineH || 16, font = this.config.lineFont, card = this.cardFace();
        const charW = font === 'face' ? lh * 0.95 * 1.25 * (card ? FLIP_TILE + FLIP_TILE_GAP : FlipArt.ASPECT[this.config.face] + 0.05) : font === 'pixel' ? lh * 0.95 * 6 / 9 : font === 'mono' ? lh * 0.95 * 0.78 * 0.6 : lh * 0.95 * 0.78 * 0.52;
        const per = Math.max(12, Math.floor(width / charW));
        if (text.length <= per) return [text];
        const cut = text.lastIndexOf(' ', per);
        const first = text.slice(0, cut > per * 0.5 ? cut : per).trim();
        let rest = text.slice(first.length).trim();
        if (rest.length > per) rest = rest.slice(0, per - 1).replace(/\s+\S*$/, '') + '…';
        return [first, rest];
    }

    // ---- Frames ---------------------------------------------------------------------------------

    frame(ts) {
        if (!this.running) return;
        const dt = Math.min(0.1, Math.max(0, (ts - this.last) / 1000));
        this.last = ts;
        const date = this.host.now(), now = Date.now(), c = this.config;
        this.stagger = this.typed = 0;
        // The minute and the second as they turn.
        const minute = Math.floor(date.getTime() / FLIP_MIN), second = Math.floor(date.getTime() / 1000);
        if (minute !== this.lastMinute) {
            if (this.lastMinute >= 0) this.minuteTurned(date);
            this.lastMinute = minute;
        }
        this.lastSecond = second;
        // The dimmer eases toward where it should be.
        const target = this.nightTarget();
        const k = this.host.reducedMotion ? 1 : 1 - Math.exp(-dt / 0.6);
        this.nightShown += (target - this.nightShown) * (this.lastFrameAt ? k : 1);
        if (Math.abs(target - this.nightShown) < 0.004) this.nightShown = target;
        this.lastFrameAt = now;
        // Timers.
        if (this.timer && FlipLogic.timer.done(this.timer, now) && !this.ringing) this.ring();
        if (this.ringing && now > this.ringing.until) this.dismiss();
        if (this.ringing && now >= this.ringing.next) {
            this.sound.ring(c.timerSound, c.timerVolume);
            this.ringing.next = now + 1600;
        }
        // One headline at a time, in turn.
        if (c.newsMode === 'cycle' && c.news && now >= this.newsTurnAt) {
            if (this.newsTurnAt) this.newsIndex++;
            this.newsTurnAt = now + c.newsSeconds * 1000;
        }
        // Feeds, the cat, the sound.
        this.feeds(now);
        this.cats(dt, now);
        this.syncSound();
        // New Year's Eve.
        this.newYear(date, dt);
        // What to show, where.
        const m = this.model(date);
        const lines = this.lineParts(date, m);
        this.layout(m, lines);
        this.nixieRoll = false;
        this.pal = FlipArt.palette(c, Math.round(this.nightShown * 12) / 12);
        this.draw(date, ts);
        this.settled = true;
        this.schedule(date, now);
        this.frameId = requestAnimationFrame(t => this.frame(t));
    }

    minuteTurned(date) {
        const c = this.config, quiet = FlipLogic.quiet(date, c);
        const info = FlipLogic.chime(date, c);
        if (info && !quiet) this.sound.chime(c.chimeSound, info, c.chimeVolume, c.chimeCount);
        if (date.getMinutes() === 0) this.buzz('hour', (date.getHours() % 12) || 12);
        else this.buzz('minute');
        // A Nixie clock rolls every cathode on the hour, as real ones do to keep them bright.
        this.nixieRoll = c.face === 'nixie' && date.getMinutes() === 0;
        if (c.wipe === 'hourly' && date.getMinutes() === 0 || c.wipe === 'nightly' && date.getHours() === 3 && date.getMinutes() === 0) this.startWipe();
    }

    clack(delay) {
        const c = this.config;
        if (c.clack > 0 && !FlipLogic.quiet(this.host.now(), c)) this.sound.clack(c.clack, delay);
    }

    buzz(kind, hour = 12) {
        const c = this.config;
        if (!c.haptics.includes(kind) || FlipLogic.quiet(this.host.now(), c) || this.host.params.thumb) return;
        const pattern = FlipLogic.hapticPattern(kind, hour, c.hapticCount);
        this.hapticLog.push(kind);
        const app = window.WallpapersApp;
        if (app && typeof app.vibrate === 'function') app.vibrate(JSON.stringify(pattern));
        else if (navigator.vibrate && navigator.maxTouchPoints > 0 && navigator.userActivation?.hasBeenActive) navigator.vibrate(pattern);
    }

    ring() {
        this.ringing = { until: Date.now() + 60000, next: Date.now() };
        this.buzz('timer');
        this.host.toast?.(this.timer?.pomodoro?.phase === 'work' ? '🍅 Focus done: time for a break' : '⏰ Time’s up');
    }

    syncSound() {
        const c = this.config, s = this.sound;
        if (!s.ctx) return;
        const night = this.nightShown;
        const sleep = c.sleepMinutes > 0 ? Math.max(0, Math.min(1, (c.sleepMinutes * FLIP_MIN - (Date.now() - this.noiseOnAt)) / FLIP_MIN)) : 1;
        const level = (1 - night + night * c.nightVolume) * sleep;
        const want = [c.noiseOn && level > 0 ? c.noise : null, c.noiseOn && level > 0 && c.noise2 !== 'off' ? c.noise2 : null];
        const vols = [c.noiseVolume * level, c.noise2Volume * level];
        const key = JSON.stringify([want, vols.map(v => Math.round(v * 100)), c.noiseTone]);
        if (key === this.soundKey) return;
        this.soundKey = key;
        s.tone(c.noiseTone);
        s.noise(0, want[0], vols[0]);
        s.noise(1, want[1], vols[1]);
    }

    wantsSound() {
        const c = this.config;
        return c.noiseOn || c.chime !== 'off' || c.clack > 0;
    }

    // ---- Network ------------------------------------------------------------------------------

    feeds(now) {
        if (this.host.params.thumb) return;
        const c = this.config;
        if (c.weather && this.place) {
            const age = this.weather ? now - this.weather.forecast.fetchedAt : Infinity;
            if ((age >= 30 * FLIP_MIN || this.weatherDue) && now >= (this.retryAt.weather || 0) && !this.fetching.weather) this.fetchWeather();
        }
        if (c.news) {
            const age = this.news ? now - this.news.at : Infinity;
            if ((age >= c.newsMinutes * FLIP_MIN || this.newsDue) && now >= (this.retryAt.news || 0) && !this.fetching.news) this.fetchNews();
        }
    }

    async fetchWeather() {
        this.weatherDue = false;
        const ctl = this.fetching.weather = new AbortController();
        const { lat, lon } = this.place;
        try {
            const res = await fetch(WeatherData.request({ lat, lon, days: 2, units: 'metric' }), { signal: ctl.signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const forecast = WeatherData.normalize(await res.json(), Date.now());
            if (!forecast) throw new Error('not a forecast');
            this.weather = { lat, lon, forecast };
            this.weatherState = 'live';
            this.host.storage.set('weather', this.weather);
        } catch (e) {
            if (ctl.signal.aborted) return;
            this.weatherState = this.weather ? 'offline' : 'error';
            this.retryAt.weather = Date.now() + 5 * FLIP_MIN;
        } finally {
            if (this.fetching.weather === ctl) this.fetching.weather = null;
            this.say();
            this.lines.clear();
            this.host.idleUntil(0);
        }
    }

    async fetchNews() {
        this.newsDue = false;
        const c = this.config, ctl = this.fetching.news = new AbortController();
        const get = async url => { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
        try {
            const next = { at: Date.now(), wiki: this.news?.wiki || [], hn: this.news?.hn || [] };
            if (c.newsSource !== 'hn') {
                // Today's feed in UTC; early in the day it may have no news yet, so yesterday's.
                let json = await get(FlipLogic.wikiUrl(Date.now()));
                if (!Array.isArray(json?.news) || !json.news.length) json = await get(FlipLogic.wikiUrl(Date.now() - 86400000));
                next.wiki = (json?.news || []).map(n => FlipLogic.plain(n?.story)).filter(Boolean).slice(0, 12);
            }
            if (c.newsSource !== 'wikipedia') {
                const ids = (await get('https://hacker-news.firebaseio.com/v0/topstories.json')).slice(0, 12);
                const items = await Promise.all(ids.map(id => get(`https://hacker-news.firebaseio.com/v0/item/${Number(id)}.json`).catch(() => null)));
                next.hn = items.filter(i => i && i.type === 'story' && !i.dead && !i.deleted && typeof i.title === 'string').map(i => i.title);
            }
            this.news = next;
            this.newsState = 'live';
            this.host.storage.set('news', next);
        } catch (e) {
            if (ctl.signal.aborted) return;
            this.newsState = this.news ? 'offline' : 'error';
            this.retryAt.news = Date.now() + 5 * FLIP_MIN;
        } finally {
            if (this.fetching.news === ctl) this.fetching.news = null;
            this.say();
            this.reveal.clear();
            this.host.idleUntil(0);
        }
    }

    // The panel's status line.
    say() {
        const c = this.config, out = [];
        if (c.weather) out.push(!this.place ? '🌦️ Weather: set a place under 📍 Location' : { live: '🌦️ Weather from Open-Meteo', offline: '🌦️ Weather: offline, showing the last forecast', error: '🌦️ Weather: couldn’t reach Open-Meteo' }[this.weatherState] || (this.weather ? '🌦️ Weather (saved)' : '🌦️ Weather: on its way'));
        if (c.news) out.push({ live: '📰 Headlines in', offline: '📰 Headlines: offline, showing the last ones', error: '📰 Headlines: couldn’t reach the source' }[this.newsState] || (this.news ? '📰 Headlines (saved)' : '📰 Headlines: on their way'));
        if (this.wantsSound()) out.push(this.sound.running ? '🔊 Sound on' : '🔈 Sound starts at your first click or key on the clock');
        this.status = out.join(' · ');
        this.host.panel?.({ status: { info: this.status || 'Keys: S seconds · H 12/24 · L face · T timer · W stopwatch · N sound · D dim · M a cat' } });
    }

    // ---- The cat --------------------------------------------------------------------------------

    cats(dt, now) {
        const c = this.config;
        if (this.thumbCat && this.block && !this.cat) this.perchNow();
        if (!this.cat) {
            const hidden = this.nightShown > 0.5 && c.nightHide.includes('neko');
            if (c.neko && !hidden && !this.host.reducedMotion && now >= this.nextCatAt && this.block && !this.host.params.thumb) this.visit();
            return;
        }
        this.stepCat(dt, now);
    }

    // In whole pixels of the 32 px art, about a third of a card tall.
    catSize() {
        const unit = this.placed ? this.placed.h * 0.34 : Math.min(this.W, this.H) * 0.12;
        return Math.max(1, Math.round(unit * this.config.nekoSize / 32)) * 32;
    }

    look() {
        // Assorted, without the pink coats.
        const c = this.config, today = this.host.now();
        const ASSORTED = ['orange', 'classic', 'black', 'calico', 'galaxy', 'gray', 'ghost', 'siamese', 'tuxedo', 'gold', 'cow'];
        const day = Math.floor(new Date(today.getFullYear(), today.getMonth(), today.getDate()) / 864e5);
        const coat = c.nekoCoat === 'assorted' ? ASSORTED[day % ASSORTED.length] : NekoSprites.coats[c.nekoCoat] ? c.nekoCoat : 'classic';
        if (!this.catLook || this.catLook.coat !== coat) this.catLook = { coat, art: NekoSprites.build(coat) };
        const hat = NekoHats.pick(c.nekoHat, 0, today);
        if (this.catLook.hatName !== hat) { this.catLook.hatName = hat; this.catLook.hat = hat ? NekoHats.build(hat) : null; }
        return this.catLook;
    }

    // A visit: in from one side, one of the antics, out again.
    visit() {
        const c = this.config, W = this.W, size = this.catSize();
        const antics = c.nekoAntics.filter(a => a !== 'nap');
        const night = this.nightShown > 0.5 && c.nekoAntics.includes('nap');
        const pick = night && this.block ? 'perch' : antics[Math.floor(Math.random() * antics.length)] || 'dash';
        const dir = Math.random() < 0.5 ? 1 : -1;
        const ground = this.H - this.host.insets.bottom - 4;
        const start = dir > 0 ? -size : W + size, exit = dir > 0 ? W + size : -size;
        const plan = [];
        if (pick === 'wash') plan.push({ do: 'run', x: W * (0.3 + Math.random() * 0.4) }, { do: 'act', frames: ['jare2', 'mati2'], secs: 2.6 }, { do: 'act', frames: ['mati3'], secs: 0.9 }, { do: 'act', frames: ['kaki1', 'kaki2'], secs: 1.4 });
        else if (pick === 'claw') plan.push({ do: 'run', x: dir > 0 ? W - size * 0.45 : size * 0.45 }, { do: 'act', frames: dir > 0 ? ['rtogi1', 'rtogi2'] : ['ltogi1', 'ltogi2'], secs: 2.8 }, { do: 'turn' });
        else if (pick === 'perch' && this.block) {
            const b = this.block, x = b.x + b.w * (Math.random() < 0.5 ? 0.1 + Math.random() * 0.12 : 0.78 + Math.random() * 0.12);
            plan.push({ do: 'run', x }, { do: 'jump', x, y: b.y }, { do: 'sit', secs: night ? 480 : 18 + Math.random() * 20, nap: night }, { do: 'jump', x: x + dir * size * 1.5, y: ground }, { do: 'run', x: exit });
        }
        plan.push({ do: 'run', x: exit, leave: true });
        this.cat = { x: start, y: ground, dir, plan, step: null, frameT: 0, t: 0, size, perched: false };
        this.nextStep();
    }

    // The thumbnail: a cat sitting on the clock.
    perchNow() {
        const size = this.catSize(), b = this.block;
        this.cat = { x: b.x + b.w * 0.86, y: b.y, dir: 1, plan: [{ do: 'sit', secs: 1e9 }], step: null, frameT: 0, t: 0, size, perched: true };
        this.nextStep();
    }

    bolt() {
        const cat = this.cat;
        if (!cat) return;
        const ground = this.H - this.host.insets.bottom - 4, exit = cat.dir > 0 ? this.W + cat.size : -cat.size;
        cat.plan = cat.perched ? [{ do: 'jump', x: cat.x + cat.dir * cat.size * 1.5, y: ground }, { do: 'run', x: exit, leave: true, fast: true }] : [{ do: 'run', x: exit, leave: true, fast: true }];
        this.nextStep();
    }

    nextStep() {
        const cat = this.cat, s = cat.plan.shift();
        if (!s) { this.cat = null; this.nextCatAt = Date.now() + this.config.nekoMinutes * FLIP_MIN * (0.6 + Math.random() * 0.8); return; }
        if (s.do === 'turn') { cat.dir = -cat.dir; s.do = 'run'; s.x = cat.dir > 0 ? this.W + cat.size : -cat.size; s.leave = true; }
        if (s.do === 'jump') { s.from = { x: cat.x, y: cat.y }; s.t = 0; s.dur = 0.65; }
        cat.step = s;
        cat.t = 0;
    }

    stepCat(dt, now) {
        const cat = this.cat, s = cat.step;
        if (!s) return;
        cat.t += dt;
        cat.frameT += dt;
        if (s.do === 'run') {
            const speed = Math.min(this.W * 0.28, cat.size * 5) * (s.fast ? 2 : 1);
            const dx = s.x - cat.x;
            cat.dir = Math.sign(dx) || cat.dir;
            cat.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
            cat.perched = false;
            if (Math.abs(s.x - cat.x) < 0.5) this.nextStep();
        } else if (s.do === 'jump') {
            const p = Math.min(1, cat.t / s.dur), up = s.y < s.from.y;
            cat.x = s.from.x + (s.x - s.from.x) * p;
            cat.y = s.from.y + (s.y - s.from.y) * p - Math.sin(p * Math.PI) * cat.size * (up ? 1.2 : 0.5);
            if (p >= 1) { cat.perched = up; this.nextStep(); }
        } else if (s.do === 'act' || s.do === 'sit') {
            // A perched cat stays on the clock as it drifts.
            if (cat.perched && this.block) cat.y = this.block.y;
            const nap = s.do === 'sit' && s.nap && cat.t > 6;
            if (nap) cat.napping = true;
            if (s.do === 'sit' && !s.nap && this.nightShown > 0.5 && this.config.nekoAntics.includes('nap')) s.nap = true;
            if (s.do === 'sit' && s.nap && this.nightShown < 0.3 && cat.t > 8) cat.t = s.secs;   // morning: up and off
            if (cat.t >= s.secs) { cat.napping = false; this.nextStep(); }
        }
    }

    catFrame(now) {
        const cat = this.cat, s = cat.step, flip = Math.floor(cat.frameT / 0.12) % 2 + 1;
        if (!s) return 'mati2';
        if (s.do === 'run') return (cat.dir > 0 ? 'right' : 'left') + flip;
        if (s.do === 'jump') {
            const rising = cat.t < s.dur / 2 && s.y < s.from.y;
            if (Math.abs(s.x - s.from.x) < 4) return (rising ? 'up' : 'down') + flip;
            return (rising ? (cat.dir > 0 ? 'upright' : 'upleft') : (cat.dir > 0 ? 'dwright' : 'dwleft')) + flip;
        }
        if (s.do === 'act') return s.frames[Math.floor(cat.t / 0.25) % s.frames.length];
        if (cat.startled && performance.now() < cat.startled) return 'awake';
        if (cat.napping) return 'sleep' + (Math.floor(cat.t / 0.9) % 2 + 1);
        // Sitting: now and then a wash, a scratch or a yawn.
        const beat = Math.floor(cat.t / 0.3), phase = Math.floor(cat.t / 4) % 6;
        if (phase === 2) return beat % 2 ? 'jare2' : 'mati2';
        if (phase === 4) return beat % 2 ? 'kaki1' : 'kaki2';
        if (phase === 5 && cat.t % 4 < 0.9) return 'mati3';
        return 'mati2';
    }

    drawCat(g, now) {
        const cat = this.cat, look = this.look(), name = this.catFrame(now);
        const sprite = look.art.frames[0][name] || look.art.frames[0].mati2;
        const size = cat.size, px = size / 32;
        const left = Math.round(cat.x - size / 2), top = Math.round(cat.y - size + px * 2);
        cat.rect = { x: left, y: top, w: size, h: size };
        g.imageSmoothingEnabled = false;
        g.drawImage(sprite, left, top, size, size);
        const hat = look.hat;
        if (hat && NekoHats.anchors[name]) {
            const [hx, hy, facing] = NekoHats.anchors[name], mirror = facing < 0;
            const frames = mirror ? hat.left : hat.right;
            const x = Math.round(hx - (mirror ? hat.width - 1 - hat.ax : hat.ax)), y = hy - hat.height + hat.sink;
            g.drawImage(frames[0], left + Math.round(x * px), top + Math.round(y * px), Math.round(hat.width * px), Math.round(hat.height * px));
        }
        if (cat.napping) {
            // Zs rising.
            const t = performance.now() / 1000, lh = Math.max(1, Math.round(px));
            for (let i = 0; i < 2; i++) {
                const p = (t * 0.35 + i * 0.5) % 1;
                g.globalAlpha = Math.sin(p * Math.PI) * 0.8;
                FlipArt.pixelDraw(g, 'Z', left + size * (0.7 + p * 0.3), top - p * size * 0.6, lh * (i ? 1 : 1.5), this.pal.text);
            }
            g.globalAlpha = 1;
        }
        g.imageSmoothingEnabled = true;
    }

    // ---- New Year's Eve, and the wipe ---------------------------------------------------------

    newYear(date, dt) {
        const c = this.config;
        this.countdown = 0;
        if (!c.newYear) return;
        if (date.getMonth() === 11 && date.getDate() === 31 && date.getHours() === 23 && date.getMinutes() === 59 && date.getSeconds() >= 50) {
            this.countdown = 60 - date.getSeconds();
        }
        const first = date.getMonth() === 0 && date.getDate() === 1 && date.getHours() === 0 && date.getMinutes() === 0;
        this.happy = first ? date.getFullYear() : 0;
        if (first && date.getSeconds() < 30 && !this.host.reducedMotion && this.confetti.length < 200 * this.density) {
            const COLOURS = ['#ffd23a', '#5ff6d8', '#ffffff', '#3dff7a', '#ff9636', '#4aa8ff'];
            for (let i = 0; i < 6; i++) this.confetti.push({ x: Math.random() * this.W, y: -10, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120, s: 3 + Math.random() * 4, c: COLOURS[i % COLOURS.length], a: Math.random() * 6 });
        }
        for (const p of this.confetti) { p.x += p.vx * dt + Math.sin(p.a) * 20 * dt; p.y += p.vy * dt; p.a += dt * 3; }
        this.confetti = this.confetti.filter(p => p.y < this.H + 10);
    }

    startWipe() {
        if (this.host.reducedMotion) return;
        this.wipe = { start: performance.now(), dur: 8000 };
    }

    // ---- Drawing ----------------------------------------------------------------------------------

    draw(date, ts) {
        const g = this.ctx, d = this.dpr, c = this.config, pal = this.pal, now = performance.now();
        g.setTransform(d, 0, 0, d, 0, 0);
        g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = pal.bg;
        g.fillRect(0, 0, this.W, this.H);
        this.animating = false;
        this.slowMs = Infinity;
        // Panels behind glyph faces: an LCD's glass, a CRT's screen.
        if (c.face === 'lcd' || c.face === 'crt') {
            for (const r of this.placed.rows) {
                const p = r.h * 0.12;
                g.fillStyle = c.face === 'lcd' && !pal.outline ? pal.card : FlipArt.mix(pal.card, '#000000', 0.2);
                FlipArt.round(g, r.x - p, r.y - p, r.w + 2 * p, r.h + 2 * p, r.h * (c.face === 'crt' ? 0.14 : 0.06));
                g.fill();
                if (c.face === 'crt') {
                    g.strokeStyle = FlipArt.alpha(pal.ink, 0.12);
                    g.lineWidth = 2;
                    g.stroke();
                }
            }
        }
        // Colons.
        const colon = this.colon(), sec = date.getSeconds();
        if (colon !== 'off') {
            let a = 1;
            if (colon === 'blink') a = sec % 2 ? 0.15 : 1;
            if (colon === 'breathe' && !this.host.reducedMotion) { a = 0.3 + 0.7 * (0.5 + 0.5 * Math.cos(2 * Math.PI * ((date.getMilliseconds() + sec * 1000) % 2000) / 2000)); this.slowMs = Math.min(this.slowMs, 66); }
            g.fillStyle = FlipArt.alpha(pal.ink, a);
            for (const r of this.placed.rows) for (const cl of r.colons) {
                const s = Math.max(2, cl.size * 0.085);
                for (const dy of [-0.18, 0.18]) {
                    g.beginPath();
                    if (c.face === 'crt' || c.face === 'lcd' || c.face === 'segment' || c.face === 'vfd') g.rect(cl.x - s / 2, cl.y + dy * cl.size - s / 2, s, s);
                    else g.arc(cl.x, cl.y + dy * cl.size, s / 2, 0, Math.PI * 2);
                    g.fill();
                }
            }
        }
        // Cards or glyphs.
        const ringing = !!this.ringing, flash = ringing && Math.floor(now / 400) % 2;
        const paused = this.timer && !FlipLogic.timer.running(this.timer) && c.timerShow === 'cards';
        g.globalAlpha = flash ? 0.25 : paused ? 0.55 + 0.45 * Math.abs(Math.sin(now / 900)) : 1;
        if (ringing || paused) this.slowMs = Math.min(this.slowMs, 80);
        for (const [, s] of this.slots) {
            if (s.role === 'line') continue;   // drawn with their lines
            if (this.cardFace()) this.drawCard(g, s, now);
            else this.drawGlyph(g, s, now);
        }
        g.globalAlpha = 1;
        // Seconds as a bar.
        if (c.seconds && c.secondsStyle === 'bar' && !(this.nightShown > 0.5 && c.nightHide.includes('seconds')) && this.block) {
            const b = this.block, y = b.y + b.h + Math.max(3, this.placed.h * 0.05), w = b.w * (sec + 1) / 60;
            g.fillStyle = FlipArt.alpha(pal.ink, 0.12);
            g.fillRect(b.x, y, b.w, Math.max(2, this.placed.h * 0.02));
            g.fillStyle = FlipArt.alpha(pal.ink, 0.7);
            g.fillRect(b.x, y, w, Math.max(2, this.placed.h * 0.02));
        }
        // Lines.
        for (const l of this.placed.lines) this.drawLine(g, l, now);
        this.drawCredits(g);
        // The cat.
        if (this.cat) { this.drawCat(g, now); this.animating = this.animating || !this.catResting(); }
        // The tap strip.
        if (this.strip && Date.now() < this.strip.until) this.drawStrip(g);
        else this.strip = null;
        // New Year's confetti (the countdown is on the cards).
        for (const p of this.confetti) {
            g.fillStyle = p.c;
            g.fillRect(p.x, p.y, p.s, p.s * (0.4 + 0.6 * Math.abs(Math.sin(p.a))));
        }
        if (this.confetti.length) this.animating = true;
        // The dimmer: the brightness, and a candle's flicker.
        let level = c.brightness * (1 - this.nightShown * (1 - c.dimLevel));
        if (c.dimStyle === 'candle' && this.nightShown > 0.05 && !this.host.reducedMotion) {
            const t = now / 1000;
            level *= 1 - this.nightShown * 0.08 * (0.5 + 0.5 * Math.sin(t * 7.1) * Math.sin(t * 2.3 + 1) + 0.3 * Math.sin(t * 13.7));
            this.slowMs = Math.min(this.slowMs, 66);
        }
        if (level < 1) {
            g.fillStyle = `rgba(0,0,0,${1 - Math.max(0, level)})`;
            g.fillRect(0, 0, this.W, this.H);
        }
        // The burn-in wipe: a bar that inverts what it passes over.
        if (this.wipe) {
            const p = (now - this.wipe.start) / this.wipe.dur;
            if (p >= 1) this.wipe = null;
            else {
                g.globalCompositeOperation = 'difference';
                g.fillStyle = '#ffffff';
                const w = this.W * 0.12;
                g.fillRect(-w + (this.W + w) * p, 0, w, this.H);
                g.globalCompositeOperation = 'source-over';
                this.animating = true;
            }
        }
    }

    catResting() {
        const s = this.cat?.step;
        return !!s && (s.do === 'sit' || s.do === 'act');
    }

    bake(key, make) {
        let b = this.bakes.get(key);
        if (!b) {
            // Room for the clock and a few sizes of every flap on the drum.
            if (this.bakes.size > 900) this.bakes.clear();
            b = make();
            this.bakes.set(key, b);
        }
        return b;
    }

    cardArt(s, text, w, h) {
        const c = this.config, pal = this.pal, d = this.dpr;
        const icon = FlipClockAnimationManager.iconOf(text), icons = icon ? this.iconStyle() : '';
        // A line's flaps stay solid; its letters take the lines' brightness.
        const ink = s.role === 'line' ? FlipArt.mix(pal.card, pal.ink, c.lineOpacity * (s.dim ? 0.5 : 1)) : pal.ink;
        const key = `c|${text}|${Math.round(w * d)}|${Math.round(h * d)}|${ink}|${pal.card}|${pal.outline}|${s.role}|${icons}`;
        const fit = s.role === 'line' ? 0.84 : s.role === 'ampm' ? 0.56 : s.role === 'date' ? 0.5 : /^[0-9 ]+$/.test(text) ? 0.74 : 0.5;
        // A character the pixel font hasn't (a headline in another script, an emoji) falls back to the sans.
        const font = c.font === 'pixel' && !FlipArt.pixelText(text) ? 'sans' : c.font;
        return this.bake(key, () => FlipArt.card({
            text: icon ? '' : text, font: font === 'segment' ? 'sans' : font, seg: font === 'segment', weight: c.weight, ink, card: pal.card,
            radius: c.cardRadius, hinge: c.hinge, outline: pal.outline, solari: c.face === 'solari', fit, icon, icons, cap: s.role === 'line',
        }, w * d, h * d));
    }

    drawCard(g, s, now) {
        const r = s.rect, c = this.config;
        if (c.cardShadow && !this.pal.outline) {
            g.fillStyle = 'rgba(0,0,0,0.5)';
            FlipArt.round(g, r.x, r.y + r.h * 0.03, r.w, r.h, r.h * c.cardRadius);
            g.fill();
        }
        const a = s.anim;
        if (!a || now < a.start) {
            const shown = a ? a.from : s.text;
            g.drawImage(this.cardArt(s, shown, r.w, r.h), r.x, r.y, r.w, r.h);
            if (a) this.animating = true;
            return;
        }
        this.animating = true;
        let p = (now - a.start) / a.dur;
        // A sticky flap catches at the top, shivers, then lets go.
        if (a.sticky) {
            const ms = now - a.start, holdAt = a.dur * 0.4;
            if (ms > holdAt && ms < holdAt + 700) p = 0.4 + 0.02 * Math.sin(ms / 18);
            else if (ms >= holdAt + 700) p = (ms - 700) / a.dur;
        }
        const end = a.bounce ? 1.3 : 1;
        if (p >= end) {
            s.anim = null;
            this.next(s);
            g.drawImage(this.cardArt(s, s.text, r.w, r.h), r.x, r.y, r.w, r.h);
            return;
        }
        const from = this.cardArt(s, a.from, r.w, r.h), to = this.cardArt(s, a.to, r.w, r.h);
        const sw = from.width, sh = from.height, half = sh / 2, mid = r.y + r.h / 2;
        // Behind: the new top, and the old bottom until the flap covers it.
        g.drawImage(to, 0, 0, sw, half, r.x, r.y, r.w, r.h / 2);
        g.drawImage(p < 0.5 ? from : to, 0, half, sw, half, r.x, mid, r.w, r.h / 2);
        // The falling flap: the old top folding down, then the new bottom unfolding.
        let s2, img, top;
        if (p < 0.5) { s2 = Math.cos(p * Math.PI); img = from; top = true; }
        else if (p <= 1) { s2 = -Math.cos(p * Math.PI); img = to; top = false; }
        else { s2 = 1 - 0.12 * Math.sin((p - 1) / 0.3 * Math.PI); img = to; top = false; }
        const fh = r.h / 2 * Math.max(0.001, s2);
        if (r.h < 48) {
            // A small flap (a line's, AM or PM, seconds): shaded by a veil, no scratch canvas for each.
            const fy = top ? mid - fh : mid;
            g.drawImage(img, 0, top ? 0 : half, sw, half, r.x, fy, r.w, fh);
            g.fillStyle = `rgba(0,0,0,${0.55 * (1 - s2)})`;
            g.fillRect(r.x, fy, r.w, fh);
            return;
        }
        const sc = this.scratch;
        sc.width = sw; sc.height = Math.ceil(half);
        const x = sc.getContext('2d');
        x.drawImage(img, 0, top ? 0 : half, sw, half, 0, 0, sw, half);
        x.globalCompositeOperation = 'source-atop';
        x.fillStyle = `rgba(0,0,0,${0.55 * (1 - s2)})`;
        x.fillRect(0, 0, sw, half);
        x.globalCompositeOperation = 'source-over';
        // A little wider as it swings toward you.
        const grow = r.w * 0.03 * (1 - s2);
        g.drawImage(sc, 0, 0, sw, half, r.x - grow, top ? mid - fh : mid, r.w + 2 * grow, fh);
    }

    drawGlyph(g, s, now) {
        const r = s.rect, c = this.config, pal = this.pal, d = this.dpr;
        // A line's characters and AM or PM are spelled in fourteen segments on the segment faces.
        const alpha = s.role === 'line' || s.role === 'ampm';
        const art = text => {
            const icon = FlipClockAnimationManager.iconOf(text), icons = icon ? this.iconStyle() : '';
            return this.bake(`g|${c.face}|${text}|${Math.round(r.w * d)}|${Math.round(r.h * d)}|${pal.ink}|${pal.outline}|${alpha}|${icons}`,
                () => FlipArt.glyph(c.face, text, r.w * d, r.h * d, pal, { alpha, icon, icons }));
        };
        const put = (text, alpha = 1, dy = 0) => {
            const b = art(text), pad = b.pad / d, prev = g.globalAlpha;
            g.globalAlpha = prev * alpha;
            g.drawImage(b.canvas, r.x - pad, r.y - pad + dy, r.w + 2 * pad, r.h + 2 * pad);
            g.globalAlpha = prev;
        };
        const a = s.anim;
        if (!a) { put(s.text); return; }
        this.animating = true;
        const p = Math.max(0, (now - a.start) / a.dur);
        if (p >= 1) { s.anim = null; this.next(s); put(s.text); return; }
        if (c.face === 'dots') {
            // The new character rolls up from below, inside the cell.
            g.save();
            g.beginPath(); g.rect(r.x - r.w * 0.2, r.y, r.w * 1.4, r.h); g.clip();
            put(a.from, 1, -p * r.h);
            put(a.to, 1, (1 - p) * r.h);
            g.restore();
        } else if (c.face === 'crt') {
            put(a.to);
            if (p < 0.7) { g.fillStyle = FlipArt.alpha(pal.ink, 0.85); g.fillRect(r.x + r.w * 0.1, r.y + r.h * 0.82, r.w * 0.8, r.h * 0.1); }
        } else if (c.face === 'lcd') {
            // Liquid crystal is slow: the old fades out after the new is in.
            put(a.to, Math.min(1, p * 2));
            put(a.from, Math.max(0, 1 - p) * 0.8);
        } else {
            put(a.from, 1 - p);
            put(a.to, p);
        }
    }

    // A line of text, baked; headlines riffle or type in when they change.
    drawLine(g, l, now) {
        if (l.tiles) { this.drawTiles(g, l, now); return; }
        const c = this.config, pal = this.pal, d = this.dpr;
        const h = Math.round(this.placed.lineH * (l.size || 1));
        let parts = l.parts;
        const text = JSON.stringify(parts);
        let rv = this.reveal.get(l.key);
        if (l.reveal && c.newsReveal !== 'none' && !this.host.reducedMotion && !this.host.params.thumb) {
            if (!rv || rv.text !== text) { rv = { text, start: now }; this.reveal.set(l.key, rv); }
            const p = (now - rv.start) / 1800;
            if (p < 1 && typeof parts[0] === 'string') {
                this.animating = true;
                const s = parts[0];
                if (c.newsReveal === 'type') parts = [s.slice(0, Math.floor(s.length * p)) + '█'];
                else if (c.newsReveal === 'riffle') {
                    const POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                    parts = [[...s].map((ch, i) => ch === ' ' || p * 1.4 > i / s.length + 0.4 ? ch : POOL[Math.floor(Math.random() * POOL.length)]).join('')];
                }
            }
            if (c.newsReveal === 'fade' && p < 1) { g.globalAlpha = Math.max(0, p); this.animating = true; }
        }
        const icons = this.iconStyle();
        const key = `l|${JSON.stringify(parts)}|${h}|${pal.text}|${c.lineFont}|${icons}`;
        let b = this.lines.get(key);
        if (!b) {
            if (this.lines.size > 60) this.lines.clear();
            b = FlipArt.line(parts, Math.round(h * d), { font: c.lineFont, ink: pal.text, icons });
            this.lines.set(key, b);
        }
        let w = b.w / d, hh = b.h / d;
        const max = this.W * 0.94;
        if (w > max) { hh *= max / w; w = max; }
        const blink = l.blink && Math.floor(now / 500) % 2;
        if (l.blink) this.slowMs = Math.min(this.slowMs, 100);
        g.globalAlpha *= (l.dim ? 0.5 : 1) * c.lineOpacity * (blink ? 0.35 : 1);
        g.imageSmoothingEnabled = c.lineFont !== 'pixel';
        g.drawImage(b.canvas, Math.round(l.cx - w / 2), Math.round(l.y), Math.round(w), Math.round(hh));
        g.imageSmoothingEnabled = true;
        g.globalAlpha = 1;
    }

    // A line of flaps (or glyphs), each flipping on its own; an LCD's glass
    // or a CRT's screen behind, as behind the time.
    drawTiles(g, l, now) {
        const c = this.config, pal = this.pal, card = this.cardFace(), tiles = l.tiles;
        if (!tiles.length) return;
        const blink = l.blink && Math.floor(now / 500) % 2;
        if (l.blink) this.slowMs = Math.min(this.slowMs, 100);
        // Glyphs dim as the lines do; cards stay solid and dim their letters (cardArt).
        const alpha = (card ? 1 : (l.dim ? 0.5 : 1) * c.lineOpacity) * (blink ? 0.35 : 1);
        if (!card && (c.face === 'lcd' || c.face === 'crt')) {
            const first = tiles[0].rect, last = tiles[tiles.length - 1].rect, p = first.h * 0.18;
            g.globalAlpha = alpha;
            g.fillStyle = c.face === 'lcd' && !pal.outline ? pal.card : FlipArt.mix(pal.card, '#000000', 0.2);
            FlipArt.round(g, first.x - p, first.y - p, last.x + last.w - first.x + 2 * p, first.h + 2 * p, first.h * 0.12);
            g.fill();
        }
        g.globalAlpha = alpha;
        for (const s of tiles) {
            if (card) this.drawCard(g, s, now);
            else this.drawGlyph(g, s, now);
        }
        g.globalAlpha = 1;
    }

    // Credits for the data, small in a corner, only while it's shown.
    drawCredits(g) {
        const c = this.config, out = [];
        if (c.weather && this.weather) out.push('Weather: Open-Meteo.com');
        if (c.news && this.news) {
            if (c.newsSource !== 'hn') out.push('News: Wikipedia, CC BY-SA');
            if (c.newsSource !== 'wikipedia') out.push('Hacker News');
        }
        if (this.wantsSound() && !this.sound.running && !this.host.params.thumb) out.push('Click, tap or press a key for sound');
        if (!out.length) return;
        const text = out.join(' · '), size = Math.max(9, Math.round(Math.min(this.W, this.H) * 0.016));
        g.font = `${size}px ${FlipArt.fontFor('system')}`;
        g.textAlign = 'right';
        g.textBaseline = 'bottom';
        g.fillStyle = FlipArt.alpha(this.pal.text, 0.3);
        const o = FlipLogic.orbit(this.lastMinute, this.config.shiftPx);
        g.fillText(text, this.W - this.host.insets.right - 10 + o.x, this.H - this.host.insets.bottom - 8 + o.y);
        g.textAlign = 'left';
    }

    drawStrip(g) {
        const chips = this.chips(), size = Math.max(14, Math.round(Math.min(this.W, this.H) * 0.035));
        g.font = `600 ${size}px ${FlipArt.fontFor('system')}`;
        const pad = size * 0.7, gap = size * 0.5, h = size * 2;
        const widths = chips.map(ch => g.measureText(ch.label).width + 2 * pad);
        let x = (this.W - widths.reduce((a, b) => a + b, 0) - gap * (chips.length - 1)) / 2;
        const y = this.H - this.host.insets.bottom - h - size;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const c = this.config, pal = this.pal, d = this.dpr, card = this.cardFace();
        chips.forEach((ch, i) => {
            ch.rect = { x, y, w: widths[i], h };
            if (card) {
                // On a card face the buttons are cards too; the one that's on is lit.
                const font = c.font === 'pixel' && !FlipArt.pixelText(ch.label) ? 'sans' : c.font;
                const art = this.bake(`chip|${ch.label}|${ch.on}|${Math.round(widths[i] * d)}|${Math.round(h * d)}|${pal.ink}|${pal.card}|${pal.outline}`, () => FlipArt.card({
                    text: ch.label, font: font === 'segment' ? 'sans' : font, seg: font === 'segment', weight: c.weight, ink: pal.ink,
                    card: ch.on ? FlipArt.mix(pal.card, pal.ink, 0.22) : pal.card, radius: c.cardRadius, hinge: c.hinge, outline: pal.outline, fit: 0.46,
                }, widths[i] * d, h * d));
                g.drawImage(art, x, y, widths[i], h);
            } else {
                g.fillStyle = FlipArt.alpha(pal.text, ch.on ? 0.3 : 0.12);
                FlipArt.round(g, x, y, widths[i], h, h / 2);
                g.fill();
                g.fillStyle = pal.text;
                g.fillText(ch.label, x + widths[i] / 2, y + h / 2);
            }
            x += widths[i] + gap;
        });
        g.textAlign = 'left';
        this.strip.chips = chips;
    }

    // ---- Pacing ----------------------------------------------------------------------------------

    schedule(date, now) {
        const c = this.config, cat = this.cat;
        const converging = Math.abs(this.nightTarget() - this.nightShown) > 0.004;
        if (this.animating || converging || this.drifted.moving || (cat && !this.catResting())) return;
        // Something slow: a resting cat's frames, a breathing colon, a candle, a stopwatch's tenths.
        let ms = 60000 - (date.getSeconds() * 1000 + date.getMilliseconds()) + 15;
        const second = 1000 - date.getMilliseconds() + 15;
        const shown = this.timer && (c.timerShow === 'cards' || FlipLogic.timer.running(this.timer));
        if (c.seconds || this.colon() === 'blink' || shown || this.countdown) ms = Math.min(ms, second);
        if (this.timer?.mode === 'stopwatch' && FlipLogic.timer.running(this.timer) && c.timerShow === 'line') ms = Math.min(ms, 100);
        // A running timer's seconds turn on its own beat, not the clock's.
        if (shown && FlipLogic.timer.running(this.timer)) {
            const t = this.timer, beat = t.mode === 'timer' ? (t.endAt - now) % 1000 : 1000 - (now - t.startAt) % 1000;
            ms = Math.min(ms, Math.max(5, beat + 15));
        }
        if (cat) ms = Math.min(ms, 120);
        ms = Math.min(ms, this.slowMs);
        if (c.neko && !cat) ms = Math.min(ms, Math.max(20, this.nextCatAt - now));
        if (this.wakeUntil > now) ms = Math.min(ms, this.wakeUntil - now + 20);
        if (this.strip) ms = Math.min(ms, Math.max(20, this.strip.until - now));
        if (c.newsMode === 'cycle' && c.news) ms = Math.min(ms, Math.max(20, this.newsTurnAt - now));
        if (c.idleMinutes > 0) {
            const at = this.lastInput + c.idleMinutes * FLIP_MIN;
            if (at > now) ms = Math.min(ms, at - now + 20);
        }
        this.host.idleUntil(Math.max(1, ms));
    }

    // For the smoke test.
    debugState() {
        const slots = {};
        for (const [k, s] of this.slots) slots[k] = s.target;
        return {
            slots, night: this.nightShown, timer: this.timer, ringing: !!this.ringing, cat: this.cat ? { step: this.cat.step?.do, perched: this.cat.perched } : null,
            lines: this.placed?.lines.map(l => ({ key: l.key, parts: l.parts })), block: this.block, sound: this.sound.log.slice(), haptics: this.hapticLog.slice(),
            weather: this.weatherState, news: this.newsState, face: this.config.face,
        };
    }
}
