import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['autopilot, WASD takeover, asteroid shield, cosmic postcard, high-stage art and collapse', async () => {
        if (!await stageWith('gravity-sucks', { configVersion: 1 }, '&seed=7')) return record('did not boot');
        if (!await waitFor(() => evaluate('WP.stage.manager?.world?.planets.length >= 24'), 5000)) return record('universe empty');

        // Intentional WASD takeover engages manual mode, expands adaptive HUD, and deploys asteroid shield
        const manualCheck = await evaluate(`(() => {
            const m = WP.stage.manager;
            if (m.world.manual) return 'started in manual instead of autopilot';
            m.world._setMass(m.world.getPlayer(), 1200);
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
            if (!m.world.manual) return 'WASD did not engage manual mode';
            m.ringKey();
            if (!m.world.getPlayer().ring) return 'asteroid shield did not activate';
            m.world.triggerCosmicEvent('comet');
            return '';
        })()`);
        if (manualCheck) return record(manualCheck);
        await waitFor(() => evaluate('WP.host.frames.count >= 12'), 3000);
        await shoot('gravity-sucks-manual');

        // Showcase high-detail Giant (ringed), Star, and Neutron Star sprites side by side
        const stageCheck = await evaluate(`(() => {
            const m = WP.stage.manager;
            const w = m.world;
            const p = w.getPlayer();
            w._setMass(p, 160000); // Neutron star
            p.pulsarMix = 1;
            p.ring = null;
            const rivals = w.planets.filter(o => !o.isPlayer);
            if (rivals.length >= 3) {
                w._setMass(rivals[0], 24000); // Ringed Giant
                rivals[0].surface = 1; rivals[0].palette = 4;
                rivals[0].x = GravityLogic.wrap(p.x - 1050, w.size);
                rivals[0].y = GravityLogic.wrap(p.y - 120, w.size);
                rivals[0].vx = rivals[0].vy = 0;

                w._setMass(rivals[1], 80000); // Plasma Star
                rivals[1].palette = 4;
                rivals[1].x = GravityLogic.wrap(p.x + 1100, w.size);
                rivals[1].y = GravityLogic.wrap(p.y - 80, w.size);
                rivals[1].vx = rivals[1].vy = 0;

                w._setMass(rivals[2], 18000); // Ringed Ice Giant
                rivals[2].surface = 0; rivals[2].palette = 0;
                rivals[2].x = GravityLogic.wrap(p.x + 120, w.size);
                rivals[2].y = GravityLogic.wrap(p.y + 820, w.size);
                rivals[2].vx = rivals[2].vy = 0;
            }
            w.camX = p.x; w.camY = p.y;
            m.renderer.prevCamX = null;
            return '';
        })()`);
        if (stageCheck) return record(stageCheck);
        await waitFor(() => evaluate('WP.host.frames.count >= 20'), 3000);
        await shoot('gravity-sucks-stages');

        // Elimination hoopla + downtime + Cosmic Mail Postcard
        const postcardCheck = await evaluate(`(() => {
            const m = WP.stage.manager;
            const w = m.world;
            const p = w.getPlayer();
            const killer = w.planets.find(o => !o.isPlayer);
            w._setMass(p, 1800);
            w._setMass(killer, 24000);
            p.protect = 0; killer.protect = 0;
            p.eaten = 4;
            w._consumePlanet(killer, p, 1.2);
            w._maintainPopulation(1.2);
            if (!w.playerRespawn || !w.deathCard) return 'elimination postcard did not appear';
            if (w.getPlayer() !== null) return 'player respawned immediately instead of waiting';
            // Advance 0.35 s so postcard is fully popped in
            for (let i = 0; i < 22; i++) w.step();
            return '';
        })()`);
        if (postcardCheck) return record(postcardCheck);
        await waitFor(() => evaluate('WP.host.frames.count >= 28'), 3000);
        await shoot('gravity-sucks-postcard');

        // Escape returns cleanly to autopilot + mouse follow-the-cursor (click-drag-release + hover) + trigger black hole collapse
        const bhCheck = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.world.respawnNow();
            document.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            if (m.world.manual) return 'Escape did not return to autopilot';

            // Verify follow-the-mouse: left-click boosts & takes over, drag doesn't show touch reticle,
            // mouse-up keeps pointerSteer.active so follow-the-mouse continues seamlessly on hover.
            const cx = innerWidth / 2, cy = innerHeight / 2;
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: cx + 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!m.world.manual || !m.world.manualInput.boost || !(m.world.manualInput.x > 0.5)) return 'mouse click did not take over and boost';
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: cx, clientY: cy + 140, bubbles: true }));
            m._pushInputToWorld();
            if (m.touchPoint !== null) return 'mouse drag unexpectedly showed touch reticle';
            if (!(m.world.manualInput.y > 0.5 && m.world.manualInput.boost)) return 'mouse drag did not steer while boosting';
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: cx, clientY: cy + 140, bubbles: true }));
            m._pushInputToWorld();
            if (m.world.manualInput.boost) return 'mouse up did not release boost';
            if (!m.pointerSteer.active || !(m.world.manualInput.y > 0.5)) return 'mouse up dropped follow-the-mouse steering';
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: 0, clientX: cx - 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!(m.world.manualInput.x < -0.5) || m.touchPoint !== null) return 'mouse hover did not steer smoothly';
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

            // On non-Android web (iPad/tablet browser), touching inside a 72 px corner does NOT hijack corner-hold,
            // while pressing down anywhere else in autopilot takes over immediately and steers continuously while held.
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 20, pointerType: 'touch', clientX: 20, clientY: 20, bubbles: true }));
            if (m.world.manual) return 'corner hold press unexpectedly engaged manual mode';
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 20, pointerType: 'touch', clientX: 20, clientY: 20, bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 21, pointerType: 'touch', clientX: cx + 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!m.world.manual || m.steerPointerId !== 21 || !(m.world.manualInput.x > 0.5)) return 'web finger-down in autopilot did not take over immediately';
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 21, pointerType: 'touch', clientX: cx, clientY: cy - 140, bubbles: true }));
            m._pushInputToWorld();
            if (!(m.world.manualInput.y < -0.5)) return 'web held-finger drag did not steer continuously';
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 21, pointerType: 'touch', clientX: cx, clientY: cy - 140, bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

            m.triggerCollapseKey();
            if (!m.world.collapse) return 'black hole collapse did not start';
            for (let i = 0; i < 120; i++) m.world.step();
            return m.world.planets.some(p => p.stage === 6) ? '' : 'no black hole planet present';
        })()`);
        if (bhCheck) return record(bhCheck);
        await waitFor(() => evaluate('WP.host.frames.count >= 36'), 3000);
        await shoot('gravity-sucks-collapse');
        return true;
    }],
    ['phone/tablet clean autopilot, tap/drag takeover, Shield, Boost and continuous held-finger steering', async () => {
        if (!await stageWith('gravity-sucks', { configVersion: 1 }, '&seed=7&host=android')) return record('did not boot on android');
        const touchRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            if (document.documentElement.style.touchAction !== 'none') return 'touch-action: none not set on documentElement';
            const root = document.getElementById('gravity-touch');
            if (!root) return 'missing on-screen touch controls container on android';
            const { shieldBtn, boostBtn, autoBtn } = m.touchUi;
            if (!root.hidden || root.style.display !== 'none' || !shieldBtn.hidden || !boostBtn.hidden || !autoBtn.hidden) {
                return 'touch controls should be hidden in autopilot (zero cruft)';
            }
            m.world._setMass(m.world.getPlayer(), 1500);

            // Drag directly from autopilot (vertical drag, not a horizontal Android launcher swipe) takes over and locks steerPointerId
            const cx = innerWidth / 2, cy = innerHeight / 2;
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, pointerType: 'touch', clientX: cx, clientY: cy - 100, bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9, pointerType: 'touch', clientX: cx, clientY: cy - 140, bubbles: true }));
            m._pushInputToWorld();
            if (!m.world.manual || m.steerPointerId !== 9 || !(m.world.manualInput.y < -0.5)) return 'drag takeover from autopilot did not lock steerPointerId';
            if (root.hidden || root.style.display !== 'flex') return 'touch controls did not appear after drag takeover';
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, pointerType: 'touch', clientX: cx, clientY: cy - 140, bubbles: true }));
            autoBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 8, pointerType: 'touch', bubbles: true }));
            if (m.world.manual || !root.hidden || root.style.display !== 'none') return 'Auto button did not return to clean autopilot';

            // Tap directly from autopilot takes over and reveals Shield/Boost/Auto buttons
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: cx + 100, clientY: cy, bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, pointerType: 'touch', clientX: cx + 100, clientY: cy, bubbles: true }));
            if (!m.world.manual || root.hidden || shieldBtn.hidden || boostBtn.hidden || autoBtn.hidden) {
                return 'tap takeover did not engage manual and show Shield/Boost/Auto buttons';
            }
            // Held finger steers continuously across directions while a second thumb presses Boost & Shield
            document.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 10, pointerType: 'touch', clientX: cx + 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!(m.world.manualInput.x > 0.5 && Math.abs(m.world.manualInput.y) < 0.2)) return 'initial finger-down did not steer right';

            boostBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, pointerType: 'touch', bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 10, pointerType: 'touch', clientX: cx, clientY: cy + 140, bubbles: true }));
            m._pushInputToWorld();
            if (!(m.world.manualInput.y > 0.5 && m.world.manualInput.boost)) return 'held finger did not steer down while boosting';

            boostBtn.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, pointerType: 'touch', bubbles: true }));
            document.dispatchEvent(new PointerEvent('pointermove', { pointerId: 10, pointerType: 'touch', clientX: cx - 140, clientY: cy, bubbles: true }));
            m._pushInputToWorld();
            if (!(m.world.manualInput.x < -0.5 && !m.world.manualInput.boost)) return 'held finger lost steering after Boost thumb lifted';

            shieldBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 12, pointerType: 'touch', bubbles: true }));
            if (!m.world.getPlayer().ring) return 'Shield button did not deploy asteroid shield';
            return '';
        })()`);
        if (touchRes) return record(touchRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 8'), 3000);
        await shoot('gravity-sucks-touch');
        const autoRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 10, pointerType: 'touch', bubbles: true }));
            if (m.steerPointerId !== null || m.touchPoint !== null) return 'lifting finger did not clear steerPointerId';
            m.touchUi.autoBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, pointerType: 'touch', bubbles: true }));
            return (m.world.manual || !m.touchUi.root.hidden) ? 'Auto button did not release manual mode and hide controls' : '';
        })()`);
        if (autoRes) return record(autoRes);
        return true;
    }],
];
