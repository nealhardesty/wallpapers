import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [
    ['Sky Kitchen renders breakfast fleet, pops toast on tap, and toggles purist mode', async () => {
        if (!await stageWith('sky-kitchen', { configVersion: 2 }, '&seed=7')) return record('did not boot');
        if (!await waitFor(() => evaluate('WP.stage.manager?.world?.flyers.length >= 10'), 4000)) return record('flock empty');
        await waitFor(() => evaluate('WP.host.frames.count >= 10'), 3000);
        await shoot('sky-kitchen-fleet');

        const res = await evaluate(`(() => {
            const m = WP.stage.manager;
            const t = m.world.flyers.find(f => f.kind === 'toaster');
            if (!t) return 'no toaster found';
            const pop = m.world.popToastAt(t.x, t.y);
            if (pop !== 'pop') return 'tapping toaster did not pop toast: ' + pop;
            if (!m.world.flyers.every(f => f.kind === 'toaster' || f.kind === 'toast')) return 'default classic cast had non-toaster flyers';
            m.nextCast(); // Toasters only (no toast)
            if (m.config.cast !== 'toasters-only') return 'cast did not cycle to toasters-only';
            if (!m.world.flyers.every(f => f.kind === 'toaster')) return 'toasters-only cast had non-toaster flyers';
            m.nextCast(); // Sky Kitchen expanded cast
            if (m.config.cast !== 'kitchen') return 'cast did not cycle to kitchen';
            m.cycleDarkness();
            return '';
        })()`);
        if (res) return record(res);
        await waitFor(() => evaluate('WP.host.frames.count >= 18'), 3000);
        await shoot('sky-kitchen-purist');
        return true;
    }],
];
