// ============================================================================
// Im-paw-sible Tower: the game itself, without a screen (SPEC §10.49)
//
// TowerGame holds one game: the villain who took the treats, the rooms it
// climbs through, the hero and the friends trailing after it, hazards,
// power-ups and the autoplay that plays it when nobody else is. It is
// stepped at a fixed 60 Hz by the manager, which only draws what it finds
// here and passes input in, so the unit tests can play whole games.
// ============================================================================

const TowerGame = (() => {
    'use strict';
    const T = TowerLogic;
    const STEP = T.STEP;

    // spawn: how often hazards come (× the villain's own pace); speed: how
    // fast they move; forgive: px of a hazard that may brush the hero before
    // it counts (below zero, a near thing counts); lives: the most a game
    // starts with, whatever the Lives setting; miss: how often the autoplay
    // fails to notice a hazard; look: steps between its looks ahead.
    const DIFFICULTY = {
        peaceful: { spawn: 0.6, speed: 0.85, forgive: 3, miss: 0.02, look: 3, harmless: true },
        easy: { spawn: 0.75, speed: 0.9, forgive: 2.5, miss: 0.03, look: 3 },
        normal: { spawn: 1, speed: 1, forgive: 1, miss: 0.06, look: 3 },
        hard: { spawn: 1.4, speed: 1.15, forgive: 0, miss: 0.08, look: 4 },
        impawsible: { spawn: 2.1, speed: 1.35, forgive: -1.5, miss: 0.16, look: 6, lives: 3 },
    };
    const LIVES = 9;           // cats have nine; everyone else borrows them
    const LIVES_WORDS = { 1: 'ONE', 2: 'TWO', 3: 'THREE', 4: 'FOUR', 5: 'FIVE', 6: 'SIX', 7: 'SEVEN', 8: 'EIGHT', 9: 'NINE' };
    const MANUAL_IDLE = 10;    // seconds without input before the autoplay takes over again
    const BOLD_AFTER = 10;     // seconds held back by hazards without getting anywhere before the autoplay chances it
    const BOLD_FOR = 3;        // ...and for how long it does
    const TRAIL = 720;         // steps of the hero's path kept for the friends behind
    const GAP = 11;            // steps between friends in the trail
    // Friends are earned: treats fill a bowl, and a full bowl brings one
    // (every: treats to a friend; perStage: at most this many in one room).
    // A level has six to eight treats and the autoplay eats most of them, so
    // "now and then" is about one friend a room. The trail stops at CAP; past
    // it a treat only scores.
    const FRIENDS = {
        often: { every: 3, perStage: 3 },
        sometimes: { every: 6, perStage: 2 },
        rarely: { every: 12, perStage: 1 },
    };
    const CAP = 6;

    const QUIPS = {
        start: ['TREATS. NOW.', 'HERE I COME!', 'UP WE GO!', 'NOBODY TAKES MY SNACKS.', 'HOW HARD CAN IT BE?'],
        treat: ['NOM!', 'YUM!', 'MINE AGAIN!', 'SNACK GET!', 'OOH!'],
        bonked: ['OOF.', 'I MEANT TO DO THAT.', 'RUDE!', 'THAT WAS PART OF THE PLAN.', 'NINE LIVES, RIGHT?', 'I AM FINE. TOTALLY FINE.'],
        near: ['!!', 'YIKES!', 'CLOSE ONE!', 'WHOA!'],
        groom: ['*LICK LICK*', '*TIDIES WHISKERS*', '*GROOM*'],
        stare: ['...', 'I SEE YOU.', 'GRRR.', 'HMM.'],
        bold: ['FORTUNE FAVOURS THE BOLD!', 'NOW OR NEVER!', 'CHAAARGE!', 'HERE GOES NOTHING!'],
        bat: ['!!!', 'MUST. BAT.', 'STRING!!', 'BALL!!'],
        laser: ['THE DOT!', 'RED DOT!!', 'GET IT!'],
        catnip: ['ZOOMIES!', 'WHEEE!', 'NYOOOM!'],
        slip: ['WHOA!', 'SLIPPY!', 'WHEEE?'],
        sneeze: ['ACHOO!', 'A-A-ACHOO!', 'PFFT!'],
        shrug: ['FLOOF!', 'TOO FLUFFY.', 'NOPE.'],
        push: ['BONK!', 'OUTTA MY WAY.', 'BOOP.'],
        stun: ['@_@', '*SEES STARS*', 'WOBBLE...'],
        clear: ['GOTCHA!', 'HA!', 'TREATS RECOVERED!', 'TOO EASY.'],
    };
    const CLEAR_LINES = ['TREATS RECOVERED!', 'SNACK JUSTICE!', 'THE SACK IS OURS!', 'HOORAY FOR SNACKS!', 'A HEROIC NIBBLE!'];

    class TowerGame {
        // opts: { W, H, config, date, seed, heroes: { key: { speed, currency, variants } }, density }
        constructor(opts) {
            this.W = opts.W; this.H = opts.H;
            this.config = opts.config;
            this.date = opts.date || new Date();
            this.heroes = opts.heroes;
            this.density = opts.density ?? 1;
            this.r = T.mulberry(opts.seed || 1);
            this.gameNo = 0;
            this.villainTurn = Math.floor(this.r() * T.VILLAIN_ORDER.length);
            this.ids = 1;
            this.particles = [];
            this.floaters = [];
            this.bubbles = [];
            this.manual = { active: false, idle: 0, dir: 0, up: false, down: false, jump: false, takeovers: 0, resumes: 0 };
            this.stats = { stages: 0, clears: 0, bonks: 0, treats: 0, friends: 0, games: 0, villains: [], nearMisses: 0, distractions: 0, swats: 0 };
            this.newGame();
        }

        // The villains in rotation now (the seasonal ones only in season)
        villainsNow() { return T.villainsFor(this.date.getMonth()); }
        get diff() { return DIFFICULTY[this.config.difficulty] || DIFFICULTY.normal; }
        // Hazard density (0 to 2): how many the villain throws, and how often
        get hazardRate() { const d = Number(this.config.hazardDensity); return Number.isFinite(d) ? Math.max(0, d) : 1; }
        get startLives() { return Math.min(Number(this.config.lives) || LIVES, this.diff.lives || LIVES); }
        rand(a = 0, b = 1) { return a + (b - a) * this.r(); }

        // ---- Games and stages --------------------------------------------------------
        newGame() {
            const c = this.config;
            this.gameNo++;
            this.stats.games++;
            if (c.villain && c.villain !== 'rotate' && T.VILLAINS[c.villain]) this.villainKey = c.villain;
            else { const now = this.villainsNow(); this.villainKey = now[(this.villainTurn++) % now.length]; }
            this.stats.villains.push(this.villainKey);
            this.pickHero();
            this.stages = T.stagesFor(c.room, this.r, this.date.getMonth(), c.xmasTree !== false, T.VILLAINS[this.villainKey].home);
            this.stageNo = 0;
            this.score = 0;
            this.lives = this.startLives;
            this.friends = [];
            this.collected = 0;
            this.bowl = 0;
            this.startStage(true);
            this.phase = 'card';
            this.phaseT = 0;
            this.say('villain', T.VILLAINS[this.villainKey].taunts[0], 3);
        }

        pickHero() {
            const c = this.config, keys = Object.keys(this.heroes);
            const pool = T.heroPool(c.hero, keys);
            const key = pool.length === 1 ? pool[0] : T.pick(this.r, pool);
            const n = this.heroes[key]?.variants || 1;
            this.heroKey = key;
            this.variant = pool.length === 1 && c.hero !== 'cats' && c.hero !== 'everyone' ? Math.min(n - 1, c.heroVariant || 0) : Math.floor(this.r() * n);
            this.M = T.moves(key, this.heroes[key]?.speed || 1);
            this.treatKinds = T.treatsFor(key, this.heroes[key]?.currency);
        }

        get room() { return this.stages[this.stageNo]; }

        startStage(first = false) {
            const seed = (this.r() * 4294967296) >>> 0;
            this.stageSeed = seed;
            this.buildLevel();
            this.stageFriends = 0;
            this.stats.stages++;
            this.phase = 'play';
            this.phaseT = 0;
            this.banner = { text: this.level.name, sub: T.ROOMS[this.room].name, t: 3.2 };
            if (!first) this.say('hero', T.pick(this.r, QUIPS.start), 2);
        }

        // The level for this stage at the current size (a resize rebuilds it)
        buildLevel() {
            const L = this.level = T.stageLevel({ W: this.W, H: this.H, room: this.room, seed: this.stageSeed, levels: this.config.levels });
            L.treats.forEach((t, i) => { t.kind = this.treatKinds[(i + this.stageNo) % this.treatKinds.length]; t.got = false; t.bob = this.r() * 6; });
            L.powerups.forEach(p => { p.got = false; });
            const s = L.segs[L.start.seg];
            this.hero = T.newBody(L.start.x, T.segY(s, L.start.x), s.id);
            this.hero.stun = 0; this.hero.slipT = 0; this.hero.slipDir = 0; this.hero.invuln = 0; this.hero.distracted = 0; this.hero.flat = 0; this.hero.anim = 0; this.hero.sneeze = 0;
            this.shrug = this.M.shrug;
            this.hazards = [];
            this.trail = [];
            for (let i = 0; i < TRAIL; i++) this.trail.push({ x: this.hero.x - Math.min(i, 200) * 0.0, y: this.hero.y, face: 1, climb: false, air: false });
            const g = L.segs[L.goal.seg];
            this.villain = { x: L.goal.x, y: T.segY(g, L.goal.x), face: -L.goal.side, mode: 'perch', t: 0, throwT: 1.5, frame: 0, flee: null };
            this.timers = { villain: 1.2, room: 3 + this.r() * 3, toy: 18 + this.r() * 14, taunt: 5 + this.r() * 4 };
            this.power = { laser: 0, catnip: 0, dot: null };
            this.ai = { route: null, k: 0, target: null, replan: 0, wait: 0, act: null, calm: 8 + this.r() * 10, blind: new Set(), seen: new Set(), lastSeg: -1, hold: 0, stuck: 0, lastX: 0, held: 0, bold: 0 };
            this.puddleT = 0;
        }

        resize(W, H) {
            if (W === this.W && H === this.H) return;
            this.W = W; this.H = H;
            const got = this.level ? this.level.treats.filter(t => t.got).length : 0;
            this.buildLevel();
            // Treats already eaten stay eaten
            for (let i = 0; i < got && i < this.level.treats.length; i++) this.level.treats[i].got = true;
        }

        // ---- Input ---------------------------------------------------------------------
        // A key or a gesture: the player has the reins at once
        input(change) {
            const m = this.manual;
            if (!m.active) m.takeovers++;
            m.active = true;
            m.idle = 0;
            Object.assign(m, change);
            this.ai.act = null;
        }
        release() { this.manual.active = false; this.manual.dir = 0; this.manual.up = this.manual.down = false; }

        // ---- The step ------------------------------------------------------------------
        step(dt = STEP) {
            this.phaseT += dt;
            this.updateParticles(dt);
            for (const b of this.bubbles) b.t -= dt;
            this.bubbles = this.bubbles.filter(b => b.t > 0);
            for (const f of this.floaters) { f.t -= dt; f.y -= 10 * dt; }
            this.floaters = this.floaters.filter(f => f.t > 0);
            if (this.banner && (this.banner.t -= dt) <= 0) this.banner = null;
            const m = this.manual;
            if (m.active && !m.dir && !m.up && !m.down && (m.idle += dt) > MANUAL_IDLE) { this.release(); m.resumes++; }
            else if (m.active && (m.dir || m.up || m.down)) m.idle = 0;
            switch (this.phase) {
                case 'card': this.stepWorld(dt, false); if (this.phaseT > 2.6) { this.phase = 'play'; this.phaseT = 0; } break;
                case 'play': this.stepPlay(dt); break;
                case 'bonk': this.stepWorld(dt, true); this.stepBonk(dt); break;
                case 'clear': this.stepWorld(dt, false); this.stepClear(dt); break;
                case 'intermission': if (this.phaseT > 4.4) { this.stageNo++; this.startStage(); } break;
                case 'gameover': this.stepWorld(dt, false); if (this.phaseT > 4.5) this.newGame(); break;
                case 'victory': this.stepWorld(dt, false); if (this.phaseT > 6) this.newGame(); break;
            }
        }

        // Hazards and the villain keep moving while the hero can't
        stepWorld(dt, hazardsToo) {
            this.stepVillain(dt);
            if (hazardsToo) this.stepHazards(dt, false);
            this.recordTrail();
        }

        stepPlay(dt) {
            const h = this.hero, M = this.M;
            this.stepVillain(dt);
            this.spawn(dt);
            this.stepHazards(dt, true);
            if (this.phase !== 'play') return;
            // What the hero does: the player, or the autoplay
            let inp = this.manual.active ? { dir: this.manual.dir, up: this.manual.up, down: this.manual.down, jump: this.manual.jump } : this.think(dt);
            this.manual.jump = false;
            h.anim += dt;
            if (h.stun > 0) { h.stun -= dt; inp = { dir: 0 }; }
            if (h.distracted > 0) { h.distracted -= dt; inp = { dir: 0 }; }
            if (h.sneeze > 0) { h.sneeze -= dt; inp = { dir: 0 }; }
            if (h.invuln > 0) h.invuln -= dt;
            const mods = { speed: (this.power.catnip > 0 ? 1.6 : this.power.laser > 0 ? 1.2 : 1), jump: this.power.catnip > 0 ? 1.1 : 1 };
            if (h.slipT > 0) { h.slipT -= dt; mods.slip = h.slipDir; if (h.state === 'ground') inp = { dir: 0 }; }
            h.act = inp.act || (h.distracted > 0 ? 'bat' : null);
            T.stepBody(h, inp, this.level, M, dt, mods);
            if (h.landed && h.landed.hard && !h.landed.bounce) {
                h.stun = 1.1;
                this.say('hero', T.pick(this.r, QUIPS.stun), 1.2);
                this.burst(h.x, h.y - 10, 'star', 5);
            } else if (h.landed && h.landed.fall > 10) this.burst(h.x, h.y, 'dust', 3);
            if (h.landed && h.landed.bounce) { this.burst(h.x, h.y, 'spark', 4); this.ai.bounced = true; this.boing = 0.3; }
            // Puddles
            if (h.state === 'ground' && h.slipT <= 0 && h.invuln <= 0) {
                for (const p of this.level.puddles) if (p.seg === h.seg && Math.abs(h.x - p.x) < p.w / 2 && (this.puddleT -= dt) <= 0) {
                    h.slipT = 0.45; h.slipDir = h.face || 1; this.puddleT = 1.2;
                    this.say('hero', T.pick(this.r, QUIPS.slip), 1);
                    this.burst(h.x, h.y, 'drop', 4);
                }
            }
            this.power.laser = Math.max(0, this.power.laser - dt);
            this.power.catnip = Math.max(0, this.power.catnip - dt);
            this.collect();
            this.recordTrail();
            // At the top: the villain flees
            const L = this.level, v = this.villain;
            if (h.state === 'ground' && h.seg === L.goal.seg && Math.abs(h.x - v.x) < 18) this.reachTop();
        }

        recordTrail() {
            const h = this.hero;
            const last = this.trail[0];
            if (last && Math.abs(last.x - h.x) < 0.05 && Math.abs(last.y - h.y) < 0.05) { this.still = (this.still || 0) + 1; if (this.still < 60) return; }
            this.still = 0;
            this.trail.unshift({ x: h.x, y: h.y, face: h.face, climb: h.state === 'climb', air: h.state === 'air' });
            if (this.trail.length > TRAIL) this.trail.pop();
        }

        // Where the n-th friend is (0 nearest the hero)
        friendAt(n) {
            const i = Math.min(this.trail.length - 1, (n + 1) * GAP);
            return this.trail[i];
        }

        collect() {
            const h = this.hero, L = this.level;
            for (const t of L.treats) {
                if (t.got || Math.abs(t.x - h.x) > 7 || Math.abs(t.y - (h.y - 5)) > 9) continue;
                t.got = true;
                this.collected++;
                this.stats.treats++;
                this.score += 100;
                if (this.feed(t)) {
                    this.floaters.push({ x: t.x, y: t.y - 6, text: '+1 FRIEND!', t: 1.8 });
                    this.burst(t.x, t.y, 'confetti', 12);
                } else this.floaters.push({ x: t.x, y: t.y - 6, text: '+100', t: 1 });
                this.burst(t.x, t.y, 'spark', 8);
                if (this.r() < 0.5) this.say('hero', T.pick(this.r, QUIPS.treat), 1);
                this.ai.route = null;
            }
            for (const p of L.powerups) {
                if (p.got || Math.abs(p.x - h.x) > 7 || Math.abs(p.y - (h.y - 5)) > 9) continue;
                p.got = true;
                this.givePower(p.kind);
                this.ai.route = null;
            }
        }

        get friendRate() { return FRIENDS[this.config.friends] || FRIENDS.sometimes; }
        // A treat into the bowl; a full bowl brings a friend who likes it.
        // A room that has given its share keeps the bowl full for the next.
        feed(t) {
            const rate = this.friendRate;
            if (this.friends.length >= CAP) { this.bowl = 0; return false; }
            this.bowl = Math.min(rate.every, this.bowl + 1);
            if (this.bowl < rate.every || this.stageFriends >= rate.perStage) return false;
            this.bowl = 0;
            this.stageFriends++;
            this.friends.push(T.friendFor(t.kind, this.r));
            this.stats.friends++;
            return true;
        }

        givePower(kind) {
            if (kind === 'laser') { this.power.laser = 6.5; this.say('hero', T.pick(this.r, QUIPS.laser), 1.5); }
            else { this.power.catnip = 6.5; this.say('hero', T.pick(this.r, QUIPS.catnip), 1.5); }
            this.score += 50;
            this.burst(this.hero.x, this.hero.y - 6, kind === 'laser' ? 'spark' : 'leaf', 10);
        }
        // The L key: a laser pointer from nowhere
        laserNow() { if (this.phase === 'play') this.givePower('laser'); }

        reachTop() {
            this.phase = 'clear';
            this.phaseT = 0;
            this.stats.clears++;
            this.score += 500 + this.lives * 10;
            const v = this.villain;
            v.mode = 'flee'; v.t = 0; v.flee = { x: v.x, y: v.y };
            this.say('hero', T.pick(this.r, QUIPS.clear), 1.6);
            this.say('villain', T.VILLAINS[this.villainKey].flee, 3);
            this.hazards = this.hazards.filter(h => h.m === 'peel');
            this.ai.route = null;
        }

        stepClear(dt) {
            const v = this.villain;
            // The sack bursts: treats everywhere
            if (this.phaseT > 1.4 && !v.burst) {
                v.burst = true;
                this.burst(v.flee.x - v.face * 10, v.flee.y - 6, 'confetti', 26);
                this.banner = { text: T.pick(this.r, CLEAR_LINES), sub: '', t: 2.4 };
            }
            if (this.phaseT > 3.6) {
                if (this.stageNo + 1 >= this.stages.length) { this.phase = 'victory'; this.phaseT = 0; this.banner = { text: 'THE TREATS ARE HOME!', sub: `${this.friends.length} FRIENDS CAME TOO`, t: 5.5 }; this.saveBest(); }
                else { this.phase = 'intermission'; this.phaseT = 0; }
            }
        }

        stepBonk(dt) {
            const h = this.hero;
            h.flat = Math.max(0, h.flat - dt);
            this.recordTrail();
            if (this.phaseT > 1.5) {
                if (this.lives <= 0) { this.phase = 'gameover'; this.phaseT = 0; this.banner = { text: `OUT OF LIVES (ALL ${LIVES_WORDS[this.startLives] || this.startLives})`, sub: 'THE VILLAIN GETS AWAY... FOR NOW', t: 4.4 }; this.saveBest(); return; }
                this.phase = 'play'; this.phaseT = 0;
                h.invuln = 2.2; h.stun = 0; h.slipT = 0;
                if (h.state === 'climb' || h.state === 'air') { const s = T.segBelow(this.level, h.x, h.y - 1) || this.level.segs[0]; h.state = 'ground'; h.seg = s.id; h.y = T.segY(s, h.x); }
                this.hazards = this.hazards.filter(z => Math.abs(z.x - h.x) > 34 || Math.abs(z.y - h.y) > 30);
                this.say('hero', T.pick(this.r, QUIPS.bonked), 1.8);
                this.burst(h.x, h.y - 8, 'star', 6);
                this.ai.route = null; this.ai.held = 0; this.ai.bold = 0;
            }
        }

        bonk(z) {
            const h = this.hero;
            this.stats.bonks++;
            this.lives--;
            this.phase = 'bonk'; this.phaseT = 0;
            h.flat = 1.2;
            this.burst(h.x, h.y - 6, 'star', 8);
            z.dead = true;
            this.floaters.push({ x: h.x, y: h.y - 16, text: this.lives > 0 ? `${this.lives} LIVES LEFT` : 'UH OH', t: 1.5 });
        }

        saveBest() {
            this.best = { hero: this.heroKey, score: this.score };
        }

        // ---- The villain ---------------------------------------------------------------
        stepVillain(dt) {
            const v = this.villain;
            v.t += dt;
            v.frame = Math.floor(v.t * 3) % 2;
            if (v.mode === 'flee') return;
            if (v.mode === 'swoop' && !this.hazards.some(z => z.k === 'swoop')) { v.mode = 'perch'; }
            if ((this.timers.taunt -= dt) <= 0) {
                this.timers.taunt = 7 + this.r() * 7;
                this.say('villain', T.pick(this.r, T.VILLAINS[this.villainKey].taunts), 2.4);
            }
            if (v.throwing > 0) v.throwing -= dt;
            // Vacuumort trundles along the top; the squirrel fidgets
            if (this.villainKey === 'vacuumort' || this.villainKey === 'squirrel') {
                const s = this.level.segs[this.level.goal.seg];
                const home = this.level.goal.x, span = this.villainKey === 'vacuumort' ? 18 : 8;
                v.x = T.clamp(home + Math.sin(v.t * (this.villainKey === 'vacuumort' ? 0.9 : 2.3)) * span, s.x0 + 6, s.x1 - 6);
                v.y = T.segY(s, v.x);
            }
            // Look at the hero
            v.face = this.hero.x < v.x ? -1 : 1;
        }

        // ---- Hazards -------------------------------------------------------------------
        spawn(dt) {
            const d = this.diff, V = T.VILLAINS[this.villainKey], L = this.level, rate = d.spawn * this.hazardRate;
            if ((this.timers.villain -= dt * rate) <= 0 && this.villain.mode === 'perch') {
                this.timers.villain = V.every * (0.7 + this.r() * 0.6);
                const kind = weighted(this.r, V.spawn);
                this.throwHazard(kind);
            }
            const R = T.ROOMS[this.room];
            if (R.hazard && (this.timers.room -= dt * rate) <= 0) {
                this.timers.room = R.hazard[1] * (0.7 + this.r() * 0.6);
                this.roomHazard(R.hazard[0]);
            }
            if (this.config.distractions !== false && (this.timers.toy -= dt) <= 0) {
                this.timers.toy = 22 + this.r() * 20;
                this.toy();
            }
        }

        add(kind, x, y, dir, extra) {
            const H = T.HAZARDS[kind];
            if (H.one && this.hazards.some(z => z.k === kind)) return null;
            const cap = Math.max(4, Math.round(16 * this.density * Math.max(1, this.hazardRate)));
            if (this.hazards.length >= cap && !H.toy) return null;
            const z = T.newHazard(kind, x, y, dir, (this.r() * 4294967296) >>> 0, extra);
            z.id = this.ids++;
            this.hazards.push(z);
            return z;
        }

        throwHazard(kind) {
            const L = this.level, v = this.villain, H = T.HAZARDS[kind], away = -L.goal.side;
            v.throwing = 0.35;
            const floorY = f => L.ys[T.clamp(f, 0, L.F)];
            const heroFloor = this.floorOf(this.hero.y);
            switch (H.m) {
                case 'roll': case 'bounce': {
                    const z = this.add(kind, v.x + away * 8, v.y - H.r - 2, away, { air: true, vx: away * (H.v || 30) });
                    if (z) z.vy = -60;
                    break;
                }
                case 'drop': {
                    const x = this.rand(8, L.W - 8);
                    this.add(kind, x, 6, 1, {});
                    break;
                }
                case 'peel': {
                    const z = this.add(kind, v.x, v.y - 10, away, { air: true });
                    if (z) { z.vx = away * this.rand(20, 70); z.vy = -90; }
                    break;
                }
                case 'fly': {
                    const fromLeft = this.r() < 0.5, x = fromLeft ? -10 : L.W + 10;
                    const f = T.clamp(heroFloor + (this.r() < 0.5 ? 0 : 1), 0, L.F - 1);
                    if (H.dive) {
                        this.villain.mode = 'swoop';
                        const y = floorY(f + 1) + 2;
                        this.add(kind, x, y, fromLeft ? 1 : -1, { baseY: y, x0: x, span: L.W + 20, depth: Math.max(10, floorY(f) - y - 12) });
                    } else this.add(kind, x, floorY(f) - 8 - this.rand(0, 6), fromLeft ? 1 : -1, { baseY: floorY(f) - 8 - this.rand(0, 6) });
                    break;
                }
                case 'rise': {
                    // Steam: from the hero's floor or the one below, never right underfoot
                    const f = T.clamp(heroFloor - (this.r() < 0.4 ? 1 : 0), 0, L.F);
                    let x = this.rand(8, L.W - 8);
                    if (Math.abs(x - this.hero.x) < 24) x = T.clamp(this.hero.x + (x < this.hero.x ? -30 : 30), 8, L.W - 8);
                    this.add(kind, x, floorY(f) - 4, 1, {});
                    break;
                }
                case 'patrol': {
                    const segs = L.segs.filter(s => !s.ledge && !s.bouncy && s.x1 - s.x0 > 40 && s.floor >= 0 && s.floor < L.F && s.id !== this.hero.seg);
                    if (!segs.length) break;
                    const s = T.pick(this.r, segs), left = this.r() < 0.5, x = left ? s.x0 + 6 : s.x1 - 6;
                    this.add(kind, x, T.segY(s, x) - H.r, left ? 1 : -1, { air: false, seg: s.id });
                    break;
                }
            }
        }

        roomHazard(kind) {
            const L = this.level, H = T.HAZARDS[kind];
            if (H.m === 'patrol' || H.m === 'fly') return this.throwHazard(kind);
            if (kind === 'bubble') { this.add(kind, this.rand(10, L.W - 10), L.yG - 6, 1, {}); return; }
            if (kind === 'book') {
                const segs = L.segs.filter(s => !s.ground && s.floor >= 1);
                const s = T.pick(this.r, segs), x = this.rand(s.x0 + 4, s.x1 - 4);
                this.add(kind, x, T.segY(s, x) - L.S + 8, 1, {});
                return;
            }
            if (kind === 'ornament') {
                const segs = L.segs.filter(s => s.garland && s.floor >= 2);
                if (!segs.length) return;
                const s = T.pick(this.r, segs), x = this.rand(s.x0 + 4, s.x1 - 4), dir = this.r() < 0.5 ? -1 : 1;
                this.add(kind, x, T.segY(s, x) - 14, dir, { air: true, vx: 0 });
                return;
            }
            // Peas and socks and tennis balls come in from a high corner
            const f = T.clamp(L.F - 1 - Math.floor(this.r() * 2), 1, L.F), left = this.r() < 0.5;
            const x = left ? 6 : L.W - 6;
            const z = this.add(kind, x, L.ys[f] - 20, left ? 1 : -1, { air: true, vx: (left ? 1 : -1) * 30 });
            if (z) z.vy = -40;
        }

        // A ball of yarn rolls by, or a string dangles: very distracting
        toy() {
            const L = this.level, h = this.hero;
            const s = L.segs[h.seg];
            if (!s || h.state !== 'ground') return;
            const fromLeft = h.x > (s.x0 + s.x1) / 2;
            const x = fromLeft ? Math.max(s.x0 + 3, h.x - 40) : Math.min(s.x1 - 3, h.x + 40);
            this.add('yarn', x, T.segY(s, x) - 3, fromLeft ? 1 : -1, { air: false, seg: s.id, life: 12 });
        }

        stepHazards(dt, live) {
            const h = this.hero, L = this.level, sp = this.diff.speed;
            const target = { x: h.x, seg: h.state === 'ground' ? h.seg : -1 };
            const born = [];
            for (const z of this.hazards) {
                if (z.dead) continue;
                const out = T.stepHazard(z, L, dt, target, sp);
                if (Array.isArray(out)) for (const n of out) { n.id = this.ids++; born.push(n); this.burst(z.x, z.y, 'dust', 3); }
                else if (out === 'shatter') this.burst(z.x, z.y, 'glitter', 10);
                else if (out === 'pop') this.burst(z.x, z.y, 'spark', 4);
                else if (out === 'poof') this.burst(z.x, z.y, 'crumb', 4);
                if (z.k === 'yarn' && (z.life -= dt) <= 0) z.dead = true;
                if (live && !z.dead) this.hit(z);
            }
            this.hazards = this.hazards.filter(z => !z.dead).concat(born);
        }

        hit(z) {
            const h = this.hero, H = T.HAZARDS[z.k];
            if (this.phase !== 'play') return;
            // The laser's dot leads the hero into a swat
            if (this.power.laser > 0 && !H.toy && T.touches(z, h.x + h.face * 6, h.y, 6)) { this.swat(z); return; }
            if (!T.touches(z, h.x, h.y, -this.diff.forgive)) {
                if (H.eff === 'bonk' && T.touches(z, h.x, h.y, 5) && !this.ai.near?.has(z.id)) {
                    (this.ai.near = this.ai.near || new Set()).add(z.id);
                    this.stats.nearMisses++;
                    if (this.r() < 0.4) this.say('hero', T.pick(this.r, QUIPS.near), 0.9);
                }
                return;
            }
            if (H.toy) { this.distract(z); return; }
            if (H.eff === 'none') { if (z.k === 'bubble') { z.dead = true; this.burst(z.x, z.y, 'spark', 4); } return; }
            if (h.invuln > 0 || h.flat > 0) return;
            if (this.M.push && H.small) { this.swat(z, true); return; }
            if (H.eff === 'slip') { if (h.slipT <= 0) { h.slipT = 0.6; h.slipDir = h.face || 1; this.say('hero', T.pick(this.r, QUIPS.slip), 1); } if (z.m === 'roll') z.dead = true; return; }
            if (H.eff === 'sneeze') { if (h.sneeze <= 0) { h.sneeze = 0.8; this.say('hero', T.pick(this.r, QUIPS.sneeze), 1); this.burst(h.x + h.face * 4, h.y - 8, 'dust', 4); } z.dead = true; return; }
            // A bonk
            if (this.diff.harmless) { h.invuln = 0.8; this.floaters.push({ x: h.x, y: h.y - 14, text: 'BOING', t: 0.9 }); z.dead = true; return; }
            if (this.shrug > 0) { this.shrug--; h.invuln = 1; this.say('hero', T.pick(this.r, QUIPS.shrug), 1.2); this.burst(h.x, h.y - 6, 'fluff', 8); z.dead = true; return; }
            this.bonk(z);
        }

        swat(z, push) {
            z.dead = true;
            this.stats.swats++;
            this.score += 25;
            this.burst(z.x, z.y, push ? 'dust' : 'spark', 6);
            this.particles.push({ k: 'swatted', x: z.x, y: z.y, vx: (this.hero.face || 1) * 90, vy: -120, life: 1, g: 500, kind: z.k, spin: 0 });
            if (push && this.r() < 0.3) this.say('hero', T.pick(this.r, QUIPS.push), 0.8);
        }

        distract(z) {
            const h = this.hero;
            if (h.distracted > 0 || z.batted) return;
            z.batted = true;
            const chance = this.manual.active ? 0.35 : 0.75;
            if (this.r() < chance) {
                this.stats.distractions++;
                h.distracted = this.manual.active ? 0.9 : 1.6 + this.r() * 1.4;
                h.batT = 0;
                this.say('hero', T.pick(this.r, QUIPS.bat), 1.2);
                z.dir = -z.dir; z.life = Math.min(z.life, h.distracted + 1);
            }
        }

        floorOf(y) {
            const L = this.level;
            let best = 0;
            for (let f = 0; f <= L.F; f++) if (Math.abs(L.ys[f] - y) < Math.abs(L.ys[best] - y)) best = f;
            return best;
        }

        // ---- Particles and words -------------------------------------------------------
        burst(x, y, k, n) {
            const cap = Math.round(220 * this.density);
            n = Math.max(1, Math.round(n * Math.max(0.4, this.density)));
            for (let i = 0; i < n && this.particles.length < cap; i++) {
                const a = this.r() * Math.PI * 2, s = 20 + this.r() * 60;
                this.particles.push({ k, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (k === 'confetti' ? 80 : 30), life: 0.5 + this.r() * (k === 'confetti' || k === 'glitter' ? 1.4 : 0.6), g: k === 'star' ? 0 : k === 'spark' ? 60 : 260, c: Math.floor(this.r() * 6) });
            }
        }
        updateParticles(dt) {
            for (const p of this.particles) {
                p.life -= dt; p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
                if (p.k === 'star') { p.vx *= 0.92; p.vy *= 0.92; }
                if (p.spin !== undefined) p.spin += dt * 12;
            }
            this.particles = this.particles.filter(p => p.life > 0);
        }
        say(who, text, t) {
            if (this.config.bubbles === false && who === 'hero') return;
            this.bubbles = this.bubbles.filter(b => b.who !== who);
            this.bubbles.push({ who, text, t });
        }

        // ---- The autoplay --------------------------------------------------------------
        // A route over the planner's graph, hazards run forward to pick safe
        // moments, and enough personality to look like somebody playing.
        think(dt) {
            const ai = this.ai, h = this.hero, L = this.level;
            if (h.state === 'ground' && ai.lastSeg !== h.seg) {
                // A new floor: sometimes a long look at the villain
                if (ai.lastSeg >= 0 && L.segs[h.seg].floor >= L.F - 2 && !ai.stared && this.r() < 0.35) {
                    ai.stared = true;
                    ai.act = { type: 'stare', t: 0.8 + this.r() * 0.8 };
                    this.say('hero', T.pick(this.r, QUIPS.stare), 1.2);
                }
                ai.lastSeg = h.seg;
            }
            // Personality first
            if (ai.act) {
                ai.act.t -= dt;
                if (ai.act.t <= 0 || this.danger({ dir: 0 }, 0.6) < 0.6) ai.act = null;
                else return { dir: 0, act: ai.act.type };
            }
            if (ai.wait > 0) { ai.wait -= dt; if (this.danger({ dir: 0 }, 0.5) > 0.5) return { dir: 0 }; ai.wait = 0; }
            if ((ai.calm -= dt) <= 0 && h.state === 'ground') {
                ai.calm = 14 + this.r() * 18;
                if (this.danger({ dir: 0 }, 2.2) > 2.2) {
                    ai.act = { type: 'groom', t: 1.6 + this.r() * 1.2 };
                    if (this.r() < 0.5) this.say('hero', T.pick(this.r, QUIPS.groom), 1.4);
                    return { dir: 0, act: 'groom' };
                }
            }
            // Partway up something with the route spent: finish the climb
            if (h.state === 'climb' && (!ai.route || ai.k >= ai.route.length || ai.route[ai.k].type !== 'climb')) return this.safely(ai.climbDir > 0 ? { down: true } : { up: true }, dt);
            // A route
            if ((ai.replan -= dt) <= 0 || !ai.route || ai.k >= ai.route.length) {
                // (a springy spot never lets you stand: plan from it mid-bounce,
                // or it bounces on the spot forever)
                if (h.state === 'ground' || (h.state === 'air' && L.segs[h.seg]?.bouncy && (!ai.route || ai.k >= ai.route.length))) this.replan();
                else if (!ai.route) return { dir: 0 };
            }
            if (!ai.route || ai.k >= ai.route.length) return { dir: 0 };
            // Stuck? (a slip, a bump) plan again
            if (Math.abs(h.x - ai.lastX) < 0.01 && Math.abs(h.y - (ai.lastY ?? 0)) < 0.01 && !h.stun) {
                if ((ai.stuck += dt) > 2.5) { ai.stuck = 0; ai.route = null; if (h.state === 'climb') ai.climbDir = -(ai.climbDir || -1); return { dir: 0 }; }
            } else ai.stuck = 0;
            ai.lastX = h.x; ai.lastY = h.y;
            const want = this.follow();
            return this.safely(want, dt);
        }

        replan() {
            const ai = this.ai, h = this.hero, L = this.level, M = this.M;
            const from = { seg: h.seg, x: h.x };
            const goal = { seg: L.goal.seg, x: L.goal.x - L.goal.side * 4 };
            let best = T.plan(L, M, from, goal), target = 'goal';
            const base = best ? best.cost : Infinity;
            // A treat or a power-up on the way, if it's not much of a detour
            for (const t of L.treats.concat(L.powerups)) {
                if (t.got) continue;
                const p = T.plan(L, M, from, { seg: t.seg, x: t.x });
                if (!p) continue;
                const back = T.plan(L, M, { seg: t.seg, x: t.x }, goal);
                const total = p.cost + (back ? back.cost : 99);
                if (total < base + 9 && (!best || target === 'goal' || p.cost < best.cost)) { best = p; target = t; }
            }
            ai.route = best; ai.k = 0; ai.target = target; ai.replan = 3 + this.r() * 2;
            ai.started = null;
        }

        // The input that carries out the current step of the route
        follow() {
            const ai = this.ai, h = this.hero, L = this.level;
            let st = ai.route[ai.k];
            const toward = (x, slack = 1) => Math.abs(x - h.x) > slack ? Math.sign(x - h.x) : 0;
            if (h.state === 'air') {
                // Planned mid-bounce on a springy spot: being on it is the walk
                // there, and the bounce is already under way
                // Come down on a springy spot that was the step's end: that's arriving
                if (ai.started && ai.started.to?.seg === h.seg && L.segs[h.seg]?.bouncy && ai.started.type !== 'bounce') { ai.k++; ai.started = null; ai.held = 0; st = ai.route[ai.k]; }
                if (!ai.started && L.segs[h.seg]?.bouncy) {
                    while (st && st.type === 'walk' && st.to.seg === h.seg) st = ai.route[++ai.k];
                    // (just come down on it: that was the bounce, so steer now)
                    if (st && st.type === 'bounce' && st.from.seg === h.seg) { ai.started = st; ai.bounced = !!h.landed?.bounce; }
                }
                // Steer for the landing
                if (st && st.type === 'bounce' && !ai.bounced) return { dir: toward(st.from.x, 1) };
                if (st && st.to) {
                    // Somewhere well onto the landing, not its very edge
                    // (or, for a hop that comes down on the way, where it was aimed)
                    if (st.aim !== undefined) return { dir: toward(st.aim, 2) };
                    const to = L.segs[st.to.seg], m = Math.min(3, (to.x1 - to.x0) / 2);
                    return { dir: toward(Math.min(Math.max(st.to.x, to.x0 + m), to.x1 - m), 2) };
                }
                return { dir: 0 };
            }
            if (h.state === 'climb') {
                if (!st || st.type !== 'climb') st = { type: 'climb', dir: ai.climbDir || -1 };
                ai.climbDir = st.dir;
                return st.dir < 0 ? { up: true } : { down: true };
            }
            // On the ground: did the last step finish?
            if (ai.started) {
                const s = ai.route[ai.k];
                if (h.seg === s.to.seg) { ai.k++; ai.started = null; ai.held = 0; if (ai.k >= ai.route.length) return { dir: 0 }; st = ai.route[ai.k]; }
                else if (h.seg === s.from.seg && (ai.tries = (ai.tries || 0) + 1) < 40) {
                    // Still on the way off (walking to the edge, or the jump didn't take)
                    if (s.type === 'fall') return { dir: s.side };
                    if (ai.tries % 12 === 0) return { ...ai.commitInp };
                    return { dir: Math.abs(s.from.x - h.x) > 1.5 ? Math.sign(s.from.x - h.x) : 0 };
                } else { ai.route = null; ai.started = null; ai.tries = 0; return { dir: 0 }; }
            }
            ai.tries = 0;
            if (st.type === 'walk') {
                const okSeg = h.seg === st.to.seg || (st.from && h.seg === st.from.seg) || Math.abs(T.segY(L.segs[st.to.seg], h.x) - h.y) < 4;
                if (!okSeg) { ai.route = null; return { dir: 0 }; }
                // At the hand-off, step across (unless it's already underfoot:
                // where two shelves overlap the hero stands on both, and stepping
                // "across" just goes back and forth over the seam)
                const to = L.segs[st.to.seg], across = T.onSeg(to, h.x) && Math.abs(T.segY(to, h.x) - h.y) <= 1;
                if (st.from && h.seg === st.from.seg && Math.abs(st.from.x - h.x) <= 1.2 && !across) return { dir: Math.sign(st.to.x - h.x) || 0 };
                const d = toward(st.to.x, 1.2);
                if (!d) { ai.k++; return { dir: 0 }; }
                return { dir: d };
            }
            const at = st.from.x;
            if (h.seg !== st.from.seg) {
                const s = L.segs[st.from.seg];
                if (!(T.onSeg(s, h.x, 1) && Math.abs(T.segY(s, h.x) - h.y) < 3)) { ai.route = null; return { dir: 0 }; }
            }
            const d = toward(at, st.type === 'climb' ? 0.8 : 1.5);
            if (d && st.type !== 'fall') return { dir: d, approach: true };
            // At the take-off
            const commit = { step: st };
            switch (st.type) {
                case 'climb': commit.inp = st.dir < 0 ? { up: true } : { down: true }; break;
                case 'jump': { const ax = st.aim ?? st.to.x; commit.inp = { jump: true, dir: Math.abs(ax - st.from.x) > 4 ? Math.sign(ax - st.from.x) : 0 }; break; }
                case 'bounce': commit.inp = { jump: true, dir: 0 }; break;
                case 'drop': commit.inp = { down: true }; break;
                case 'fall': commit.inp = { dir: st.side }; break;
            }
            return commit.inp ? { ...commit.inp, commit: st } : { dir: 0 };
        }

        // Run the hazards forward: does this input get the hero hit, and when?
        danger(inp, horizon = 1, hold = null) {
            const L = this.level, H = T.HAZARDS;
            const near = this.hazards.filter(z => H[z.k].eff !== 'none' && !H[z.k].toy && !this.ai.blind.has(z.id) && Math.abs(z.x - this.hero.x) < 110 && Math.abs(z.y - this.hero.y) < 90);
            if (!near.length) return Infinity;
            if (this.M.push) { const big = near.filter(z => !H[z.k].small); if (!big.length) return Infinity; near.length = 0; near.push(...big); }
            const zs = near.map(z => ({ ...z }));
            const b = { ...this.hero };
            const dt = 1 / 30, sp = this.diff.speed;
            const target = { x: b.x, seg: b.seg };
            for (let t = 0; t < horizon; t += dt) {
                const i = hold ? hold(t, b) : (t === 0 ? inp : { ...inp, jump: false });
                if (b.stun <= 0 && b.sneeze <= 0) T.stepBody(b, i, L, this.M, dt, { speed: this.power.catnip > 0 ? 1.6 : 1 });
                target.x = b.x; target.seg = b.state === 'ground' ? b.seg : -1;
                for (const z of zs) {
                    if (z.dead) continue;
                    T.stepHazard(z, L, dt, target, sp);
                    if (!z.dead && T.touches(z, b.x, b.y, 1)) return t;
                }
            }
            return Infinity;
        }

        // Go, unless the hazards say wait, back off, or hop
        safely(want, dt) {
            const ai = this.ai, h = this.hero;
            // New hazards nearby: now and then one goes unnoticed
            for (const z of this.hazards) {
                if (ai.seen.has(z.id) || Math.abs(z.x - h.x) > 70 || Math.abs(z.y - h.y) > 50) continue;
                ai.seen.add(z.id);
                if (this.r() < this.diff.miss) ai.blind.add(z.id);
            }
            if (h.state === 'air') return want;
            // Held back too long by a stream of hazards (a slow hero on a long
            // shelf): a few seconds of taking its chances, hopping what it can
            if (ai.bold > 0) ai.bold -= dt;
            else if (ai.held > BOLD_AFTER && h.state === 'ground') {
                ai.held = 0; ai.bold = BOLD_FOR; ai.verdict = null;
                this.say('hero', T.pick(this.r, QUIPS.bold), 1.4);
            }
            // Only look every few steps; reuse the verdict between
            ai.hold = (ai.hold || 0) - 1;
            if (ai.hold > 0 && ai.verdict && !want.commit) { ai.held += dt; return ai.verdict.inp ? { ...ai.verdict.inp } : want; }
            ai.hold = this.diff.look;
            const go = want.commit ? want : { ...want };
            const horizon = want.commit && (want.commit.type === 'climb') ? Math.min(2.2, this.climbTime(want.commit) + 0.4) : 1.0;
            const tGo = this.danger(go, horizon);
            ai.verdict = null;
            if (tGo >= horizon) {
                // Clear. Before a climb or a leap, sometimes a look both ways
                if (want.commit && !ai.hesitated && this.r() < 0.18 && this.hazards.some(z => Math.abs(z.x - h.x) < 80)) {
                    ai.hesitated = true; ai.wait = 0.3 + this.r() * 0.7; return { dir: 0 };
                }
                if (want.commit) { ai.bounced = false; ai.started = want.commit; ai.hesitated = false; ai.commitInp = { ...want, commit: undefined }; }
                return want;
            }
            if (h.state === 'ground') {
                // A hop over it
                const hop = { jump: true, dir: want.dir || 0 };
                const tHop = this.danger(hop, 1.0);
                if (ai.bold > 0) return tHop > tGo && tGo < 0.45 ? hop : want;
                if (tHop >= 1.0 && tGo < 0.45) {
                    if (tGo < 0.25) this.stats.closeCalls = (this.stats.closeCalls || 0) + 1;
                    return hop;
                }
                const tWait = this.danger({ dir: 0 }, 1.0);
                const back = { dir: -(want.dir || h.face || 1) };
                const tBack = this.danger(back, 1.0);
                if (tGo >= 0.45 && tGo >= tWait) return want;   // not yet: keep going, hop when it's close
                const best = tWait >= tBack ? { dir: 0 } : back;
                ai.verdict = { inp: best };
                if (Math.max(tWait, tBack) < 0.3 && tHop > tGo) return hop;
                ai.held += dt;
                return best;
            }
            if (h.state === 'climb') {
                const rev = want.up ? { down: true } : { up: true };
                const tRev = this.danger(rev, 1.0), tStay = this.danger({}, 1.0);
                if (tStay >= Math.max(tGo, tRev) && tStay > tGo) return {};
                return tRev > tGo ? rev : want;
            }
            return want;
        }

        climbTime(st) {
            const c = this.level.climbs[st.c];
            return c ? (c.bot - c.top) / this.M.climb : 1;
        }
    }

    function weighted(r, list) {
        const total = list.reduce((s, [, w]) => s + w, 0);
        let x = r() * total;
        for (const [k, w] of list) if ((x -= w) <= 0) return k;
        return list[0][0];
    }

    TowerGame.DIFFICULTY = DIFFICULTY;
    TowerGame.LIVES = LIVES;
    TowerGame.MANUAL_IDLE = MANUAL_IDLE;
    TowerGame.QUIPS = QUIPS;
    TowerGame.FRIENDS = FRIENDS;
    TowerGame.CAP = CAP;
    return TowerGame;
})();

if (typeof module !== 'undefined') module.exports = TowerGame;
