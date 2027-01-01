// ============================================================================
// Sky Kitchen — authentic 1990 Flying Toasters simulation (SPEC §10.58).
//
// Faithful flight mechanics matching After Dark 2.0 (1990):
//   - Clean parallel diagonal upper-right -> lower-left lanes at three
//     classic staggered speeds (10 s, 16 s, 24 s viewport crossing).
//   - Authentic 4-frame ping-pong wing flap cycle [0, 1, 2, 3, 2, 1] at
//     ~0.4 s per full cycle, with zero bobbing wobble or spinning toast.
//   - Optional multi-depth parallax, Baby Toasterettes, and expanded isometric
//     Sky Kitchen breakfast cast (winged coffee mugs, croissants, waffles).
// ============================================================================

const SkyKitchenLogic = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const CAST_ORDER = ['toasters', 'toasters-only', 'kitchen', 'babies', 'mixed'];
    const BACKDROP_ORDER = ['pitch', 'starry', 'midnight'];
    const WING_SEQ = [0, 1, 2, 3, 2, 1];
    // Authentic staggered crossing durations in seconds (fast, medium, common)
    const SPEED_TIERS = [10, 16, 24];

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
        if (cast === 'toasters-only') return 'toaster';
        if (cast === 'toasters') return r < 0.68 ? 'toaster' : 'toast';
        if (cast === 'babies') return r < 0.68 ? 'baby' : 'toast';
        if (cast === 'mixed') {
            if (r < 0.34) return 'toaster';
            if (r < 0.50) return 'baby';
            if (r < 0.68) return 'toast';
            if (r < 0.80) return 'mug';
            if (r < 0.90) return 'croissant';
            return 'waffle';
        }
        // 'kitchen'
        if (r < 0.42) return 'toaster';
        if (r < 0.62) return 'toast';
        if (r < 0.78) return 'mug';
        if (r < 0.89) return 'croissant';
        return 'waffle';
    }

    function pickTopping(setting, rng) {
        if (setting === 'plain' || setting === 'butter' || setting === 'jam') return setting;
        const r = rng();
        return r < 0.45 ? 'plain' : r < 0.75 ? 'butter' : 'jam';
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
            const paraChanged = config.parallax !== this.config.parallax;
            this.config = { ...this.config, ...config };
            if (castChanged) {
                for (const f of this.flyers) {
                    f.kind = pickKind(this.config.cast || 'toasters', this.rng);
                    f.topping = pickTopping(this.config.toppings || 'plain', this.rng);
                    const isWinged = f.kind === 'toaster' || f.kind === 'baby' || f.kind === 'mug';
                    f.flapHz = f.kind === 'baby' ? 18.0 : isWinged ? 13.5 : 0;
                }
            }
            if (dirChanged) {
                for (const f of this.flyers) {
                    f.dir = this._pickDir();
                    f.vx = f.dir * Math.abs(f.vx);
                }
            }
            if (paraChanged) {
                for (const f of this.flyers) {
                    f.scale = this.config.parallax ? (f.layer === 0 ? 0.72 : f.layer === 1 ? 1.0 : 1.28) : 1.0;
                }
            }
            this._syncPopulation(false);
        }

        setDensity(density) {
            this.density = clamp(density, 0.3, 1.25);
            this._syncPopulation(false);
        }

        _targetCount() {
            return Math.max(5, Math.round((this.config.count || 16) * this.density));
        }

        _pickDir() {
            const d = this.config.direction || 'classic';
            if (d === 'reverse') return 1;
            if (d === 'cross') return this.rng() < 0.5 ? -1 : 1;
            return -1; // authentic upper-right to lower-left
        }

        _makeFlyer(initial, forcedKind = null, x = null, y = null) {
            const layer = this.rng() < 0.25 ? 0 : this.rng() < 0.75 ? 1 : 2;
            const scale = this.config.parallax ? (layer === 0 ? 0.72 : layer === 1 ? 1.0 : 1.28) : 1.0;
            const kind = forcedKind || pickKind(this.config.cast || 'toasters', this.rng);
            const dir = this._pickDir();
            const pad = 96;
            let fx, fy;

            if (x !== null && y !== null) {
                fx = x; fy = y;
            } else if (initial) {
                // Well-spaced initial distribution so frame 1 looks immediately iconic
                fx = this.rng() * (this.width + pad) - pad * 0.5;
                fy = this.rng() * (this.height + pad) - pad * 0.5;
            } else {
                const enterTop = this.rng() < 0.55;
                if (enterTop) {
                    fx = dir < 0
                        ? this.width * 0.12 + this.rng() * (this.width * 1.1)
                        : -this.width * 0.22 + this.rng() * (this.width * 1.1);
                    fy = -pad * (0.65 + this.rng() * 0.4);
                } else {
                    fx = dir < 0 ? this.width + pad * (0.65 + this.rng() * 0.4) : -pad * (0.65 + this.rng() * 0.4);
                    fy = -pad * 0.15 + this.rng() * (this.height * 0.85);
                }
            }

            // Authentic 1990 staggered diagonal speeds (10s, 16s, 24s across a 1280px screen)
            const tierSec = SPEED_TIERS[layer === 2 ? 0 : layer === 1 ? 1 : 2];
            const travelX = (this.width + pad * 2) / tierSec;
            const travelY = travelX * 0.72;
            const isWinged = kind === 'toaster' || kind === 'baby' || kind === 'mug';

            return {
                kind,
                layer,
                scale,
                dir,
                x: fx,
                y: fy,
                vx: dir * travelX,
                vy: travelY,
                // Ping-pong index into WING_SEQ (6 steps per full up-down-up flap cycle, ~0.42s)
                flapPhase: this.rng() * WING_SEQ.length,
                flapHz: kind === 'baby' ? 18.0 : isWinged ? 13.5 : 0,
                mugColor: Math.floor(this.rng() * 4),
                topping: pickTopping(this.config.toppings || 'plain', this.rng),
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
            if (this.particles.length >= 200) this.particles.shift();
            this.particles.push({ x, y, vx, vy, kind, color, size, age: 0, life });
        }

        popToastAt(x, y) {
            const ps = this.config.pixelScale || 1.5;
            for (let i = this.flyers.length - 1; i >= 0; i--) {
                const f = this.flyers[i];
                const hitR = 36 * f.scale * (ps / 1.5);
                if (Math.hypot(x - f.x, y - f.y) <= hitR) {
                    if (f.kind === 'toaster' || f.kind === 'baby') {
                        f.popGlow = 1.0;
                        const toast = this._makeFlyer(false, 'toast', f.x, f.y - 18 * f.scale);
                        toast.layer = f.layer;
                        toast.scale = f.scale * (f.kind === 'baby' ? 0.78 : 1.0);
                        toast.dir = f.dir;
                        toast.vx = f.vx;
                        toast.vy = f.vy;
                        toast.poppedVy = -175 * f.scale;
                        this.flyers.push(toast);
                        this.flyers.sort((a, b) => a.layer - b.layer);
                        for (let k = 0; k < 10; k++) {
                            const a = -Math.PI * 0.85 + this.rng() * Math.PI * 0.7;
                            const spd = 40 + this.rng() * 100;
                            this._spawnParticle(f.x, f.y - 12 * f.scale, Math.cos(a) * spd, Math.sin(a) * spd, 'crumb', '#f4c26b', 2 + this.rng() * 2, 0.7 + this.rng() * 0.45);
                        }
                        return 'pop';
                    }
                    if (f.kind === 'mug') {
                        for (let k = 0; k < 6; k++) {
                            this._spawnParticle(f.x + (this.rng() - 0.5) * 14, f.y - 14 * f.scale, (this.rng() - 0.5) * 24, -40 - this.rng() * 35, 'steam', '#f3f7ff', 4 + this.rng() * 4, 1.0 + this.rng() * 0.5);
                        }
                        return 'steam';
                    }
                    for (let k = 0; k < 8; k++) {
                        const a = this.rng() * TAU;
                        this._spawnParticle(f.x, f.y, Math.cos(a) * 65, Math.sin(a) * 65, 'crumb', '#f6c873', 2.2, 0.65);
                    }
                    return 'crumbs';
                }
            }
            const baby = this._makeFlyer(false, 'baby', x, y);
            baby.layer = 2;
            baby.popGlow = 0.8;
            this.flyers.push(baby);
            this.flyers.sort((a, b) => a.layer - b.layer);
            for (let k = 0; k < 8; k++) {
                const a = this.rng() * TAU;
                this._spawnParticle(x, y, Math.cos(a) * 60, Math.sin(a) * 60, 'sparkle', '#ffe6a3', 2.5, 0.5);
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
                        this._spawnParticle(f.x, f.y - 12 * f.scale, Math.cos(a) * 85, Math.sin(a) * 85, 'crumb', '#f5c36c', 2.5, 0.7);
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
            const pad = 120;
            const target = this._targetCount();

            for (let i = this.flyers.length - 1; i >= 0; i--) {
                const f = this.flyers[i];
                f.x += f.vx * speed * h;
                f.y += (f.vy * speed + f.poppedVy) * h;
                if (f.poppedVy < 0) f.poppedVy = Math.min(0, f.poppedVy + 320 * h);
                if (f.flapHz > 0) {
                    f.flapPhase = (f.flapPhase + f.flapHz * speed * h) % WING_SEQ.length;
                }
                if (f.popGlow > 0) f.popGlow = Math.max(0, f.popGlow - h * 1.9);

                // Coffee mugs trail gentle rising steam; burnt toast (>0.82) trails subtle smoke wisps
                if (f.kind === 'mug' || (f.kind === 'toast' && darkness > 0.82)) {
                    f.steamAcc += h * (f.kind === 'mug' ? 2.8 : 2.2) * this.density;
                    if (f.steamAcc >= 1) {
                        f.steamAcc -= 1;
                        const isSmoke = f.kind === 'toast';
                        this._spawnParticle(
                            f.x + (this.rng() - 0.5) * 10 * f.scale,
                            f.y - 12 * f.scale,
                            (this.rng() - 0.5) * 12,
                            -(20 + this.rng() * 16) * f.scale,
                            isSmoke ? 'smoke' : 'steam',
                            isSmoke ? '#9ea4b2' : '#eef4ff',
                            (3.2 + this.rng() * 2.2) * f.scale,
                            0.9 + this.rng() * 0.5
                        );
                    }
                }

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
                else if (p.kind === 'steam' || p.kind === 'smoke') p.size += 3.2 * h;
            }
        }
    }

    return {
        CAST_ORDER,
        BACKDROP_ORDER,
        WING_SEQ,
        World,
    };
})();
