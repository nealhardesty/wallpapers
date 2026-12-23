// Lantern Festival (task 8.9): the first frame already has lanterns in
// the sky; a tap releases one from the shore under the pointer; and
// however many taps come, the pool never grows past its cap.
import { sleep } from '../../chrome.mjs';
import { WEB, cdp, record, evaluate, waitFor, mouse } from '../harness.mjs';

export default [['a full sky at once; a tap releases one under it; the pool keeps its cap', async () => {
    await cdp.send('Page.navigate', { url: `${WEB}/stage.html?w=lanterns&seed=7` });
    await waitFor(() => evaluate('WP.stage?.ready === true'));
    const first = await evaluate(`(m => ({ frames: WP.host.frames.count, sky: m.pool.filter(l => l.alive && l.age > 0 && m.place(l).y < m.horizon).length }))(WP.stage.manager)`);
    // Seeded before the first frame: automatic releases take seconds.
    if (first.frames > 5 || first.sky < 15) record(`first frame (${first.frames}): only ${first.sky} lanterns in the sky`);
    const shore = await evaluate('WP.stage.manager.shore');
    const ages = await evaluate('WP.stage.manager.pool.map(l => l.alive ? l.age : -1)');
    await mouse('mousePressed', 333, shore + 12);
    await mouse('mouseReleased', 333, shore + 12);
    await sleep(300);
    const tapped = await evaluate(`(m => m.pool.filter(l => l.alive && l.age < 0.6).map(l => m.place(l)))(WP.stage.manager)`);
    if (!tapped.some(p => Math.abs(p.x - 333) < 12 && p.water >= shore - 2)) record(`no lantern from the shore under the tap: ${JSON.stringify(tapped.map(p => [Math.round(p.x), Math.round(p.water)]))}, ${ages.length} in the pool`);
    const cap = await evaluate('WP.stage.manager.pool.length');
    let most = 0;
    for (let i = 0; i < 200; i++) {
        const x = 40 + (i * 37) % 1200;
        await mouse('mousePressed', x, shore + 20);
        await mouse('mouseReleased', x, shore + 20);
        if (i % 10 === 0) {
            const { size, alive } = await evaluate('({ size: WP.stage.manager.pool.length, alive: WP.stage.manager.alive() })');
            most = Math.max(most, size);
            if (alive > size) record(`${alive} lanterns alive in a pool of ${size}`);
        }
    }
    if (most !== cap) record(`the pool grew from ${cap} to ${most} under 200 taps`);
    if (await evaluate('WP.stage.manager.alive()') !== cap) record('200 taps didn\'t fill the pool');
    console.log(`    lanterns: ${first.sky} in the sky on frame ${first.frames}; pool ${cap}, at most ${most} after 200 taps`);
    return true;
}]];
