// ============================================================================
// Sky Kitchen — pure deterministic simulation (SPEC §10.58).
//
// Expanded tribute to After Dark's 1990 Flying Toasters:
//   - Multi-layer parallax winged chrome toasters, baby toasterettes, winged
//     coffee mugs, toast slices (with darkness & toppings), croissants & waffles.
//   - Pooled crumbs, steam rings, and charred-toast smoke puffs.
//   - Interactive pop-toast & surprise baby toaster launch.
// ============================================================================

const SkyKitchenLogic = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const CAST_ORDER = ['kitchen', 'toasters', 'babies', 'mixed'];
    const BACKDROP_ORDER = ['pitch', 'starry', 'midnight'];

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

    function makeRng(seed) {
        let s = (seed >>> 0) || 1;
        return () => {
            s = (s + 0x6D2B79F5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function pickKind(cast, rng) {
        const r = rng();
        if (cast === 'toasters') {
            return r < 0.62 ? 'toaster' : 'toast';
        }
        if (cast === 'babies') {
            return r < 0.64 ? 'baby' : r < 0.86 ? 'toast' : 'croissant';
        }
        if (cast === 'mixed') {
            if (r < 0.30) return 'toaster';
            if (r < 0.48) return 'baby';
            if (r < 0.64) return 'toast';
            if (r < 0.78) return 'mug';
            if (r < 0.90) return 'croissant';
            return 'waffle';
        }
        // 'kitchen' default: winged toasters lead the flock alongside mugs, toast, croissants & waffles
        if (r < 0.36) return 'toaster';
        if (r < 0.56) return 'toast';
        if (r < 0.74) return 'mug';
        if (r < 0.87) return 'croissant';
        return 'waffle';
    }

    function pickTopping(setting, rng) {
        if (setting === 'plain' || setting === 'butter' || setting === 'jam') return setting;
        const r = rng();
        return r < 0.42 ? 'plain' : r < 0.74 ? 'butter' : 'jam';
    }

    class World {
        constructor({ seed = 7, width = 1280, height = 800, config = {}, density = 1 } = {}) {
            this.rng = makeRng(seed);
            this.width = Math.max(320, width);
            this.height = Math.max(240, height);
            this.config = { ...config };
            this.density = clamp(density, 0.3, 1.25);
            this.time = 0;

            this.stars = [];
            this.flyers = [];
            this.particles = [];
            this._buildStars();
            this._syncPopulation(true);
        }

        _buildStars() {
            this.stars.length = 0;
            const n = Math.round(90 * this.density);
            for (let i = 0; i < n; i++) {
                this.stars.push({
                    x: this.rng(),
                    y: this.rng(),
                    size: this.rng() < 0.75 ? 1 : 2,
                    phase: this.rng() * TAU,
                    speed: 0.7 + this.rng() * 1.8,
                    tint: this.rng() < 0.25 ? '#ffe7b3' : this.rng() < 0.5 ? '#c7deff' : '#ffffff',
                });
            }
        }

        resize(width, height) {
            this.width = Math.max(320, width);
            this.height = Math.max(240, height);
        }

        applyConfig(config) {
            const castChanged = config.cast !== this.config.cast || config.toppings !== this.config.toppings;
            const dirChanged = config.direction !== this.config.direction;
            this.config = { ...this.config, ...config };
            if (castChanged) {
                for (const f of this.flyers) {
                    f.kind = pickKind(this.config.cast || 'kitchen', this.rng);
                    f.topping = pickTopping(this.config.toppings || 'mix', this.rng);
                }
            }
            if (dirChanged) {
                for (const f of this.flyers) {
                    f.dir = this._pickDir();
                }
            }
            this._syncPopulation(false);
        }

        setDensity(density) {
            this.density = clamp(density, 0.3, 1.25);
            this._syncPopulation(false);
        }

        _targetCount() {
            return Math.max(5, Math.round((this.config.count || 22) * this.density));
        }

        _pickDir() {
            const d = this.config.direction || 'classic';
            if (d === 'reverse') return 1;
            if (d === 'cross') return this.rng() < 0.5 ? -1 : 1;
            return -1; // classic: top-right to bottom-left
        }

        _makeFlyer(initial, forcedKind = null, x = null, y = null) {
            const layer = this.rng() < 0.28 ? 0 : this.rng() < 0.72 ? 1 : 2;
            const scale = layer === 0 ? 0.66 : layer === 1 ? 1.0 : 1.32;
            const kind = forcedKind || pickKind(this.config.cast || 'kitchen', this.rng);
            const dir = this._pickDir();
            const pad = 120;
            let fx, fy;
            if (x !== null && y !== null) {
                fx = x; fy = y;
            } else if (initial) {
                fx = this.rng() * (this.width + pad * 2) - pad;
                fy = this.rng() * (this.height + pad * 2) - pad;
            } else {
                // Spawn cleanly off the top or leading edge so diagonal entry feels seamless
                const enterTop = this.rng() < 0.58;
                if (enterTop) {
                    fx = dir < 0
                        ? this.width * 0.15 + this.rng() * (this.width * 1.15)
                        : -this.width * 0.3 + this.rng() * (this.width * 1.15);
                    fy = -pad * (0.65 + this.rng() * 0.45);
                } else {
                    fx = dir < 0 ? this.width + pad * (0.65 + this.rng() * 0.45) : -pad * (0.65 + this.rng() * 0.45);
                    fy = -pad * 0.2 + this.rng() * (this.height * 0.85);
                }
            }
            const baseSpeed = (56 + this.rng() * 34) * scale;
            const isWinged = kind === 'toaster' || kind === 'baby' || kind === 'mug';
            return {
                kind,
                layer,
                scale,
                dir,
                x: fx,
                y: fy,
                vx: dir * baseSpeed * 0.92,
                vy: baseSpeed * 0.64,
                flapPhase: this.rng() * 4,
                flapHz: kind === 'baby' ? 8.2 + this.rng() * 2.0 : isWinged ? 5.2 + this.rng() * 1.4 : 0,
                bobPhase: this.rng() * TAU,
                spin: (this.rng() - 0.5) * 0.32,
                angle: (this.rng() - 0.5) * 0.35,
                mugColor: Math.floor(this.rng() * 4),
                topping: pickTopping(this.config.toppings || 'mix', this.rng),
                popGlow: 0,
                steamAcc: this.rng() * 0.5,
                poppedVy: 0,
            };
        }

        _syncPopulation(initial) {
            const target = this._targetCount();
            while (this.flyers.length < target) {
                this.flyers.push(this._makeFlyer(initial));
            }
            if (this.flyers.length > target + 4) {
                this.flyers.length = target;
            }
            this.flyers.sort((a, b) => a.layer - b.layer);
        }

        _spawnParticle(x, y, vx, vy, kind, color, size, life) {
            if (this.particles.length >= 220) this.particles.shift();
            this.particles.push({ x, y, vx, vy, kind, color, size, age: 0, life });
        }

        popToastAt(x, y) {
            // Check if tap hit a toaster, mug, or pastry (front-to-back)
            const ps = this.config.pixelScale || 2.5;
            for (let i = this.flyers.length - 1; i >= 0; i--) {
                const f = this.flyers[i];
                const hitR = 26 * f.scale * (ps / 2.5);
                if (Math.hypot(x - f.x, y - f.y) <= hitR) {
                    if (f.kind === 'toaster' || f.kind === 'baby') {
                        f.popGlow = 1.0;
                        const toast = this._makeFlyer(false, 'toast', f.x, f.y - 16 * f.scale);
                        toast.layer = f.layer;
                        toast.scale = f.scale * (f.kind === 'baby' ? 0.72 : 0.92);
                        toast.dir = f.dir;
                        toast.poppedVy = -190 * f.scale;
                        this.flyers.push(toast);
                        this.flyers.sort((a, b) => a.layer - b.layer);
                        for (let k = 0; k < 10; k++) {
                            const a = -Math.PI * 0.85 + this.rng() * Math.PI * 0.7;
                            const spd = 45 + this.rng() * 110;
                            this._spawnParticle(f.x, f.y - 10 * f.scale, Math.cos(a) * spd, Math.sin(a) * spd, 'crumb', '#f4c26b', 2 + this.rng() * 2, 0.7 + this.rng() * 0.5);
                        }
                        return 'pop';
                    }
                    if (f.kind === 'mug') {
                        for (let k = 0; k < 7; k++) {
                            this._spawnParticle(f.x + (this.rng() - 0.5) * 14, f.y - 14 * f.scale, (this.rng() - 0.5) * 28, -45 - this.rng() * 40, 'steam', '#f3f7ff', 4 + this.rng() * 4, 1.1 + this.rng() * 0.6);
                        }
                        return 'steam';
                    }
                    // Croissant / waffle / toast burst of golden crumbs
                    for (let k = 0; k < 8; k++) {
                        const a = this.rng() * TAU;
                        const spd = 30 + this.rng() * 80;
                        this._spawnParticle(f.x, f.y, Math.cos(a) * spd, Math.sin(a) * spd, 'crumb', '#f6c873', 2 + this.rng() * 2, 0.65 + this.rng() * 0.45);
                    }
                    return 'crumbs';
                }
            }
            // Empty sky tap: launch a surprise baby toaster!
            const baby = this._makeFlyer(false, 'baby', x, y);
            baby.layer = 2;
            baby.scale = 1.05;
            baby.popGlow = 0.8;
            this.flyers.push(baby);
            this.flyers.sort((a, b) => a.layer - b.layer);
            for (let k = 0; k < 8; k++) {
                const a = this.rng() * TAU;
                this._spawnParticle(x, y, Math.cos(a) * 65, Math.sin(a) * 65, 'sparkle', '#ffe6a3', 2.5, 0.55);
            }
            return 'baby';
        }

        popWave() {
            let popped = 0;
            for (const f of this.flyers) {
                if ((f.kind === 'toaster' || f.kind === 'baby') && popped < 6) {
                    f.popGlow = 1.0;
                    for (let k = 0; k < 6; k++) {
                        const a = -Math.PI * 0.85 + this.rng() * Math.PI * 0.7;
                        this._spawnParticle(f.x, f.y - 12 * f.scale, Math.cos(a) * 90, Math.sin(a) * 90, 'crumb', '#f5c36c', 2.5, 0.75);
                    }
                    popped++;
                }
            }
            return popped;
        }

        step(dt) {
            const h = clamp(dt, 0, 0.1);
            if (h <= 0) return;
            this.time += h;
            const speed = this.config.speed ?? 1.0;
            const darkness = this.config.toastDarkness ?? 0.55;
            const pad = 135;
            const target = this._targetCount();

            for (let i = this.flyers.length - 1; i >= 0; i--) {
                const f = this.flyers[i];
                f.x += f.vx * speed * h;
                f.y += (f.vy * speed + f.poppedVy) * h;
                if (f.poppedVy < 0) {
                    f.poppedVy = Math.min(0, f.poppedVy + 340 * h);
                }
                if (f.flapHz > 0) {
                    f.flapPhase = (f.flapPhase + f.flapHz * speed * h) % 4;
                } else {
                    f.angle += f.spin * speed * h;
                }
                if (f.popGlow > 0) f.popGlow = Math.max(0, f.popGlow - h * 1.9);

                // Coffee mugs trail gentle rising steam; burnt toast (>0.82) trails smoky wisps
                if (f.kind === 'mug' || (f.kind === 'toast' && darkness > 0.82)) {
                    f.steamAcc += h * (f.kind === 'mug' ? 3.2 : 2.6) * this.density;
                    if (f.steamAcc >= 1) {
                        f.steamAcc -= 1;
                        const isSmoke = f.kind === 'toast';
                        this._spawnParticle(
                            f.x + (this.rng() - 0.5) * 10 * f.scale,
                            f.y - 12 * f.scale,
                            (this.rng() - 0.5) * 14,
                            -(22 + this.rng() * 18) * f.scale,
                            isSmoke ? 'smoke' : 'steam',
                            isSmoke ? '#9ea4b2' : '#eef4ff',
                            (3.5 + this.rng() * 2.5) * f.scale,
                            0.9 + this.rng() * 0.6
                        );
                    }
                }

                // Recycle once past opposite edges
                const pastX = f.dir < 0 ? f.x < -pad : f.x > this.width + pad;
                const pastY = f.y > this.height + pad;
                if (pastX || pastY) {
                    if (this.flyers.length > target) {
                        this.flyers.splice(i, 1);
                    } else {
                        this.flyers[i] = this._makeFlyer(false);
                    }
                }
            }

            // Update pooled particles
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.age += h;
                if (p.age >= p.life) {
                    this.particles.splice(i, 1);
                    continue;
                }
                p.x += p.vx * h;
                p.y += p.vy * h;
                if (p.kind === 'crumb') p.vy += 170 * h;
                else if (p.kind === 'steam' || p.kind === 'smoke') p.size += 3.5 * h;
            }
        }
    }

    return {
        CAST_ORDER,
        BACKDROP_ORDER,
        World,
    };
})();
