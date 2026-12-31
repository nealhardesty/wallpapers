import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['Starship Patrol renders encounters, sensor scan, bridge bezel and warp jump', async () => {
        if (!await stageWith('starship-patrol', { configVersion: 1 }, '&seed=7')) return record('did not boot');
        if (!await waitFor(() => evaluate('WP.host.frames.count >= 10'), 4000)) return record('did not draw');
        const res = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.cycleViewscreen(); // bridge bezel
            m.scanKey();
            return m.world.scans.length === 1 && m.config.viewscreen === 'bridge' ? '' : 'scan or viewscreen failed';
        })()`);
        if (res) return record(res);
        await waitFor(() => evaluate('WP.host.frames.count >= 16'), 3000);
        await shoot('starship-patrol-bridge');

        const warpRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.nextEncounterKey();
            for (let i = 0; i < 90; i++) m.world.step(1 / 30);
            return m.world.currentScene().id === 'buoy' ? '' : 'did not warp to buoy: ' + m.world.currentScene().id;
        })()`);
        if (warpRes) return record(warpRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 22'), 3000);
        await shoot('starship-patrol-buoy');
        return true;
    }],
];
