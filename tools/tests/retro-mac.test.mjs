// Pure-logic unit tests for the five retro Mac screensaver wallpapers:
// Flurry, Sky Kitchen, Fuzzball Alert, Starship Patrol, and Fringe Patrol.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';

const ROOT = resolve(import.meta.dirname, '../..');

function loadGlobal(relPath, globalName) {
    const src = readFileSync(join(ROOT, relPath), 'utf8');
    const ctx = vm.createContext({ Math, Number, Array, Map, Set, Object, JSON, console });
    vm.runInContext(`${src}\nthis.__EXPORT__ = ${globalName};`, ctx, { filename: relPath });
    return ctx.__EXPORT__;
}

const FlurrySim = loadGlobal('web/wallpapers/flurry/flurry-sim.js', 'FlurrySim');
const SkyKitchenLogic = loadGlobal('web/wallpapers/sky-kitchen/kitchen-logic.js', 'SkyKitchenLogic');
const FuzzballLogic = loadGlobal('web/wallpapers/fuzzball-alert/fuzzball-logic.js', 'FuzzballLogic');
const StarshipLogic = loadGlobal('web/wallpapers/starship-patrol/starship-logic.js', 'StarshipLogic');
const FringeLogic = loadGlobal('web/wallpapers/fringe-patrol/fringe-logic.js', 'FringeLogic');

test('FlurrySim: Star/Spark/Smoke physics emits and integrates finite ribbons across presets', () => {
    for (const preset of ['classic', 'rgb', 'water', 'fire', 'psychedelic', 'insane']) {
        const w = new FlurrySim.World({ seed: 7, config: { preset } });
        for (let i = 0; i < 60; i++) w.step(1 / 60);
        assert.ok(w.aliveCount > 40, `expected active smoke puffs for ${preset}, got ${w.aliveCount}`);
        for (const p of w.particles) {
            if (!p.alive) continue;
            assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
            assert.ok(p.r >= 0 && p.r <= 1 && p.g >= 0 && p.g <= 1 && p.b >= 0 && p.b <= 1);
        }
    }
});

test('SkyKitchenLogic: cast filtering, toast pop, and diagonal recycling', () => {
    const purist = new SkyKitchenLogic.World({ seed: 7, width: 1280, height: 800, config: { cast: 'toasters', count: 20 } });
    assert.ok(purist.flyers.every(f => f.kind === 'toaster' || f.kind === 'toast'));

    const kitchen = new SkyKitchenLogic.World({ seed: 7, width: 1280, height: 800, config: { cast: 'kitchen', count: 28, toastDarkness: 0.9 } });
    const firstToaster = kitchen.flyers.find(f => f.kind === 'toaster');
    assert.ok(firstToaster, 'expected at least one toaster in kitchen cast');
    const before = kitchen.flyers.length;
    assert.equal(kitchen.popToastAt(firstToaster.x, firstToaster.y), 'pop');
    assert.equal(kitchen.flyers.length, before + 1);
    for (let i = 0; i < 180; i++) kitchen.step(1 / 30);
    assert.ok(kitchen.flyers.length >= 20);
});

test('FuzzballLogic: geometric multiplication, pet-split, and transporter beam-out cycle', () => {
    const w = new FuzzballLogic.World({ seed: 7, width: 800, height: 600, config: { rate: 'swarm', beamFill: 0.7 } });
    const startCount = w.balls.length;
    assert.ok(startCount >= 10);
    const b0 = w.balls[0];
    assert.equal(w.petAt(b0.x, b0.y), 'split');
    assert.equal(w.balls.length, startCount + 1);

    assert.equal(w.triggerBeamOut(), true);
    assert.equal(w.phase, 'alert');
    for (let i = 0; i < 400; i++) w.step(1 / 30);
    assert.equal(w.phase, 'normal');
    assert.ok(w.cyclesCompleted >= 1);
    assert.ok(w.balls.length >= 3, 'survivors should remain to restart the infestation');
});

test('StarshipLogic: cycles through all 6 encounters via warp jump transitions', () => {
    const w = new StarshipLogic.World({ seed: 7, config: { scene: 'cycle', sceneDuration: 15 } });
    const seen = new Set([w.currentScene().id]);
    for (let s = 0; s < 6; s++) {
        w.jumpToNextScene();
        assert.equal(w.warping, true);
        for (let i = 0; i < 120; i++) w.step(1 / 30);
        assert.equal(w.warping, false);
        seen.add(w.currentScene().id);
    }
    assert.equal(seen.size, 6);
    w.triggerScan(0.7, 0.4);
    assert.equal(w.scans.length, 1);
});

test('FringeLogic: 5-system ship damage, Puffer inflation, autopilot combat, and records', () => {
    const w = new FringeLogic.World({ seed: 7, config: { difficulty: 'normal' } });
    assert.ok(w.ship && w.ship.alive);
    assert.ok(w.enemies.length >= 5);

    // Puffer swells when hit by player bullets!
    w.enemies.length = 0;
    w._spawnEnemy('puffer', w.ship.x + 120, w.ship.y);
    const puffer = w.enemies[0];
    const r0 = puffer.radius;
    w.bullets.push({ x: puffer.x, y: puffer.y, vx: 0, vy: 0, angle: 0, dmg: 1, color: '#fff', pierce: false, age: 0, life: 1 });
    w.step(FringeLogic.STEP_DT);
    assert.ok(puffer.radius > r0, 'Puffer should inflate when shot');

    // Damage depletes shields first, then hull + subsystems; Repair pod restores them
    w.ship.invuln = 0;
    w._damageShip(130);
    assert.equal(w.ship.systems.shields, 0);
    assert.ok(w.ship.systems.hull < 100);
    w._collectPod({ kind: 'repair', x: w.ship.x, y: w.ship.y });
    assert.equal(w.ship.systems.weapons, 100);
    assert.equal(w.ship.systems.thrusters, 100);
    assert.equal(w.ship.systems.radar, 100);

    // Hyper-jump works and triggers cooldown
    assert.equal(w.triggerHyperJump(), true);
    assert.ok(w.ship.hyperCd > 0);
    assert.equal(w.triggerHyperJump(), false);

    // Records helper merges cleanly
    const rec = FringeLogic.mergeRunRecord(FringeLogic.emptyRecords(), { score: 4200, wave: 4, destroyed: 21 });
    assert.equal(rec.changed, true);
    assert.equal(rec.records.bestScore, 4200);
    assert.match(FringeLogic.formatRecordsStatus(rec.records), /4,200/);
});
