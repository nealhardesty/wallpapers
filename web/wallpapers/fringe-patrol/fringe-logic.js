// ============================================================================
// Fringe Patrol — faithful 1991 Lunatic Fringe simulation (SPEC §10.61).
//
// Captures Ben Haller's original More After Dark (1991) mechanics:
//   - Toroidal deep-space arena with Your Base (spoked wheel station where
//     hovering refuels, repairs and recharges) and an Enemy Base (jagged
//     asteroid fortress that launches raiders and explodes in a shockwave).
//   - Pushable cratered asteroids ("Rocko and Pebbles") accelerated by shots.
//   - Authentic 1991 Bestiary: MultiBlaster, Puffer (trailing smoke clouds),
//     Hammerhead (spiked wrecking-ball rammer), Slicer (fast trident hunter),
//     and Sludger ("cosmic chicken" laying glowing purple orb mines).
//   - Authentic Condition, Fuel Level, 5-system Damage Control (Engines,
//     Turn Jets, Guns, Scanner, Radar), Spare Parts, Lives, glossy 3D red
//     upgradable shots, and Yummies (+Blue Parts, +Red Fuel, +Green Repair,
//     Invulnerability Shield, Double-Chevron Turbo, 2x Score Multiplier).
// ============================================================================

const FringeLogic = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const STEP_DT = 1 / 60;
    const WORLD_SIZE = 3200;
    const PALETTE_ORDER = ['classic', 'crt', 'phosphor'];
    const HUD_ORDER = ['adaptive', 'minimal', 'full', 'off'];

    const DIFFICULTY = {
        chill: { enemyMult: 0.72, fireMult: 0.72, speedMult: 0.85, podChance: 0.48 },
        normal: { enemyMult: 1.0, fireMult: 1.0, speedMult: 1.0, podChance: 0.36 },
        intense: { enemyMult: 1.35, fireMult: 1.32, speedMult: 1.15, podChance: 0.30 },
    };

    const ENEMY_META = {
        multiblaster: { name: 'MultiBlaster', hp: 4, radius: 22, points: 350, speed: 98 },
        puffer: { name: 'Puffer', hp: 3, radius: 21, points: 250, speed: 155 },
        hammerhead: { name: 'Hammerhead', hp: 4, radius: 22, points: 300, speed: 225 },
        slicer: { name: 'Slicer', hp: 3, radius: 20, points: 400, speed: 255 },
        sludger: { name: 'Sludger', hp: 3, radius: 22, points: 200, speed: 125 },
    };

    const YUMMY_TYPES = ['parts', 'fuel', 'repair', 'shield', 'turbo', 'double', 'weapon'];

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

    function wrap(v, size = WORLD_SIZE) {
        const r = v % size;
        return r < 0 ? r + size : r;
    }

    function delta(from, to, size = WORLD_SIZE) {
        let d = to - from;
        const half = size * 0.5;
        if (d > half) d -= size;
        else if (d < -half) d += size;
        return d;
    }

    function wrapAngle(a) {
        let r = (a + Math.PI) % TAU;
        if (r < 0) r += TAU;
        return r - Math.PI;
    }

    function makeRng(seed) {
        let s = (seed >>> 0) || 1;
        return () => {
            s = (s + 0x6D2B79F5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function emptyRecords() {
        return { bestScore: 0, bestWave: 0, totalDestroyed: 0, runs: 0 };
    }

    function normalizeRecords(raw) {
        const base = emptyRecords();
        if (!raw || typeof raw !== 'object') return base;
        return {
            bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
            bestWave: Math.max(0, Math.floor(Number(raw.bestWave) || 0)),
            totalDestroyed: Math.max(0, Math.floor(Number(raw.totalDestroyed) || 0)),
            runs: Math.max(0, Math.floor(Number(raw.runs) || 0)),
        };
    }

    function mergeRunRecord(rec, run) {
        const r = normalizeRecords(rec);
        const next = {
            bestScore: Math.max(r.bestScore, Math.floor(run.score || 0)),
            bestWave: Math.max(r.bestWave, Math.floor(run.wave || 0)),
            totalDestroyed: r.totalDestroyed + Math.floor(run.destroyed || 0),
            runs: r.runs + 1,
        };
        const changed = next.bestScore !== r.bestScore || next.bestWave !== r.bestWave
            || next.totalDestroyed !== r.totalDestroyed || next.runs !== r.runs;
        return { records: next, changed };
    }

    function formatRecordsStatus(raw) {
        const r = normalizeRecords(raw);
        if (!r.bestScore && !r.runs) return 'No runs recorded yet — take over or watch a patrol';
        return `Best score ${r.bestScore.toLocaleString()} · Level ${r.bestWave} · ${r.totalDestroyed.toLocaleString()} aliens blasted`;
    }

    class World {
        constructor({ seed = 7, config = {}, density = 1 } = {}) {
            this.rng = makeRng(seed);
            this.size = WORLD_SIZE;
            this.config = { ...config };
            this.density = clamp(density, 0.35, 1.25);
            this.time = 0;

            this.manual = false;
            this.manualInput = {
                mode: 'smart',
                x: 0, y: 0,
                turn: 0, thrust: false,
                fire: false,
                turbo: false,
            };

            this.score = 0;
            this.wave = 1;
            this.lives = 3;
            this.destroyed = 0;
            this.doubleTimer = 0;
            this.waveBanner = 0;
            this.respawnTimer = 0;
            this.summaryCard = null;
            this.shake = 0;
            this.recordsQueue = [];

            this.homeBase = { x: this.size * 0.5, y: this.size * 0.5, radius: 46, angle: 0 };
            this.enemyBase = null;
            this.ship = null;
            this.enemies = [];
            this.asteroids = [];
            this.bullets = [];
            this.enemyBullets = [];
            this.mines = [];
            this.pods = [];
            this.smokePuffs = [];
            this.vfx = [];
            this.stars = [];

            this.camX = this.homeBase.x;
            this.camY = this.homeBase.y;
            this._buildStars();
            this._spawnShip();
            this._spawnAsteroids();
            this._spawnWave(1);
        }

        _buildStars() {
            this.stars.length = 0;
            const n = Math.round(210 * this.density);
            const tints = ['#ffffff', '#dce8ff', '#ffe29c', '#ff9e9e', '#8ce0ff', '#c2a6ff'];
            for (let i = 0; i < n; i++) {
                this.stars.push({
                    x: this.rng() * this.size,
                    y: this.rng() * this.size,
                    depth: this.rng() < 0.55 ? 0.32 : this.rng() < 0.85 ? 0.62 : 0.95,
                    size: this.rng() < 0.78 ? 1.5 : 2.2,
                    tint: tints[Math.floor(this.rng() * tints.length)],
                });
            }
        }

        _spawnAsteroids() {
            this.asteroids.length = 0;
            const n = Math.round(14 * Math.max(0.6, this.density));
            for (let i = 0; i < n; i++) {
                const big = this.rng() < 0.52; // Rocko (big) vs Pebbles (small)
                const a = this.rng() * TAU;
                const dist = 260 + this.rng() * 1100;
                const spd = 20 + this.rng() * 55;
                const dir = this.rng() * TAU;
                this.asteroids.push({
                    x: wrap(this.homeBase.x + Math.cos(a) * dist, this.size),
                    y: wrap(this.homeBase.y + Math.sin(a) * dist, this.size),
                    vx: Math.cos(dir) * spd,
                    vy: Math.sin(dir) * spd,
                    radius: big ? 28 : 15,
                    big,
                    angle: this.rng() * TAU,
                    spin: (this.rng() - 0.5) * 1.1,
                });
            }
        }

        setDensity(density) {
            this.density = clamp(density, 0.35, 1.25);
            this._buildStars();
        }

        setManual(on) {
            this.manual = !!on;
            if (!this.manual) {
                this.manualInput.x = 0;
                this.manualInput.y = 0;
                this.manualInput.turn = 0;
                this.manualInput.thrust = false;
                this.manualInput.fire = false;
                this.manualInput.turbo = false;
            }
        }

        setManualInput(inp) {
            Object.assign(this.manualInput, inp);
        }

        _spawnShip() {
            this.ship = {
                x: this.homeBase.x,
                y: this.homeBase.y,
                vx: 0, vy: 0,
                angle: -Math.PI * 0.5,
                radius: 18,
                alive: true,
                condition: 100, // 4 orb lights
                fuel: 100,      // Green / Yellow / Red gauge
                spareParts: 100, // Royal blue bar (auto-repairs systems at base!)
                // Exact 5 Damage Control rows from 1991 Lunatic Fringe!
                systems: {
                    engines: 100,
                    turnJets: 100,
                    guns: 100,
                    scanner: 100,
                    radar: 100,
                },
                shotTier: 1, // 1 = small orange orb, 2 = medium red-orange orb, 3 = big glossy crimson orb!
                weaponTimer: 0,
                shieldCharges: 1,
                turboCharges: 1,
                invuln: 2.2,
                turboTimer: 0,
                fireCd: 0,
                hyperCd: 0,
                thrusting: false,
                docked: true,
            };
            this.camX = this.ship.x;
            this.camY = this.ship.y;
        }

        resetGame() {
            this.score = 0;
            this.wave = 1;
            this.lives = 3;
            this.destroyed = 0;
            this.doubleTimer = 0;
            this.respawnTimer = 0;
            this.summaryCard = null;
            this.enemies.length = 0;
            this.bullets.length = 0;
            this.enemyBullets.length = 0;
            this.mines.length = 0;
            this.pods.length = 0;
            this.smokePuffs.length = 0;
            this.vfx.length = 0;
            this._spawnShip();
            this._spawnAsteroids();
            this._spawnWave(1);
        }

        triggerHyperJump() {
            const s = this.ship;
            if (!s || !s.alive || s.hyperCd > 0) return false;
            // Activate Invulnerability shield if charges remain, or short emergency hyper-jump!
            if (s.shieldCharges > 0) {
                s.shieldCharges--;
                s.invuln = Math.max(s.invuln, 6.5);
                s.hyperCd = 3.5;
                this._burst(s.x, s.y, '#7bf0ff', 18, 210);
                return true;
            }
            this._burst(s.x, s.y, '#7bf0ff', 16, 200);
            s.x = wrap(s.x + (this.rng() - 0.5) * 850, this.size);
            s.y = wrap(s.y + (this.rng() - 0.5) * 850, this.size);
            s.vx *= 0.25;
            s.vy *= 0.25;
            s.invuln = Math.max(s.invuln, 1.5);
            s.hyperCd = 4.5;
            this._burst(s.x, s.y, '#ffe694', 16, 180);
            return true;
        }

        _diff() {
            return DIFFICULTY[this.config.difficulty || 'normal'] || DIFFICULTY.normal;
        }

        _spawnEnemy(kind, x = null, y = null) {
            const meta = ENEMY_META[kind] || ENEMY_META.sludger;
            const d = this._diff();
            let ex = x, ey = y;
            if (ex === null || ey === null) {
                const a = this.rng() * TAU;
                const dist = 420 + this.rng() * 580;
                const refX = this.ship ? this.ship.x : this.homeBase.x;
                const refY = this.ship ? this.ship.y : this.homeBase.y;
                ex = wrap(refX + Math.cos(a) * dist, this.size);
                ey = wrap(refY + Math.sin(a) * dist, this.size);
            }
            const ang = this.rng() * TAU;
            const spd = meta.speed * d.speedMult * (0.88 + this.rng() * 0.25);
            this.enemies.push({
                kind,
                x: ex, y: ey,
                vx: Math.cos(ang) * spd * 0.55,
                vy: Math.sin(ang) * spd * 0.55,
                angle: ang,
                hp: meta.hp + Math.floor((this.wave - 1) / 3),
                maxHp: meta.hp + Math.floor((this.wave - 1) / 3),
                radius: meta.radius,
                points: meta.points,
                speed: spd,
                fireCd: 1.0 + this.rng() * 2.0,
                smokeAcc: this.rng() * 0.4,
                anim: this.rng() * TAU,
                hitFlash: 0,
            });
        }

        _spawnWave(waveNum) {
            this.wave = waveNum;
            this.waveBanner = 2.4;
            const d = this._diff();
            const count = Math.round((6 + Math.min(12, waveNum * 2)) * d.enemyMult * Math.max(0.65, this.density));
            const pool = ['sludger', 'puffer', 'hammerhead'];
            if (waveNum >= 2) pool.push('multiblaster', 'slicer');
            else pool.push('multiblaster');

            for (let i = 0; i < count; i++) {
                this._spawnEnemy(pool[Math.floor(this.rng() * pool.length)]);
            }

            // Spawn a massive rocky Enemy Base opposite Your Base on every wave!
            const ba = this.rng() * TAU;
            const bdist = 780 + this.rng() * 480;
            this.enemyBase = {
                x: wrap(this.homeBase.x + Math.cos(ba) * bdist, this.size),
                y: wrap(this.homeBase.y + Math.sin(ba) * bdist, this.size),
                radius: 56,
                hp: 16 + waveNum * 5,
                maxHp: 16 + waveNum * 5,
                spawnCd: 5.5,
                hitFlash: 0,
                angle: this.rng() * TAU,
            };

            // Drift 3 helpful Yummies into the sector
            this._spawnPod(null, null, 'weapon');
            this._spawnPod(null, null, 'repair');
            this._spawnPod(null, null, 'fuel');
        }

        _spawnPod(x = null, y = null, forcedKind = null) {
            if (this.pods.length >= 12) return;
            const kind = forcedKind || YUMMY_TYPES[Math.floor(this.rng() * YUMMY_TYPES.length)];
            let px = x, py = y;
            if (px === null || py === null) {
                const a = this.rng() * TAU;
                const dist = 220 + this.rng() * 460;
                px = wrap((this.ship?.x ?? this.homeBase.x) + Math.cos(a) * dist, this.size);
                py = wrap((this.ship?.y ?? this.homeBase.y) + Math.sin(a) * dist, this.size);
            }
            this.pods.push({
                kind,
                x: px, y: py,
                vx: (this.rng() - 0.5) * 26,
                vy: (this.rng() - 0.5) * 26,
                radius: 14,
                age: 0,
                life: 28,
            });
        }

        _burst(x, y, color, count, speed) {
            const n = Math.max(4, Math.round(count * this.density));
            for (let i = 0; i < n; i++) {
                if (this.vfx.length >= 260) this.vfx.shift();
                const a = this.rng() * TAU;
                const spd = speed * (0.25 + this.rng() * 0.85);
                this.vfx.push({
                    x, y,
                    vx: Math.cos(a) * spd,
                    vy: Math.sin(a) * spd,
                    color,
                    size: 2 + this.rng() * 3.5,
                    age: 0,
                    life: 0.35 + this.rng() * 0.5,
                });
            }
        }

        _addScore(pts) {
            this.score += this.doubleTimer > 0 ? pts * 2 : pts;
        }

        _firePlayerWeapon() {
            const s = this.ship;
            if (!s || !s.alive || s.fireCd > 0) return;
            const gHealth = s.systems.guns / 100;
            if (gHealth < 0.45 && this.rng() < 0.25) {
                s.fireCd = 0.22;
                return;
            }
            s.fireCd = (s.shotTier >= 3 ? 0.14 : 0.17) * (1 + (1 - gHealth) * 0.65);

            const speed = 640 + s.shotTier * 50;
            const dmg = s.shotTier; // Bigger glossy red spheres hit harder!
            const rad = s.shotTier === 1 ? 4.5 : s.shotTier === 2 ? 6.5 : 8.5;
            const spawnOrb = angOff => {
                if (this.bullets.length >= 80) this.bullets.shift();
                const a = s.angle + angOff;
                this.bullets.push({
                    x: wrap(s.x + Math.cos(a) * 19, this.size),
                    y: wrap(s.y + Math.sin(a) * 19, this.size),
                    vx: s.vx * 0.3 + Math.cos(a) * speed,
                    vy: s.vy * 0.3 + Math.sin(a) * speed,
                    tier: s.shotTier,
                    dmg,
                    radius: rad,
                    age: 0,
                    life: 1.15,
                });
            };
            spawnOrb(0);
            if (s.shotTier >= 3) {
                spawnOrb(-0.11);
                spawnOrb(0.11);
            }
        }

        _damageShip(amount) {
            const s = this.ship;
            if (!s || !s.alive || s.invuln > 0) return;
            this.shake = Math.min(14, this.shake + 6.5);
            this._burst(s.x, s.y, '#ff9c4a', 10, 170);

            s.condition = Math.max(0, s.condition - amount * 0.72);
            const sysKeys = ['engines', 'turnJets', 'guns', 'scanner', 'radar'];
            const hitSys = sysKeys[Math.floor(this.rng() * sysKeys.length)];
            s.systems[hitSys] = Math.max(15, s.systems[hitSys] - amount * 0.85);

            if (s.condition <= 0) {
                s.alive = false;
                this._burst(s.x, s.y, '#ffcf5c', 36, 310);
                this._burst(s.x, s.y, '#ff594a', 26, 230);
                this.shake = 16;
                this.lives--;
                if (this.lives <= 0) {
                    this.recordsQueue.push({ score: this.score, wave: this.wave, destroyed: this.destroyed });
                    this.summaryCard = {
                        score: this.score,
                        wave: this.wave,
                        destroyed: this.destroyed,
                        left: 3.0,
                    };
                    this.respawnTimer = 3.0;
                } else {
                    // Relaunch next ship at Your Base after 1.6 s!
                    this.respawnTimer = 1.6;
                }
            }
        }

        _collectPod(pod) {
            const s = this.ship;
            if (!s) return;
            this._addScore(100);
            this._burst(pod.x, pod.y, '#7bf2ff', 12, 160);
            if (pod.kind === 'parts') {
                s.spareParts = Math.min(100, s.spareParts + 50);
            } else if (pod.kind === 'fuel') {
                s.fuel = 100;
            } else if (pod.kind === 'repair') {
                s.condition = Math.min(100, s.condition + 45);
                s.systems.engines = 100;
                s.systems.turnJets = 100;
                s.systems.guns = 100;
                s.systems.scanner = 100;
                s.systems.radar = 100;
            } else if (pod.kind === 'shield') {
                s.shieldCharges = Math.min(3, s.shieldCharges + 1);
                s.invuln = Math.max(s.invuln, 5.5);
            } else if (pod.kind === 'turbo') {
                s.turboCharges = Math.min(3, s.turboCharges + 1);
                s.turboTimer = 11;
            } else if (pod.kind === 'double') {
                this.doubleTimer = 18;
            } else if (pod.kind === 'weapon') {
                s.shotTier = Math.min(3, s.shotTier + 1);
                s.weaponTimer = 22;
            }
        }

        _runAutopilot(h) {
            const s = this.ship;
            if (!s || !s.alive) return;

            // Return to Your Base if fuel or condition is low!
            if (s.fuel < 28 || s.condition < 42) {
                const dx = delta(s.x, this.homeBase.x, this.size);
                const dy = delta(s.y, this.homeBase.y, this.size);
                const d = Math.hypot(dx, dy);
                if (d > 24) {
                    const ang = Math.atan2(dy, dx);
                    const diff = wrapAngle(ang - s.angle);
                    s.angle = wrapAngle(s.angle + clamp(diff, -5.2 * h, 5.2 * h));
                    s.thrusting = true;
                    s.vx += Math.cos(s.angle) * 400 * h;
                    s.vy += Math.sin(s.angle) * 400 * h;
                } else {
                    s.thrusting = false;
                }
                return;
            }

            let targetPod = null;
            let bestPodD = 360;
            for (const pod of this.pods) {
                const d = Math.hypot(delta(s.x, pod.x, this.size), delta(s.y, pod.y, this.size));
                if (d < bestPodD) { bestPodD = d; targetPod = pod; }
            }

            let nearest = null;
            let bestD = Infinity;
            let evadeX = 0, evadeY = 0;

            for (const e of this.enemies) {
                const dx = delta(s.x, e.x, this.size);
                const dy = delta(s.y, e.y, this.size);
                const d = Math.hypot(dx, dy) || 1;
                if (d < bestD) { bestD = d; nearest = e; }
                const dangerR = (e.kind === 'hammerhead' || e.kind === 'slicer') ? 210 : 145;
                if (d < dangerR) {
                    const push = (dangerR - d) / dangerR;
                    evadeX -= (dx / d) * push * 2.2;
                    evadeY -= (dy / d) * push * 2.2;
                }
            }
            if (!nearest && this.enemyBase) {
                const dx = delta(s.x, this.enemyBase.x, this.size);
                const dy = delta(s.y, this.enemyBase.y, this.size);
                bestD = Math.hypot(dx, dy) || 1;
                nearest = { x: this.enemyBase.x, y: this.enemyBase.y, vx: 0, vy: 0 };
            }

            for (const a of this.asteroids) {
                const dx = delta(s.x, a.x, this.size);
                const dy = delta(s.y, a.y, this.size);
                const d = Math.hypot(dx, dy) || 1;
                if (d < a.radius + 95) {
                    evadeX -= (dx / d) * 2.1;
                    evadeY -= (dy / d) * 2.1;
                }
            }
            for (const m of this.mines) {
                const dx = delta(s.x, m.x, this.size);
                const dy = delta(s.y, m.y, this.size);
                const d = Math.hypot(dx, dy) || 1;
                if (d < 120) {
                    evadeX -= (dx / d) * 2.4;
                    evadeY -= (dy / d) * 2.4;
                }
            }

            let desireAngle = s.angle;
            let thrust = false;
            let fire = false;

            if (Math.hypot(evadeX, evadeY) > 0.7) {
                desireAngle = Math.atan2(evadeY, evadeX);
                thrust = true;
            } else if (targetPod) {
                desireAngle = Math.atan2(delta(s.y, targetPod.y, this.size), delta(s.x, targetPod.x, this.size));
                thrust = true;
            } else if (nearest) {
                const dx = delta(s.x, nearest.x, this.size);
                const dy = delta(s.y, nearest.y, this.size);
                const leadT = clamp(bestD / 650, 0, 0.5);
                desireAngle = Math.atan2(dy + nearest.vy * leadT, dx + nearest.vx * leadT);
                thrust = bestD > 250;
                if (bestD < 540 && Math.abs(wrapAngle(desireAngle - s.angle)) < 0.24) fire = true;
            }

            const turnHealth = 0.55 + 0.45 * (s.systems.turnJets / 100);
            const diff = wrapAngle(desireAngle - s.angle);
            s.angle = wrapAngle(s.angle + clamp(diff, -5.5 * turnHealth * h, 5.5 * turnHealth * h));
            s.thrusting = thrust && s.fuel > 0;
            if (s.thrusting) {
                const eHealth = 0.55 + 0.45 * (s.systems.engines / 100);
                const accel = 430 * eHealth * (s.turboTimer > 0 ? 1.45 : 1.0);
                s.vx += Math.cos(s.angle) * accel * h;
                s.vy += Math.sin(s.angle) * accel * h;
            }
            if (fire) this._firePlayerWeapon();
        }

        _runManualShip(h) {
            const s = this.ship;
            if (!s || !s.alive) return;
            const inp = this.manualInput;
            const eHealth = 0.55 + 0.45 * (s.systems.engines / 100);
            const tHealth = 0.55 + 0.45 * (s.systems.turnJets / 100);
            const turboMult = (inp.turbo || s.turboTimer > 0) ? 1.48 : 1.0;
            const accel = 520 * eHealth * turboMult;

            if (inp.mode === 'classic') {
                s.angle = wrapAngle(s.angle + inp.turn * 5.0 * tHealth * h);
                s.thrusting = !!inp.thrust && s.fuel > 0;
                if (s.thrusting) {
                    s.vx += Math.cos(s.angle) * accel * h;
                    s.vy += Math.sin(s.angle) * accel * h;
                }
            } else {
                const mag = Math.hypot(inp.x, inp.y);
                if (mag > 0.06 && s.fuel > 0) {
                    const targetAng = Math.atan2(inp.y, inp.x);
                    const diff = wrapAngle(targetAng - s.angle);
                    s.angle = wrapAngle(s.angle + clamp(diff, -9.5 * tHealth * h, 9.5 * tHealth * h));
                    const throttle = Math.min(1, mag);
                    s.vx += (inp.x / mag) * accel * throttle * h;
                    s.vy += (inp.y / mag) * accel * throttle * h;
                    s.thrusting = true;
                } else {
                    s.thrusting = false;
                }
            }
            if (inp.fire) this._firePlayerWeapon();
        }

        step(dt = STEP_DT) {
            const h = clamp(dt, 0, 0.05);
            if (h <= 0) return;
            this.time += h;
            this.homeBase.angle += h * 0.28;
            if (this.waveBanner > 0) this.waveBanner = Math.max(0, this.waveBanner - h);
            if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - h);
            if (this.shake > 0) this.shake = Math.max(0, this.shake - h * 26);

            if (this.respawnTimer > 0) {
                this.respawnTimer -= h;
                if (this.summaryCard) this.summaryCard.left = Math.max(0, this.respawnTimer);
                if (this.respawnTimer <= 0) {
                    if (this.lives <= 0) this.resetGame();
                    else this._spawnShip();
                    return;
                }
            }

            const s = this.ship;
            if (s && s.alive) {
                if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - h);
                if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - h);
                if (s.hyperCd > 0) s.hyperCd = Math.max(0, s.hyperCd - h);
                if (s.turboTimer > 0) s.turboTimer = Math.max(0, s.turboTimer - h);
                if (s.weaponTimer > 0) {
                    s.weaponTimer -= h;
                    if (s.weaponTimer <= 0 && s.shotTier > 1) s.shotTier = 1;
                }

                // Docking over Your Base refuels & repairs using Spare Parts!
                const distBase = Math.hypot(delta(s.x, this.homeBase.x, this.size), delta(s.y, this.homeBase.y, this.size));
                s.docked = distBase < this.homeBase.radius + 14;
                if (s.docked) {
                    s.fuel = Math.min(100, s.fuel + h * 36);
                    s.condition = Math.min(100, s.condition + h * 22);
                    if (s.spareParts > 0) {
                        for (const k of ['engines', 'turnJets', 'guns', 'scanner', 'radar']) {
                            if (s.systems[k] < 100) {
                                const fix = Math.min(100 - s.systems[k], h * 30);
                                s.systems[k] += fix;
                                s.spareParts = Math.max(0, s.spareParts - fix * 0.25);
                            }
                        }
                    }
                } else if (s.thrusting) {
                    // Gentle authentic fuel burn (never leaves you stranded: trickle-recharges below 12%)
                    s.fuel = Math.max(8, s.fuel - h * ((this.manualInput.turbo || s.turboTimer > 0) ? 2.4 : 1.1));
                }

                if (this.manual) this._runManualShip(h);
                else this._runAutopilot(h);

                const drag = Math.pow(0.974, h * 60);
                s.vx *= drag;
                s.vy *= drag;
                const maxSpd = 350 * (0.65 + 0.35 * (s.systems.engines / 100)) * ((this.manualInput.turbo || s.turboTimer > 0) ? 1.45 : 1.0);
                const spd = Math.hypot(s.vx, s.vy);
                if (spd > maxSpd) { s.vx *= maxSpd / spd; s.vy *= maxSpd / spd; }
                s.x = wrap(s.x + s.vx * h, this.size);
                s.y = wrap(s.y + s.vy * h, this.size);

                this.camX = wrap(this.camX + delta(this.camX, s.x, this.size) * Math.min(1, h * 9), this.size);
                this.camY = wrap(this.camY + delta(this.camY, s.y, this.size) * Math.min(1, h * 9), this.size);
            }

            // Update pushable cratered asteroids ("Rocko & Pebbles")
            for (const a of this.asteroids) {
                a.x = wrap(a.x + a.vx * h, this.size);
                a.y = wrap(a.y + a.vy * h, this.size);
                a.angle += a.spin * h;
                // Gentle speed cap
                const aspd = Math.hypot(a.vx, a.vy);
                if (aspd > 520) { a.vx *= 520 / aspd; a.vy *= 520 / aspd; }
                if (s && s.alive) {
                    const dx = delta(a.x, s.x, this.size);
                    const dy = delta(a.y, s.y, this.size);
                    const d = Math.hypot(dx, dy) || 1;
                    if (d < a.radius + s.radius) {
                        this._damageShip(a.big ? 24 : 14);
                        s.vx += (dx / d) * 180;
                        s.vy += (dy / d) * 180;
                    }
                }
            }

            // Update player shots (and accelerate hit asteroids per Galactic Ordinance 729.881-ZT13!)
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                const b = this.bullets[i];
                b.age += h;
                if (b.age >= b.life) { this.bullets.splice(i, 1); continue; }
                b.x = wrap(b.x + b.vx * h, this.size);
                b.y = wrap(b.y + b.vy * h, this.size);

                let hitAst = false;
                for (const a of this.asteroids) {
                    if (Math.hypot(delta(a.x, b.x, this.size), delta(a.y, b.y, this.size)) < a.radius + b.radius) {
                        const push = a.big ? 0.16 : 0.34;
                        a.vx += b.vx * push;
                        a.vy += b.vy * push;
                        this._burst(b.x, b.y, '#cfd8e6', 5, 110);
                        this.bullets.splice(i, 1);
                        hitAst = true;
                        break;
                    }
                }
                if (hitAst) continue;

                // Hits on Enemy Base
                if (this.enemyBase && Math.hypot(delta(this.enemyBase.x, b.x, this.size), delta(this.enemyBase.y, b.y, this.size)) < this.enemyBase.radius + b.radius) {
                    this.enemyBase.hp -= b.dmg;
                    this.enemyBase.hitFlash = 1.0;
                    this._burst(b.x, b.y, '#ffae4a', 6, 150);
                    this.bullets.splice(i, 1);
                    if (this.enemyBase.hp <= 0) {
                        this._addScore(2000);
                        this.destroyed++;
                        this.shake = 18;
                        this._burst(this.enemyBase.x, this.enemyBase.y, '#ffdf6b', 42, 340);
                        this._burst(this.enemyBase.x, this.enemyBase.y, '#ff594a', 32, 260);
                        this._spawnPod(this.enemyBase.x - 18, this.enemyBase.y, 'weapon');
                        this._spawnPod(this.enemyBase.x + 18, this.enemyBase.y, 'repair');
                        this._spawnPod(this.enemyBase.x, this.enemyBase.y + 18, 'double');
                        this.enemyBase = null;
                    }
                }
            }

            // Enemy Base spawns reinforcements periodically
            if (this.enemyBase) {
                this.enemyBase.angle += h * 0.14;
                if (this.enemyBase.hitFlash > 0) this.enemyBase.hitFlash = Math.max(0, this.enemyBase.hitFlash - h * 5);
                this.enemyBase.spawnCd -= h * this._diff().fireMult;
                if (this.enemyBase.spawnCd <= 0 && this.enemies.length < 14) {
                    this.enemyBase.spawnCd = 6.5;
                    const kinds = ['hammerhead', 'slicer', 'puffer', 'multiblaster'];
                    this._spawnEnemy(kinds[Math.floor(this.rng() * kinds.length)], this.enemyBase.x, this.enemyBase.y);
                }
            }

            // Update enemy bullets
            for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
                const b = this.enemyBullets[i];
                b.age += h;
                if (b.age >= b.life) { this.enemyBullets.splice(i, 1); continue; }
                b.x = wrap(b.x + b.vx * h, this.size);
                b.y = wrap(b.y + b.vy * h, this.size);
                if (s && s.alive && Math.hypot(delta(s.x, b.x, this.size), delta(s.y, b.y, this.size)) < s.radius + 5) {
                    this.enemyBullets.splice(i, 1);
                    this._damageShip(18);
                }
            }

            // Update glossy purple Sludger mines
            for (let i = this.mines.length - 1; i >= 0; i--) {
                const m = this.mines[i];
                m.age += h;
                if (m.age >= m.life) { this.mines.splice(i, 1); continue; }
                if (s && s.alive && Math.hypot(delta(s.x, m.x, this.size), delta(s.y, m.y, this.size)) < s.radius + 12) {
                    this._burst(m.x, m.y, '#c966ff', 16, 210);
                    this.mines.splice(i, 1);
                    this._damageShip(24);
                    continue;
                }
                for (let j = this.bullets.length - 1; j >= 0; j--) {
                    const b = this.bullets[j];
                    if (Math.hypot(delta(m.x, b.x, this.size), delta(m.y, b.y, this.size)) < 15) {
                        this._burst(m.x, m.y, '#d682ff', 10, 140);
                        this.mines.splice(i, 1);
                        this.bullets.splice(j, 1);
                        this._addScore(50);
                        break;
                    }
                }
            }

            // Update collectible Yummies
            for (let i = this.pods.length - 1; i >= 0; i--) {
                const pod = this.pods[i];
                pod.age += h;
                if (pod.age >= pod.life) { this.pods.splice(i, 1); continue; }
                pod.x = wrap(pod.x + pod.vx * h, this.size);
                pod.y = wrap(pod.y + pod.vy * h, this.size);
                if (s && s.alive && Math.hypot(delta(s.x, pod.x, this.size), delta(s.y, pod.y, this.size)) < s.radius + pod.radius + 8) {
                    this._collectPod(pod);
                    this.pods.splice(i, 1);
                }
            }

            // Update Puffer smoke puffs
            for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
                const sm = this.smokePuffs[i];
                sm.age += h;
                if (sm.age >= sm.life) { this.smokePuffs.splice(i, 1); continue; }
                sm.x = wrap(sm.x + sm.vx * h, this.size);
                sm.y = wrap(sm.y + sm.vy * h, this.size);
                sm.r += 16 * h;
            }

            // Update Bestiary enemies
            const d = this._diff();
            for (let i = this.enemies.length - 1; i >= 0; i--) {
                const e = this.enemies[i];
                e.anim += h * 5.0;
                if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - h * 6);
                const dx = s ? delta(e.x, s.x, this.size) : 0;
                const dy = s ? delta(e.y, s.y, this.size) : 0;
                const dist = Math.hypot(dx, dy) || 1;

                if (e.kind === 'multiblaster') {
                    e.angle += h * 1.4;
                    if (dist > 310) { e.vx += (dx / dist) * 58 * h; e.vy += (dy / dist) * 58 * h; }
                    e.vx *= Math.pow(0.985, h * 60);
                    e.vy *= Math.pow(0.985, h * 60);
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0 && dist < 640 && this.enemyBullets.length < 48) {
                        e.fireCd = 1.7 + this.rng() * 0.8;
                        for (let k = 0; k < 4; k++) {
                            const ba = e.angle + k * (Math.PI * 0.5);
                            this.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ba) * 280, vy: Math.sin(ba) * 280, color: '#ff704a', age: 0, life: 2.3 });
                        }
                    }
                } else if (e.kind === 'puffer') {
                    // Purple smokestack craft that weaves & puffs smoke clouds!
                    const dir = Math.atan2(dy, dx) + Math.sin(e.anim * 0.45) * 0.6;
                    e.vx += (Math.cos(dir) * e.speed - e.vx) * h * 2.0;
                    e.vy += (Math.sin(dir) * e.speed - e.vy) * h * 2.0;
                    e.angle = Math.atan2(e.vy, e.vx);
                    e.smokeAcc += h * 4.5 * this.density;
                    if (e.smokeAcc >= 1) {
                        e.smokeAcc -= 1;
                        if (this.smokePuffs.length >= 90) this.smokePuffs.shift();
                        this.smokePuffs.push({ x: e.x, y: e.y, vx: -e.vx * 0.25, vy: -e.vy * 0.25, r: 8, age: 0, life: 1.5 });
                    }
                } else if (e.kind === 'hammerhead') {
                    const dir = Math.atan2(dy, dx);
                    e.vx += (Math.cos(dir) * e.speed - e.vx) * h * 2.4;
                    e.vy += (Math.sin(dir) * e.speed - e.vy) * h * 2.4;
                    e.angle = dir;
                } else if (e.kind === 'slicer') {
                    // Blistering fast trident hunter!
                    const dir = Math.atan2(dy, dx) + Math.cos(e.anim * 0.8) * 0.25;
                    e.vx += (Math.cos(dir) * e.speed - e.vx) * h * 3.1;
                    e.vy += (Math.sin(dir) * e.speed - e.vy) * h * 3.1;
                    e.angle = Math.atan2(e.vy, e.vx);
                } else {
                    // Sludger ("cosmic chicken"): dumb purple cluster laying glowing purple orb mines!
                    const weave = Math.sin(e.anim * 0.4) * 1.2;
                    const dir = Math.atan2(dy, dx) + weave;
                    e.vx += (Math.cos(dir) * e.speed - e.vx) * h * 1.5;
                    e.vy += (Math.sin(dir) * e.speed - e.vy) * h * 1.5;
                    e.angle += h * 0.6;
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0 && this.mines.length < 18) {
                        e.fireCd = 3.0 + this.rng() * 1.8;
                        this.mines.push({ x: e.x, y: e.y, age: 0, life: 14 });
                    }
                }

                e.x = wrap(e.x + e.vx * h, this.size);
                e.y = wrap(e.y + e.vy * h, this.size);

                // High-speed pushable asteroids can smash enemies!
                for (const a of this.asteroids) {
                    const aspd = Math.hypot(a.vx, a.vy);
                    if (aspd > 170 && Math.hypot(delta(e.x, a.x, this.size), delta(e.y, a.y, this.size)) < a.radius + e.radius) {
                        e.hp -= 3;
                        e.hitFlash = 1.0;
                    }
                }

                if (s && s.alive && dist < s.radius + e.radius) {
                    this._damageShip(22);
                    e.vx -= (dx / dist) * 180;
                    e.vy -= (dy / dist) * 180;
                }

                for (let j = this.bullets.length - 1; j >= 0; j--) {
                    const b = this.bullets[j];
                    if (Math.hypot(delta(e.x, b.x, this.size), delta(e.y, b.y, this.size)) < e.radius + b.radius + 3) {
                        e.hp -= b.dmg;
                        e.hitFlash = 1.0;
                        this.bullets.splice(j, 1);
                        this._burst(b.x, b.y, '#ffcf6e', 5, 130);
                        break;
                    }
                }

                if (e.hp <= 0) {
                    this._addScore(e.points);
                    this.destroyed++;
                    this._burst(e.x, e.y, e.kind === 'sludger' ? '#c76bff' : '#ffad54', 16, 220);
                    if (this.rng() < d.podChance) this._spawnPod(e.x, e.y, null);
                    this.enemies.splice(i, 1);
                }
            }

            if (this.enemies.length === 0 && !this.enemyBase && s && s.alive) {
                this._spawnWave(this.wave + 1);
            }

            for (let i = this.vfx.length - 1; i >= 0; i--) {
                const p = this.vfx[i];
                p.age += h;
                if (p.age >= p.life) { this.vfx.splice(i, 1); continue; }
                p.x = wrap(p.x + p.vx * h, this.size);
                p.y = wrap(p.y + p.vy * h, this.size);
                p.vx *= 0.96;
                p.vy *= 0.96;
            }
        }
    }

    return {
        STEP_DT,
        WORLD_SIZE,
        PALETTE_ORDER,
        HUD_ORDER,
        ENEMY_META,
        YUMMY_TYPES,
        wrap,
        delta,
        emptyRecords,
        normalizeRecords,
        mergeRunRecord,
        formatRecordsStatus,
        World,
    };
})();
