// ============================================================================
// Starship Patrol — pure deterministic voyage & encounter state machine
// (SPEC §10.60).
//
// Dedicated tribute to Star Trek: The Screen Saver's "The Mission" (1992):
//   - Follows the explorer starship USS Odyssey (NX-407) across 6 animated
//     space encounters bridged by dramatic warp-streak jumps.
//   - Interactive sensor scan pings, cloaking cruisers, rotating warning buoy,
//     frontier starbase, nebula entity, and orbital transporter beams.
// ============================================================================

const StarshipLogic = (() => {
    'use strict';

    const SCENES = [
        { id: 'planet', title: 'STRANGE NEW WORLD', sector: 'SECTOR 07 · VEGA EXPANSE', code: 'CLASS-M ORBIT' },
        { id: 'buoy', title: 'THE WARNING BUOY', sector: 'SECTOR 14 · OUTER MARKER', code: 'ANOMALOUS BEACON' },
        { id: 'outpost', title: 'FRONTIER STARBASE', sector: 'SECTOR 22 · OUTPOST 9', code: 'APPROACH VECTOR' },
        { id: 'nebula', title: 'NEBULA ANOMALY', sector: 'SECTOR 31 · MUTARA DRIFT', code: 'IONIZED CLOUD' },
        { id: 'standoff', title: 'BORDER STANDOFF', sector: 'SECTOR 48 · NEUTRAL LINE', code: 'CLOAK DETECTED' },
        { id: 'away', title: 'TRANSPORTER ORBIT', sector: 'SECTOR 56 · CYGNUS IV', code: 'BEAM LOCKED' },
    ];
    const VIEWSCREEN_ORDER = ['minimal', 'bridge', 'full'];
    const STYLE_ORDER = ['vivid', 'crt', 'amber'];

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
        constructor({ seed = 7, config = {}, density = 1 } = {}) {
            this.rng = makeRng(seed);
            this.config = { ...config };
            this.density = clamp(density, 0.35, 1.25);
            this.time = 0;

            this.sceneIdx = 0;
            this.sceneTime = 3.5; // start slightly into encounter 1 so frame 1 is dramatic!
            this.warp = 0;        // 0 = cruising, >0 = warp streak intensity
            this.warping = false;
            this.warpTimer = 0;
            this.warpDuration = 2.6;
            this.nextSceneIdx = 1;

            // Starship state (normalized viewport coordinates 0..1)
            this.ship = { x: 0.28, y: 0.56, angle: -0.08, bank: 0 };

            // 3D starfield (z in 0.05..1)
            this.stars = [];
            this._buildStars();

            // Active scan beams & pings
            this.scans = [];
            // Ambient phaser/shield flashes during Border Standoff
            this.flashes = [];
            // Shuttles / pods
            this.pods = [
                { t: 0.2, speed: 0.09, yOff: -0.08 },
                { t: 0.72, speed: 0.07, yOff: 0.11 },
            ];
            this.stardateBase = 4128.4;

            this._syncSceneChoice();
        }

        _buildStars() {
            this.stars.length = 0;
            const n = Math.round(160 * this.density);
            for (let i = 0; i < n; i++) {
                this.stars.push({
                    x: (this.rng() - 0.5) * 2.2,
                    y: (this.rng() - 0.5) * 2.2,
                    z: 0.08 + this.rng() * 0.92,
                    tint: this.rng() < 0.2 ? '#a6ceff' : this.rng() < 0.35 ? '#ffe3a8' : '#ffffff',
                });
            }
        }

        _syncSceneChoice() {
            const pref = this.config.scene || 'cycle';
            if (pref !== 'cycle') {
                const idx = SCENES.findIndex(s => s.id === pref);
                if (idx >= 0) this.sceneIdx = idx;
            }
        }

        applyConfig(config) {
            const prevScene = this.config.scene;
            this.config = { ...this.config, ...config };
            if (prevScene !== config.scene) {
                this._syncSceneChoice();
                this.warping = false;
                this.warp = 0;
                this.sceneTime = 3.0;
            }
        }

        setDensity(density) {
            this.density = clamp(density, 0.35, 1.25);
            this._buildStars();
        }

        currentScene() {
            return SCENES[this.sceneIdx % SCENES.length];
        }

        stardate() {
            return (this.stardateBase + this.time * 0.08).toFixed(1);
        }

        jumpToNextScene() {
            if (this.warping) return this.currentScene();
            this.warping = true;
            this.warpTimer = 0;
            this.nextSceneIdx = (this.sceneIdx + 1) % SCENES.length;
            return SCENES[this.nextSceneIdx];
        }

        triggerScan(nx = 0.68, ny = 0.44) {
            if (this.scans.length >= 6) this.scans.shift();
            this.scans.push({
                tx: clamp(nx, 0.05, 0.95),
                ty: clamp(ny, 0.05, 0.95),
                age: 0,
                life: 1.8,
            });
        }

        step(dt) {
            const h = clamp(dt, 0, 0.1);
            if (h <= 0) return;
            const spd = this.config.warpSpeed ?? 1.0;
            this.time += h * spd;
            this.sceneTime += h * spd;

            // Warp jump transition state machine
            if (this.warping) {
                this.warpTimer += h;
                const p = this.warpTimer / this.warpDuration;
                if (p < 0.5) {
                    this.warp = Math.min(1, p * 2.2);
                } else {
                    if (this.sceneIdx !== this.nextSceneIdx) {
                        this.sceneIdx = this.nextSceneIdx;
                        this.sceneTime = 0;
                    }
                    this.warp = Math.max(0, (1 - p) * 2.1);
                }
                if (this.warpTimer >= this.warpDuration) {
                    this.warping = false;
                    this.warp = 0;
                }
            } else if ((this.config.scene || 'cycle') === 'cycle') {
                const dur = this.config.sceneDuration || 22;
                if (this.sceneTime >= dur) {
                    this.jumpToNextScene();
                }
            }

            // Starfield forward streaming (accelerates dramatically during Warp!)
            const starVz = (0.075 + this.warp * 1.45) * spd;
            for (const s of this.stars) {
                s.z -= starVz * h;
                if (s.z <= 0.04) {
                    s.z = 0.95 + this.rng() * 0.08;
                    s.x = (this.rng() - 0.5) * 2.2;
                    s.y = (this.rng() - 0.5) * 2.2;
                }
            }

            // Graceful starship patrol flight curve tailored to each encounter
            const sc = this.currentScene().id;
            const t = this.sceneTime;
            if (this.warping) {
                // Ship centers & surges forward into warp!
                this.ship.x += (0.5 - this.ship.x) * Math.min(1, h * 3.5);
                this.ship.y += (0.58 - this.ship.y) * Math.min(1, h * 3.5);
                this.ship.angle += (0 - this.ship.angle) * Math.min(1, h * 4);
            } else if (sc === 'planet' || sc === 'away') {
                this.ship.x = 0.27 + Math.sin(t * 0.22) * 0.07;
                this.ship.y = 0.54 + Math.cos(t * 0.31) * 0.06;
                this.ship.angle = -0.10 + Math.sin(t * 0.28) * 0.05;
            } else if (sc === 'buoy') {
                this.ship.x = 0.25 + Math.sin(t * 0.35) * 0.05;
                this.ship.y = 0.60 + Math.sin(t * 0.45) * 0.05;
                this.ship.angle = -0.14 + Math.cos(t * 0.35) * 0.04;
            } else if (sc === 'outpost') {
                this.ship.x = 0.22 + (t * 0.012) % 0.22;
                this.ship.y = 0.62 - Math.sin(t * 0.26) * 0.06;
                this.ship.angle = -0.08;
            } else if (sc === 'standoff') {
                this.ship.x = 0.24 + Math.sin(t * 0.38) * 0.04;
                this.ship.y = 0.56 + Math.cos(t * 0.42) * 0.05;
                this.ship.angle = -0.04;
            } else {
                // Nebula drift
                this.ship.x = 0.28 + Math.sin(t * 0.25) * 0.08;
                this.ship.y = 0.55 + Math.sin(t * 0.37) * 0.07;
                this.ship.angle = -0.06 + Math.cos(t * 0.3) * 0.06;
            }
            this.ship.bank = Math.sin(t * 0.6) * 0.06;

            // Occasional automatic sensor scan on Buoy / Nebula
            if (!this.warping && (sc === 'buoy' || sc === 'nebula') && this.scans.length === 0 && Math.floor(t) % 7 === 2) {
                this.triggerScan(0.68, 0.44);
            }

            // Update shuttles
            for (const pod of this.pods) {
                pod.t = (pod.t + pod.speed * spd * h) % 1;
            }

            // Update scan beams
            for (let i = this.scans.length - 1; i >= 0; i--) {
                this.scans[i].age += h;
                if (this.scans[i].age >= this.scans[i].life) this.scans.splice(i, 1);
            }
        }
    }

    return {
        SCENES,
        VIEWSCREEN_ORDER,
        STYLE_ORDER,
        World,
    };
})();
