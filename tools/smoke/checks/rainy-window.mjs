// 8.10: the layers are built once per resize; a finger's line fogs over
// within a minute; lit windows follow the hour.
import { sleep } from '../../chrome.mjs';
import { WEB, record, evaluate, bootWith, dragLine } from '../harness.mjs';

export default [['layers built once; a finger\'s line fogs over in a minute; lights follow the hour', async () => {
    await bootWith(`${WEB}/stage.html?w=rainy-window`);
    const pane = 'WP.stage.manager';
    await evaluate(`${pane}.patchWindow(${pane}.city.windows[0])`);
    const frames = await evaluate('WP.host.frames.count');
    await sleep(1200);
    const [builds, later, patches] = await evaluate(`[${pane}.builds, WP.host.frames.count, ${pane}.patches]`);
    if (builds !== 1 || later <= frames || !patches) record(`${builds} layer builds over ${later - frames} frames and ${patches} window repaints (want 1, some, some)`);
    const line = Array.from({ length: 25 }, (_, i) => [200 + i * 30, 380 + Math.round(10 * Math.sin(i / 3))]);
    await dragLine(line);
    await sleep(100);
    const along = `(${JSON.stringify(line)}).reduce((a, [x, y]) => a + ${pane}.clearness(x, y), 0) / ${line.length}`;
    const drawnClear = await evaluate(along);
    const fogged = await evaluate(`(${pane}.advanceFog(60), ${along})`);
    if (drawnClear < 0.6) record(`a dragged line only cleared the fog to ${drawnClear.toFixed(2)}`);
    if (fogged > 0.06) record(`a minute later the line is still ${fogged.toFixed(2)} clear`);
    const lit = {};
    for (const hour of ['22', '03']) {
        await bootWith(`${WEB}/stage.html?w=rainy-window&seed=3&date=2026-10-22T${hour}:00`);
        lit[hour] = await evaluate(`${pane}.litCount()`);
    }
    if (!(lit['22'] > lit['03'] * 3)) record(`lit windows at 22:00 ${lit['22']}, at 03:00 ${lit['03']}`);
    return true;
}]];
