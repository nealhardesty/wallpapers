// ============================================================================
// Flurry — pure deterministic particle physics (SPEC §10.57).
//
// Faithful recreation of Calum Robinson's 2002 Mac OS X 10.2 Jaguar Flurry:
//   - A wandering central Star emits Smoke puffs aimed toward N orbiting Sparks.
//   - Every Spark pulls every Smoke puff via inverse-square gravity, with an 8x
//     stronger attraction from the puff's own stream Spark — creating Flurry's
//     signature whipping, curling, luminous aurora ribbons.
//   - Pure logic (no DOM / WebGL), safe for Node unit tests.
// ============================================================================

const FlurrySim = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const MAX_PARTICLES = 1800;
    const MAX_STREAMS = 12;

    const PRESETS = {
        classic: {
            name: 'Classic',
            streams: 5,
            colorMode: 'slowCyclic',
            fieldSpeed: 12.0,
            gravity: 1.0,
            incohesion: 1.0,
            streamSize: 1.0,
            rotSpeed: 1.0,
        },
        rgb: {
            name: 'RGB',
            streams: 3,
            colorMode: 'rgb',
            fieldSpeed: 14.0,
            gravity: 1.05,
            incohesion: 0.9,
            streamSize: 1.12,
            rotSpeed: 1.15,
        },
        water: {
            name: 'Water',
            streams: 9,
            colorMode: 'water',
            fieldSpeed: 10.5,
            gravity: 0.92,
            incohesion: 1.25,
            streamSize: 1.05,
            rotSpeed: 0.85,
        },
        fire: {
            name: 'Fire',
            streams: 10,
            colorMode: 'fire',
            fieldSpeed: 16.5,
            gravity: 1.25,
            incohesion: 1.15,
            streamSize: 1.0,
            rotSpeed: 1.35,
        },
        psychedelic: {
            name: 'Psychedelic',
            streams: 8,
            colorMode: 'psychedelic',
            fieldSpeed: 15.0,
            gravity: 1.15,
            incohesion: 1.1,
            streamSize: 1.1,
            rotSpeed: 1.3,
        },
        insane: {
            name: 'Insane',
            streams: 12,
            colorMode: 'rainbow',
            fieldSpeed: 21.0,
            gravity: 1.45,
            incohesion: 1.35,
            streamSize: 0.92,
            rotSpeed: 1.65,
        },
    };

    const CYCLE_PRESETS = ['classic', 'water', 'fire', 'rgb', 'psychedelic', 'insane'];
    const COLOR_MODES = [
        'slowCyclic', 'cyclic', 'tiedye', 'rainbow', 'water', 'fire',
        'red', 'magenta', 'blue', 'cyan', 'green', 'yellow', 'white', 'multi',
    ];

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

    function hsvToRgb(h, s, v) {
        const hh = ((h % 1) + 1) % 1 * 6;
        const i = Math.floor(hh);
        const f = hh - i;
        const p = v * (1 - s);
        const q = v * (1 - s * f);
        const t = v * (1 - s * (1 - f));
        switch (i) {
            case 0: return [v, t, p];
            case 1: return [q, v, p];
            case 2: return [p, v, t];
            case 3: return [p, q, v];
            case 4: return [t, p, v];
            default: return [v, p, q];
        }
    }

    function sparkColor(mode, time, streamIdx, streamCount) {
        const frac = streamCount > 0 ? streamIdx / streamCount : 0;
        const inco = 0.14 * Math.sin(time * 0.35 + streamIdx * 1.7);
        switch (mode) {
            case 'rgb': {
                const rgb = [[1.0, 0.18, 0.14], [0.16, 1.0, 0.25], [0.20, 0.45, 1.0]];
                const base = rgb[streamIdx % 3];
                const sh = 0.08 * Math.sin(time * 0.9 + streamIdx * 2.1);
                return [clamp(base[0] + sh, 0, 1), clamp(base[1] - sh * 0.5, 0, 1), clamp(base[2] + sh, 0, 1)];
            }
            case 'red':
                return hsvToRgb(0.98 + 0.06 * Math.sin(time * 0.5 + streamIdx), 0.92, 1.0);
            case 'magenta':
                return hsvToRgb(0.84 + 0.07 * Math.sin(time * 0.5 + streamIdx), 0.88, 1.0);
            case 'blue':
                return hsvToRgb(0.61 + 0.06 * Math.sin(time * 0.45 + streamIdx), 0.90, 1.0);
            case 'cyan':
                return hsvToRgb(0.51 + 0.05 * Math.sin(time * 0.5 + streamIdx), 0.86, 1.0);
            case 'green':
                return hsvToRgb(0.35 + 0.07 * Math.sin(time * 0.5 + streamIdx), 0.88, 1.0);
            case 'yellow':
                return hsvToRgb(0.14 + 0.04 * Math.sin(time * 0.5 + streamIdx), 0.90, 1.0);
            case 'white': {
                const tint = 0.12 * Math.sin(time * 0.4 + streamIdx * 1.3);
                return [clamp(0.92 + tint, 0.75, 1), clamp(0.94, 0.8, 1), clamp(0.98 - tint, 0.8, 1)];
            }
            case 'water':
                return hsvToRgb(0.54 + 0.11 * Math.sin(time * 0.25 + frac * TAU), 0.82 + 0.12 * Math.cos(streamIdx), 1.0);
            case 'fire':
                return hsvToRgb(0.02 + 0.095 * (0.5 + 0.5 * Math.sin(time * 0.7 + frac * TAU)), 0.94, 1.0);
            case 'tiedye':
                return hsvToRgb(time * 0.045 + frac * 0.75 + inco, 0.88, 1.0);
            case 'rainbow':
                return hsvToRgb(time * 0.09 + frac + inco * 0.4, 0.94, 1.0);
            case 'psychedelic':
                return hsvToRgb(time * 0.24 + frac * 1.35 + 0.15 * Math.sin(time * 1.4 + streamIdx), 0.98, 1.0);
            case 'cyclic':
                return hsvToRgb(time * 0.065 + inco * 0.6 + frac * 0.18, 0.88, 1.0);
            case 'multi':
                return hsvToRgb(frac + 0.08 * Math.sin(time * 0.4 + streamIdx * 2.3), 0.92, 1.0);
            case 'slowCyclic':
            default:
                // Classic Mac OS X Jaguar palette: sweeping blue/violet/magenta/cyan aurora hues
                return hsvToRgb(0.58 + time * 0.022 + frac * 0.38 + 0.07 * Math.sin(time * 0.25 + streamIdx * 1.1), 0.88, 1.0);
        }
    }

    class World {
        constructor({ seed = 7, config = {}, density = 1 } = {}) {
            this.rng = makeRng(seed);
            this.config = { ...config };
            this.density = clamp(density, 0.25, 1.25);
            this.time = 0;
            this.cycleIndex = 0;
            this.cycleTimer = 0;
            this.emitAcc = 0;

            // Central Star
            this.star = { x: 0, y: 0, z: 0, rotSpeed: 1.0, mystery: 1.6 };

            // Up to 12 Sparks (each owns a smoke stream)
            this.sparks = [];
            for (let i = 0; i < MAX_STREAMS; i++) {
                this.sparks.push({
                    x: 0, y: 0, z: 0,
                    r: 1, g: 1, b: 1,
                    mystery: 1.8 * (i + 1) / 5,
                    phase: i * 1.37 + this.rng() * 0.5,
                });
            }

            // Pooled Smoke particles (zero allocation during frames)
            this.particles = new Array(MAX_PARTICLES);
            for (let i = 0; i < MAX_PARTICLES; i++) {
                this.particles[i] = {
                    alive: false,
                    stream: 0,
                    x: 0, y: 0, z: 0,
                    ox: 0, oy: 0, oz: 0,
                    vx: 0, vy: 0, vz: 0,
                    r: 1, g: 1, b: 1,
                    age: 0,
                    maxAge: 2.4,
                    size: 1,
                };
            }
            this.nextSlot = 0;
            this.aliveCount = 0;

            // Optional pointer/touch attractor in normalized world coords
            this.pointer = { active: false, x: 0, y: 0 };

            this._syncPreset();
            this._updateStarAndSparks();
        }

        _resolvedPreset() {
            const p = this.config.preset || 'classic';
            if (p === 'random') {
                return PRESETS[CYCLE_PRESETS[this.cycleIndex % CYCLE_PRESETS.length]];
            }
            if (p === 'custom') {
                return {
                    name: 'Custom',
                    streams: clamp(Math.round(this.config.streams || 5), 1, MAX_STREAMS),
                    colorMode: this.config.colorMode === 'preset' ? 'slowCyclic' : (this.config.colorMode || 'slowCyclic'),
                    fieldSpeed: 12.0,
                    gravity: 1.0,
                    incohesion: 1.0,
                    streamSize: 1.0,
                    rotSpeed: 1.0,
                };
            }
            return PRESETS[p] || PRESETS.classic;
        }

        _syncPreset() {
            const pr = this._resolvedPreset();
            this.activeStreams = clamp(pr.streams, 1, MAX_STREAMS);
            this.activeColorMode = (this.config.colorMode && this.config.colorMode !== 'preset')
                ? this.config.colorMode
                : pr.colorMode;
            this.effFieldSpeed = pr.fieldSpeed * (this.config.fieldSpeed ?? 1.0);
            this.effGravity = pr.gravity * (this.config.gravity ?? 1.0);
            this.effIncohesion = pr.incohesion * (this.config.incohesion ?? 1.0);
            this.effStreamSize = pr.streamSize * (this.config.streamSize ?? 1.0);
            this.effRotSpeed = pr.rotSpeed * (this.config.fieldSpeed ?? 1.0);
            for (let i = 0; i < this.activeStreams; i++) {
                this.sparks[i].mystery = 1.8 * (i + 1) / Math.max(1, this.activeStreams);
            }
        }

        applyConfig(config) {
            this.config = { ...this.config, ...config };
            this._syncPreset();
        }

        setDensity(density) {
            this.density = clamp(density, 0.25, 1.25);
        }

        setPointer(active, normX = 0, normY = 0) {
            this.pointer.active = !!active;
            if (active) {
                this.pointer.x = normX * 420;
                this.pointer.y = normY * 420;
            }
        }

        burst() {
            // Excite all active particles slightly outward for a satisfying bloom
            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = this.particles[i];
                if (!p.alive) continue;
                const d = Math.hypot(p.x, p.y) || 1;
                p.vx += (p.x / d) * 180;
                p.vy += (p.y / d) * 180;
            }
        }

        _updateStarAndSparks() {
            const t = this.time;
            // Star wanders smoothly in a wide multi-harmonic Lissajous loop (faithful to Star.c)
            const sr = t * 0.38 * this.effRotSpeed;
            const sf = 210;
            this.star.x = sf * (Math.cos(sr * 1.0) * 0.55 + Math.sin(sr * 1.7) * 0.45);
            this.star.y = sf * (Math.sin(sr * 1.3) * 0.55 + Math.cos(sr * 2.1) * 0.45);
            this.star.z = 140 * Math.sin(sr * 0.85);

            // Sparks orbit along wide 3D harmonic trajectories across the viewport (faithful to Spark.c)
            const n = this.activeStreams;
            const baseR = 540;
            const speed = this.effFieldSpeed * 0.045;
            for (let i = 0; i < n; i++) {
                const s = this.sparks[i];
                const ph = s.phase;
                const rot = t * speed * s.mystery;
                const cf = Math.cos(rot * 2.0 + ph) + Math.cos(rot * 3.0 - ph * 0.5) * 0.85 + Math.cos(rot * 5.0) * 0.55;
                const sf2 = Math.sin(rot * 2.0 + ph) + Math.sin(rot * 3.0 + ph * 0.7) * 0.85 + Math.sin(rot * 4.0) * 0.55;
                const zf = Math.sin(rot * 2.7 + ph * 1.3) + Math.cos(rot * 4.1 - ph) * 0.7;

                const scale = baseR * 0.46;
                // Gentle 3D rotation around the center
                const a1 = t * 0.21 * this.effRotSpeed;
                const ca = Math.cos(a1), sa = Math.sin(a1);
                const rx = cf * scale;
                const ry = sf2 * scale * 0.82;
                const rz = zf * scale * 0.65;

                s.x = rx * ca - rz * sa;
                s.y = ry;
                s.z = rx * sa + rz * ca;

                const col = sparkColor(this.activeColorMode, t, i, n);
                s.r = col[0];
                s.g = col[1];
                s.b = col[2];
            }
        }

        _spawnForStream(i) {
            const p = this.particles[this.nextSlot];
            this.nextSlot = (this.nextSlot + 1) % MAX_PARTICLES;
            const s = this.sparks[i];
            const st = this.star;
            const dx = s.x - st.x;
            const dy = s.y - st.y;
            const dz = s.z - st.z;
            const d = Math.hypot(dx, dy, dz) || 1;

            const spread = 125 * this.effIncohesion;
            const launch = 390 + 130 * this.rng();

            p.alive = true;
            p.stream = i;
            p.x = st.x + (this.rng() - 0.5) * 18;
            p.y = st.y + (this.rng() - 0.5) * 18;
            p.z = st.z + (this.rng() - 0.5) * 18;
            p.ox = p.x;
            p.oy = p.y;
            p.oz = p.z;
            p.vx = (dx / d) * launch + (this.rng() - 0.5) * spread;
            p.vy = (dy / d) * launch + (this.rng() - 0.5) * spread;
            p.vz = (dz / d) * launch + (this.rng() - 0.5) * spread;
            p.r = s.r;
            p.g = s.g;
            p.b = s.b;
            p.age = 0;
            p.maxAge = 2.2 + this.rng() * 0.9;
            p.size = (0.75 + this.rng() * 0.48) * this.effStreamSize;
        }

        step(dt) {
            const h = clamp(dt, 0, 0.05);
            if (h <= 0) return;

            this.time += h;

            if (this.config.preset === 'random') {
                this.cycleTimer += h;
                if (this.cycleTimer >= 32) {
                    this.cycleTimer = 0;
                    this.cycleIndex = (this.cycleIndex + 1) % CYCLE_PRESETS.length;
                    this._syncPreset();
                }
            }

            this._updateStarAndSparks();

            // Emit rate scaled by quality density so Low tier stays well under budget
            const emitHz = 48 * this.density;
            this.emitAcc += h * emitHz;
            const maxBursts = 3;
            let bursts = 0;
            while (this.emitAcc >= 1 && bursts < maxBursts) {
                this.emitAcc -= 1;
                bursts++;
                for (let i = 0; i < this.activeStreams; i++) {
                    this._spawnForStream(i);
                }
            }
            if (this.emitAcc > maxBursts) this.emitAcc = 0;

            // Inverse-square gravity from every Spark (8x stronger from home Spark!)
            const n = this.activeStreams;
            const gBase = 1650000 * this.effGravity;
            const softSq = 12500;
            const drag = Math.pow(0.982, h * 60);
            const ptrMode = this.config.pointerPull || 'gentle';
            const ptrOn = this.pointer.active && ptrMode !== 'off';
            const ptrG = ptrMode === 'strong' ? gBase * 6.5 : gBase * 2.8;
            const px = this.pointer.x, py = this.pointer.y;

            let alive = 0;
            for (let i = 0; i < MAX_PARTICLES; i++) {
                const p = this.particles[i];
                if (!p.alive) continue;

                p.age += h;
                if (p.age >= p.maxAge) {
                    p.alive = false;
                    continue;
                }
                alive++;

                p.ox = p.x;
                p.oy = p.y;
                p.oz = p.z;

                let ax = 0, ay = 0, az = 0;
                for (let j = 0; j < n; j++) {
                    const s = this.sparks[j];
                    const dx = s.x - p.x;
                    const dy = s.y - p.y;
                    const dz = s.z - p.z;
                    const d2 = dx * dx + dy * dy + dz * dz + softSq;
                    const invD = 1 / Math.sqrt(d2);
                    const mult = j === p.stream ? 8.0 : 1.0;
                    const f = (gBase * mult) / d2;
                    ax += dx * invD * f;
                    ay += dy * invD * f;
                    az += dz * invD * f;
                }

                if (ptrOn) {
                    const dx = px - p.x;
                    const dy = py - p.y;
                    const dz = -p.z;
                    const d2 = dx * dx + dy * dy + dz * dz + 4200;
                    const invD = 1 / Math.sqrt(d2);
                    const f = ptrG / d2;
                    ax += dx * invD * f;
                    ay += dy * invD * f;
                    az += dz * invD * f;
                }

                p.vx = (p.vx + ax * h) * drag;
                p.vy = (p.vy + ay * h) * drag;
                p.vz = (p.vz + az * h) * drag;

                // Soft speed cap prevents numerical spikes near spark cores
                const spd2 = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz;
                if (spd2 > 1400 * 1400) {
                    const sc = 1400 / Math.sqrt(spd2);
                    p.vx *= sc;
                    p.vy *= sc;
                    p.vz *= sc;
                }

                p.x += p.vx * h;
                p.y += p.vy * h;
                p.z += p.vz * h;
            }
            this.aliveCount = alive;
        }
    }

    return {
        PRESETS,
        CYCLE_PRESETS,
        COLOR_MODES,
        MAX_PARTICLES,
        MAX_STREAMS,
        World,
        sparkColor,
    };
})();
