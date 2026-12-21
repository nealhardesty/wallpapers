const FRACTAL_PALETTES = {
    lagoon: ['#060721', '#193992', '#0ddaca', '#fff5c1', '#fc795e', '#59216f'],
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
        this.canvas.remove();
    }

    onQuality(quality) {
        // New tiles pick up the budget without disturbing the current dive.
        this.size = Math.round(1200 * quality.density);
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
        this.next = null;
        this.refined = false;
        this.preview = null;
        this.current = this.quickView(this.level);
        this.work = this.bake(this.level, this.size);
    }

    // Cover startup and any missed deadline without stopping the camera.
    quickView(level) {
        for (const tile of this.bake(level, Math.min(384, this.size / 2))) {
            if (tile) return tile;
        }
    }

    *bake(level, size) {
        const map = FractalMath.maps[this.config.fractal];
        const step = 0.85 * 2 ** -level / size;
        const pixels = new ImageData(size, size);
        const dst = new Uint32Array(pixels.data.buffer);
        const colors = new Uint32Array(this.colors.buffer);
        const frequency = 1024 / this.config.bands;
        for (let y = 0; y < size; y++) {
            const v = map[2] + (y + 0.5 - size / 2) * step;
            for (let x = 0; x < size; x++) {
                const u = map[1] + (x + 0.5 - size / 2) * step;
                dst[y * size + x] = colors[(FractalMath.escape(map, u, v) * frequency) & 1023];
            }
            yield null;
        }
        const tile = document.createElement('canvas');
        tile.width = tile.height = size;
        tile.getContext('2d').putImageData(pixels, 0, 0);
        yield tile;
    }

    draw(dt) {
        const nextLevel = this.level + 1 >= this.config.depth ? 0 : this.level + 1;
        const deadline = performance.now() + 4;
        while (!this.next && performance.now() < deadline) {
            const tile = this.work.next().value;
            if (!tile) continue;
            if (this.refined) this.next = tile;
            else {
                this.current = tile;
                this.refined = true;
                this.work = this.bake(nextLevel, this.size);
            }
        }
        this.angle += dt * this.config.spin * Math.PI / 180;
        this.zoom += dt / this.config.seconds;
        if (this.zoom > 0.5 && !this.next) this.preview ??= this.quickView(nextLevel);
        if (this.zoom >= 1) {
            this.zoom--;
            this.level = nextLevel;
            this.current = this.next || this.preview;
            this.refined = true;
            this.preview = null;
            this.next = null;
            this.work = this.bake((this.level + 1) % this.config.depth, this.size);
        }
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(this.canvas.width / 2, this.canvas.height / 2);
        ctx.rotate(this.angle);
        // Half an octave of overscan keeps even rotated corners covered
        // throughout the overlap. At the last level the incoming tile is the mouth of a new dive.
        const side = this.diagonal * 2 ** (this.zoom + 0.5);
        ctx.drawImage(this.current, -side / 2, -side / 2, side, side);
        if (this.zoom > 0.5) {
            const t = 2 * this.zoom - 1;
            ctx.globalAlpha = t * t * (3 - 2 * t);
            ctx.drawImage(this.next || this.preview, -side / 4, -side / 4, side / 2, side / 2);
        }
        ctx.restore();
    }
}
