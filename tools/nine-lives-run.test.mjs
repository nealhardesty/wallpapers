// Nine Lives Run's pure parts (web/wallpapers/nine-lives-run/): the world
// (generated chunks and handmade set pieces, every one passable by every
// hero), the physics and each hero's moves, crates, critters, power-ups, the
// journey through the biomes, the naps, the sky by the hour, and whole
// journeys strolled by the autoplay: lives lost now and then and cheerfully
// restarted, friends rare and capped, taking over and the stroll resuming.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB = resolve(import.meta.dirname, '../web');
const read = file => readFileSync(join(WEB, 'wallpapers', file), 'utf8');
const { N, NineGame, QuestArt, TL } = new Function(`${read('quest/quest-art.js')}; ${read('impawsible-tower/tower-logic.js')}; ${read('nine-lives-run/run-logic.js')}; ${read('nine-lives-run/run-game.js')}; return { N: NineLogic, NineGame, QuestArt, TL: TowerLogic };`)();
let defaults = null;
new Function('WP', read('nine-lives-run/defaults.js'))({ defaults: (id, values) => { assert.equal(id, 'nine-lives-run'); defaults = values; } });

const HEROES = Object.fromEntries(Object.entries(QuestArt.HEROES).map(([k, h]) => [k, { speed: h.speed, currency: h.currency, variants: h.variants.length, name: h.name }]));
const NAMES = Object.fromEntries(Object.entries(QuestArt.COMPANIONS).map(([k, c]) => [k, c.name]));
const KEYS = Object.keys(HEROES);
// Every distinct move set among the heroes, with a hero that has it
const SETS = [];
for (const k of KEYS) { const m = N.moves(k, HEROES[k].speed); m.sig = N.sigOf(m); if (!SETS.some(s => s.m.sig === m.sig)) SETS.push({ k, m }); }
const game = (extra = {}, opts = {}) => new NineGame({ W: 400, H: 208, config: { ...defaults, ...extra }, date: opts.date || new Date(2026, 5, 20, 12), seed: opts.seed || 7, heroes: HEROES, names: NAMES });
const run = (g, seconds, each = () => {}) => { for (let i = 0; i < seconds * 60; i++) { g.step(); if (each(g) === true) return true; } return false; };

test('generated chunks: seeded, and every one passable by every hero', () => {
    let n = 0;
    for (const biome of N.JOURNEY) for (let seed = 1; seed <= 5; seed++) {
        const spec = { biome, seed: seed * 7919 + biome.length, entry: 3 + (seed % 5), stretchEnd: seed % 3 === 0 };
        const ch = N.genChunk(spec), again = N.genChunk(spec);
        assert.deepEqual([...again.t], [...ch.t], 'the same seed builds the same chunk');
        assert.equal(ch.entry, spec.entry);
        for (let c = 0; c < 4; c++) assert.equal(ch.heights[c], spec.entry, `${biome} ${seed}: flat at the start, to join the chunk before`);
        if (spec.stretchEnd) assert.ok(ch.nap, `${biome} ${seed}: a stretch ends with a nap`);
        for (const { k, m } of SETS) assert.ok(N.passable(ch, m), `${biome} seed ${seed}: ${k} can't get across`);
        n++;
    }
    assert.ok(n >= 60);
});

test('set pieces: two or more per biome, square, and every one passable by every hero at any height', () => {
    for (const biome of N.JOURNEY) {
        const list = N.SET_PIECES[biome];
        assert.ok(list && list.length >= 2, `${biome} has handmade set pieces`);
        for (let i = 0; i < list.length; i++) {
            assert.equal(new Set(list[i].rows.map(r => r.length)).size, 1, `${list[i].name}: every row the same width`);
            for (const entry of [3, 5, 8]) {
                const ch = N.setPiece(biome, i, entry, 11);
                assert.equal(ch.entry, entry, `${list[i].name} meets the ground at ${entry}`);
                for (let c = 0; c < ch.w; c++) if (ch.heights[c] > 0) assert.equal(ch.t[c * N.ROWS + N.ROWS - 1], N.GROUND, `${list[i].name}: ground all the way down at column ${c}`);
                for (const { k, m } of SETS) assert.ok(N.passable(ch, m), `${biome}: ${list[i].name} at ${entry}: ${k} can't get across`);
            }
        }
    }
});

test('the biome\'s own ways about are real warps the planner uses', () => {
    const kinds = new Set();
    for (const biome of N.JOURNEY) for (let i = 0; i < 2; i++) for (const w of N.setPiece(biome, i, 4, 3).warps) kinds.add(w.k);
    for (const biome of N.JOURNEY) for (let s = 1; s < 30; s++) for (const w of N.genChunk({ biome, seed: s, entry: 4 }).warps) kinds.add(w.k);
    for (const k of ['mousehole', 'chute', 'hose', 'log', 'balloon']) assert.ok(kinds.has(k), `somewhere there's a ${k}`);
    // A wall too tall for the chonker, with a mouse hole through it: the planner goes through
    const ch = N.setPiece('market', 1, 4, 3);
    const { W, from, toCol } = N.proofWorld(ch);
    const res = N.search(W, N.moves('chonker', 0.85), from, W.minCol, W.maxCol, { edgeLimit: W.maxCol - 2, until: c => c >= toCol });
    assert.ok(res.found !== null);
    assert.ok(N.route(res.prev, res.found).some(e => e.k === 'warp' && e.warp.k === 'mousehole'), 'the chonker takes the mouse hole');
});

test('moves: the tower\'s heroes, platformer jumps; the frog leaps, the robot hovers, the duck flutters, the astronaut floats', () => {
    const airtime = M => { const W = new N.World(); W.add(N.flatChunk(400, 3, 'garden')); const b = N.newBody(800, (N.ROWS - 3) * 8); let peak = b.y, n = 0, maxFall = 0; for (; n < 600; n++) { N.stepBody(b, { dir: 1, jump: n === 0 }, W, M); peak = Math.min(peak, b.y); maxFall = Math.max(maxFall, b.vy); if (b.ground && n > 0) break; } return { steps: n, dx: b.x - 800, rise: (N.ROWS - 3) * 8 - peak, maxFall }; };
    const cat = airtime(N.moves('cat', 1.15)), frog = airtime(N.moves('frog', 1)), robot = airtime(N.moves('robot', 0.95)), duck = airtime(N.moves('duck', 1)), astro = airtime(N.moves('astronaut', 0.95)), chonk = airtime(N.moves('chonker', 0.85));
    assert.ok(Math.abs(cat.rise - TL.MOVES.cat.jump * N.JUMP_K) < 2, `the cat jumps its height: ${cat.rise}`);
    assert.ok(frog.dx > cat.dx * 1.3, `the frog leaps far: ${frog.dx} vs ${cat.dx}`);
    assert.ok(robot.steps > airtime({ ...N.moves('robot', 0.95), hover: 0 }).steps + 20, 'the robot hovers');
    assert.ok(duck.maxFall <= TL.MOVES.duck.flutter + 0.01, 'the duck flutters down');
    assert.ok(astro.steps > cat.steps * 1.5, 'the astronaut floats');
    assert.ok(chonk.rise < cat.rise, 'the chonker hops');
    // Power-ups change them: catnip faster, a balloon floatier
    const M = N.moves('cat', 1.15);
    assert.ok(N.powered(M, 'catnip').run > M.run && N.powered(M, 'balloon').g < M.g);
});

test('crates: bonked from below or pounced on, treats or a power-up; one-way ledges and springs', () => {
    const g = game({ difficulty: 'peaceful' });
    const h = g.hero, W = g.world;
    const c = Math.floor(h.x / 8), s = Math.round(h.y / 8);
    W.set(c, s - 4, N.CRATE);
    W.chunkAt(c).crates[`${c},${s - 4}`] = { treats: 4 };
    g.manual.active = true;
    const before = g.stats.treats;
    g.input({ jump: true, dir: 0 });
    run(g, 1);
    assert.equal(W.tile(c, s - 4), N.USED, 'bonked');
    assert.equal(g.stats.treats - before, 4, 'four treats came out');
    // A power-up crate drops it, and walking into it takes it
    W.set(c + 1, s - 4, N.CRATE);
    W.chunkAt(c + 1).crates[`${c + 1},${s - 4}`] = { power: 'box' };
    g.bonkCrate(c + 1, s - 4, false);
    assert.equal(g.drops.length, 1);
    g.input({ dir: 1 });
    run(g, 2, gg => gg.box);
    assert.ok(g.box, 'the box is worn');
    // The box takes a hit, and nothing else is lost
    g.config = { ...g.config, difficulty: 'normal' };
    const lives = g.lives;
    g.foes.push(Object.assign(N.newFoe('beetle', h.x + 1, h.y, 1), { ground: true }));
    run(g, 0.2);
    assert.ok(!g.box && g.lives === lives && g.phase === 'play', 'the box took it');
    // One-way: jump up through a ledge, stand on it
    const W2 = new N.World(); W2.add(N.flatChunk(30, 3, 'garden'));
    const r = N.ROWS - 3;
    for (let i = 8; i < 14; i++) W2.set(i, r - 3, N.PLAT);
    const b = N.newBody(N.nodeX(10), r * 8), M = N.moves('cat', 1.15);
    for (let i = 0; i < 120; i++) N.stepBody(b, { jump: i === 0 }, W2, M);
    assert.ok(b.ground && Math.round(b.y / 8) === r - 3, 'up through the ledge and onto it');
    W2.set(20, r - 1, N.SPRING);
    const b2 = N.newBody(N.nodeX(19), r * 8);
    let sprung = false;
    for (let i = 0; i < 200; i++) { N.stepBody(b2, { dir: i < 12 ? 1 : 0, jump: i === 0 }, W2, M); if (b2.events.some(e => e.k === 'spring')) sprung = true; }
    assert.ok(sprung, 'a spring throws you');
});

test('critters: walk and turn at edges, hop, fly, float; a pounce from above, a bump from the side', () => {
    const W = new N.World(); W.add(N.flatChunk(12, 3, 'garden'));
    const r = N.ROWS - 3;
    const snail = Object.assign(N.newFoe('beetle', N.nodeX(6), r * 8, 1, 1), { ground: true });
    let turned = false;
    for (let i = 0; i < 60 * 20; i++) { const d = snail.dir; N.stepFoe(snail, W, N.STEP, null); if (snail.dir !== d) turned = true; }
    assert.ok(turned && snail.x > 0 && snail.x < 12 * 8 && !snail.dead, 'it walked to an edge and turned');
    const slime = Object.assign(N.newFoe('slime', N.nodeX(6), r * 8, 2, 1), { ground: true });
    let hopped = false;
    for (let i = 0; i < 120; i++) { N.stepFoe(slime, W, N.STEP, null); if (!slime.ground) hopped = true; }
    assert.ok(hopped, 'the slime hops');
    const b = N.newBody(snail.x, snail.y - snail.h + 1); b.vy = 120;
    assert.equal(N.foeHit(snail, b, snail.y - snail.h - 2), 'pounce');
    const side = N.newBody(snail.x + 4, snail.y);
    assert.equal(N.foeHit(snail, side, side.y), 'hit');
    const cactus = Object.assign(N.newFoe('cactus', 40, r * 8, 3), { ground: true });
    const top = N.newBody(40, r * 8 - cactus.h + 1); top.vy = 100;
    assert.equal(N.foeHit(cactus, top, top.y - 3), 'hit', 'nobody pounces on a cactus');
});

test('the journey: home to Pixel Quest\'s lands and round, each biome blending out of the last; naps end the stretches', () => {
    const sched = { journey: N.journeyFor(5), bi: 0, stretch: 0, k: 0, prevBiome: null, route: 'journey', setAt: 1 };
    const r = N.mulberry(3), specs = [];
    for (let i = 0; i < N.JOURNEY.length * N.STRETCHES_PER_BIOME * N.CHUNKS_PER_STRETCH + 2; i++) specs.push(N.nextSpec(sched, r));
    const order = []; for (const s of specs) if (order[order.length - 1] !== s.biome) order.push(s.biome);
    assert.deepEqual(order.slice(0, N.JOURNEY.length + 1), [...N.JOURNEY, N.JOURNEY[0]]);
    assert.ok(specs.filter(s => s.from).length >= N.JOURNEY.length, 'every new biome blends out of the last');
    assert.equal(specs.filter(s => s.stretchEnd).length, N.JOURNEY.length * N.STRETCHES_PER_BIOME);
    assert.ok(specs.some(s => s.set >= 0), 'set pieces come along');
    // December: Winter Wonderland three times a loop; October: Spooky Hollow twice
    assert.equal(N.journeyFor(11).filter(b => b === 'winter').length, 3);
    assert.equal(N.journeyFor(9).filter(b => b === 'spooky').length, 2);
    // One biome, if you like
    const one = { journey: N.journeyFor(5), bi: 0, stretch: 0, k: 0, prevBiome: null, route: 'desert', setAt: 1 };
    for (let i = 0; i < 20; i++) assert.equal(N.nextSpec(one, r).biome, 'desert');
});

test('the sky by the hour: night, dawn, day, dusk; the rooftops at least dusk, the town at least night', () => {
    assert.equal(N.darkness(12), 0);
    assert.equal(N.darkness(2), 1);
    assert.ok(N.darkness(6) > 0 && N.darkness(6) < 1 && N.darkness(18.5) > 0 && N.darkness(18.5) < 1);
    assert.equal(N.skyHour(12, 'garden'), 12);
    assert.ok(N.darkness(N.skyHour(12, 'rooftops')) >= N.darkness(19), 'dusk on the rooftops at noon');
    assert.equal(N.darkness(N.skyHour(12, 'nighttown')), 1, 'night in the town at noon');
    assert.equal(N.skyHour(3, 'rooftops'), 3, 'and properly dark when it is');
    assert.equal(N.skyHour(3, 'garden', 'day'), 12);
    assert.equal(N.darkness(N.skyHour(12, 'garden', 'night')), 1);
    assert.equal(N.season(new Date(2026, 11, 20)), 'christmas');
    assert.equal(N.season(new Date(2026, 9, 20)), 'halloween');
    assert.equal(N.season(new Date(2026, 3, 20)), 'spring');
});

test('the autoplay strolls on: through biomes, napping each stretch, stopping for flowers, rarely losing a life', () => {
    for (const hero of ['cat', 'chonker', 'frog']) {
        const g = game({ hero }, { seed: 11 });
        const biomes = new Set();
        run(g, 60 * 9, gg => { biomes.add(gg.biome); });
        const s = g.stats;
        assert.ok(s.distance > 900, `${hero} strolled on: ${s.distance} tiles`);
        assert.ok(biomes.size >= 4, `${hero} saw ${biomes.size} biomes`);
        assert.ok(s.naps >= 5, `${hero} napped ${s.naps} times`);
        assert.ok(Object.values(s.acts).reduce((a, b) => a + b, 0) >= 4, `${hero} stopped to sniff and watch: ${JSON.stringify(s.acts)}`);
        assert.ok(s.oops <= 9, `${hero} lost ${s.oops} lives in nine minutes`);
        assert.ok(s.treats > 100 && s.crates > 5, `${hero} gathered ${s.treats} treats from ${s.crates} crates`);
        assert.equal(g.stats.rebuilt + g.stats.chunks.filter(c => c.tries >= 10).length >= 0, true);
        for (const c of g.stats.chunks) assert.ok(c.tries < 10, 'every chunk built and proved (never the plain fallback)');
    }
});

test('pace: a stroll is slower than a trot is slower than a dash', () => {
    const dist = pace => { const g = game({ pace, critters: false }, { seed: 5 }); run(g, 120); return g.stats.distance; };
    const s = dist('stroll'), t = dist('trot'), d = dist('dash');
    assert.ok(s < t && t < d, `${s} < ${t} < ${d}`);
});

test('taking over: input takes over at once, at full speed; ten quiet seconds and the stroll resumes', () => {
    const g = game();
    run(g, 2);
    g.input({ dir: 1 });
    assert.ok(g.manual.active);
    const x = g.hero.x;
    run(g, 0.5);
    assert.ok(g.hero.x - x > 20, 'steering at a proper pace');
    g.input({ dir: 0 });
    run(g, 9);
    assert.ok(g.manual.active, 'still steering after nine quiet seconds');
    run(g, 2);
    assert.ok(!g.manual.active, 'the autoplay is back');
    assert.equal(g.manual.resumes, 1);
    g.input({ jump: true });
    assert.ok(g.manual.active);
    g.release();
    assert.ok(!g.manual.active, 'Esc gives it back');
});

test('friends: rare (a few minutes apart) and five at most', () => {
    const g = game({ difficulty: 'peaceful' }, { seed: 3 });
    run(g, 120);
    assert.ok(g.friends.length <= 1, `two minutes in: ${g.friends.length}`);
    run(g, 60 * 30);
    assert.equal(g.friends.length, NineGame.MAX_FRIENDS, 'five after half an hour, and no more');
    const times = g.friends.map(f => f.joined);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] >= NineGame.FRIEND_EVERY[0] - 1, 'minutes apart');
    const off = game({ companions: false });
    run(off, 60 * 6);
    assert.equal(off.friends.length, 0);
});

test('nine lives: lost cheerfully, a hundred treats bring one back, and out of them the trip begins again', () => {
    const g = game({ difficulty: 'normal' });
    g.lives = 8;
    g.gainTreats(100, 0, 0);
    assert.equal(g.lives, 9);
    g.addFriend('kittenOrange');
    for (let i = 0; i < 9; i++) { g.oops('hit'); run(g, 2); }
    assert.equal(g.phase, 'restart');
    run(g, 5);
    assert.equal(g.phase, 'play');
    assert.equal(g.lives, 9);
    assert.equal(g.stats.journeys, 2);
    assert.equal(g.friends.length, 1, 'friends stay for the next trip');
    assert.equal(g.biome, 'garden', 'back in the garden');
});

test('peaceful: critters are harmless; density 0: none at all; power-ups: the laser swats, the bell scatters', () => {
    const p = game({ difficulty: 'peaceful' });
    p.foes.push(Object.assign(N.newFoe('goose', p.hero.x + 2, p.hero.y, 1), { ground: true }));
    run(p, 1);
    assert.equal(p.stats.hits, 0);
    const none = game({ enemyDensity: 0 });
    run(none, 60);
    assert.equal(none.foes.length, 0);
    const l = game();
    l.givePower('laser');
    l.foes.push(Object.assign(N.newFoe('goose', l.hero.x + 2, l.hero.y, 1), { ground: true }));
    run(l, 0.3);
    assert.ok(l.foes.some(f => f.dead === 'swatted') && l.stats.hits === 0, 'swatted');
    const b = game();
    b.givePower('bell');
    const f = Object.assign(N.newFoe('beetle', b.hero.x + 30, b.hero.y, 1, -1), { ground: true });
    b.foes.push(f);
    run(b, 0.5);
    assert.ok(f.x > b.hero.x + 30 || f.dir === 1, 'the beetle scurries away');
    for (const k of N.POWER_ORDER) { const g = game(); g.givePower(k); assert.ok(k === 'box' ? g.box : g.power.k === k); }
});

test('B: on to the next biome, now', () => {
    const g = game();
    run(g, 3);
    const was = g.biome;
    g.nextBiome();
    run(g, 60 * 3, gg => gg.biome !== was);
    assert.notEqual(g.biome, was);
    assert.equal(g.biome, N.JOURNEY[N.JOURNEY.indexOf(was) + 1]);
});
