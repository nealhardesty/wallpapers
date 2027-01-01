// Pure-logic unit tests for the retro Mac screensaver wallpapers:
// Flurry (BSD-3-Clause Calum Robinson port), Sky Kitchen (1990 Flying Toasters),
// and Fringe Patrol (1991 Lunatic Fringe).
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
const FringeLogic = loadGlobal('web/wallpapers/fringe-patrol/fringe-logic.js', 'FringeLogic');

test('FlurrySim: Star/Spark/Smoke physics emits and integrates finite ribbons across official presets', () => {
    for (const preset of ['classic', 'rgb', 'water', 'fire', 'big', 'psychedelic', 'insane']) {
        const w = new FlurrySim.World({ seed: 7, config: { preset } });
        for (let i = 0; i < 60; i++) w.step(1 / 60);
        assert.ok(w.aliveCount > 40, `expected active smoke puffs for ${preset}, got ${w.aliveCount}`);
        assert.ok(w.instances.length >= 1, `expected at least 1 Flurry instance for ${preset}`);
        for (const inst of w.instances) {
            for (const p of inst.particles) {
                if (!p.alive) continue;
                assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
                assert.ok(p.r >= 0 && p.r <= 1 && p.g >= 0 && p.g <= 1 && p.b >= 0 && p.b <= 1);
            }
        }
    }
});

test('SkyKitchenLogic: 1990 purist cast, ping-pong wing cadence, toast pop, and diagonal recycling', () => {
    assert.deepEqual([...SkyKitchenLogic.WING_SEQ], [0, 1, 2, 3, 2, 1]);
    const purist = new SkyKitchenLogic.World({ seed: 7, width: 1280, height: 800, config: { cast: 'toasters', count: 20 } });
    assert.ok(purist.flyers.every(f => f.kind === 'toaster' || f.kind === 'toast'));

    const toastersOnly = new SkyKitchenLogic.World({ seed: 7, width: 1280, height: 800, config: { cast: 'toasters-only', count: 20 } });
    assert.ok(toastersOnly.flyers.length >= 15 && toastersOnly.flyers.every(f => f.kind === 'toaster'));

    const kitchen = new SkyKitchenLogic.World({ seed: 7, width: 1280, height: 800, config: { cast: 'kitchen', count: 28, toastDarkness: 0.9 } });
    const topToaster = [...kitchen.flyers].reverse().find(f => f.kind === 'toaster');
    assert.ok(topToaster, 'expected at least one toaster in kitchen cast');
    const before = kitchen.flyers.length;
    assert.equal(kitchen.popToastAt(topToaster.x, topToaster.y), 'pop');
    assert.equal(kitchen.flyers.length, before + 1);
    for (let i = 0; i < 180; i++) kitchen.step(1 / 30);
    assert.ok(kitchen.flyers.length >= 20);
});

test('FringeLogic: Your Base docking, pushable asteroids, Enemy Base, 5-system Damage Control, and records', () => {
    const w = new FringeLogic.World({ seed: 7, config: { difficulty: 'normal' } });
    assert.ok(w.ship && w.ship.alive);
    assert.ok(w.homeBase && w.enemyBase, 'expected both Your Base and Enemy Base');
    assert.ok(w.asteroids.length >= 6, 'expected pushable cratered asteroids');
    assert.ok(w.enemies.length >= 5, 'expected initial Bestiary wave');

    // Shooting an asteroid accelerates it (Galactic Ordinance 729.881-ZT13)
    const ast = w.asteroids[0];
    const vx0 = ast.vx;
    w.bullets.push({ x: ast.x, y: ast.y, vx: 600, vy: 0, angle: 0, dmg: 1, tier: 1, radius: 4, age: 0, life: 1 });
    w.step(FringeLogic.STEP_DT);
    assert.ok(ast.vx > vx0, 'shooting an asteroid should accelerate it');

    // Damage lowers condition and damages Damage Control subsystems; Repair Yummy restores them
    w.ship.invuln = 0;
    w.ship.x = w.homeBase.x + 600;
    w.ship.y = w.homeBase.y;
    const cond0 = w.ship.condition;
    w._damageShip(38);
    assert.ok(w.ship.condition < cond0, 'damage should reduce ship condition');
    w.ship.systems.engines = 45;
    w.ship.systems.turnJets = 50;
    w.ship.systems.guns = 55;
    w.ship.systems.scanner = 60;
    w.ship.systems.radar = 40;
    w._collectPod({ kind: 'repair', x: w.ship.x, y: w.ship.y });
    assert.equal(w.ship.systems.engines, 100);
    assert.equal(w.ship.systems.turnJets, 100);
    assert.equal(w.ship.systems.guns, 100);
    assert.equal(w.ship.systems.scanner, 100);
    assert.equal(w.ship.systems.radar, 100);

    // Docking over Your Base refuels and repairs condition
    w.ship.x = w.homeBase.x;
    w.ship.y = w.homeBase.y;
    w.ship.vx = 0; w.ship.vy = 0;
    w.ship.fuel = 40;
    w.ship.condition = 60;
    for (let i = 0; i < 30; i++) w.step(FringeLogic.STEP_DT);
    assert.equal(w.ship.docked, true);
    assert.ok(w.ship.fuel > 40, 'docking over Your Base should refuel');
    assert.ok(w.ship.condition > 60, 'docking over Your Base should repair condition');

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
