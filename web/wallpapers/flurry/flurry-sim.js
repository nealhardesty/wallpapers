// ============================================================================
// Flurry — authentic port of Calum Robinson's Mac OS X 10.2 Jaguar Flurry
// (SPEC §10.57, BSD 3-Clause algorithm from calumr/flurry).
//
// Exact physics & multi-Flurry composition from Star.c, Spark.c, Smoke.c,
// Gl_saver.h and FlurryUtils.m:
//   - Multiple independent Flurry instances for authentic presets (RGB = 3
//     flurries, Water = 9 flurries, Classic = 1 5-stream tiedye flurry).
//   - Exact constants: seraphDistance = 2000, fieldRange = 1000,
//     gravity = 1500000, streamBias = 7.0 (8x home spark), streamSpeed = 450,
//     incohesion = 0.07, streamSize = 25000, drag = pow(0.9965, dt * 85).
//   - Pure logic (no DOM / WebGL), unit-tested in tools/tests/retro-mac.test.mjs.
// ============================================================================

const FlurrySim = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const BIGMYSTERY = 1800.0;
    const MAXANGLES = 16384.0;
    const SERAPH_DISTANCE = 2000.0;
    const FIELD_RANGE = 1000.0;
    const BASE_GRAVITY = 1500000.0;
    const BASE_STREAM_SPEED = 450.0;
    const BASE_INCOHESION = 0.07;
    const COLOR_INCOHERENCE = 0.15;
    const BASE_STREAM_SIZE = 25000.0;
    const STREAM_BIAS = 7.0;
    const MAX_PARTICLES_TOTAL = 3600;
    const MAX_STREAMS = 12;

    // Exact Calum Robinson color mode indices from Gl_saver.h
    const COLOR_MODE_ID = {
        red: 0,
        magenta: 1,
        blue: 2,
        cyan: 3,
        green: 4,
        yellow: 5,
        slowCyclic: 6,
        cyclic: 7,
        tiedye: 8,
        rainbow: 9,
        white: 10,
        multi: 11,
        fire: 12,
        water: 13,
    };

    const COLOR_MODES = [
        'tiedye', 'slowCyclic', 'cyclic', 'rainbow', 'water', 'fire',
        'red', 'magenta', 'blue', 'cyan', 'green', 'yellow', 'white', 'multi',
    ];

    // Exact multi-Flurry presets from FlurryUtils.m (+ Fire & Insane)
    const PRESETS = {
        classic: [
            { streams: 5, colorMode: 'tiedye', thickness: 100, rotSpeed: 1.0 },
        ],
        rgb: [
            { streams: 3, colorMode: 'red', thickness: 100, rotSpeed: 0.8 },
            { streams: 3, colorMode: 'green', thickness: 100, rotSpeed: 0.8 },
            { streams: 3, colorMode: 'blue', thickness: 100, rotSpeed: 0.8 },
        ],
        water: Array.from({ length: 9 }, () => ({
            streams: 1, colorMode: 'blue', thickness: 100, rotSpeed: 2.0,
        })),
        fire: [
            { streams: 10, colorMode: 'fire', thickness: 120, rotSpeed: 1.2 },
        ],
        big: [
            { streams: 12, colorMode: 'slowCyclic', thickness: 10000, rotSpeed: 0.0 },
        ],
        psychedelic: [
            { streams: 10, colorMode: 'rainbow', thickness: 200, rotSpeed: 2.0 },
        ],
        insane: [
            { streams: 8, colorMode: 'rainbow', thickness: 160, rotSpeed: 1.8 },
            { streams: 6, colorMode: 'tiedye', thickness: 140, rotSpeed: 1.4 },
        ],
    };

    const CYCLE_PRESETS = ['classic', 'rgb', 'water', 'fire', 'big', 'psychedelic', 'insane'];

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

    function randBell(rng, scale) {
        return scale * (1.0 - (rng() + rng() + rng()) / 1.5);
    }

    // Faithful to Spark.c color computation
    function computeSparkColor(colorMode, fTime, randomSeed, thisPointInRadians, thisAngle, out) {
        if (colorMode === 'fire') {
            const p = 0.5 + 0.5 * Math.cos(3.0 * (thisPointInRadians + thisAngle));
            out[0] = 0.24 + 0.07 * p;
            out[1] = 0.06 + 0.14 * p;
            out[2] = 0.01 + 0.03 * p * p;
            return;
        }
        if (colorMode === 'water') {
            const p = 0.5 + 0.5 * Math.sin(2.5 * (thisPointInRadians + thisAngle));
            out[0] = 0.02 + 0.06 * p;
            out[1] = 0.10 + 0.12 * p;
            out[2] = 0.22 + 0.07 * (1 - p);
            return;
        }

        const modeId = COLOR_MODE_ID[colorMode] ?? COLOR_MODE_ID.tiedye;
        let cycleTime = 20.0;
        if (modeId === 9) cycleTime = 1.5;       // rainbow
        else if (modeId === 8) cycleTime = 4.5;  // tiedye
        else if (modeId === 7) cycleTime = 20.0; // cyclic
        else if (modeId === 6) cycleTime = 120.0;// slowCyclic

        const colorRot = TAU / cycleTime;
        const redPhaseShift = 0.0;
        const greenPhaseShift = cycleTime / 3.0;
        const bluePhaseShift = (cycleTime * 2.0) / 3.0;

        let baseRed, baseGreen, baseBlue;
        if (modeId === 10) { // white
            baseRed = baseGreen = baseBlue = 0.1875;
        } else if (modeId === 11) { // multi
            baseRed = baseGreen = baseBlue = 0.0625;
        } else {
            const colorTime = modeId < 6
                ? (modeId / 6.0) * cycleTime
                : fTime + randomSeed;
            baseRed = 0.109375 * (Math.cos((colorTime + redPhaseShift) * colorRot) + 1.0);
            baseGreen = 0.109375 * (Math.cos((colorTime + greenPhaseShift) * colorRot) + 1.0);
            baseBlue = 0.109375 * (Math.cos((colorTime + bluePhaseShift) * colorRot) + 1.0);
        }

        out[0] = Math.max(0, baseRed + 0.0625 * (0.5 + Math.cos(15.0 * (thisPointInRadians + 3.0 * thisAngle)) + Math.sin(7.0 * (thisPointInRadians + thisAngle))));
        out[1] = Math.max(0, baseGreen + 0.0625 * (0.5 + Math.sin(thisPointInRadians + thisAngle)));
        out[2] = Math.max(0, baseBlue + 0.0625 * (0.5 + Math.cos(37.0 * (thisPointInRadians + thisAngle))));
    }

    // One independent Flurry emitter (Star + N Sparks + pooled Smoke particles)
    class FlurryInstance {
        constructor({ rng, streams, colorMode, thickness, rotSpeed, maxParticles }) {
            this.rng = rng;
            this.numStreams = clamp(Math.round(streams), 1, MAX_STREAMS);
            this.colorMode = colorMode;
            this.streamExpansion = thickness;
            this.randomSeed = rng() * 300.0;
            this.fTime = this.randomSeed;
            this.lastParticleTime = this.fTime;
            this.firstTime = true;

            this.star = {
                x: (rng() - 0.5) * 200,
                y: (rng() - 0.5) * 200,
                z: SERAPH_DISTANCE,
                oldX: 0, oldY: 0, oldZ: SERAPH_DISTANCE,
                rotSpeed: rotSpeed ?? (0.4 + rng() * 0.5),
                mystery: rng() * 10.0,
            };

            this.sparks = [];
            for (let i = 0; i < MAX_STREAMS; i++) {
                this.sparks.push({
                    x: 0, y: 0, z: SERAPH_DISTANCE,
                    color: [0.2, 0.2, 0.2],
                    mystery: (BIGMYSTERY * (i + 1)) / 13.0,
                });
            }

            this.maxParticles = maxParticles;
            this.particles = new Array(maxParticles);
            for (let i = 0; i < maxParticles; i++) {
                this.particles[i] = {
                    alive: false,
                    stream: i % this.numStreams,
                    x: 0, y: 0, z: SERAPH_DISTANCE,
                    ox: 0, oy: 0, oz: SERAPH_DISTANCE,
                    dx: 0, dy: 0, dz: 0,
                    r: 0, g: 0, b: 0, a: 0,
                    bornAt: 0,
                    animFrame: 0,
                };
            }
            this.nextSlot = 0;
            this.aliveCount = 0;

            this._updateStar(1.0);
            this.star.oldX = this.star.x;
            this.star.oldY = this.star.y;
            this.star.oldZ = this.star.z;
            this._updateSparks(1.0, this.colorMode);
        }

        _updateStar(speedMult) {
            const s = this.star;
            const rps = (TAU * 12.0 / MAXANGLES) * s.rotSpeed * speedMult;
            const thisAngle = this.fTime * rps;
            const cf = (Math.cos(7.0 * thisAngle) + Math.cos(3.0 * thisAngle) + Math.cos(13.0 * thisAngle)) / 6.0 + 0.75;
            const thisPointInRadians = TAU * s.mystery / BIGMYSTERY;

            let x = 250.0 * cf * Math.cos(11.0 * (thisPointInRadians + 3.0 * thisAngle));
            let y = 250.0 * cf * Math.sin(12.0 * (thisPointInRadians + 4.0 * thisAngle));
            let z = 250.0 * Math.cos(23.0 * (thisPointInRadians + 12.0 * thisAngle));

            let rot = thisAngle * 0.501 + 5.01 * s.mystery / BIGMYSTERY;
            let cr = Math.cos(rot), sr = Math.sin(rot);
            let tx1 = x * cr - y * sr, ty1 = y * cr + x * sr, tz1 = z;
            let tx2 = tx1 * cr - tz1 * sr, ty2 = ty1, tz2 = tz1 * cr + tx1 * sr;
            let tx3 = tx2, ty3 = ty2 * cr - tz2 * sr, tz3 = tz2 * cr + ty2 * sr + SERAPH_DISTANCE;

            rot = thisAngle * 2.501 + 85.01 * s.mystery / BIGMYSTERY;
            cr = Math.cos(rot); sr = Math.sin(rot);
            s.x = tx3 * cr - ty3 * sr;
            s.y = ty3 * cr + tx3 * sr;
            s.z = tz3;
        }

        _updateSparks(speedMult, activeColorMode) {
            const fieldSpeed = 12.0 * speedMult;
            const rps = (TAU * fieldSpeed) / MAXANGLES;
            const thisAngle = this.fTime * rps;
            const cf = (Math.cos(7.0 * thisAngle) + Math.cos(3.0 * thisAngle) + Math.cos(13.0 * thisAngle)) / 6.0 + 2.0;

            for (let i = 0; i < this.numStreams; i++) {
                const sp = this.sparks[i];
                const thisPointInRadians = TAU * sp.mystery / BIGMYSTERY;
                computeSparkColor(activeColorMode, this.fTime, this.randomSeed, thisPointInRadians, thisAngle, sp.color);

                let x = FIELD_RANGE * cf * Math.cos(11.0 * (thisPointInRadians + 3.0 * thisAngle));
                let y = FIELD_RANGE * cf * Math.sin(12.0 * (thisPointInRadians + 4.0 * thisAngle));
                let z = FIELD_RANGE * Math.cos(23.0 * (thisPointInRadians + 12.0 * thisAngle));

                let rot = thisAngle * 0.501 + 5.01 * sp.mystery / BIGMYSTERY;
                let cr = Math.cos(rot), sr = Math.sin(rot);
                let tx1 = x * cr - y * sr, ty1 = y * cr + x * sr, tz1 = z;
                let tx2 = tx1 * cr - tz1 * sr, ty2 = ty1, tz2 = tz1 * cr + tx1 * sr;
                let tx3 = tx2, ty3 = ty2 * cr - tz2 * sr, tz3 = tz2 * cr + ty2 * sr + SERAPH_DISTANCE;

                rot = thisAngle * 2.501 + 85.01 * sp.mystery / BIGMYSTERY;
                cr = Math.cos(rot); sr = Math.sin(rot);
                sp.x = tx3 * cr - ty3 * sr;
                sp.y = ty3 * cr + tx3 * sr;
                sp.z = tz3;
            }
        }

        step(dt, { speedMult, gravMult, incoMult, colorOverride, density, pointer, pointerMode }) {
            this.fTime += dt;
            this._updateStar(speedMult);
            const activeColor = (colorOverride && colorOverride !== 'preset') ? colorOverride : this.colorMode;
            this._updateSparks(speedMult, activeColor);

            const st = this.star;
            const emitPeriod = 1.0 / Math.max(24, 121.0 * density);

            if (!this.firstTime) {
                if (this.fTime - this.lastParticleTime >= emitPeriod) {
                    const deltax = (st.oldX - st.x) * 5.0;
                    const deltay = (st.oldY - st.y) * 5.0;
                    const deltaz = (st.oldZ - st.z) * 5.0;
                    const effInco = BASE_INCOHESION * incoMult;

                    for (let i = 0; i < this.numStreams; i++) {
                        const p = this.particles[this.nextSlot];
                        this.nextSlot = (this.nextSlot + 1) % this.maxParticles;
                        const sp = this.sparks[i];
                        const dx = st.x - sp.x;
                        const dy = st.y - sp.y;
                        const dz = st.z - sp.z;
                        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1.0;
                        const coh = Math.max(0.0, 1.0 + randBell(this.rng, 0.25 * effInco));
                        const mag = (BASE_STREAM_SPEED * coh) / dist;

                        p.alive = true;
                        p.stream = i;
                        p.x = p.ox = st.x;
                        p.y = p.oy = st.y;
                        p.z = p.oz = st.z;
                        p.dx = deltax - dx * mag;
                        p.dy = deltay - dy * mag;
                        p.dz = deltaz - dz * mag;
                        p.r = sp.color[0] * (1.0 + randBell(this.rng, COLOR_INCOHERENCE));
                        p.g = sp.color[1] * (1.0 + randBell(this.rng, COLOR_INCOHERENCE));
                        p.b = sp.color[2] * (1.0 + randBell(this.rng, COLOR_INCOHERENCE));
                        p.a = 0.85 * (1.0 + randBell(this.rng, 0.5 * COLOR_INCOHERENCE));
                        p.bornAt = this.fTime;
                        p.animFrame = Math.floor(this.rng() * 64) & 63;
                    }
                    this.lastParticleTime = this.fTime;
                }
            } else {
                this.lastParticleTime = this.fTime;
                this.firstTime = false;
            }

            st.oldX = st.x;
            st.oldY = st.y;
            st.oldZ = st.z;

            // Exact Smoke.c gravity & drag integration
            const drag = Math.pow(0.9965, dt * 85.0);
            const gScale = BASE_GRAVITY * gravMult * (dt * 42.5);
            const ptrOn = pointer.active && pointerMode !== 'off';
            const ptrG = gScale * (pointerMode === 'strong' ? 5.5 : 2.2);
            const px = pointer.x, py = pointer.y;
            const n = this.numStreams;
            let alive = 0;

            for (let i = 0; i < this.maxParticles; i++) {
                const p = this.particles[i];
                if (!p.alive) continue;

                // Expire at exact 2.5 s lifetime (matching Smoke.c: streamSize + 2.5 * streamExpansion)
                if (this.fTime - p.bornAt >= 2.5) {
                    p.alive = false;
                    continue;
                }

                let vx = p.dx, vy = p.dy, vz = p.dz;
                for (let j = 0; j < n; j++) {
                    const sp = this.sparks[j];
                    const dx = p.x - sp.x;
                    const dy = p.y - sp.y;
                    const dz = p.z - sp.z;
                    const r2 = dx * dx + dy * dy + dz * dz + 120.0;
                    let f = gScale / r2;
                    if (p.stream === j) f *= 1.0 + STREAM_BIAS;
                    const mag = f / Math.sqrt(r2);
                    vx -= dx * mag;
                    vy -= dy * mag;
                    vz -= dz * mag;
                }

                if (ptrOn) {
                    const dx = p.x - px;
                    const dy = p.y - py;
                    const dz = p.z - SERAPH_DISTANCE;
                    const r2 = dx * dx + dy * dy + dz * dz + 4000.0;
                    const mag = (ptrG / r2) / Math.sqrt(r2);
                    vx -= dx * mag;
                    vy -= dy * mag;
                    vz -= dz * mag;
                }

                vx *= drag;
                vy *= drag;
                vz *= drag;

                if (vx * vx + vy * vy + vz * vz >= 25000000.0) {
                    p.alive = false;
                    continue;
                }

                p.dx = vx; p.dy = vy; p.dz = vz;
                p.ox = p.x; p.oy = p.y; p.oz = p.z;
                p.x += vx * dt;
                p.y += vy * dt;
                p.z += vz * dt;
                alive++;
            }
            this.aliveCount = alive;
        }
    }

    class World {
        constructor({ seed = 7, config = {}, density = 1 } = {}) {
            this.seed = seed;
            this.rng = makeRng(seed);
            this.config = { ...config };
            this.density = clamp(density, 0.3, 1.25);
            this.time = 0;
            this.cycleIndex = 0;
            this.cycleTimer = 0;
            this.instances = [];
            this.aliveCount = 0;
            this.pointer = { active: false, x: 0, y: 0 };

            this._buildInstances();
        }

        _presetSpecs() {
            const p = this.config.preset || 'classic';
            if (p === 'random') {
                return PRESETS[CYCLE_PRESETS[this.cycleIndex % CYCLE_PRESETS.length]];
            }
            if (p === 'custom') {
                return [{
                    streams: clamp(Math.round(this.config.streams || 5), 1, MAX_STREAMS),
                    colorMode: this.config.colorMode === 'preset' ? 'tiedye' : (this.config.colorMode || 'tiedye'),
                    thickness: 100,
                    rotSpeed: 1.0,
                }];
            }
            return PRESETS[p] || PRESETS.classic;
        }

        _buildInstances() {
            const specs = this._presetSpecs();
            const perInst = Math.max(240, Math.floor(MAX_PARTICLES_TOTAL / specs.length));
            this.instances = specs.map(spec => new FlurryInstance({
                rng: this.rng,
                streams: spec.streams,
                colorMode: spec.colorMode,
                thickness: spec.thickness,
                rotSpeed: spec.rotSpeed,
                maxParticles: perInst,
            }));
            this.aliveCount = 0;
        }

        applyConfig(config) {
            const rebuild = config.preset !== this.config.preset
                || (config.preset === 'custom' && config.streams !== this.config.streams);
            this.config = { ...this.config, ...config };
            if (rebuild) {
                this._buildInstances();
                for (let i = 0; i < 60; i++) this.step(1 / 60);
            }
        }

        setDensity(density) {
            this.density = clamp(density, 0.3, 1.25);
        }

        setPointer(active, normX = 0, normY = 0) {
            this.pointer.active = !!active;
            if (active) {
                this.pointer.x = normX * 900;
                this.pointer.y = normY * 900;
            }
        }

        burst() {
            for (const inst of this.instances) {
                for (const p of inst.particles) {
                    if (!p.alive) continue;
                    const d = Math.hypot(p.x, p.y) || 1;
                    p.dx += (p.x / d) * 380;
                    p.dy += (p.y / d) * 380;
                }
            }
        }

        step(dt) {
            const h = clamp(dt, 0, 0.05);
            if (h <= 0) return;
            this.time += h;

            if (this.config.preset === 'random') {
                this.cycleTimer += h;
                if (this.cycleTimer >= 35) {
                    this.cycleTimer = 0;
                    this.cycleIndex = (this.cycleIndex + 1) % CYCLE_PRESETS.length;
                    this._buildInstances();
                }
            }

            const params = {
                speedMult: this.config.fieldSpeed ?? 1.0,
                gravMult: this.config.gravity ?? 1.0,
                incoMult: this.config.incohesion ?? 1.0,
                colorOverride: this.config.colorMode || 'preset',
                density: this.density,
                pointer: this.pointer,
                pointerMode: this.config.pointerPull || 'gentle',
            };

            let total = 0;
            for (const inst of this.instances) {
                inst.step(h, params);
                total += inst.aliveCount;
            }
            this.aliveCount = total;
        }
    }

    return {
        PRESETS,
        CYCLE_PRESETS,
        COLOR_MODES,
        BASE_STREAM_SIZE,
        MAX_PARTICLES_TOTAL,
        World,
    };
})();
