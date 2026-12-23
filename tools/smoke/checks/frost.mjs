// Frost on the Glass: frost on frame one, and it keeps creeping in;
// with no snow it paces itself at ten frames a second at most; D draws in
// it (the glass under the line is clear afterwards); B breathes on it; a
// drag clears a line that later grows back; T thaws it, and it starts
// again from the corners.
import { sleep } from '../../chrome.mjs';
import { cdp, record, evaluate, waitFor, stageWith, press, shoot } from '../harness.mjs';

export default [['frost grows, someone draws in it, breath, a finger, the thaw', async () => {
    const st = () => evaluate('JSON.parse(JSON.stringify(WP.stage.manager.debugState()))');
    const alphaAt = (x, y) => evaluate(`(m => m.mask.getContext('2d').getImageData(Math.round(${x} * m.dpr), Math.round(${y} * m.dpr), 1, 1).data[3])(WP.stage.manager)`);
    if (!await stageWith('frost', { configVersion: 2, snow: 0, doodles: false }, '&seed=7&date=2026-12-10T20:00')) return record('no boot');
    let s = await st();
    if (s.phase !== 'grow' || s.stats.segments < 2000 || s.spots < 50) record(`frame one: ${JSON.stringify(s)}`);
    const seg = s.stats.segments;
    await sleep(600);
    const before = await evaluate('WP.host.frames.count');
    await sleep(2000);
    const frames = await evaluate('WP.host.frames.count') - before;
    if (frames > 26) record(`${frames} frames in 2 s with no snow (want ten a second at most)`);
    if ((await st()).stats.segments <= seg) record('the frost stopped growing');
    // D: a heart drawn in it; the glass under its line is clear after.
    await press('d');
    const path = await evaluate('(m => m.doodling && m.doodling.path.filter(p => !p.lift).map(p => ({ x: p.x, y: p.y })))(WP.stage.manager)');
    if (!path?.length) return record(`D drew nothing: ${JSON.stringify(await st())}`);
    if (!await waitFor(async () => !(await st()).doodling, 15000)) return record('the doodle never finished');
    const mid = path[Math.floor(path.length / 2)];
    const left = await alphaAt(mid.x, mid.y);
    if (left > 40) record(`the doodle's line still has frost on it (alpha ${left})`);
    await shoot('frost-doodle');
    // B: breath fogs the glass for a moment.
    await press('b');
    if (!(await evaluate('WP.stage.manager.fogs.length'))) record('B: no breath on the glass');
    // A drag: a cleared line, and new crystals queued to grow back into it.
    const tips = (await st()).tips;
    const p = await evaluate('(m => { const q = m.L.panes[0]; return { x: q.x + 30, y: q.y + 30 }; })(WP.stage.manager)');
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + i * 12, y: p.y + i * 6, button: 'left', buttons: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x + 144, y: p.y + 72, button: 'left', buttons: 0, clickCount: 1 });
    await sleep(300);
    if ((await st()).tips <= tips) record('a drag left nothing to grow back');
    if (await alphaAt(p.x + 72, p.y + 36) > 40) record('a drag left the frost under it');
    // T: the thaw, and frost from the corners again.
    await press('t');
    if ((await st()).phase !== 'thaw') return record(`T: ${JSON.stringify(await st())}`);
    await evaluate('WP.stage.manager.phaseT = 39.5');
    if (!await waitFor(async () => (await st()).phase === 'grow', 3000)) return record(`the thaw never ended: ${JSON.stringify(await st())}`);
    s = await st();
    if (s.stats.thaws !== 1 || s.phaseT > 5) record(`after the thaw: ${JSON.stringify(s)}`);
    return true;
}], ['frame width: 0 is only glass, edge to edge; thicker live', async () => {
    const L = () => evaluate('(L => ({ fw: L.fw, mw: L.mw, sill: L.sill, W: L.W, H: L.H, p: { ...L.panes[0] } }))(WP.stage.manager.L)');
    // The frame canvas's alpha at a point: 0 where it is glass.
    const frameAt = (x, y) => evaluate(`(m => m.frameCanvas.getContext('2d').getImageData(Math.round(${x} * m.dpr), Math.round(${y} * m.dpr), 1, 1).data[3])(WP.stage.manager)`);
    if (!await stageWith('frost', { configVersion: 2, snow: 0, doodles: false, window: 'single', frameWidth: 0 }, '&seed=7&date=2026-12-10T20:00')) return record('no boot');
    let l = await L();
    if (l.fw || l.sill || l.p.x || l.p.y || l.p.w !== l.W || l.p.h !== l.H) record(`frame 0 isn't edge to edge: ${JSON.stringify(l)}`);
    for (const [x, y] of [[3, 3], [l.W / 2, l.H - 3], [l.W - 3, l.H / 2]]) if (await frameAt(x, y) > 40) record(`frame 0 still paints the edge at ${x},${y}`);
    await shoot('frost-glass-only');
    await evaluate(`(m => m.applySettings({ ...m.config, window: 'four', frameWidth: 2.5, barWidth: 0.5 }))(WP.stage.manager)`);
    await sleep(300);
    l = await L();
    if (l.fw < 40 || l.sill < 70 || l.mw < 3 || l.mw > 12) record(`frame 2.5 / bars 0.5 didn't take: ${JSON.stringify(l)}`);
    if (await frameAt(l.fw / 2, l.H / 2) < 200) record('the thick frame is not painted');
    await shoot('frost-thick-frame');
    return true;
}]];
