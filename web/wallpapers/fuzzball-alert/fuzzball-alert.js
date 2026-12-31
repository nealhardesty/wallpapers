// ============================================================================
// Fuzzball Alert — wallpaper manager (SPEC §10.59).
//
// Dedicated Tribbles tribute: chirpy, purring fuzzballs tumble from overhead
// starship air ducts, multiply into a cozy mountain, and beam out in a
// shimmering golden transporter sweep before starting over.
// ============================================================================

class FuzzballAlertAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.paused = false;
        this.frameId = 0;
        this.lastTime = 0;
        this.width = 0;
        this.height = 0;
        this.listeners = [];
        this.dragLast = null;
        this.renderer = new FuzzballArt.Renderer();
        this.world = null;
    }

    start() {
        if (this.running) return;
        this.running = true;

        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'fuzzball-alert-canvas';
        Object.assign(canvas.style, {
            position: 'fixed',
            inset: '0',
            width: '100%',
            height: '100%',
            zIndex: '-1',
            pointerEvents: 'none',
        });
        document.body.appendChild(canvas);
        this.ctx = canvas.getContext('2d', { alpha: false });

        this._resize();
        this.world = new FuzzballLogic.World({
            seed: Math.floor(Math.random() * 2147483647) || 7,
            width: this.width,
            height: this.height,
            floorInset: this.host.insets?.bottom || 0,
            config: this.config,
            density: this.host.quality?.density ?? 1,
        });
        this._syncTouchAction();
        this._listen();
        this._draw();

        this.lastTime = 0;
        this.frameId = requestAnimationFrame(t => this._frame(t));
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        cancelAnimationFrame(this.frameId);
        for (const off of this.listeners) off();
        this.listeners.length = 0;
        document.documentElement.style.touchAction = '';
        this.canvas?.remove();
        this.canvas = null;
        this.ctx = null;
    }

    onPause() { this.paused = true; }
    onResume() { this.paused = false; this.lastTime = 0; }

    onQuality(quality) {
        this.world?.setDensity(quality.density);
        this._resize();
    }

    applySettings(config) {
        this.config = config;
        this.world?.applyConfig(config);
        this._syncTouchAction();
    }

    _syncTouchAction() {
        document.documentElement.style.touchAction = !this.host.params.thumb && this.config.touch ? 'none' : '';
    }

    _resize() {
        if (!this.canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        const cw = Math.max(1, Math.round(this.width * dpr));
        const ch = Math.max(1, Math.round(this.height * dpr));
        if (this.canvas.width !== cw) this.canvas.width = cw;
        if (this.canvas.height !== ch) this.canvas.height = ch;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.world?.resize(this.width, this.height, this.host.insets?.bottom || 0);
    }

    _frame(now) {
        if (!this.running) return;
        const dt = this.lastTime ? Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000)) : 0;
        this.lastTime = now;
        if (!this.paused && this.world) {
            this.world.step(this.host.reducedMotion ? dt * 0.4 : dt);
        }
        this._draw();
        this.frameId = requestAnimationFrame(t => this._frame(t));
    }

    _draw() {
        if (!this.ctx || !this.world) return;
        this.renderer.draw(this.ctx, this.world, {
            width: this.width,
            height: this.height,
            config: this.config,
        });
    }

    _listen() {
        const on = (target, type, fn, opts) => {
            target.addEventListener(type, fn, opts);
            this.listeners.push(() => target.removeEventListener(type, fn, opts));
        };
        on(window, 'resize', () => this._resize());
        if (this.host.params.thumb) return;

        this.listeners.push(this.host.gestures({
            tap: (x, y) => {
                if (!this.config.touch || !this.world) return;
                this.world.petAt(x, y);
            },
            start: (x, y) => {
                if (!this.config.touch) return;
                this.dragLast = { x, y };
            },
            move: (x, y) => {
                if (!this.config.touch || !this.world || !this.dragLast) return;
                this.world.tossAt(x, y, x - this.dragLast.x, y - this.dragLast.y);
                this.dragLast = { x, y };
            },
            end: () => { this.dragLast = null; },
        }));
    }

    // ---- Catalog Shortcuts --------------------------------------------------
    beamKey() {
        const ok = this.world?.triggerBeamOut();
        return ok ? '✨ Energizing transporter — beaming fuzzballs out!' : 'Transporter beam already in progress';
    }

    ventKey() {
        this.world?.dropFromVent(null, 6);
        return '📦 Overhead grain chute opened!';
    }

    nextPalette() {
        const order = FuzzballLogic.PALETTE_ORDER;
        const labels = { classic: '🐻 Classic earth tones', pastel: '🍬 Cosmic pastels', monochrome: '🖥️ 1989 Mac monochrome' };
        const next = order[(order.indexOf(this.config.palette) + 1) % order.length];
        this.config = { ...this.config, palette: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return `Fur: ${labels[next]}`;
    }

    nextRoom() {
        const order = FuzzballLogic.ROOM_ORDER;
        const labels = {
            cargoBay: '📦 Grain Cargo Bay',
            bridgeDeck: '🛰️ Command Bridge',
            transporterRoom: '✨ Transporter Room',
            deepSpace: '🌌 Deep Space',
        };
        const next = order[(order.indexOf(this.config.room) + 1) % order.length];
        this.config = { ...this.config, room: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }
}
