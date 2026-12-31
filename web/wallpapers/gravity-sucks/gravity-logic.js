// ============================================================================
// Gravity Sucks — pure toroidal simulation, physics, cosmic events, black-hole
// collapse, multi-archetype NPC AI, director camera, and records (SPEC §10.56).
//
// Zero DOM dependencies so Node can unit-test every mechanic deterministically.
// ============================================================================

const GravityLogic = (() => {
    'use strict';

    const TAU = Math.PI * 2;
    const BASE_RADIUS = 40;
    const WORLD_SIZES = {
        compact: 6500,
        medium: 9600,
        large: 13200,
        colossal: 18000,
    };
    const WORLD_SIZE = WORLD_SIZES.large;
    const STEP_DT = 1 / 60;
    const SPIN_RATE = 0.42; // constant calm rotation (~15 s per full turn)

    // Seven evolution stages (mass thresholds, visual & mechanical milestones)
    const STAGES = [
        { stage: 0, id: 'dwarf',       name: 'Dwarf planet',       mass: 100,    moons: 0, ring: false },
        { stage: 1, id: 'rocky',       name: 'Rocky planet',       mass: 500,    moons: 1, ring: false },
        { stage: 2, id: 'terrestrial', name: 'Terrestrial planet', mass: 2500,   moons: 2, ring: false },
        { stage: 3, id: 'giant',       name: 'Giant planet',       mass: 10000,  moons: 0, ring: true  },
        { stage: 4, id: 'star',        name: 'Star',               mass: 50000,  moons: 0, ring: false },
        { stage: 5, id: 'neutron',     name: 'Neutron star',       mass: 150000, moons: 0, ring: false },
        { stage: 6, id: 'blackhole',   name: 'Black hole',         mass: 500000, moons: 0, ring: false },
    ];

    const SURFACES = ['ocean', 'gas', 'lava', 'crater'];
    const PALETTES = ['azure', 'jade', 'violet', 'rose', 'amber', 'frost'];
    const EVENT_KINDS = ['shower', 'comet', 'gates', 'nova', 'anomaly'];
    const PERSONALITIES = ['aggressive', 'slingshotter', 'opportunist', 'learning', 'avoidant', 'passive'];
    const DIFFICULTIES = {
        chill:  { thinkBase: 0.160, aggroMul: 0.65, fleeMul: 1.25, boostChance: 0.16, ringChance: 0.25, weights: [0.10, 0.14, 0.10, 0.16, 0.22, 0.28] },
        normal: { thinkBase: 0.075, aggroMul: 1.38, fleeMul: 0.96, boostChance: 0.48, ringChance: 0.56, weights: [0.34, 0.22, 0.16, 0.12, 0.09, 0.07] },
        spicy:  { thinkBase: 0.055, aggroMul: 1.75, fleeMul: 0.86, boostChance: 0.66, ringChance: 0.72, weights: [0.44, 0.24, 0.16, 0.08, 0.05, 0.03] },
        chaos:  { thinkBase: 0.040, aggroMul: 2.20, fleeMul: 0.74, boostChance: 0.84, ringChance: 0.86, weights: [0.54, 0.24, 0.14, 0.04, 0.03, 0.01] },
    };
    const EVENT_META = {
        shower:  { name: 'Meteor shower',   color: '#79f8cf' },
        comet:   { name: 'Golden comet',    color: '#ffdc68' },
        gates:   { name: 'Wormholes',       color: '#96caff' },
        nova:    { name: 'Supernova',       color: '#ff946a' },
        anomaly: { name: 'Reverse gravity', color: '#d2a3ff' },
    };

    // Curated mix of astronomy/mythology names and playful space puns.
    const NPC_NAMES = [
        'Kepler', 'Vesta', 'Enceladus', 'Rigel', 'Phobos', 'Ceres', 'Hyperion', 'Callisto',
        'Altair', 'Lyra', 'Oberon', 'Triton', 'Io', 'Europa', 'Ganymede', 'Titan',
        'Miranda', 'Ariel', 'Umbriel', 'Charon', 'Eris', 'Makemake', 'Haumea', 'Sedna',
        'Vega', 'Sirius', 'Canopus', 'Arcturus', 'Capella', 'Procyon', 'Betelgeuse', 'Antares',
        'Spica', 'Pollux', 'Fomalhaut', 'Deneb', 'Regulus', 'Castor', 'Bellatrix', 'Aldebaran',
        'Polaris', 'Cygnus', 'Draco', 'Orion', 'Perseus', 'Andromeda', 'Cassiopeia', 'Aquila',
        'Pegasus', 'Centauri', 'Proxima', 'Trappist', 'Gliese', 'Barnard', 'Halley', 'Shoemaker',
        'Kuiper', 'Oort', 'Roche', 'Lagrange', 'Hubble', 'Cassini', 'Juno', 'NewHorizons',
        "Pluto's Revenge", 'Chunky Boi', 'Sir Pulls-a-Lot', 'Orbit Gobbler', 'Gravity Tax',
        'Void Snack', 'Snack Hole', 'Event Horizonish', 'Mass Effected', 'Dense & Confused',
        'Rocky Balboa', 'Big Chungus', 'Slingshot Kid', 'Ring Leader', 'Asteroid Buffet',
        'Space Potato', 'Lunar Tick', 'Cosmic Crumbs', 'No Escape', 'Heavy Metal',
        'Tidal Bulge', 'Spaghettifier', 'Planetesimal', 'Rogue Marble', 'Hot Jupiter',
        'Super Puff', 'Dark Matterish', 'Quasar Queen', 'Pulsar Punk', 'Red Shift',
        'Blue Giant', 'White Dwarf', 'Dust Bunny', 'Solar Flareup', 'Crater Face',
        'Lava Lamp', 'Gas Station', 'Ice Cube', 'Moonwalker', 'Star Muncher',
        'Nebula Noodle', 'Orbit Gremlin', 'Comet Chaser', 'Gravity Well', 'Pull Request',
        'Zero Chill', 'Escape Velocity', 'Apogee', 'Perihelion', 'Syzygy',
        'Nadir', 'Zenith', 'Eclipse', 'Solstice', 'Equinox', 'Parallax',
        'Albedo', 'Magnetar', 'Helios', 'Selene',
    ];

    // ---- Deterministic PRNG (Mulberry32) ------------------------------------
    function makeRng(seed) {
        let s = (seed >>> 0) || 1;
        return () => {
            s = (s + 0x6d2b79f5) >>> 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ---- Toroidal Geometry --------------------------------------------------
    function wrap(v, size) {
        const r = v % size;
        return r < 0 ? r + size : r;
    }

    function delta(d, size) {
        return d - size * Math.round(d / size);
    }

    function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
    }

    // ---- Stage & Mass Formulas ----------------------------------------------
    function stageForMass(mass) {
        for (let i = STAGES.length - 1; i >= 0; i--) {
            if (mass >= STAGES[i].mass) return i;
        }
        return 0;
    }

    function nextThreshold(stage) {
        return stage < STAGES.length - 1 ? STAGES[stage + 1].mass : null;
    }

    function stageProgress(mass, stage) {
        if (stage >= STAGES.length - 1) return 1;
        const lo = STAGES[stage].mass;
        const hi = STAGES[stage + 1].mass;
        return clamp((mass - lo) / (hi - lo), 0, 1);
    }

    function radiusForMass(mass) {
        return BASE_RADIUS * Math.pow(Math.max(60, mass) / 100, 0.34);
    }

    function pullRadiusFor(radius, stage) {
        if (stage >= 6) return radius * 6.5;
        return radius * (2.65 + stage * 0.44);
    }

    function baseSpeedFor(radius, stage) {
        if (stage >= 6) return 195;
        return 345 * Math.pow(BASE_RADIUS / Math.max(BASE_RADIUS, radius), 0.24);
    }

    function steeringRateFor(radius) {
        return 2.75 * Math.pow(BASE_RADIUS / Math.max(BASE_RADIUS, radius), 0.17);
    }

    // Required outer-edge overlap to eat a smaller planet:
    // snappy outer-edge contact (6% of smaller diameter at 100 mass, up to 16% at 500+).
    function overlapRequired(smallerMass, smallerRadius) {
        const frac = clamp(0.06 + 0.10 * ((smallerMass - 100) / 400), 0.06, 0.16);
        return frac * (2 * smallerRadius);
    }

    // Returns true when eater can consume victim given wrapped distance dist.
    function canConsume(eater, victim, dist, collapsing) {
        if (eater.mass <= victim.mass) return false;
        if (!collapsing && (eater.protect > 0 || victim.protect > 0)) return false;
        const overlap = (eater.radius + victim.radius) - dist;
        if (overlap <= 0) return false;
        return overlap >= overlapRequired(victim.mass, victim.radius);
    }

    // Slingshot momentum retention factor (matches Space Pulls prediction model).
    function slingshotRetention(radius, stage) {
        const cap = stage >= 3 ? 0.78 : 0.42;
        return clamp((radius - 50) / 260, 0.18, cap);
    }

    // Smooth camera zoom target (Space Pulls ts() curve).
    function targetZoom(viewW, viewH, radius, worldSize, currentZoom, dt, pullback) {
        const exp = radius > BASE_RADIUS ? 0.72 : 0.43;
        const c = Math.pow(BASE_RADIUS / Math.max(20, radius), exp);
        const minFit = Math.max(viewW / worldSize, viewH / worldSize);
        const base = Math.max(Math.min(viewW / 1340, viewH / 860, 1.25) * c / (pullback || 1), minFit);
        const maxSide = Math.max(viewW, viewH);
        const span = maxSide / base;
        const limA = 0.94 * worldSize;
        const limB = 0.89 * worldSize;
        const gap = limA - limB;
        const desired = (!pullback || span <= limB)
            ? base
            : maxSide / (limA - gap * Math.exp(-(span - limB) / gap));
        const rate = pullback ? 1.6 : 5.0;
        const smooth = currentZoom == null
            ? desired
            : currentZoom + (desired - currentZoom) * (1 - Math.exp(-dt * rate));
        const maxZoom = Math.min(viewW, viewH) / (4 * Math.max(20, radius));
        return clamp(smooth, Math.max(minFit, maxSide / limA), Math.max(minFit, maxZoom));
    }

    // ---- Records Helpers ----------------------------------------------------
    function emptyRecords() {
        return {
            peakMass: 0,
            mostEaten: 0,
            fastestBlackHole: null,
            collapses: 0,
            recentWinners: [],
        };
    }

    function normalizeRecords(raw) {
        const base = emptyRecords();
        if (!raw || typeof raw !== 'object') return base;
        if (Number.isFinite(raw.peakMass) && raw.peakMass > 0) base.peakMass = Math.round(raw.peakMass);
        if (Number.isFinite(raw.mostEaten) && raw.mostEaten > 0) base.mostEaten = Math.round(raw.mostEaten);
        if (Number.isFinite(raw.fastestBlackHole) && raw.fastestBlackHole > 0) base.fastestBlackHole = Math.round(raw.fastestBlackHole * 10) / 10;
        if (Number.isFinite(raw.collapses) && raw.collapses > 0) base.collapses = Math.round(raw.collapses);
        if (Array.isArray(raw.recentWinners)) {
            base.recentWinners = raw.recentWinners
                .filter(w => w && typeof w.name === 'string' && Number.isFinite(w.mass))
                .slice(0, 5)
                .map(w => ({ name: w.name.slice(0, 24), mass: Math.round(w.mass), manual: !!w.manual }));
        }
        return base;
    }

    function mergeRunRecord(records, run) {
        const next = normalizeRecords(records);
        let changed = false;
        if (run.peakMass > next.peakMass) { next.peakMass = Math.round(run.peakMass); changed = true; }
        if (run.eaten > next.mostEaten) { next.mostEaten = Math.round(run.eaten); changed = true; }
        if (run.blackHoleTime != null && (next.fastestBlackHole == null || run.blackHoleTime < next.fastestBlackHole)) {
            next.fastestBlackHole = Math.round(run.blackHoleTime * 10) / 10;
            changed = true;
        }
        if (run.collapseWinner) {
            next.collapses++;
            next.recentWinners = [
                { name: run.collapseWinner.name, mass: Math.round(run.collapseWinner.mass), manual: !!run.collapseWinner.manual },
                ...next.recentWinners,
            ].slice(0, 5);
            changed = true;
        }
        return { records: next, changed };
    }

    function formatMass(m) {
        return Math.round(m).toLocaleString('en-US');
    }

    function formatDuration(sec) {
        const s = Math.max(0, Math.round(sec));
        const min = Math.floor(s / 60);
        const rem = s % 60;
        return min ? `${min}m ${String(rem).padStart(2, '0')}s` : `${rem}s`;
    }

    function formatRecordsStatus(records) {
        const r = normalizeRecords(records);
        if (!r.peakMass && !r.collapses) return 'No runs recorded yet — take over or watch a collapse';
        const parts = [];
        if (r.peakMass) parts.push(`Peak ${formatMass(r.peakMass)}`);
        if (r.mostEaten) parts.push(`${r.mostEaten} eaten`);
        if (r.fastestBlackHole != null) parts.push(`Black hole ${formatDuration(r.fastestBlackHole)}`);
        if (r.collapses) parts.push(`${r.collapses} collapse${r.collapses === 1 ? '' : 's'}`);
        return parts.join(' · ');
    }

    // ---- Spatial Hash Grid --------------------------------------------------
    class SpatialGrid {
        constructor(worldSize, cellSize) {
            this.worldSize = worldSize;
            this.cellSize = cellSize;
            this.cols = Math.max(1, Math.ceil(worldSize / cellSize));
            this.cells = new Array(this.cols * this.cols);
            for (let i = 0; i < this.cells.length; i++) this.cells[i] = [];
            this.used = [];
        }

        clear() {
            for (let i = 0; i < this.used.length; i++) this.cells[this.used[i]].length = 0;
            this.used.length = 0;
        }

        insert(item) {
            const cx = Math.floor(wrap(item.x, this.worldSize) / this.cellSize) % this.cols;
            const cy = Math.floor(wrap(item.y, this.worldSize) / this.cellSize) % this.cols;
            const idx = cy * this.cols + cx;
            const bucket = this.cells[idx];
            if (bucket.length === 0) this.used.push(idx);
            bucket.push(item);
        }

        query(x, y, radius, visit) {
            const c = this.cols;
            const cs = this.cellSize;
            const span = Math.min(Math.floor(c / 2), Math.ceil(radius / cs));
            const baseX = Math.floor(wrap(x, this.worldSize) / cs) % c;
            const baseY = Math.floor(wrap(y, this.worldSize) / cs) % c;
            for (let dy = -span; dy <= span; dy++) {
                const ry = ((baseY + dy) % c + c) % c;
                const row = ry * c;
                for (let dx = -span; dx <= span; dx++) {
                    const rx = ((baseX + dx) % c + c) % c;
                    const bucket = this.cells[row + rx];
                    for (let i = 0; i < bucket.length; i++) visit(bucket[i]);
                }
            }
        }
    }

    // ---- World Simulation ---------------------------------------------------
    class World {
        constructor({ seed = 7, config = {}, density = 1 } = {}) {
            this.seed = seed >>> 0;
            this.rng = makeRng(this.seed);
            this.config = {
                playerName: 'Voyager',
                surface: 'ocean',
                palette: 'azure',
                pace: 1.2,
                planets: 90,
                worldSize: 'large',
                equalStart: false,
                difficulty: 'normal',
                aiTypes: [...PERSONALITIES],
                events: 'normal',
                camera: 'player',
                ...config,
            };
            this.density = clamp(density, 0.35, 1);
            this.size = WORLD_SIZES[this.config.worldSize] || WORLD_SIZE;
            this.time = 0;
            this.round = 1;
            this.nextId = 1;
            this.nextRockId = 1;
            this.nextEventId = 1;

            this.planets = [];
            this.asteroids = [];
            this.vfx = [];          // transient visual events: eat, player-eat, shatter, warp, evolve, collapse-boom
            this.cosmic = null;     // active cosmic event
            this.nextCosmicAt = 16;
            this.collapse = null;   // active black hole collapse state
            this.roundOver = null;  // brief celebration postcard after collapse
            this.deathCard = null;  // Cosmic Postcard during post-elimination downtime
            this.playerRespawn = null; // { left, killerId } downtime timer before player reappears
            this.shake = 0;         // camera impact shake (0..1)
            this.recordsQueue = []; // completed runs waiting for manager to merge into host.storage

            const cell = Math.max(450, Math.round(this.size / 18));
            this.planetGrid = new SpatialGrid(this.size, cell);
            this.rockGrid = new SpatialGrid(this.size, cell);

            // Player takeover & camera state
            this.playerId = null;
            this.manual = false;
            this.manualInput = { x: 0, y: 0, boost: false, ring: false };
            this.cameraTargetId = null;
            this.directorHold = 0;
            this.camX = this.size * 0.5;
            this.camY = this.size * 0.5;

            this._initUniverse();
        }

        targetPlanetCount() {
            const base = clamp(Math.round(this.config.planets || 90), 30, 124);
            return Math.max(24, Math.round(base * (0.45 + 0.55 * this.density)));
        }

        targetAsteroidCount() {
            const areaScale = clamp(this.size / 9600, 0.75, 1.65);
            return Math.max(150, Math.round(520 * areaScale * (0.35 + 0.65 * this.density)));
        }

        _pickSurface(setting) {
            const idx = SURFACES.indexOf(setting);
            return idx >= 0 ? idx : Math.floor(this.rng() * SURFACES.length);
        }

        _pickPalette(setting) {
            const idx = PALETTES.indexOf(setting);
            return idx >= 0 ? idx : Math.floor(this.rng() * PALETTES.length);
        }

        _pickNpcName(used) {
            for (let tries = 0; tries < 24; tries++) {
                const candidate = NPC_NAMES[Math.floor(this.rng() * NPC_NAMES.length)];
                if (!used.has(candidate)) { used.add(candidate); return candidate; }
            }
            const base = NPC_NAMES[Math.floor(this.rng() * NPC_NAMES.length)];
            return `${base}-${Math.floor(10 + this.rng() * 89)}`;
        }

        _initUniverse() {
            this.planets.length = 0;
            this.asteroids.length = 0;
            this.vfx.length = 0;
            this.cosmic = null;
            this.collapse = null;
            this.roundOver = null;
            this.deathCard = null;
            this.playerRespawn = null;
            this.shake = 0;
            this.time = 0;
            this.nextCosmicAt = this._eventInterval() * 0.55;

            const usedNames = new Set();
            const playerName = (this.config.playerName || 'Voyager').trim() || 'Voyager';
            usedNames.add(playerName);

            const player = this._spawnPlanet({
                isPlayer: true,
                name: playerName,
                surface: this._pickSurface(this.config.surface),
                palette: this._pickPalette(this.config.palette),
                mass: 100,
                x: this.size * 0.5,
                y: this.size * 0.5,
                protect: 3.5,
            });
            this.playerId = player.id;
            this.cameraTargetId = player.id;
            this.camX = player.x;
            this.camY = player.y;

            const total = this.targetPlanetCount();
            const equalStart = !!this.config.equalStart;
            for (let i = 1; i < total; i++) {
                // Either an equal 100-mass race or a lively mixed-size starting ecosystem
                let startMass = 100;
                if (!equalStart) {
                    const roll = this.rng();
                    startMass = roll < 0.70 ? 100 + Math.floor(this.rng() * 140)
                        : roll < 0.90 ? 320 + Math.floor(this.rng() * 480)
                        : 1100 + Math.floor(this.rng() * 1600);
                }
                this._spawnPlanet({
                    isPlayer: false,
                    name: this._pickNpcName(usedNames),
                    surface: Math.floor(this.rng() * SURFACES.length),
                    palette: Math.floor(this.rng() * PALETTES.length),
                    mass: startMass,
                    protect: 2.0,
                });
            }

            const rockCount = this.targetAsteroidCount();
            for (let i = 0; i < rockCount; i++) this._spawnAsteroid(0);
        }

        _eventInterval() {
            const mode = this.config.events || 'normal';
            if (mode === 'off') return Infinity;
            const pace = clamp(this.config.pace || 1.2, 0.5, 2.5);
            const base = mode === 'frequent' ? 22 : mode === 'rare' ? 68 : 40;
            return base / Math.sqrt(pace);
        }

        _safeSpawnPos() {
            // Try a few spots to stay clear of giant cores when possible
            let bestX = this.rng() * this.size;
            let bestY = this.rng() * this.size;
            let bestScore = -1;
            for (let t = 0; t < 6; t++) {
                const x = this.rng() * this.size;
                const y = this.rng() * this.size;
                let nearest = Infinity;
                for (let i = 0; i < this.planets.length; i++) {
                    const p = this.planets[i];
                    if (p.mass < 600) continue;
                    const d = Math.hypot(delta(x - p.x, this.size), delta(y - p.y, this.size)) - p.radius;
                    if (d < nearest) nearest = d;
                }
                if (nearest > bestScore) { bestScore = nearest; bestX = x; bestY = y; }
            }
            return [bestX, bestY];
        }

        _enabledPersonalities() {
            const list = Array.isArray(this.config.aiTypes)
                ? this.config.aiTypes.filter(k => PERSONALITIES.includes(k))
                : [];
            return list.length ? list : PERSONALITIES;
        }

        _pickPersonality() {
            const prof = DIFFICULTIES[this.config.difficulty] || DIFFICULTIES.normal;
            const enabled = this._enabledPersonalities();
            let totalW = 0;
            for (let i = 0; i < enabled.length; i++) {
                totalW += prof.weights[PERSONALITIES.indexOf(enabled[i])] || 0.1;
            }
            let r = this.rng() * totalW;
            for (let i = 0; i < enabled.length; i++) {
                r -= prof.weights[PERSONALITIES.indexOf(enabled[i])] || 0.1;
                if (r <= 0) return enabled[i];
            }
            return enabled[0];
        }

        applyAiSettings() {
            const enabled = new Set(this._enabledPersonalities());
            for (let i = 0; i < this.planets.length; i++) {
                const p = this.planets[i];
                if (p.isPlayer) continue;
                if (!enabled.has(p.personality)) {
                    p.personality = this._pickPersonality();
                    p.skill = p.personality === 'learning' ? 0.25 : 0.85;
                }
            }
        }

        _spawnPlanet(opts) {
            const [sx, sy] = opts.x != null ? [opts.x, opts.y] : this._safeSpawnPos();
            const mass = Math.max(100, opts.mass || 100);
            const stage = stageForMass(mass);
            const radius = radiusForMass(mass);
            const angle = this.rng() * TAU;
            const personality = opts.personality || (opts.isPlayer ? 'slingshotter' : this._pickPersonality());
            const p = {
                id: this.nextId++,
                isPlayer: !!opts.isPlayer,
                name: opts.name,
                surface: opts.surface,
                palette: opts.palette,
                x: wrap(sx, this.size),
                y: wrap(sy, this.size),
                vx: Math.cos(angle) * 45,
                vy: Math.sin(angle) * 45,
                dirX: Math.cos(angle),
                dirY: Math.sin(angle),
                mass,
                peakMass: mass,
                radius,
                pullRadius: pullRadiusFor(radius, stage),
                stage,
                pulsarMix: stage === 5 ? 1 : 0,
                spin: this.rng() * TAU,
                moonAngle: this.rng() * TAU,
                life: (opts.life || 1),
                bornAt: this.time,
                eaten: 0,
                blackHoleTime: null,
                protect: opts.protect ?? 5.0,
                boosting: false,
                boostAngle: null,
                trailTimer: 0,
                ring: null,         // { orbit, rockRadius, angle, mask, count, left }
                ringCooldown: 0,
                warpCooldown: 0,
                slingshot: null,    // { angle, charge, release }
                // AI state (learning NPCs start as rookies and sharpen over time)
                personality,
                skill: personality === 'learning' ? 0.25 : 0.85,
                thinkTimer: this.rng() * 0.12,
                wanderAngle: angle,
                aiBoostTimer: 0,
                dead: false,
            };
            this.planets.push(p);
            return p;
        }

        _spawnAsteroid(kind = 0, x = null, y = null, mass = null, vx = null, vy = null, ownerId = 0) {
            const rich = kind === 0 && this.rng() < 0.08;
            const m = mass != null ? mass
                : kind === 2 ? 95 + Math.floor(this.rng() * 145)
                : rich ? 120 + Math.floor(this.rng() * 150)
                : 12 + Math.floor(this.rng() * 38);
            const a = this.rng() * TAU;
            const spd = kind === 2 ? 280 + this.rng() * 140 : kind === 1 ? 15 + this.rng() * 25 : 8 + this.rng() * 24;
            const rock = {
                id: this.nextRockId++,
                x: wrap(x != null ? x : this.rng() * this.size, this.size),
                y: wrap(y != null ? y : this.rng() * this.size, this.size),
                vx: vx != null ? vx : Math.cos(a) * spd,
                vy: vy != null ? vy : Math.sin(a) * spd,
                mass: m,
                kind, // 0 = stone, 1 = ember trail, 2 = meteor shower
                radius: 3 + Math.min(10, Math.sqrt(m) * 0.2),
                life: kind === 1 ? 16 : kind === 2 ? 22 : Infinity,
                ownerId,
                ownerSafe: ownerId ? 0.85 : 0,
                dead: false,
            };
            this.asteroids.push(rock);
            return rock;
        }

        getPlayer() {
            for (let i = 0; i < this.planets.length; i++) {
                if (this.planets[i].id === this.playerId) return this.planets[i];
            }
            return null;
        }

        getPlanetById(id) {
            for (let i = 0; i < this.planets.length; i++) {
                if (this.planets[i].id === id) return this.planets[i];
            }
            return null;
        }

        getLeader() {
            let best = null;
            for (let i = 0; i < this.planets.length; i++) {
                const p = this.planets[i];
                if (!best || p.mass > best.mass) best = p;
            }
            return best;
        }

        getCameraTarget() {
            if (this.playerRespawn) {
                const killer = this.getPlanetById(this.playerRespawn.killerId);
                if (killer && !killer.dead) return killer;
                return this.getLeader();
            }
            if (this.manual) return this.getPlayer() || this.getLeader();
            const mode = this.config.camera || 'player';
            if (mode === 'leader') return this.getLeader() || this.getPlayer();
            if (mode === 'director') {
                const current = this.getPlanetById(this.cameraTargetId);
                if (current && !current.dead) return current;
                return this.getLeader() || this.getPlayer();
            }
            return this.getPlayer() || this.getLeader();
        }

        respawnNow() {
            if (!this.playerRespawn) return false;
            this.playerRespawn = null;
            this.deathCard = null;
            this._respawnPlayer();
            return true;
        }

        _respawnPlayer() {
            const player = this._spawnPlanet({
                isPlayer: true,
                name: (this.config.playerName || 'Voyager').trim() || 'Voyager',
                surface: this._pickSurface(this.config.surface),
                palette: this._pickPalette(this.config.palette),
                mass: 100,
                protect: 5.0,
            });
            this.playerId = player.id;
            if (this.manual || this.config.camera === 'player') this.cameraTargetId = player.id;
            return player;
        }

        applyPlayerAppearance() {
            const p = this.getPlayer();
            if (!p) return;
            p.name = (this.config.playerName || 'Voyager').trim() || 'Voyager';
            if (this.config.surface !== 'random') p.surface = this._pickSurface(this.config.surface);
            if (this.config.palette !== 'random') p.palette = this._pickPalette(this.config.palette);
        }

        setDensity(density) {
            this.density = clamp(density, 0.35, 1);
            // Trim/grow gradually without resetting the scene
            const targetRocks = this.targetAsteroidCount();
            if (this.asteroids.length > targetRocks + 40) {
                this.asteroids.length = targetRocks + 40;
            }
        }

        setManual(on) {
            this.manual = !!on;
            if (this.manual) {
                this.deathCard = null;
                const p = this.getPlayer();
                if (p) this.cameraTargetId = p.id;
            } else {
                this.manualInput.boost = false;
                this.manualInput.ring = false;
            }
        }

        setManualInput({ x, y, boost, ring }) {
            if (x !== undefined) this.manualInput.x = x;
            if (y !== undefined) this.manualInput.y = y;
            if (boost !== undefined) this.manualInput.boost = !!boost;
            if (ring) this.manualInput.ring = true;
        }

        triggerRingNow() {
            const p = this.getPlayer();
            if (!p || p.dead) return false;
            return this._activateRing(p);
        }

        // ---- Cosmic Events --------------------------------------------------
        triggerCosmicEvent(kind = null) {
            if (this.collapse) return null;
            const chosen = EVENT_KINDS.includes(kind)
                ? kind
                : EVENT_KINDS[Math.floor(this.rng() * EVENT_KINDS.length)];
            const focus = this.getCameraTarget();
            // Spawn within an interesting reachable distance of the camera target
            const ang = this.rng() * TAU;
            const dist = 700 + this.rng() * 1400;
            const x = wrap((focus ? focus.x : this.size * 0.5) + Math.cos(ang) * dist, this.size);
            const y = wrap((focus ? focus.y : this.size * 0.5) + Math.sin(ang) * dist, this.size);

            let ev;
            if (chosen === 'shower') {
                ev = { id: this.nextEventId++, kind: 'shower', x, y, radius: 900, left: 22, spawnAcc: 0 };
            } else if (chosen === 'comet') {
                const dir = this.rng() * TAU;
                ev = {
                    id: this.nextEventId++, kind: 'comet', x, y,
                    vx: Math.cos(dir) * 440, vy: Math.sin(dir) * 440,
                    radius: 34, left: 28, winner: null, reward: 2500,
                };
            } else if (chosen === 'gates') {
                const sep = this.size * (0.32 + this.rng() * 0.18);
                const gAng = this.rng() * TAU;
                ev = {
                    id: this.nextEventId++, kind: 'gates', x, y,
                    other: { x: wrap(x + Math.cos(gAng) * sep, this.size), y: wrap(y + Math.sin(gAng) * sep, this.size) },
                    radius: 110, left: 32,
                };
            } else if (chosen === 'nova') {
                ev = { id: this.nextEventId++, kind: 'nova', x, y, radius: 60, maxRadius: 1350, charge: 5.0, blasted: false, left: 11 };
            } else {
                ev = { id: this.nextEventId++, kind: 'anomaly', x, y, radius: 920, left: 28 };
            }

            this.cosmic = ev;
            this.nextCosmicAt = this.time + ev.left + this._eventInterval();
            return ev;
        }

        // Showcase hotkey (B): promote the biggest planet (or player) into a Black Hole now.
        triggerBlackHoleShowcase() {
            if (this.collapse) return this.collapse;
            const target = (this.manual ? this.getPlayer() : this.getLeader()) || this.planets[0];
            if (!target) return null;
            this._setMass(target, STAGES[6].mass + 12000);
            target.protect = 0;
            this._startCollapse(target);
            this.cameraTargetId = target.id;
            return this.collapse;
        }

        _startCollapse(triggerPlanet) {
            if (this.collapse) return;
            this.cosmic = null;
            this.collapse = {
                elapsed: 0,
                duration: 18,
                pull: 1,
                done: false,
                triggerId: triggerPlanet.id,
                winner: null,
            };
        }

        // ---- Ability Execution ----------------------------------------------
        _activateRing(p) {
            if (p.stage >= 6 || p.ringCooldown > 0 || p.mass < 130) return false;
            const cost = p.mass * 0.10;
            this._setMass(p, Math.max(100, p.mass - cost));
            const count = 10;
            p.ring = {
                orbit: p.radius * 1.62 + 18,
                rockRadius: Math.max(9, p.radius * 0.19),
                angle: this.rng() * TAU,
                mask: (1 << count) - 1,
                count,
                left: 7.5,
            };
            p.ringCooldown = 10.5;
            return true;
        }

        _setMass(p, newMass) {
            const prevStage = p.stage;
            p.mass = Math.max(100, newMass);
            if (p.mass > p.peakMass) p.peakMass = p.mass;
            p.stage = stageForMass(p.mass);
            p.radius = radiusForMass(p.mass);
            p.pullRadius = pullRadiusFor(p.radius, p.stage);
            if (p.ring) {
                p.ring.orbit = p.radius * 1.62 + 18;
                p.ring.rockRadius = Math.max(9, p.radius * 0.19);
            }
            if (p.stage > prevStage) {
                this.vfx.push({ kind: 'evolve', x: p.x, y: p.y, radius: p.radius, palette: p.palette, stage: p.stage, age: 0, dur: 0.75 });
                if (p.stage === 6) {
                    p.ring = null;
                    p.boosting = false;
                    p.boostAngle = null;
                    if (p.blackHoleTime == null) p.blackHoleTime = this.time - p.bornAt;
                    this._startCollapse(p);
                }
            }
        }

        // ---- Main Fixed-Timestep Update (60 Hz) -----------------------------
        step(dt = STEP_DT) {
            const pace = clamp(this.config.pace || 1.2, 0.5, 2.5);
            const simDt = dt * (0.75 + 0.25 * pace);
            this.time += simDt;

            // Advance round-over celebration before seeding next universe
            if (this.roundOver) {
                this.roundOver.left -= dt;
                this._stepVfx(dt);
                if (this.roundOver.left <= 0) {
                    this.round++;
                    this._initUniverse();
                }
                return;
            }

            if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.2);

            if (this.playerRespawn) {
                this.playerRespawn.left -= dt;
                if (this.deathCard) this.deathCard.left = Math.max(0, this.playerRespawn.left);
                if (this.playerRespawn.left <= 0) {
                    this.playerRespawn = null;
                    this.deathCard = null;
                    if (!this.collapse) this._respawnPlayer();
                }
            } else if (this.deathCard) {
                this.deathCard.left -= dt;
                if (this.deathCard.left <= 0) this.deathCard = null;
            }

            // Rebuild spatial grids
            this.planetGrid.clear();
            this.rockGrid.clear();
            const heavy = [];
            for (let i = 0; i < this.planets.length; i++) {
                const p = this.planets[i];
                this.planetGrid.insert(p);
                if (p.stage >= 3 || this.collapse) heavy.push(p);
            }
            for (let i = 0; i < this.asteroids.length; i++) {
                this.rockGrid.insert(this.asteroids[i]);
            }

            // Cosmic events
            this._stepCosmic(simDt);

            // Collapse progression
            if (this.collapse) {
                this.collapse.elapsed += dt;
                const progress = clamp(this.collapse.elapsed / this.collapse.duration, 0, 1);
                this.collapse.pull = 1 + progress * progress * 14;
            }

            // Step planets: AI / input, gravity, integration, abilities
            for (let i = 0; i < this.planets.length; i++) {
                const p = this.planets[i];
                // Constant, calm, silky-smooth spin independent of mass growth
                p.spin = (p.spin + SPIN_RATE * dt) % TAU;
                p.moonAngle = (p.moonAngle + 0.55 * dt) % TAU;
                if (p.protect > 0) p.protect = Math.max(0, p.protect - dt);
                if (p.ringCooldown > 0) p.ringCooldown = Math.max(0, p.ringCooldown - dt);
                if (p.warpCooldown > 0) p.warpCooldown = Math.max(0, p.warpCooldown - dt);
                if (p.stage === 4 || p.stage === 5) {
                    const dir = p.stage === 5 ? 1 : -1;
                    p.pulsarMix = clamp(p.pulsarMix + (dir * dt) / 1.15, 0, 1);
                } else {
                    p.pulsarMix = 0;
                }

                if (p.ring) {
                    p.ring.angle = (p.ring.angle + 2.35 * simDt) % TAU;
                    p.ring.left -= dt;
                    if (p.ring.left <= 0 || p.ring.mask === 0) p.ring = null;
                }

                if (p.isPlayer && this.manual) {
                    this._applyManualControl(p);
                } else {
                    this._stepNpcBrain(p, dt, heavy);
                }

                this._integratePlanet(p, simDt, dt, heavy);
            }

            // Step asteroids (pulled into nearby gravity wells & eaten)
            this._stepAsteroids(simDt, dt, heavy, pace);

            // Planet-vs-planet consumption & asteroid ring collisions
            this._resolvePlanetCollisions(pace);

            // Clean dead entities and maintain ecosystem population
            this._maintainPopulation(pace);

            // Director camera selection & smooth tracking
            this._stepCamera(dt);

            // Step visual effects
            this._stepVfx(dt);
        }

        _applyManualControl(p) {
            const inp = this.manualInput;
            const len = Math.hypot(inp.x, inp.y);
            if (len > 0.01) {
                const s = Math.min(1, len);
                p.dirX = (inp.x / len) * s;
                p.dirY = (inp.y / len) * s;
            } else {
                p.dirX = 0;
                p.dirY = 0;
            }
            p.boosting = inp.boost && p.stage < 6 && p.mass >= 115;
            if (inp.ring) {
                inp.ring = false;
                this._activateRing(p);
            }
        }

        _stepNpcBrain(p, dt, heavy) {
            const prof = DIFFICULTIES[this.config.difficulty] || DIFFICULTIES.normal;
            // Learning NPCs sharpen their reactions, hunting, and slingshot skill as they survive and grow
            if (p.personality === 'learning' && p.skill < 1) {
                p.skill = Math.min(1, p.skill + dt * 0.012);
            }
            p.thinkTimer -= dt;
            if (p.aiBoostTimer > 0) p.aiBoostTimer = Math.max(0, p.aiBoostTimer - dt);
            if (p.thinkTimer > 0) {
                p.boosting = p.aiBoostTimer > 0 && p.stage < 6 && p.mass >= 135;
                return;
            }
            const rookieDelay = p.personality === 'learning' ? (1 - p.skill) * 0.14 : 0;
            p.thinkTimer = prof.thinkBase + rookieDelay + this.rng() * 0.07;

            const size = this.size;
            const kind = p.personality;
            const skill = p.skill;
            let threatX = 0, threatY = 0, nearestThreatDist = Infinity;
            let prey = null, preyScore = -Infinity;
            const radarScale = kind === 'avoidant' ? 1.32 : kind === 'aggressive' ? 1.18 : kind === 'passive' ? 0.72 : 1.0;
            const scanR = Math.min(1550, Math.max(620, p.radius * 5.2 * radarScale));

            this.planetGrid.query(p.x, p.y, scanR, other => {
                if (other === p || other.dead) return;
                const dx = delta(other.x - p.x, size);
                const dy = delta(other.y - p.y, size);
                const dist = Math.hypot(dx, dy);
                if (dist < 1 || dist > scanR) return;
                const gap = dist - (p.radius + other.radius);

                const threatRatio = kind === 'avoidant' ? 1.01 : kind === 'aggressive' ? 1.14 : 1.04;
                if (other.mass > p.mass * threatRatio && (other.protect <= 0 || this.collapse)) {
                    const urgency = 1 / Math.max(36, gap + 55);
                    threatX -= (dx / dist) * urgency;
                    threatY -= (dy / dist) * urgency;
                    if (gap < nearestThreatDist) nearestThreatDist = gap;
                } else if (kind !== 'passive' && p.mass > other.mass * 1.12 && other.protect <= 0 && p.protect <= 0) {
                    const baseAggro = kind === 'aggressive' ? 1.8
                        : kind === 'opportunist' ? (other.boosting || other.slingshot ? 1.65 : 0.75)
                        : kind === 'avoidant' ? 0.35
                        : kind === 'learning' ? 0.4 + 1.1 * skill
                        : 1.05;
                    const score = (other.mass / Math.max(70, dist)) * baseAggro * prof.aggroMul;
                    if (score > preyScore) { preyScore = score; prey = { dx, dy, dist, gap, other }; }
                }
            });

            // Also respect long-range giants/black holes in heavy[]
            for (let i = 0; i < heavy.length; i++) {
                const other = heavy[i];
                if (other === p || other.dead || other.mass <= p.mass * 1.05) continue;
                const dx = delta(other.x - p.x, size);
                const dy = delta(other.y - p.y, size);
                const dist = Math.hypot(dx, dy);
                if (dist > 1 && dist < other.pullRadius * 1.15) {
                    const gap = dist - (p.radius + other.radius);
                    const w = 1.65 / Math.max(48, gap + 75);
                    threatX -= (dx / dist) * w;
                    threatY -= (dy / dist) * w;
                    if (gap < nearestThreatDist) nearestThreatDist = gap;
                }
            }

            // Avoid charging supernova
            const ev = this.cosmic;
            if (ev && ev.kind === 'nova' && ev.charge > 0) {
                const dx = delta(ev.x - p.x, size);
                const dy = delta(ev.y - p.y, size);
                const dist = Math.hypot(dx, dy);
                if (dist > 1 && dist < 940) {
                    threatX -= (dx / dist) * 0.045;
                    threatY -= (dy / dist) * 0.045;
                }
            }

            let tx, ty;
            const threatMag = Math.hypot(threatX, threatY);
            const fleeDist = (kind === 'avoidant' ? 500 : kind === 'aggressive' ? 240 : kind === 'passive' ? 390 : 340) * prof.fleeMul;

            if (threatMag > 0.0018 && nearestThreatDist < fleeDist) {
                // Fleeing! Slingshotters (and experienced learners) angle tangentially around giants to whip away faster.
                let fx = threatX / threatMag;
                let fy = threatY / threatMag;
                const canSlingshot = kind === 'slingshotter' || (kind === 'learning' && skill > 0.65);
                if (canSlingshot && nearestThreatDist > 75) {
                    const side = (p.id & 1) ? 1 : -1;
                    const rx = fx * 0.62 - fy * 0.78 * side;
                    const ry = fy * 0.62 + fx * 0.78 * side;
                    fx = rx; fy = ry;
                }
                tx = fx; ty = fy;

                // Escape through a nearby wormhole if cornered
                if (ev && ev.kind === 'gates' && p.warpCooldown <= 0 && (kind !== 'learning' || skill > 0.4)) {
                    for (const g of [ev, ev.other]) {
                        const gx = delta(g.x - p.x, size), gy = delta(g.y - p.y, size);
                        const gd = Math.hypot(gx, gy);
                        if (gd < 380 && gd > 1) { tx = gx / gd; ty = gy / gd; break; }
                    }
                }

                // Pop asteroid shield defensively when a bigger predator closes in
                const ringRange = kind === 'avoidant' ? 165 : 120;
                const ringOdds = prof.ringChance * (kind === 'avoidant' ? 1.35 : kind === 'passive' ? 0.55 : kind === 'learning' ? skill : 1.0);
                if (nearestThreatDist < ringRange && !p.ring && p.ringCooldown <= 0 && p.mass > 220 && this.rng() < ringOdds) {
                    this._activateRing(p);
                }
                // Short boost burst to break away from gravity well
                const fleeBoostOdds = prof.boostChance * (kind === 'passive' ? 0.4 : kind === 'learning' ? skill : 1.05);
                if (nearestThreatDist < 175 && p.mass > 165 && p.aiBoostTimer <= 0 && this.rng() < fleeBoostOdds) {
                    p.aiBoostTimer = 0.42 + this.rng() * 0.45;
                }
            } else if (ev && ev.kind === 'comet' && !ev.winner && kind !== 'passive' && Math.hypot(delta(ev.x - p.x, size), delta(ev.y - p.y, size)) < 1400) {
                // Chase the Golden Comet!
                const dx = delta(ev.x - p.x, size);
                const dy = delta(ev.y - p.y, size);
                const d = Math.hypot(dx, dy) || 1;
                tx = dx / d; ty = dy / d;
                if (d < 480 && p.mass > 180 && p.aiBoostTimer <= 0 && this.rng() < prof.boostChance) p.aiBoostTimer = 0.55;
            } else if (prey && (kind === 'aggressive' || prey.gap < (kind === 'avoidant' ? 140 : 300) * prof.aggroMul)) {
                // Hunt smaller rival (aggressive hunters lead their target slightly!)
                let aimX = prey.dx, aimY = prey.dy;
                if ((kind === 'aggressive' || (kind === 'learning' && skill > 0.7)) && prey.dist > 60) {
                    const lead = Math.min(0.45, prey.dist / 650);
                    aimX += (prey.other.vx - p.vx) * lead;
                    aimY += (prey.other.vy - p.vy) * lead;
                }
                const ad = Math.hypot(aimX, aimY) || 1;
                tx = aimX / ad;
                ty = aimY / ad;
                const huntBoostOdds = prof.boostChance * (kind === 'aggressive' ? 1.45 : kind === 'slingshotter' ? 1.15 : kind === 'learning' ? skill : 0.9);
                if (prey.gap < 260 && p.mass > prey.other.mass * 1.22 && p.mass > 180 && p.aiBoostTimer <= 0 && this.rng() < huntBoostOdds) {
                    p.aiBoostTimer = 0.44 + this.rng() * 0.42;
                }
            } else {
                // Forage for asteroids (opportunists prioritize ember trails & shower meteors!)
                let bestRock = null, bestScore = -Infinity;
                const rockScan = Math.min(780, Math.max(380, p.radius * 4.2));
                this.rockGrid.query(p.x, p.y, rockScan, a => {
                    if (a.dead) return;
                    const dx = delta(a.x - p.x, size);
                    const dy = delta(a.y - p.y, size);
                    const d = Math.hypot(dx, dy);
                    if (d < 1 || d > rockScan) return;
                    const bonus = a.kind === 2 ? 2.5 : a.kind === 1 ? (kind === 'opportunist' ? 2.8 : 1.5) : 1.0;
                    const sc = (a.mass * bonus) / (d + 40);
                    if (sc > bestScore) { bestScore = sc; bestRock = { dx, dy, d }; }
                });
                if (bestRock) {
                    tx = bestRock.dx / bestRock.d;
                    ty = bestRock.dy / bestRock.d;
                } else {
                    p.wanderAngle += (this.rng() - 0.5) * 0.9;
                    tx = Math.cos(p.wanderAngle);
                    ty = Math.sin(p.wanderAngle);
                }
            }

            // Rookie learning NPCs wobble slightly while steering until they gain experience
            if (kind === 'learning' && skill < 0.75) {
                const wobble = (1 - skill) * 0.38;
                tx += (this.rng() - 0.5) * wobble;
                ty += (this.rng() - 0.5) * wobble;
            }

            // Smooth steering direction slightly so NPCs don't jitter
            const turnBlend = kind === 'learning' ? 0.32 + 0.30 * skill : 0.58;
            p.dirX += (tx - p.dirX) * turnBlend;
            p.dirY += (ty - p.dirY) * turnBlend;
            const dl = Math.hypot(p.dirX, p.dirY);
            if (dl > 1) { p.dirX /= dl; p.dirY /= dl; }
            p.boosting = p.aiBoostTimer > 0 && p.stage < 6 && p.mass >= 135;
        }

        _integratePlanet(p, simDt, dt, heavy) {
            const size = this.size;
            const ev = this.cosmic;
            let gx = 0, gy = 0;

            // Check if inside Reverse Gravity anomaly
            let gravitySign = 1;
            if (ev && ev.kind === 'anomaly') {
                const adx = delta(p.x - ev.x, size);
                const ady = delta(p.y - ev.y, size);
                const adist = Math.hypot(adx, ady);
                if (adist < ev.radius && adist > 1) {
                    gravitySign = -1;
                    // Gentle outward antigravity push
                    const push = 160 * (1 - adist / ev.radius);
                    gx += (adx / adist) * push;
                    gy += (ady / adist) * push;
                }
            }

            // Gravitational pull from nearby larger planets (and all heavy bodies / black holes)
            const seen = new Set();
            const addGravity = other => {
                if (other === p || other.dead || seen.has(other.id)) return;
                seen.add(other.id);
                if (!this.collapse && other.mass <= p.mass * 1.08) return;
                if (this.collapse && other.stage < 6 && other.mass <= p.mass * 1.08) return;

                const dx = delta(other.x - p.x, size);
                const dy = delta(other.y - p.y, size);
                const dist = Math.hypot(dx, dy);
                if (dist < 1) return;

                const isCollapsePull = this.collapse && other.stage === 6 && p.stage < 6;
                const maxR = isCollapsePull ? size * 0.72 : other.pullRadius;
                if (dist > maxR) return;

                const falloff = isCollapsePull ? 1.0 : Math.pow(1 - dist / maxR, 1.35);
                const massTerm = Math.pow(other.mass, 0.52);
                const soften = other.radius * 0.85 + 35;
                const strength = isCollapsePull
                    ? (280 + 520 * this.collapse.pull) * (massTerm / Math.max(120, dist * 0.35 + soften))
                    : 5200 * massTerm * falloff / (dist * dist * 0.04 + soften * soften * 0.32);
                const cap = isCollapsePull ? 1600 : 480;
                const accel = Math.min(cap, strength) * (isCollapsePull ? 1 : gravitySign);
                gx += (dx / dist) * accel;
                gy += (dy / dist) * accel;
            };

            this.planetGrid.query(p.x, p.y, Math.min(1100, p.radius * 4 + 450), addGravity);
            for (let i = 0; i < heavy.length; i++) addGravity(heavy[i]);

            // Boost mass cost & ember trail spawning
            const fMag = Math.hypot(p.dirX, p.dirY);
            const vBase = baseSpeedFor(p.radius, p.stage);
            const wDrag = 1.65;
            const steerC = steeringRateFor(p.radius);
            let boostAccel = 0;

            if (p.boosting && p.stage < 6 && p.mass >= 115 && fMag > 0.05) {
                const spent = Math.min(p.mass - 100, p.mass * 0.05 * dt);
                if (spent > 0) {
                    this._setMass(p, p.mass - spent);
                    boostAccel = (vBase * 1.15 * wDrag) / fMag;
                    p.boostAngle = Math.atan2(p.dirY, p.dirX);
                    p.trailTimer += dt;
                    if (p.trailTimer >= 0.16 && this.asteroids.length < this.targetAsteroidCount() + 180) {
                        p.trailTimer = 0;
                        const bx = p.x - Math.cos(p.boostAngle) * (p.radius * 1.15 + 10);
                        const by = p.y - Math.sin(p.boostAngle) * (p.radius * 1.15 + 10);
                        const emberMass = Math.max(8, Math.round(p.mass * 0.0055));
                        this._spawnAsteroid(
                            1, bx, by, emberMass,
                            -Math.cos(p.boostAngle) * 55 + (this.rng() - 0.5) * 28,
                            -Math.sin(p.boostAngle) * 55 + (this.rng() - 0.5) * 28,
                            p.id
                        );
                    }
                } else {
                    p.boosting = false;
                    p.boostAngle = null;
                }
            } else {
                p.boostAngle = null;
            }

            // Space Pulls velocity & slingshot-preservation integration
            const retain = slingshotRetention(p.radius, p.stage);
            const forwardDot = fMag > 0.01 ? (p.vx * p.dirX + p.vy * p.dirY) / fMag : 0;
            const excess = boostAccel ? 0 : Math.max(0, forwardDot - vBase) * retain;
            const targetW = boostAccel + (vBase + excess) * wDrag;

            p.vx += (gx + steerC * (p.dirX * targetW - p.vx * wDrag)) * simDt;
            p.vy += (gy + steerC * (p.dirY * targetW - p.vy * wDrag)) * simDt;

            // Speed safety cap
            const speed = Math.hypot(p.vx, p.vy);
            const maxSpeed = vBase * 2.85;
            if (speed > maxSpeed) {
                const sc = maxSpeed / speed;
                p.vx *= sc;
                p.vy *= sc;
            }

            p.x = wrap(p.x + p.vx * simDt, size);
            p.y = wrap(p.y + p.vy * simDt, size);

            // Detect gravitational slingshot charge & release for cyan speed-streak VFX
            const gMag = Math.hypot(gx, gy);
            const curSpeed = Math.hypot(p.vx, p.vy);
            let perpG = 0;
            if (gMag > 35 && curSpeed > 80) {
                const cross = Math.abs(gx * p.vy - gy * p.vx) / (gMag * curSpeed);
                perpG = gMag * cross;
            }
            const charging = perpG > 55 && curSpeed > vBase * 0.85;
            const whipping = !p.boosting && curSpeed > vBase * 1.24;
            if (charging || whipping || p.slingshot) {
                const sl = p.slingshot || { angle: Math.atan2(p.vy, p.vx), charge: 0, release: 0 };
                sl.angle = Math.atan2(p.vy, p.vx);
                sl.charge = clamp(sl.charge + (charging ? dt * 2.4 : -dt * 2.6), 0, 1);
                sl.release = clamp(sl.release + (whipping ? dt * 3.0 : -dt * 2.1), 0, 1);
                p.slingshot = (sl.charge > 0.02 || sl.release > 0.02) ? sl : null;
            }
        }

        _stepAsteroids(simDt, dt, heavy, pace) {
            const size = this.size;
            const pickupScale = 0.85 + 0.35 * pace;
            for (let i = 0; i < this.asteroids.length; i++) {
                const a = this.asteroids[i];
                if (a.dead) continue;
                if (a.life !== Infinity) {
                    a.life -= dt;
                    if (a.life <= 0) { a.dead = true; continue; }
                }

                if (a.ownerSafe > 0) a.ownerSafe = Math.max(0, a.ownerSafe - dt);

                // Pull asteroids into nearby planets (and collapse black holes)
                let eatenBy = null;
                const checkPlanet = p => {
                    if (p.dead || eatenBy) return;
                    if (a.ownerSafe > 0 && p.id === a.ownerId) return;
                    const dx = delta(p.x - a.x, size);
                    const dy = delta(p.y - a.y, size);
                    const dist = Math.hypot(dx, dy);
                    if (dist < p.radius + a.radius) {
                        eatenBy = p;
                        return;
                    }
                    const pullR = (this.collapse && p.stage === 6) ? size * 0.65 : p.pullRadius * 0.82;
                    if (dist < pullR && dist > 1) {
                        const f = (this.collapse && p.stage === 6)
                            ? 650 * this.collapse.pull
                            : 320 * (1 - dist / pullR);
                        a.vx += (dx / dist) * f * simDt;
                        a.vy += (dy / dist) * f * simDt;
                    }
                };

                this.planetGrid.query(a.x, a.y, 460, checkPlanet);
                if (!eatenBy && this.collapse) {
                    for (let h = 0; h < heavy.length; h++) {
                        if (heavy[h].stage === 6) checkPlanet(heavy[h]);
                    }
                }

                if (eatenBy) {
                    a.dead = true;
                    // Stage-aware asteroid yield so larger stages still feel rewarding while hunting
                    const stageBonus = 1 + eatenBy.stage * 0.45;
                    const gain = a.mass * stageBonus * pickupScale;
                    this._setMass(eatenBy, eatenBy.mass + gain);
                    continue;
                }

                // Gentle drag on ambient asteroids so orbits look graceful
                if (a.kind !== 2) {
                    const damp = Math.exp(-0.55 * simDt);
                    a.vx *= damp;
                    a.vy *= damp;
                }
                a.x = wrap(a.x + a.vx * simDt, size);
                a.y = wrap(a.y + a.vy * simDt, size);
            }
        }

        _resolvePlanetCollisions(pace) {
            const size = this.size;
            const collapsing = !!this.collapse;
            for (let i = 0; i < this.planets.length; i++) {
                const p = this.planets[i];
                if (p.dead) continue;

                const queryR = p.radius * 2.5 + 220;
                this.planetGrid.query(p.x, p.y, queryR, other => {
                    if (other === p || other.dead || p.dead) return;
                    const dx = delta(other.x - p.x, size);
                    const dy = delta(other.y - p.y, size);
                    const dist = Math.hypot(dx, dy);

                    // 1. Asteroid Shield (ring) knockback & individual rock shatter
                    if (p.ring && p.ring.mask && dist < p.ring.orbit + p.ring.rockRadius + other.radius) {
                        this._checkRingHit(p, other, dx, dy);
                    }

                    // 2. Planet consumption (only check once per pair: heavier eats lighter)
                    if (p.mass > other.mass && canConsume(p, other, dist, collapsing)) {
                        this._consumePlanet(p, other, pace);
                    }
                });
            }
        }

        _checkRingHit(owner, rival, dx, dy) {
            const ring = owner.ring;
            if (!ring || !ring.mask) return;
            const size = this.size;
            for (let k = 0; k < ring.count; k++) {
                if (!(ring.mask & (1 << k))) continue;
                const ang = ring.angle + (TAU * k) / ring.count;
                const rx = Math.cos(ang) * ring.orbit;
                const ry = Math.sin(ang) * ring.orbit;
                const rDist = Math.hypot(dx - rx, dy - ry);
                if (rDist < ring.rockRadius + rival.radius) {
                    ring.mask &= ~(1 << k);
                    const pushD = Math.hypot(dx, dy) || 1;
                    const impulse = 460 + owner.radius * 1.4;
                    rival.vx += (dx / pushD) * impulse;
                    rival.vy += (dy / pushD) * impulse;
                    this.vfx.push({
                        kind: 'shatter',
                        x: wrap(owner.x + rx, size),
                        y: wrap(owner.y + ry, size),
                        radius: ring.rockRadius * 1.5,
                        age: 0,
                        dur: 0.36,
                    });
                }
            }
        }

        _consumePlanet(eater, victim, pace) {
            // Compute victim's rank before removal for the Cosmic Postcard
            let rank = 1;
            let total = 0;
            if (victim.isPlayer) {
                for (let i = 0; i < this.planets.length; i++) {
                    const o = this.planets[i];
                    if (o.dead) continue;
                    total++;
                    if (o.mass > victim.mass) rank++;
                }
            }

            victim.dead = true;
            eater.eaten++;
            if (eater.personality === 'learning') eater.skill = Math.min(1, eater.skill + 0.14);
            const bonus = 1 + 0.12 * Math.max(0, pace - 1);
            this._setMass(eater, eater.mass + victim.mass * bonus);
            this.vfx.push({
                kind: victim.isPlayer ? 'player-eat' : 'eat',
                x: victim.x,
                y: victim.y,
                radius: victim.radius,
                seed: victim.id,
                palette: victim.palette,
                age: 0,
                dur: victim.isPlayer ? 1.15 : 0.85,
            });

            if (victim.isPlayer && !this.collapse) {
                const duration = this.manual ? 3.8 : 2.8;
                const run = {
                    peakMass: victim.peakMass,
                    eaten: victim.eaten,
                    timeAlive: this.time - victim.bornAt,
                    blackHoleTime: victim.blackHoleTime,
                    eatenBy: eater.name,
                    killerStage: STAGES[eater.stage].name,
                    rank,
                    total: Math.max(rank, total),
                    victimName: victim.name,
                    victimSurface: victim.surface,
                    victimPalette: victim.palette,
                    manual: this.manual,
                };
                this.shake = 1.0;
                this.playerRespawn = { left: duration, killerId: eater.id };
                if (this.manual || this.config.camera === 'player') {
                    this.deathCard = { ...run, left: duration, duration };
                }
                if (this.manual) this.recordsQueue.push(run);
            }
        }

        _stepCosmic(dt) {
            const ev = this.cosmic;
            if (!ev) {
                if (!this.collapse && this.time >= this.nextCosmicAt && this.config.events !== 'off') {
                    this.triggerCosmicEvent();
                }
                return;
            }

            ev.left -= dt;
            const size = this.size;

            if (ev.kind === 'shower') {
                ev.spawnAcc += dt * (4.5 * (0.4 + 0.6 * this.density));
                while (ev.spawnAcc >= 1) {
                    ev.spawnAcc -= 1;
                    if (this.asteroids.length < this.targetAsteroidCount() + 180) {
                        const a = this.rng() * TAU;
                        const r = Math.sqrt(this.rng()) * ev.radius;
                        const sx = ev.x + Math.cos(a) * r;
                        const sy = ev.y + Math.sin(a) * r;
                        const dir = 0.65 + (this.rng() - 0.5) * 0.45;
                        const spd = 290 + this.rng() * 140;
                        this._spawnAsteroid(2, sx, sy, null, Math.cos(dir) * spd, Math.sin(dir) * spd);
                    }
                }
            } else if (ev.kind === 'comet' && !ev.winner) {
                ev.x = wrap(ev.x + ev.vx * dt, size);
                ev.y = wrap(ev.y + ev.vy * dt, size);
                this.planetGrid.query(ev.x, ev.y, 380, p => {
                    if (ev.winner || p.dead || p.protect > 0) return;
                    const d = Math.hypot(delta(p.x - ev.x, size), delta(p.y - ev.y, size));
                    if (d < p.radius + ev.radius + 14) {
                        const reward = Math.max(ev.reward, Math.round(p.mass * 0.08));
                        this._setMass(p, p.mass + reward);
                        ev.winner = p.name;
                        ev.left = Math.min(ev.left, 4.0);
                        this.vfx.push({ kind: 'eat', x: ev.x, y: ev.y, radius: 56, seed: ev.id, age: 0, dur: 0.85 });
                    }
                });
            } else if (ev.kind === 'gates') {
                const pairs = [[ev, ev.other], [ev.other, ev]];
                for (const [entry, exit] of pairs) {
                    this.planetGrid.query(entry.x, entry.y, ev.radius + 260, p => {
                        if (p.dead || p.warpCooldown > 0) return;
                        const d = Math.hypot(delta(p.x - entry.x, size), delta(p.y - entry.y, size));
                        if (d < ev.radius * 0.72 + p.radius * 0.35) {
                            const ox = p.x, oy = p.y;
                            const outAng = Math.atan2(p.vy, p.vx) || 0;
                            p.x = wrap(exit.x + Math.cos(outAng) * (ev.radius + p.radius * 0.45), size);
                            p.y = wrap(exit.y + Math.sin(outAng) * (ev.radius + p.radius * 0.45), size);
                            p.warpCooldown = 2.6;
                            this.vfx.push({
                                kind: 'warp',
                                planetId: p.id,
                                fromX: ox, fromY: oy,
                                toX: p.x, toY: p.y,
                                radius: Math.max(48, p.radius),
                                age: 0, dur: 0.68,
                            });
                        }
                    });
                }
            } else if (ev.kind === 'nova') {
                if (ev.charge > 0) {
                    ev.charge = Math.max(0, ev.charge - dt);
                    if (ev.charge === 0 && !ev.blasted) {
                        ev.blasted = true;
                        // Scatter bonus rich ember debris from the supernova
                        for (let k = 0; k < 22; k++) {
                            const a = (TAU * k) / 22 + this.rng() * 0.2;
                            const spd = 220 + this.rng() * 180;
                            this._spawnAsteroid(1, ev.x + Math.cos(a) * 60, ev.y + Math.sin(a) * 60, 140 + Math.floor(this.rng() * 140), Math.cos(a) * spd, Math.sin(a) * spd);
                        }
                    }
                } else {
                    const prevR = ev.radius;
                    ev.radius = Math.min(ev.maxRadius, ev.radius + 360 * dt);
                    // Blast planets crossed by the shockwave front radially outward
                    this.planetGrid.query(ev.x, ev.y, ev.radius + 140, p => {
                        if (p.dead || p.stage === 6) return;
                        const dx = delta(p.x - ev.x, size);
                        const dy = delta(p.y - ev.y, size);
                        const d = Math.hypot(dx, dy) || 1;
                        if (d >= prevR - p.radius && d <= ev.radius + p.radius * 0.5) {
                            const kick = 520 * (1 - 0.55 * (d / ev.maxRadius));
                            p.vx += (dx / d) * kick;
                            p.vy += (dy / d) * kick;
                        }
                    });
                }
            }

            if (ev.left <= 0) this.cosmic = null;
        }

        _maintainPopulation(pace) {
            // Compact dead asteroids
            let w = 0;
            for (let i = 0; i < this.asteroids.length; i++) {
                if (!this.asteroids[i].dead) this.asteroids[w++] = this.asteroids[i];
            }
            this.asteroids.length = w;

            // Compact dead planets
            let pw = 0;
            let playerAlive = false;
            for (let i = 0; i < this.planets.length; i++) {
                const p = this.planets[i];
                if (!p.dead) {
                    this.planets[pw++] = p;
                    if (p.isPlayer) playerAlive = true;
                }
            }
            this.planets.length = pw;

            // During Universe Collapse: no respawns; end round when one survivor remains or timer ends
            if (this.collapse) {
                if (this.planets.length <= 1 || this.collapse.elapsed >= this.collapse.duration) {
                    const winner = this.getLeader();
                    if (winner) {
                        for (let i = 0; i < this.planets.length; i++) {
                            if (this.planets[i] !== winner) {
                                winner.mass += this.planets[i].mass;
                                winner.eaten++;
                            }
                        }
                        this._setMass(winner, winner.mass);
                        this.planets = [winner];
                        this.asteroids.length = 0;
                        this.vfx.push({ kind: 'collapse-boom', x: winner.x, y: winner.y, radius: winner.radius * 2.2, age: 0, dur: 1.4 });
                        this.recordsQueue.push({
                            peakMass: winner.peakMass,
                            eaten: winner.eaten,
                            blackHoleTime: winner.blackHoleTime ?? (this.time - winner.bornAt),
                            collapseWinner: { name: winner.name, mass: winner.mass, manual: winner.isPlayer && this.manual },
                        });
                        this.roundOver = {
                            winnerName: winner.name,
                            winnerMass: winner.mass,
                            winnerEaten: winner.eaten,
                            winnerSurface: winner.surface,
                            winnerPalette: winner.palette,
                            isPlayer: winner.isPlayer,
                            round: this.round,
                            left: 4.5,
                            duration: 4.5,
                        };
                    } else {
                        this.roundOver = { winnerName: 'The Void', winnerMass: 0, winnerEaten: 0, winnerSurface: 3, winnerPalette: 0, isPlayer: false, round: this.round, left: 3.5, duration: 3.5 };
                    }
                    this.collapse.done = true;
                }
                return;
            }

            // Respawn main planet only once post-death downtime expires
            if (!playerAlive && !this.playerRespawn) {
                this._respawnPlayer();
            }

            // Maintain NPC population
            const targetPlanets = this.targetPlanetCount();
            if (this.planets.length < targetPlanets) {
                const used = new Set(this.planets.map(p => p.name));
                const toAdd = Math.min(3, targetPlanets - this.planets.length);
                const leader = this.getLeader();
                for (let i = 0; i < toAdd; i++) {
                    // Gently scale a small share of newcomers mid-round so mid-tier battles stay vibrant
                    const midBoost = leader && leader.mass > 15000 && this.rng() < 0.25
                        ? Math.round(250 + this.rng() * Math.min(1800, leader.mass * 0.04))
                        : 100;
                    this._spawnPlanet({
                        isPlayer: false,
                        name: this._pickNpcName(used),
                        surface: Math.floor(this.rng() * SURFACES.length),
                        palette: Math.floor(this.rng() * PALETTES.length),
                        mass: midBoost,
                        protect: 4.5,
                    });
                }
            } else if (this.planets.length > targetPlanets + 4) {
                // Trim distant smallest non-player planet when density drops
                const cam = this.getCameraTarget();
                let dropIdx = -1, bestScore = -1;
                for (let i = 0; i < this.planets.length; i++) {
                    const p = this.planets[i];
                    if (p.isPlayer || p.stage >= 3) continue;
                    const d = cam ? Math.hypot(delta(p.x - cam.x, this.size), delta(p.y - cam.y, this.size)) : 0;
                    const sc = d / (p.mass + 50);
                    if (sc > bestScore) { bestScore = sc; dropIdx = i; }
                }
                if (dropIdx >= 0) this.planets.splice(dropIdx, 1);
            }

            // Maintain ambient asteroids
            const targetRocks = this.targetAsteroidCount();
            const spawnBatch = Math.min(6, Math.max(0, targetRocks - this.asteroids.length));
            for (let i = 0; i < spawnBatch; i++) {
                this._spawnAsteroid(0);
            }
            // Gently accelerate leader growth only if pace > 1.5 and universe is very quiet
            if (pace > 1.4 && this.asteroids.length < targetRocks) {
                this._spawnAsteroid(0);
            }
        }

        _stepCamera(dt) {
            if (!this.manual && this.config.camera === 'director') {
                this.directorHold -= dt;
                if (this.directorHold <= 0 || !this.getPlanetById(this.cameraTargetId)) {
                    let best = this.getLeader();
                    let bestScore = -Infinity;
                    for (let i = 0; i < this.planets.length; i++) {
                        const p = this.planets[i];
                        let sc = Math.log10(p.mass + 10) * 10 + p.stage * 8;
                        if (p.ring) sc += 14;
                        if (p.slingshot) sc += 12;
                        if (p.boosting) sc += 6;
                        if (p.stage === 6) sc += 120;
                        if (p.isPlayer) sc += 5;
                        if (sc > bestScore) { bestScore = sc; best = p; }
                    }
                    if (best) {
                        this.cameraTargetId = best.id;
                        this.directorHold = 9.0;
                    }
                }
            }
            const target = this.getCameraTarget();
            if (target) {
                const dx = delta(target.x - this.camX, this.size);
                const dy = delta(target.y - this.camY, this.size);
                // Smoothly follow target (snaps quickly if far away, e.g. camera switch or warp)
                const dist = Math.hypot(dx, dy);
                if (dist > this.size * 0.28) {
                    this.camX = target.x;
                    this.camY = target.y;
                } else {
                    const k = 1 - Math.exp(-dt * (this.manual ? 14 : 7));
                    this.camX = wrap(this.camX + dx * k, this.size);
                    this.camY = wrap(this.camY + dy * k, this.size);
                }
            }
        }

        _stepVfx(dt) {
            let w = 0;
            for (let i = 0; i < this.vfx.length; i++) {
                const e = this.vfx[i];
                e.age += dt;
                if (e.age < e.dur) this.vfx[w++] = e;
            }
            this.vfx.length = w;
        }

        // Top N planets sorted by mass + target's 1-indexed rank
        leaderboard(limit = 5) {
            const sorted = [...this.planets].sort((a, b) => b.mass - a.mass);
            const focus = this.getCameraTarget();
            const rank = focus ? sorted.findIndex(p => p.id === focus.id) + 1 : 1;
            return {
                top: sorted.slice(0, limit).map((p, i) => ({
                    rank: i + 1, id: p.id, name: p.name, mass: p.mass, stage: p.stage, isFocus: focus && p.id === focus.id,
                })),
                rank: Math.max(1, rank),
                total: sorted.length,
            };
        }
    }

    return {
        TAU, BASE_RADIUS, WORLD_SIZE, WORLD_SIZES, STEP_DT, SPIN_RATE,
        STAGES, SURFACES, PALETTES, EVENT_KINDS, EVENT_META, NPC_NAMES,
        DIFFICULTIES, PERSONALITIES,
        makeRng, wrap, delta, clamp,
        stageForMass, nextThreshold, stageProgress, radiusForMass, pullRadiusFor,
        baseSpeedFor, steeringRateFor, overlapRequired, canConsume, slingshotRetention,
        targetZoom, emptyRecords, normalizeRecords, mergeRunRecord,
        formatMass, formatDuration, formatRecordsStatus,
        World,
    };
})();
