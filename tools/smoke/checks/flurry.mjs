import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['Flurry blooms on frame 1 and cycles presets cleanly', async () => {
        if (!await stageWith('flurry', { configVersion: 2 }, '&seed=7')) return record('did not boot');
        if (!await waitFor(() => evaluate('WP.stage.manager?.world?.aliveCount > 80'), 4000)) return record('no smoke puffs alive');
        await waitFor(() => evaluate('WP.host.frames.count >= 12'), 3000);
        await shoot('flurry-classic');

        const nextRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.nextPreset();
            m.nextPreset();
            m.nextPreset(); // Fire preset
            m.burstKey();
            return m.config.preset === 'fire' ? '' : 'preset did not cycle to fire: ' + m.config.preset;
        })()`);
        if (nextRes) return record(nextRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 24'), 3000);
        await shoot('flurry-fire');
        return true;
    }],
];
