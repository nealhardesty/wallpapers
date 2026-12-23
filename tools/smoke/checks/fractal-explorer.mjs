import { record, evaluate, waitFor, stageWith, shoot } from '../harness.mjs';

export default [['continuous zoom across nested spirals and live map and palette changes', async () => {
    if (!await stageWith('fractal-explorer', { configVersion: 1, seconds: 30, depth: 6 }, '&tier=low&hud=1&host=android')) return record('no boot');
    if (!await waitFor(() => evaluate('WP.stage.manager.zoom > 0'), 3000)) return record('no motion');
    await evaluate(`(() => {
            const m = WP.stage.manager;
            m.level = 5;
            m.zoom = 0;
            m.prepare();
        })()`);
    if (!await waitFor(() => evaluate('!!WP.stage.manager.next'), 20000)) return record('next tile missing');
    const result = await evaluate(`(() => {
            const m = WP.stage.manager;
            const nested = m.next;
            m.applySettings({ ...m.config, seconds: 2 });
            m.zoom = 0.99;
            m.draw(0.1);
            if (m.level !== 6 || m.current !== nested || m.zoom >= 0.1) return 'camera reset';
            const old = m.current;
            m.applySettings({ ...m.config, fractal: 'rabbit', palette: 'custom' });
            return m.current === old ? 'stale tile' : '';
        })()`);
    if (result) record(result);
    if (!await stageWith('fractal-explorer', { configVersion: 1, seconds: 30 }, '&tier=high')) return record('no high tier');
    if (!await waitFor(() => evaluate('WP.stage.manager.current.width >= 1280'), 15000)) return record('no fine detail');
    await shoot('fractal-explorer-detail');
    return !result;
}]];
