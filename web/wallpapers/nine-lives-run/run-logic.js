// ============================================================================
// Nine Lives Run: the pure parts (SPEC §10.50)
//
// Everything here runs without a DOM, so the unit tests can drive it:
//   - the journey as data: biomes in order, what lives in each, seasons
//     and the sky by the hour
//   - the world: a strip of tile columns built from seeded chunks, each
//     biome's own, stitched with transitions, with a few handmade set pieces
//   - physics: one body on a tile grid (solid ground and blocks, one-way
//     ledges, springs, crates you bonk from below), fixed 60 Hz steps
//   - critters: walking, hopping, flying, floating, popping up, rolling
//   - the planner: standing spots and the moves between them (walks,
//     walk-offs, jumps simulated with the hero's own physics, warps), and
//     Dijkstra over them; the autoplay follows it, and every chunk is proved
//     passable with it before anyone walks on it
//
// The heroes' move tables are Im-paw-sible Tower's (TowerLogic.MOVES, loaded
// first), so the frog leaps far, the robot hovers, the duck flutters and the
// astronaut floats here too. Units are game pixels (8 to a tile), y grows
// downward, time in seconds.
// ============================================================================

const NineLogic = (() => {
    'use strict';
    const TL = TowerLogic;
    const { mulberry, pick, clamp } = TL;

    const TITLE = 'Nine Lives Run';
    const STEP = 1 / 60;
    const TILE = 8;
    const ROWS = 24;               // the world's height in tiles; the view adds sky above
    const HW = 3.5, HH = 12;       // half the hero's width, and its height
    const JUMP_K = 1.5;            // jumps here are a platformer's: half as high again as the tower's
    const SPRING_H = 60;           // how high a spring throws you
    const MAX_FALL = 320;
    const LIVES = 9;
    const TREATS_FOR_LIFE = 100;

    // ---- Tiles ------------------------------------------------------------------------
    const EMPTY = 0, GROUND = 1, BLOCK = 2, PLAT = 3, CRATE = 4, USED = 5, SPRING = 6;
    const solidT = t => t === GROUND || t === BLOCK || t === CRATE || t === USED;
    const topT = t => t === PLAT || t === SPRING;           // one-way: stood on, jumped up through
    const supportT = t => solidT(t) || topT(t);

    // ---- The journey --------------------------------------------------------------------
    // Each biome: a name, who lives there (the hero's foes, by weight), its
    // crates, the ways about it has (warps), what lies in its gaps, what the
    // autoplay likes to stop for, and its weather. Its look is run-art.js's.
    //   mood: the least darkness its sky shows (the rooftops are always at
    //   least dusk, the town at least night), whatever the clock says.
    const BIOMES = {
        garden: { name: 'The Garden', group: 'home', foes: [['snail', 3], ['beetle', 2], ['bee', 1]], crate: 'yarn', warps: ['hose', 'mousehole'], pit: 'pond',
            pois: ['flower', 'flower', 'sunbeam', 'butterfly', 'leaf', 'flower'], ledge: 'planter', weather: ['clear', 'clear', 'rain', 'petals'], critters: ['bird', 'butterfly', 'washing'],
            lines: ['WHAT A LOVELY DAY.', 'FLOWERS!', 'THE GARDEN SMELLS NICE.'] },
        fences: { name: 'Backyard Fences', group: 'home', foes: [['crow', 3], ['sock', 2], ['squirrel', 2]], crate: 'yarn', warps: ['chute', 'mousehole'], pit: 'yard',
            pois: ['sunbeam', 'butterfly', 'leaf', 'washing'], ledge: 'fence', weather: ['clear', 'clear', 'rain'], critters: ['bird', 'washing'],
            lines: ['FENCE TOPS. MY FAVOURITE.', 'DON\'T LOOK DOWN.', 'HELLO, NEIGHBOURS!'] },
        rooftops: { name: 'Rooftops at Dusk', group: 'home', foes: [['pigeon', 3], ['bat', 2], ['moth', 1]], crate: 'yarn', warps: ['chute'], pit: 'alley', mood: 19.2,
            pois: ['sunbeam', 'chimney', 'moon'], ledge: 'gutter', weather: ['clear', 'clear', 'clear', 'rain'], critters: ['bird', 'bat'],
            lines: ['WHAT A VIEW.', 'THE TOWN IS GOING TO BED.', 'ROOFTOP STROLL.'] },
        park: { name: 'The Park', group: 'home', foes: [['goose', 3], ['squirrel', 2], ['bee', 1]], crate: 'yarn', warps: ['hose', 'mousehole'], pit: 'pond',
            pois: ['pond', 'flower', 'sunbeam', 'butterfly', 'bench', 'leaf'], ledge: 'bench', weather: ['clear', 'clear', 'rain', 'petals'], critters: ['bird', 'butterfly', 'ducks', 'fish'],
            lines: ['DUCKS!', 'A PARK. HOW NICE.', 'THE POND IS SPARKLY.'] },
        market: { name: 'Market Street', group: 'home', foes: [['pigeon', 3], ['cart', 2], ['goose', 1]], crate: 'yarn', warps: ['mousehole'], pit: 'canal',
            pois: ['stall', 'stall', 'sunbeam', 'flower'], ledge: 'awning', weather: ['clear', 'clear', 'rain'], critters: ['bird', 'bunting'],
            lines: ['SOMETHING SMELLS LIKE FISH.', 'MARKET DAY!', 'SO MANY STALLS.'] },
        nighttown: { name: 'The Town at Night', group: 'home', foes: [['bat', 3], ['moth', 2], ['wisp', 1]], crate: 'yarn', warps: ['mousehole', 'chute'], pit: 'canal', mood: 22.5,
            pois: ['lamp', 'lamp', 'moon'], ledge: 'sill', weather: ['clear', 'clear', 'rain'], critters: ['fireflies', 'bat'],
            lines: ['THE TOWN IS ASLEEP.', 'SO QUIET.', 'LAMPLIGHT.'] },
        meadow: { name: 'Classic Meadows', group: 'quest', foes: [['slime', 3], ['bee', 2], ['goose', 1], ['octo', 1]], crate: 'paw', warps: ['balloon', 'mousehole'], pit: 'stream',
            pois: ['flower', 'flower', 'butterfly', 'sunbeam', 'leaf'], ledge: 'log', weather: ['clear', 'clear', 'petals', 'rain'], critters: ['bird', 'butterfly'],
            lines: ['WHAT A MEADOW!', 'BUTTERFLIES!', 'ADVENTURE AWAITS.'] },
        woods: { name: 'Deep Woods', group: 'quest', foes: [['boar', 2], ['shroom', 2], ['acorn', 2], ['sporepuff', 1]], crate: 'paw', warps: ['log', 'mousehole'], pit: 'ravine',
            pois: ['mushroom', 'leaf', 'leaf', 'sunbeam', 'butterfly'], ledge: 'branch', weather: ['clear', 'leaves', 'rain'], critters: ['bird', 'fireflies'],
            lines: ['SO MANY TREES.', 'IT\'S SHADY IN HERE.', 'WAS THAT AN OWL?'] },
        desert: { name: 'Sun-Baked Desert', group: 'quest', foes: [['cactus', 2], ['tumbleweed', 2], ['sandshark', 1]], crate: 'urn', warps: ['balloon'], pit: 'quicksand',
            pois: ['sunbeam', 'sunbeam', 'oasis'], ledge: 'sandstone', weather: ['clear', 'clear', 'sand'], critters: ['bird'],
            lines: ['HOT HOT HOT.', 'SAND. EVERYWHERE.', 'A SUNBEAM THE SIZE OF THE WORLD.'] },
        islands: { name: 'Island Hopping', group: 'quest', foes: [['crab', 3], ['gull', 2], ['octo', 1]], crate: 'coconut', warps: ['balloon'], pit: 'sea',
            pois: ['shell', 'sunbeam', 'pond', 'boat'], ledge: 'dock', weather: ['clear', 'clear', 'clear', 'rain'], critters: ['bird', 'fish'],
            lines: ['BEACH DAY!', 'SO MUCH WATER. HMM.', 'SEASHELLS!'] },
        winter: { name: 'Winter Wonderland', group: 'quest', foes: [['snowman', 2], ['penguin', 2], ['bat', 1]], crate: 'gift', warps: ['log', 'mousehole'], pit: 'ice',
            pois: ['snowdrift', 'pine', 'sunbeam'], ledge: 'ice', weather: ['snow', 'snow', 'snow'], critters: ['bird'],
            lines: ['BRRR!', 'SNOW!!', 'MY PAWS ARE COLD.'] },
        candy: { name: 'Candy Kingdom', group: 'quest', foes: [['gummy', 2], ['cupcake', 2], ['gingerbread', 2]], crate: 'gift', warps: ['balloon', 'mousehole'], pit: 'cocoa',
            pois: ['lolly', 'lolly', 'sunbeam'], ledge: 'wafer', weather: ['clear', 'sprinkles'], critters: ['butterfly'],
            lines: ['IS THAT... CANDY?', 'EVERYTHING IS STICKY.', 'SWEET!'] },
        spooky: { name: 'Spooky Hollow', group: 'quest', foes: [['ghost', 3], ['skeleton', 2], ['pumpkinhead', 2], ['bat', 1]], crate: 'pumpkin', warps: ['log', 'mousehole'], pit: 'mist',
            pois: ['grave', 'moon', 'pumpkin'], ledge: 'branch', weather: ['mist', 'mist', 'clear'], critters: ['bat', 'fireflies'], mood: 20.5,
            lines: ['I DON\'T LIKE THIS...', 'W-WHO\'S THERE?', 'SPOOKY.'] },
    };
    const JOURNEY = ['garden', 'fences', 'rooftops', 'park', 'market', 'nighttown', 'meadow', 'woods', 'desert', 'islands', 'winter', 'candy', 'spooky'];
    const STRETCHES_PER_BIOME = 2, CHUNKS_PER_STRETCH = 3;
    // Extra weight on the pieces each biome is known for
    const PIECES = {
        garden: ['terrace', 'ledge', 'crates'], fences: ['gap', 'gap', 'pit2'], rooftops: ['stack', 'stack', 'step', 'gap'],
        park: ['islands', 'islands', 'ledge'], market: ['spring', 'spring', 'ledge', 'crates'], nighttown: ['step', 'ledge', 'terrace'],
        meadow: ['hill', 'hill', 'crates'], woods: ['terrace', 'terrace', 'ledge'], desert: ['hill', 'hill', 'hill', 'stack'],
        islands: ['islands', 'islands', 'islands', 'gap'], winter: ['hill', 'hill', 'islands'], candy: ['spring', 'islands', 'terrace'],
        spooky: ['stack', 'step', 'terrace'],
    };

    // The order for a month: December brings Winter Wonderland round more
    // often (after the rooftops and after the town too); October, Spooky Hollow.
    function journeyFor(month) {
        const j = JOURNEY.slice();
        if (month === 11) { j.splice(j.indexOf('rooftops') + 1, 0, 'winter'); j.splice(j.indexOf('nighttown') + 1, 0, 'winter'); }
        if (month === 9) j.splice(j.indexOf('nighttown') + 1, 0, 'spooky');
        return j;
    }

    // ---- Critters (foes) ----------------------------------------------------------------
    //   m: walk | hop | fly | float | still | roll | pop
    //   art: 'q:<key>' is one of Pixel Quest's monsters; anything else is run-art.js's
    //   stomp: can be pounced on (cacti can't)
    const FOES = {
        snail: { m: 'walk', speed: 5, art: 'snail', w: 5, h: 7 },
        beetle: { m: 'walk', speed: 13, art: 'beetle', w: 4, h: 6 },
        bee: { m: 'fly', speed: 14, amp: 7, range: 28, art: 'q:bee', w: 4, h: 8 },
        crow: { m: 'hop', speed: 22, art: 'crow', w: 4, h: 9 },
        sock: { m: 'hop', speed: 18, art: 'q:sock', w: 4, h: 10 },
        squirrel: { m: 'walk', speed: 26, art: 'squirrel', w: 4, h: 9 },
        pigeon: { m: 'walk', speed: 9, art: 'pigeon', w: 4, h: 8 },
        bat: { m: 'fly', speed: 20, amp: 10, range: 36, art: 'q:bat', w: 5, h: 8 },
        moth: { m: 'fly', speed: 12, amp: 5, range: 20, art: 'moth', w: 3, h: 5 },
        goose: { m: 'walk', speed: 18, art: 'q:goose', w: 5, h: 12 },
        cart: { m: 'walk', speed: 22, art: 'cart', w: 6, h: 10 },
        wisp: { m: 'float', speed: 10, art: 'q:wisp', w: 4, h: 8 },
        slime: { m: 'hop', speed: 16, art: 'q:slime', w: 5, h: 8 },
        octo: { m: 'walk', speed: 10, art: 'q:octo', w: 5, h: 11 },
        boar: { m: 'walk', speed: 22, art: 'q:boar', w: 6, h: 11 },
        shroom: { m: 'walk', speed: 8, art: 'q:shroom', w: 5, h: 11 },
        acorn: { m: 'walk', speed: 12, art: 'q:acorn', w: 4, h: 10 },
        sporepuff: { m: 'float', speed: 8, art: 'q:sporepuff', w: 5, h: 9 },
        cactus: { m: 'still', art: 'q:cactus', w: 4, h: 10, stomp: false },
        tumbleweed: { m: 'roll', speed: 30, art: 'q:tumbleweed', w: 5, h: 10 },
        sandshark: { m: 'pop', speed: 0, art: 'q:sandshark', w: 5, h: 10 },
        crab: { m: 'walk', speed: 12, art: 'q:crab', w: 6, h: 8 },
        gull: { m: 'fly', speed: 22, amp: 6, range: 44, art: 'gull', w: 5, h: 6 },
        snowman: { m: 'walk', speed: 5, art: 'q:snowman', w: 5, h: 13 },
        penguin: { m: 'walk', speed: 16, art: 'q:penguin', w: 5, h: 12 },
        gummy: { m: 'hop', speed: 14, art: 'q:gummy', w: 5, h: 9 },
        cupcake: { m: 'hop', speed: 12, art: 'q:cupcake', w: 5, h: 11 },
        gingerbread: { m: 'walk', speed: 20, art: 'q:gingerbread', w: 5, h: 12 },
        ghost: { m: 'float', speed: 12, art: 'q:ghost', w: 5, h: 11 },
        skeleton: { m: 'walk', speed: 12, art: 'q:skeleton', w: 5, h: 13 },
        pumpkinhead: { m: 'hop', speed: 16, art: 'q:pumpkinhead', w: 5, h: 11 },
    };
    for (const f of Object.values(FOES)) if (f.stomp === undefined) f.stomp = true;

    // ---- Power-ups ----------------------------------------------------------------------
    // Seconds each lasts; the box lasts until it takes a hit.
    const POWERS = {
        box: { name: 'A CARDBOARD BOX!', sub: 'TAKES ONE HIT', secs: 0 },
        balloon: { name: 'A BALLOON!', sub: 'FLOAT', secs: 10 },
        catnip: { name: 'CATNIP!', sub: 'ZOOMIES', secs: 8 },
        laser: { name: 'A LASER POINTER!', sub: 'CHASE THE DOT', secs: 7 },
        magnet: { name: 'A TREAT MAGNET!', sub: 'TREATS COME TO YOU', secs: 12 },
        bell: { name: 'A JINGLE BELL!', sub: 'CRITTERS SCATTER', secs: 10 },
    };
    const POWER_ORDER = Object.keys(POWERS);

    // ---- Seasons and the sky ---------------------------------------------------------------
    const season = date => TL.season(date);
    // How dark the sky is at an hour, 0 (noon) to 1 (deep night).
    function darkness(hour) {
        const h = ((hour % 24) + 24) % 24;
        if (h < 5 || h >= 21.5) return 1;
        if (h < 7) return 1 - (h - 5) / 2;                  // dawn
        if (h < 17.5) return 0;
        if (h < 19.5) return (h - 17.5) / 2 * 0.65;          // dusk, golden then purple
        return 0.65 + (h - 19.5) / 2 * 0.35;
    }
    // The hour the sky shows in a biome: the clock's, unless the biome's mood
    // is darker (the rooftops are at least dusk, the town at least night).
    function skyHour(clockHour, biome, mode = 'clock') {
        let h = mode === 'day' ? 12 : mode === 'night' ? 23 : clockHour;
        const mood = BIOMES[biome] && BIOMES[biome].mood;
        if (mood !== undefined && darkness(h) < darkness(mood)) h = mood;
        return h;
    }
    const hourOf = date => date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;

    // ---- Heroes ---------------------------------------------------------------------------
    // The tower's moves, with platformer jumps; power-ups change them.
    function moves(key, questSpeed = 1) {
        const m = TL.moves(key, questSpeed);
        m.jump = Math.round(m.jump * JUMP_K);
        m.jumpV = Math.sqrt(2 * m.g * m.jump);
        return m;
    }
    function powered(M, power) {
        if (!power) return M;
        const m = { ...M };
        if (power === 'catnip') { m.run *= 1.5; m.airRun *= 1.35; m.jumpV *= 1.08; }
        if (power === 'balloon') { m.g *= 0.4; m.flutter = Math.min(m.flutter || 999, 34); m.jumpV *= 0.75; m.airRun = Math.max(m.airRun, m.run); }
        if (power === 'laser') { m.run *= 1.25; m.airRun *= 1.15; }
        m.sig = sigOf(m);
        return m;
    }
    const sigOf = m => [m.run, m.airRun, m.jumpV.toFixed(2), m.g, m.hover, m.flutter].join('|');

    // ---- The world --------------------------------------------------------------------------
    // Chunks side by side, each { x0, w, t: Uint8Array(w * ROWS) (column-major),
    // biome, from (the biome it blends out of, or null), items, spawns, pois,
    // warps, props, crates, nap, entry, exit }. Heights are in tiles of ground
    // above the bottom of the world.
    class World {
        constructor() { this.chunks = []; this.last = null; this.minCol = 0; this.maxCol = 0; }
        chunkAt(c) {
            const l = this.last;
            if (l && c >= l.x0 && c < l.x0 + l.w) return l;
            for (const ch of this.chunks) if (c >= ch.x0 && c < ch.x0 + ch.w) return (this.last = ch);
            return null;
        }
        tile(c, r) {
            if (r < 0) return EMPTY;
            if (r >= ROWS) return EMPTY;
            const ch = this.chunkAt(c);
            if (!ch) return BLOCK;           // walls at either end of what exists
            return ch.t[(c - ch.x0) * ROWS + r];
        }
        set(c, r, v) { const ch = this.chunkAt(c); if (ch && r >= 0 && r < ROWS) ch.t[(c - ch.x0) * ROWS + r] = v; }
        // Add a chunk at the right-hand end; its columns become the world's
        add(ch) {
            const placed = place(ch, this.chunks.length ? this.maxCol : (ch.x0 || 0));
            this.chunks.push(placed);
            this.minCol = this.chunks[0].x0;
            this.maxCol = placed.x0 + placed.w;
            this.last = null;
            return placed;
        }
        dropBefore(col) {
            while (this.chunks.length > 1 && this.chunks[0].x0 + this.chunks[0].w <= col) this.chunks.shift();
            this.minCol = this.chunks[0].x0;
            this.last = null;
        }
        // Throw away everything from this chunk on (a new biome, now)
        truncate(index) { this.chunks.length = index; const l = this.chunks[this.chunks.length - 1]; this.maxCol = l.x0 + l.w; this.last = null; }
        // The surface row a column's ground starts at (ROWS when it's a gap)
        surface(c) { for (let r = 0; r < ROWS; r++) if (supportT(this.tile(c, r))) return r; return ROWS; }
    }

    // A chunk is built in its own columns (0 to w); placed in the world,
    // everything in it moves to the world's columns and pixels.
    function place(ch, x0) {
        const px = x0 * TILE;
        const crates = {}, crateList = [];
        for (const [k, v] of Object.entries(ch.crates)) { const [c, r] = k.split(',').map(Number); crates[`${c + x0},${r}`] = v; crateList.push({ c: c + x0, r, cr: v }); }
        // Which columns are gaps (nothing to stand on all the way down): fixed once built
        const gaps = new Uint8Array(ch.w);
        for (let c = 0; c < ch.w; c++) { let g = 1; for (let r = 0; r < ROWS; r++) if (supportT(ch.t[c * ROWS + r])) { g = 0; break; } gaps[c] = g; }
        return {
            ...ch, x0, graph: null, crates, crateList, gaps,
            items: ch.items.map(it => ({ ...it, x: it.x + px })),
            spawns: ch.spawns.map(s => ({ ...s, x: s.x + px })),
            pois: ch.pois.map(p => ({ ...p, x: p.x + px })),
            props: ch.props.map(p => ({ ...p, c: p.c + x0 })),
            warps: ch.warps.map(w => ({ ...w, c: w.c + x0, x0: w.x0 !== undefined ? w.x0 + x0 : undefined, to: { c: w.to.c + x0, r: w.to.r } })),
            nap: ch.nap ? { ...ch.nap, x: ch.nap.x + px } : null,
        };
    }
    // A world of one chunk with flat ground either side, for proofs and tests
    function proofWorld(ch, pad = 6) {
        const W = new World();
        W.add(flatChunk(pad, ch.entry, ch.biome, -pad));
        const placed = W.add(ch);
        W.add(flatChunk(pad + 8, ch.exit, ch.biome));
        return { W, from: { c: placed.x0, r: ROWS - ch.entry }, toCol: placed.x0 + placed.w + 1, placed };
    }
    function flatChunk(w, h, biome, x0 = 0) {
        const t = new Uint8Array(w * ROWS);
        for (let c = 0; c < w; c++) for (let r = ROWS - h; r < ROWS; r++) t[c * ROWS + r] = GROUND;
        return { x0, w, t, biome, from: null, entry: h, exit: h, items: [], spawns: [], pois: [], warps: [], props: [], crates: {}, nap: null, kind: 'flat' };
    }

    // ---- Physics -----------------------------------------------------------------------------
    function newBody(x, y) {
        return { x, y, vx: 0, vy: 0, ground: true, face: 1, peak: y, hoverT: 0, airT: 0, jumped: false, events: null };
    }
    // One fixed step. inp: { dir, jump }. opts: { speed (ground), coyote (s) }.
    // Events (landed, bonk, spring, fell, wall) go in b.events.
    function stepBody(b, inp, W, M, dt = STEP, opts = {}) {
        const ev = b.events = [];
        const dir = inp.dir || 0;
        if (dir) b.face = dir;
        const canJump = b.ground || (opts.coyote && !b.jumped && b.airT < opts.coyote);
        if (inp.jump && canJump) {
            b.ground = false; b.jumped = true; b.vy = -M.jumpV; b.peak = b.y; b.hoverT = M.hover || 0; b.airT = 0;
        }
        if (b.ground) {
            b.vx = dir * M.run * (opts.speed || 1);
            b.airT = 0; b.jumped = false;
        } else {
            b.airT += dt;
            if (b.hoverT > 0 && b.vy >= 0) { b.hoverT -= dt; b.vy = 0; }
            else b.vy += M.g * dt;
            if (M.flutter && b.vy > M.flutter) b.vy = M.flutter;
            if (b.vy > MAX_FALL) b.vy = MAX_FALL;
            b.vx = dir * M.airRun * (opts.air || 1);
        }
        // Across
        if (b.vx) {
            let nx = b.x + b.vx * dt;
            const r0 = Math.floor((b.y - HH) / TILE), r1 = Math.floor((b.y - 0.01) / TILE);
            const edge = b.vx > 0 ? nx + HW : nx - HW, c = Math.floor(edge / TILE);
            for (let r = r0; r <= r1; r++) {
                if (solidT(W.tile(c, r))) {
                    nx = b.vx > 0 ? c * TILE - HW - 0.001 : (c + 1) * TILE + HW + 0.001;
                    ev.push({ k: 'wall', c, r });
                    b.vx = 0;
                    break;
                }
            }
            b.x = nx;
        }
        // Up and down
        const c0 = Math.floor((b.x - HW + 0.01) / TILE), c1 = Math.floor((b.x + HW - 0.01) / TILE);
        if (!b.ground) {
            let ny = b.y + b.vy * dt;
            if (b.vy < 0) {
                const r = Math.floor((ny - HH) / TILE);
                let hit = -1;
                for (let c = c0; c <= c1; c++) if (solidT(W.tile(c, r))) { if (hit < 0 || c === Math.floor(b.x / TILE)) hit = c; }
                if (hit >= 0) {
                    ny = (r + 1) * TILE + HH;
                    b.vy = 0;
                    ev.push({ k: 'bonk', c: hit, r });
                }
            } else {
                const rA = Math.floor((b.y - 0.001) / TILE) + 1, rB = Math.floor(ny / TILE);
                for (let r = Math.max(rA, 0); r <= rB && r < ROWS; r++) {
                    let land = -1, spring = false;
                    for (let c = c0; c <= c1; c++) { const t = W.tile(c, r); if (supportT(t)) { land = c; if (t === SPRING) spring = true; } }
                    if (land >= 0) {
                        ny = r * TILE;
                        const fall = ny - b.peak;
                        if (spring) {
                            b.vy = -Math.sqrt(2 * M.g * SPRING_H); b.peak = ny; b.hoverT = M.hover || 0;
                            ev.push({ k: 'spring', c: land, r, fall });
                        } else {
                            b.vy = 0; b.ground = true; b.airT = 0; b.jumped = false;
                            ev.push({ k: 'landed', c: land, r, fall });
                        }
                        break;
                    }
                }
            }
            b.y = ny;
            if (b.y < b.peak) b.peak = b.y;
            if (b.y > ROWS * TILE + 10) ev.push({ k: 'fell' });
        } else {
            // Still standing on something?
            const r = Math.round(b.y / TILE);
            let held = false;
            for (let c = c0; c <= c1; c++) if (supportT(W.tile(c, r))) { held = true; break; }
            if (!held) { b.ground = false; b.vy = 0; b.peak = b.y; b.hoverT = 0; b.airT = 0; }
        }
        return b;
    }

    // ---- Foes in motion ----------------------------------------------------------------------
    function newFoe(kind, x, y, seed, dir = -1) {
        const d = FOES[kind];
        return { k: kind, m: d.m, x, y, vx: 0, vy: 0, dir, ground: false, t: 0, s: seed >>> 0, home: x, baseY: y, w: d.w, h: d.h, hop: 0.6, out: d.m !== 'pop', dead: null, deadT: 0 };
    }
    function stepFoe(e, W, dt, hero, opts = {}) {
        const d = FOES[e.k];
        e.t += dt;
        if (e.dead) {
            e.deadT += dt; e.vy += 600 * dt; e.y += e.vy * dt; e.x += e.vx * dt;
            return;
        }
        const flee = opts.flee && hero && Math.abs(hero.x - e.x) < 90;
        const away = hero ? Math.sign(e.x - hero.x) || 1 : 1;
        const speed = (d.speed || 0) * (opts.speed || 1) * (flee ? 1.8 : 1);
        switch (e.m) {
            case 'fly': {
                if (flee) { e.dir = away; e.home += away * speed * dt; }
                e.x += e.dir * speed * dt;
                if (e.x > e.home + d.range) e.dir = -1; else if (e.x < e.home - d.range) e.dir = 1;
                e.y = e.baseY + Math.sin(e.t * 2.2 + (e.s % 7)) * d.amp;
                return;
            }
            case 'float': {
                if (hero && !flee && Math.abs(hero.x - e.x) < 80) e.dir = Math.sign(hero.x - e.x) || e.dir;
                if (flee) e.dir = away;
                e.x += e.dir * speed * dt * 0.6;
                const ty = hero && !flee && Math.abs(hero.x - e.x) < 80 ? hero.y - 4 : e.baseY;
                e.y += clamp(ty - e.y, -8 * dt, 8 * dt);
                e.y += Math.sin(e.t * 2.5) * 0.15;
                return;
            }
            case 'still': return;
            case 'pop': {
                // Hides under the sand; pops up when someone comes near, then ducks again
                e.hop -= dt;
                if (!e.out && e.hop <= 0 && hero && Math.abs(hero.x - e.x) < 46) { e.out = true; e.hop = 1.6; }
                else if (e.out && e.hop <= 0) { e.out = false; e.hop = 1.8; }
                return;
            }
        }
        // Walkers, hoppers and rollers fall and land
        if (flee) e.dir = away;
        if (e.ground) {
            if (e.m === 'hop') {
                e.vx = 0;
                e.hop -= dt;
                if (e.hop <= 0) { e.ground = false; e.vy = -130; e.vx = e.dir * speed * 1.6; e.hop = 0.8 + ((e.s >>> 3) % 5) * 0.12; }
            } else e.vx = e.dir * speed;
        } else e.vy = Math.min(MAX_FALL, e.vy + 600 * dt);
        const nx = e.x + e.vx * dt;
        // Turn at walls; walkers turn at edges too (rollers tumble off)
        const ahead = Math.floor((nx + e.dir * e.w) / TILE), row = Math.floor((e.y - 2) / TILE);
        if (solidT(W.tile(ahead, row)) || solidT(W.tile(ahead, row - 1))) { e.dir = -e.dir; e.vx = 0; }
        else if (e.ground && e.m !== 'roll' && !supportT(W.tile(ahead, Math.round(e.y / TILE)))) { e.dir = -e.dir; e.vx = 0; }
        else e.x = nx;
        let ny = e.y + e.vy * dt;
        if (e.ground) {
            if (!supportT(W.tile(Math.floor(e.x / TILE), Math.round(e.y / TILE)))) { e.ground = false; e.vy = 0; }
        } else if (e.vy >= 0) {
            const rA = Math.floor((e.y - 0.001) / TILE) + 1, rB = Math.floor(ny / TILE);
            for (let r = Math.max(0, rA); r <= rB && r < ROWS; r++) if (supportT(W.tile(Math.floor(e.x / TILE), r))) { ny = r * TILE; e.vy = 0; e.ground = true; break; }
        }
        e.y = ny;
        if (e.y > ROWS * TILE + 20) e.dead = 'fell';
    }
    // Does a foe touch the hero's box? 'pounce' if the hero came down on it.
    function foeHit(e, b, prevY) {
        if (e.dead || !e.out) return null;
        if (Math.abs(b.x - e.x) >= HW + e.w) return null;
        const top = e.y - e.h;
        if (b.y <= top || b.y - HH >= e.y) return null;
        if (FOES[e.k].stomp && b.vy > 0 && prevY <= top + 4) return 'pounce';
        return 'hit';
    }

    // ---- The planner -------------------------------------------------------------------------
    // Standing spots: a support tile with room for the hero above it.
    const key = (c, r) => c * 32 + r;
    const colOf = k => Math.floor(k / 32), rowOf = k => k - Math.floor(k / 32) * 32;
    function standable(W, c, r) {
        const t = W.tile(c, r);
        return r > 1 && r < ROWS && t !== SPRING && supportT(t) && !solidT(W.tile(c, r - 1)) && !solidT(W.tile(c, r - 2));
    }
    const nodeX = c => c * TILE + TILE / 2;
    // Jump variants: steer for so many steps (or always), or wait first
    const JUMPS = [
        { dir: 1, steer: 999 }, { dir: 1, steer: 6 }, { dir: 1, steer: 13 }, { dir: 1, steer: 22 },
        { dir: 1, delay: 10, steer: 999 }, { dir: 0, steer: 0 }, { dir: -1, steer: 999 }, { dir: -1, steer: 10 },
    ];
    const inputAt = (j, k) => (j.delay ? (k >= j.delay ? j.dir : 0) : (k < j.steer ? j.dir : 0));

    // Run a move with the real physics from a standing spot; where does it land?
    function simulate(W, M, x, y, j, walkOff = false) {
        const b = newBody(x, y);
        let airborne = false;
        for (let k = 0; k < 400; k++) {
            stepBody(b, walkOff ? { dir: j.dir } : { dir: inputAt(j, k), jump: k === 0 }, W, M);
            let landed = null;
            for (const e of b.events) { if (e.k === 'fell') return null; if (e.k === 'landed') landed = e; }
            if (!b.ground) airborne = true;
            else if (airborne) return { c: landed ? landed.c : Math.floor(b.x / TILE), r: Math.round(b.y / TILE), steps: k + 1, x: b.x };
            else if (walkOff && Math.abs(b.x - x) > TILE * 1.6) return null;      // never left the ledge
        }
        return null;
    }
    // A move only counts if a pixel or so either side it still lands somewhere
    function robust(W, M, c, r, j, walkOff) {
        const at = simulate(W, M, nodeX(c), r * TILE, j, walkOff);
        if (!at || !standable(W, at.c, at.r)) return null;
        for (const dx of [-1.5, 1.5]) {
            const o = simulate(W, M, nodeX(c) + dx, r * TILE, j, walkOff);
            if (!o || !standable(W, o.c, o.r)) return null;      // it may land elsewhere, but never in a gap
        }
        return at;
    }
    // Every move out of a standing spot. Cached per chunk and per move set.
    function edgesFrom(W, M, c, r, cache) {
        const k = key(c, r);
        let out = cache && cache.get(k);
        if (out) return out;
        out = [];
        const seen = new Set();
        const add = (to, e) => { if (to.c === c && to.r === r) return; const tk = key(to.c, to.r); if (seen.has(tk + e.k)) return; seen.add(tk + e.k); out.push({ to: tk, ...e }); };
        for (const d of [1, -1]) {
            if (standable(W, c + d, r)) add({ c: c + d, r }, { k: 'walk', dir: d, cost: d > 0 ? 1 : 1.3 });
            else if (!solidT(W.tile(c + d, r - 1)) && !solidT(W.tile(c + d, r - 2))) {
                const at = robust(W, M, c, r, { dir: d }, true);
                if (at) add(at, { k: 'off', dir: d, cost: 1.5 + Math.abs(at.c - c) + at.steps / 40 + (d < 0 ? 2 : 0) });
            }
        }
        for (const j of JUMPS) {
            const at = robust(W, M, c, r, j, false);
            if (at) add(at, { k: 'jump', j, cost: 3 + Math.abs(at.c - c) * 1.1 + at.steps / 30 + (j.dir < 0 ? 3 : 0) });   // dearer than walking: a stroll, not a hop
        }
        // Warps out of this spot (mouse holes, chutes, hoses, logs, balloons)
        const ch = W.chunkAt(c);
        if (ch) for (const w of ch.warps) if (w.c === c && w.r === r && standable(W, w.to.c, w.to.r)) out.push({ to: key(w.to.c, w.to.r), k: 'warp', warp: w, cost: 3 });
        if (cache && c < W.maxCol - 10) cache.set(k, out);   // near the end, the world isn't all there yet
        return out;
    }
    // A small binary heap of [cost, key]
    class Heap {
        constructor() { this.a = []; }
        push(p, v) { const a = this.a; a.push([p, v]); let i = a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
        pop() {
            const a = this.a, top = a[0], last = a.pop();
            if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
            return top;
        }
        get size() { return this.a.length; }
    }
    // The cache of moves for a chunk and a move set
    function cacheFor(W, M, c) {
        const ch = W.chunkAt(c);
        if (!ch) return null;
        ch.graph = ch.graph || {};
        const sig = M.sig || (M.sig = sigOf(M));
        return ch.graph[sig] || (ch.graph[sig] = new Map());
    }
    // Dijkstra from a spot over columns [lo, hi]; returns { dist, prev }.
    // `edgeLimit` keeps moves away from where the world isn't built yet.
    function search(W, M, from, lo, hi, opts = {}) {
        const dist = new Map(), prev = new Map(), heap = new Heap();
        const start = key(from.c, from.r);
        dist.set(start, 0); heap.push(0, start);
        const limit = opts.edgeLimit ?? (W.maxCol - 10);
        let n = 0;
        while (heap.size) {
            const [d, k] = heap.pop();
            if (d > dist.get(k)) continue;
            const c = colOf(k), r = rowOf(k);
            if (opts.until && opts.until(c, r)) return { dist, prev, found: k };
            if (c > limit || ++n > (opts.max || 6000)) continue;
            for (const e of edgesFrom(W, M, c, r, cacheFor(W, M, c))) {
                const tc = colOf(e.to);
                if (tc < lo || tc > hi) continue;
                const nd = d + e.cost;
                if (nd < (dist.has(e.to) ? dist.get(e.to) : Infinity)) { dist.set(e.to, nd); prev.set(e.to, { from: k, e }); heap.push(nd, e.to); }
            }
        }
        return { dist, prev, found: null };
    }
    function route(prev, to) {
        const out = [];
        for (let k = to; prev.has(k); k = prev.get(k).from) out.unshift({ ...prev.get(k).e, from: prev.get(k).from });
        return out;
    }
    // Can a hero with these moves cross this chunk, start to end?
    function passable(ch, M) {
        const { W, from, toCol } = proofWorld(ch);
        if (!standable(W, from.c, from.r)) return false;
        const res = search(W, M, from, W.minCol, W.maxCol, { edgeLimit: W.maxCol - 2, until: c => c >= toCol, max: 20000 });
        return res.found !== null;
    }

    // ---- The generator --------------------------------------------------------------------
    // A chunk is built left to right from pieces, each a few columns: flat
    // ground (with treats, a critter, a crate or a ledge above), steps up and
    // down, gaps, block stacks, springs and the biome's own way about. Every
    // piece keeps to what the weakest jumper can do (a step of two tiles, a gap
    // of three); then the planner proves it. The first and last few columns
    // are flat at the entry and exit heights, so chunks join.
    const MIN_H = 3, MAX_H = 9;
    function genChunk(spec) {
        const { biome, seed } = spec;
        const r = mulberry(seed);
        const B = BIOMES[biome];
        const w = spec.width || 44 + Math.floor(r() * 12);
        const t = new Uint8Array(w * ROWS);
        const ch = { x0: 0, w, t, biome, from: spec.from || null, seed, entry: spec.entry, exit: spec.entry, items: [], spawns: [], pois: [], warps: [], props: [], crates: {}, nap: null, kind: 'gen', stretchEnd: !!spec.stretchEnd, name: null };
        const H = new Array(w).fill(spec.entry);
        const setCol = (c, h) => { H[c] = h; };
        const ground = (c, h) => { for (let rr = ROWS - h; rr < ROWS; rr++) t[c * ROWS + rr] = GROUND; };
        const at = (c, rr, v) => { if (c >= 0 && c < w && rr >= 0 && rr < ROWS) t[c * ROWS + rr] = v; };
        const get = (c, rr) => (c >= 0 && c < w && rr >= 0 && rr < ROWS ? t[c * ROWS + rr] : EMPTY);
        const density = spec.foes ?? 1;
        const treatsK = spec.treats ?? 1;
        const lead = 4, tail = spec.stretchEnd ? 12 : 4;
        let c = lead, h = spec.entry;
        // Every biome strolls its own way: dunes and snowy hills, fence-top gaps,
        // chimney stacks, island hops, awnings to bounce on
        const pieces = ['flat', 'flat', 'step', 'gap', 'ledge', 'crates', 'stack', 'gap', 'step', 'spring', 'pit2', 'warp', 'hill', 'islands', 'terrace', ...(PIECES[biome] || [])];
        let lastPiece = '';
        while (c < w - tail - 2) {
            let p = pick(r, pieces);
            if (p === lastPiece && p !== 'flat') p = 'flat';
            if (p === 'warp' && (!B.warps.length || r() < 0.4)) p = 'flat';
            lastPiece = p;
            const room = w - tail - c;
            if (p === 'flat' || room < 8) {
                const n = Math.min(room, 3 + Math.floor(r() * 5));
                for (let i = 0; i < n; i++) setCol(c + i, h);
                if (n >= 4 && r() < 0.5 * treatsK) for (let i = 1; i < n - 1; i++) ch.items.push({ k: 'treat', x: nodeX(c + i), y: (ROWS - h) * TILE - 6 - (r() < 0.3 ? 10 : 0) });
                if (n >= 4 && r() < 0.42 * density) ch.spawns.push({ k: foeFor(B, r), x: nodeX(c + n - 2), y: (ROWS - h) * TILE });
                if (r() < 0.7) ch.pois.push({ k: pick(r, B.pois), x: nodeX(c + Math.floor(r() * n)), y: (ROWS - h) * TILE });
                c += n;
            } else if (p === 'step') {
                const dh = pick(r, [-2, -1, 1, 1, 2, -1]);
                const nh = clamp(h + dh, MIN_H, MAX_H);
                const n = 3 + Math.floor(r() * 4);
                h = nh;
                for (let i = 0; i < n; i++) setCol(c + i, h);
                if (r() < 0.3 * treatsK) ch.items.push({ k: 'treat', x: nodeX(c + 1), y: (ROWS - h) * TILE - 14 });
                c += n;
            } else if (p === 'gap' || p === 'pit2') {
                // A gap: two or three tiles at one height, or a drop with a wider gap
                const dh = p === 'pit2' ? pick(r, [-1, -2, 1, 0]) : 0;
                const nh = clamp(h + dh, MIN_H, MAX_H);
                const gw = nh > h ? 2 : nh < h ? 3 : 2 + (r() < 0.5 ? 1 : 0);
                for (let i = 0; i < gw; i++) setCol(c + i, 0);
                // Treats in an arc over it
                if (r() < 0.75 * treatsK) for (let i = -1; i <= gw; i++) { const k = (i + 1) / (gw + 1); ch.items.push({ k: 'treat', x: nodeX(c + i), y: (ROWS - Math.max(h, nh)) * TILE - 12 - Math.sin(k * Math.PI) * 14 }); }
                c += gw;
                h = nh;
                const n = 3 + Math.floor(r() * 3);
                for (let i = 0; i < n; i++) setCol(c + i, h);
                c += n;
            } else if (p === 'ledge' || p === 'crates') {
                // Flat ground with a ledge or a row of crates above, treats on top
                const n = 6 + Math.floor(r() * 4);
                for (let i = 0; i < n; i++) setCol(c + i, h);
                const lw = Math.min(n - 2, 3 + Math.floor(r() * 3));
                const lx = c + 1 + Math.floor(r() * (n - lw - 1));
                const row = ROWS - h - 4;
                if (p === 'ledge') {
                    for (let i = 0; i < lw; i++) at(lx + i, row, PLAT);
                    for (let i = 0; i < lw; i++) if (r() < 0.8 * treatsK) ch.items.push({ k: 'treat', x: nodeX(lx + i), y: row * TILE - 6 });
                    ch.props.push({ k: 'ledge', c: lx, r: row, w: lw });
                } else {
                    const nc = 1 + Math.floor(r() * 3);
                    for (let i = 0; i < nc; i++) {
                        at(lx + i, row, CRATE);
                        const power = r() < (spec.powerK ?? 0.18) ? pick(r, POWER_ORDER) : null;
                        ch.crates[`${lx + i},${row}`] = power ? { power } : { treats: 2 + Math.floor(r() * 4) };
                    }
                }
                c += n;
            } else if (p === 'stack') {
                // A little staircase of blocks, up and over
                const n = 1 + Math.floor(r() * 2);
                for (let i = 0; i < 2 * n + 4; i++) setCol(c + i, h);
                for (let i = 0; i < n; i++) for (let k = 0; k <= i; k++) { at(c + 1 + i, ROWS - h - 1 - k, BLOCK); at(c + 2 * n - i + 1, ROWS - h - 1 - k, BLOCK); }
                for (let k = 0; k < n; k++) at(c + n + 1, ROWS - h - 1 - k, BLOCK);
                if (r() < 0.7 * treatsK) ch.items.push({ k: 'treat', x: nodeX(c + n + 1), y: (ROWS - h - n - 1) * TILE - 6 });
                c += 2 * n + 4;
            } else if (p === 'spring') {
                // A spring under a high ledge of treats: a bonus, never the only way
                const n = 7;
                for (let i = 0; i < n; i++) setCol(c + i, h);
                at(c + 1, ROWS - h - 1, SPRING);
                const row = Math.max(3, ROWS - h - 8);
                for (let i = 0; i < 4; i++) { at(c + 2 + i, row, PLAT); ch.items.push({ k: 'treat', x: nodeX(c + 2 + i), y: row * TILE - 6 }); }
                ch.props.push({ k: 'ledge', c: c + 2, r: row, w: 4 });
                c += n;
            } else if (p === 'hill' && room > 14) {
                // A hill: up a tile at a time, a flat top with treats, down again
                const up = 2 + Math.floor(r() * 3), run = 2 + Math.floor(r() * 2), top = 2 + Math.floor(r() * 4);
                const peak = clamp(h + up, MIN_H, MAX_H);
                let hh = h, k = 0;
                while (hh < peak) { hh++; for (let i = 0; i < run; i++) setCol(c + k++, hh); }
                for (let i = 0; i < top; i++) { setCol(c + k, hh); if (r() < 0.8 * treatsK) ch.items.push({ k: 'treat', x: nodeX(c + k), y: (ROWS - hh) * TILE - 6 }); k++; }
                if (r() < 0.6) ch.pois.push({ k: pick(r, B.pois), x: nodeX(c + k - 1), y: (ROWS - hh) * TILE });
                const end = clamp(h + (r() < 0.5 ? 0 : pick(r, [-1, 1])), MIN_H, MAX_H);
                while (hh > end) { hh--; for (let i = 0; i < run; i++) setCol(c + k++, hh); }
                h = hh;
                c += k;
            } else if (p === 'islands' && room > 14) {
                // A run of little islands (stepping stones, boats, floes...) across water
                const n = 2 + Math.floor(r() * 2), row = ROWS - h;
                let k = 0;
                setCol(c + k++, h);
                for (let i = 0; i < n; i++) {
                    for (let g = 0; g < 2; g++) setCol(c + k++, 0);
                    const iw = 1 + Math.floor(r() * 2);
                    for (let j = 0; j < iw; j++) { setCol(c + k, 0); at(c + k, row, BLOCK); at(c + k, row + 1, BLOCK); if (r() < 0.7 * treatsK) ch.items.push({ k: 'treat', x: nodeX(c + k), y: row * TILE - 14 }); k++; }
                }
                for (let g = 0; g < 2; g++) setCol(c + k++, 0);
                for (let i = 0; i < 3; i++) setCol(c + k++, h);
                c += k;
            } else if (p === 'terrace' && room > 12) {
                // Ledges in two tiers, treats (and maybe a crate) up top
                const n = 10;
                for (let i = 0; i < n; i++) setCol(c + i, h);
                const lo = ROWS - h - 3, hi = ROWS - h - 6;
                for (let i = 1; i < 5; i++) at(c + i, lo, PLAT);
                for (let i = 4; i < 8; i++) { at(c + i, hi, PLAT); if (r() < 0.9 * treatsK) ch.items.push({ k: 'treat', x: nodeX(c + i), y: hi * TILE - 6 }); }
                if (hi - 4 > 2 && r() < 0.5) { at(c + 6, hi - 4, CRATE); ch.crates[`${c + 6},${hi - 4}`] = r() < (spec.powerK ?? 0.18) ? { power: pick(r, POWER_ORDER) } : { treats: 3 + Math.floor(r() * 3) }; }
                c += n;
            } else if (p === 'warp') {
                c = warpPiece(ch, B, r, c, h, setCol, at, room);
            }
        }
        // Back to a gentle height for the end, a step at a time
        const target = clamp(spec.exit ?? h, MIN_H, MAX_H);
        while (c < w) {
            if (h !== target && c < w - 3) { h += Math.sign(target - h) * Math.min(2, Math.abs(target - h)); for (let i = 0; i < 3 && c < w; i++) setCol(c++, h); }
            else setCol(c++, h);
        }
        for (let i = 0; i < w; i++) if (H[i] > 0) ground(i, H[i]);
        ch.exit = H[w - 1];
        // The end of a stretch: a cushion (or a sunny spot) to nap on
        if (spec.stretchEnd) ch.nap = { x: nodeX(w - 7), y: (ROWS - H[w - 7]) * TILE };
        // Never two things in one place: drop treats inside solid tiles
        ch.items = ch.items.filter(it => !solidT(get(Math.floor(it.x / TILE), Math.floor(it.y / TILE))));
        ch.heights = H;
        return ch;
    }
    function foeFor(B, r) {
        const total = B.foes.reduce((s, f) => s + f[1], 0);
        let x = r() * total;
        for (const [k, wt] of B.foes) if ((x -= wt) < 0) return k;
        return B.foes[0][0];
    }
    // The biome's own way about: a mouse hole through a wall, a hollow log, a
    // laundry chute down, a garden hose that squirts you over a pond, a ride in
    // a hot-air balloon over a wide one. Each a warp the planner knows.
    function warpPiece(ch, B, r, c, h, setCol, at, room) {
        const kind = pick(r, B.warps);
        const row = ROWS - h;
        if ((kind === 'mousehole' || kind === 'log') && room > 12) {
            // A wall (or a log) too tall for the weakest jumper, with a way through
            const wallH = kind === 'log' ? 3 : 4, ww = kind === 'log' ? 4 : 2;
            for (let i = 0; i < ww + 6; i++) setCol(c + i, h);
            for (let i = 0; i < ww; i++) for (let k = 1; k <= wallH; k++) at(c + 3 + i, row - k, BLOCK);
            ch.warps.push({ k: kind, c: c + 2, r: row, to: { c: c + 3 + ww, r: row }, x0: c + 3, w: ww, h: wallH });
            if (kind === 'log') for (let i = 0; i < ww; i++) ch.items.push({ k: 'treat', x: nodeX(c + 3 + i), y: (row - wallH) * TILE - 6 });
            return c + ww + 6;
        }
        if (kind === 'chute' && room > 14 && h <= MAX_H - 3) {
            // Up on a roof (steps up), a chute back down further on
            const top = h + 3;
            for (let i = 0; i < 2; i++) setCol(c + i, h);
            setCol(c + 2, h + 1); setCol(c + 3, h + 2);
            for (let i = 4; i < 10; i++) setCol(c + i, top);
            for (let i = 10; i < 14; i++) setCol(c + i, h);
            ch.warps.push({ k: 'chute', c: c + 8, r: ROWS - top, to: { c: c + 12, r: row } });
            ch.items.push({ k: 'treat', x: nodeX(c + 6), y: (ROWS - top) * TILE - 6 });
            return c + 14;
        }
        if ((kind === 'hose' || kind === 'balloon') && room > 16) {
            // A wide pond, a hose (or a balloon) across; a far ledge for the bold
            const gw = kind === 'balloon' ? 9 : 6;
            for (let i = 0; i < 3; i++) setCol(c + i, h);
            for (let i = 3; i < 3 + gw; i++) setCol(c + i, 0);
            for (let i = 3 + gw; i < 3 + gw + 4; i++) setCol(c + i, h);
            // Stepping stones, so the way across is never only the warp
            const stones = kind === 'balloon' ? [5, 8] : [5, 6];
            for (const s of stones) { setCol(c + s, 0); at(c + s, row, BLOCK); at(c + s, row + 1, BLOCK); ch.props.push({ k: 'stone', c: c + s, r: row }); }
            ch.warps.push({ k: kind, c: c + 2, r: row, to: { c: c + 3 + gw + 1, r: row } });
            for (let i = 0; i < gw; i++) ch.items.push({ k: 'treat', x: nodeX(c + 3 + i), y: row * TILE - 26 - Math.sin((i + 0.5) / gw * Math.PI) * 18 });
            return c + 3 + gw + 4;
        }
        const n = Math.min(room, 4);
        for (let i = 0; i < n; i++) setCol(c + i, h);
        return c + n;
    }

    // ---- Set pieces: a few handmade chunks per biome -----------------------------------------
    // Rows top to bottom; the last row sits on the bottom of the world.
    //   # ground   B block   = ledge   C crate   P crate with a power-up
    //   ^ spring   o treat   e a critter   f something to stop for   n the nap
    //   M/m a mouse hole and where it comes out   K/k a chute   H/h a hose
    //   L/l a hollow log   A/a a balloon ride   (warps start where you stand)
    const SET_PIECES = {
        garden: [
            { name: 'THE VEGETABLE PATCH', rows: [
                '............................................',
                '...............ooo..........................',
                '..............=====.........................',
                '.........ooo.........................C.C..P.',
                '........=====...............................',
                '............................................',
                '.f.............f......e..........f..........',
                '#########...#######...#####...##############',
                '#########...#######...#####...##############'] },
            { name: 'THE HOSE AND THE POND', rows: [
                '............................................',
                '.............ooooooo............C.C.........',
                '............o.......o.......................',
                '...........o.........o......................',
                '.....f...H................h....f............',
                '##########...B..B..B..B...##################',
                '##########...B..B..B..B...##################',
                '##########................##################'] },
        ],
        fences: [
            { name: 'THE LONG FENCE', rows: [
                '............................................',
                '...........ooo.............ooo..............',
                '..........=====...........=====.......P.....',
                '............................................',
                '...f..................e...................f.',
                '######...#######...#####...######...########',
                '######...#######...#####...######...########',
                '######...#######...#####...######...########'] },
            { name: 'UP THE SHED', rows: [
                '............................................',
                '............................................',
                '................oooo.K......................',
                '...............#######......................',
                '..........ooo..#######......................',
                '..........#############.....................',
                '.....f....#############............k...f....',
                '############################################',
                '############################################'] },
        ],
        rooftops: [
            { name: 'CHIMNEY ROW', rows: [
                '............................................',
                '..........o..........o..........o.....C.....',
                '............................................',
                '.........BB..........BB.........BB..........',
                '..f......BB....e.....BB....o....BB..........',
                '##########################...###############',
                '##########################...###############',
                '##########################...###############'] },
            { name: 'DOWN THE CHUTE', rows: [
                '............................................',
                '............................................',
                '..............ooo.K.........................',
                '.............######.........................',
                '.........o...######.........................',
                '........#############.......................',
                '.....f..#############.........k.....f.......',
                '############################################',
                '############################################'] },
        ],
        park: [
            { name: 'THE DUCK POND', rows: [
                '............................................',
                '.............ooooooooo..........C.C.........',
                '............................................',
                '............................................',
                '.....f...H................h......e......f...',
                '##########..B..B..B..B..B.##################',
                '##########..B..B..B..B..B.##################',
                '##########................##################'] },
            { name: 'THE BANDSTAND', rows: [
                '............................................',
                '..............oooooo........................',
                '.............========.......................',
                '............................................',
                '.........ooo...................P............',
                '........=====...............................',
                '............................................',
                '.f..................e.....................f.',
                '############################################',
                '############################################'] },
        ],
        market: [
            { name: 'AWNING ALLEY', rows: [
                '............................................',
                '..........ooo.......ooo.......ooo...........',
                '............................................',
                '.........=====.....=====.....=====..........',
                '............................................',
                '..f....^...........^.........^...e.....f....',
                '############################################',
                '############################################'] },
            { name: 'THE FISH STALL', rows: [
                '............................................',
                '........C.P.C...............................',
                '...............................BB...........',
                '...............................BB...........',
                '..f......e....................MBBm......f...',
                '###################...######################',
                '###################...######################'] },
        ],
        nighttown: [
            { name: 'LAMPLIGHT LANE', rows: [
                '............................................',
                '............ooo..........ooo................',
                '...........=====........=====...............',
                '............................................',
                '..f.......e..........f.........e........f...',
                '#################...#########...############',
                '#################...#########...############'] },
            { name: 'THE CLOCK STEPS', rows: [
                '............................................',
                '.....................ooo....................',
                '....................#####...................',
                '..............o....#######...o..............',
                '.............###..#########.###.............',
                '..f.........####..#########.####......f.....',
                '############################################',
                '############################################'] },
        ],
        meadow: [
            { name: 'THE BALLOON FIELD', rows: [
                '............................................',
                '.................ooooooo....................',
                '............................................',
                '...f....A..........................a.....f..',
                '##########..B..B..B..B..B..B..B..###########',
                '##########..B..B..B..B..B..B..B..###########',
                '##########.......................###########'] },
            { name: 'BUTTERCUP HILL', rows: [
                '............................................',
                '................ooo.........................',
                '...............#####.......C..C.............',
                '...........o..#######.......................',
                '..........###########.................f.....',
                '..f......#############.....e................',
                '############################################',
                '############################################'] },
        ],
        woods: [
            { name: 'THE HOLLOW LOG', rows: [
                '............................................',
                '..............oooo..........................',
                '...........................ooo..............',
                '..............BBBB........=====.............',
                '..............BBBB..........................',
                '..f..........LBBBBl......e.............f....',
                '############################################',
                '############################################'] },
            { name: 'BRANCH WALK', rows: [
                '............................................',
                '..............oooo........oooo..............',
                '.............======......======.............',
                '............................................',
                '........ooo.......................ooo.......',
                '.......=====...........P.........=====......',
                '............................................',
                '..f.................e.......................',
                '###################...######################',
                '###################...######################'] },
        ],
        desert: [
            { name: 'THE OASIS', rows: [
                '............................................',
                '..............ooooooo.......................',
                '............................................',
                '...f....A..........................a.....f..',
                '##########..B..B..B..B..B..B..B..###########',
                '##########..B..B..B..B..B..B..B..###########',
                '##########.......................###########'] },
            { name: 'THE SANDSTONE STEPS', rows: [
                '............................................',
                '....................oooo....................',
                '...................BBBBBB...................',
                '..............o...BBBBBBBB...o.......C......',
                '.............BBB.BBBBBBBBBB.BBB.............',
                '..f.........BBBBBBBBBBBBBBBBBBBB....e.....f.',
                '############################################',
                '############################################'] },
        ],
        islands: [
            { name: 'HOP, SKIP AND A BOAT', rows: [
                '............................................',
                '..........o.....o.....o.....o...............',
                '............................................',
                '..f.................................f.......',
                '#######..BBB..BBB..BBB..BBB..###############',
                '#######......................###############',
                '#######......................###############'] },
            { name: 'THE LIGHTHOUSE BREEZE', rows: [
                '............................................',
                '.....................oooooo.................',
                '............................................',
                '..f....A............................a....f..',
                '##########..B..B..B..B..B..B..B..B..########',
                '##########..B..B..B..B..B..B..B..B..########',
                '##########..........................########'] },
        ],
        winter: [
            { name: 'THE ICE STEPS', rows: [
                '............................................',
                '..................oooo......................',
                '.................======.....................',
                '.........ooo................................',
                '........=====..........P.........ooo........',
                '................................=====.......',
                '............................................',
                '..f.................e.....................f.',
                '#############...###########...##############',
                '#############...###########...##############'] },
            { name: 'THE SNOWY LOG', rows: [
                '............................................',
                '...............oooo.........................',
                '..............................C.C.C.........',
                '..............BBBB..........................',
                '..............BBBB..........................',
                '..f..........LBBBBl...........e.......f.....',
                '############################################',
                '############################################'] },
        ],
        candy: [
            { name: 'GUMDROP HOPS', rows: [
                '............................................',
                '.........ooo.......ooo.......ooo............',
                '............................................',
                '..........^.........^.........^.............',
                '..f.....BBBBB.....BBBBB.....BBBBB......f....',
                '##############...#######...#################',
                '##############...#######...#################'] },
            { name: 'THE WAFER BRIDGE', rows: [
                '............................................',
                '................C.P.C.......................',
                '............................................',
                '............................................',
                '..........oooooooooooo......................',
                '..f......=====..=====.........e.......f.....',
                '########...B.....B....######################',
                '########...B.....B....######################'] },
        ],
        spooky: [
            { name: 'THE CREAKY GATE', rows: [
                '............................................',
                '..............ooo...........................',
                '.............=====.........oooo.............',
                '..........................======...BB.......',
                '...................................BB.......',
                '..f......e........................MBBm...f..',
                '##############...###########################',
                '##############...###########################'] },
            { name: 'THE OLD OAK', rows: [
                '............................................',
                '...............ooooo........................',
                '..............=======.......................',
                '............................................',
                '..........ooo...............................',
                '.........=====..............BBB.............',
                '............................BBB.............',
                '..f...................e....LBBBl........f...',
                '############################################',
                '############################################'] },
        ],
    };
    // Lay a set piece down at an entry height. Warps: an upper-case letter
    // marks where you go in, its lower case where you come out.
    function setPiece(biome, index, entry, seed) {
        const list = SET_PIECES[biome] || [];
        const def = list[index % list.length];
        const rows = def.rows, w = rows[0].length, n = rows.length;
        const hOf = c => { let k = 0; for (let i = n - 1; i >= 0 && rows[i][c] === '#'; i--) k++; return k; };
        const shift = clamp(entry - hOf(0), -1, ROWS - n);
        const t = new Uint8Array(w * ROWS);
        const ch = { x0: 0, w, t, biome, from: null, seed, entry: 0, exit: 0, items: [], spawns: [], pois: [], warps: [], props: [], crates: {}, nap: null, kind: 'set', name: def.name };
        const pending = {};
        const r = mulberry(seed);
        for (let i = 0; i < n; i++) {
            const row = ROWS - n + i - shift;
            for (let c = 0; c < w; c++) {
                const ch_ = rows[i][c];
                const y = row * TILE;
                const put = v => { if (row >= 0 && row < ROWS) t[c * ROWS + row] = v; };
                switch (ch_) {
                    case '#': put(GROUND); break;
                    case 'B': put(BLOCK); break;
                    case '=': put(PLAT); break;
                    case '^': put(SPRING); break;
                    case 'C': put(CRATE); ch.crates[`${c},${row}`] = { treats: 3 + Math.floor(r() * 3) }; break;
                    case 'P': put(CRATE); ch.crates[`${c},${row}`] = { power: pick(r, POWER_ORDER) }; break;
                    case 'o': ch.items.push({ k: 'treat', x: nodeX(c), y: y + 4 }); break;
                    case 'e': ch.spawns.push({ k: foeFor(BIOMES[biome], r), x: nodeX(c), y: y + TILE }); break;
                    case 'f': ch.pois.push({ k: pick(r, BIOMES[biome].pois), x: nodeX(c), y: y + TILE }); break;
                    case 'n': ch.nap = { x: nodeX(c), y: y + TILE }; break;
                    default:
                        if (/[MKHLA]/.test(ch_)) (pending[ch_] = pending[ch_] || {}).from = { c, r: row + 1 };
                        else if (/[mkhla]/.test(ch_)) (pending[ch_.toUpperCase()] = pending[ch_.toUpperCase()] || {}).to = { c, r: row + 1 };
                }
            }
        }
        // Ground goes all the way down, however high the piece was lifted
        for (let c = 0; c < w; c++) if (rows[n - 1][c] === '#') for (let rr = ROWS - 1 - shift; rr < ROWS; rr++) if (rr >= 0) t[c * ROWS + rr] = GROUND;
        // Treats sit in the middle of their tile, never inside one
        ch.items = ch.items.filter(it => !solidT(t[Math.floor(it.x / TILE) * ROWS + Math.floor(it.y / TILE)] || 0));
        const KIND = { M: 'mousehole', K: 'chute', H: 'hose', L: 'log', A: 'balloon' };
        for (const [L, p] of Object.entries(pending)) if (p.from && p.to) ch.warps.push({ k: KIND[L], c: p.from.c, r: p.from.r, to: p.to, set: true });
        // Mark logs and walls for the art: the blocks between a warp's ends
        for (const wp of ch.warps) if (wp.k === 'mousehole' || wp.k === 'log') { wp.x0 = wp.c + 1; wp.w = Math.max(1, wp.to.c - wp.c - 1); wp.h = 3; }
        const surf = c => { for (let rr = 0; rr < ROWS; rr++) if (supportT(t[c * ROWS + rr])) return ROWS - rr; return 0; };
        ch.entry = surf(0); ch.exit = surf(w - 1);
        ch.heights = Array.from({ length: w }, (_, c) => (t[c * ROWS + ROWS - 1] === GROUND ? surf(c) : 0));
        return ch;
    }

    // ---- The schedule: which chunk comes next --------------------------------------------
    // A biome is two stretches of three chunks; the first chunk of a biome
    // blends out of the last one; a stretch ends in a nap. One chunk a stretch
    // may be a set piece.
    function nextSpec(state, r) {
        // state: { journey: [...], bi, stretch, k, prevBiome, route }
        const fixed = state.route && state.route !== 'journey' && BIOMES[state.route];
        const biome = fixed ? state.route : state.journey[state.bi % state.journey.length];
        const spec = { biome, from: null, stretchEnd: false, set: -1 };
        if (state.k === 0 && state.stretch === 0 && state.prevBiome && state.prevBiome !== biome) spec.from = state.prevBiome;
        spec.stretchEnd = state.k === CHUNKS_PER_STRETCH - 1;
        if (!spec.from && !spec.stretchEnd && state.k === state.setAt) spec.set = Math.floor(r() * 2);
        // Advance
        state.k++;
        if (state.k >= CHUNKS_PER_STRETCH) {
            state.k = 0; state.stretch++; state.setAt = 1 + Math.floor(r() * (CHUNKS_PER_STRETCH - 1));
            if (state.stretch >= STRETCHES_PER_BIOME) { state.stretch = 0; state.prevBiome = biome; if (!fixed) state.bi++; }
        }
        return spec;
    }
    // Build the chunk a spec asks for, proved passable for the move sets given
    // (a new seed until it is; plain ground if nothing works, which never happens)
    function buildChunk(spec, entry, seed, Ms, opts = {}) {
        for (let tries = 0; tries < 10; tries++) {
            const s = (seed + tries * 7919) >>> 0;
            let ch;
            if (spec.set >= 0 && tries < 3) ch = setPiece(spec.biome, spec.set, entry, s);
            else ch = genChunk({ biome: spec.biome, from: spec.from, seed: s, entry, stretchEnd: spec.stretchEnd, exit: opts.exit, foes: opts.foes, treats: opts.treats, powerK: opts.powerK });
            ch.from = spec.from;
            ch.stretchEnd = spec.stretchEnd;
            if (spec.stretchEnd && !ch.nap) continue;
            if (Ms.every(M => passable(ch, M))) { ch.tries = tries; return ch; }
        }
        const ch = flatChunk(40, entry, spec.biome);
        ch.from = spec.from; ch.stretchEnd = spec.stretchEnd;
        if (spec.stretchEnd) ch.nap = { x: nodeX(33), y: (ROWS - entry) * TILE };
        ch.tries = 10;
        return ch;
    }

    // Is a column part of a gap (nothing to stand on all the way down)?
    function isGap(W, c) {
        const ch = W.chunkAt(c);
        if (ch && ch.gaps) return ch.gaps[c - ch.x0] === 1;
        for (let r = 0; r < ROWS; r++) if (supportT(W.tile(c, r))) return false;
        return true;
    }

    return {
        TITLE, STEP, TILE, ROWS, HW, HH, JUMP_K, SPRING_H, LIVES, TREATS_FOR_LIFE,
        EMPTY, GROUND, BLOCK, PLAT, CRATE, USED, SPRING, solidT, topT, supportT,
        BIOMES, JOURNEY, STRETCHES_PER_BIOME, CHUNKS_PER_STRETCH, journeyFor, FOES, POWERS, POWER_ORDER, SET_PIECES,
        season, darkness, skyHour, hourOf, moves, powered, sigOf,
        World, place, flatChunk, proofWorld, newBody, stepBody, newFoe, stepFoe, foeHit,
        key, colOf, rowOf, standable, nodeX, JUMPS, inputAt, simulate, edgesFrom, search, route, passable, cacheFor,
        genChunk, setPiece, nextSpec, buildChunk, isGap, MIN_H, MAX_H,
        mulberry, pick, clamp,
    };
})();

if (typeof module !== 'undefined') module.exports = NineLogic;
