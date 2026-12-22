import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sleep } from '../../chrome.mjs';
import { SHOTS, cdp, record, evaluate, DRAWN, AVERAGE, stageWith } from '../harness.mjs';

export default [
    ['every palette renders, each its own colours', async () => {
        // The panel's options; the unit tests hold them to the palettes
        const palettes = await evaluate('Object.keys(SYNTHWAVE_PALETTES)');
        const seen = new Map();
        for (const palette of palettes) {
            if (!await stageWith('synthwave', { configVersion: 1, palette }, '&seed=7')) return record(`${palette}: not ready`);
            await sleep(600);
            if (await evaluate(DRAWN) < 30) record(`${palette}: barely drawn`);
            const average = JSON.stringify(await evaluate(AVERAGE));
            if (seen.has(average)) record(`${palette} looks just like ${seen.get(average)}`);
            seen.set(average, palette);
            const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(join(SHOTS, `synthwave-${palette}.png`), Buffer.from(data, 'base64'));
        }
        return seen.size === palettes.length;
    }],
    ['the grid covers the same ground per second at 20 fps as at full rate', async () => {
        const rates = {};
        for (const tier of ['low', 'high']) {
            await stageWith('synthwave', null, `&tier=${tier}`);
            await sleep(400);
            const at = () => evaluate('({ d: WP.stage.manager.distance, t: performance.now(), n: WP.host.frames.count })');
            const a = await at();
            await sleep(2500);
            const b = await at();
            rates[tier] = { speed: (b.d - a.d) / ((b.t - a.t) / 1000), fps: (b.n - a.n) / ((b.t - a.t) / 1000) };
        }
        const expected = await evaluate('SynthwaveGrid.SPEED');
        for (const [tier, { speed, fps }] of Object.entries(rates)) {
            if (Math.abs(speed / expected - 1) > 0.08) record(`${tier}: ${speed.toFixed(2)} units/s at ${fps.toFixed(0)} fps; expected ${expected}`);
        }
        if (rates.low.fps > 24) record(`Low ran at ${rates.low.fps.toFixed(0)} fps, so the comparison proves nothing`);
        console.log(`      ${Object.entries(rates).map(([t, r]) => `${t}: ${r.speed.toFixed(3)} units/s at ${r.fps.toFixed(0)} fps`).join(', ')}`);
        return true;
    }],
];
