const FRACTAL_PALETTES = {
    lagoon: ['#030516', '#091341', '#1355a2', '#06bfce', '#f3ffdd', '#ffb44a', '#eb452e', '#601759', '#150c37'],
    solar: ['#100619', '#741345', '#f34219', '#ffaa23', '#fff7ce', '#b92642'],
    candy: ['#160938', '#722df6', '#ff429d', '#ffd493', '#59fcff', '#2049ab'],
    jade: ['#03181c', '#006455', '#81d58c', '#fff7c4', '#df9a33', '#503421'],
    silver: ['#060915', '#425475', '#ffffff', '#778398'],
};

class FractalExplorerAnimationManager {
    constructor(host) {
        this.host = host;
        this.config = WP.settings.load();
        this.canvas = document.createElement('canvas');
        this.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.angle = this.zoom = this.level = 0;
        this.resize = () => {
            this.canvas.width = innerWidth * devicePixelRatio;
            this.canvas.height = innerHeight * devicePixelRatio;
            this.diagonal = Math.hypot(this.canvas.width, this.canvas.height);
        };
        this.frame = time => {
            const dt = Math.min(100, time - (this.last ?? time)) / 1000;
            this.last = time;
            this.draw(dt);
            this.raf = requestAnimationFrame(this.frame);
        };
    }

    start() {
        document.body.append(this.canvas);
        this.resize();
        window.addEventListener('resize', this.resize);
        this.onQuality(this.host.quality);
        this.prepare();
        this.draw(0);
        this.raf = requestAnimationFrame(this.frame);
    }

    stop() {
        cancelAnimationFrame(this.raf);
        window.removeEventListener('resize', this.resize);
        this.worker?.terminate();
        this.canvas.remove();
    }

    onQuality(quality) {
        // New tiles pick up the budget without disturbing the current dive.
        this.density = quality.density;
    }

    get size() {
        const limit = this.density < 0.5 ? 1152 : this.density < 0.8 ? 2048 : 3584;
        return Math.min(limit, Math.ceil(this.diagonal * (this.worker ? 1.65 : 1.25) / 8) * 8);
    }

    applySettings(config) {
        const old = this.config;
        this.config = config;
        if (old.fractal !== config.fractal) this.level = this.zoom = 0;
        if (['fractal', 'palette', 'bands', 'ink', 'mid', 'light', 'depth'].some(k => old[k] !== config[k])) {
            this.prepare();
        }
    }

    prepare() {
        const c = this.config;
        const stops = FRACTAL_PALETTES[c.palette] || [c.ink, c.mid, c.light, c.mid];
        const rgb = stops.map(hex => hex.slice(1).match(/../g).map(v => parseInt(v, 16)));
        this.colors = new Uint8ClampedArray(1024 * 4);
        for (let i = 0; i < 1024; i++) {
            const t = i * rgb.length / 1024, j = Math.floor(t);
            const a = rgb[j], b = rgb[(j + 1) % rgb.length];
            for (let k = 0; k < 3; k++) this.colors[i * 4 + k] = a[k] + (b[k] - a[k]) * (t - j);
            this.colors[i * 4 + 3] = 255;
        }
        this.worker?.terminate();
        this.worker = null;
        this.work = null;
        this.next = null;
        this.preview = null;
        this.current = this.quickView(this.level);
        // Chrome cannot start a dedicated worker from a file URL. The
        // same row generator runs in small frame slices in that case.
        if (location.protocol !== 'file:' && typeof Worker !== 'undefined') {
            this.worker = new Worker('wallpapers/fractal-explorer/fractal-worker.js');
            this.worker.onmessage = event => this.finish(event.data);
            this.worker.onerror = () => {
                this.worker.terminate();
                this.worker = null;
                this.work = FractalMath.render(this.job);
            };
        }
        this.schedule(this.level, true);
    }

    request(level, size) {
        return { level, size, depth: this.config.depth, id: this.config.fractal, palette: this.colors, bands: this.config.bands };
    }

    quickView(level) {
        const work = FractalMath.render(this.request(level, Math.min(this.size, 640)));
        let row;
        do { row = work.next(); } while (!row.done);
        return this.tile(row.value);
    }

    tile(pixels) {
        const tile = document.createElement('canvas');
        tile.width = tile.height = pixels.width;
        tile.getContext('2d').putImageData(pixels, 0, 0);
        return tile;
    }

    schedule(level, refine = false) {
        this.job = this.request(level, this.size);
        this.refine = refine;
        if (this.worker) this.worker.postMessage(this.job);
        else this.work = FractalMath.render(this.job);
    }

    finish(pixels) {
        this.work = null;
        if (this.refine) {
            this.current = this.tile(pixels);
            this.schedule(this.nextLevel);
        } else this.next = this.tile(pixels);
    }

    get nextLevel() {
        return this.level + 1;
    }

    draw(dt) {
        const deadline = performance.now() + (this.density < 0.5 ? 12 : 15);
        while (this.work && performance.now() < deadline) {
            const row = this.work.next();
            if (row.done) this.finish(row.value);
        }
        this.angle += dt * this.config.spin * Math.PI / 180;
        this.zoom += dt / this.config.seconds;
        if (this.zoom > 0.75 && !this.next) this.preview ??= this.quickView(this.nextLevel);
        if (this.zoom >= 1) {
            this.zoom--;
            this.level = this.nextLevel;
            this.current = this.next || this.preview;
            this.preview = null;
            if (this.next) this.schedule(this.nextLevel);
            else if (this.refine) this.prepare();
            else this.refine = true; // The pending tile now belongs to the current level.
            this.next = null;
        }
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(this.canvas.width / 2, this.canvas.height / 2);
        ctx.rotate(this.angle);
        // A quarter octave of overscan keeps even rotated corners covered
        // throughout the overlap. Both tiles show the same part of the spiral.
        const side = this.diagonal * 2 ** (this.zoom + 0.25);
        ctx.drawImage(this.current, -side / 2, -side / 2, side, side);
        if (this.zoom > 0.75) {
            const t = 4 * this.zoom - 3;
            ctx.globalAlpha = t * t * (3 - 2 * t);
            ctx.drawImage(this.next || this.preview, -side / 4, -side / 4, side / 2, side / 2);
        }
        ctx.restore();
    }
}
