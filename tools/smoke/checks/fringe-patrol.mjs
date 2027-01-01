import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['Fringe Patrol autopilot, mouse follow, 1991 Bestiary & classic sidebar HUD', async () => {
        if (!await stageWith('fringe-patrol', { configVersion: 1 }, '&seed=7')) return record('did not boot');
        if (!await waitFor(() => evaluate('WP.stage.manager?.world?.enemies.length >= 4'), 4000)) return record('no aliens spawned');

        const desktopRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            if (m.world.manual) return 'started in manual instead of autopilot';
            const cx = innerWidth / 2, cy = innerHeight / 2;
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: cx + 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!m.world.manual || !m.world.manualInput.fire || !(m.world.manualInput.x > 0.5)) return 'mouse click did not take over and fire';
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: cx + 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!m.pointerSteer.active || m.touchPoint !== null) return 'mouse release dropped follow-the-mouse or showed touch reticle';
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            return m.world.manual ? 'Escape did not return to autopilot' : '';
        })()`);
        if (desktopRes) return record(desktopRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 12'), 3000);
        await shoot('fringe-patrol-autopilot');

        // Stage a rich 1991 Lunatic Fringe showcase frame with sidebar HUD, Your Base, Enemy Base,
        // asteroids, all 5 Bestiary aliens, and glossy Yummies in view for visual verification.
        await evaluate(`(() => {
            const m = WP.stage.manager;
            m.config = { ...m.config, hud: 'full' };
            m.world.config.hud = 'full';
            const w = m.world;
            const cx = w.homeBase.x + 120, cy = w.homeBase.y + 40;
            w.ship.x = cx; w.ship.y = cy; w.ship.vx = 0; w.ship.vy = 0; w.ship.angle = -0.35;
            w.ship.thrusting = true; w.ship.shotTier = 2; w.ship.turboTimer = 5;
            w.camX = cx; w.camY = cy;
            w.enemyBase = { x: cx + 240, y: cy - 135, radius: 56, hp: 18, maxHp: 24, angle: 0.4, spawnCd: 5, hitFlash: 0 };
            w.enemies.length = 0;
            const showcase = [
                ['multiblaster', -160, -135],
                ['puffer', 100, -160],
                ['hammerhead', -220, 75],
                ['slicer', 175, 110],
                ['sludger', -50, 175],
            ];
            for (const [kind, dx, dy] of showcase) w._spawnEnemy(kind, cx + dx, cy + dy);
            w.asteroids.length = 0;
            w.asteroids.push(
                { x: cx - 260, y: cy - 30, vx: 0, vy: 0, radius: 34, angle: 0.4, spin: 0.3, big: true, craters: [{ dx: -10, dy: -6, r: 8 }, { dx: 9, dy: 8, r: 6 }] },
                { x: cx + 255, y: cy + 15, vx: 0, vy: 0, radius: 17, angle: 1.1, spin: -0.5, big: false, craters: [{ dx: -4, dy: 2, r: 4 }] }
            );
            w.pods.length = 0;
            w.pods.push(
                { kind: 'parts', x: cx - 70, y: cy - 60, vx: 0, vy: 0, age: 0, life: 18 },
                { kind: 'fuel', x: cx - 20, y: cy - 85, vx: 0, vy: 0, age: 0, life: 18 },
                { kind: 'repair', x: cx + 35, y: cy - 75, vx: 0, vy: 0, age: 0, life: 18 },
                { kind: 'shield', x: cx + 90, y: cy + 50, vx: 0, vy: 0, age: 0, life: 18 },
                { kind: 'double', x: cx - 105, y: cy + 75, vx: 0, vy: 0, age: 0, life: 18 }
            );
            w.bullets.length = 0;
            w.bullets.push(
                { x: cx + 52, y: cy - 19, vx: 500, vy: -180, angle: -0.35, dmg: 2, tier: 2, radius: 5, age: 0, life: 1 },
                { x: cx + 92, y: cy - 34, vx: 500, vy: -180, angle: -0.35, dmg: 2, tier: 2, radius: 5, age: 0, life: 1 }
            );
            m._draw();
        })()`);
        await shoot('fringe-patrol-showcase');
        return true;
    }],
    ['Fringe Patrol phone/tablet clean autopilot and continuous held-finger steering', async () => {
        if (!await stageWith('fringe-patrol', { configVersion: 1 }, '&seed=7&host=android')) return record('did not boot on android');
        const touchRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            if (document.documentElement.style.touchAction !== 'none') return 'touch-action: none not set';
            const root = document.getElementById('fringe-touch');
            if (!root || !root.hidden || root.style.display !== 'none') return 'touch buttons should be hidden in autopilot';
            const cx = innerWidth / 2, cy = innerHeight / 2;
            // Tap takeover brings up controls
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: cx + 90, clientY: cy, bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: cx + 90, clientY: cy, bubbles: true }));
            if (!m.world.manual || root.hidden || root.style.display !== 'flex') return 'tap takeover did not show touch controls';
            // Held finger steers continuously & auto-fires while second thumb holds Turbo
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 10, pointerType: 'touch', clientX: cx + 140, clientY: cy, bubbles: true }));
            m.touchUi.turboBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, pointerType: 'touch', bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 10, pointerType: 'touch', clientX: cx, clientY: cy - 140, bubbles: true }));
            m._pushInputToWorld();
            if (!(m.world.manualInput.y < -0.5 && m.world.manualInput.fire && m.world.manualInput.turbo)) return 'held finger did not steer + auto-fire while turbo held';
            m.touchUi.turboBtn.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, pointerType: 'touch', bubbles: true }));
            return '';
        })()`);
        if (touchRes) return record(touchRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 10'), 3000);
        await shoot('fringe-patrol-touch');
        const autoRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 10, pointerType: 'touch', bubbles: true }));
            m.touchUi.autoBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 12, pointerType: 'touch', bubbles: true }));
            return (m.world.manual || !m.touchUi.root.hidden) ? 'Auto button did not hide controls' : '';
        })()`);
        if (autoRes) return record(autoRes);
        return true;
    }],
];
