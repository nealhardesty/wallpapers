// ============================================================================
// Sky Kitchen — wallpaper manager (SPEC §10.58).
//
// Retro Mac Flying Toasters tribute expanded into a full whimsical breakfast
// fleet: winged chrome toasters, baby toasterettes, winged coffee mugs,
// customizable toast slices, croissants and Belgian waffles.
// ============================================================================

class SkyKitchenAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.paused = false;
        this.frameId = 0;
        this.lastTime = 0;
        this.scrollX = 0.5;
        this.width = 0;
        this.height = 0;
        this.listeners = [];
        this.renderer = new SkyKitchenArt.Renderer();
        this.world = null;
    }

    start() {
        if (this.running) return;
        this.running = true;

        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'sky-kitchen-canvas';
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
        this.world = new SkyKitchenLogic.World({
            seed: Math.floor(Math.random() * 2147483647) || 7,
            width: this.width,
            height: this.height,
            config: this.config,
            density: this.host.quality?.density ?? 1,
        });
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
        this.canvas?.remove();
        this.canvas = null;
        this.ctx = null;
    }

    onPause() { this.paused = true; }
    onResume() { this.paused = false; this.lastTime = 0; }
    onScroll(x) { this.scrollX = x; }

    onQuality(quality) {
        this.world?.setDensity(quality.density);
        this._resize();
    }

    applySettings(config) {
        this.config = config;
        this.world?.applyConfig(config);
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
        this.world?.resize(this.width, this.height);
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
            scrollX: this.scrollX,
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
                this.world.popToastAt(x, y);
            },
        }));
    }

    // ---- Catalog Shortcuts --------------------------------------------------
    nextCast() {
        const order = SkyKitchenLogic.CAST_ORDER;
        const labels = {
            toasters: '🍞 Classic 1990 Flying Toasters',
            'toasters-only': '🪽 Toasters Only (no toast)',
            babies: '🐣 Classic + Baby Toasterettes',
            kitchen: '🍳 Expanded Sky Kitchen',
            mixed: '✨ Full Brunch Fleet',
        };
        const next = order[(order.indexOf(this.config.cast) + 1) % order.length];
        this.config = { ...this.config, cast: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    cycleDarkness() {
        const stops = [0.0, 0.3, 0.55, 0.8, 1.0];
        const names = ['Pale bread', 'Lightly toasted', 'Golden classic', 'Crispy dark', 'Charred & smoking'];
        let idx = stops.findIndex(v => v > (this.config.toastDarkness ?? 0.55) + 0.02);
        if (idx < 0) idx = 0;
        this.config = { ...this.config, toastDarkness: stops[idx] };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return `Toast: ${names[idx]}`;
    }

    nextBackdrop() {
        const order = SkyKitchenLogic.BACKDROP_ORDER;
        const labels = { pitch: '⬛ Pure CRT black', starry: '✨ Starry night', midnight: '🌌 Midnight indigo' };
        const next = order[(order.indexOf(this.config.backdrop) + 1) % order.length];
        this.config = { ...this.config, backdrop: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    popWaveKey() {
        this.world?.popWave();
        return '🍞 Toast popped!';
    }
}
