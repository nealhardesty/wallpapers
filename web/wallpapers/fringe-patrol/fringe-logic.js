// ============================================================================
// Fringe Patrol — pure deterministic arcade simulation (SPEC §10.61).
//
// Faithful tribute to Ben Haller's 1991 More After Dark classic "Lunatic Fringe":
//   - Open toroidal space sector with corner radar.
//   - 5-system ship damage model: Shields, Weapons, Thrusters, Radar, Hull.
//   - Whimsical alien roster: Cosmic Chicken, Puffer (inflates when hit!),
//     HammerHead, MultiBlaster, Seeker Eye, Mine Layer & Mothership.
//   - Collectible weapon/system pods: Spread, Rapid, Laser, Shield, Turbo, Repair.
//   - Agile autopilot AI by default; instant takeover via touch, mouse, or keys.
// ============================================================================

const FringeLogic = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const STEP_DT = 1 / 60;
    const WORLD_SIZE = 3000;
    const PALETTE_ORDER = ['classic', 'crt', 'phosphor'];
    const HUD_ORDER = ['adaptive', 'minimal', 'full', 'off'];

    const DIFFICULTY = {
        chill: { enemyMult: 0.72, fireMult: 0.72, speedMult: 0.85, podChance: 0.42 },
        normal: { enemyMult: 1.0, fireMult: 1.0, speedMult: 1.0, podChance: 0.32 },
        intense: { enemyMult: 1.35, fireMult: 1.32, speedMult: 1.16, podChance: 0.28 },
    };

    const ENEMY_META = {
        chicken: { name: 'Cosmic Chicken', hp: 2, radius: 22, points: 150, speed: 185 },
        puffer: { name: 'Puffer', hp: 4, radius: 20, points: 200, speed: 115 },
        hammerhead: { name: 'HammerHead', hp: 3, radius: 21, points: 250, speed: 245 },
        multiblaster: { name: 'MultiBlaster', hp: 4, radius: 24, points: 350, speed: 120 },
        eye: { name: 'Seeker Eye', hp: 3, radius: 20, points: 300, speed: 155 },
        minelayer: { name: 'Mine Layer', hp: 5, radius: 26, points: 400, speed: 95 },
        mothership: { name: 'Mothership', hp: 18, radius: 46, points: 1500, speed: 78 },
    };

    const POD_TYPES = ['spread', 'rapid', 'laser', 'shield', 'turbo', 'repair'];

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
        return `Best score ${r.bestScore.toLocaleString()} · Wave ${r.bestWave} · ${r.totalDestroyed.toLocaleString()} aliens blasted`;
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
                x: 0, y: 0,        // smart steering direction
                turn: 0, thrust: false, // classic rotate+thrust
                fire: false,
                turbo: false,
            };

            this.score = 0;
            this.wave = 1;
            this.destroyed = 0;
            this.waveBanner = 0;
            this.respawnTimer = 0;
            this.summaryCard = null;
            this.shake = 0;
            this.recordsQueue = [];

            this.ship = null;
            this.enemies = [];
            this.bullets = [];
            this.enemyBullets = [];
            this.mines = [];
            this.pods = [];
            this.vfx = [];
            this.stars = [];

            this.camX = this.size * 0.5;
            this.camY = this.size * 0.5;
            this._buildStars();
            this._spawnShip();
            this._spawnWave(1);
        }

        _buildStars() {
            this.stars.length = 0;
            const n = Math.round(180 * this.density);
            for (let i = 0; i < n; i++) {
                this.stars.push({
                    x: this.rng() * this.size,
                    y: this.rng() * this.size,
                    depth: this.rng() < 0.55 ? 0.3 : this.rng() < 0.85 ? 0.6 : 0.95,
                    size: this.rng() < 0.7 ? 1.5 : 2.3,
                    tint: this.rng() < 0.2 ? '#9fd0ff' : this.rng() < 0.38 ? '#ffe2a6' : '#ffffff',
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
                x: this.size * 0.5,
                y: this.size * 0.5,
                vx: 0, vy: 0,
                angle: -Math.PI * 0.5,
                radius: 17,
                alive: true,
                // Authentic 5-system ship status (0..100 each)
                systems: {
                    shields: 100,
                    weapons: 100,
                    thrusters: 100,
                    radar: 100,
                    hull: 100,
                },
                weapon: 'standard', // standard | spread | rapid | laser
                weaponTimer: 0,
                invuln: 2.2,
                turboTimer: 0,
                fireCd: 0,
                hyperCd: 0,
                thrusting: false,
            };
            this.camX = this.ship.x;
            this.camY = this.ship.y;
        }

        resetGame() {
            this.score = 0;
            this.wave = 1;
            this.destroyed = 0;
            this.respawnTimer = 0;
            this.summaryCard = null;
            this.enemies.length = 0;
            this.bullets.length = 0;
            this.enemyBullets.length = 0;
            this.mines.length = 0;
            this.pods.length = 0;
            this.vfx.length = 0;
            this._spawnShip();
            this._spawnWave(1);
        }

        triggerHyperJump() {
            const s = this.ship;
            if (!s || !s.alive || s.hyperCd > 0) return false;
            this._burst(s.x, s.y, '#7bf0ff', 18, 220);
            s.x = wrap(s.x + (this.rng() - 0.5) * 900, this.size);
            s.y = wrap(s.y + (this.rng() - 0.5) * 900, this.size);
            s.vx *= 0.25;
            s.vy *= 0.25;
            s.invuln = Math.max(s.invuln, 1.5);
            s.hyperCd = 4.5;
            this._burst(s.x, s.y, '#ffe694', 18, 200);
            return true;
        }

        _diff() {
            return DIFFICULTY[this.config.difficulty || 'normal'] || DIFFICULTY.normal;
        }

        _spawnEnemy(kind, x = null, y = null) {
            const meta = ENEMY_META[kind] || ENEMY_META.chicken;
            const d = this._diff();
            let ex = x, ey = y;
            if (ex === null || ey === null) {
                const a = this.rng() * TAU;
                const dist = 420 + this.rng() * 520;
                const refX = this.ship ? this.ship.x : this.size * 0.5;
                const refY = this.ship ? this.ship.y : this.size * 0.5;
                ex = wrap(refX + Math.cos(a) * dist, this.size);
                ey = wrap(refY + Math.sin(a) * dist, this.size);
            }
            const ang = this.rng() * TAU;
            const spd = meta.speed * d.speedMult * (0.88 + this.rng() * 0.25);
            this.enemies.push({
                kind,
                x: ex, y: ey,
                vx: Math.cos(ang) * spd * 0.6,
                vy: Math.sin(ang) * spd * 0.6,
                angle: ang,
                hp: meta.hp + Math.floor((this.wave - 1) / 4),
                maxHp: meta.hp + Math.floor((this.wave - 1) / 4),
                radius: meta.radius,
                baseRadius: meta.radius,
                points: meta.points,
                speed: spd,
                fireCd: 1.0 + this.rng() * 2.2,
                anim: this.rng() * TAU,
                hitFlash: 0,
                puffScale: 1, // Puffers swell larger each hit!
            });
        }

        _spawnWave(waveNum) {
            this.wave = waveNum;
            this.waveBanner = 2.4;
            const d = this._diff();
            const count = Math.round((6 + Math.min(14, waveNum * 2)) * d.enemyMult * Math.max(0.65, this.density));
            const pool = ['chicken', 'puffer', 'hammerhead'];
            if (waveNum >= 2) pool.push('multiblaster', 'eye');
            if (waveNum >= 3) pool.push('minelayer');

            for (let i = 0; i < count; i++) {
                const kind = pool[Math.floor(this.rng() * pool.length)];
                this._spawnEnemy(kind);
            }
            // Every 3rd wave brings a Mothership boss!
            if (waveNum % 3 === 0) {
                this._spawnEnemy('mothership');
            }
            // Always drift 2 helpful power-up pods into the sector
            for (let i = 0; i < 2; i++) {
                this._spawnPod(null, null, i === 0 ? 'repair' : null);
            }
        }

        _spawnPod(x = null, y = null, forcedKind = null) {
            if (this.pods.length >= 10) return;
            const kind = forcedKind || POD_TYPES[Math.floor(this.rng() * POD_TYPES.length)];
            let px = x, py = y;
            if (px === null || py === null) {
                const a = this.rng() * TAU;
                const dist = 260 + this.rng() * 480;
                px = wrap((this.ship?.x ?? this.size * 0.5) + Math.cos(a) * dist, this.size);
                py = wrap((this.ship?.y ?? this.size * 0.5) + Math.sin(a) * dist, this.size);
            }
            this.pods.push({
                kind,
                x: px, y: py,
                vx: (this.rng() - 0.5) * 32,
                vy: (this.rng() - 0.5) * 32,
                radius: 15,
                age: 0,
                life: 24,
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
                    life: 0.35 + this.rng() * 0.45,
                });
            }
        }

        _firePlayerWeapon() {
            const s = this.ship;
            if (!s || !s.alive || s.fireCd > 0) return;
            // Damaged weapons sputter occasionally & slow cadence (authentic Lunatic Fringe!)
            const wHealth = s.systems.weapons / 100;
            if (wHealth < 0.45 && this.rng() < 0.28) {
                s.fireCd = 0.22;
                return;
            }
            const baseCd = s.weapon === 'rapid' ? 0.11 : s.weapon === 'laser' ? 0.24 : 0.18;
            s.fireCd = baseCd * (1 + (1 - wHealth) * 0.7);

            const speed = s.weapon === 'laser' ? 860 : 620;
            const spawnBolt = (angOff, dmg, color, life, pierce = false) => {
                if (this.bullets.length >= 90) this.bullets.shift();
                const a = s.angle + angOff;
                this.bullets.push({
                    x: wrap(s.x + Math.cos(a) * 18, this.size),
                    y: wrap(s.y + Math.sin(a) * 18, this.size),
                    vx: s.vx * 0.35 + Math.cos(a) * speed,
                    vy: s.vy * 0.35 + Math.sin(a) * speed,
                    angle: a,
                    dmg,
                    color,
                    pierce,
                    age: 0,
                    life,
                });
            };

            if (s.weapon === 'spread') {
                spawnBolt(-0.19, 1, '#ffcf54', 1.15);
                spawnBolt(0, 1, '#fff099', 1.15);
                spawnBolt(0.19, 1, '#ffcf54', 1.15);
            } else if (s.weapon === 'rapid') {
                spawnBolt(-0.04, 1, '#66f0ff', 1.1);
                spawnBolt(0.04, 1, '#66f0ff', 1.1);
            } else if (s.weapon === 'laser') {
                spawnBolt(0, 3, '#ff64d8', 0.95, true);
            } else {
                spawnBolt(0, 1, '#82ff9e', 1.15);
            }
        }

        _damageShip(amount) {
            const s = this.ship;
            if (!s || !s.alive || s.invuln > 0) return;
            this.shake = Math.min(14, this.shake + 7);
            this._burst(s.x, s.y, '#ff9c4a', 10, 180);

            // Shields absorb damage first; overflow damages Hull + a random ship system!
            if (s.systems.shields > 0) {
                const absorbed = Math.min(s.systems.shields, amount);
                s.systems.shields = Math.max(0, s.systems.shields - absorbed);
                amount -= absorbed;
            }
            if (amount > 0) {
                s.systems.hull = Math.max(0, s.systems.hull - amount);
                const sysKeys = ['weapons', 'thrusters', 'radar'];
                const pick = sysKeys[Math.floor(this.rng() * sysKeys.length)];
                s.systems[pick] = Math.max(15, s.systems[pick] - amount * 0.95);
            }

            if (s.systems.hull <= 0) {
                s.alive = false;
                this._burst(s.x, s.y, '#ffcf5c', 36, 320);
                this._burst(s.x, s.y, '#ff594a', 26, 240);
                this.shake = 16;
                this.recordsQueue.push({ score: this.score, wave: this.wave, destroyed: this.destroyed });
                this.summaryCard = {
                    score: this.score,
                    wave: this.wave,
                    destroyed: this.destroyed,
                    left: 3.0,
                };
                this.respawnTimer = 3.0;
            }
        }

        _collectPod(pod) {
            const s = this.ship;
            if (!s) return;
            this.score += 100;
            this._burst(pod.x, pod.y, '#7bf2ff', 14, 170);
            if (pod.kind === 'spread' || pod.kind === 'rapid' || pod.kind === 'laser') {
                s.weapon = pod.kind;
                s.weaponTimer = 18;
            } else if (pod.kind === 'shield') {
                s.systems.shields = 100;
                s.invuln = Math.max(s.invuln, 6.0);
            } else if (pod.kind === 'turbo') {
                s.turboTimer = 12;
            } else if (pod.kind === 'repair') {
                s.systems.shields = Math.min(100, s.systems.shields + 45);
                s.systems.weapons = 100;
                s.systems.thrusters = 100;
                s.systems.radar = 100;
                s.systems.hull = Math.min(100, s.systems.hull + 45);
            }
        }

        _runAutopilot(h) {
            const s = this.ship;
            if (!s || !s.alive) return;

            // 1. Seek nearest Repair / Weapon pod if hull/systems hurt or pod nearby
            let targetPod = null;
            let bestPodD = 380;
            const needRepair = s.systems.hull < 65 || s.systems.weapons < 70 || s.systems.thrusters < 70;
            for (const pod of this.pods) {
                const d = Math.hypot(delta(s.x, pod.x, this.size), delta(s.y, pod.y, this.size));
                const weight = (pod.kind === 'repair' && needRepair) ? 0.45 : 1.0;
                if (d * weight < bestPodD) {
                    bestPodD = d * weight;
                    targetPod = pod;
                }
            }

            // 2. Find closest enemy threat & dodge vector from mines/bullets/rammers
            let nearest = null;
            let bestD = Infinity;
            let evadeX = 0, evadeY = 0;

            for (const e of this.enemies) {
                const dx = delta(s.x, e.x, this.size);
                const dy = delta(s.y, e.y, this.size);
                const d = Math.hypot(dx, dy) || 1;
                if (d < bestD) { bestD = d; nearest = e; }
                const dangerR = e.kind === 'hammerhead' ? 210 : 155;
                if (d < dangerR) {
                    const push = (dangerR - d) / dangerR;
                    evadeX -= (dx / d) * push * 2.2;
                    evadeY -= (dy / d) * push * 2.2;
                }
            }
            for (const m of this.mines) {
                const dx = delta(s.x, m.x, this.size);
                const dy = delta(s.y, m.y, this.size);
                const d = Math.hypot(dx, dy) || 1;
                if (d < 130) {
                    evadeX -= (dx / d) * 2.4;
                    evadeY -= (dy / d) * 2.4;
                }
            }
            for (const b of this.enemyBullets) {
                const dx = delta(s.x, b.x, this.size);
                const dy = delta(s.y, b.y, this.size);
                const d = Math.hypot(dx, dy) || 1;
                if (d < 120) {
                    evadeX += (-b.vy / 250) * 1.4 - (dx / d);
                    evadeY += (b.vx / 250) * 1.4 - (dy / d);
                }
            }

            let desireAngle = s.angle;
            let thrust = false;
            let fire = false;

            if (Math.hypot(evadeX, evadeY) > 0.7) {
                desireAngle = Math.atan2(evadeY, evadeX);
                thrust = true;
            } else if (targetPod) {
                const dx = delta(s.x, targetPod.x, this.size);
                const dy = delta(s.y, targetPod.y, this.size);
                desireAngle = Math.atan2(dy, dx);
                thrust = true;
            } else if (nearest) {
                // Lead target smoothly for accurate arcade fire
                const dx = delta(s.x, nearest.x, this.size);
                const dy = delta(s.y, nearest.y, this.size);
                const leadT = clamp(bestD / 620, 0, 0.55);
                const aimX = dx + nearest.vx * leadT;
                const aimY = dy + nearest.vy * leadT;
                desireAngle = Math.atan2(aimY, aimX);
                thrust = bestD > 250;
                const err = Math.abs(wrapAngle(desireAngle - s.angle));
                if (bestD < 520 && err < 0.24) fire = true;
            }

            // Smooth turn & thrust
            const diff = wrapAngle(desireAngle - s.angle);
            const turnRate = 5.4;
            s.angle = wrapAngle(s.angle + clamp(diff, -turnRate * h, turnRate * h));
            s.thrusting = thrust;
            if (thrust) {
                const tHealth = 0.5 + 0.5 * (s.systems.thrusters / 100);
                const accel = 420 * tHealth * (s.turboTimer > 0 ? 1.45 : 1.0);
                s.vx += Math.cos(s.angle) * accel * h;
                s.vy += Math.sin(s.angle) * accel * h;
            }
            if (fire) this._firePlayerWeapon();
        }

        _runManualShip(h) {
            const s = this.ship;
            if (!s || !s.alive) return;
            const inp = this.manualInput;
            const tHealth = 0.5 + 0.5 * (s.systems.thrusters / 100);
            const turboMult = (inp.turbo || s.turboTimer > 0) ? 1.5 : 1.0;
            const accel = 520 * tHealth * turboMult;

            if (inp.mode === 'classic') {
                const turnRate = 4.9 * tHealth;
                s.angle = wrapAngle(s.angle + inp.turn * turnRate * h);
                s.thrusting = !!inp.thrust;
                if (inp.thrust) {
                    s.vx += Math.cos(s.angle) * accel * h;
                    s.vy += Math.sin(s.angle) * accel * h;
                }
            } else {
                // Smart 360° follow steering (WASD, Mouse, or Held Finger!)
                const mag = Math.hypot(inp.x, inp.y);
                if (mag > 0.06) {
                    const targetAng = Math.atan2(inp.y, inp.x);
                    const diff = wrapAngle(targetAng - s.angle);
                    const turnRate = 9.5;
                    s.angle = wrapAngle(s.angle + clamp(diff, -turnRate * h, turnRate * h));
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
            if (this.waveBanner > 0) this.waveBanner = Math.max(0, this.waveBanner - h);
            if (this.shake > 0) this.shake = Math.max(0, this.shake - h * 26);

            // Handle post-destruction summary card & respawn
            if (this.respawnTimer > 0) {
                this.respawnTimer -= h;
                if (this.summaryCard) this.summaryCard.left = Math.max(0, this.respawnTimer);
                if (this.respawnTimer <= 0) {
                    this.resetGame();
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
                    if (s.weaponTimer <= 0) s.weapon = 'standard';
                }
                // Gentle shield recharge
                if (s.systems.shields < 100) {
                    s.systems.shields = Math.min(100, s.systems.shields + h * 3.8);
                }

                if (this.manual) this._runManualShip(h);
                else this._runAutopilot(h);

                // Ship velocity drag & speed cap
                const drag = Math.pow(0.972, h * 60);
                s.vx *= drag;
                s.vy *= drag;
                const maxSpd = 340 * (0.65 + 0.35 * (s.systems.thrusters / 100)) * ((this.manualInput.turbo || s.turboTimer > 0) ? 1.45 : 1.0);
                const spd = Math.hypot(s.vx, s.vy);
                if (spd > maxSpd) { s.vx *= maxSpd / spd; s.vy *= maxSpd / spd; }
                s.x = wrap(s.x + s.vx * h, this.size);
                s.y = wrap(s.y + s.vy * h, this.size);

                // Camera smoothly follows ship
                this.camX = wrap(this.camX + delta(this.camX, s.x, this.size) * Math.min(1, h * 9), this.size);
                this.camY = wrap(this.camY + delta(this.camY, s.y, this.size) * Math.min(1, h * 9), this.size);
            }

            // Update player bullets
            for (let i = this.bullets.length - 1; i >= 0; i--) {
                const b = this.bullets[i];
                b.age += h;
                if (b.age >= b.life) { this.bullets.splice(i, 1); continue; }
                b.x = wrap(b.x + b.vx * h, this.size);
                b.y = wrap(b.y + b.vy * h, this.size);
            }

            // Update enemy bullets & check ship hits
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

            // Update proximity mines
            for (let i = this.mines.length - 1; i >= 0; i--) {
                const m = this.mines[i];
                m.age += h;
                if (m.age >= m.life) { this.mines.splice(i, 1); continue; }
                if (s && s.alive && Math.hypot(delta(s.x, m.x, this.size), delta(s.y, m.y, this.size)) < s.radius + 14) {
                    this._burst(m.x, m.y, '#ff684a', 18, 220);
                    this.mines.splice(i, 1);
                    this._damageShip(28);
                    continue;
                }
                // Player bullets can detonate mines safely
                for (let j = this.bullets.length - 1; j >= 0; j--) {
                    const b = this.bullets[j];
                    if (Math.hypot(delta(m.x, b.x, this.size), delta(m.y, b.y, this.size)) < 16) {
                        this._burst(m.x, m.y, '#ff9d4a', 12, 160);
                        this.mines.splice(i, 1);
                        if (!b.pierce) this.bullets.splice(j, 1);
                        this.score += 50;
                        break;
                    }
                }
            }

            // Update collectible pods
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

            // Update enemies, AI behaviors & bullet collisions
            const d = this._diff();
            for (let i = this.enemies.length - 1; i >= 0; i--) {
                const e = this.enemies[i];
                e.anim += h * 5.0;
                if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - h * 6);
                const dx = s ? delta(e.x, s.x, this.size) : 0;
                const dy = s ? delta(e.y, s.y, this.size) : 0;
                const dist = Math.hypot(dx, dy) || 1;

                if (e.kind === 'chicken') {
                    // Flapping Cosmic Chicken zig-zags & drops explosive space eggs!
                    const weave = Math.sin(e.anim * 0.7) * 1.1;
                    const dir = Math.atan2(dy, dx) + weave;
                    e.vx += (Math.cos(dir) * e.speed - e.vx) * h * 2.4;
                    e.vy += (Math.sin(dir) * e.speed - e.vy) * h * 2.4;
                    e.angle = Math.atan2(e.vy, e.vx);
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0 && dist < 560 && this.mines.length < 18) {
                        e.fireCd = 3.2 + this.rng() * 2.0;
                        this.mines.push({ x: e.x, y: e.y, age: 0, life: 11, egg: true });
                    }
                } else if (e.kind === 'hammerhead') {
                    // Relentless charging rammer!
                    const dir = Math.atan2(dy, dx);
                    e.vx += (Math.cos(dir) * e.speed - e.vx) * h * 2.6;
                    e.vy += (Math.sin(dir) * e.speed - e.vy) * h * 2.6;
                    e.angle = dir;
                } else if (e.kind === 'puffer') {
                    // Bouncy inflatable orb
                    e.angle += h * 0.9;
                    e.vx += (dx / dist) * 28 * h;
                    e.vy += (dy / dist) * 28 * h;
                    const spd = Math.hypot(e.vx, e.vy);
                    if (spd > e.speed) { e.vx *= e.speed / spd; e.vy *= e.speed / spd; }
                } else if (e.kind === 'multiblaster') {
                    // Rotating 4-way turret ship
                    e.angle += h * 1.3;
                    if (dist > 320) { e.vx += (dx / dist) * 65 * h; e.vy += (dy / dist) * 65 * h; }
                    e.vx *= Math.pow(0.985, h * 60);
                    e.vy *= Math.pow(0.985, h * 60);
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0 && dist < 640 && this.enemyBullets.length < 48) {
                        e.fireCd = 1.9 + this.rng() * 0.8;
                        for (let k = 0; k < 4; k++) {
                            const ba = e.angle + k * (Math.PI * 0.5);
                            this.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ba) * 270, vy: Math.sin(ba) * 270, color: '#ff8a4c', age: 0, life: 2.3 });
                        }
                    }
                } else if (e.kind === 'eye') {
                    // Seeker Eye tracks player and fires aimed crimson bolts
                    e.angle = Math.atan2(dy, dx);
                    const orbit = dist > 260 ? 0.55 : -0.4;
                    e.vx += (Math.cos(e.angle + orbit) * e.speed - e.vx) * h * 2.0;
                    e.vy += (Math.sin(e.angle + orbit) * e.speed - e.vy) * h * 2.0;
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0 && dist < 620 && this.enemyBullets.length < 48) {
                        e.fireCd = 1.7 + this.rng() * 0.9;
                        this.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(e.angle) * 320, vy: Math.sin(e.angle) * 320, color: '#ff4f7b', age: 0, life: 2.2 });
                    }
                } else if (e.kind === 'minelayer') {
                    e.angle = Math.atan2(e.vy, e.vx);
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0 && this.mines.length < 18) {
                        e.fireCd = 2.6 + this.rng() * 1.4;
                        this.mines.push({ x: e.x, y: e.y, age: 0, life: 14, egg: false });
                    }
                } else if (e.kind === 'mothership') {
                    e.angle += h * 0.45;
                    e.vx += (dx / dist) * 32 * h;
                    e.vy += (dy / dist) * 32 * h;
                    const spd = Math.hypot(e.vx, e.vy);
                    if (spd > e.speed) { e.vx *= e.speed / spd; e.vy *= e.speed / spd; }
                    e.fireCd -= h * d.fireMult;
                    if (e.fireCd <= 0) {
                        e.fireCd = 2.8;
                        if (this.enemies.length < 18) this._spawnEnemy('hammerhead', e.x, e.y);
                        for (let k = 0; k < 6; k++) {
                            const ba = e.angle + k * (TAU / 6);
                            this.enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ba) * 240, vy: Math.sin(ba) * 240, color: '#d87bff', age: 0, life: 2.6 });
                        }
                    }
                }

                e.x = wrap(e.x + e.vx * h, this.size);
                e.y = wrap(e.y + e.vy * h, this.size);

                // Ship collision
                if (s && s.alive && dist < s.radius + e.radius) {
                    this._damageShip(e.kind === 'mothership' ? 32 : 22);
                    e.vx -= (dx / dist) * 180;
                    e.vy -= (dy / dist) * 180;
                }

                // Player bullet hits
                let dead = false;
                for (let j = this.bullets.length - 1; j >= 0; j--) {
                    const b = this.bullets[j];
                    if (Math.hypot(delta(e.x, b.x, this.size), delta(e.y, b.y, this.size)) < e.radius + 7) {
                        e.hp -= b.dmg;
                        e.hitFlash = 1.0;
                        if (e.kind === 'puffer') {
                            // Classic Lunatic Fringe Puffer inflates bigger when shot!
                            e.puffScale = Math.min(1.85, e.puffScale + 0.25);
                            e.radius = e.baseRadius * e.puffScale;
                        }
                        if (!b.pierce) this.bullets.splice(j, 1);
                        this._burst(b.x, b.y, '#ffe88c', 5, 130);
                        if (e.hp <= 0) {
                            dead = true;
                            this.score += e.points;
                            this.destroyed++;
                            this._burst(e.x, e.y, e.kind === 'chicken' ? '#ffdf6b' : '#7ef0ff', e.kind === 'mothership' ? 34 : 16, 230);
                            if (e.kind === 'mothership') {
                                this._spawnPod(e.x - 16, e.y, 'repair');
                                this._spawnPod(e.x + 16, e.y, null);
                            } else if (this.rng() < d.podChance) {
                                this._spawnPod(e.x, e.y, null);
                            }
                            this.enemies.splice(i, 1);
                            break;
                        }
                    }
                }
                if (dead) continue;
            }

            // Advance wave once all aliens are cleared!
            if (this.enemies.length === 0 && s && s.alive) {
                this._spawnWave(this.wave + 1);
            }

            // Update VFX particles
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
        POD_TYPES,
        wrap,
        delta,
        emptyRecords,
        normalizeRecords,
        mergeRunRecord,
        formatRecordsStatus,
        World,
    };
})();
