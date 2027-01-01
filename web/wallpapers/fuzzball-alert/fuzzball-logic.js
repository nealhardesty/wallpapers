// ============================================================================
// Fuzzball Alert — pure deterministic physics & multiplication simulation
// (SPEC §10.59).
//
// Dedicated tribute to Star Trek: The Screen Saver's "Tribbles" (1992):
//   - Plump, furry puffballs tumble from overhead air-duct chutes, hop, purr
//     with cozy sonic rings, and multiply geometrically into a lively pile.
//   - When the compartment fills past beamFill, Red Alert triggers a shimmering
//     golden transporter sweep that beams the mountain out into space, leaving
//     a few cheeky survivors to begin the infestation anew.
// ============================================================================

const FuzzballLogic = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const ROOM_ORDER = ['cargoBay', 'bridgeDeck', 'transporterRoom', 'deepSpace'];
    const PALETTE_ORDER = ['classic', 'pastel', 'monochrome'];
    const RATE_MULT = { chill: 0.55, normal: 1.0, swarm: 1.95 };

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

    class World {
        constructor({ seed = 7, width = 1280, height = 800, floorInset = 0, config = {}, density = 1 } = {}) {
            this.rng = makeRng(seed);
            this.width = Math.max(320, width);
            this.height = Math.max(240, height);
            this.floorInset = Math.max(0, floorInset);
            this.config = { ...config };
            this.density = clamp(density, 0.35, 1.25);
            this.time = 0;

            this.balls = [];
            this.ripples = [];
            this.sparks = [];
            this.vents = [0.22, 0.5, 0.78].map(frac => ({ frac, open: 0 }));

            // Beam-out state machine: 'normal' -> 'alert' -> 'beaming' -> 'normal'
            this.phase = 'normal';
            this.phaseTimer = 0;
            this.beamSweep = 0;
            this.cyclesCompleted = 0;

            this.nextSplitAt = 1.6;
            this.nextVentAt = 2.8;
            this.nextPurrAt = 0.8;

            this._seedStarterPile();
        }

        floorY() {
            return this.height - 26 - this.floorInset;
        }

        maxBalls() {
            return Math.max(70, Math.round(230 * this.density));
        }

        baseRadius() {
            const scale = this.config.size || 1.0;
            const ref = Math.min(this.width, this.height);
            return clamp(ref * 0.036, 18, 34) * scale;
        }

        resize(width, height, floorInset = this.floorInset) {
            this.width = Math.max(320, width);
            this.height = Math.max(240, height);
            this.floorInset = Math.max(0, floorInset);
            const fy = this.floorY();
            for (const b of this.balls) {
                b.x = clamp(b.x, b.r, this.width - b.r);
                if (b.y > fy - b.r) b.y = fy - b.r;
            }
        }

        applyConfig(config) {
            this.config = { ...this.config, ...config };
        }

        setDensity(density) {
            this.density = clamp(density, 0.35, 1.25);
        }

        _makeBall(x, y, vx = 0, vy = 0, rScale = null) {
            const br = this.baseRadius();
            const rs = rScale ?? (0.82 + this.rng() * 0.38);
            return {
                x, y, vx, vy,
                r: br * rs,
                coat: Math.floor(this.rng() * 6),
                variant: Math.floor(this.rng() * 3),
                angle: (this.rng() - 0.5) * 0.5,
                wobble: this.rng() * TAU,
                age: 0,
                squish: 0,
                blinkTimer: 1.5 + this.rng() * 4.5,
                blinking: 0,
                purrGlow: 0,
                beaming: 0, // 0 = solid, 0..1 = dematerializing
                survivor: false,
            };
        }

        _seedStarterPile() {
            this.balls.length = 0;
            const fy = this.floorY();
            const n = Math.round(16 * this.density);
            for (let i = 0; i < n; i++) {
                const x = this.width * (0.14 + this.rng() * 0.72);
                const y = fy - 24 - this.rng() * 140;
                this.balls.push(this._makeBall(x, y, (this.rng() - 0.5) * 60, -20 * this.rng()));
            }
            // Settle briefly so frame 1 looks naturally nested with 2 falling from the chute
            for (let k = 0; k < 40; k++) this._stepPhysics(1 / 60);
            this.dropFromVent(1, 2);
        }

        dropFromVent(ventIdx = null, count = 3) {
            const idx = ventIdx ?? Math.floor(this.rng() * this.vents.length);
            const v = this.vents[idx % this.vents.length];
            v.open = 1.0;
            const vxCenter = v.frac * this.width;
            for (let i = 0; i < count; i++) {
                if (this.balls.length >= this.maxBalls()) break;
                const b = this._makeBall(
                    vxCenter + (this.rng() - 0.5) * 44,
                    36 + this.rng() * 16,
                    (this.rng() - 0.5) * 140,
                    30 + this.rng() * 80
                );
                this.balls.push(b);
            }
            return count;
        }

        triggerBeamOut() {
            if (this.phase !== 'normal') return false;
            this.phase = 'alert';
            this.phaseTimer = 1.65;
            this.beamSweep = 0;
            // Pick 3 cheeky survivors near the bottom
            for (const b of this.balls) b.survivor = false;
            const sorted = [...this.balls].sort((a, b) => b.y - a.y);
            for (let i = 0; i < Math.min(3, sorted.length); i++) {
                sorted[i].survivor = true;
            }
            return true;
        }

        petAt(x, y) {
            if (this.phase === 'beaming') return 'beaming';
            // Find topmost fuzzball under tap
            for (let i = this.balls.length - 1; i >= 0; i--) {
                const b = this.balls[i];
                if (Math.hypot(x - b.x, y - b.y) <= b.r * 1.35) {
                    b.purrGlow = 1.0;
                    b.squish = 0.4;
                    b.vy -= 140;
                    this._addRipple(b.x, b.y, b.r * 2.6);
                    if (this.balls.length < this.maxBalls()) {
                        const child = this._makeBall(
                            clamp(b.x + (this.rng() - 0.5) * b.r, b.r, this.width - b.r),
                            Math.max(b.r, b.y - b.r * 0.6),
                            (this.rng() - 0.5) * 180,
                            -190 - this.rng() * 90
                        );
                        child.coat = b.coat;
                        child.squish = 0.45;
                        this.balls.push(child);
                    }
                    return 'split';
                }
            }
            // Empty space tap: drop a cozy fuzzball right there!
            if (this.balls.length < this.maxBalls()) {
                const nb = this._makeBall(x, y, (this.rng() - 0.5) * 90, -110);
                nb.squish = 0.35;
                this.balls.push(nb);
                this._addRipple(x, y, nb.r * 2.0);
                return 'spawn';
            }
            return 'full';
        }

        tossAt(x, y, dx, dy) {
            const radius = 120;
            for (const b of this.balls) {
                const d = Math.hypot(b.x - x, b.y - y);
                if (d < radius) {
                    const fall = 1 - d / radius;
                    b.vx += clamp(dx * 16, -520, 520) * fall;
                    b.vy += clamp(dy * 16 - 90, -560, 420) * fall;
                    b.squish = Math.min(0.5, b.squish + 0.25 * fall);
                }
            }
        }

        _addRipple(x, y, maxR) {
            if (this.ripples.length >= 24) this.ripples.shift();
            this.ripples.push({ x, y, r: 8, maxR, age: 0, life: 0.95 });
        }

        _addBeamSpark(x, y) {
            if (this.sparks.length >= 260) this.sparks.shift();
            this.sparks.push({
                x: x + (this.rng() - 0.5) * 32,
                y: y + (this.rng() - 0.5) * 28,
                vy: -45 - this.rng() * 95,
                size: 1.5 + this.rng() * 3.0,
                age: 0,
                life: 0.65 + this.rng() * 0.55,
                gold: this.rng() < 0.72,
            });
        }

        fillRatio() {
            if (!this.balls.length) return 0;
            // Measure both area coverage and settled pile height (ignore newly dropped vent balls)
            const fy = this.floorY();
            let area = 0;
            let topCount = 0;
            const thresholdY = fy * (1 - (this.config.beamFill ?? 0.80)) + 48;
            for (const b of this.balls) {
                area += Math.PI * b.r * b.r;
                if (b.age > 1.4 && b.y < thresholdY && Math.abs(b.vy) < 60) topCount++;
            }
            const areaFrac = area / Math.max(1, this.width * fy * 0.72);
            return (topCount >= 8 && areaFrac >= 0.45) ? Math.max(areaFrac, 1.0) : areaFrac;
        }

        _stepPhysics(h) {
            const fy = this.floorY();
            const gravity = 580;
            const balls = this.balls;
            const n = balls.length;

            // Integrate velocity & wall/floor bounds
            for (let i = 0; i < n; i++) {
                const b = balls[i];
                b.vy += gravity * h;
                b.vx *= Math.pow(0.96, h * 60);
                b.vy *= Math.pow(0.992, h * 60);
                b.x += b.vx * h;
                b.y += b.vy * h;

                if (b.x < b.r) {
                    b.x = b.r;
                    b.vx = Math.abs(b.vx) * 0.35;
                } else if (b.x > this.width - b.r) {
                    b.x = this.width - b.r;
                    b.vx = -Math.abs(b.vx) * 0.35;
                }
                if (b.y > fy - b.r) {
                    if (b.vy > 130) b.squish = Math.min(0.45, b.vy / 650);
                    b.y = fy - b.r;
                    b.vy = -Math.abs(b.vy) * 0.22;
                    b.vx *= 0.82;
                } else if (b.y < b.r + 14) {
                    b.y = b.r + 14;
                    b.vy = Math.abs(b.vy) * 0.2;
                }
            }

            // Spatial hash circle-stacking solver (2 iterations for firm cozy piles)
            const cellSize = Math.max(44, this.baseRadius() * 2.4);
            const cols = Math.max(1, Math.ceil(this.width / cellSize));
            const grid = new Map();
            for (let iter = 0; iter < 2; iter++) {
                grid.clear();
                for (let i = 0; i < n; i++) {
                    const b = balls[i];
                    const cx = Math.floor(b.x / cellSize);
                    const cy = Math.floor(b.y / cellSize);
                    const key = cy * cols + cx;
                    let bucket = grid.get(key);
                    if (!bucket) { bucket = []; grid.set(key, bucket); }
                    bucket.push(i);
                }

                for (let i = 0; i < n; i++) {
                    const a = balls[i];
                    const cx = Math.floor(a.x / cellSize);
                    const cy = Math.floor(a.y / cellSize);
                    for (let oy = -1; oy <= 1; oy++) {
                        for (let ox = -1; ox <= 1; ox++) {
                            const bucket = grid.get((cy + oy) * cols + (cx + ox));
                            if (!bucket) continue;
                            for (let k = 0; k < bucket.length; k++) {
                                const j = bucket[k];
                                if (j <= i) continue;
                                const b = balls[j];
                                const dx = b.x - a.x;
                                const dy = b.y - a.y;
                                // Slightly tighter packing (0.93) gives fluffy plush overlap!
                                const minD = (a.r + b.r) * 0.93;
                                const d2 = dx * dx + dy * dy;
                                if (d2 < minD * minD) {
                                    const d = Math.sqrt(d2) || 0.01;
                                    const pen = (minD - d) * 0.48;
                                    const nx = dx / d;
                                    const ny = dy / d;
                                    a.x -= nx * pen;
                                    a.y -= ny * pen;
                                    b.x += nx * pen;
                                    b.y += ny * pen;
                                    const rvx = b.vx - a.vx;
                                    const rvy = b.vy - a.vy;
                                    const vn = rvx * nx + rvy * ny;
                                    if (vn < 0) {
                                        const imp = -vn * 0.42;
                                        a.vx -= nx * imp;
                                        a.vy -= ny * imp;
                                        b.vx += nx * imp;
                                        b.vy += ny * imp;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        step(dt) {
            const h = clamp(dt, 0, 0.08);
            if (h <= 0) return;
            this.time += h;

            for (const v of this.vents) {
                if (v.open > 0) v.open = Math.max(0, v.open - h * 0.9);
            }

            // Animate idle wiggles, blinks, purrs
            for (const b of this.balls) {
                b.age += h;
                b.wobble += h * 3.1;
                if (b.squish > 0) b.squish = Math.max(0, b.squish - h * 2.2);
                if (b.purrGlow > 0) b.purrGlow = Math.max(0, b.purrGlow - h * 1.4);
                b.blinkTimer -= h;
                if (b.blinkTimer <= 0) {
                    b.blinking = 0.16;
                    b.blinkTimer = 2.0 + this.rng() * 5.0;
                } else if (b.blinking > 0) {
                    b.blinking = Math.max(0, b.blinking - h);
                }
            }

            // Update ripples & transporter sparkles
            for (let i = this.ripples.length - 1; i >= 0; i--) {
                const rp = this.ripples[i];
                rp.age += h;
                if (rp.age >= rp.life) this.ripples.splice(i, 1);
                else rp.r = 8 + (rp.maxR - 8) * (rp.age / rp.life);
            }
            for (let i = this.sparks.length - 1; i >= 0; i--) {
                const sp = this.sparks[i];
                sp.age += h;
                if (sp.age >= sp.life) this.sparks.splice(i, 1);
                else sp.y += sp.vy * h;
            }

            if (this.phase === 'normal') {
                this._stepPhysics(h);

                const rate = RATE_MULT[this.config.rate || 'normal'] || 1.0;

                // Occasional happy purr & playful hop
                if (this.time >= this.nextPurrAt && this.balls.length) {
                    this.nextPurrAt = this.time + (0.65 + this.rng() * 1.2);
                    const b = this.balls[Math.floor(this.rng() * this.balls.length)];
                    b.purrGlow = 0.85;
                    b.vy -= 55 + this.rng() * 45;
                    b.vx += (this.rng() - 0.5) * 45;
                    b.squish = 0.22;
                    if (this.config.purrRipples !== false) this._addRipple(b.x, b.y, b.r * 2.2);
                }

                // Geometric multiplication: existing fuzzballs split into two!
                if (this.time >= this.nextSplitAt && this.balls.length < this.maxBalls()) {
                    const crowdBoost = Math.min(2.4, 0.7 + this.balls.length / 45);
                    this.nextSplitAt = this.time + (1.35 + this.rng() * 1.1) / (rate * crowdBoost);
                    const parent = this.balls[Math.floor(this.rng() * this.balls.length)];
                    if (parent) {
                        parent.squish = 0.38;
                        parent.purrGlow = 0.9;
                        const child = this._makeBall(
                            clamp(parent.x + (this.rng() - 0.5) * parent.r, parent.r, this.width - parent.r),
                            Math.max(parent.r, parent.y - parent.r * 0.55),
                            (this.rng() - 0.5) * 140,
                            -140 - this.rng() * 80
                        );
                        child.coat = this.rng() < 0.7 ? parent.coat : Math.floor(this.rng() * 6);
                        child.squish = 0.35;
                        this.balls.push(child);
                        if (this.config.purrRipples !== false) this._addRipple(parent.x, parent.y, parent.r * 2.0);
                    }
                }

                // Overhead air-duct chute dumps
                if (this.time >= this.nextVentAt && this.balls.length < this.maxBalls()) {
                    this.nextVentAt = this.time + (3.2 + this.rng() * 2.8) / rate;
                    this.dropFromVent(null, 2 + Math.floor(this.rng() * 3));
                }

                // Trigger Red Alert + Transporter sweep once pile fills up!
                const targetFill = this.config.beamFill ?? 0.82;
                if (this.balls.length >= this.maxBalls() * 0.92 || this.fillRatio() >= targetFill) {
                    this.triggerBeamOut();
                }
            } else if (this.phase === 'alert') {
                this._stepPhysics(h);
                this.phaseTimer -= h;
                if (this.phaseTimer <= 0) {
                    this.phase = 'beaming';
                    this.beamSweep = 0;
                }
            } else if (this.phase === 'beaming') {
                this.beamSweep += h * 0.42;
                let remaining = 0;
                for (let i = this.balls.length - 1; i >= 0; i--) {
                    const b = this.balls[i];
                    if (b.survivor) continue;
                    const normY = 1 - b.y / Math.max(1, this.height);
                    if (this.beamSweep * 1.45 >= normY * 0.65) {
                        b.beaming = Math.min(1, b.beaming + h * 1.35);
                        if (this.rng() < 0.45 * this.density) this._addBeamSpark(b.x, b.y);
                        if (b.beaming >= 1) {
                            this.balls.splice(i, 1);
                            continue;
                        }
                    }
                    remaining++;
                }
                // Let survivors settle gently on the deck
                this._stepPhysics(h * 0.4);
                if (remaining === 0 && this.beamSweep >= 1.15) {
                    this.phase = 'normal';
                    this.cyclesCompleted++;
                    this.nextSplitAt = this.time + 1.2;
                    this.nextVentAt = this.time + 2.0;
                    if (this.balls.length < 3) this.dropFromVent(1, 3);
                }
            }
        }
    }

    return {
        ROOM_ORDER,
        PALETTE_ORDER,
        World,
    };
})();
