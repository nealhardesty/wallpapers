// ============================================================================
// Nine Lives Run: the game itself, without a screen (SPEC §10.50)
//
// NineGame holds one endless journey: the world ahead (chunks built and
// proved passable a little at a time), the hero and the friends trailing
// after it, critters, treats, crates and power-ups, the naps at the end of
// each stretch, nine lives, and the autoplay that strolls along when nobody
// is playing. The manager steps it at a fixed 60 Hz, passes input in and
// draws what it finds here, so the unit tests can play whole journeys.
// ============================================================================

const NineGame = (() => {
    'use strict';
    const N = NineLogic, TL = TowerLogic;
    const { STEP, TILE, ROWS, HW, HH } = N;

    const DIFFICULTY = {
        peaceful: { foes: 0.7, harmless: true, miss: 0.012, speed: 0.85 },
        easy: { foes: 0.75, miss: 0.02, speed: 0.9 },
        normal: { foes: 1, miss: 0.035, speed: 1 },
        hard: { foes: 1.5, miss: 0.05, speed: 1.2 },
    };
    const PACE = { stroll: 0.45, trot: 0.7, dash: 1 };
    const MANUAL_IDLE = 10;      // seconds without input before the autoplay strolls on again
    const TRAIL = 160;           // positions of the hero kept for the friends behind
    const GAP = 10;              // positions between friends
    const MAX_FRIENDS = 5;
    const FRIEND_EVERY = [150, 300];   // seconds of journey between new friends: rare
    const NAP_SECS = 6.5;

    const QUIPS = {
        start: ['OFF WE GO!', 'WHAT A DAY FOR A STROLL.', 'ADVENTURE!', 'LET\'S SEE WHAT\'S OUT THERE.'],
        oops: ['I MEANT TO DO THAT.', 'OOF.', 'NINE LIVES, RIGHT?', 'THAT WAS PART OF THE PLAN.', 'NOBODY SAW THAT.', 'I AM FINE. TOTALLY FINE.'],
        splash: ['SPLASH!', 'BLUB BLUB.', 'SO WET. SO UNDIGNIFIED.', 'I HATE BATHS.'],
        back: ['*SHAKE SHAKE*', 'AS I WAS SAYING...', 'TA-DA!', 'GOOD AS NEW.'],
        pounce: ['POUNCE!', 'BOOP!', 'GOTCHA!', 'HUP!'],
        crate: ['OOH!', 'WHAT\'S IN HERE?', 'TREATS!'],
        sniff: ['*SNIFF SNIFF*', 'MMM, FLOWERS.', 'SMELLS LIKE SUMMER.', '*SNIFF*'],
        sneeze: ['ACHOO!', 'A-A-ACHOO!', 'PFFT!'],
        nap: ['Z Z Z', 'JUST FIVE MINUTES.', '*YAWN*'],
        peer: ['HELLO, FISHIES.', 'IS THAT ME?', 'SO SPARKLY.'],
        watch: ['OOOH. A BUTTERFLY.', 'SO PRETTY.', 'COME BACK!'],
        chase: ['A LEAF!!', 'MUST. CATCH.', 'GET IT!'],
        look: ['HMM.', 'HOW NICE.', 'WHAT\'S THAT?', '...'],
        groom: ['*LICK LICK*', '*TIDIES WHISKERS*', '*GROOM*'],
        moon: ['WHAT A MOON.', 'HELLO, MOON.'],
        resume: ['BACK TO STROLLING.', 'I\'LL TAKE IT FROM HERE.', 'THANKS! MY TURN.'],
        restart: ['NINE NEW LIVES!', 'ROUND WE GO AGAIN!'],
        life: ['AN EXTRA LIFE!', 'ANOTHER LIFE!'],
    };

    class NineGame {
        // opts: { W, H (view, game px), config, date, seed, heroes: { key: { speed, currency, variants, name } }, names: { companion: name }, density }
        constructor(opts) {
            this.view = { W: opts.W || 400, H: opts.H || 240 };
            this.config = opts.config;
            this.date = opts.date || new Date();
            this.heroes = opts.heroes;
            this.names = opts.names || {};
            this.density = opts.density ?? 1;
            this.r = N.mulberry(opts.seed || 1);
            this.dark = 0;
            this.time = 0;
            this.manual = { active: false, idle: 0, dir: 0, jump: false, down: false, run: false, takeovers: 0, resumes: 0 };
            this.stats = { treats: 0, crates: 0, pounces: 0, oops: 0, falls: 0, hits: 0, stretches: 0, naps: 0, biomes: [], journeys: 0, friends: 0, acts: {}, mistakes: 0, warps: 0, powers: 0, distance: 0, chunks: [], proofs: 0, rebuilt: 0 };
            this.particles = [];
            this.floaters = [];
            this.bubbles = [];
            this.friends = [];
            this.friendT = this.rand(...FRIEND_EVERY);
            // Every hero's moves, by their distinct move set: what each chunk is proved for
            this.moveSets = [];
            const seen = new Set();
            for (const [k, h] of Object.entries(this.heroes)) { const m = N.moves(k, h.speed); m.sig = N.sigOf(m); if (!seen.has(m.sig)) { seen.add(m.sig); this.moveSets.push(m); } }
            this.newJourney(true);
        }

        get diff() { return DIFFICULTY[this.config.difficulty] || DIFFICULTY.normal; }
        rand(a = 0, b = 1) { return a + (b - a) * this.r(); }
        chance(p) { return this.r() < p; }

        // ---- The journey ---------------------------------------------------------------
        newJourney(first = false) {
            const c = this.config;
            this.stats.journeys++;
            this.pickHero();
            this.season = N.season(this.date);
            this.sched = { journey: N.journeyFor(this.date.getMonth()), bi: 0, stretch: 0, k: 0, prevBiome: null, route: c.route, setAt: 1 + Math.floor(this.r() * 2) };
            if (c.route && c.route !== 'journey' && !N.BIOMES[c.route]) this.sched.route = 'journey';
            this.world = new N.World();
            this.pending = null;
            this.stretchNo = 0;
            this.lives = N.LIVES;
            this.treats = 0;
            this.foes = [];
            this.drops = [];
            this.power = null;
            this.box = false;
            this.phase = 'play';
            this.phaseT = 0;
            this.tally = this.freshTally();
            this.biome = null;
            // The first chunk: built and proved at once
            this.buildNow();
            const ch = this.world.chunks[0];
            const sx = N.nodeX(3), sy = (ROWS - ch.entry) * TILE;
            this.hero = this.newHero(sx, sy);
            this.safe = { x: sx, y: sy };
            this.camX = 0;
            this.resetTrail();
            this.ai = this.freshAi();
            while (this.world.maxCol * TILE < this.view.W + 160) this.buildNow();
            this.updateBiome(true);
            if (!first) { this.say(TL.pick(this.r, QUIPS.restart), 2.5); this.banner = { text: 'THE JOURNEY BEGINS AGAIN', sub: N.BIOMES[this.biome].name.toUpperCase(), t: 4 }; }
        }

        pickHero() {
            const c = this.config, keys = Object.keys(this.heroes);
            const pool = TL.heroPool(c.hero, keys);
            const key = pool.length === 1 ? pool[0] : TL.pick(this.r, pool);
            const n = this.heroes[key]?.variants || 1;
            this.heroKey = key;
            this.variant = pool.length === 1 && c.hero !== 'cats' && c.hero !== 'everyone' ? Math.min(n - 1, c.heroVariant || 0) : Math.floor(this.r() * n);
            this.M = N.moves(key, this.heroes[key]?.speed || 1);
            this.M.sig = N.sigOf(this.M);
            this.treatKinds = TL.treatsFor(key, this.heroes[key]?.currency);
            if (this.ai) this.ai.route = null;
        }
        setHero(key, variant = 0) {
            this.heroKey = key; this.variant = variant;
            this.M = N.moves(key, this.heroes[key]?.speed || 1);
            this.M.sig = N.sigOf(this.M);
            this.treatKinds = TL.treatsFor(key, this.heroes[key]?.currency);
            for (const ch of this.world.chunks) ch.items.forEach((it, i) => { it.kind = this.treatKinds[i % this.treatKinds.length]; });
            this.ai.route = null;
        }

        newHero(x, y) {
            const b = N.newBody(x, y);
            Object.assign(b, { act: null, actT: 0, invuln: 0, flat: 0, warp: null, snow: 0, splash: 0, slideT: 0, blink: 0 });
            return b;
        }
        freshAi() { return { route: null, i: 0, replan: 0, act: null, actCool: 6 + this.rand(0, 6), jump: null, wait: 0, back: 0, stuck: 0, lastX: -1, sinceMistake: 0, ignore: new Map(), danger: 0, idleT: 18 + this.rand(0, 14), dangerCool: 0 }; }
        freshTally() { return { treats: 0, crates: 0, pounces: 0, friends: 0, steps: 0 }; }
        resetTrail() { this.trail = []; for (let i = 0; i < TRAIL; i++) this.trail.push({ x: this.hero.x, y: this.hero.y, face: 1 }); }

        // Moves as they are now (power-ups change them)
        get Mnow() { return this.power && ['catnip', 'balloon', 'laser'].includes(this.power.k) ? N.powered(this.M, this.power.k) : this.M; }

        // ---- Building the world ahead ------------------------------------------------
        // Chunks are proved passable for every hero's moves before anyone walks
        // on them: the current hero's at once, the rest one move set a step,
        // well before the chunk comes into view.
        newPending() {
            const spec = N.nextSpec(this.sched, this.r);
            const last = this.world.chunks[this.world.chunks.length - 1];
            const entry = last ? last.exit : 4;
            const sets = [this.M, ...this.moveSets.filter(m => m.sig !== this.M.sig)];
            this.pending = { spec, entry, seed: (this.r() * 4294967296) >>> 0, tries: 0, ch: null, i: 0, sets };
        }
        candidate(p) {
            const k = this.diff.foes * (this.config.enemyDensity ?? 1);
            if (p.spec.set >= 0 && p.tries < 3) p.ch = N.setPiece(p.spec.biome, p.spec.set, p.entry, p.seed + p.tries * 7919);
            else p.ch = N.genChunk({ biome: p.spec.biome, from: p.spec.from, seed: (p.seed + p.tries * 7919) >>> 0, entry: p.entry, stretchEnd: p.spec.stretchEnd, foes: k, powerK: 0.2 });
            p.ch.from = p.spec.from;
            p.ch.stretchEnd = p.spec.stretchEnd;
            if (p.spec.stretchEnd && !p.ch.nap) p.ch.nap = { x: N.nodeX(p.ch.w - 6), y: (ROWS - p.ch.exit) * TILE };
            p.i = 0;
        }
        proveStep(all = false) {
            const p = this.pending;
            if (!p.ch) this.candidate(p);
            do {
                if (p.tries >= 10) { p.ch = N.flatChunk(40, p.entry, p.spec.biome); p.ch.from = p.spec.from; p.ch.stretchEnd = p.spec.stretchEnd; if (p.spec.stretchEnd) p.ch.nap = { x: N.nodeX(34), y: (ROWS - p.entry) * TILE }; p.i = p.sets.length; break; }
                this.stats.proofs++;
                if (N.passable(p.ch, p.sets[p.i])) p.i++;
                else { p.tries++; this.stats.rebuilt++; this.candidate(p); }
            } while (all && p.i < p.sets.length);
            if (p.i >= p.sets.length) { this.addChunk(p.ch, p.tries); this.pending = null; return true; }
            return false;
        }
        buildNow() {
            this.stats.urgent = (this.stats.urgent || 0) + 1;
            if (!this.pending) this.newPending();
            while (!this.proveStep(true));
        }
        addChunk(raw, tries) {
            const ch = this.world.add(raw);
            ch.raw = raw;
            ch.tries = tries;
            ch.stretch = this.stretchNo;
            if (raw.stretchEnd) this.stretchNo++;
            ch.season = this.season;
            const B = N.BIOMES[ch.biome];
            const wr = N.mulberry(raw.seed ^ 0x9e3779b9);
            // Weather drifts through; snow in winter months at home, never rain in the desert
            ch.weather = TL.pick(wr, B.weather);
            if (B.group === 'home' && (this.season === 'christmas' || this.season === 'winter') && wr() < 0.6) ch.weather = 'snow';
            if (this.season === 'autumn' && ['garden', 'park', 'woods', 'meadow'].includes(ch.biome) && wr() < 0.5) ch.weather = 'leaves';
            ch.items.forEach((it, i) => { it.kind = this.treatKinds[i % this.treatKinds.length]; it.got = false; it.bob = wr() * 6; });
            // More or fewer critters, by the slider
            const d = this.diff.foes * (this.config.enemyDensity ?? 1);
            const spawns = [];
            for (const s of ch.spawns) {
                if (wr() < Math.min(1, d)) spawns.push({ ...s, done: false });
                if (d > 1 && wr() < d - 1) spawns.push({ ...s, x: s.x + 24, done: false });
            }
            ch.spawns = spawns.filter(s => !N.isGap(this.world, Math.floor(s.x / TILE)) || N.FOES[s.k].m === 'fly');
            this.stats.chunks.push({ biome: ch.biome, from: ch.from, kind: ch.kind, tries, x0: ch.x0, w: ch.w, name: ch.name || null, nap: !!ch.nap, weather: ch.weather });
            if (this.stats.chunks.length > 400) this.stats.chunks.shift();
        }
        // Keep the world built ahead of the view, and drop what's far behind
        keepWorld() {
            const ahead = this.world.maxCol * TILE - (this.camX + this.view.W);
            if (ahead < 64) this.buildNow();                       // never caught short
            else if (ahead < this.view.W + 520) { if (!this.pending) this.newPending(); this.proveStep(false); }
            this.world.dropBefore(Math.floor((Math.min(this.camX, this.safe.x - 40) - 96) / TILE));
        }
        // B: on to the next biome now (the world beyond the view is rebuilt)
        nextBiome() {
            const W = this.world, edge = this.camX + this.view.W + 24;
            const idx = W.chunks.findIndex(ch => ch.x0 * TILE > edge);
            if (idx > 0) W.truncate(idx);
            this.pending = null;
            const cur = W.chunks[W.chunks.length - 1];
            const s = this.sched;
            if (s.route && s.route !== 'journey') return N.BIOMES[s.route].name;
            // Find where the schedule is and step past the current biome
            s.bi = (s.journey.indexOf(cur.biome, 0) + 1) || s.bi + 1;
            if (s.journey[s.bi % s.journey.length] === cur.biome) s.bi++;
            s.prevBiome = cur.biome; s.stretch = 0; s.k = 0;
            this.buildNow();
            return N.BIOMES[s.journey[s.bi % s.journey.length]].name;
        }

        // ---- Input -------------------------------------------------------------------
        input(o) {
            const m = this.manual;
            if (!m.active) { m.active = true; m.takeovers++; this.ai.route = null; this.ai.jump = null; this.hero.act = null; this.ai.act = null; }
            m.idle = 0;
            if ('dir' in o) m.dir = o.dir;
            if (o.jump) m.jump = true;
            if (o.down) m.down = true;
            if ('run' in o) m.run = o.run;
            if (this.phase === 'nap' && this.phaseT > 1.5 && (o.jump || o.dir)) this.endNap();
        }
        release() {
            const m = this.manual;
            if (!m.active) return;
            m.active = false; m.dir = 0; m.jump = false; m.down = false; m.run = false;
            m.resumes++;
            this.ai = this.freshAi();
            this.say(TL.pick(this.r, QUIPS.resume), 2);
        }

        // ---- The step ---------------------------------------------------------------
        step() {
            const dt = STEP;
            this.time += dt;
            this.keepWorld();
            this.phaseT += dt;
            if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
            for (const b of this.bubbles) b.t -= dt;
            this.bubbles = this.bubbles.filter(b => b.t > 0);
            for (const f of this.floaters) { f.t -= dt; f.y -= 14 * dt; }
            this.floaters = this.floaters.filter(f => f.t > 0);
            this.stepParticles(dt);
            const m = this.manual;
            if (m.active) {
                if (!m.dir && !m.run) m.idle += dt;
                if (m.idle >= MANUAL_IDLE) this.release();
            }
            if (this.phase === 'oops') { this.stepOops(dt); this.camera(dt); return; }
            if (this.phase === 'restart') { if (this.phaseT > 4) this.newJourney(); return; }
            if (this.phase === 'nap') { this.stepNap(dt); this.stepFoes(dt); this.camera(dt); return; }
            this.stepPlay(dt);
            this.camera(dt);
        }

        stepPlay(dt) {
            const h = this.hero;
            if (h.invuln > 0) h.invuln -= dt;
            if (this.power && this.power.secs && (this.power.t -= dt) <= 0) { this.power = null; this.ai.route = null; }
            if (h.warp) { this.stepWarp(dt); this.stepFoes(dt); return; }
            const manual = this.manual.active;
            const inp = manual ? this.manualInput() : this.think();
            const M = this.Mnow;
            let speed = manual ? (this.manual.run ? 1.35 : 1) : this.paceK();
            if (this.power?.k === 'laser') speed = Math.max(speed, 1.1);
            if (h.act === 'chase') speed = Math.max(speed, 1.3);
            const prevY = h.y, wasGround = h.ground;
            N.stepBody(h, inp, this.world, M, dt, { speed, coyote: manual ? 0.09 : 0 });
            for (const e of h.events) this.bodyEvent(e, prevY);
            if (this.phase !== 'play') return;
            if (h.ground && !wasGround && h.snow > 2 && Math.abs(h.peak - h.y) > 10) this.shakeSnow();
            // A safe place to come back to: firm ground, not at an edge
            if (h.ground) {
                const c = Math.floor(h.x / TILE), r = Math.round(h.y / TILE);
                if (N.standable(this.world, c, r) && N.standable(this.world, c - 1, r) && N.standable(this.world, c + 1, r) && !this.foeNear(h.x, 40)) this.safe = { x: N.nodeX(c), y: r * TILE };
            }
            // Snow settles on a hat (or a head) in the snow
            if (this.weatherHere() === 'snow') h.snow = Math.min(5, h.snow + dt * 0.12);
            else h.snow = Math.max(0, h.snow - dt * 0.5);
            this.stepFoes(dt, prevY);
            this.stepItems(dt);
            this.stepDrops(dt);
            this.checkWarp(inp);
            this.checkNap();
            this.stepFriends(dt);
            this.updateBiome();
            this.stats.distance = Math.max(this.stats.distance, Math.round(h.x / TILE));
            this.tally.steps = Math.max(this.tally.steps, Math.round(h.x / TILE));
            // The trail the friends follow: only when the hero has moved
            const last = this.trail[0];
            if (Math.hypot(h.x - last.x, h.y - last.y) >= 1.5) { this.trail.pop(); this.trail.unshift({ x: h.x, y: h.y, face: h.face }); }
        }

        paceK() { return PACE[this.config.pace] || PACE.stroll; }

        manualInput() {
            const m = this.manual;
            const inp = { dir: m.dir, jump: m.jump };
            m.jump = false;
            return inp;
        }

        bodyEvent(e, prevY) {
            const h = this.hero;
            if (e.k === 'bonk') this.bonkCrate(e.c, e.r, false);
            else if (e.k === 'landed') {
                const t = this.world.tile(e.c, e.r);
                if (t === N.CRATE && e.fall > 10) this.bonkCrate(e.c, e.r, true);
                if (e.fall > 14) this.burst(h.x, h.y, 'dust', 4);
            } else if (e.k === 'spring') { this.burst(h.x, h.y, 'spark', 6); this.float('BOING!', h.x, h.y - 18); }
            else if (e.k === 'fell') this.oops('fell');
        }

        // ---- Crates: bonked from below, or pounced on ---------------------------------
        bonkCrate(c, r, fromAbove) {
            const W = this.world, ch = W.chunkAt(c);
            if (!ch || W.tile(c, r) !== N.CRATE) return;
            const crate = ch.crates[`${c},${r}`] || { treats: 3 };
            W.set(c, r, N.USED);
            crate.done = true; crate.t = this.time;
            this.stats.crates++; this.tally.crates++;
            const x = N.nodeX(c), y = r * TILE;
            this.burst(x, fromAbove ? y : y + TILE, 'spark', 6);
            if (crate.power) {
                this.drops.push({ k: crate.power, x, y: y - 6, vx: 34, vy: -110, ground: false, t: 0 });
                this.float(N.POWERS[crate.power].name, x, y - 12);
            } else {
                const n = crate.treats || 3;
                for (let i = 0; i < n; i++) this.particles.push({ k: 'treat', kind: this.treatKinds[i % this.treatKinds.length], x, y: y - 4, vx: (i - (n - 1) / 2) * 22, vy: -150 - i * 12, life: 0.9 });
                this.gainTreats(n, x, y - 10);
                if (this.chance(0.3)) this.say(TL.pick(this.r, QUIPS.crate), 1.4);
            }
        }

        gainTreats(n, x, y) {
            this.stats.treats += n; this.tally.treats += n;
            this.treats += n;
            this.float(`+${n}`, x, y);
            while (this.treats >= N.TREATS_FOR_LIFE) {
                this.treats -= N.TREATS_FOR_LIFE;
                if (this.lives < N.LIVES) { this.lives++; this.float('1UP!', this.hero.x, this.hero.y - 26); this.say(TL.pick(this.r, QUIPS.life), 2); }
                else this.float('LIVES FULL!', this.hero.x, this.hero.y - 26);
                this.burst(this.hero.x, this.hero.y - 10, 'confetti', 14);
            }
        }

        // ---- Treats, power-ups -------------------------------------------------------
        stepItems(dt) {
            const h = this.hero, magnet = this.power?.k === 'magnet';
            const lo = h.x - (magnet ? 60 : 12), hi = h.x + (magnet ? 60 : 12);
            for (const ch of this.world.chunks) {
                if (ch.x0 * TILE > hi + 8 || (ch.x0 + ch.w) * TILE < lo - 8) continue;
                for (const it of ch.items) {
                    if (it.got || it.x < lo || it.x > hi) continue;
                    if (magnet && Math.abs(it.y - (h.y - 6)) < 60) {
                        const dx = h.x - it.x, dy = h.y - 6 - it.y, d = Math.hypot(dx, dy) || 1;
                        it.x += dx / d * Math.min(d, 110 * dt); it.y += dy / d * Math.min(d, 110 * dt);
                    }
                    if (Math.abs(it.x - h.x) < HW + 3.5 && it.y > h.y - HH - 4 && it.y < h.y + 3) {
                        it.got = true;
                        this.gainTreats(1, it.x, it.y - 6);
                        this.burst(it.x, it.y, 'spark', 3);
                    }
                }
            }
        }
        stepDrops(dt) {
            const h = this.hero;
            for (const d of this.drops) {
                d.t += dt;
                if (d.ground) {
                    // Slides off a crate (or a block) it came to rest on; settles on the ground
                    const c = Math.floor(d.x / TILE), under = this.world.tile(c, Math.round(d.y / TILE));
                    const slide = under === N.CRATE || under === N.USED || under === N.BLOCK;
                    if (!slide) d.vx *= 0.8;
                    const nx = d.x + d.vx * dt;
                    if (Math.abs(d.vx) > 1 && !N.solidT(this.world.tile(Math.floor((nx + Math.sign(d.vx) * 3) / TILE), Math.floor((d.y - 2) / TILE)))) d.x = nx;
                    else if (slide) d.vx = -d.vx;
                    if (!N.supportT(this.world.tile(Math.floor(d.x / TILE), Math.round(d.y / TILE)))) d.ground = false;
                }
                if (!d.ground) {
                    d.vy = Math.min(N.SPRING_H * 4, d.vy + 500 * dt);
                    const nx = d.x + d.vx * dt;
                    if (!N.solidT(this.world.tile(Math.floor((nx + Math.sign(d.vx) * 3) / TILE), Math.floor((d.y - 2) / TILE)))) d.x = nx; else d.vx = -d.vx * 0.5;
                    const ny = d.y + d.vy * dt;
                    if (d.vy > 0) {
                        const rA = Math.floor((d.y - 0.001) / TILE) + 1, rB = Math.floor(ny / TILE);
                        let landed = false;
                        for (let r = Math.max(0, rA); r <= rB && r < ROWS; r++) if (N.supportT(this.world.tile(Math.floor(d.x / TILE), r))) { d.y = r * TILE; d.ground = true; landed = true; break; }
                        if (!landed) d.y = ny;
                    } else d.y = ny;
                    if (d.y > ROWS * TILE + 20) d.gone = true;
                }
                if (!d.gone && Math.abs(d.x - h.x) < HW + 5 && d.y > h.y - HH - 6 && d.y - 8 < h.y) { d.gone = true; this.takePower(d.k); }
                if (d.t > 40) d.gone = true;
            }
            this.drops = this.drops.filter(d => !d.gone);
        }
        takePower(k) {
            const P = N.POWERS[k];
            this.stats.powers++;
            if (k === 'box') this.box = true;
            else this.power = { k, t: P.secs, secs: P.secs };
            this.ai.route = null;
            this.burst(this.hero.x, this.hero.y - 8, 'confetti', 12);
            this.banner = { text: P.name, sub: P.sub, t: 2.4 };
            const lines = { box: 'IF I FITS, I SITS.', balloon: 'WHEEE!', catnip: 'ZOOMIES!', laser: 'THE DOT!!', magnet: 'TREATS, COME HERE.', bell: 'JINGLE JINGLE.' };
            this.say(lines[k], 2);
        }
        // Lay a power-up in front of the hero (the debug and smoke tests' doorway)
        givePower(k) { this.takePower(k); }

        // ---- Critters ------------------------------------------------------------------
        foeNear(x, d) { return this.foes.some(f => !f.dead && f.out && Math.abs(f.x - x) < d); }
        stepFoes(dt, prevY = this.hero.y) {
            const h = this.hero, W = this.world;
            const lo = this.camX - 40, hi = this.camX + this.view.W + 30;
            // Spawn the ones coming into view
            for (const ch of W.chunks) {
                if (ch.x0 * TILE > hi || (ch.x0 + ch.w) * TILE < lo) continue;
                for (const s of ch.spawns) {
                    if (s.done || s.x > hi || s.x < lo) continue;
                    s.done = true;
                    const d = N.FOES[s.k];
                    const y = d.m === 'fly' ? s.y - 22 - (s.x % 13) : d.m === 'float' ? s.y - 10 : s.y;
                    const f = N.newFoe(s.k, s.x, y, (s.x * 2654435761) >>> 0, -1);
                    f.ground = d.m !== 'fly' && d.m !== 'float';
                    this.foes.push(f);
                }
            }
            const opts = { speed: this.diff.speed, flee: this.power?.k === 'bell' };
            for (const f of this.foes) {
                N.stepFoe(f, W, dt, h, opts);
                if (this.phase !== 'play' || h.warp || f.dead) continue;
                const hit = N.foeHit(f, h, prevY);
                if (!hit) continue;
                if (hit === 'pounce') this.pounce(f);
                else if (this.power?.k === 'laser') this.swat(f);
                else if (this.power?.k === 'bell' || this.diff.harmless || h.invuln > 0) { if (!f.booped || this.time - f.booped > 1) { f.booped = this.time; f.dir = Math.sign(f.x - h.x) || 1; this.burst(f.x, f.y - f.h, 'heart', 2); } }
                else if (this.box) { this.box = false; h.invuln = 2; this.particles.push({ k: 'boxoff', x: h.x, y: h.y - 8, vx: -h.face * 40, vy: -120, life: 1.2 }); this.say('MY BOX!', 1.5); }
                else this.oops('hit', f);
            }
            this.foes = this.foes.filter(f => !(f.dead && f.deadT > 2) && f.x > this.camX - 120 && !(f.dead === 'fell'));
        }
        pounce(f) {
            const h = this.hero;
            f.dead = 'pounced'; f.vy = -60; f.vx = h.face * 20;
            h.vy = -this.M.jumpV * 0.62; h.ground = false; h.peak = h.y;
            this.stats.pounces++; this.tally.pounces++;
            this.burst(f.x, f.y - f.h / 2, 'star', 6);
            this.gainTreats(1, f.x, f.y - f.h - 6);
            if (this.chance(0.4)) this.say(TL.pick(this.r, QUIPS.pounce), 1.2);
            this.ai.jump = null; this.ai.route = null;
        }
        swat(f) {
            f.dead = 'swatted'; f.vy = -160; f.vx = this.hero.face * 90;
            this.burst(f.x, f.y - f.h / 2, 'star', 5);
            this.gainTreats(1, f.x, f.y - f.h - 6);
        }

        // ---- Losing a life, cheerfully ---------------------------------------------------
        oops(why, foe = null) {
            const h = this.hero;
            if (this.phase !== 'play') return;
            this.phase = 'oops'; this.phaseT = 0;
            this.stats.oops++;
            if (why === 'fell') { this.stats.falls++; h.splash = 1; this.burst(h.x, ROWS * TILE - 6, 'drop', 12); this.say(TL.pick(this.r, QUIPS.splash), 1.6); }
            else { this.stats.hits++; h.flat = 1; (this.stats.hitLog = this.stats.hitLog || []).push({ foe: foe && foe.k, air: !h.ground, edge: this.ai.route?.[this.ai.i]?.k, t: Math.round(this.time) }); if (this.stats.hitLog.length > 30) this.stats.hitLog.shift(); this.burst(h.x, h.y - 8, 'star', 6); this.say(TL.pick(this.r, QUIPS.oops), 1.8); if (foe) foe.dir = Math.sign(foe.x - h.x) || 1; }
            h.act = null; this.ai.act = null; this.ai.jump = null; this.ai.route = null;
        }
        stepOops(dt) {
            const h = this.hero;
            this.stepFoes(dt);
            if (this.phaseT < 1.7) return;
            this.lives--;
            if (this.lives <= 0) { this.phase = 'restart'; this.phaseT = 0; this.banner = { text: 'OUT OF LIVES!', sub: 'A NAP, AND THE TRIP BEGINS AGAIN', t: 4 }; return; }
            // Back at the last safe spot, blinking
            Object.assign(h, { x: this.safe.x, y: this.safe.y, vx: 0, vy: 0, ground: true, flat: 0, splash: 0, invuln: 2.5, peak: this.safe.y });
            this.foes = this.foes.filter(f => Math.abs(f.x - h.x) > 36 || f.dead);
            this.resetTrail();
            this.ai = this.freshAi();
            this.phase = 'play'; this.phaseT = 0;
            this.say(TL.pick(this.r, QUIPS.back), 1.6);
            this.burst(h.x, h.y - 8, 'spark', 8);
        }

        // ---- Warps: mouse holes, chutes, hoses, logs, balloons -----------------------
        warpHere() {
            const h = this.hero;
            if (!h.ground) return null;
            const c = Math.floor(h.x / TILE), r = Math.round(h.y / TILE), ch = this.world.chunkAt(c);
            if (!ch) return null;
            return ch.warps.find(w => Math.abs(w.c - c) <= 0 && w.r === r) || null;
        }
        checkWarp(inp) {
            const m = this.manual;
            if (m.active && m.down) { m.down = false; const w = this.warpHere(); if (w) this.startWarp(w); }
            m.down = false;
        }
        startWarp(w) {
            const h = this.hero;
            const to = { x: N.nodeX(w.to.c), y: w.to.r * TILE };
            const dist = Math.abs(to.x - h.x);
            const dur = { mousehole: 1.1, log: 1.2, chute: 1.0, hose: 1.2, balloon: Math.max(3, dist / 34) }[w.k] || 1;
            h.warp = { k: w.k, t: 0, dur, from: { x: h.x, y: h.y }, to };
            h.act = null;
            this.stats.warps++;
            const lines = { mousehole: 'A MOUSE HOLE!', log: 'THROUGH THE LOG!', chute: 'DOWN THE CHUTE!', hose: 'WHOOSH!', balloon: 'ALL ABOARD!' };
            if (this.chance(0.7)) this.say(lines[w.k], 1.6);
        }
        stepWarp(dt) {
            const h = this.hero, w = h.warp;
            w.t += dt;
            const k = Math.min(1, w.t / w.dur);
            if (w.k === 'hose' || w.k === 'balloon') {
                // Squirted (or carried) across in an arc
                const lift = w.k === 'hose' ? 46 : 54;
                const kk = w.k === 'balloon' ? (k < 0.15 ? k / 0.15 * 0.08 : k > 0.85 ? 0.92 + (k - 0.85) / 0.15 * 0.08 : 0.08 + (k - 0.15) / 0.7 * 0.84) : k;
                h.x = w.from.x + (w.to.x - w.from.x) * kk;
                h.y = w.from.y + (w.to.y - w.from.y) * kk - Math.sin(Math.PI * (w.k === 'balloon' ? Math.min(1, Math.max(0, (k - 0.05) / 0.9)) : k)) * lift;
                h.face = Math.sign(w.to.x - w.from.x) || 1;
                if (w.k === 'hose' && Math.floor(w.t * 30) % 2) this.particles.push({ k: 'drop', x: h.x - h.face * 6, y: h.y - 4, vx: -h.face * 30 + this.rand(-10, 10), vy: this.rand(-20, 10), life: 0.5 });
            } else if (k > 0.45) { h.x = w.to.x; h.y = w.to.y; }
            if (k >= 1) {
                h.warp = null; h.x = w.to.x; h.y = w.to.y; h.vx = 0; h.vy = 0; h.ground = true; h.peak = h.y;
                this.resetTrail();
                this.ai.route = null; this.ai.jump = null;
                this.burst(h.x, h.y - 4, 'dust', 4);
            }
            const last = this.trail[0];
            if (Math.hypot(h.x - last.x, h.y - last.y) >= 1.5) { this.trail.pop(); this.trail.unshift({ x: h.x, y: h.y, face: h.face }); }
        }

        // ---- The end of a stretch: a nap and the tally -------------------------------
        checkNap() {
            const h = this.hero;
            if (!h.ground) return;
            const ch = this.world.chunkAt(Math.floor(h.x / TILE));
            if (!ch || !ch.nap || ch.nap.done) return;
            if (Math.abs(h.x - ch.nap.x) < 3 && Math.abs(h.y - ch.nap.y) < 2) {
                ch.nap.done = true;
                this.phase = 'nap'; this.phaseT = 0;
                h.x = ch.nap.x; h.vx = 0; h.act = 'curl';
                this.stats.naps++; this.stats.stretches++;
                this.napTally = { ...this.tally, stretch: this.stats.stretches, biome: ch.biome };
                this.tally = this.freshTally();
                this.tally.steps = Math.round(h.x / TILE);
                this.say(TL.pick(this.r, QUIPS.nap), 2.2);
            }
        }
        stepNap(dt) {
            const h = this.hero;
            if (this.phaseT > NAP_SECS) this.endNap();
            else if (this.phaseT > 0.3) h.act = 'curl';
            // Friends settle down beside the hero
        }
        endNap() {
            this.phase = 'play'; this.phaseT = 0;
            this.hero.act = null;
            this.ai.route = null;
            this.ai.actCool = 6;
            this.say(TL.pick(this.r, ['*STREEEETCH*', 'REFRESHED!', 'ONWARDS!', 'WHAT A NAP.']), 1.8);
        }

        // ---- Friends: rare, a few minutes apart, five at most -------------------------
        stepFriends(dt) {
            if (this.config.companions === false || this.friends.length >= MAX_FRIENDS) return;
            if ((this.friendT -= dt) > 0) return;
            this.friendT = this.rand(...FRIEND_EVERY);
            const kind = TL.friendFor(TL.pick(this.r, this.treatKinds), this.r);
            this.addFriend(kind);
        }
        addFriend(kind) {
            if (this.friends.length >= MAX_FRIENDS) return false;
            this.friends.push({ kind, joined: this.time });
            this.stats.friends++; this.tally.friends++;
            const name = (this.names[kind] || 'A FRIEND').toUpperCase();
            this.say(`${/^(A|AN|THE) /.test(name) ? name : 'A ' + name} JOINS THE STROLL!`, 3);
            const p = this.friendAt(this.friends.length - 1);
            if (p) this.burst(p.x, p.y - 6, 'heart', 5);
            return true;
        }
        friendAt(i) { return this.trail[Math.min(this.trail.length - 1, (i + 1) * GAP)]; }

        // ---- Where are we ----------------------------------------------------------------
        biomeAt(x) {
            const ch = this.world.chunkAt(Math.floor(x / TILE));
            if (!ch) return this.biome || 'garden';
            if (ch.from && x < (ch.x0 + ch.w * 0.5) * TILE) return ch.from;
            return ch.biome;
        }
        weatherHere() { const ch = this.world.chunkAt(Math.floor(this.hero.x / TILE)); return ch ? ch.weather : 'clear'; }
        updateBiome(first = false) {
            const b = this.biomeAt(this.hero.x);
            if (b === this.biome) { this.biomeT = 0; return; }
            if (!first && (this.biomeT = (this.biomeT || 0) + STEP) < 1.2) return;     // no flicker at the blend
            this.biomeT = 0;
            this.biome = b;
            this.stats.biomes.push(b);
            const B = N.BIOMES[b];
            if (!first || true) this.banner = { text: B.name.toUpperCase(), sub: first ? 'A STROLL BEGINS' : TL.pick(this.r, ['ON WE GO', 'A NEW PLACE', 'STROLLING ON', 'WHAT\'S THIS?']), t: 3.6 };
            if (!first) this.say(TL.pick(this.r, B.lines), 2.2);
        }

        // ---- The camera: the hero a third of the way in, looking ahead ----------------
        camera(dt) {
            const h = this.hero;
            const lead = h.face < 0 ? 0.55 : 0.36;
            const target = h.x - this.view.W * lead;
            const k = Math.min(1, dt * 3.2);
            this.camX += (target - this.camX) * k;
            this.camX = Math.max(this.camX, this.world.minCol * TILE + 4);
            this.camX = Math.min(this.camX, this.world.maxCol * TILE - this.view.W - 4);
        }
        snapCamera() { this.camX = this.hero.x - this.view.W * 0.36; this.camera(0); }
        resize(W, H) { this.view = { W, H }; while (this.world.maxCol * TILE < this.camX + W * 2 + 200) this.buildNow(); }

        // ---- The autoplay ------------------------------------------------------------------
        // Where the hero stands, as a standing spot
        nodeHere() {
            const h = this.hero, W = this.world;
            const r = Math.round(h.y / TILE), c = Math.floor(h.x / TILE);
            if (N.standable(W, c, r)) return { c, r };
            const c2 = Math.floor((h.x + (h.x % TILE < TILE / 2 ? -HW : HW)) / TILE);
            if (N.standable(W, c2, r)) return { c: c2, r };
            for (const cc of [c - 1, c + 1]) if (N.standable(W, cc, r)) return { c: cc, r };
            return null;
        }
        // Plan a route from here to the farthest point in view and a little
        // beyond, through a crate to bonk or a ledge of treats if they're near
        plan() {
            const ai = this.ai, W = this.world, M = this.Mnow;
            const from = this.nodeHere();
            ai.replan = 3;
            if (!from) { ai.route = null; return; }
            const lo = Math.max(W.minCol, from.c - 12), hi = Math.min(W.maxCol - 11, from.c + Math.ceil(this.view.W / TILE) + 24);
            const res = N.search(W, M, from, lo, hi, { edgeLimit: W.maxCol - 11, max: 4000 });
            // The farthest reachable spot, the cheapest among equals
            let best = null, bc = -1, bd = Infinity;
            for (const [k, d] of res.dist) { const c = N.colOf(k); if (c > bc || (c === bc && d < bd)) { best = k; bc = c; bd = d; } }
            // A detour: an un-bonked crate above a spot, or treats on a ledge, close ahead
            let detour = null;
            const near = from.c + 26;
            for (const ch of W.chunks) {
                if (ch.x0 > near || ch.x0 + ch.w < from.c) continue;
                for (const [key, cr] of Object.entries(ch.crates)) {
                    if (cr.done) continue;
                    const [c, r] = key.split(',').map(Number);
                    if (c < from.c || c > near) continue;
                    for (let rr = r + 2; rr <= r + 6; rr++) { const k = N.key(c, rr); if (res.dist.has(k) && N.standable(W, c, rr)) { if (!detour || c < detour.c) detour = { c, r: rr, crate: { c, r }, k }; break; } }
                }
            }
            const goal = detour ? detour.k : best;
            if (goal === null || goal === undefined) { ai.route = null; return; }
            ai.route = N.route(res.prev, goal);
            ai.goalCrate = detour ? detour.crate : null;
            ai.i = 0;
        }

        think() {
            const h = this.hero, ai = this.ai;
            ai.sinceMistake += STEP;
            if (ai.actCool > 0) ai.actCool -= STEP;
            if (ai.replan > 0) ai.replan -= STEP;
            // In the air: carry out the jump as planned
            if (!h.ground) {
                // Bounced off a spring past the plan: keep going the way we were
                if (ai.jump && h.events?.some(e => e.k === 'spring')) ai.jump = null, ai.airDir = h.face || 1;
                if (ai.jump) { const d = N.inputAt(ai.jump.j, ai.jump.k++); return { dir: d }; }
                return { dir: ai.airDir || (h.events?.some(e => e.k === 'spring') ? 1 : 0) };
            }
            if (ai.jump) { ai.jump = null; ai.airDir = 0; }
            // A little act of strolling: sniffing, napping, watching, peering
            if (ai.act) return this.doAct();
            if (ai.wait > 0) { ai.wait--; return { dir: 0 }; }
            if (ai.back > 0) { ai.back--; return { dir: -1 }; }
            // Stuck? (a watchdog, never seen to bite)
            if (Math.abs(h.x - ai.lastX) > 2) { ai.lastX = h.x; ai.stuck = 0; }
            else if ((ai.stuck += STEP) > 7) { ai.stuck = 0; ai.route = null; if (ai.stuck2 = (ai.stuck2 || 0) + 1, ai.stuck2 > 2) { ai.stuck2 = 0; return { dir: 1, jump: true }; } }
            const here = this.nodeHere();
            if (!here) return { dir: h.face };
            const hk = N.key(here.c, here.r);
            // Follow the route; replan when off it, at its end, or now and then
            let idx = -1;
            if (ai.route) for (let i = ai.i; i < Math.min(ai.route.length, ai.i + 4); i++) if (ai.route[i].from === hk) { idx = i; break; }
            if (idx < 0 || ai.replan <= 0) { this.plan(); idx = ai.route && ai.route.length && ai.route[0].from === hk ? 0 : -1; }
            if (idx < 0) {
                // At the goal: a crate to bonk overhead?
                if (ai.goalCrate && here.c === ai.goalCrate.c && !this.crateDone(ai.goalCrate)) return this.jumpNow({ dir: 0, steer: 0 });
                ai.goalCrate = null;
                return this.maybeIdle() || { dir: 0 };
            }
            ai.i = idx;
            const e = ai.route[idx];
            // Something lovely to stop for?
            const act = this.maybeAct(here);
            if (act) return act;
            // Critters ahead?
            const careful = this.careful(e);
            if (careful) return careful;
            const cx = N.nodeX(here.c);
            switch (e.k) {
                case 'walk': return { dir: e.dir };
                case 'off': ai.jump = { j: { dir: e.dir, steer: 999 }, k: 0 }; ai.airDir = e.dir; return { dir: e.dir };
                case 'warp': {
                    if (Math.abs(h.x - cx) > 1.2) return { dir: Math.sign(cx - h.x) };
                    h.x = cx;
                    this.startWarp(e.warp);
                    return { dir: 0 };
                }
                case 'jump': {
                    const step = h.vx ? Math.abs(h.vx) * STEP + 0.01 : this.M.run * this.paceK() * STEP + 0.01;
                    if (Math.abs(h.x - cx) > Math.max(1.2, step)) return { dir: Math.sign(cx - h.x) };
                    h.x = cx;
                    // Now and then, a human misjudgement: it looks the other way and
                    // strolls straight off the edge
                    if (this.overGap(e) && e.j.dir && ai.sinceMistake > 60 && this.chance(this.diff.miss * 0.6)) {
                        ai.sinceMistake = 0; this.stats.mistakes++; this.stats.gapMistakes = (this.stats.gapMistakes || 0) + 1;
                        ai.jump = { j: { dir: e.j.dir, steer: 999 }, k: 0 }; ai.airDir = e.j.dir;
                        if (this.chance(0.5)) this.say(TL.pick(this.r, ['LA LA LA...', 'WHAT A NICE CLOUD.', 'HMM HMM HMM...']), 1.2);
                        return { dir: e.j.dir };
                    }
                    return this.jumpNow(e.j);
                }
            }
            return { dir: 0 };
        }
        jumpNow(j) {
            this.ai.jump = { j, k: 1 };
            return { dir: N.inputAt(j, 0), jump: true };
        }
        crateDone(cr) { return this.world.tile(cr.c, cr.r) !== N.CRATE; }
        overGap(e) {
            const a = N.colOf(e.from), b = N.colOf(e.to);
            for (let c = Math.min(a, b) + 1; c < Math.max(a, b); c++) if (N.isGap(this.world, c)) return true;
            return false;
        }

        // Critters in the way: wait, back off, hop over, or pounce
        careful(e) {
            const h = this.hero, ai = this.ai;
            if (this.diff.harmless || this.power?.k === 'bell' || this.power?.k === 'laser') return null;
            if (ai.dangerCool > 0) { ai.dangerCool--; return null; }
            const near = this.foes.filter(f => !f.dead && f.out && Math.abs(f.x - h.x) < 70 && !(ai.ignore.get(f) > this.time));
            if (!near.length) return null;
            ai.dangerCool = 3;
            const plan = e.k === 'jump' ? null : { dir: e.k === 'walk' || e.k === 'off' ? e.dir : 0 };
            if (!plan) return null;          // a jump's own path is checked as it starts below
            const verdict = this.foresee(near, k => ({ dir: plan.dir }), 36);
            if (verdict !== 'hit') return null;
            const soon = this.seenAt;
            // A human miss now and then: blunders on
            if (this.chance(this.diff.miss * 0.6)) { for (const f of near) ai.ignore.set(f, this.time + 2.5); this.stats.mistakes++; return null; }
            const pounceable = near.some(f => N.FOES[f.k].stomp);
            const tryJumps = want => {
                for (const j of N.JUMPS) {
                    if (j.dir < 0) continue;
                    const v = this.foresee(near, k => ({ dir: N.inputAt(j, k), jump: k === 0 }), 90, true);
                    if (v === want || (want === 'clear' && v === 'pounce')) return j;
                }
                return null;
            };
            let j = pounceable && this.chance(0.7) ? tryJumps('pounce') : null;
            if (j) { this.ai.route = null; return this.jumpNow(j); }
            // Something coming: let it pass (or turn) if standing still is safe; something
            // that never moves (a cactus) has to be hopped
            const moving = near.some(f => f.m !== 'still' && f.m !== 'pop');
            if (moving && this.chance(0.5) && this.foresee(near, () => ({ dir: 0 }), 30) === 'clear') { ai.wait = 10; return { dir: 0 }; }
            j = tryJumps('clear');
            if (j) { this.ai.route = null; return this.jumpNow(j); }
            // Not yet: keep coming, and look again next step, until it's close
            if (soon > 7) { ai.dangerCool = 0; return null; }
            if (moving && this.foresee(near, () => ({ dir: 0 }), 30) === 'clear') { ai.wait = 10; return { dir: 0 }; }
            if (this.foresee(near, () => ({ dir: -plan.dir || -1 }), 30) === 'clear') { ai.back = 12; return { dir: -plan.dir || -1 }; }
            return null;
        }
        // Run the hero and these critters forward: 'hit', 'pounce' or 'clear'
        // (and, in this.seenAt, the step it happened). With `land`, the hero
        // must also come down somewhere it can stand.
        foresee(foes, inputAt, steps, land = false) {
            const W = this.world, M = this.Mnow, h = this.hero;
            const b = { ...h, events: null };
            const fs = foes.map(f => ({ ...f }));
            const speed = this.paceK();
            for (let k = 0; k < steps; k++) {
                this.seenAt = k;
                const prevY = b.y;
                N.stepBody(b, inputAt(k), W, M, STEP, { speed });
                if (b.events.some(e => e.k === 'fell')) return 'hit';
                for (const f of fs) {
                    N.stepFoe(f, W, STEP, b, { speed: this.diff.speed });
                    const v = N.foeHit(f, b, prevY);
                    if (v === 'hit') return 'hit';
                    if (v === 'pounce') return 'pounce';
                }
                if (land && b.ground && k > 2) return N.standable(W, Math.floor(b.x / TILE), Math.round(b.y / TILE)) || N.standable(W, Math.floor((b.x + HW) / TILE), Math.round(b.y / TILE)) ? 'clear' : 'hit';
            }
            return land ? 'hit' : 'clear';
        }

        // ---- Strolling: the little things the autoplay stops for -------------------------
        maybeAct(here) {
            const ai = this.ai, h = this.hero;
            if (this.config.pace === 'dash' || ai.actCool > 0 || this.foeNear(h.x, 80) || this.power) return null;
            const ch = this.world.chunkAt(here.c);
            if (!ch) return null;
            const poi = ch.pois.find(p => !p.done && Math.abs(p.x - h.x) < 2.5 && Math.abs(p.y - h.y) < 2);
            if (!poi) return null;
            poi.done = true;
            const trot = this.config.pace === 'trot';
            const want = { flower: 0.65, sunbeam: 0.55, butterfly: 0.55, leaf: 0.5, pond: 0.7, oasis: 0.7 }[poi.k] ?? 0.35;
            if (!this.chance(trot ? want * 0.4 : want)) return null;
            let k = { flower: 'sniff', sunbeam: 'nap', butterfly: 'watch', leaf: 'chase', pond: 'peer', oasis: 'peer', moon: 'moon' }[poi.k] || 'look';
            if (k === 'nap' && this.dark > 0.5) k = 'moon';
            if (k === 'moon' && this.dark < 0.3) k = 'look';
            if (k === 'chase' && !(ai.route && ai.route.slice(ai.i, ai.i + 4).every(e => e.k === 'walk'))) k = 'look';
            const secs = { sniff: [2.4, 3.6], nap: [6, 9], watch: [3, 4.2], chase: [1.1, 1.6], peer: [2.6, 3.6], moon: [2.6, 3.4], look: [1.8, 2.8] }[k];
            this.startAct(k, this.rand(...secs), poi.k);
            return this.doAct();
        }
        maybeIdle() { return null; }
        startAct(k, t, about = null) {
            const ai = this.ai;
            ai.act = { k, t, dur: t, about, sneeze: k === 'sniff' && this.chance(0.3) };
            this.hero.act = k;
            this.stats.acts[k] = (this.stats.acts[k] || 0) + 1;
            ai.actCool = this.config.pace === 'trot' ? this.rand(18, 30) : this.rand(7, 15);
            const lines = { sniff: QUIPS.sniff, nap: QUIPS.nap, peer: QUIPS.peer, watch: QUIPS.watch, chase: QUIPS.chase, moon: QUIPS.moon, look: QUIPS.look, groom: QUIPS.groom };
            if (this.chance(k === 'look' ? 0.4 : 0.75)) this.say(TL.pick(this.r, lines[k]), Math.min(2.4, t));
        }
        doAct() {
            const ai = this.ai, a = ai.act;
            a.t -= STEP;
            if (a.sneeze && a.t < 0.6 && !a.sneezed) { a.sneezed = true; this.say(TL.pick(this.r, QUIPS.sneeze), 1.2); this.burst(this.hero.x + this.hero.face * 6, this.hero.y - 8, 'pollen', 6); this.hero.vx = 0; }
            if (a.k === 'peer' && !a.fished && a.t < a.dur * 0.6) { a.fished = true; this.events.push({ k: 'fish', x: this.hero.x + this.hero.face * 20 }); }
            if (a.t <= 0) { ai.act = null; this.hero.act = null; ai.route = null; return { dir: 0 }; }
            if (a.k === 'chase') return { dir: 1 };
            return { dir: 0 };
        }
        get events() { return this._events || (this._events = []); }
        // The manager takes these each frame (a fish jumping for the one peering in)
        takeEvents() { const e = this._events || []; this._events = []; return e; }

        shakeSnow() { this.burst(this.hero.x, this.hero.y - 18, 'snow', Math.round(this.hero.snow * 2)); this.hero.snow = 0; }

        // ---- Words and sparkles ----------------------------------------------------------------
        say(text, t = 2) {
            if (this.config.bubbles === false) return;
            this.bubbles = this.bubbles.filter(b => b.who !== 'hero');
            this.bubbles.push({ who: 'hero', text, t });
        }
        float(text, x, y) { this.floaters.push({ text, x, y, t: 1.1 }); if (this.floaters.length > 12) this.floaters.shift(); }
        burst(x, y, k, n) {
            const cap = Math.round(160 * Math.max(0.3, this.density));
            n = Math.max(1, Math.round(n * Math.max(0.4, this.density)));
            for (let i = 0; i < n && this.particles.length < cap; i++) {
                const a = this.r() * Math.PI * 2, s = 20 + this.r() * 50;
                this.particles.push({ k, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (k === 'heart' ? 30 : 40), life: k === 'confetti' ? 1.4 : 0.6 + this.r() * 0.4, c: Math.floor(this.r() * 6) });
            }
        }
        stepParticles(dt) {
            for (const p of this.particles) {
                p.life -= dt;
                p.vy += (p.k === 'heart' || p.k === 'pollen' ? 20 : p.k === 'confetti' ? 90 : 300) * dt;
                p.x += p.vx * dt; p.y += p.vy * dt;
            }
            this.particles = this.particles.filter(p => p.life > 0);
        }

        // Put the hero down on the ground at x (the smoke test's and the proofs' doorway)
        goTo(x) {
            const c = Math.floor(x / TILE);
            let s = this.world.surface(c), cc = c;
            for (let i = 1; s >= ROWS && i < 12; i++) { cc = c + i; s = this.world.surface(cc); }
            const h = this.hero;
            Object.assign(h, { x: N.nodeX(cc), y: s * TILE, vx: 0, vy: 0, ground: true, peak: s * TILE, act: null, warp: null });
            this.safe = { x: h.x, y: h.y };
            this.ai = this.freshAi();
            this.resetTrail();
            this.snapCamera();
            this.biomeT = 99;
            this.updateBiome();
            while (this.world.maxCol * TILE < this.camX + this.view.W * 2) this.buildNow();
        }

        // For the smoke test and the curious
        debug() {
            const h = this.hero;
            return { phase: this.phase, biome: this.biome, x: Math.round(h.x), y: Math.round(h.y), lives: this.lives, treats: this.treats, friends: this.friends.length, manual: this.manual.active, act: h.act, power: this.power?.k || null, box: this.box, stretch: this.stats.stretches, chunks: this.world.chunks.length, hero: this.heroKey };
        }
    }

    NineGame.DIFFICULTY = DIFFICULTY;
    NineGame.PACE = PACE;
    NineGame.MANUAL_IDLE = MANUAL_IDLE;
    NineGame.MAX_FRIENDS = MAX_FRIENDS;
    NineGame.FRIEND_EVERY = FRIEND_EVERY;
    NineGame.QUIPS = QUIPS;
    return NineGame;
})();

if (typeof module !== 'undefined') module.exports = NineGame;
