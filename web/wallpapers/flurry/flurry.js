// ============================================================================
// Flurry — wallpaper manager (SPEC §10.57).
//
// Faithful recreation of Mac OS X 10.2 Jaguar's iconic Flurry screensaver:
//   - Calum Robinson's Star + Sparks + Smoke inverse-square gravity algorithm.
//   - WebGL additive blending + persistence veil (with automatic 2D fallback).
//   - Zero audio, zero network, zero on-screen chrome.
// ============================================================================

class FlurryAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.running = false;
        this.paused = false;
        this.frameId = 0;
        this.lastTime = 0;
        this.scrollX = 0.5;
        this.listeners = [];
        this.world = null;
        this.renderer = null;
    }

    start() {
        if (this.running) return;
        this.running = true;

        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'flurry-canvas';
        Object.assign(canvas.style, {
            position: 'fixed',
            inset: '0',
            width: '100%',
            height: '100%',
            zIndex: '-1',
            pointerEvents: 'none',
        });
        document.body.appendChild(canvas);

        this.renderer = new FlurryArt.GlFlurryRenderer(canvas);
        this.world = new FlurrySim.World({
            seed: Math.floor(Math.random() * 2147483647) || 7,
            config: this.config,
            density: this.host.quality?.density ?? 1,
        });

        this._resize();
        this._listen();

        // Warm up physics & persistence buffer so frame 1 is already blooming with crisp ribbons
        for (let i = 0; i < 80; i++) this.world.step(1 / 60);
        for (let i = 0; i < 24; i++) {
            this.world.step(1 / 60);
            this.renderer.draw(this.world, 1 / 60, {
                fade: this.config.fade,
                brightness: this.config.brightness,
                streamSize: this.config.streamSize,
                scrollX: this.scrollX,
            });
        }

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
        this.renderer = null;
    }

    onPause() {
        this.paused = true;
    }

    onResume() {
        this.paused = false;
        this.lastTime = 0;
    }

    onScroll(x) {
        this.scrollX = x;
    }

    onQuality(quality) {
        this.world?.setDensity(quality.density);
        this._resize();
    }

    applySettings(config) {
        this.config = config;
        this.world?.applyConfig(config);
    }

    _resize() {
        if (!this.canvas || !this.renderer) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cw = Math.max(1, Math.round(window.innerWidth * dpr));
        const ch = Math.max(1, Math.round(window.innerHeight * dpr));
        this.renderer.resize(cw, ch);
    }

    _frame(now) {
        if (!this.running) return;
        const dt = this.lastTime ? Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000)) : 0;
        this.lastTime = now;

        if (!this.paused && this.world && this.renderer) {
            const subDt = this.host.reducedMotion ? dt * 0.35 : dt;
            // Sub-step large dt (e.g. Low tier 10 fps) so inverse-square gravity stays silky smooth
            let rem = subDt;
            while (rem > 0.0001) {
                const s = Math.min(rem, 1 / 45);
                this.world.step(s);
                rem -= s;
            }
            this.renderer.draw(this.world, subDt || 1 / 60, {
                fade: this.config.fade,
                brightness: this.config.brightness,
                streamSize: this.config.streamSize,
                scrollX: this.scrollX,
            });
        }
        this.frameId = requestAnimationFrame(t => this._frame(t));
    }

    _listen() {
        const on = (target, type, fn, opts) => {
            target.addEventListener(type, fn, opts);
            this.listeners.push(() => target.removeEventListener(type, fn, opts));
        };
        on(window, 'resize', () => this._resize());
        if (this.host.params.thumb) return;

        const normPoint = (x, y) => [
            ((x / Math.max(1, window.innerWidth)) - 0.5) * 2,
            (0.5 - (y / Math.max(1, window.innerHeight))) * 2,
        ];

        on(document, 'pointermove', e => {
            if (e.pointerType !== 'mouse' || this.config.pointerPull === 'off') return;
            const [nx, ny] = normPoint(e.clientX, e.clientY);
            this.world?.setPointer(true, nx, ny);
        }, { passive: true });
        on(document, 'pointerleave', () => this.world?.setPointer(false), { passive: true });

        this.listeners.push(this.host.gestures({
            start: (x, y) => {
                if (this.config.pointerPull === 'off') return;
                const [nx, ny] = normPoint(x, y);
                this.world?.setPointer(true, nx, ny);
            },
            move: (x, y) => {
                if (this.config.pointerPull === 'off') return;
                const [nx, ny] = normPoint(x, y);
                this.world?.setPointer(true, nx, ny);
            },
            end: () => this.world?.setPointer(false),
            tap: () => {
                if (this.config.pointerPull !== 'off') this.world?.burst();
            },
        }));
    }

    // ---- Catalog Shortcuts --------------------------------------------------
    nextPreset() {
        const order = ['classic', 'rgb', 'water', 'fire', 'big', 'psychedelic', 'insane', 'random'];
        const labels = {
            classic: '🌌 Classic (Mac OS X)',
            rgb: '🔴 RGB',
            water: '🌊 Water',
            fire: '🔥 Fire',
            big: '✨ Big Flurry',
            psychedelic: '🌈 Psychedelic',
            insane: '⚡ Insane',
            random: '🎲 Cycle presets',
        };
        const next = order[(order.indexOf(this.config.preset) + 1) % order.length];
        this.config = { ...this.config, preset: next, colorMode: 'preset' };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return `Flurry: ${labels[next]}`;
    }

    nextColor() {
        const order = ['preset', ...FlurrySim.COLOR_MODES];
        const next = order[(order.indexOf(this.config.colorMode) + 1) % order.length];
        this.config = { ...this.config, colorMode: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return `Color: ${next === 'preset' ? 'Follow preset' : next}`;
    }

    burstKey() {
        this.world?.burst();
        return '✨ Flurry surge';
    }
}
