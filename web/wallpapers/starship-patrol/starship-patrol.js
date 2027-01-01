// ============================================================================
// Starship Patrol — wallpaper manager (SPEC §10.60).
//
// Dedicated tribute to Star Trek: The Screen Saver's "The Mission" (1992):
// animated retro sci-fi space encounters, warp jumps, sensor scan pings, and
// optional classic bridge viewscreen chrome.
// ============================================================================

class StarshipPatrolAnimationManager {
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
        this.renderer = new StarshipArt.Renderer();
        this.world = null;
    }

    start() {
        if (this.running) return;
        this.running = true;

        const canvas = this.canvas = document.createElement('canvas');
        canvas.id = 'starship-patrol-canvas';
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
        this.world = new StarshipLogic.World({
            seed: Math.floor(Math.random() * 2147483647) || 7,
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
    }

    _frame(now) {
        if (!this.running) return;
        const dt = this.lastTime ? Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000)) : 0;
        this.lastTime = now;
        if (!this.paused && this.world) {
            this.world.step(this.host.reducedMotion ? dt * 0.35 : dt);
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
            insets: this.host.insets || { bottom: 0 },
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
                this.world.triggerScan(x / Math.max(1, this.width), y / Math.max(1, this.height));
            },
        }));
    }

    // ---- Catalog Shortcuts --------------------------------------------------
    nextEncounterKey() {
        const sc = this.world?.jumpToNextScene();
        return sc ? `🚀 Engaging warp → ${sc.title}` : 'Engaging warp…';
    }

    scanKey() {
        this.world?.triggerScan(0.68, 0.44);
        return '📡 Sensor scan sweeping';
    }

    cycleViewscreen() {
        const order = StarshipLogic.VIEWSCREEN_ORDER;
        const labels = { minimal: '🔹 Minimal readout', bridge: '🖥️ Bridge viewscreen', full: '🌌 Borderless space' };
        const next = order[(order.indexOf(this.config.viewscreen) + 1) % order.length];
        this.config = { ...this.config, viewscreen: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }

    cycleStyle() {
        const order = StarshipLogic.STYLE_ORDER;
        const labels = { vivid: '🎨 Vivid color', crt: '📺 Warm CRT', amber: '🟠 Amber monitor' };
        const next = order[(order.indexOf(this.config.style) + 1) % order.length];
        this.config = { ...this.config, style: next };
        WP.settings.save(this.config);
        this.applySettings(this.config);
        return labels[next];
    }
}
