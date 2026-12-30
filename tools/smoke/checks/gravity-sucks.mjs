import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['autopilot, WASD takeover, asteroid shield, cosmic events and black-hole collapse', async () => {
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

        // Escape returns cleanly to autopilot
        const escCheck = await evaluate(`(() => {
            document.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            return WP.stage.manager.world.manual ? 'Escape did not return to autopilot' : '';
        })()`);
        if (escCheck) return record(escCheck);

        // Trigger black hole collapse showcase and capture frame
        const bhCheck = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.triggerCollapseKey();
            if (!m.world.collapse) return 'black hole collapse did not start';
            for (let i = 0; i < 120; i++) m.world.step();
            return m.world.planets.some(p => p.stage === 6) ? '' : 'no black hole planet present';
        })()`);
        if (bhCheck) return record(bhCheck);
        await waitFor(() => evaluate('WP.host.frames.count >= 20'), 3000);
        await shoot('gravity-sucks-collapse');
        return true;
    }],
    ['phone/tablet on-screen Take Over, Shield and Boost controls', async () => {
        if (!await stageWith('gravity-sucks', { configVersion: 1 }, '&seed=7&host=android')) return record('did not boot on android');
        const touchRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            const root = document.getElementById('gravity-touch');
            if (!root) return 'missing on-screen touch controls on android';
            const { takeOverBtn, shieldBtn, boostBtn, autoBtn } = m.touchUi;
            if (takeOverBtn.hidden || !shieldBtn.hidden || !boostBtn.hidden) return 'wrong initial button visibility';
            m.world._setMass(m.world.getPlayer(), 1500);
            takeOverBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, bubbles: true }));
            if (!m.world.manual || !takeOverBtn.hidden || shieldBtn.hidden || boostBtn.hidden || autoBtn.hidden) {
                return 'Take Over button did not expand Shield/Boost/Auto buttons';
            }
            shieldBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, bubbles: true }));
            if (!m.world.getPlayer().ring) return 'Shield button did not deploy asteroid shield';
            return '';
        })()`);
        if (touchRes) return record(touchRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 8'), 3000);
        await shoot('gravity-sucks-touch');
        const autoRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.touchUi.autoBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, bubbles: true }));
            return m.world.manual ? 'Auto button did not release manual mode' : '';
        })()`);
        if (autoRes) return record(autoRes);
        return true;
    }],
];
