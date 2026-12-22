// Murmuration (task 8.8): the pointer is the falcon. Sweep it through
// the middle of the flock: the flock splits into separate clouds and a
// wave of alarm runs through it.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, mouse } from '../harness.mjs';

export default [['a pointer falcon splits the flock', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=murmuration&seed=7` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    await sleep(1500);
    const stats = 'WP.stage.manager.evening.flock.stats(null, WP.stage.manager.evening.unit * 2.5)';
    const before = await evaluate(stats);
    let largest = 1, clouds = 0, alarmed = 0;
    // Across and back, through the middle of the flock.
    for (let i = 0; i < 96; i++) {
        const t = i <= 40 ? i / 40 : i <= 80 ? 1 - (i - 40) / 40 : 0;
        // Aimed at where the flock is now: it doesn't wait.
        const c = i <= 80 ? await evaluate('WP.stage.manager.evening.flock.stats()') : null;
        if (c) await mouse('mouseMoved', c.x - 320 + 640 * t, c.y - 120 + 240 * t + (i > 40 ? 30 : 0));
        await sleep(30);
        if (i % 4) continue;
        const now = await evaluate(stats);
        largest = Math.min(largest, now.largest);
        clouds = Math.max(clouds, now.clouds);
        alarmed = Math.max(alarmed, now.alarmed);
    }
    if (before.clouds !== 1 || before.largest < 0.9) record(`flock already apart before the falcon: ${before.clouds} clouds, largest ${before.largest.toFixed(2)}`);
    if (clouds < 2 || largest > 0.9) record(`the falcon didn't split the flock: ${clouds} clouds, largest ${largest.toFixed(2)}`);
    if (alarmed < 200) record(`only ${alarmed} birds alarmed`);
    console.log(`    falcon: ${before.clouds} cloud → ${clouds}, largest ${before.largest.toFixed(2)} → ${largest.toFixed(2)}, ${alarmed} of ${before.flying} birds alarmed`);
    return true;
}]];
