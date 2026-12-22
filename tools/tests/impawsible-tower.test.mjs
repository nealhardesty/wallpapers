// Im-paw-sible Tower's pure parts (web/wallpapers/impawsible-tower/): the
// levels (handmade and generated, every one finishable by every hero), the
// physics and each hero's moves, the hazards, the planner, and whole games
// played by the autoplay: stages cleared, friends earned now and then, the
// villains taking turns, the Christmas tree in December, the player taking
// over and the autoplay coming back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB = resolve(import.meta.dirname, '../../web');
const read = file => readFileSync(join(WEB, 'wallpapers', file), 'utf8');
const { T, TowerGame, QuestArt } = new Function(`${read('quest/quest-art.js')}; ${read('impawsible-tower/tower-logic.js')}; ${read('impawsible-tower/tower-game.js')}; return { T: TowerLogic, TowerGame, QuestArt };`)();
let defaults = null;
new Function('WP', read('impawsible-tower/defaults.js'))({ defaults: (id, values) => { assert.equal(id, 'impawsible-tower'); defaults = values; } });

const HEROES = Object.fromEntries(Object.entries(QuestArt.HEROES).map(([k, h]) => [k, { speed: h.speed, currency: h.currency, variants: h.variants.length }]));
const KEYS = Object.keys(HEROES);
const SIZES = [[180, 379], [176, 300], [233, 410], [427, 266], [411, 257], [512, 288], [700, 280], [160, 240]];
const ROOMS = Object.keys(T.ROOMS);
const game = (extra = {}, opts = {}) => new TowerGame({ W: 427, H: 266, config: { ...defaults, ...extra }, date: new Date(2026, 5, 20), seed: 7, heroes: HEROES, ...opts });
const run = (g, seconds, until = () => false) => { for (let i = 0; i < seconds * 60; i++) { g.step(); if (until(g)) return true; } return false; };

test('every handmade tower, at every size, can be finished by every hero', () => {
    for (const recipe of T.RECIPES) for (const [W, H] of SIZES) {
        const L = T.layout({ W, H, room: recipe.room, recipe, seed: 3 });
        for (const key of KEYS) assert.ok(T.finishable(L, T.moves(key, HEROES[key].speed)), `${recipe.id} at ${W}×${H}: ${key} can't reach the top`);
    }
    for (const room of ROOMS.filter(r => r !== 'tree')) assert.ok(T.RECIPES.filter(q => q.room === room).length >= 2, `${room} has two handmade towers`);
});

test('generated levels: seeded, and every one finishable by every hero', () => {
    let n = 0;
    for (const room of ROOMS) for (const [W, H] of SIZES) for (let seed = 1; seed <= 6; seed++) {
        const L = T.layout({ W, H, room, seed: seed * 7919, generated: true });
        const again = T.layout({ W, H, room, seed: seed * 7919, generated: true });
        assert.deepEqual(again.segs, L.segs, 'the same seed builds the same level');
        for (const key of KEYS) assert.ok(T.finishable(L, T.moves(key, HEROES[key].speed)), `${room} ${W}×${H} seed ${seed}: ${key} can't reach the top`);
        n++;
    }
    assert.ok(n > 400);
});

test('levels: the ground above the inset, floors in reach, every shelf reachable by the weakest climber, treats where they can be had', () => {
    for (const room of ROOMS) for (const [W, H] of SIZES) {
        const L = T.stageLevel({ W, H, room, seed: 11 });
        assert.equal(L.segs[0].ground, true);
        assert.ok(L.yG <= H - 4 && L.yG > H - 12, 'the ground sits at the bottom of the play area');
        assert.ok(L.ys[L.F] >= 30, 'room above the top floor for the villain');
        assert.ok(L.towers.length === (room === 'tree' ? 1 : W >= 640 ? 3 : W >= 330 ? 2 : 1), `${W}: ${L.towers.length} towers`);
        const seen = T.weakReach(L);
        for (const s of L.segs) if (!s.ledge) assert.ok(seen.has(s.id), `${room} ${W}×${H}: shelf ${s.id} out of reach`);
        for (const t of L.treats) if (!t.bonus) assert.ok(seen.has(t.seg));
        assert.ok(L.treats.length >= 3, 'treats to collect');
        for (const c of L.climbs) {
            assert.ok(T.onSeg(L.segs[c.sBot], c.x) && T.onSeg(L.segs[c.sTop], c.x), 'a climbable stands on both its shelves');
            assert.ok(Math.abs(T.segY(L.segs[c.sTop], c.x) - c.top) < 0.01 && Math.abs(T.segY(L.segs[c.sBot], c.x) - c.bot) < 0.01, 'and meets them');
        }
    }
});

test('moves: one physics, tuned per hero; the arc the planner uses is the arc they jump', () => {
    const apex = key => Math.max(...T.jumpArc(T.moves(key)).map(p => p[1]));
    for (const key of ['cat', 'chonker', 'coon', 'knight']) assert.ok(Math.abs(apex(key) - T.moves(key).jump) < 2.5, `${key}'s jump height`);
    assert.ok(apex('coon') > apex('cat') && apex('cat') > apex('chonker'), 'the coon jumps tallest, the chonker hops');
    const reach = key => T.reachAt(T.jumpArc(T.moves(key)), 0);
    assert.ok(reach('frog') > reach('knight') * 1.5, 'the frog leaps far');
    const air = key => T.jumpArc(T.moves(key)).findIndex(([, h], i) => i > 2 && h < 0);
    assert.ok(air('robot') > air('knight') + 20, 'the robot hovers');
    assert.ok(air('astronaut') > air('knight') * 1.8, 'the astronaut floats');
    // The duck flutters down: no fall is too far
    const duck = T.moves('duck'), L = T.layout({ W: 180, H: 379, room: 'kitchen', seed: 5 });
    const b = T.newBody(90, 40, -1); b.state = 'air'; b.peak = 40;
    for (let i = 0; i < 600 && b.state === 'air'; i++) T.stepBody(b, { dir: 0 }, L, duck, T.STEP);
    assert.equal(b.state, 'ground'); assert.ok(!b.landed.hard, 'the duck lands softly from any height');
    // The penguin belly-slides down a slope
    const slope = { W: 200, H: 200, yG: 190, segs: [{ id: 0, x0: 0, x1: 200, y0: 100, y1: 140 }], climbs: [] };
    const p = T.newBody(20, 104, 0), k = T.newBody(20, 104, 0);
    for (let i = 0; i < 60; i++) { T.stepBody(p, { dir: 1 }, slope, T.moves('penguin'), T.STEP); T.stepBody(k, { dir: 1 }, slope, T.moves('knight'), T.STEP); }
    assert.ok(p.slide && p.x - 20 > (k.x - 20) * 1.3, 'the penguin slides downhill faster');
    // The cat drops a floor softly; the chonker would see stars
    assert.ok(T.moves('cat').safeFall > T.FLOOR_GAP + 6 && T.moves('chonker').safeFall < T.FLOOR_GAP);
});

test('hazards: rolling off shelves and out of the mousehole, bouncing, a dust bunny splitting in two, glass shattering', () => {
    const L = T.layout({ W: 180, H: 379, room: 'kitchen', seed: 9, generated: true });
    const top = L.segs[L.goal.seg];
    let z = T.newHazard('can', L.goal.x, T.segY(top, L.goal.x) - 4, -L.goal.side, 1, { air: false, seg: top.id });
    let floors = new Set(), out = null;
    for (let i = 0; i < 60 * 40 && !z.dead; i++) { out = T.stepHazard(z, L, T.STEP) || out; if (!z.air && z.seg >= 0) floors.add(L.segs[z.seg].floor); }
    assert.ok(floors.size >= 3, `a can rolls down floor by floor (${[...floors]})`);
    const big = T.newHazard('bigdust', 90, 20, 1, 3);
    let born = null;
    for (let i = 0; i < 600 && !born; i++) { const o = T.stepHazard(big, L, T.STEP); if (Array.isArray(o)) born = o; }
    assert.ok(born && born.length === 1 && !big.big && born[0].dir === -big.dir, 'a big dust bunny lands and splits, the halves going opposite ways');
    const glass = T.newHazard('bauble', 90, 10, 1, 4);
    let said = null;
    for (let i = 0; i < 600 && !glass.dead; i++) said = T.stepHazard(glass, L, T.STEP) || said;
    assert.equal(said, 'shatter');
    const ball = T.newHazard('acorn', 90, 200, 1, 5);
    let ups = 0, was = 0;
    for (let i = 0; i < 300; i++) { T.stepHazard(ball, L, T.STEP); if (ball.vy < 0 && was >= 0) ups++; was = ball.vy; }
    assert.ok(ups >= 2, 'an acorn bounces');
});

test('autoplay: climbs, collects, and clears stages, at a phone\'s size and a desktop\'s, with every kind of hero, on the swagged garland too', () => {
    for (const [W, H, hero, room = 'tour'] of [[180, 379, 'cats'], [427, 266, 'cats'], [427, 266, 'everyone'], [700, 280, 'everyone'], [180, 379, 'cats', 'tree'], [427, 266, 'everyone', 'tree']]) for (let seed = 1; seed <= 3; seed++) {
        const g = new TowerGame({ W, H, config: { ...defaults, hero, room }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
        assert.ok(run(g, 200, g => g.stats.clears >= 1), `${W}×${H} ${hero} seed ${seed}: no stage cleared in 200 s (${g.heroKey}, ${g.room})`);
        assert.ok(g.stats.treats > 0);
    }
});

test('the autoplay never stalls: the levels where it used to go round in circles', () => {
    // [W, H, seed, hero, what went wrong]
    for (const [W, H, seed, hero, why] of [
        [700, 280, 1, 'knight', 'a bridge stretched over a whole tower: a runway the flowerpots never stopped rolling down'],
        [512, 288, 6, 'knight', 'a long shelf with toast streaming along it: backed off forever'],
        [512, 288, 7, 'cat', 'a seam between two shelves: stepped back and forth across it, and a hop down that always landed on a ledge'],
        [700, 280, 8, 'chonker', 'walked off the end for a ledge and fell past it'],
        [700, 280, 7, 'coon', 'a hop down that came down on the shelf overhead'],
    ]) {
        const g = new TowerGame({ W, H, config: { ...defaults, hero, room: 'kitchen' }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
        assert.ok(run(g, 240, g => g.stats.clears >= 1), `${W}×${H} seed ${seed} (${hero}): no clear in 240 s; it used to stall on ${why}`);
    }
    // The Christmas tree: garland too short for the repair's tinsel, so it
    // was stretched flat under the rest of its swag, a branch the hero
    // walked along beneath the garland the planner thought it was on
    for (const [W, H, seed, hero] of [[180, 379, 5, 'astronaut'], [512, 288, 4, 'knight'], [233, 410, 6, 'coon']]) {
        const g = new TowerGame({ W, H, config: { ...defaults, hero, room: 'tree' }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
        assert.ok(run(g, 240, g => g.stats.clears >= 1), `tree ${W}×${H} seed ${seed} (${hero}): no clear in 240 s; it used to pace under the garland`);
    }
    // Springy spots and the special hops: a walk off a basket a shelf overhead
    // caught, a fall onto a leaf that never counted as arriving, a wizard's
    // float that fell short of the shelf, a duck's bounce that waited for a
    // second bounce it never got
    for (const [room, W, H, seed, hero] of [['laundry', 700, 280, 10, 'cat'], ['greenhouse', 427, 266, 3, 'cat'], ['pantry', 512, 288, 12, 'wizard'], ['laundry', 180, 379, 11, 'duck']]) {
        const g = new TowerGame({ W, H, config: { ...defaults, hero, room }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
        assert.ok(run(g, 240, g => g.stats.clears >= 1), `${room} ${W}×${H} seed ${seed} (${hero}): no clear in 240 s`);
    }
    for (const [W, H] of SIZES) for (let seed = 1; seed <= 12; seed++) {
        const L = T.layout({ W, H, room: 'tree', seed: seed * 7919, generated: true });
        const g = L.segs.filter(s => s.garland);
        for (const a of g) for (const b of g) if (a.id < b.id && a.floor === b.floor) {
            const over = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
            assert.ok(over <= 1, `tree ${W}×${H} seed ${seed}: garland ${a.id} and ${b.id} overlap by ${over}px (stretched by the repair)`);
        }
    }
    // Whole games on Peaceful: nothing can stop it, so it must keep climbing
    for (const [W, H, seed, why] of [
        [700, 280, 8, 'a climbable at the seam between two shelves, the hero counted as on the other one'],
        [411, 257, 5, 'a drum, bouncing on the spot with nothing planned'],
    ]) {
        const g = new TowerGame({ W, H, config: { ...defaults, friends: 'often', difficulty: 'peaceful' }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
        assert.ok(run(g, 900, g => g.stats.clears >= 4), `${W}×${H} seed ${seed}: ${g.stats.clears} rooms in 900 s on Peaceful; it used to stall on ${why}`);
    }
    // Repairs make shelves reachable without laying a bridge over another tower's shelves
    for (const room of ROOMS.filter(r => r !== 'tree')) for (const [W, H] of SIZES) for (let seed = 1; seed <= 6; seed++) {
        const L = T.layout({ W, H, room, seed: seed * 7919, generated: true });
        for (const b of L.segs.filter(s => s.bridge)) for (const s of L.segs) {
            if (s === b || s.bridge || s.ledge || Math.abs(s.y0 - b.y0) > 3) continue;
            const over = Math.min(s.x1, b.x1) - Math.max(s.x0, b.x0);
            assert.ok(over <= 4, `${room} ${W}×${H} seed ${seed}: bridge ${b.id} lies ${over}px over shelf ${s.id}`);
        }
    }
});

test('the planner\'s hops land where it thinks: each is tried in the physics, and one that comes down elsewhere goes there', () => {
    let n = 0, ok = 0;
    for (const room of ['kitchen', 'bathroom', 'tree']) for (const [W, H] of [[180, 379], [700, 280]]) for (const hero of ['cat', 'coon', 'astronaut', 'wizard', 'duck', 'robot']) {
        const L = T.layout({ W, H, room, seed: 23, generated: true }), M = T.moves(hero, HEROES[hero].speed);
        for (const e of T.edgesFor(L, M)) {
            if (e.type !== 'jump' || e.a.x === e.b.x) continue;
            // Take off and steer the way the autoplay does
            const B = L.segs[e.b.seg], aim = e.aim ?? Math.min(Math.max(e.b.x, B.x0 + 3), B.x1 - 3);
            const b = T.newBody(e.a.x, T.segY(L.segs[e.a.seg], e.a.x), e.a.seg);
            let inp = { jump: true, dir: Math.abs((e.aim ?? e.b.x) - e.a.x) > 4 ? Math.sign((e.aim ?? e.b.x) - e.a.x) : 0 };
            for (let i = 0; i < 400; i++) {
                T.stepBody(b, inp, L, M, T.STEP);
                inp = { dir: Math.abs(aim - b.x) > 2 ? Math.sign(aim - b.x) : 0 };
                if (b.state === 'ground' && i > 2) break;
            }
            n++; if (b.seg === e.b.seg) ok++;
        }
    }
    // Every hop is tried in the physics as the moves are built, so all of them do
    assert.ok(n > 500 && ok / n > 0.99, `${ok} of ${n} hops landed where planned`);
});

test('friends are earned: a full bowl brings one, about one a room by default, at most two, the trail stops at six', () => {
    // The bowl itself: six treats to a friend, a room's share, the cap
    const g = game();
    g.friends = []; g.bowl = 0; g.stageFriends = 0;
    const treat = { kind: g.treatKinds[0] };
    const got = [];
    for (let i = 0; i < 18; i++) got.push(g.feed(treat));
    assert.deepEqual(got.map((f, i) => f ? i + 1 : 0).filter(Boolean), [6, 12], 'every sixth treat, two in a room and no more');
    assert.equal(g.friends.length, 2);
    g.startStage();
    assert.equal(g.feed(treat), true, 'the full bowl waits for the next room');
    for (const key of g.friends) assert.ok(QuestArt.COMPANIONS[key]?.frames, `${key} is one of Quest's companions`);
    g.friends = Array(TowerGame.CAP).fill('chick'); g.stageFriends = 0;
    for (let i = 0; i < 20; i++) assert.equal(g.feed(treat), false, 'a full trail only scores');
    assert.equal(g.friends.length, TowerGame.CAP);
    // Whole games: the rate per room, the cap, a new game starting with none
    const rate = friends => {
        let rooms = 0, made = 0, most = 0, longest = 0;
        for (const [W, H] of [[180, 379], [427, 266]]) for (let seed = 1; seed <= 3; seed++) {
            const g = new TowerGame({ W, H, config: { ...defaults, friends }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
            let clears = 0, before = 0, wasFull = false, games = g.gameNo;
            run(g, 600, g => {
                longest = Math.max(longest, g.friends.length);
                if (g.gameNo !== games) { games = g.gameNo; assert.ok(g.friends.length === 0, 'a new game starts with no friends'); before = 0; wasFull = false; }
                if (g.stats.clears !== clears) {
                    clears = g.stats.clears;
                    const n = g.friends.length - before;
                    most = Math.max(most, n);
                    if (!wasFull) { rooms++; made += n; }
                    before = g.friends.length; wasFull = before >= TowerGame.CAP;
                }
            });
        }
        return { perRoom: made / rooms, most, longest };
    };
    const now = rate('sometimes'), often = rate('often'), rarely = rate('rarely');
    assert.equal(defaults.friends, 'sometimes');
    assert.ok(now.perRoom > 0.7 && now.perRoom < 1.5, `about one a room: ${JSON.stringify(now)}`);
    assert.ok(now.most <= 2 && rarely.most <= 1 && often.most <= 3, `a room's share: ${JSON.stringify({ now, often, rarely })}`);
    assert.ok(often.perRoom > now.perRoom && now.perRoom > rarely.perRoom, 'often, now and then, rarely');
    for (const r of [now, often, rarely]) assert.ok(r.longest <= TowerGame.CAP, `the trail stops at ${TowerGame.CAP}`);
    assert.equal(often.longest, TowerGame.CAP);
});

test('the villains take turns, a different one each game; a fixed one stays', () => {
    const g = game();
    const seen = [g.villainKey];
    for (let i = 0; i < 9; i++) { g.newGame(); seen.push(g.villainKey); }
    for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
    assert.equal(new Set(seen.slice(0, 7)).size, 7, 'seven in a row, all different');
    const june = T.villainsFor(5), all = [];
    const r = game();
    for (let i = 0; i < june.length * 2; i++) { r.newGame(); all.push(r.villainKey); }
    assert.equal(new Set(all.slice(0, june.length)).size, june.length, `all ${june.length} in season before any comes back`);
    const f = game({ villain: 'magpie' });
    f.newGame();
    assert.equal(f.villainKey, 'magpie');
    for (const [k, v] of Object.entries(T.VILLAINS)) {
        assert.ok(v.spawn.every(([h]) => T.HAZARDS[h]), `${k}'s hazards exist`);
        assert.ok(v.taunts.length >= 4 && v.flee && v.intro && v.gag, `${k} has its lines and its exit`);
    }
});

test('the villains: each with its lines, its exit and its own hazards thrown; the seasonal ones only in season; a home room favoured; every one beaten', () => {
    const GAGS = ['disguise', 'battery', 'monocle', 'insideout', 'raspberry', 'shiny', 'poof', 'sink', 'popup', 'wobble', 'statue', 'boil', 'lamp', 'march', 'melt', 'cartwheel'];
    assert.ok(T.VILLAIN_ORDER.length >= 15, `${T.VILLAIN_ORDER.length} villains`);
    assert.equal(new Set(T.VILLAIN_ORDER.map(k => T.VILLAINS[k].gag)).size, T.VILLAIN_ORDER.length, 'every villain leaves its own way');
    for (const k of T.VILLAIN_ORDER) {
        const v = T.VILLAINS[k];
        assert.ok(GAGS.includes(v.gag), `${k}'s exit is drawn`);
        assert.ok(!v.home || T.HOUSE.includes(v.home), `${k}'s home is a room`);
        // Every hazard on its list, thrown by it, comes into play
        for (const [kind] of v.spawn) {
            const g = game({ villain: k, hazardDensity: 1 });
            g.phase = 'play'; g.hazards = [];
            g.throwHazard(kind);
            assert.ok(g.hazards.some(z => z.k === kind), `${k} throws ${kind}`);
            const z = g.hazards.find(z => z.k === kind);
            for (let i = 0; i < 600 && !z.dead; i++) T.stepHazard(z, g.level, T.STEP, { x: g.hero.x, seg: g.hero.seg });
            assert.ok(Number.isFinite(z.x) && Number.isFinite(z.y), `${kind} moves sensibly`);
        }
        // And over a minute of play, its hazards are what comes at the hero
        const g = game({ villain: k, room: 'library', distractions: false });
        const kinds = new Set();
        run(g, 60, g => { for (const z of g.hazards) kinds.add(z.k); });
        assert.ok(v.spawn.some(([h]) => kinds.has(h)), `${k} threw nothing of its own in a minute (${[...kinds]})`);
    }
    // The seasonal ones only in season
    const seasonal = T.VILLAIN_ORDER.filter(k => T.VILLAINS[k].months);
    assert.ok(seasonal.length >= 3);
    assert.ok(!T.villainsFor(5).some(k => seasonal.includes(k)), 'none in June');
    assert.ok(T.villainsFor(11).includes('nutcracker') && T.villainsFor(11).includes('slush') && !T.villainsFor(11).includes('jester'), 'December');
    assert.ok(T.villainsFor(0).includes('slush') && !T.villainsFor(0).includes('nutcracker'), 'January keeps the snowman');
    assert.ok(T.villainsFor(9).includes('jester') && !T.villainsFor(9).includes('slush'), 'October');
    const dec = game({}, { date: new Date(2026, 11, 20) }), met = new Set();
    for (let i = 0; i < 40; i++) { dec.newGame(); met.add(dec.villainKey); }
    assert.ok(met.has('nutcracker') && met.has('slush') && !met.has('jester'), `December's rotation: ${[...met]}`);
    const jun = game(), metJ = new Set();
    for (let i = 0; i < 40; i++) { jun.newGame(); metJ.add(jun.villainKey); }
    assert.ok(!seasonal.some(k => metJ.has(k)), 'June\'s rotation has no seasonal villain');
    assert.equal(game({ villain: 'jester' }).villainKey, 'jester', 'but the setting can pick one any time');
    // A home room, favoured when the game tours the house
    let home = 0;
    const duck = game({ villain: 'quackers' });
    for (let i = 0; i < 60; i++) { duck.newGame(); if (duck.stages.includes('bathroom')) home++; }
    assert.ok(home > 36, `Captain Quackers leads the way through the bathroom (${home} of 60)`);
    // Every villain's rooms stay finishable, and the autoplay beats each one
    for (const k of T.VILLAIN_ORDER) {
        const g = new TowerGame({ W: 180, H: 379, config: { ...defaults, villain: k }, date: new Date(2026, 5, 20), seed: 3, heroes: HEROES });
        for (const key of ['cat', 'chonker', 'knight', 'frog']) assert.ok(T.finishable(g.level, T.moves(key, HEROES[key].speed)), `${k}: ${key} can finish`);
        assert.ok(run(g, 240, g => g.stats.clears >= 1), `the autoplay never beat ${k}'s first room`);
    }
});

test('a game climbs the house in order; December opens on the Christmas tree; the calendar dresses it', () => {
    const r = T.mulberry(5);
    for (let i = 0; i < 20; i++) {
        const s = T.stagesFor('tour', r, 5);
        assert.equal(s.length, 4);
        assert.deepEqual(s.slice().sort((a, b) => T.HOUSE.indexOf(a) - T.HOUSE.indexOf(b)), s);
    }
    assert.equal(T.stagesFor('tour', r, 11)[0], 'tree');
    assert.notEqual(T.stagesFor('tour', r, 11, false)[0], 'tree');
    const g = game({}, { date: new Date(2026, 11, 20) });
    assert.equal(g.room, 'tree');
    assert.ok(g.level.treeCone && g.level.segs.some(s => s.garland));
    assert.ok(g.level.climbs.every(c => !c.kind || c.kind === 'tinsel'));
    assert.equal(T.season(new Date(2026, 9, 15)), 'halloween');
    assert.equal(T.season(new Date(2026, 11, 20)), 'christmas');
    assert.equal(T.season(new Date(2026, 3, 1)), 'spring');
});

test('the player takes over at once, and the autoplay comes back after ten quiet seconds', () => {
    const g = game();
    run(g, 6);
    g.input({ dir: 1 });
    assert.equal(g.manual.active, true);
    const x = g.hero.x;
    run(g, 0.5);
    assert.ok(g.hero.x !== x || g.hero.state !== 'ground', 'the hero goes where it\'s told');
    g.input({ dir: 0 });
    run(g, TowerGame.MANUAL_IDLE - 1);
    assert.equal(g.manual.active, true, 'still the player\'s after nine seconds');
    run(g, 2);
    assert.equal(g.manual.active, false, 'the autoplay is back');
    assert.equal(g.manual.resumes, 1);
});

test('the hero\'s gifts: the chonker body-checks small things, the coon shrugs one off, Peaceful never costs a life, the laser swats', () => {
    const hit = (cfg, kind) => {
        const g = game(cfg);
        g.phase = 'play';
        const h = g.hero, z = g.add(kind, h.x, h.y - 4, 1, { air: false, seg: h.seg });
        h.invuln = 0;
        g.hit(z);
        return g;
    };
    const chonk = hit({ hero: 'chonker' }, 'can');
    assert.equal(chonk.lives, TowerGame.LIVES); assert.ok(chonk.stats.swats >= 1);
    const coon = hit({ hero: 'coon' }, 'cheese');
    assert.equal(coon.lives, TowerGame.LIVES); assert.equal(coon.shrug, 0);
    const calm = hit({ hero: 'cat', difficulty: 'peaceful' }, 'cheese');
    assert.equal(calm.lives, TowerGame.LIVES);
    const ouch = hit({ hero: 'cat' }, 'cheese');
    assert.equal(ouch.lives, TowerGame.LIVES - 1); assert.equal(ouch.phase, 'bonk');
    const laser = game({ hero: 'cat' });
    laser.phase = 'play';
    laser.givePower('laser');
    const h = laser.hero, z = laser.add('cheese', h.x + 4, h.y - 4, 1, { air: false, seg: h.seg });
    laser.hit(z);
    assert.equal(laser.lives, TowerGame.LIVES); assert.ok(z.dead);
});

test('the autoplay is human: it gets bonked now and then, has near misses, and gets distracted', () => {
    const totals = { bonks: 0, nearMisses: 0, distractions: 0, clears: 0 };
    for (let seed = 1; seed <= 4; seed++) {
        const g = new TowerGame({ W: 180, H: 379, config: { ...defaults }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
        run(g, 300);
        for (const k in totals) totals[k] += g.stats[k];
    }
    assert.ok(totals.bonks > 0, 'never a perfect bot');
    assert.ok(totals.bonks < totals.clears * 4, `but mostly gets there (${totals.bonks} bonks, ${totals.clears} clears)`);
    assert.ok(totals.nearMisses > 0 && totals.distractions > 0, JSON.stringify(totals));
});

test('difficulty: each step faster, busier and less forgiving; hazard density; lives; Im-paw-sible clears now and then and fails honestly', () => {
    const order = ['peaceful', 'easy', 'normal', 'hard', 'impawsible'], D = TowerGame.DIFFICULTY;
    assert.deepEqual(Object.keys(D), order);
    for (let i = 1; i < order.length; i++) {
        const a = D[order[i - 1]], b = D[order[i]];
        assert.ok(b.spawn > a.spawn && b.speed > a.speed && b.forgive <= a.forgive && b.miss >= a.miss, `${order[i]} is harder than ${order[i - 1]}`);
    }
    // The hitbox: a hazard brushing the hero by a pixel counts on Hard, not on Easy
    const brush = difficulty => {
        const g = game({ difficulty, hero: 'cat' });
        g.phase = 'play'; g.hero.invuln = 0;
        const h = g.hero, z = g.add('cheese', h.x + T.HERO_W / 2 + T.HAZARDS.cheese.r, h.y - 6, 1, { air: false, seg: h.seg });
        g.hit(z);
        return g.lives;
    };
    assert.equal(brush('easy'), TowerGame.LIVES, 'Easy forgives a brush');
    assert.equal(brush('impawsible'), 2, 'Im-paw-sible does not (three lives, one gone)');
    // Lives: the setting, and Im-paw-sible's three at most
    assert.equal(game({ lives: 3 }).lives, 3);
    assert.equal(game({ lives: 5 }).lives, 5);
    assert.equal(game({ difficulty: 'impawsible', lives: 9 }).lives, 3);
    // Hazard density: none at 0 (the villain only taunts), about twice as many at 2
    const thrown = hazardDensity => { const g = game({ hazardDensity, distractions: false }); let n = 0, seen = new Set(); run(g, 90, g => { for (const z of g.hazards) if (!seen.has(z.id)) { seen.add(z.id); n++; } }); return { n, taunts: g.timers.taunt }; };
    const none = thrown(0), some = thrown(1), lots = thrown(2);
    assert.equal(none.n, 0, 'nothing thrown at 0%');
    assert.ok(lots.n > some.n * 1.4, `200% throws more: ${some.n} then ${lots.n}`);
    // The autoplay plays to the difficulty: more bonks the harder it gets, Im-paw-sible still cleared sometimes
    const play = difficulty => {
        const t = { clears: 0, bonks: 0, overs: 0 };
        for (let seed = 1; seed <= 6; seed++) {
            const g = new TowerGame({ W: 180, H: 379, config: { ...defaults, difficulty }, date: new Date(2026, 5, 20), seed, heroes: HEROES });
            let ph = g.phase;
            run(g, 200, g => { if (g.phase !== ph && (ph = g.phase) === 'gameover') t.overs++; });
            t.clears += g.stats.clears; t.bonks += g.stats.bonks;
        }
        return t;
    };
    const easy = play('easy'), hard = play('hard'), nope = play('impawsible');
    assert.ok(easy.bonks < hard.bonks && hard.bonks < nope.bonks, `more bonks in the same time, the harder it gets: ${JSON.stringify({ easy, hard, nope })}`);
    assert.ok(nope.clears >= 2 && nope.overs >= 1, `Im-paw-sible: some clears, some honest failures ${JSON.stringify(nope)}`);
});

test('defaults: plain values, and the hero pool reads them', () => {
    for (const v of Object.values(defaults)) assert.ok(['string', 'number', 'boolean'].includes(typeof v));
    assert.deepEqual(T.heroPool('cats', KEYS), ['cat', 'chonker', 'coon']);
    assert.equal(T.heroPool('everyone', KEYS).length, KEYS.length);
    assert.deepEqual(T.heroPool('frog', KEYS), ['frog']);
    for (const key of KEYS) assert.ok(T.treatsFor(key, HEROES[key].currency).every(t => t.startsWith('icon:') ? QuestArt.ICONS[t.slice(5)] : true), `${key}'s treats`);
});
