import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['Fuzzball Alert multiplies, splits on pet, and beams out cleanly', async () => {
        if (!await stageWith('fuzzball-alert', { configVersion: 1 }, '&seed=7')) return record('did not boot');
        if (!await waitFor(() => evaluate('WP.stage.manager?.world?.balls.length >= 10'), 4000)) return record('no fuzzballs spawned');
        const res = await evaluate(`(() => {
            const m = WP.stage.manager;
            const before = m.world.balls.length;
            const b = m.world.balls[0];
            if (m.world.petAt(b.x, b.y) !== 'split') return 'petting fuzzball did not split';
            if (m.world.balls.length !== before + 1) return 'ball count did not increment';
            m.ventKey();
            return '';
        })()`);
        if (res) return record(res);
        await waitFor(() => evaluate('WP.host.frames.count >= 14'), 3000);
        await shoot('fuzzball-alert-pile');

        const beamRes = await evaluate(`(() => {
            const m = WP.stage.manager;
            m.beamKey();
            for (let i = 0; i < 65; i++) m.world.step(1 / 30);
            return m.world.phase === 'beaming' ? '' : 'expected beaming phase, got ' + m.world.phase;
        })()`);
        if (beamRes) return record(beamRes);
        await waitFor(() => evaluate('WP.host.frames.count >= 20'), 3000);
        await shoot('fuzzball-alert-beam');
        return true;
    }],
];
