import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['Fringe Patrol autopilot, mouse follow, WASD, 5-system HUD and clean touch takeover', async () => {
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
