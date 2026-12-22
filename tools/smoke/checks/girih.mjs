// 8.2: one full repaint per morph step, none while a pattern holds. On
// Low there's no sheen, so a hold sends no frames at all.
import { sleep } from '../../chrome.mjs';
import { WEB, record, stageAt, counts } from '../harness.mjs';

export default [['one repaint per morph step, none while holding', async () => {
    await stageAt(`${WEB}/stage.html?w=girih&tier=low&seed=7`, { 'wp:girih': { configVersion: 1, holdSeconds: 3, morphSeconds: 2 } });
    await sleep(1000);
    const a = await counts('({ ...m.stats, state: m.state.name })');
    await sleep(1000);
    const b = await counts('({ ...m.stats, state: m.state.name })');
    if (b.frames !== a.frames || b.redraws !== 1) record(`holding: ${b.frames - a.frames} frames, ${b.redraws} repaints (want 0 frames, 1 repaint)`);
    await sleep(3400);   // the morph runs from 3 s to 5 s
    const c = await counts('({ ...m.stats, state: m.state.name })');
    const frames = c.frames - b.frames, redraws = c.redraws - b.redraws;
    if (redraws < 10 || Math.abs(frames - redraws) > 2) record(`morph: ${redraws} repaints in ${frames} frames (want one each)`);
    await sleep(1000);
    const d = await counts('m.stats');
    if (c.state !== 'hold' || d.frames !== c.frames) record(`after the morph: ${c.state}, ${d.frames - c.frames} frames while holding`);
    return true;
}]];
