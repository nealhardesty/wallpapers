// Unit tests for Gravity Sucks' pure simulation (web/wallpapers/gravity-sucks/gravity-logic.js):
// toroidal math, configurable universe sizes, equalStart toggle, 7 evolution stages,
// outer-edge consumption, elimination downtime + postcard, boost & asteroid shield,
// slingshot retention, constant spin, all 5 cosmic events, black-hole collapse,
// toggleable multi-personality NPC AI + difficulty levels, and records formatting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const WEB = resolve(import.meta.dirname, '../../web');
const read = file => readFileSync(join(WEB, 'wallpapers', file), 'utf8');
const G = new Function(`${read('gravity-sucks/gravity-logic.js')}; return GravityLogic;`)();

let defaults = null;
new Function('WP', read('gravity-sucks/defaults.js'))({
    defaults: (id, values) => {
        assert.equal(id, 'gravity-sucks');
        defaults = values;
    },
});

const makeWorld = (extra = {}, opts = {}) => new G.World({
    seed: 7,
    config: { ...defaults, ...extra },
    density: 1,
    ...opts,
});

test('toroidal geometry: wrap stays in [0, size) and delta takes shortest signed path', () => {
    assert.equal(G.wrap(-10, 1000), 990);
    assert.equal(G.wrap(1010, 1000), 10);
    assert.equal(G.wrap(0, 1000), 0);
    assert.equal(G.delta(950, 1000), -50);
    assert.equal(G.delta(-950, 1000), 50);
    assert.equal(G.delta(200, 1000), 200);
});

test('universe size and equalStart options configure initial world cleanly', () => {
    for (const [key, expected] of Object.entries(G.WORLD_SIZES)) {
        assert.equal(makeWorld({ worldSize: key }).size, expected);
    }
    const equal = makeWorld({ equalStart: true, planets: 40 });
    assert.ok(equal.planets.every(p => p.mass === 100), 'equalStart gives every planet 100 mass');
    const mixed = makeWorld({ equalStart: false, planets: 40 });
    assert.ok(mixed.planets.some(p => p.mass > 200), 'mixed start includes larger planets');
});

test('evolution stages: all 7 thresholds map monotonically and grow radius', () => {
    const thresholds = [100, 500, 2500, 10000, 50000, 150000, 500000];
    let prevR = 0;
    thresholds.forEach((m, idx) => {
        assert.equal(G.stageForMass(m), idx, `mass ${m} is stage ${idx}`);
        if (idx > 0) assert.equal(G.stageForMass(m - 1), idx - 1, `mass ${m - 1} is stage ${idx - 1}`);
        const r = G.radiusForMass(m);
        assert.ok(r > prevR, `radius grows at stage ${idx}`);
        prevR = r;
    });
    assert.equal(G.nextThreshold(0), 500);
    assert.equal(G.nextThreshold(6), null);
    assert.equal(G.stageProgress(500000, 6), 1);
});

test('outer-edge consumption: eats on rim contact, respects protection and equal-mass pass-through', () => {
    const small100 = { mass: 100, radius: 40, protect: 0 };
    assert.ok(Math.abs(G.overlapRequired(100, 40) - 4.8) < 1e-6, '6% of 80 = 4.8');
    assert.ok(Math.abs(G.overlapRequired(500, 70) - 22.4) < 1e-6, '16% of 140 = 22.4');
    assert.ok(Math.abs(G.overlapRequired(5000, 70) - 22.4) < 1e-6, 'capped at 16%');

    const big = { mass: 300, radius: 60, protect: 0 };
    // Rims touching at 100 distance; slight 6 u bite eats immediately!
    assert.equal(G.canConsume(big, small100, 96, false), false, 'overlap 4 < 4.8');
    assert.equal(G.canConsume(big, small100, 94, false), true, 'overlap 6 >= 4.8 (outer edge contact)');

    assert.equal(G.canConsume({ mass: 300, radius: 60, protect: 0 }, { mass: 300, radius: 60, protect: 0 }, 0, false), false);
    assert.equal(G.canConsume(big, { ...small100, protect: 2 }, 10, false), false);
    assert.equal(G.canConsume(big, { ...small100, protect: 2 }, 10, true), true, 'collapse ignores spawn protection');
});

test('player elimination triggers hoopla VFX, shake, downtime, killer camera and postcard', () => {
    const w = makeWorld({ planets: 32, events: 'off', worldSize: 'compact' });
    const player = w.getPlayer();
    const killer = w.planets.find(p => !p.isPlayer);
    w._setMass(player, 400);
    w._setMass(killer, 2000);
    player.protect = 0;
    killer.protect = 0;
    w.setManual(true);

    w._consumePlanet(killer, player, 1.2);
    w._maintainPopulation(1.2);

    assert.equal(w.getPlayer(), null, 'player stays absent during elimination downtime');
    assert.ok(w.playerRespawn && w.playerRespawn.left > 3, 'downtime timer active');
    assert.ok(w.deathCard && w.deathCard.eatenBy === killer.name && w.deathCard.rank >= 1, 'Cosmic Postcard populated');
    assert.ok(w.shake > 0.5, 'impact shake triggered');
    assert.ok(w.vfx.some(v => v.kind === 'player-eat'), 'player-eat shockwave emitted');
    assert.equal(w.getCameraTarget(), killer, 'camera watches the killer during downtime');

    // Manual skip respawn works cleanly
    assert.equal(w.respawnNow(), true);
    assert.ok(w.getPlayer(), 'player respawned immediately');
    assert.equal(w.deathCard, null);
});

test('constant spin: planets rotate steadily at the same slow rate regardless of mass growth', () => {
    const w = makeWorld({ planets: 30, events: 'off' });
    const small = w.getPlayer();
    const big = w.planets.find(p => !p.isPlayer);
    w._setMass(small, 100);
    w._setMass(big, 80000);
    small.spin = 1.0;
    big.spin = 1.0;
    w.step();
    assert.ok(Math.abs(small.spin - big.spin) < 1e-9, 'same constant angular velocity');
    const spinAfter1 = small.spin;
    w._setMass(small, 25000);
    w.step();
    assert.ok(Math.abs((small.spin - spinAfter1) - (G.SPIN_RATE * G.STEP_DT)) < 1e-9, 'mass jump causes zero spin stutter');
});

test('slingshot momentum retention: giants retain more excess velocity than dwarfs', () => {
    const dwarf = G.slingshotRetention(40, 0);
    const giant = G.slingshotRetention(220, 3);
    assert.ok(dwarf > 0 && dwarf <= 0.42);
    assert.ok(giant > 0.42 && giant <= 0.78);
});

test('boost spends 5% mass/s and drops glowing ember trail asteroids', () => {
    const w = makeWorld({ planets: 30, events: 'off', worldSize: 'compact' });
    const p = w.getPlayer();
    w._setMass(p, 1000);
    p.protect = 0;
    // Isolate player in open space so asteroid/rival pickups don't mask the 5%/s boost drain
    w.asteroids.length = 0;
    w.planets = [p];
    w.targetAsteroidCount = () => 0;
    w.targetPlanetCount = () => 1;
    w.setManual(true);
    w.setManualInput({ x: 1, y: 0, boost: true });

    const beforeMass = p.mass;
    for (let i = 0; i < 60; i++) w.step();
    const afterEmbers = w.asteroids.filter(a => a.kind === 1).length;

    assert.ok(p.mass < beforeMass - 35, 'boost drains ~5% mass/s');
    assert.ok(p.boostAngle !== null, 'boostAngle is active');
    assert.ok(afterEmbers > 0, 'boost sheds ember trail asteroids');
});

test('asteroid shield: costs 10% mass, knocks back rivals and shatters hit rocks', () => {
    const w = makeWorld({ planets: 30, events: 'off', worldSize: 'compact' });
    const p = w.getPlayer();
    w._setMass(p, 1000);
    p.protect = 0;

    assert.equal(w.triggerRingNow(), true);
    assert.ok(Math.abs(p.mass - 900) < 1, '10% mass spent');
    assert.ok(p.ring && p.ring.mask === (1 << 10) - 1, '10 intact rocks');
    assert.equal(w.triggerRingNow(), false, 'cooldown blocks immediate re-trigger');

    const rival = w.planets.find(o => !o.isPlayer);
    const ang = p.ring.angle;
    rival.x = G.wrap(p.x + Math.cos(ang) * p.ring.orbit, w.size);
    rival.y = G.wrap(p.y + Math.sin(ang) * p.ring.orbit, w.size);
    rival.vx = 0;
    rival.vy = 0;
    const maskBefore = p.ring.mask;
    w.step();

    assert.notEqual(p.ring.mask, maskBefore, 'colliding rock shattered');
    assert.ok(Math.hypot(rival.vx, rival.vy) > 100, 'rival knocked back');
    assert.ok(w.vfx.some(v => v.kind === 'shatter'), 'shatter VFX emitted');
});

test('all five cosmic events execute cleanly', () => {
    for (const kind of G.EVENT_KINDS) {
        const w = makeWorld({ planets: 36, events: 'off', worldSize: 'compact' });
        const ev = w.triggerCosmicEvent(kind);
        assert.equal(ev.kind, kind);

        if (kind === 'comet') {
            const p = w.getPlayer();
            p.protect = 0;
            const before = p.mass;
            p.x = ev.x;
            p.y = ev.y;
            w.step();
            assert.equal(ev.winner, p.name);
            assert.ok(p.mass >= before + 2500, 'golden comet awards +2500 mass');
        } else if (kind === 'gates') {
            const p = w.getPlayer();
            p.x = ev.x;
            p.y = ev.y;
            p.warpCooldown = 0;
            w.step();
            const dExit = Math.hypot(G.delta(p.x - ev.other.x, w.size), G.delta(p.y - ev.other.y, w.size));
            assert.ok(dExit < ev.radius + p.radius + 40, 'wormhole warped planet to paired gate');
            assert.ok(w.vfx.some(v => v.kind === 'warp'), 'warp VFX emitted');
        } else if (kind === 'nova') {
            for (let i = 0; i < 60 * 6; i++) w.step();
            assert.equal(ev.blasted, true, 'supernova finished charge and blasted');
            assert.ok(ev.radius > 100, 'blast ring expanded');
        } else if (kind === 'shower') {
            for (let i = 0; i < 60 * 2; i++) w.step();
            assert.ok(w.asteroids.some(a => a.kind === 2), 'meteor shower spawned mint meteors');
        } else if (kind === 'anomaly') {
            for (let i = 0; i < 60; i++) w.step();
            assert.equal(w.cosmic.kind, 'anomaly');
        }
    }
});

test('black hole showcase triggers collapse, records winner, and resets into round 2', () => {
    const w = makeWorld({ planets: 32, events: 'off', worldSize: 'compact' });
    const c = w.triggerBlackHoleShowcase();
    assert.ok(c, 'collapse started');
    assert.ok(w.planets.some(p => p.stage === 6), 'black hole present');

    let sawRoundOver = false;
    for (let i = 0; i < 60 * 24; i++) {
        w.step();
        if (w.roundOver) { sawRoundOver = true; break; }
    }
    assert.ok(sawRoundOver, 'universe collapse finished with a winner');
    assert.ok(w.recordsQueue.length >= 1, 'collapse queued a record');

    for (let i = 0; i < 60 * 6; i++) w.step();
    assert.equal(w.round, 2, 'advanced to round 2');
    assert.equal(w.collapse, null, 'collapse cleared');
    assert.ok(w.planets.length >= 24, 'fresh universe populated');
});

test('NPC personalities, toggles & difficulty: restricts to enabled archetypes, learners improve, zero NaNs', () => {
    const restricted = makeWorld({ planets: 48, aiTypes: ['passive', 'avoidant'] });
    const npcs = restricted.planets.filter(p => !p.isPlayer);
    assert.ok(npcs.every(p => p.personality === 'passive' || p.personality === 'avoidant'), 'only enabled AI types spawn');

    // Live toggle reassigns disabled personalities
    restricted.config.aiTypes = ['aggressive'];
    restricted.applyAiSettings();
    assert.ok(restricted.planets.filter(p => !p.isPlayer).every(p => p.personality === 'aggressive'), 'applyAiSettings updates live NPCs');

    const wChill = makeWorld({ difficulty: 'chill', planets: 60 });
    const wChaos = makeWorld({ difficulty: 'chaos', planets: 60 });
    const countKind = (w, k) => w.planets.filter(p => !p.isPlayer && p.personality === k).length;
    assert.ok(countKind(wChill, 'passive') + countKind(wChill, 'avoidant') > countKind(wChaos, 'passive') + countKind(wChaos, 'avoidant'),
        'chill has more peaceful/avoidant NPCs than chaos');
    assert.ok(countKind(wChaos, 'aggressive') > countKind(wChill, 'aggressive'),
        'chaos has more aggressive hunters than chill');

    const w = makeWorld({ difficulty: 'normal', planets: 48 });
    const learner = w.planets.find(p => p.personality === 'learning');
    assert.ok(learner, 'universe includes learning NPCs');
    const initialSkill = learner.skill;

    for (let i = 0; i < 60 * 20; i++) w.step();
    if (!learner.dead) assert.ok(learner.skill > initialSkill, 'learning NPC gained skill over time');

    for (const p of w.planets) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.vx) && Number.isFinite(p.vy) && Number.isFinite(p.mass),
            `planet ${p.name} stayed finite`);
    }
});

test('records: merge updates bests cleanly and formats status text', () => {
    const empty = G.emptyRecords();
    assert.match(G.formatRecordsStatus(empty), /No runs recorded/);

    const r1 = G.mergeRunRecord(empty, {
        peakMass: 12450, eaten: 7, blackHoleTime: 245.6,
        collapseWinner: { name: 'Kepler', mass: 610000, manual: false },
    });
    assert.equal(r1.changed, true);
    assert.equal(r1.records.peakMass, 12450);
    assert.equal(r1.records.mostEaten, 7);
    assert.equal(r1.records.fastestBlackHole, 245.6);
    assert.equal(r1.records.collapses, 1);
    assert.equal(r1.records.recentWinners[0].name, 'Kepler');
    assert.match(G.formatRecordsStatus(r1.records), /Peak 12,450/);
    assert.match(G.formatRecordsStatus(r1.records), /1 collapse/);
});
